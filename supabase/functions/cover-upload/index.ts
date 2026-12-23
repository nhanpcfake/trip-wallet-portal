import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_IMAGE_BYTES = 307_200; // 300 KB safety ceiling for 200 KB target JPEG
const IMAGEKIT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';
const IMAGEKIT_API_URL = 'https://api.imagekit.io/v1';

async function sha256HexBytea(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `\\x${hex}`;
}

async function hmacSha1Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getImageKitConfig() {
  const publicKey = Deno.env.get('IMAGEKIT_PUBLIC_KEY')?.trim() ?? '';
  const privateKey = Deno.env.get('IMAGEKIT_PRIVATE_KEY')?.trim() ?? '';
  const urlEndpoint = (Deno.env.get('IMAGEKIT_URL_ENDPOINT')?.trim() ?? '').replace(/\/+$/, '');
  if (!publicKey || !privateKey || !urlEndpoint) {
    return null;
  }
  return { publicKey, privateKey, urlEndpoint };
}

function imageKitBasicAuth(privateKey: string): string {
  return `Basic ${btoa(`${privateKey}:`)}`;
}

async function deleteImageKitFileByUrl(
  cfg: { privateKey: string; urlEndpoint: string },
  coverUrl: string,
  vaultId: string,
): Promise<boolean> {
  const endpointPrefix = `${cfg.urlEndpoint}/`;
  if (!coverUrl.startsWith(endpointPrefix)) {
    return false;
  }

  let objectPath: string;
  try {
    const parsed = new URL(coverUrl);
    const endpointParsed = new URL(cfg.urlEndpoint);
    const endpointBase = endpointParsed.pathname.replace(/\/+$/, '');
    const rawPath = parsed.pathname.startsWith(endpointBase)
      ? parsed.pathname.slice(endpointBase.length)
      : parsed.pathname;
    objectPath = decodeURIComponent(rawPath);
  } catch {
    return false;
  }

  const allowedPrefix = `/trip-covers/${vaultId}/`;
  if (!objectPath.startsWith(allowedPrefix)) {
    throw new Error('FORBIDDEN_COVER_PATH');
  }

  const lastSlash = objectPath.lastIndexOf('/');
  const folder = objectPath.slice(0, lastSlash);
  const name = objectPath.slice(lastSlash + 1);
  if (!folder || !name) {
    return true;
  }

  const query = new URLSearchParams({ path: folder, name });
  const listRes = await fetch(`${IMAGEKIT_API_URL}/files?${query.toString()}`, {
    method: 'GET',
    headers: { Authorization: imageKitBasicAuth(cfg.privateKey) },
  });
  if (!listRes.ok) {
    return true;
  }

  const files = (await listRes.json().catch(() => [])) as Array<{
    fileId?: string;
    filePath?: string;
  }>;
  const target = files.find(
    (f) => f.fileId && f.filePath === objectPath && f.filePath.startsWith(allowedPrefix),
  );
  if (!target?.fileId) {
    return true;
  }

  await fetch(`${IMAGEKIT_API_URL}/files/${encodeURIComponent(target.fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: imageKitBasicAuth(cfg.privateKey) },
  });
  return true;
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
  const { data: vaultRow, error: vaultError } = await admin
    .from('vaults')
    .select('id')
    .eq('key_hash', keyHash)
    .maybeSingle();

  let vaultExists = !!vaultRow;
  if (vaultError) {
    // Direct table lookup failed (service_role has no table grant). The public RPC is
    // granted to anon, so call it with the anon key like the app does.
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const rpcClient = anonKey
      ? createClient(supabaseUrl, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : admin;
    const { data: pulled, error: rpcError } = await rpcClient.rpc('pull_vault', { key });
    if (rpcError) {
      return jsonResponse(
        { error: `Vault lookup failed: ${vaultError.message} | ${rpcError.message}` },
        500,
      );
    }
    vaultExists = !!pulled;
  }

  if (!vaultExists) {
    return jsonResponse({ error: 'Vault not found for recovery key' }, 403);
  }

  // Stable, non-reversible per-vault folder id derived from the key hash.
  const vault = { id: keyHash.slice(2, 34), legacyId: vaultRow?.id as string | undefined };

  const action = payload.action;
  const imageKit = getImageKitConfig();

  if (action === 'sign') {
    if (!imageKit) {
      return jsonResponse({ error: 'Missing ImageKit server configuration' }, 500);
    }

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

    const folder = `/trip-covers/${vault.id}/${tripId}`;
    const fileName = `${crypto.randomUUID()}.jpg`;
    const path = `${folder}/${fileName}`;
    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 600; // 10 minutes
    const signature = await hmacSha1Hex(imageKit.privateKey, `${token}${expire}`);

    return jsonResponse({
      provider: 'imagekit',
      uploadUrl: IMAGEKIT_UPLOAD_URL,
      publicUrl: `${imageKit.urlEndpoint}${path}`,
      path,
      imagekit: {
        publicKey: imageKit.publicKey,
        token,
        expire,
        signature,
        fileName,
        folder,
      },
    });
  }

  if (action === 'delete') {
    const coverUrl = typeof payload.coverUrl === 'string' ? payload.coverUrl : '';

    if (imageKit) {
      try {
        const handled = await deleteImageKitFileByUrl(imageKit, coverUrl, vault.id);
        if (handled) {
          return jsonResponse({ ok: true });
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN_COVER_PATH') {
          return jsonResponse({ error: 'Forbidden cover path' }, 403);
        }
      }
    }

    // Legacy cleanup for covers previously stored in Supabase Storage
    const marker = '/storage/v1/object/public/trip-covers/';
    const idx = coverUrl.indexOf(marker);
    if (idx === -1) {
      return jsonResponse({ ok: true });
    }
    const objectPath = decodeURIComponent(coverUrl.slice(idx + marker.length));
    // Ensure a key can only delete objects inside its own vault directory
    if (!vault.legacyId || !objectPath.startsWith(`${vault.legacyId}/`)) {
      return jsonResponse({ error: 'Forbidden cover path' }, 403);
    }

    await admin.storage.from('trip-covers').remove([objectPath]);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unsupported action' }, 400);
});
