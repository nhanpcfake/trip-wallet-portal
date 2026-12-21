begin;
set local role anon;
do $$
declare
  k text := repeat('a', 43);
  other_key text := repeat('b', 43);
  p text := '0912345678';
begin
  perform public.push_vault(k, '{}'::jsonb, 0);
  perform public.push_vault(other_key, '{}'::jsonb, 0);
  assert not public.set_phone_recovery(repeat('c',43), p, '1234');
  assert not public.set_phone_recovery(k, p, '123');
  assert not public.set_phone_recovery(k, p, '12345');
  assert public.set_phone_recovery(k, p, '0123');
  assert not public.set_phone_recovery(other_key, p, '4321');
  assert public.recovery_phone_hint(k) = '0912 *** 678';
  assert public.recovery_phone_hint(other_key) is null;
  assert public.recover_by_phone(p, '0123') = k;
  for i in 1..5 loop
    assert public.recover_by_phone(p, '9999') is null;
  end loop;
  assert public.recover_by_phone(p, '0123') is null;
  assert public.set_phone_recovery(k, p, '4321');
  assert public.recover_by_phone(p, '0123') is null;
  assert public.recover_by_phone(p, '4321') = k;
  assert not has_schema_privilege('wallet_private', 'usage');
end;
$$;
rollback;
