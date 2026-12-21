import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { ToastProvider } from '@/components/ToastProvider';
import {
  type AppData,
  cloneDefaultCategories,
  createTripRecord,
} from '@/domain';
import { deleteLocalCover, getLocalCover, idbStateStorage } from '@/storage/idb';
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

  it.each(['token', 'link', 'phone'])('syncs and restores via %s on a clean browser', async (method) => {
    const user = userEvent.setup();
    const adapter = new InMemorySyncAdapter();

    const { unmount } = renderWithSync(adapter, '/setup', 30);

    await user.type(screen.getByLabelText(/Tên chuyến/i), 'Sapa Cloud');
    await user.type(screen.getByLabelText(/Thành viên/i), 'An, Bình');
    await user.type(screen.getByLabelText(/Mức đóng mỗi người/i), '800000');
    await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));

    // Recovery key modal appears after creating first trip
    expect(await screen.findByLabelText('PIN 4 số')).toBeInTheDocument();
    const key = useTripStore.getState().sync.recoveryKey!;
    expect(isValidSecretBase64Url(key)).toBe(true);
    expect(key.length).toBeGreaterThanOrEqual(43);

    if (method === 'phone') {
      adapter.setPhoneRecovery.mockResolvedValue(true);
      await user.type(screen.getByLabelText('Số điện thoại'), '+84 912 345 678');
      await user.type(screen.getByLabelText('PIN 4 số'), '0123');
      await user.type(screen.getByLabelText('Nhập lại PIN'), '0124');
      const save = screen.getByRole('button', { name: 'Lưu số điện thoại và PIN' });
      await user.click(save);
      expect(adapter.setPhoneRecovery).not.toHaveBeenCalled();
      await user.clear(screen.getByLabelText('Nhập lại PIN'));
      await user.type(screen.getByLabelText('Nhập lại PIN'), '0123');
      await user.click(save);
      expect(adapter.setPhoneRecovery).toHaveBeenCalledWith(key, '0912345678', '0123');
      expect(useTripStore.getState().sync.recoveryPhoneHint).toBe('0912 *** 678');
      adapter.recoveryPhoneHint.mockRejectedValue(new Error('Offline'));
      await user.click(screen.getByText('Cài đặt'));
      expect(await screen.findByText('Đã thiết lập trên máy này')).toBeInTheDocument();
      await user.click(screen.getByText('SĐT và PIN · 0912 *** 678'));
      expect(screen.queryByLabelText('PIN 4 số')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Đổi SĐT hoặc PIN' }));
      expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeInTheDocument();
    } else {
      expect(screen.queryByText(/restore#k=/)).not.toBeInTheDocument();
      expect(screen.queryByText('Mã khôi phục')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Để sau' }));
      await user.click(screen.getByText('Cài đặt'));
      expect(await screen.findByText('Thiết lập SĐT và PIN')).toBeInTheDocument();
      await user.click(screen.getByText('Tùy chọn nâng cao'));
      await user.click(await screen.findByRole('button', { name: 'Mã khôi phục' }));
      await user.click(screen.getByRole('button', { name: 'Sao chép mã' }));
      expect(screen.getByText(key)).toBeInTheDocument();
      expect(await navigator.clipboard.readText()).toBe(key);
      await user.keyboard('{Escape}');
    }

    // Wait for debounced auto-push
    await waitFor(() => {
      expect(adapter.vaults.get(key)?.revision).toBe(1);
      expect(useTripStore.getState().sync.dirty).toBe(false);
    });

    unmount();

    // Simulate a clean browser.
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

    const observedKeys = new Set<string | null>();
    const unsubscribe = useTripStore.subscribe(({ appData, sync }) => {
      if (Object.keys(appData.trips).length) observedKeys.add(sync.recoveryKey);
    });
    if (method === 'phone') {
      renderWithSync(adapter, '/restore', 30);
      adapter.recoverByPhone.mockResolvedValueOnce(null).mockResolvedValueOnce(key);
      await user.type(screen.getByLabelText('Số điện thoại'), '0912345678');
      const pin = screen.getByLabelText('PIN 4 số');
      const find = screen.getByRole('button', { name: 'Khôi phục dữ liệu' });
      await user.type(pin, '123');
      await user.click(find);
      expect(adapter.recoverByPhone).not.toHaveBeenCalled();
      await user.type(pin, '4');
      await user.click(find);
      expect(await screen.findByText(/PIN chưa đúng/)).toBeInTheDocument();
      expect(useTripStore.getState().sync.recoveryKey).toBeNull();
      await user.clear(pin);
      await user.type(pin, '0123');
      await user.click(find);
      expect(adapter.recoverByPhone).toHaveBeenLastCalledWith('0912345678', '0123');
    } else {
      if (method === 'token') {
        renderWithSync(adapter, '/restore', 30);
        await user.click(screen.getByText('Dùng mã khôi phục'));
        await user.click(screen.getByLabelText('Mã khôi phục'));
        await user.paste();
        await user.click(screen.getByRole('button', { name: 'Kiểm tra bản sao lưu' }));
      } else {
        renderWithSync(adapter, `/restore#k=${key}`, 30);
      }
      expect(await screen.findByText('Đã tìm thấy bản sao lưu')).toBeInTheDocument();
      expect(screen.getByText('Sapa Cloud')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Khôi phục ngay' }));
    }
    expect(await screen.findByTestId('home-remaining-amount')).toBeInTheDocument();
    unsubscribe();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(observedKeys).toEqual(new Set([key]));
    expect(useTripStore.getState().sync.recoveryPromptDismissed).toBe(true);
    expect(useTripStore.getState().appData.activeTripId).toBeTruthy();
    expect(useTripStore.getState().sync.revision).toBe(1);
  });

  it('shows the masked number and requires confirmation before replacing a local trip', async () => {
    const user = userEvent.setup();
    const adapter = new InMemorySyncAdapter();
    const trip = createTripRecord({
      name: 'Local', memberNames: ['An', 'Bình'], startDate: null, contributionPerPerson: 100000,
    });
    const data = { ...useTripStore.getState().appData, trips: { [trip.id]: trip }, activeTripId: trip.id };
    const key = generateRandomSecretBase64Url();
    const other = generateRandomSecretBase64Url();
    await adapter.pushVault(other, { ...data, trips: { [trip.id]: { ...trip, name: 'Remote' } } }, 0);
    useTripStore.setState({ appData: data, sync: { ...useTripStore.getState().sync, recoveryKey: key } });
    adapter.recoveryPhoneHint.mockResolvedValue('0987 *** 123');
    adapter.recoverByPhone.mockResolvedValue(other);
    renderWithSync(adapter, '/settings');
    expect(await screen.findByText('SĐT và PIN · 0987 *** 123')).toBeInTheDocument();
    expect(screen.getByText('Đã thiết lập')).toBeInTheDocument();
    await user.click(screen.getByText('Khôi phục dữ liệu'));
    await user.type(screen.getByLabelText('Số điện thoại'), '0912345678');
    await user.type(screen.getByLabelText('PIN 4 số'), '0123');
    await user.click(screen.getByRole('button', { name: 'Khôi phục dữ liệu' }));
    const confirm = await screen.findByRole('button', { name: 'Xác nhận ghi đè' });
    expect(useTripStore.getState().appData.trips[trip.id].name).toBe('Local');
    await user.click(confirm);
    await waitFor(() => expect(useTripStore.getState().sync.recoveryKey).toBe(other));
    expect(useTripStore.getState().appData.trips[trip.id].name).toBe('Remote');
    expect(useTripStore.getState().sync.recoveryPhoneHint).toBe('0912 *** 678');
  });

  it('creates the vault before signing a cover and restores it on a clean device', async () => {
    const adapter = new InMemorySyncAdapter();
    const key = generateRandomSecretBase64Url();
    const store = useTripStore.getState();
    store.setRecoveryKey(key);
    const trip = await store.createTrip({
      name: 'Cover test', memberNames: ['An', 'Bình'], startDate: null, contributionPerPerson: 50000,
    }, 'data:image/jpeg;base64,AAAA');
    const sign = vi.spyOn(adapter, 'requestCoverUploadUrl').mockImplementation(async () => {
      if (!adapter.vaults.has(key)) throw new Error('Vault not found for recovery key');
      return { uploadUrl: 'signed', publicUrl: 'https://example.invalid/cover.jpg', path: 'cover.jpg' };
    });
    const upload = vi.spyOn(adapter, 'uploadCoverFile');
    const { unmount } = renderWithSync(adapter, '/');
    await waitFor(() => expect(useTripStore.getState().sync.status).toBe('synced'));
    expect(sign).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(adapter.vaults.get(key)?.data.trips[trip.id].coverUrl).toBe('https://example.invalid/cover.jpg');
    unmount();

    await deleteLocalCover(trip.coverLocalId!);
    useTripStore.setState({ appData: useTripStore.getInitialState().appData, sync: useTripStore.getInitialState().sync });
    adapter.recoverByPhone.mockResolvedValue(key);
    renderWithSync(adapter, '/restore');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Số điện thoại'), '0912345678');
    await user.type(screen.getByLabelText('PIN 4 số'), '0123');
    await user.click(screen.getByRole('button', { name: 'Khôi phục dữ liệu' }));
    expect(await screen.findByAltText('Cover test')).toHaveAttribute('src', 'https://example.invalid/cover.jpg');
  });

  it('retains matching local covers on restore and retries a failed upload without losing edits', async () => {
    const adapter = new InMemorySyncAdapter();
    const key = generateRandomSecretBase64Url();
    const trip = await useTripStore.getState().createTrip({
      name: 'Old trip', memberNames: ['An', 'Bình'], startDate: null, contributionPerPerson: 50000,
    }, 'data:image/jpeg;base64,AAAA');
    const data = useTripStore.getState().appData;
    await adapter.pushVault(key, data, 0);
    await useTripStore.getState().replaceAppData(data, undefined, { key, revision: 1 });
    expect(await getLocalCover(trip.coverLocalId!)).toBeTruthy();
    vi.spyOn(adapter, 'uploadCoverFile').mockRejectedValueOnce(new Error('Storage failed'))
      .mockImplementationOnce(async () => {
        await useTripStore.getState().updateActiveTripMeta({ name: 'Edited trip' });
      });
    renderWithSync(adapter, '/');
    await waitFor(() => expect(useTripStore.getState().sync.status).toBe('error'));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    await waitFor(() => expect(useTripStore.getState().sync.status).toBe('synced'));
    expect(adapter.vaults.get(key)?.data.trips[trip.id]).toMatchObject({
      name: 'Edited trip', coverUrl: 'https://example.invalid/cover.jpg',
    });
    await deleteLocalCover(trip.coverLocalId!);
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
