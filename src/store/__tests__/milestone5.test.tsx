import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { ToastProvider } from '@/components/ToastProvider';
import {
  type AppData,
  cloneDefaultCategories,
  createTripRecord,
} from '@/domain';
import { idbStateStorage } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import {
  type PullVaultResult,
  type PushVaultResult,
  type ShareLinkMeta,
  type ShareTtl,
  type SharedTripView,
  type SyncAdapter,
  SyncConflictError,
  SyncNetworkError,
} from '@/sync/SyncAdapter';
import { SyncProvider } from '@/sync/SyncContext';
import { generateRandomSecretBase64Url, isValidSecretBase64Url } from '@/sync/keys';

class InMemorySyncAdapter implements SyncAdapter {
  vaults = new Map<
    string,
    { data: AppData; revision: number; updatedAt: string }
  >();
  shares = new Map<
    string,
    {
      id: string;
      key: string;
      tripId: string;
      token: string;
      expiresAt: string;
      revokedAt: string | null;
      createdAt: string;
    }
  >();
  failNetwork = false;

  async pushVault(
    key: string,
    data: AppData,
    expectedRevision: number,
  ): Promise<PushVaultResult> {
    if (this.failNetwork) throw new SyncNetworkError();
    if (key.length < 43) throw new Error('INVALID_KEY');

    const current = this.vaults.get(key);
    if (!current) {
      if (expectedRevision !== 0) {
        throw new SyncConflictError();
      }
      const updatedAt = new Date().toISOString();
      this.vaults.set(key, {
        data: structuredClone(data),
        revision: 1,
        updatedAt,
      });
      return { revision: 1, updatedAt };
    }

    if (current.revision !== expectedRevision) {
      throw new SyncConflictError();
    }

    const nextRevision = current.revision + 1;
    const updatedAt = new Date().toISOString();
    this.vaults.set(key, {
      data: structuredClone(data),
      revision: nextRevision,
      updatedAt,
    });
    return { revision: nextRevision, updatedAt };
  }

  async pullVault(key: string): Promise<PullVaultResult | null> {
    if (this.failNetwork) throw new SyncNetworkError();
    const current = this.vaults.get(key);
    if (!current) return null;
    return {
      data: structuredClone(current.data),
      revision: current.revision,
      updatedAt: current.updatedAt,
    };
  }

  async createShare(
    key: string,
    tripId: string,
    token: string,
    ttl: ShareTtl,
  ): Promise<ShareLinkMeta> {
    const vault = this.vaults.get(key);
    if (!vault) throw new Error('NOT_FOUND');
    const msMap = { '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 };
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + msMap[ttl]).toISOString();
    this.shares.set(id, {
      id,
      key,
      tripId,
      token,
      expiresAt,
      revokedAt: null,
      createdAt,
    });
    return { id, tripId, expiresAt, revokedAt: null, createdAt };
  }

  async listShares(key: string): Promise<ShareLinkMeta[]> {
    return Array.from(this.shares.values())
      .filter((s) => s.key === key)
      .map(({ id, tripId, expiresAt, revokedAt, createdAt }) => ({
        id,
        tripId,
        expiresAt,
        revokedAt,
        createdAt,
      }));
  }

  async revokeShare(key: string, shareId: string): Promise<void> {
    const row = this.shares.get(shareId);
    if (!row || row.key !== key) throw new Error('NOT_FOUND');
    row.revokedAt = new Date().toISOString();
  }

  async viewShare(token: string): Promise<SharedTripView> {
    const row = Array.from(this.shares.values()).find((s) => s.token === token);
    if (!row || row.revokedAt || Date.parse(row.expiresAt) <= Date.now()) {
      throw new Error('SHARE_UNAVAILABLE');
    }
    const vault = this.vaults.get(row.key);
    const trip = vault?.data.trips[row.tripId];
    if (!vault || !trip) {
      throw new Error('SHARE_UNAVAILABLE');
    }
    return {
      trip: structuredClone(trip),
      categories: structuredClone(vault.data.categories),
      updatedAt: vault.updatedAt,
      expiresAt: row.expiresAt,
    };
  }

  async requestCoverUploadUrl() {
    return { uploadUrl: 'https://example.invalid', publicUrl: 'https://example.invalid/cover.jpg', path: 'p' };
  }
  async uploadCoverFile() {}
}

function renderWithSync(adapter: SyncAdapter, initialPath: string, debounceMs = 40) {
  return render(
    <ToastProvider>
      <SyncProvider adapter={adapter} enabledOverride={true} debounceMs={debounceMs}>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </SyncProvider>
    </ToastProvider>,
  );
}

