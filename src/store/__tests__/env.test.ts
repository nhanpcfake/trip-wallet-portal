import { describe, expect, it } from 'vitest';
import { resolveSupabaseConfig } from '@/lib/env';
import { buildEdgeFunctionHeaders } from '@/sync/SupabaseSyncAdapter';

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
