-- SIRAVIS EDU 2.0 migration for the existing Neon PostgreSQL database.
-- Take a database backup before running this migration in production.
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher','admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_rate_limits (
  rate_key VARCHAR(220) PRIMARY KEY,
  window_started TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  hits INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE questions ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'approved';
ALTER TABLE answers ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE answers ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'approved';

CREATE INDEX IF NOT EXISTS questions_status_created_idx ON questions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS answers_status_question_idx ON answers(status, question_id);
CREATE INDEX IF NOT EXISTS api_rate_limits_window_idx ON api_rate_limits(window_started);

-- Ensure the original content tables generate collision-safe IDs for new rows.
DO $$ BEGIN
  IF (SELECT column_default FROM information_schema.columns WHERE table_name='notes' AND column_name='id') IS NULL THEN
    CREATE SEQUENCE IF NOT EXISTS notes_id_seq;
    PERFORM setval('notes_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM notes), 0) + 1, 1), false);
    ALTER TABLE notes ALTER COLUMN id SET DEFAULT nextval('notes_id_seq');
    ALTER SEQUENCE notes_id_seq OWNED BY notes.id;
  END IF;
  IF (SELECT column_default FROM information_schema.columns WHERE table_name='questions' AND column_name='id') IS NULL THEN
    CREATE SEQUENCE IF NOT EXISTS questions_id_seq;
    PERFORM setval('questions_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM questions), 0) + 1, 1), false);
    ALTER TABLE questions ALTER COLUMN id SET DEFAULT nextval('questions_id_seq');
    ALTER SEQUENCE questions_id_seq OWNED BY questions.id;
  END IF;
  IF (SELECT column_default FROM information_schema.columns WHERE table_name='videos' AND column_name='id') IS NULL THEN
    CREATE SEQUENCE IF NOT EXISTS videos_id_seq;
    PERFORM setval('videos_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM videos), 0) + 1, 1), false);
    ALTER TABLE videos ALTER COLUMN id SET DEFAULT nextval('videos_id_seq');
    ALTER SEQUENCE videos_id_seq OWNED BY videos.id;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS content_votes (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_type VARCHAR(20) NOT NULL CHECK (resource_type IN ('note','video')),
  resource_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, resource_type, resource_id)
);
