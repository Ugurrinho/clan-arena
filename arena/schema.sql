-- Clan Arena: eight tables hold the whole game. Secrets are stored only as hashes,
-- and answers only sealed.
CREATE TABLE IF NOT EXISTS seasons (
  id            integer PRIMARY KEY,
  mode          text NOT NULL,                 -- normal or blitz
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  status        text NOT NULL DEFAULT 'live',  -- live, closing, crowned
  winner_clan_id text
);

CREATE TABLE IF NOT EXISTS clans (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  name_key         text NOT NULL UNIQUE,
  motto            text NOT NULL DEFAULT '',
  color            text NOT NULL,
  invite_code_hash text NOT NULL,
  base_url         text,
  base_code_hash   text,
  base_verified_at timestamptz,
  is_demo          boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS members (
  id               text PRIMARY KEY,
  clan_id          text REFERENCES clans(id),
  role             text NOT NULL DEFAULT 'soldier', -- warlord or soldier
  nickname         text NOT NULL,
  token_hash       text NOT NULL UNIQUE,
  joined_season_id integer,
  joined_at        timestamptz,
  left_at          timestamptz,
  tutorial_done_at timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS members_clan ON members(clan_id);

CREATE TABLE IF NOT EXISTS tiles (
  id             integer PRIMARY KEY,
  season_id      integer NOT NULL,
  name           text NOT NULL,
  kind           text NOT NULL,      -- capital, fort, plain
  subject        text NOT NULL,
  region         text NOT NULL,
  q              integer NOT NULL,
  r              integer NOT NULL,
  owner_clan_id  text REFERENCES clans(id),
  defense_score  integer NOT NULL DEFAULT 0,
  held_since     timestamptz,
  shield_until   timestamptz,
  version        integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS duels (
  id          text PRIMARY KEY,
  season_id   integer NOT NULL,
  member_id   text NOT NULL REFERENCES members(id),
  clan_id     text NOT NULL REFERENCES clans(id),
  tile_id     integer NOT NULL,
  tile_version integer NOT NULL,
  kind        text NOT NULL,          -- attack or fortify
  status      text NOT NULL DEFAULT 'live', -- live, won, lost, stale
  score       integer NOT NULL DEFAULT 0,
  defense_at_start integer NOT NULL,
  study_subject text NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS duels_member ON duels(member_id, started_at);
CREATE INDEX IF NOT EXISTS duels_tile ON duels(tile_id, clan_id, started_at);

CREATE TABLE IF NOT EXISTS duel_questions (
  id          text PRIMARY KEY,
  duel_id     text NOT NULL REFERENCES duels(id),
  position    integer NOT NULL,       -- 1 to 5
  round       text NOT NULL,          -- study or agent
  subject     text,
  topic       text,
  prompt      text,
  choices     jsonb,
  kind        text,
  sealed      text,                   -- AES-GCM: answer, tolerance, solution
  answer_hash text,
  available_at timestamptz,
  sent_at     timestamptz,
  answered_at timestamptz,
  given       text,
  answered_by text,                   -- student or agent
  correct     boolean,
  points      integer,
  UNIQUE (duel_id, position)
);

CREATE TABLE IF NOT EXISTS badges (
  season_id   integer PRIMARY KEY,
  clan_id     text NOT NULL,
  record_json jsonb NOT NULL,
  signature   text NOT NULL,
  record_hash text NOT NULL,
  prev_hash   text
);

CREATE TABLE IF NOT EXISTS clan_points (
  season_id integer NOT NULL,
  clan_id   text NOT NULL REFERENCES clans(id),
  points    integer NOT NULL DEFAULT 0,
  reached_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season_id, clan_id)
);

-- The feed reads from this log of flips, repels and crowns.
CREATE TABLE IF NOT EXISTS feed (
  id        bigserial PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  season_id integer,
  kind      text NOT NULL,
  data      jsonb NOT NULL
);

-- The class report: accuracy by clan, member and topic. Only answered questions count.
CREATE OR REPLACE VIEW class_report AS
SELECT d.clan_id, d.member_id, q.subject, q.topic, q.round,
       count(*) AS answered,
       count(*) FILTER (WHERE q.correct) AS right_answers
FROM duel_questions q JOIN duels d ON d.id = q.duel_id
WHERE q.answered_at IS NOT NULL
GROUP BY d.clan_id, d.member_id, q.subject, q.topic, q.round;
