-- STRAVA RUNNING PERFORMANCE PRO — PostgreSQL schema (also runs on Supabase)
-- Idempotent: safe to run multiple times.

CREATE TABLE IF NOT EXISTS athletes (
  id                BIGINT PRIMARY KEY,              -- Strava athlete id
  username          TEXT,
  firstname         TEXT,
  lastname          TEXT,
  city              TEXT,
  country           TEXT,
  sex               TEXT,
  weight_kg         NUMERIC(5,2),
  profile_url       TEXT,
  -- physiology used for HR zones & TRIMP (user-entered or derived from Strava zones)
  resting_hr        SMALLINT,
  max_hr            SMALLINT,
  hr_zone_method    TEXT NOT NULL DEFAULT 'hrr',      -- 'hrr' (Karvonen) | 'max' | 'strava'
  strava_hr_zones   JSONB,                            -- raw /athlete/zones heart_rate if granted
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- OAuth tokens live ONLY here, encrypted (AES-256-GCM). Never sent to the browser.
CREATE TABLE IF NOT EXISTS strava_tokens (
  athlete_id        BIGINT PRIMARY KEY REFERENCES athletes(id) ON DELETE CASCADE,
  access_token_enc  TEXT NOT NULL,
  refresh_token_enc TEXT NOT NULL,
  expires_at        TIMESTAMPTZ NOT NULL,
  scope             TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activities (
  id                    BIGINT PRIMARY KEY,           -- Strava activity id
  athlete_id            BIGINT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  name                  TEXT,
  sport_type            TEXT NOT NULL,                -- Run | TrailRun | VirtualRun ...
  workout_type          SMALLINT,                     -- 0 default,1 race,2 long run,3 workout
  start_date            TIMESTAMPTZ NOT NULL,
  start_date_local      TIMESTAMP NOT NULL,
  timezone              TEXT,
  distance_m            NUMERIC(10,1) NOT NULL DEFAULT 0,
  moving_time_s         INTEGER NOT NULL DEFAULT 0,
  elapsed_time_s        INTEGER NOT NULL DEFAULT 0,
  total_elevation_gain  NUMERIC(8,1),
  elev_high             NUMERIC(8,1),
  elev_low              NUMERIC(8,1),
  average_speed         NUMERIC(8,4),                 -- m/s
  max_speed             NUMERIC(8,4),
  has_heartrate         BOOLEAN NOT NULL DEFAULT FALSE,
  average_heartrate     NUMERIC(5,1),
  max_heartrate         NUMERIC(5,1),
  average_cadence       NUMERIC(5,1),                 -- Strava reports strides/min for runs
  calories              NUMERIC(8,1),
  suffer_score          NUMERIC(6,1),                 -- Strava Relative Effort (if available)
  trainer               BOOLEAN,
  manual                BOOLEAN,
  device_name           TEXT,
  gear_id               TEXT,
  summary_polyline      TEXT,
  raw                   JSONB NOT NULL,               -- full Strava payload, nothing invented
  hr_histogram          JSONB,                        -- {"bpm": seconds} from HR stream (zones recomputable)
  streams_fetched_at    TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activities_athlete_date ON activities (athlete_id, start_date DESC);

-- Strava "best efforts" (400m, 1K, 5K, 10K ...) from detailed activity
CREATE TABLE IF NOT EXISTS best_efforts (
  id              BIGINT PRIMARY KEY,
  activity_id     BIGINT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  athlete_id      BIGINT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  distance_m      NUMERIC(10,1) NOT NULL,
  elapsed_time_s  INTEGER NOT NULL,
  start_date      TIMESTAMPTZ NOT NULL,
  pr_rank         SMALLINT
);
CREATE INDEX IF NOT EXISTS idx_best_efforts_athlete ON best_efforts (athlete_id, name, elapsed_time_s);

CREATE TABLE IF NOT EXISTS sync_runs (
  id            BIGSERIAL PRIMARY KEY,
  athlete_id    BIGINT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  trigger       TEXT NOT NULL,          -- manual | cron | webhook | login
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ,
  fetched       INTEGER DEFAULT 0,
  upserted      INTEGER DEFAULT 0,
  streams       INTEGER DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'running',  -- running | ok | error | rate_limited
  message       TEXT
);
CREATE INDEX IF NOT EXISTS idx_sync_runs_athlete ON sync_runs (athlete_id, started_at DESC);

-- Cached AI coach narrative (regenerated on demand)
CREATE TABLE IF NOT EXISTS coach_reports (
  id            BIGSERIAL PRIMARY KEY,
  athlete_id    BIGINT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  model         TEXT,
  input_digest  TEXT,
  content       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_coach_reports_athlete ON coach_reports (athlete_id, created_at DESC);

-- Supabase: lock tables away from the public anon/authenticated API.
-- All access goes through the server with the service connection string.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    ALTER TABLE athletes       ENABLE ROW LEVEL SECURITY;
    ALTER TABLE strava_tokens  ENABLE ROW LEVEL SECURITY;
    ALTER TABLE activities     ENABLE ROW LEVEL SECURITY;
    ALTER TABLE best_efforts   ENABLE ROW LEVEL SECURITY;
    ALTER TABLE sync_runs      ENABLE ROW LEVEL SECURITY;
    ALTER TABLE coach_reports  ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON athletes, strava_tokens, activities, best_efforts, sync_runs, coach_reports FROM anon, authenticated;
  END IF;
END $$;
