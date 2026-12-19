-- Pro fake door (/pro): people who said they'd pay for a bourbon-hunter tier
-- that isn't built. One row per person (account, else email). Nothing is
-- charged and nobody is emailed from here; a launch note to this list needs
-- the owner's approval. Server-only (RLS on, no policies).
create table if not exists pro_interest (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  user_id     uuid references auth.users(id) on delete cascade,
  email       text not null,
  plan        text not null,              -- monthly | yearly
  features    text[] not null default '{}',
  source      text,                       -- where they came from: watchlist | stores | product | direct
  visitor_id  text,
  is_test     boolean not null default false
);
create unique index if not exists pro_interest_email on pro_interest (lower(email));
alter table pro_interest enable row level security;
