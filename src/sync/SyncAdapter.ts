import type { AppData, Category, Trip } from '@/domain';

export const COVER_SYNC_ERROR = 'Ảnh bìa chưa được sao lưu.';

export type ShareTtl = '24h' | '7d' | '30d';

export interface PushVaultResult {
  revision: number;
  updatedAt: string;
}

export interface PullVaultResult {
  data: AppData;
  revision: number;
  updatedAt: string;
}

export interface ShareLinkMeta {
  id: string;
  tripId: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface SharedTripView {
  trip: Trip;
  categories: Category[];
  updatedAt: string;
  expiresAt: string;
}

export interface ImageKitUploadAuth {
  publicKey: string;
  token: string;
  expire: number;
  signature: string;
  fileName: string;
  folder: string;
}

export interface CoverUploadUrlResult {
  uploadUrl: string;
  publicUrl: string;
  path: string;
  provider?: 'imagekit' | 'supabase';
  imagekit?: ImageKitUploadAuth;
}

export class SyncConflictError extends Error {
  constructor(message = 'Dữ liệu trên máy chủ đã thay đổi.') {
    super(message);
    this.name = 'SyncConflictError';
  }
}

export class SyncNetworkError extends Error {
  constructor(message = 'Không kết nối được máy chủ.') {
    super(message);
    this.name = 'SyncNetworkError';
  }
}

export interface SyncAdapter {
  // undefined: older server without status support. null: no phone linked.
  recoveryPhoneHint(vaultKey: string): Promise<string | null | undefined>;
  setPhoneRecovery(vaultKey: string, phone: string, pin: string): Promise<boolean>;
  recoverByPhone(phone: string, pin: string): Promise<string | null>;
  pushVault(
    key: string,
    data: AppData,
    expectedRevision: number,
  ): Promise<PushVaultResult>;
  pullVault(key: string): Promise<PullVaultResult | null>;
  createShare(
    key: string,
    tripId: string,
    token: string,
    ttl: ShareTtl,
  ): Promise<ShareLinkMeta>;
  listShares(key: string): Promise<ShareLinkMeta[]>;
  revokeShare(key: string, shareId: string): Promise<void>;
  viewShare(token: string): Promise<SharedTripView>;
  requestCoverUploadUrl(
    key: string,
    tripId: string,
    contentType: string,
    sizeBytes: number,
  ): Promise<CoverUploadUrlResult>;
  uploadCoverFile(
    uploadUrl: string,
    blob: Blob,
    contentType: string,
    imagekitAuth?: ImageKitUploadAuth,
  ): Promise<string | void>;
  deleteCoverFile?(key: string, coverUrl: string): Promise<void>;
}
