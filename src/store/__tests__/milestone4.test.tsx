import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { ToastProvider } from '@/components/ToastProvider';
import {
  addExpenseToTrip,
  cloneDefaultCategories,
  createTripRecord,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { buildBackupJson, parseBackupJson } from '@/lib/backupJson';
import { getLocalCover, idbStateStorage, saveLocalCover } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import { SyncProvider } from '@/sync/SyncContext';

function renderAt(initialPath: string) {
  return render(
    <ToastProvider>
      <SyncProvider enabledOverride={false}>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </SyncProvider>
    </ToastProvider>,
  );
}

describe('Milestone 4: History, accent-insensitive search, Exports, JSON round-trip & Settings', () => {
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
      hasHydrated: true,
    });
  });

  it('exports and imports JSON backup producing identical AppData and restoring local covers', async () => {
    let trip = createTripRecord({
      name: 'Đà Lạt Mùa Thu',
      memberNames: ['An', 'Bình'],
      startDate: parseStrictDateDDMMYYYY('15/08/2026'),
      contributionPerPerson: 1_000_000,
      coverLocalId: 'cover-1',
      now: 10_000,
    });
    // Force coverLocalId explicitly
    trip = { ...trip, coverLocalId: 'cover-1' };
    trip = addExpenseToTrip(trip, {
      amount: 300_000,
      categoryId: 'food',
      description: 'Lẩu bò',
      date: 20_000,
      splitBetween: trip.members.map((m) => m.id),
    });

    await saveLocalCover('cover-1', 'data:image/jpeg;base64,AAAA');

    const initialAppData = {
      schemaVersion: 1 as const,
      activeTripId: trip.id,
      trips: { [trip.id]: trip },
      categories: cloneDefaultCategories(),
    };

    const jsonText = await buildBackupJson(initialAppData);
    const parsed = parseBackupJson(jsonText);

    expect(parsed.appData).toEqual(initialAppData);
    expect(parsed.coverDataUrls['cover-1']).toBe('data:image/jpeg;base64,AAAA');

    await useTripStore
      .getState()
      .replaceAppData(parsed.appData, parsed.coverDataUrls);

    expect(useTripStore.getState().appData).toEqual(initialAppData);
    expect(await getLocalCover('cover-1')).toBe('data:image/jpeg;base64,AAAA');

    // Invalid JSON rejected
    expect(() => parseBackupJson('not json')).toThrow();
    expect(() => parseBackupJson('{"schemaVersion": 99}')).toThrow();
  });

  it('filters archived trips without Vietnamese accents, views detail, exports text/CSV, and changes theme in Settings', async () => {
    const user = userEvent.setup();
    const t1 = {
      ...createTripRecord({
        name: 'Đà Lạt Sương Mù',
        memberNames: ['An', 'Bình'],
        startDate: parseStrictDateDDMMYYYY('01/05/2026'),
        contributionPerPerson: 500_000,
        now: 10_000,
      }),
      archivedAt: 20_000,
    };
    const t2 = {
      ...createTripRecord({
        name: 'Phú Quốc Biển Xanh',
        memberNames: ['Chi', 'Dũng'],
        startDate: parseStrictDateDDMMYYYY('05/06/2026'),
        contributionPerPerson: 600_000,
        now: 30_000,
      }),
      archivedAt: 40_000,
    };

    useTripStore.setState({
      appData: {
        schemaVersion: 1,
        activeTripId: null,
        trips: { [t1.id]: t1, [t2.id]: t2 },
        categories: cloneDefaultCategories(),
      },
      theme: 'light',
      hasHydrated: true,
    });

    renderAt('/history');
    expect(await screen.findByText('Đà Lạt Sương Mù')).toBeInTheDocument();
    expect(screen.getByText('Phú Quốc Biển Xanh')).toBeInTheDocument();

    // Accent-insensitive search
    await user.type(screen.getByLabelText('Tìm kiếm lịch sử chuyến đi'), 'da lat');
    expect(screen.getByText('Đà Lạt Sương Mù')).toBeInTheDocument();
    expect(screen.queryByText('Phú Quốc Biển Xanh')).not.toBeInTheDocument();

    // Open detail
    await user.click(screen.getByText('Đà Lạt Sương Mù'));
    expect(await screen.findByText('Chi tiết lịch sử')).toBeInTheDocument();

    // Export text (clipboard fallback)
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
    });
    await user.click(screen.getByRole('button', { name: /Xuất văn bản/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText.mock.calls[0][0]).toContain('Đà Lạt Sương Mù');
    });

    // Visit Settings and switch theme to Dark
    await user.click(screen.getByRole('link', { name: 'Quay lại lịch sử' }));
    await user.click(screen.getByRole('link', { name: 'Cài đặt' }));
    expect(await screen.findByText('Giao diện (Theme)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tối/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('defaults theme to light and migrates legacy v0 system preference to light', async () => {
    expect(useTripStore.getInitialState().theme).toBe('light');

    await idbStateStorage.setItem(
      'trip-wallet-app-state',
      JSON.stringify({
        state: {
          appData: {
            schemaVersion: 1,
            activeTripId: null,
            trips: {},
            categories: cloneDefaultCategories(),
          },
          theme: 'system',
          snowEnabled: true,
        },
        version: 0,
      }),
    );

    await useTripStore.persist.rehydrate();
    expect(useTripStore.getState().theme).toBe('light');

    // Manual v1 choice of 'system' stays preserved on subsequent rehydrate
    useTripStore.getState().setTheme('system');
    await waitFor(async () => {
      const stored = await idbStateStorage.getItem('trip-wallet-app-state');
      expect(stored).toContain('"theme":"system"');
      expect(stored).toContain('"version":1');
    });

    await useTripStore.persist.rehydrate();
    expect(useTripStore.getState().theme).toBe('system');
  });
});
