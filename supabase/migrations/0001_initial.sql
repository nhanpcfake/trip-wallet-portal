-- Trip Wallet initial schema & security-definer RPCs
-- Note: RLS is enabled on both tables with NO policies and revoked direct privileges,
-- so anon/authenticated clients can never query or mutate tables directly.

create table if not exists public.vaults (
  id uuid primary key default gen_random_uuid(),
  key_hash bytea not null unique,
  data jsonb not null,
  revision int not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references public.vaults(id) on delete cascade,
  trip_id text not null,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_share_links_vault_id on public.share_links(vault_id);

alter table public.vaults enable row level security;
alter table public.share_links enable row level security;

revoke all on table public.vaults from anon, authenticated, public;
revoke all on table public.share_links from anon, authenticated, public;

-- Helper validation inside functions:
-- sha256(convert_to(key, 'UTF8')) uses PostgreSQL built-in pg_catalog.sha256.

create or replace function public.push_vault(
  key text,
  data jsonb,
  expected_revision int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key_hash bytea;
  v_vault_id uuid;
  v_current_rev int;
  v_updated_at timestamptz;
begin
  if key is null or char_length(key) < 43 then
    raise exception 'INVALID_KEY: Khóa khôi phục phải có ít nhất 43 ký tự.';
  end if;

  if data is null then
    raise exception 'INVALID_DATA: Dữ liệu không được để trống.';
  end if;

  if octet_length(convert_to(data::text, 'UTF8')) > 1048576 then
    raise exception 'PAYLOAD_TOO_LARGE: Dữ liệu vượt quá giới hạn 1 MB.';
  end if;

  if expected_revision is null or expected_revision < 0 then
    raise exception 'INVALID_REVISION: Revision kỳ vọng không hợp lệ.';
  end if;

  v_key_hash := sha256(convert_to(key, 'UTF8'));

  select v.id, v.revision
  into v_vault_id, v_current_rev
  from public.vaults v
  where v.key_hash = v_key_hash
  for update;

  if not found then
    if expected_revision <> 0 then
      raise exception 'CONFLICT: Phiên bản dữ liệu không khớp với máy chủ.';
    end if;

    insert into public.vaults (key_hash, data, revision, updated_at)
    values (v_key_hash, push_vault.data, 1, now())
    returning revision, updated_at into v_current_rev, v_updated_at;

    return jsonb_build_object(
      'revision', v_current_rev,
      'updated_at', v_updated_at
    );
  end if;

  if v_current_rev <> expected_revision then
    raise exception 'CONFLICT: Dữ liệu trên máy chủ đã thay đổi (server %, expected %).', v_current_rev, expected_revision;
  end if;

  update public.vaults v
  set
    data = push_vault.data,
    revision = v_current_rev + 1,
    updated_at = now()
  where v.id = v_vault_id
  returning v.revision, v.updated_at into v_current_rev, v_updated_at;

  return jsonb_build_object(
    'revision', v_current_rev,
    'updated_at', v_updated_at
  );
end;
$$;

create or replace function public.pull_vault(key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key_hash bytea;
  v_data jsonb;
  v_revision int;
  v_updated_at timestamptz;
begin
  if key is null or char_length(key) < 43 then
    raise exception 'INVALID_KEY: Khóa khôi phục phải có ít nhất 43 ký tự.';
  end if;

  v_key_hash := sha256(convert_to(key, 'UTF8'));

  select v.data, v.revision, v.updated_at
  into v_data, v_revision, v_updated_at
  from public.vaults v
  where v.key_hash = v_key_hash;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'data', v_data,
    'revision', v_revision,
    'updated_at', v_updated_at
  );
end;
$$;

create or replace function public.create_share(
  key text,
  trip_id text,
  token text,
  ttl text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key_hash bytea;
  v_token_hash bytea;
  v_vault_id uuid;
  v_data jsonb;
  v_interval interval;
  v_share_id uuid;
  v_expires_at timestamptz;
  v_created_at timestamptz;
begin
  if key is null or char_length(key) < 43 then
    raise exception 'INVALID_KEY: Khóa khôi phục phải có ít nhất 43 ký tự.';
  end if;

  if token is null or char_length(token) < 43 then
    raise exception 'INVALID_TOKEN: Token chia sẻ phải có ít nhất 43 ký tự.';
  end if;

  if ttl = '24h' then
    v_interval := interval '24 hours';
  elsif ttl = '7d' then
    v_interval := interval '7 days';
  elsif ttl = '30d' then
    v_interval := interval '30 days';
  else
    raise exception 'INVALID_TTL: Thời hạn chỉ hỗ trợ 24h, 7d hoặc 30d.';
  end if;

  v_key_hash := sha256(convert_to(key, 'UTF8'));
  v_token_hash := sha256(convert_to(token, 'UTF8'));

  select v.id, v.data
  into v_vault_id, v_data
  from public.vaults v
  where v.key_hash = v_key_hash;

  if not found then
    raise exception 'NOT_FOUND: Cần đồng bộ dữ liệu trước khi tạo link chia sẻ.';
  end if;

  if not ((v_data -> 'trips') ? create_share.trip_id) then
    raise exception 'TRIP_NOT_FOUND: Không tìm thấy chuyến đi trên máy chủ.';
  end if;

  insert into public.share_links (vault_id, trip_id, token_hash, expires_at)
  values (v_vault_id, create_share.trip_id, v_token_hash, now() + v_interval)
  returning id, expires_at, created_at into v_share_id, v_expires_at, v_created_at;

  return jsonb_build_object(
    'id', v_share_id,
    'trip_id', create_share.trip_id,
    'expires_at', v_expires_at,
    'revoked_at', null,
    'created_at', v_created_at
  );
end;
$$;

create or replace function public.list_shares(key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key_hash bytea;
  v_vault_id uuid;
  v_result jsonb;
begin
  if key is null or char_length(key) < 43 then
    raise exception 'INVALID_KEY: Khóa khôi phục phải có ít nhất 43 ký tự.';
  end if;

  v_key_hash := sha256(convert_to(key, 'UTF8'));

  select v.id into v_vault_id
  from public.vaults v
  where v.key_hash = v_key_hash;

  if not found then
    return '[]'::jsonb;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'trip_id', s.trip_id,
        'expires_at', s.expires_at,
        'revoked_at', s.revoked_at,
        'created_at', s.created_at
      )
      order by s.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.share_links s
  where s.vault_id = v_vault_id;

  return v_result;
end;
$$;

create or replace function public.revoke_share(key text, share_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key_hash bytea;
  v_vault_id uuid;
begin
  if key is null or char_length(key) < 43 then
    raise exception 'INVALID_KEY: Khóa khôi phục phải có ít nhất 43 ký tự.';
  end if;

  v_key_hash := sha256(convert_to(key, 'UTF8'));

  select v.id into v_vault_id
  from public.vaults v
  where v.key_hash = v_key_hash;

  if not found then
    raise exception 'NOT_FOUND: Không tìm thấy vault.';
  end if;

  update public.share_links s
  set revoked_at = coalesce(s.revoked_at, now())
  where s.id = revoke_share.share_id
    and s.vault_id = v_vault_id;

  if not found then
    raise exception 'NOT_FOUND: Không tìm thấy link chia sẻ.';
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.view_share(token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token_hash bytea;
  v_trip_id text;
  v_trip jsonb;
  v_categories jsonb;
  v_updated_at timestamptz;
  v_expires_at timestamptz;
begin
  if token is null or char_length(token) < 43 then
    raise exception 'SHARE_UNAVAILABLE: Liên kết chia sẻ không hợp lệ, đã hết hạn hoặc đã bị thu hồi.';
  end if;

  v_token_hash := sha256(convert_to(token, 'UTF8'));

  select
    s.trip_id,
    (v.data -> 'trips') -> s.trip_id,
    v.data -> 'categories',
    v.updated_at,
    s.expires_at
  into
    v_trip_id,
    v_trip,
    v_categories,
    v_updated_at,
    v_expires_at
  from public.share_links s
  join public.vaults v on v.id = s.vault_id
  where s.token_hash = v_token_hash
    and s.revoked_at is null
    and s.expires_at > now();

  if not found or v_trip is null then
    raise exception 'SHARE_UNAVAILABLE: Liên kết chia sẻ không hợp lệ, đã hết hạn hoặc đã bị thu hồi.';
  end if;

  return jsonb_build_object(
    'trip', v_trip,
    'categories', coalesce(v_categories, '[]'::jsonb),
    'updated_at', v_updated_at,
    'expires_at', v_expires_at
  );
end;
$$;

create or replace function public.ping()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'has_vaults', exists(select 1 from public.vaults limit 1),
    'ts', now()
  );
$$;

revoke all on function public.push_vault(text, jsonb, int) from public;
revoke all on function public.pull_vault(text) from public;
revoke all on function public.create_share(text, text, text, text) from public;
revoke all on function public.list_shares(text) from public;
revoke all on function public.revoke_share(text, uuid) from public;
revoke all on function public.view_share(text) from public;
revoke all on function public.ping() from public;

grant execute on function public.push_vault(text, jsonb, int) to anon, authenticated;
grant execute on function public.pull_vault(text) to anon, authenticated;
grant execute on function public.create_share(text, text, text, text) to anon, authenticated;
grant execute on function public.list_shares(text) to anon, authenticated;
grant execute on function public.revoke_share(text, uuid) to anon, authenticated;
grant execute on function public.view_share(text) to anon, authenticated;
grant execute on function public.ping() to anon, authenticated;
