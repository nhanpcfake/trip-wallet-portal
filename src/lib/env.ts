export interface SupabaseConfig {
  url: string;
  key: string;
  isPublishableKey: boolean;
}

export function resolveSupabaseConfig(env: {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}): SupabaseConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  const key = publishableKey || anonKey;

  if (!url || !key) {
    return null;
  }

  return {
    url,
    key,
    isPublishableKey: key.startsWith('sb_publishable_'),
  };
}

export function getSupabaseConfig(): SupabaseConfig | null {
  return resolveSupabaseConfig(import.meta.env);
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}
