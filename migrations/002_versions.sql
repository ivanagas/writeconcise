-- The most words an article has had, to show how far it has been cut down.
alter table articles
  add column words integer not null default 0,
  add column longest_words integer not null default 0,
  -- Set on delete, so that undo brings back the history too. Really deleted a day later.
  add column deleted_at timestamptz;
update articles set words = regexp_count(body, '\S+'), longest_words = regexp_count(body, '\S+');
create index articles_deleted_idx on articles (deleted_at) where deleted_at is not null;

-- Earlier versions of articles. server/versions.ts decides which ones are kept.
create table article_versions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles (id) on delete cascade,
  body text not null,
  words integer not null,
  -- Kept only for being the longest draft, until there is a longer one.
  rolling boolean not null,
  -- When this version was last worked on, and when it was put aside.
  written_at timestamptz not null,
  kept_at timestamptz not null default now()
);
create index article_versions_article_idx on article_versions (article_id, kept_at desc);