describe('Milestone 5: Sync, conflict detection, and empty-browser restore', () => {
  beforeEach(async () => {
    window.matchMedia =
      window.matchMedia ||
      ((query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList);

    await idbStateStorage.removeItem('trip-wallet-app-state');
    useTripStore.setState({
      appData: {
        schemaVersion: 1,
        activeTripId: null,
        trips: {},
        categories: cloneDefaultCategories(),
      },
      theme: 'light',
      sync: {
        recoveryKey: null,
        revision: 0,
        dirty: false,
        lastSyncedAt: null,
        status: 'idle',
        lastError: null,
        conflict: null,
        recoveryPromptDismissed: false,
      },
      hasHydrated: true,
    });
  });

  it('generates 43-char base64url recovery key, syncs after debounce, and recovers on a clean browser', async () => {
    const user = userEvent.setup();
    const adapter = new InMemorySyncAdapter();

    const { unmount } = renderWithSync(adapter, '/setup', 30);

    await user.type(screen.getByLabelText(/Tên chuyến/i), 'Sapa Cloud');
    await user.type(screen.getByLabelText(/Thành viên/i), 'An, Bình');
    await user.type(screen.getByLabelText(/Mức đóng mỗi người/i), '800000');
    await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));

    // Recovery key modal appears after creating first trip
    expect(await screen.findByText('Lưu link khôi phục dữ liệu')).toBeInTheDocument();
    const key = useTripStore.getState().sync.recoveryKey!;
    expect(isValidSecretBase64Url(key)).toBe(true);
    expect(key.length).toBeGreaterThanOrEqual(43);

    await user.click(screen.getByRole('button', { name: 'Tôi đã lưu link an toàn' }));

    // Wait for debounced auto-push
    await waitFor(() => {
      expect(adapter.vaults.get(key)?.revision).toBe(1);
      expect(useTripStore.getState().sync.dirty).toBe(false);
    });

    unmount();

    // Simulate clean/empty browser restoring via /restore#k=<key>
    useTripStore.setState({
      appData: {
        schemaVersion: 1,
        activeTripId: null,
        trips: {},
        categories: cloneDefaultCategories(),
      },
      sync: {
        recoveryKey: null,
        revision: 0,
        dirty: false,
        lastSyncedAt: null,
        status: 'idle',
        lastError: null,
        conflict: null,
        recoveryPromptDismissed: false,
      },
      hasHydrated: true,
    });

    renderWithSync(adapter, `/restore#k=${key}`, 30);

    expect(await screen.findByText('Đã tìm thấy dữ liệu trên Cloud')).toBeInTheDocument();
    expect(screen.getByText('Sapa Cloud')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Khôi phục ngay' }));
    expect(await screen.findByTestId('home-remaining-amount')).toBeInTheDocument();
    expect(useTripStore.getState().appData.activeTripId).toBeTruthy();
    expect(useTripStore.getState().sync.revision).toBe(1);
  });

  it('never silently overwrites on revision conflict and lets user choose cloud or local', async () => {
    const user = userEvent.setup();
    const adapter = new InMemorySyncAdapter();
    const key = generateRandomSecretBase64Url();

    const initialTrip = createTripRecord({
      name: 'Bản Gốc',
      memberNames: ['An', 'Bình'],
      startDate: null,
      contributionPerPerson: 500_000,
    });
    const localData: AppData = {
      schemaVersion: 1,
      activeTripId: initialTrip.id,
      trips: { [initialTrip.id]: initialTrip },
      categories: cloneDefaultCategories(),
    };
    await adapter.pushVault(key, localData, 0);

    // Another device advances cloud revision to 2 with renamed trip
    const cloudTrip = { ...initialTrip, name: 'Bản Cloud Mới' };
    await adapter.pushVault(
      key,
      { ...localData, trips: { [cloudTrip.id]: cloudTrip } },
      1,
    );

    // Local device still thinks revision is 1 and has local modification
    const localModifiedTrip = { ...initialTrip, name: 'Bản Máy Cục Bộ' };
    useTripStore.setState({
      appData: {
        ...localData,
        trips: { [localModifiedTrip.id]: localModifiedTrip },
      },
      sync: {
        recoveryKey: key,
        revision: 1,
        dirty: true,
        lastSyncedAt: null,
        status: 'idle',
        lastError: null,
        conflict: null,
        recoveryPromptDismissed: true,
      },
      hasHydrated: true,
    });

    renderWithSync(adapter, '/', 20);

    // Conflict dialog pops up without overwriting cloud!
    expect(await screen.findByText('Xung đột đồng bộ dữ liệu')).toBeInTheDocument();
    expect(adapter.vaults.get(key)!.data.trips[initialTrip.id].name).toBe('Bản Cloud Mới');

    // User chooses to keep Cloud version
    await user.click(screen.getByRole('button', { name: 'Giữ bản trên Cloud' }));

    await waitFor(() => {
      expect(screen.queryByText('Xung đột đồng bộ dữ liệu')).not.toBeInTheDocument();
      expect(
        useTripStore.getState().appData.trips[initialTrip.id].name,
      ).toBe('Bản Cloud Mới');
      expect(useTripStore.getState().sync.revision).toBe(2);
    });
  });
});
