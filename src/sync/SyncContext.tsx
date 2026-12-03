import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isSupabaseConfigured } from '@/lib/env';
import { dataUrlToJpegBlob } from '@/lib/coverImage';
import { getLocalCover } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import {
  type SyncAdapter,
  SyncConflictError,
  SyncNetworkError,
} from './SyncAdapter';
import { defaultSupabaseAdapter } from './SupabaseSyncAdapter';
import { generateRandomSecretBase64Url } from './keys';

interface SyncContextValue {
  enabled: boolean;
  adapter: SyncAdapter;
  syncNow: () => Promise<boolean>;
  resolveKeepLocal: () => Promise<void>;
  resolveKeepCloud: () => void;
  openRecoveryDialog: () => void;
  recoveryDialogOpen: boolean;
  setRecoveryDialogOpen: (open: boolean) => void;
}

const SyncContext = createContext<SyncContextValue | null>(null);

interface SyncProviderProps {
  children: React.ReactNode;
  adapter?: SyncAdapter;
  enabledOverride?: boolean;
  debounceMs?: number;
}

export function SyncProvider({
  children,
  adapter = defaultSupabaseAdapter,
  enabledOverride,
  debounceMs = 3000,
}: SyncProviderProps) {
  const enabled = enabledOverride ?? isSupabaseConfigured();

  const hasHydrated = useTripStore((s) => s.hasHydrated);
  const appData = useTripStore((s) => s.appData);
  const sync = useTripStore((s) => s.sync);
  const setRecoveryKey = useTripStore((s) => s.setRecoveryKey);
  const updateSyncMeta = useTripStore((s) => s.updateSyncMeta);
  const applyCloudData = useTripStore((s) => s.applyCloudData);

  const [recoveryDialogOpen, setRecoveryDialogOpen] = useState(false);
  const syncingRef = useRef(false);

  // Auto-generate recovery key when first trip is created and sync is enabled
  useEffect(() => {
    if (!enabled || !hasHydrated) return;
    const tripCount = Object.keys(appData.trips).length;
    if (tripCount > 0 && !sync.recoveryKey) {
      const key = generateRandomSecretBase64Url();
      setRecoveryKey(key);
      if (!sync.recoveryPromptDismissed) {
        setRecoveryDialogOpen(true);
      }
    }
  }, [
    enabled,
    hasHydrated,
    appData.trips,
    sync.recoveryKey,
    sync.recoveryPromptDismissed,
    setRecoveryKey,
  ]);

  const uploadMissingCoversIfNeeded = useCallback(
    async (key: string) => {
      const currentData = useTripStore.getState().appData;
      let changed = false;
      const updatedTrips = { ...currentData.trips };

      for (const trip of Object.values(currentData.trips)) {
        if (trip.coverLocalId && !trip.coverUrl) {
          const dataUrl = await getLocalCover(trip.coverLocalId);
          if (!dataUrl) continue;
          const blob = dataUrlToJpegBlob(dataUrl);
          try {
            const signed = await adapter.requestCoverUploadUrl(
              key,
              trip.id,
              'image/jpeg',
              blob.size,
            );
            await adapter.uploadCoverFile(signed.uploadUrl, blob, 'image/jpeg');
            updatedTrips[trip.id] = {
              ...trip,
              coverUrl: signed.publicUrl,
            };
            changed = true;
          } catch (err) {
            // Do not fail entire vault sync if cover upload endpoint is unavailable offline;
            // rethrow network error if totally offline so sync stays dirty.
            if (err instanceof SyncNetworkError) {
              throw err;
            }
          }
        }
      }

      if (changed) {
        useTripStore.setState((prev) => ({
          appData: {
            ...prev.appData,
            trips: updatedTrips,
          },
        }));
      }
    },
    [adapter],
  );

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (!enabled) return false;
    const state = useTripStore.getState();
    const key = state.sync.recoveryKey;
    if (!key) return false;
    if (state.sync.status === 'conflict') return false;
    if (syncingRef.current) return false;

    syncingRef.current = true;
    updateSyncMeta({ status: 'syncing', lastError: null });

    try {
      await uploadMissingCoversIfNeeded(key);

      const latest = useTripStore.getState();
      const result = await adapter.pushVault(
        key,
        latest.appData,
        latest.sync.revision,
      );

      updateSyncMeta({
        revision: result.revision,
        dirty: false,
        lastSyncedAt: Date.now(),
        status: 'synced',
        lastError: null,
        conflict: null,
      });
      return true;
    } catch (err) {
      if (err instanceof SyncConflictError) {
        try {
          const cloud = await adapter.pullVault(key);
          if (cloud) {
            updateSyncMeta({
              status: 'conflict',
              lastError: err.message,
              conflict: {
                cloudData: cloud.data,
                cloudRevision: cloud.revision,
                cloudUpdatedAt: cloud.updatedAt,
              },
            });
            return false;
          }
        } catch {
          // Fall through to error status if pull also failed
        }
        updateSyncMeta({
          status: 'conflict',
          lastError: err.message,
        });
        return false;
      }

      const message =
        err instanceof Error ? err.message : 'Không kết nối được máy chủ.';
      updateSyncMeta({
        status: 'error',
        lastError: message,
      });
      return false;
    } finally {
      syncingRef.current = false;
    }
  }, [adapter, enabled, updateSyncMeta, uploadMissingCoversIfNeeded]);

  // Debounced auto-sync (~3s after any change)
  useEffect(() => {
    if (!enabled || !hasHydrated) return;
    if (!sync.dirty || !sync.recoveryKey || sync.status === 'conflict') return;

    const timer = window.setTimeout(() => {
      void syncNow();
    }, debounceMs);

    return () => window.clearTimeout(timer);
  }, [
    enabled,
    hasHydrated,
    sync.dirty,
    sync.recoveryKey,
    sync.status,
    appData,
    debounceMs,
    syncNow,
  ]);

  // Retry sync when coming back online
  useEffect(() => {
    if (!enabled) return;
    const handleOnline = () => {
      const st = useTripStore.getState().sync;
      if (st.dirty && st.recoveryKey && st.status !== 'conflict') {
        void syncNow();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [enabled, syncNow]);

  const resolveKeepLocal = useCallback(async () => {
    const state = useTripStore.getState();
    const key = state.sync.recoveryKey;
    const conflict = state.sync.conflict;
    if (!key || !conflict) return;

    syncingRef.current = true;
    updateSyncMeta({ status: 'syncing', lastError: null });
    try {
      const result = await adapter.pushVault(
        key,
        state.appData,
        conflict.cloudRevision,
      );
      updateSyncMeta({
        revision: result.revision,
        dirty: false,
        lastSyncedAt: Date.now(),
        status: 'synced',
        lastError: null,
        conflict: null,
      });
    } catch (err) {
      updateSyncMeta({
        status: err instanceof SyncConflictError ? 'conflict' : 'error',
        lastError:
          err instanceof Error ? err.message : 'Không thể đồng bộ bản trên máy.',
      });
    } finally {
      syncingRef.current = false;
    }
  }, [adapter, updateSyncMeta]);

  const resolveKeepCloud = useCallback(() => {
    const conflict = useTripStore.getState().sync.conflict;
    if (!conflict) return;
    applyCloudData(conflict.cloudData, conflict.cloudRevision, Date.now());
  }, [applyCloudData]);

  const value = useMemo<SyncContextValue>(
    () => ({
      enabled,
      adapter,
      syncNow,
      resolveKeepLocal,
      resolveKeepCloud,
      openRecoveryDialog: () => setRecoveryDialogOpen(true),
      recoveryDialogOpen,
      setRecoveryDialogOpen,
    }),
    [
      enabled,
      adapter,
      syncNow,
      resolveKeepLocal,
      resolveKeepCloud,
      recoveryDialogOpen,
    ],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useOptionalSync(): SyncContextValue | null {
  return useContext(SyncContext);
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync phải được dùng bên trong SyncProvider.');
  }
  return ctx;
}
