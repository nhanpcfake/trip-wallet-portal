import { type AppData, isValidAppData } from '@/domain';
import { getLocalCover } from '@/storage/idb';

export interface AppDataBackupFile extends AppData {
  coverDataUrls?: Record<string, string>;
}

export async function buildBackupJson(appData: AppData): Promise<string> {
  const coverDataUrls: Record<string, string> = {};

  for (const trip of Object.values(appData.trips)) {
    if (trip.coverLocalId && !coverDataUrls[trip.coverLocalId]) {
      const dataUrl = await getLocalCover(trip.coverLocalId);
      if (dataUrl) {
        coverDataUrls[trip.coverLocalId] = dataUrl;
      }
    }
  }

  const payload: AppDataBackupFile = {
    schemaVersion: appData.schemaVersion,
    activeTripId: appData.activeTripId,
    trips: appData.trips,
    categories: appData.categories,
    ...(Object.keys(coverDataUrls).length > 0 ? { coverDataUrls } : {}),
  };

  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): {
  appData: AppData;
  coverDataUrls: Record<string, string>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File không đúng định dạng JSON.');
  }

  if (!isValidAppData(parsed)) {
    throw new Error('Cấu trúc dữ liệu JSON không hợp lệ hoặc sai phiên bản schema.');
  }

  if (parsed.activeTripId !== null && !parsed.trips[parsed.activeTripId]) {
    throw new Error('Dữ liệu JSON lỗi: activeTripId không tồn tại trong trips.');
  }

  const record = parsed as unknown as Record<string, unknown>;
  const coverDataUrls: Record<string, string> = {};
  if (record.coverDataUrls !== undefined) {
    if (
      !record.coverDataUrls ||
      typeof record.coverDataUrls !== 'object' ||
      Array.isArray(record.coverDataUrls)
    ) {
      throw new Error('Trường coverDataUrls trong file sao lưu không hợp lệ.');
    }
    for (const [id, val] of Object.entries(
      record.coverDataUrls as Record<string, unknown>,
    )) {
      if (typeof val !== 'string' || !val.startsWith('data:image/')) {
        throw new Error('Dữ liệu ảnh bìa nhúng không hợp lệ.');
      }
      coverDataUrls[id] = val;
    }
  }

  const appData: AppData = {
    schemaVersion: 1,
    activeTripId: parsed.activeTripId,
    trips: parsed.trips,
    categories: parsed.categories,
  };

  return { appData, coverDataUrls };
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
