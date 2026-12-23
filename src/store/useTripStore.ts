import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  type AppData,
  type Category,
  type CreateTripInput,
  type Expense,
  type Place,
  type FundEntry,
  type Trip,
  addExpenseToTrip,
  addFundEntryToTrip,
  addMemberToTrip,
  cloneDefaultCategories,
  createCustomCategory,
  createTripRecord,
  deleteCustomCategory,
  deleteExpenseFromTrip,
  deleteFundEntryFromTrip,
  deleteMemberFromTrip,
  renameMemberInTrip,
  toggleMemberActiveInTrip,
  updateExpenseInTrip,
  updateFundEntryInTrip,
} from '@/domain';
import { deleteLocalCover, idbStateStorage, saveLocalCover } from '@/storage/idb';

export type ThemePreference = 'light' | 'dark' | 'system';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'conflict';

export interface ConflictSnapshot {
  cloudData: AppData;
  cloudRevision: number;
  cloudUpdatedAt: string;
}

export interface SyncMeta {
  recoveryKey: string | null;
  recoveryPhoneHint?: string | null;
  revision: number;
  dirty: boolean;
  lastSyncedAt: number | null;
  status: SyncStatus;
  lastError: string | null;
  conflict: ConflictSnapshot | null;
  recoveryPromptDismissed: boolean;
}

interface PersistedTripStoreState {
  appData: AppData;
  theme: ThemePreference;
  snowEnabled: boolean;
  sync: SyncMeta;
}

interface TripStoreState {
  appData: AppData;
  theme: ThemePreference;
  snowEnabled: boolean;
  sync: SyncMeta;
  hasHydrated: boolean;

  setHasHydrated: (value: boolean) => void;
  setTheme: (theme: ThemePreference) => void;
  setSnowEnabled: (enabled: boolean) => void;

  // Trip lifecycle
  createTrip: (input: CreateTripInput, coverDataUrl?: string | null) => Promise<Trip>;
  updateActiveTripMeta: (patch: {
    name?: string;
    startDate?: number | null;
    hostId?: string;
    coverLocalId?: string | null;
    coverUrl?: string | null;
    newCoverDataUrl?: string | null;
    removeCover?: boolean;
  }) => Promise<void>;
  archiveActiveTrip: () => void;
  deleteTripById: (tripId: string) => Promise<void>;

  renameVisit: (id: string, name: string) => void;
  toggleVisit: (place: Place) => void;

  // Expenses
  addExpense: (input: Omit<Expense, 'id'>) => Expense;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;

  // Categories
  addCustomCategory: (name: string) => Category;
  removeCustomCategory: (categoryId: string) => void;

  // Members & Fund Entries
  addMember: (name: string, initialDeposit: number) => void;
  renameMember: (memberId: string, newName: string) => void;
  toggleMemberActive: (memberId: string) => void;
  deleteMember: (memberId: string) => void;
  addFundEntry: (input: Omit<FundEntry, 'id'>) => void;
  updateFundEntry: (entry: FundEntry) => void;
  deleteFundEntry: (entryId: string) => void;

  // Backup / Sync / Restore
  replaceAppData: (
    nextData: AppData,
    coverDataUrls?: Record<string, string>,
    restoredVault?: { key: string; revision: number; phoneHint?: string },
  ) => Promise<void>;
  setRecoveryKey: (key: string | null) => void;
  markRecoveryPromptDismissed: () => void;
  updateSyncMeta: (patch: Partial<SyncMeta>) => void;
  applyCloudData: (data: AppData, revision: number, syncedAtMs: number) => void;
}

function createInitialAppData(): AppData {
  return {
    schemaVersion: 1,
    activeTripId: null,
    trips: {},
    categories: cloneDefaultCategories(),
  };
}

function createInitialSyncMeta(): SyncMeta {
  return {
    recoveryKey: null,
    revision: 0,
    dirty: false,
    lastSyncedAt: null,
    status: 'idle',
    lastError: null,
    conflict: null,
    recoveryPromptDismissed: false,
  };
}

function mutateActiveTrip(
  state: TripStoreState,
  updater: (trip: Trip) => Trip,
): Partial<TripStoreState> {
  const activeId = state.appData.activeTripId;
  if (!activeId) {
    throw new Error('Không có chuyến đi nào đang hoạt động.');
  }
  const activeTrip = state.appData.trips[activeId];
  if (!activeTrip) {
    throw new Error('Không tìm thấy dữ liệu chuyến đi hiện tại.');
  }
  const nextTrip = updater(activeTrip);
  return {
    appData: {
      ...state.appData,
      trips: {
        ...state.appData.trips,
        [activeId]: nextTrip,
      },
    },
    sync: {
      ...state.sync,
      dirty: true,
    },
  };
}

