export function generateRandomSecretBase64Url(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function isValidSecretBase64Url(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 43 && /^[A-Za-z0-9_-]+$/.test(trimmed);
}

export function extractFragmentToken(hash: string, key: 'k' | 't'): string | null {
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!clean) return null;
  const params = new URLSearchParams(clean);
  const val = params.get(key);
  return val ? val.trim() : null;
}

export function parseRestoreInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes('#')) {
    const hashPart = trimmed.slice(trimmed.indexOf('#'));
    const extracted = extractFragmentToken(hashPart, 'k');
    return extracted && isValidSecretBase64Url(extracted) ? extracted : null;
  }

  return isValidSecretBase64Url(trimmed) ? trimmed : null;
}

export function buildRestoreLink(recoveryKey: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/restore#k=${recoveryKey}`;
}

export function buildShareLink(token: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/s#t=${token}`;
}
