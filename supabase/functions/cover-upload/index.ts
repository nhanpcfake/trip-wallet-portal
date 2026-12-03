import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_IMAGE_BYTES = 307_200; // 300 KB safety ceiling for 200 KB target JPEG

async function sha256HexBytea(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `\\x${hex}`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server configuration' }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const key = typeof payload.key === 'string' ? payload.key.trim() : '';
  if (key.length < 43) {
    return jsonResponse({ error: 'Invalid recovery key' }, 403);
  }

  const keyHash = await sha256HexBytea(key);
  const { data: vault, error: vaultError } = await admin
    .from('vaults')
    .select('id')
    .eq('key_hash', keyHash)
    .maybeSingle();

  if (vaultError || !vault) {
    return jsonResponse({ error: 'Vault not found for recovery key' }, 403);
  }

  const action = payload.action;

  if (action === 'sign') {
    const tripId = typeof payload.tripId === 'string' ? payload.tripId.trim() : '';
    const contentType = payload.contentType;
    const sizeBytes = Number(payload.sizeBytes);

    if (!tripId || !/^[A-Za-z0-9_-]{8,80}$/.test(tripId)) {
      return jsonResponse({ error: 'Invalid tripId' }, 400);
    }
    if (contentType !== 'image/jpeg') {
      return jsonResponse({ error: 'Only image/jpeg is allowed' }, 400);
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: 'Cover image exceeds maximum allowed size' }, 400);
    }

    const path = `${vault.id}/${tripId}/${crypto.randomUUID()}.jpg`;
    const { data: signed, error: signError } = await admin.storage
      .from('trip-covers')
      .createSignedUploadUrl(path);

    if (signError || !signed) {
      return jsonResponse({ error: 'Failed to create signed upload URL' }, 500);
    }

    const { data: publicData } = admin.storage.from('trip-covers').getPublicUrl(path);

    return jsonResponse({
      uploadUrl: signed.signedUrl,
      publicUrl: publicData.publicUrl,
      path,
    });
  }

  if (action === 'delete') {
    const coverUrl = typeof payload.coverUrl === 'string' ? payload.coverUrl : '';
    const marker = '/storage/v1/object/public/trip-covers/';
    const idx = coverUrl.indexOf(marker);
    if (idx === -1) {
      return jsonResponse({ ok: true });
    }
    const objectPath = decodeURIComponent(coverUrl.slice(idx + marker.length));
    // Ensure a key can only delete objects inside its own vault directory
    if (!objectPath.startsWith(`${vault.id}/`)) {
      return jsonResponse({ error: 'Forbidden cover path' }, 403);
    }

    await admin.storage.from('trip-covers').remove([objectPath]);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unsupported action' }, 400);
});
