import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { type AppData, isValidAppData } from '@/domain';
import { type SupabaseConfig, getSupabaseConfig } from '@/lib/env';
import {
  type CoverUploadUrlResult,
  type ImageKitUploadAuth,
  type PullVaultResult,
  type PushVaultResult,
  type ShareLinkMeta,
  type ShareTtl,
  type SharedTripView,
  type SyncAdapter,
  SyncConflictError,
  SyncNetworkError,
} from './SyncAdapter';

function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message).toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('fetch') ||
      msg.includes('load failed')
    );
  }
  return false;
}

function throwMappedRpcError(error: { message?: string }): never {
  const msg = error.message ?? 'Lỗi máy chủ đồng bộ.';
  if (msg.includes('CONFLICT:')) {
    throw new SyncConflictError(msg);
  }
  if (isNetworkFailure(error)) {
    throw new SyncNetworkError('Không kết nối được máy chủ.');
  }
  throw new Error(msg);
}

export function buildEdgeFunctionHeaders(
  cfg: SupabaseConfig,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: cfg.key,
  };
  if (!cfg.isPublishableKey) {
    headers.Authorization = `Bearer ${cfg.key}`;
  }
  return headers;
}

export class SupabaseSyncAdapter implements SyncAdapter {
  private client: SupabaseClient | null = null;
  private clientConfigKey: string | null = null;

  private getClient(): SupabaseClient {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      throw new SyncNetworkError('Chưa cấu hình biến môi trường Supabase.');
    }
    const configKey = `${cfg.url}|${cfg.key}`;
    if (this.client && this.clientConfigKey === configKey) {
      return this.client;
    }
    this.client = createClient(cfg.url, cfg.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    this.clientConfigKey = configKey;
    return this.client;
  }

  async recoveryPhoneHint(vaultKey: string): Promise<string | null | undefined> {
    const client = this.getClient();
    const capabilities = await client.rpc('ping');
    if (capabilities.error) throwMappedRpcError(capabilities.error);
    if (!capabilities.data?.recovery_phone_hint) return undefined;
    const result = await client.rpc('recovery_phone_hint', { vault_key: vaultKey });
    if (result.error?.code === 'PGRST202') return undefined;
    if (result.error) throwMappedRpcError(result.error);
    return typeof result.data === 'string' ? result.data : null;
  }

  async setPhoneRecovery(vaultKey: string, phone: string, pin: string) {
    const result = await this.getClient().rpc('set_phone_recovery', {
      vault_key: vaultKey, phone, pin,
    });
    if (result.error) throwMappedRpcError(result.error);
    return result.data === true;
  }

  async recoverByPhone(phone: string, pin: string): Promise<string | null> {
    const result = await this.getClient().rpc('recover_by_phone', { phone, pin });
    if (result.error) throwMappedRpcError(result.error);
    return typeof result.data === 'string' ? result.data : null;
  }

