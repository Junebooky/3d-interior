-- Only a digest and the validated document are staged by an administrator.
create schema home_studio_private;
revoke all on schema home_studio_private from public,anon,authenticated;
grant usage on schema home_studio_private to authenticated;
create table home_studio_private.recovery (
  digest bytea primary key,
  document jsonb not null,
  expires_at timestamptz not null default (now() + interval '14 days')
);
alter table home_studio_private.recovery enable row level security;
revoke all on home_studio_private.recovery from public,anon,authenticated;

create function home_studio_private.claim_backup(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  backup jsonb;
begin
  if owner_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     or code is null or code !~ '^[0-9a-f]{32}$' then return false; end if;
  delete from home_studio_private.recovery
    where digest = sha256(convert_to(code,'UTF8')) and expires_at > now()
    returning document into backup;
  if not found then return false; end if;
  -- A concurrent save or an existing account aborts both the insert and the token deletion.
  insert into home_studio.projects(user_id,document) values(owner_id,backup);
  return true;
end;
$$;
create function home_studio.claim_backup(code text) returns boolean
language sql security invoker set search_path = '' as $$
  select home_studio_private.claim_backup(code);
$$;
revoke all on function home_studio_private.claim_backup(text),home_studio.claim_backup(text) from public,anon,authenticated;
grant execute on function home_studio_private.claim_backup(text),home_studio.claim_backup(text) to authenticated;
notify pgrst, 'reload schema';
