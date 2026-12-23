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
  COVER_SYNC_ERROR,
  type SyncAdapter,
  SyncConflictError,
} from './SyncAdapter';
import { defaultSupabaseAdapter } from './SupabaseSyncAdapter';
import { generateRandomSecretBase64Url } from './keys';

type RecoveryDialogSource = 'first-trip' | 'settings' | 'phone-status' | 'token' | null;

interface SyncContextValue {
  enabled: boolean;
  adapter: SyncAdapter;
  syncNow: () => Promise<boolean>;
  resolveKeepLocal: () => Promise<void>;
  resolveKeepCloud: () => void;
  recoveryDialogSource: RecoveryDialogSource;
  setRecoveryDialogSource: (source: RecoveryDialogSource) => void;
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

  const [recoveryDialogSource, setRecoveryDialogSource] = useState<RecoveryDialogSource>(null);
  const syncingRef = useRef(false);

  // Auto-generate recovery key when first trip is created and sync is enabled
  useEffect(() => {
    if (!enabled || !hasHydrated) return;
    const tripCount = Object.keys(appData.trips).length;
    if (tripCount > 0 && !sync.recoveryKey) {
      const key = generateRandomSecretBase64Url();
      setRecoveryKey(key);
      if (!sync.recoveryPromptDismissed) {
        setRecoveryDialogSource('first-trip');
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

  // Repair old snapshots that were marked synced before their cover was uploaded.
  useEffect(() => {
    if (!enabled || !hasHydrated || !sync.recoveryKey || sync.dirty || sync.status !== 'synced') return;
    let active = true;
    const checkLocalCovers = async () => {
      for (const trip of Object.values(appData.trips)) {
        if (trip.coverLocalId && !trip.coverUrl && (await getLocalCover(trip.coverLocalId))) {
          if (active) updateSyncMeta({ dirty: true });
          return;
        }
      }
    };
    void checkLocalCovers().catch(() => {
      if (active) updateSyncMeta({ status: 'error', lastError: 'Không đọc được ảnh bìa trên máy.' });
    });
    return () => { active = false; };
  }, [enabled, hasHydrated, sync.recoveryKey, sync.dirty, sync.status, appData, updateSyncMeta]);

  const uploadMissingCovers = useCallback(async (key: string) => {
    let failed = false;
    for (const trip of Object.values(useTripStore.getState().appData.trips)) {
      if (!trip.coverLocalId || trip.coverUrl) continue;
      try {
        const dataUrl = await getLocalCover(trip.coverLocalId);
        if (!dataUrl) continue;
        const blob = dataUrlToJpegBlob(dataUrl);
        const signed = await adapter.requestCoverUploadUrl(key, trip.id, 'image/jpeg', blob.size);
        const uploadedUrl = await adapter.uploadCoverFile(
          signed.uploadUrl,
          blob,
          'image/jpeg',
          signed.imagekit,
        );
        const nextCoverUrl =
          typeof uploadedUrl === 'string' && uploadedUrl.trim() !== ''
            ? uploadedUrl
            : signed.publicUrl;
        // Edits, cover replacements and vault restores can happen during upload.
        useTripStore.setState((state) => {
          const current = state.appData.trips[trip.id];
          if (state.sync.recoveryKey !== key || current?.coverLocalId !== trip.coverLocalId) return state;
          return {
            appData: {
              ...state.appData,
              trips: {
                ...state.appData.trips,
                [trip.id]: { ...current, coverUrl: nextCoverUrl },
              },
            },
            sync: { ...state.sync, dirty: true },
          };
        });
      } catch {
        failed = true;
      }
    }
    return failed;
  }, [adapter]);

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
      // The signing function requires an existing vault. Save the first snapshot
      // before requesting upload URLs, then persist the returned public URLs.
      const needsCoverUpload = Object.values(state.appData.trips).some(
        (trip) => trip.coverLocalId && !trip.coverUrl,
      );
      let baseRevision = state.sync.revision;
      if (needsCoverUpload && baseRevision !== 0) {
        // Local revision says synced, but the vault may be missing on this server
        // (new project, reset database). Re-create it so cover signing can succeed.
        const cloud = await adapter.pullVault(key);
        if (useTripStore.getState().sync.recoveryKey !== key) return false;
        if (!cloud) {
          baseRevision = 0;
          updateSyncMeta({ revision: 0 });
        }
      }
      const bootstrap = baseRevision === 0 && needsCoverUpload;
      if (bootstrap) {
        const created = await adapter.pushVault(key, state.appData, 0);
        if (useTripStore.getState().sync.recoveryKey !== key) return false;
        updateSyncMeta({ revision: created.revision });
      }

      const coverFailed = await uploadMissingCovers(key);
      const latest = useTripStore.getState();
      if (latest.sync.recoveryKey !== key) return false;
      const revision = bootstrap && latest.appData === state.appData
        ? latest.sync.revision
        : (await adapter.pushVault(key, latest.appData, latest.sync.revision)).revision;

      const current = useTripStore.getState();
      if (current.sync.recoveryKey !== key) return false;
      updateSyncMeta({
        revision,
        dirty: current.appData !== latest.appData,
        lastSyncedAt: Date.now(),
        status: coverFailed ? 'error' : 'synced',
        lastError: coverFailed ? COVER_SYNC_ERROR : null,
        conflict: null,
      });
      return !coverFailed;
    } catch (err) {
      if (useTripStore.getState().sync.recoveryKey !== key) return false;
      if (err instanceof SyncConflictError) {
        try {
          const cloud = await adapter.pullVault(key);
          if (useTripStore.getState().sync.recoveryKey !== key) return false;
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
  }, [adapter, enabled, updateSyncMeta, uploadMissingCovers]);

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
      if ((st.dirty || st.status === 'error') && st.recoveryKey && st.status !== 'conflict') {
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
      recoveryDialogSource,
      setRecoveryDialogSource,
    }),
    [
      enabled,
      adapter,
      syncNow,
      resolveKeepLocal,
      resolveKeepCloud,
      recoveryDialogSource,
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