  async pushVault(
    key: string,
    data: AppData,
    expectedRevision: number,
  ): Promise<PushVaultResult> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('push_vault', {
        key,
        data,
        expected_revision: expectedRevision,
      });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }

    const row = res.data as { revision: number; updated_at: string };
    return {
      revision: row.revision,
      updatedAt: row.updated_at,
    };
  }

  async pullVault(key: string): Promise<PullVaultResult | null> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('pull_vault', { key });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }

    if (!res.data) {
      return null;
    }

    const row = res.data as {
      data: unknown;
      revision: number;
      updated_at: string;
    };

    if (!isValidAppData(row.data)) {
      throw new Error('Dữ liệu trên máy chủ không đúng định dạng Trip Wallet.');
    }

    return {
      data: row.data,
      revision: row.revision,
      updatedAt: row.updated_at,
    };
  }

  async createShare(
    key: string,
    tripId: string,
    token: string,
    ttl: ShareTtl,
  ): Promise<ShareLinkMeta> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('create_share', {
        key,
        trip_id: tripId,
        token,
        ttl,
      });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }

    const row = res.data as {
      id: string;
      trip_id: string;
      expires_at: string;
      revoked_at: string | null;
      created_at: string;
    };

    return {
      id: row.id,
      tripId: row.trip_id,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    };
  }

  async listShares(key: string): Promise<ShareLinkMeta[]> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('list_shares', { key });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }

    const list = (res.data ?? []) as Array<{
      id: string;
      trip_id: string;
      expires_at: string;
      revoked_at: string | null;
      created_at: string;
    }>;

    return list.map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    }));
  }

  async revokeShare(key: string, shareId: string): Promise<void> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('revoke_share', { key, share_id: shareId });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }
  }

  async viewShare(token: string): Promise<SharedTripView> {
    const client = this.getClient();
    let res;
    try {
      res = await client.rpc('view_share', { token });
    } catch (err) {
      if (isNetworkFailure(err)) {
        throw new SyncNetworkError();
      }
      throw err;
    }

    if (res.error) {
      throwMappedRpcError(res.error);
    }

    const row = res.data as {
      trip: SharedTripView['trip'];
      categories: SharedTripView['categories'];
      updated_at: string;
      expires_at: string;
    };

    return {
      trip: row.trip,
      categories: row.categories,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
    };
  }

  async requestCoverUploadUrl(
    key: string,
    tripId: string,
    contentType: string,
    sizeBytes: number,
  ): Promise<CoverUploadUrlResult> {
    const cfg = getSupabaseConfig();
    if (!cfg) {
      throw new SyncNetworkError('Chưa cấu hình Supabase.');
    }

    let response: Response;
    try {
      response = await fetch(`${cfg.url}/functions/v1/trip-covers`, {
        method: 'POST',
        headers: buildEdgeFunctionHeaders(cfg),
        body: JSON.stringify({
          action: 'sign',
          key,
          tripId,
          contentType,
          sizeBytes,
        }),
      });
    } catch {
      throw new SyncNetworkError('Không kết nối được Edge Function.');
    }

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      throw new Error(errBody?.error ?? 'Không thể cấp URL tải ảnh bìa.');
    }

    return (await response.json()) as CoverUploadUrlResult;
  }

  async uploadCoverFile(
    uploadUrl: string,
    blob: Blob,
    contentType: string,
    imagekitAuth?: ImageKitUploadAuth,
  ): Promise<string | void> {
    if (imagekitAuth) {
      const formData = new FormData();
      formData.append('file', blob, imagekitAuth.fileName);
      formData.append('fileName', imagekitAuth.fileName);
      formData.append('folder', imagekitAuth.folder);
      formData.append('publicKey', imagekitAuth.publicKey);
      formData.append('token', imagekitAuth.token);
      formData.append('expire', String(imagekitAuth.expire));
      formData.append('signature', imagekitAuth.signature);
      formData.append('useUniqueFileName', 'false');

      let response: Response;
      try {
        response = await fetch(uploadUrl, {
          method: 'POST',
          body: formData,
        });
      } catch {
        throw new SyncNetworkError('Không thể tải ảnh bìa lên ImageKit.');
      }
      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.message ?? 'Upload ảnh bìa lên ImageKit thất bại.');
      }
      const data = (await response.json().catch(() => null)) as { url?: unknown } | null;
      return typeof data?.url === 'string' && data.url.trim() !== '' ? data.url : undefined;
    }

    let response: Response;
    try {
      response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: blob,
      });
    } catch {
      throw new SyncNetworkError('Không thể tải ảnh bìa lên Storage.');
    }
    if (!response.ok) {
      throw new Error('Upload ảnh bìa thất bại.');
    }
  }

  async deleteCoverFile(key: string, coverUrl: string): Promise<void> {
    const cfg = getSupabaseConfig();
    if (!cfg) return;
    try {
      await fetch(`${cfg.url}/functions/v1/trip-covers`, {
        method: 'POST',
        headers: buildEdgeFunctionHeaders(cfg),
        body: JSON.stringify({
          action: 'delete',
          key,
          coverUrl,
        }),
      });
    } catch {
      // Ignore deletion errors when offline
    }
  }
}

export const defaultSupabaseAdapter = new SupabaseSyncAdapter();
