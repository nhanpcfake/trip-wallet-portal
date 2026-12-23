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

  -- Strip location data on the server, including GPS-derived IDs and labels.
  -- Keep the private vault intact and preserve the order of the bills.
  v_trip := jsonb_set(
    v_trip - 'visitedPlaces',
    '{expenses}',
    coalesce((
      select jsonb_agg(item - 'place' order by ordinal)
      from jsonb_array_elements(v_trip -> 'expenses') with ordinality as bills(item, ordinal)
    ), '[]'::jsonb)
  );

  return jsonb_build_object(
    'trip', v_trip,
    'categories', coalesce(v_categories, '[]'::jsonb),
    'updated_at', v_updated_at,
    'expires_at', v_expires_at
  );
end;
$$;
