import { describe, expect, it, vi } from 'vitest';
import { resolveSupabaseConfig } from '@/lib/env';
import { buildEdgeFunctionHeaders, SupabaseSyncAdapter } from '@/sync/SupabaseSyncAdapter';

describe('Supabase env config & publishable key header adaptation', () => {
  it('prefers VITE_SUPABASE_PUBLISHABLE_KEY and strips trailing slash on URL', () => {
    const cfg = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://pxwkawzjkhzihhpfzxhq.supabase.co/',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_123',
      VITE_SUPABASE_ANON_KEY: 'eyJlegacy',
    });

    expect(cfg).toEqual({
      url: 'https://pxwkawzjkhzihhpfzxhq.supabase.co',
      key: 'sb_publishable_demo_123',
      isPublishableKey: true,
    });

    const headers = buildEdgeFunctionHeaders(cfg!);
    expect(headers).toEqual({
      'Content-Type': 'application/json',
      apikey: 'sb_publishable_demo_123',
    });
    expect(headers.Authorization).toBeUndefined();
  });

  it('falls back to VITE_SUPABASE_ANON_KEY and includes Bearer header for JWT keys', () => {
    const cfg = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'eyJlegacy_jwt',
    });

    expect(cfg).toEqual({
      url: 'https://example.supabase.co',
      key: 'eyJlegacy_jwt',
      isPublishableKey: false,
    });

    const headers = buildEdgeFunctionHeaders(cfg!);
    expect(headers).toEqual({
      'Content-Type': 'application/json',
      apikey: 'eyJlegacy_jwt',
      Authorization: 'Bearer eyJlegacy_jwt',
    });
  });

  it('returns null when URL or key is missing', () => {
    expect(resolveSupabaseConfig({ VITE_SUPABASE_URL: 'https://a.supabase.co' })).toBeNull();
    expect(resolveSupabaseConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' })).toBeNull();
  });
});


it('skips phone hints on older servers and reads them after migration', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(Response.json({ ok: true, recovery_phone_hint: true }))
    .mockResolvedValueOnce(Response.json('0912 *** 678'));
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_demo');
  vi.stubGlobal('fetch', request);
  try {
    const adapter = new SupabaseSyncAdapter();
    expect(await adapter.recoveryPhoneHint('test')).toBeUndefined();
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0][0])).toMatch(/rpc\/ping$/);
    expect(await adapter.recoveryPhoneHint('test')).toBe('0912 *** 678');
    expect(String(request.mock.calls[2][0])).toMatch(/rpc\/recovery_phone_hint$/);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
