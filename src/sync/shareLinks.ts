import { getShareToken, saveShareToken, type StoredShareToken } from '@/storage/idb';
import type { ShareLinkMeta, ShareTtl, SyncAdapter } from './SyncAdapter';
import { generateRandomSecretBase64Url } from './keys';

export const TTL_OPTIONS: { value: ShareTtl; label: string; days: number }[] = [
  { value: '24h', label: '24 giờ', days: 1 },
  { value: '7d', label: '7 ngày', days: 7 },
  { value: '30d', label: '30 ngày', days: 30 },
];

export async function reusableShare(list: ShareLinkMeta[], tripId: string, ttl: ShareTtl) {
  const days = TTL_OPTIONS.find(option => option.value === ttl)!.days;
  // A different lifetime can accidentally grant access for longer than requested.
  const candidates = list.filter(item => {
    const end = Date.parse(item.expiresAt);
    const duration = end - Date.parse(item.createdAt);
    return item.tripId === tripId && !item.revokedAt && end > Date.now() &&
      Math.abs(duration - days * 86400000) < 1000;
  }).sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt));

  for (const item of candidates) {
    const saved = await getShareToken(item.id);
    if (saved?.tripId === tripId && saved.shareId === item.id && saved.token) {
      return { ...saved, expiresAt: item.expiresAt };
    }
  }
  return null;
}

export async function createShareLink(
  adapter: SyncAdapter, key: string, tripId: string, ttl: ShareTtl, syncNow: () => Promise<boolean>,
) {
  if (!await syncNow()) {
    throw new Error('Chưa đồng bộ được chuyến đi. Vui lòng thử lại trước khi tạo link.');
  }
  const token = generateRandomSecretBase64Url();
  const created = await adapter.createShare(key, tripId, token, ttl);
  const stored: StoredShareToken = {
    shareId: created.id, tripId: created.tripId, token,
    expiresAt: created.expiresAt, createdAt: created.createdAt,
  };
  try {
    await saveShareToken(stored);
  } catch {
    await adapter.revokeShare(key, created.id);
    throw new Error('Không thể lưu link trên thiết bị. Link vừa tạo đã được thu hồi.');
  }
  return { created, stored };
}