export const useTripStore = create<TripStoreState>()(
  persist(
    (set, get) => ({
      appData: createInitialAppData(),
      theme: 'light',
      snowEnabled: true,
      sync: createInitialSyncMeta(),
      hasHydrated: false,

      setHasHydrated: (value) => set({ hasHydrated: value }),

      setTheme: (theme) => set({ theme }),

      setSnowEnabled: (snowEnabled) => set({ snowEnabled }),

      createTrip: async (input, coverDataUrl) => {
        let coverLocalId: string | null = null;
        if (coverDataUrl) {
          coverLocalId = crypto.randomUUID();
          await saveLocalCover(coverLocalId, coverDataUrl);
        }

        const trip = createTripRecord({
          ...input,
          coverLocalId,
          coverUrl: null,
        });

        set((state) => ({
          appData: {
            ...state.appData,
            activeTripId: trip.id,
            trips: {
              ...state.appData.trips,
              [trip.id]: trip,
            },
          },
          sync: {
            ...state.sync,
            dirty: true,
          },
        }));

        return trip;
      },

      updateActiveTripMeta: async (patch) => {
        const state = get();
        const activeId = state.appData.activeTripId;
        if (!activeId) {
          throw new Error('Không có chuyến đi nào đang hoạt động.');
        }
        const current = state.appData.trips[activeId];
        if (!current) {
          throw new Error('Không tìm thấy chuyến đi.');
        }

        let nextCoverLocalId =
          patch.coverLocalId !== undefined ? patch.coverLocalId : current.coverLocalId;
        let nextCoverUrl =
          patch.coverUrl !== undefined ? patch.coverUrl : current.coverUrl;

        if (patch.removeCover) {
          if (current.coverLocalId) {
            await deleteLocalCover(current.coverLocalId);
          }
          nextCoverLocalId = null;
          nextCoverUrl = null;
        } else if (patch.newCoverDataUrl) {
          if (current.coverLocalId) {
            await deleteLocalCover(current.coverLocalId);
          }
          nextCoverLocalId = crypto.randomUUID();
          await saveLocalCover(nextCoverLocalId, patch.newCoverDataUrl);
          nextCoverUrl = null;
        }

        set((prev) =>
          mutateActiveTrip(prev, (trip) => {
            const nextName =
              patch.name !== undefined ? patch.name.trim() : trip.name;
            if (!nextName) {
              throw new Error('Tên chuyến đi không được để trống.');
            }
            const nextHostId =
              patch.hostId !== undefined ? patch.hostId : trip.hostId;
            if (!trip.members.some((m) => m.id === nextHostId)) {
              throw new Error('Chủ xị không hợp lệ.');
            }
            return {
              ...trip,
              name: nextName,
              startDate:
                patch.startDate !== undefined ? patch.startDate : trip.startDate,
              hostId: nextHostId,
              coverLocalId: nextCoverLocalId,
              coverUrl: nextCoverUrl,
            };
          }),
        );
      },

      archiveActiveTrip: () => {
        const now = Date.now();
        set((state) => {
          const activeId = state.appData.activeTripId;
          if (!activeId || !state.appData.trips[activeId]) {
            return state;
          }
          const activeTrip = state.appData.trips[activeId];
          return {
            appData: {
              ...state.appData,
              activeTripId: null,
              trips: {
                ...state.appData.trips,
                [activeId]: {
                  ...activeTrip,
                  archivedAt: now,
                },
              },
            },
            sync: {
              ...state.sync,
              dirty: true,
            },
          };
        });
      },

      deleteTripById: async (tripId) => {
        const trip = get().appData.trips[tripId];
        if (trip?.coverLocalId) {
          await deleteLocalCover(trip.coverLocalId);
        }
        set((state) => {
          const restTrips = { ...state.appData.trips };
          delete restTrips[tripId];
          return {
            appData: {
              ...state.appData,
              activeTripId:
                state.appData.activeTripId === tripId ? null : state.appData.activeTripId,
              trips: restTrips,
            },
            sync: {
              ...state.sync,
              dirty: true,
            },
          };
        });
      },

      renameVisit: (id, name) => {
        set((state) => mutateActiveTrip(state, (trip) => ({
          ...trip,
          visitedPlaces: trip.visitedPlaces?.map(p => p.id === id ? { ...p, name } : p),
        })));
      },

      toggleVisit: (place) => {
        set((state) => mutateActiveTrip(state, (trip) => {
          const visits = trip.visitedPlaces ?? [];
          return {
            ...trip,
            visitedPlaces: visits.some((p) => p.id === place.id)
              ? visits.filter((p) => p.id !== place.id)
              : [...visits, place],
          };
        }));
      },

      addExpense: (input) => {
        let saved!: Expense;
        set((state) => mutateActiveTrip(state, (trip) => {
          const next = addExpenseToTrip(trip, input);
          saved = next.expenses[next.expenses.length - 1];
          return next;
        }));
        return saved;
      },

      updateExpense: (expense) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => updateExpenseInTrip(trip, expense)),
        );
      },

      deleteExpense: (expenseId) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => deleteExpenseFromTrip(trip, expenseId)),
        );
      },

      addCustomCategory: (name) => {
        const created = createCustomCategory(
          name,
          get().appData.categories,
          crypto.randomUUID(),
        );
        set((state) => ({
          appData: {
            ...state.appData,
            categories: [...state.appData.categories, created],
          },
          sync: {
            ...state.sync,
            dirty: true,
          },
        }));
        return created;
      },

      removeCustomCategory: (categoryId) => {
        set((state) => {
          const result = deleteCustomCategory(
            state.appData.categories,
            state.appData.trips,
            categoryId,
          );
          return {
            appData: {
              ...state.appData,
              categories: result.categories,
              trips: result.trips,
            },
            sync: {
              ...state.sync,
              dirty: true,
            },
          };
        });
      },

      addMember: (name, initialDeposit) => {
        set((state) =>
          mutateActiveTrip(state, (trip) =>
            addMemberToTrip(trip, { name, initialDeposit }),
          ),
        );
      },

      renameMember: (memberId, newName) => {
        set((state) =>
          mutateActiveTrip(state, (trip) =>
            renameMemberInTrip(trip, memberId, newName),
          ),
        );
      },

      toggleMemberActive: (memberId) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => toggleMemberActiveInTrip(trip, memberId)),
        );
      },

      deleteMember: (memberId) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => deleteMemberFromTrip(trip, memberId)),
        );
      },

      addFundEntry: (input) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => addFundEntryToTrip(trip, input)),
        );
      },

      updateFundEntry: (entry) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => updateFundEntryInTrip(trip, entry)),
        );
      },

      deleteFundEntry: (entryId) => {
        set((state) =>
          mutateActiveTrip(state, (trip) => deleteFundEntryFromTrip(trip, entryId)),
        );
      },

      replaceAppData: async (nextData, coverDataUrls, restoredVault) => {
        // A cloud snapshot can still reference the only local copy of an older cover.
        const retainedCovers = new Set(Object.values(nextData.trips).map((trip) => trip.coverLocalId));
        const previousCovers = Object.values(get().appData.trips)
          .map((t) => t.coverLocalId)
          .filter((id): id is string => Boolean(id) && !retainedCovers.has(id));

        await Promise.all(previousCovers.map((id) => deleteLocalCover(id)));

        if (coverDataUrls) {
          await Promise.all(
            Object.entries(coverDataUrls).map(([id, dataUrl]) =>
              saveLocalCover(id, dataUrl),
            ),
          );
        }

        set((state) => ({
          appData: {
            ...nextData,
            categories:
              nextData.categories.length > 0
                ? nextData.categories
                : cloneDefaultCategories(),
          },
          // Publish restored trips and their key together so first-trip setup never runs.
          sync: restoredVault
            ? {
                ...createInitialSyncMeta(),
                recoveryKey: restoredVault.key,
                recoveryPhoneHint: restoredVault.phoneHint ??
                  (restoredVault.key === state.sync.recoveryKey ? state.sync.recoveryPhoneHint : undefined),
                recoveryPromptDismissed: true,
                revision: restoredVault.revision,
                lastSyncedAt: Date.now(),
                status: 'synced',
              }
            : { ...state.sync, dirty: true, conflict: null },
        }));
      },

      setRecoveryKey: (key) =>
        set((state) => ({
          sync: {
            ...state.sync,
            recoveryKey: key,
            recoveryPhoneHint: key === state.sync.recoveryKey ? state.sync.recoveryPhoneHint : undefined,
          },
        })),

      markRecoveryPromptDismissed: () =>
        set((state) => ({
          sync: {
            ...state.sync,
            recoveryPromptDismissed: true,
          },
        })),

      updateSyncMeta: (patch) =>
        set((state) => ({
          sync: {
            ...state.sync,
            ...patch,
          },
        })),

      applyCloudData: (data, revision, syncedAtMs) =>
        set((state) => ({
          appData: data,
          sync: {
            ...state.sync,
            revision,
            dirty: false,
            lastSyncedAt: syncedAtMs,
            status: 'synced',
            lastError: null,
            conflict: null,
          },
        })),
    }),
    {
      name: 'trip-wallet-app-state',
      version: 1,
      storage: createJSONStorage(() => idbStateStorage),
      partialize: (state): PersistedTripStoreState => ({
        appData: state.appData,
        theme: state.theme,
        snowEnabled: state.snowEnabled,
        sync: {
          recoveryKey: state.sync.recoveryKey,
          recoveryPhoneHint: state.sync.recoveryPhoneHint,
          revision: state.sync.revision,
          dirty: state.sync.dirty,
          lastSyncedAt: state.sync.lastSyncedAt,
          status: state.sync.status === 'syncing' ? 'idle' : state.sync.status,
          lastError: state.sync.lastError,
          conflict: state.sync.conflict,
          recoveryPromptDismissed: state.sync.recoveryPromptDismissed,
        },
      }),
      migrate: (persistedState, version) => {
        const persisted = (persistedState ?? {}) as Partial<PersistedTripStoreState>;
        if (version < 1 && (!persisted.theme || persisted.theme === 'system')) {
          return {
            ...persisted,
            theme: 'light',
          } as PersistedTripStoreState;
        }
        return persisted as PersistedTripStoreState;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

export function selectActiveTrip(state: TripStoreState): Trip | null {
  const { activeTripId, trips } = state.appData;
  if (!activeTripId) return null;
  return trips[activeTripId] ?? null;
}
