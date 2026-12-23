-- Existing PIN-protected rows stay private until an owner presents the vault key.
-- Do not reinterpret or migrate their encrypted keys.
alter table wallet_private.phone_recovery
  add column if not exists phone_only boolean not null default false,
  alter column pin_hash drop not null;

revoke execute on function public.set_phone_recovery(text,text,text),
  public.recover_by_phone(text,text) from public, anon, authenticated;

create or replace function public.set_phone_recovery(vault_key text, phone text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  pepper bytea;
  phone_digest bytea;
  wrapping_key text;
begin
  if phone is null or phone !~ '^0[35789][0-9]{8}$'
     or vault_key is null or vault_key !~ '^[A-Za-z0-9_-]{43,}$' then
    return false;
  end if;
  select id into owner_id from public.vaults
    where key_hash = sha256(convert_to(vault_key, 'UTF8')) for update;
  if not found then return false; end if;

  select secret into strict pepper from wallet_private.recovery_secret;
  phone_digest := extensions.hmac(convert_to(phone, 'UTF8'), pepper, 'sha256');
  wrapping_key := encode(extensions.hmac(convert_to('phone-only:' || phone, 'UTF8'), pepper, 'sha256'), 'hex');
  insert into wallet_private.phone_recovery
    (vault_id, phone_id, masked_phone, encrypted_key, phone_only)
  values (owner_id, phone_digest, left(phone, 4) || ' *** ' || right(phone, 3),
          extensions.pgp_sym_encrypt(vault_key, wrapping_key, 'cipher-algo=aes256'), true)
  on conflict (vault_id) do update set
    phone_id = excluded.phone_id, masked_phone = excluded.masked_phone,
    encrypted_key = excluded.encrypted_key, phone_only = true,
    pin_hash = null, failures = 0, retry_after = null;
  return true;
exception when unique_violation then
  return false;
end;
$$;

-- A phone number is a public identifier. This is explicitly opt-in, with no
-- identity verification. Never return a key for a non-enrolled wallet.
create or replace function public.recover_by_phone(phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  pepper bytea;
  wrapped bytea;
  wrapping_key text;
begin
  if phone is null or phone !~ '^0[35789][0-9]{8}$' then return null; end if;
  select secret into strict pepper from wallet_private.recovery_secret;
  select encrypted_key into wrapped from wallet_private.phone_recovery
    where phone_only and phone_id = extensions.hmac(convert_to(phone, 'UTF8'), pepper, 'sha256');
  if not found then return null; end if;
  wrapping_key := encode(extensions.hmac(convert_to('phone-only:' || phone, 'UTF8'), pepper, 'sha256'), 'hex');
  return extensions.pgp_sym_decrypt(wrapped, wrapping_key);
end;
$$;

create or replace function public.recovery_phone_hint(vault_key text)
returns text language sql security definer set search_path = '' as $$
  select r.masked_phone from wallet_private.phone_recovery r
  join public.vaults v on v.id = r.vault_id
  where r.phone_only and v.key_hash = sha256(convert_to(vault_key, 'UTF8'));
$$;

revoke all on function public.set_phone_recovery(text,text), public.recover_by_phone(text) from public;
grant execute on function public.set_phone_recovery(text,text), public.recover_by_phone(text) to anon, authenticated;

create or replace function public.ping()
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', true, 'has_vaults', exists(select 1 from public.vaults limit 1),
    'ts', now(), 'phone_only_recovery', true
  );
$$;

notify pgrst, 'reload schema';
