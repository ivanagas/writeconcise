-- One row for each time someone asks for AI suggestions, to enforce the limits
-- in server/runs.ts and show what they cost. Holds none of the person's text.
create table ai_runs (
  id uuid primary key default gen_random_uuid(),
  -- Kept without a user when an account is deleted, so the daily limit still counts it.
  user_id text references "user" ("id") on delete set null,
  -- False when the person got nothing for it, so it doesn't use up a free try.
  counted boolean not null default true,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);
create index ai_runs_user_idx on ai_runs (user_id);
create index ai_runs_created_idx on ai_runs (created_at);
