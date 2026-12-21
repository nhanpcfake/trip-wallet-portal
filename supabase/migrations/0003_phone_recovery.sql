-- Keep recovery material outside the PostgREST schema.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists wallet_private;
revoke all on schema wallet_private from public, anon, authenticated;

create table wallet_private.recovery_secret (
  singleton boolean primary key check (singleton),
  secret bytea not null
);
insert into wallet_private.recovery_secret values (true, extensions.gen_random_bytes(32));

create table wallet_private.phone_recovery (
  vault_id uuid primary key references public.vaults(id) on delete cascade,
  phone_id bytea unique not null,
  pin_hash text not null,
  encrypted_key bytea not null,
  failures integer not null default 0,
  retry_after timestamptz
);
revoke all on all tables in schema wallet_private from public, anon, authenticated;

-- Only the holder of the original vault key can enroll or replace a PIN.
create function public.set_phone_recovery(vault_key text, phone text, pin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  pepper bytea;
  phone_digest bytea;
  credential text;
begin
  if phone is null or phone !~ '^0[35789][0-9]{8}$' or pin is null or pin !~ '^[0-9]{4}$'
     or vault_key is null or vault_key !~ '^[A-Za-z0-9_-]{43,}$' then
    return false;
  end if;
  select id into owner_id from public.vaults
    where key_hash = sha256(convert_to(vault_key, 'UTF8')) for update;
  if not found then return false; end if;
  select secret into strict pepper from wallet_private.recovery_secret;
  phone_digest := extensions.hmac(convert_to(phone, 'UTF8'), pepper, 'sha256');
  credential := encode(extensions.hmac(convert_to(phone || ':' || pin, 'UTF8'), pepper, 'sha256'), 'hex');
  insert into wallet_private.phone_recovery (vault_id, phone_id, pin_hash, encrypted_key)
  values (owner_id, phone_digest, extensions.crypt(credential, extensions.gen_salt('bf', 10)),
          extensions.pgp_sym_encrypt(vault_key, credential, 'cipher-algo=aes256'))
  on conflict (vault_id) do update set
    phone_id = excluded.phone_id, pin_hash = excluded.pin_hash,
    encrypted_key = excluded.encrypted_key, failures = 0, retry_after = null;
  return true;
exception when unique_violation then
  return false;
end;
$$;

create function public.recover_by_phone(phone text, pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  entry wallet_private.phone_recovery%rowtype;
  pepper bytea;
  credential text;
begin
  if phone is null or phone !~ '^0[35789][0-9]{8}$' or pin is null or pin !~ '^[0-9]{4}$' then
    return null;
  end if;
  select secret into strict pepper from wallet_private.recovery_secret;
  select * into entry from wallet_private.phone_recovery
    where phone_id = extensions.hmac(convert_to(phone, 'UTF8'), pepper, 'sha256')
    for update;
  if not found or entry.retry_after > clock_timestamp() then return null; end if;
  credential := encode(extensions.hmac(convert_to(phone || ':' || pin, 'UTF8'), pepper, 'sha256'), 'hex');
  if extensions.crypt(credential, entry.pin_hash) <> entry.pin_hash then
    -- Return normally so failed attempts commit, including concurrent attempts.
    update wallet_private.phone_recovery set failures = failures + 1,
      retry_after = case when failures >= 9 then clock_timestamp() + interval '24 hours'
                         when failures >= 4 then clock_timestamp() + interval '15 minutes' end
      where vault_id = entry.vault_id;
    return null;
  end if;
  update wallet_private.phone_recovery set failures = 0, retry_after = null
    where vault_id = entry.vault_id;
  return extensions.pgp_sym_decrypt(entry.encrypted_key, credential);
end;
$$;

revoke all on function public.set_phone_recovery(text,text,text), public.recover_by_phone(text,text) from public;
grant execute on function public.set_phone_recovery(text,text,text), public.recover_by_phone(text,text) to anon, authenticated;
