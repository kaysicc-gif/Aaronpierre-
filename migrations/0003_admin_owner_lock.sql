-- A single-use database lock prevents public and concurrent first-owner claims.
create table if not exists admin_owner_lock (
  id smallint primary key check (id = 1),
  user_id text not null unique references "user"(id),
  created_at timestamptz not null default now()
);

-- Preserve the earliest existing owner if this migration is applied to a live site.
insert into admin_owner_lock (id, user_id)
select 1, user_id from admins where role = 'owner' order by created_at asc limit 1
on conflict do nothing;
