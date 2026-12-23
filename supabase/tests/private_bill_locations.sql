begin;
do $$
declare
  vid uuid;
  token text := gen_random_uuid()::text || gen_random_uuid()::text;
  shared jsonb;
begin
  insert into public.vaults(key_hash, data)
  values (sha256(convert_to(gen_random_uuid()::text, 'UTF8')),
    '{"trips":{"a":{"name":"Trip","visitedPlaces":[{"lat":11,"lon":108}],
      "expenses":[{"id":"first","amount":100,"place":{"id":"gps/11/108","lat":11,"lon":108}},
                  {"id":"second","amount":200}]}}}'::jsonb)
  returning id into vid;
  insert into public.share_links(vault_id, trip_id, token_hash, expires_at)
    values (vid, 'a', sha256(convert_to(token, 'UTF8')), now() + interval '1 day');

  shared := public.view_share(token) -> 'trip';
  if shared is distinct from '{"name":"Trip","expenses":[{"id":"first","amount":100},{"id":"second","amount":200}]}'::jsonb then
    raise exception 'Unexpected public bill data';
  end if;
  if (select data #>> '{trips,a,expenses,0,place,id}' from public.vaults where id = vid)
      is distinct from 'gps/11/108' then
    raise exception 'Private location changed';
  end if;

  update public.vaults set data = '{"trips":{"a":{"expenses":[]}}}' where id = vid;
  if public.view_share(token) -> 'trip' is distinct from '{"expenses":[]}'::jsonb then
    raise exception 'Unexpected empty trip data';
  end if;
end;
$$;
rollback;
