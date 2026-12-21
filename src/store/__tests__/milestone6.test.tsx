import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { ToastProvider } from '@/components/ToastProvider';
import {
  type AppData,
  addExpenseToTrip,
  cloneDefaultCategories,
  createTripRecord,
} from '@/domain';
import {
  clearAllShareTokens,
  idbStateStorage,
} from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import type {
  PullVaultResult,
  PushVaultResult,
  ShareLinkMeta,
  ShareTtl,
  SharedTripView,
  SyncAdapter,
} from '@/sync/SyncAdapter';
import { SyncProvider } from '@/sync/SyncContext';
import { generateRandomSecretBase64Url } from '@/sync/keys';

class ShareTestSyncAdapter implements SyncAdapter {
  recoveryPhoneHint = vi.fn<SyncAdapter['recoveryPhoneHint']>().mockResolvedValue(null);
  setPhoneRecovery = vi.fn<SyncAdapter['setPhoneRecovery']>();
  recoverByPhone = vi.fn<SyncAdapter['recoverByPhone']>();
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

  async pushVault(
    key: string,
    data: AppData,
    expectedRevision: number,
  ): Promise<PushVaultResult> {
    const cur = this.vaults.get(key);
    const rev = cur ? cur.revision + 1 : expectedRevision + 1;
    const updatedAt = new Date().toISOString();
    this.vaults.set(key, {
      data: structuredClone(data),
      revision: rev,
      updatedAt,
    });
    return { revision: rev, updatedAt };
  }

  async pullVault(key: string): Promise<PullVaultResult | null> {
    const cur = this.vaults.get(key);
    if (!cur) return null;
    return {
      data: structuredClone(cur.data),
      revision: cur.revision,
      updatedAt: cur.updatedAt,
    };
  }

  async createShare(
    key: string,
    tripId: string,
    token: string,
    ttl: ShareTtl,
  ): Promise<ShareLinkMeta> {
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
    return { uploadUrl: 'https://example.invalid', publicUrl: 'https://example.invalid/c.jpg', path: 'p' };
  }
  async uploadCoverFile() {}
}

function renderWithSync(adapter: SyncAdapter, initialPath: string) {
  return render(
    <ToastProvider>
      <SyncProvider adapter={adapter} enabledOverride={true} debounceMs={5000}>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </SyncProvider>
    </ToastProvider>,
  );
}

describe('Milestone 6: Share links, read-only /s viewer, revocation/expiry & RLS SQL guards', () => {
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
    await clearAllShareTokens();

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

  it('creates share link after syncing, views read-only /s without touching host IDB, and blocks revoked/expired links', async () => {
    const user = userEvent.setup();
    const adapter = new ShareTestSyncAdapter();
    const key = generateRandomSecretBase64Url();

    let trip = createTripRecord({
      name: 'Côn Đảo',
      memberNames: ['An', 'Bình'],
      startDate: null,
      contributionPerPerson: 1_000_000,
    });
    trip = addExpenseToTrip(trip, {
      amount: 400_000,
      categoryId: 'food',
      description: 'Hải sản',
      date: Date.now(),
      splitBetween: trip.members.map((m) => m.id),
    });

    useTripStore.setState({
      appData: {
        schemaVersion: 1,
        activeTripId: trip.id,
        trips: { [trip.id]: trip },
        categories: cloneDefaultCategories(),
      },
      sync: {
        recoveryKey: key,
        revision: 0,
        dirty: true,
        lastSyncedAt: null,
        status: 'idle',
        lastError: null,
        conflict: null,
        recoveryPromptDismissed: true,
      },
      hasHydrated: true,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const hostView = renderWithSync(adapter, '/share');
    expect(await screen.findByText('Chia sẻ link chỉ xem')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '24 giờ' }));
    await user.click(screen.getByRole('button', { name: /Tạo link chia sẻ/i }));

    await waitFor(() => {
      expect(adapter.vaults.get(key)?.revision).toBe(1);
      expect(writeText).toHaveBeenCalledTimes(1);
    });

    const copiedUrl = writeText.mock.calls[0][0] as string;
    const token = copiedUrl.split('#t=')[1];
    expect(token.length).toBeGreaterThanOrEqual(43);

    hostView.unmount();

    // Clear host IDB and spy on getItem/setItem so we prove /s NEVER reads/writes host IDB!
    await idbStateStorage.removeItem('trip-wallet-app-state');
    const getSpy = vi.spyOn(idbStateStorage, 'getItem');
    const setSpy = vi.spyOn(idbStateStorage, 'setItem');

    const viewer = renderWithSync(adapter, `/s#t=${token}`);
    expect(await screen.findByText('Côn Đảo')).toBeInTheDocument();
    expect(screen.getByTestId('shared-remaining-amount').textContent).toContain('1.600.000');

    // Expand expense on /s to see split shares
    await user.click(screen.getByText('Hải sản'));
    expect(screen.getAllByText(/200\.000/).length).toBeGreaterThanOrEqual(2);

    // No edit/add/delete/settings UI on /s
    expect(screen.queryByRole('button', { name: 'Thêm chi tiêu' })).not.toBeInTheDocument();
    expect(screen.queryByText('Cài đặt')).not.toBeInTheDocument();

    // /s never touched host IDB
    expect(getSpy).not.toHaveBeenCalled();
    expect(setSpy).not.toHaveBeenCalled();
    viewer.unmount();

    // Revoke share link and verify /s blocks access
    const shareId = Array.from(adapter.shares.keys())[0];
    await adapter.revokeShare(key, shareId);

    const revokedViewer = renderWithSync(adapter, `/s#t=${token}`);
    expect(await screen.findByText('Không thể xem liên kết này')).toBeInTheDocument();
    expect(
      screen.getByText('Liên kết chia sẻ không hợp lệ, đã hết hạn hoặc đã bị thu hồi.'),
    ).toBeInTheDocument();
    revokedViewer.unmount();

    // Also test expired share link gives identical error message
    const expiredToken = generateRandomSecretBase64Url();
    const expiredMeta = await adapter.createShare(key, trip.id, expiredToken, '24h');
    adapter.shares.get(expiredMeta.id)!.expiresAt = new Date(Date.now() - 1000).toISOString();

    const expiredViewer = renderWithSync(adapter, `/s#t=${expiredToken}`);
    expect(
      await screen.findByText('Liên kết chia sẻ không hợp lệ, đã hết hạn hoặc đã bị thu hồi.'),
    ).toBeInTheDocument();
    expiredViewer.unmount();

    getSpy.mockRestore();
    setSpy.mockRestore();
  });

  it('enforces RLS with no direct table policies and no service_role in frontend', () => {
    const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/0001_initial.sql');
    const sql = readFileSync(sqlPath, 'utf8');

    expect(sql).toContain('alter table public.vaults enable row level security;');
    expect(sql).toContain('alter table public.share_links enable row level security;');
    expect(sql).toContain('revoke all on table public.vaults from anon, authenticated, public;');
    expect(sql).toContain('revoke all on table public.share_links from anon, authenticated, public;');
    expect(sql.toLowerCase()).not.toContain('create policy');

    const supabaseClientFile = readFileSync(
      path.resolve(process.cwd(), 'src/sync/SupabaseSyncAdapter.ts'),
      'utf8',
    );
    expect(supabaseClientFile).not.toContain('service_role');
  });
});
