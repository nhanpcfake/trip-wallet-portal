-- Upgrade both the original 0003 and the version that already has masked_phone.
-- Existing HMACs cannot supply phone digits. Keep those rows linked without a number.
alter table wallet_private.phone_recovery add column if not exists masked_phone text;

create or replace function public.set_phone_recovery(vault_key text, phone text, pin text)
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
  insert into wallet_private.phone_recovery (vault_id, phone_id, masked_phone, pin_hash, encrypted_key)
  values (owner_id, phone_digest, left(phone, 4) || ' *** ' || right(phone, 3),
          extensions.crypt(credential, extensions.gen_salt('bf', 10)),
          extensions.pgp_sym_encrypt(vault_key, credential, 'cipher-algo=aes256'))
  on conflict (vault_id) do update set
    phone_id = excluded.phone_id, masked_phone = excluded.masked_phone, pin_hash = excluded.pin_hash,
    encrypted_key = excluded.encrypted_key, failures = 0, retry_after = null;
  return true;
exception when unique_violation then
  return false;
end;
$$;

create or replace function public.recovery_phone_hint(vault_key text)
returns text language sql security definer set search_path = '' as $$
  select coalesce(r.masked_phone, '•••• *** •••') from wallet_private.phone_recovery r
  join public.vaults v on v.id = r.vault_id
  where v.key_hash = sha256(convert_to(vault_key, 'UTF8'));
$$;
revoke all on function public.recovery_phone_hint(text) from public;
grant execute on function public.recovery_phone_hint(text) to anon, authenticated;

-- Older clients still use the same health check. Advertise the additional RPC.
create or replace function public.ping()
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', true,
    'has_vaults', exists(select 1 from public.vaults limit 1),
    'ts', now(),
    'recovery_phone_hint', true
  );
$$;

notify pgrst, 'reload schema';
