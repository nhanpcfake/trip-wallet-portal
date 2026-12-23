begin;
-- Simulate a vault set up before 0006 using the migration owner's privileges.
select public.push_vault(repeat('a',43), '{}'::jsonb, 0);
select public.set_phone_recovery(repeat('a',43), '0912345678', '0123');
set local role anon;
do $$
declare
  k text := repeat('a', 43);
  other_key text := repeat('b', 43);
  p text := '0912345678';
  other_phone text := '0987654321';
begin
  assert (public.ping()->>'phone_only_recovery')::boolean;
  assert not has_function_privilege('public.recover_by_phone(text,text)', 'execute');
  assert not has_function_privilege('public.set_phone_recovery(text,text,text)', 'execute');
  assert public.recover_by_phone(p) is null;
  assert public.recovery_phone_hint(k) is null;
  perform public.push_vault(other_key, '{}'::jsonb, 0);
  assert not public.set_phone_recovery(repeat('c',43), p);
  assert not public.set_phone_recovery(k, '123');
  assert not public.set_phone_recovery(other_key, p);
  assert public.set_phone_recovery(k, p);
  assert public.recovery_phone_hint(k) = '0912 *** 678';
  assert public.recover_by_phone(p) = k;
  assert public.set_phone_recovery(other_key, other_phone);
  assert not public.set_phone_recovery(k, other_phone);
  assert public.recover_by_phone(p) = k;
  assert public.set_phone_recovery(k, '0901111222');
  assert public.recover_by_phone(p) is null;
  assert public.recover_by_phone('0901111222') = k;
  assert public.recover_by_phone(other_phone) = other_key;
  assert not has_schema_privilege('wallet_private', 'usage');
end;
$$;
rollback;
