-- Reestroteka PostgreSQL 16 schema
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_title TEXT NOT NULL DEFAULT 'Реестротека',
  eyebrow TEXT NOT NULL DEFAULT 'Сводный каталог материалов',
  hero_title TEXT NOT NULL DEFAULT 'Единый архив проектов и исследований',
  hero_lead TEXT NOT NULL DEFAULT '',
  allow_submissions BOOLEAN NOT NULL DEFAULT TRUE,
  allow_registration BOOLEAN NOT NULL DEFAULT TRUE,
  hero_image_key TEXT,
  logo_image_key TEXT,
  contact_email TEXT NOT NULL DEFAULT 'hello@reestroteka.local',
  contact_note TEXT NOT NULL DEFAULT '',
  rules_formats TEXT NOT NULL DEFAULT '',
  rules_video TEXT NOT NULL DEFAULT '',
  rules_review TEXT NOT NULL DEFAULT '',
  pd_consent_text TEXT NOT NULL DEFAULT '',
  pd_consent_version TEXT NOT NULL DEFAULT 'v1',
  deadline_date DATE,
  results_published BOOLEAN NOT NULL DEFAULT FALSE,
  best_item_id TEXT,
  top_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('participant', 'moderator', 'admin')) DEFAULT 'participant',
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL DEFAULT 0,
  num TEXT NOT NULL,
  name TEXT NOT NULL,
  short TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'folder'
);

CREATE TABLE IF NOT EXISTS subgroups (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subgroups_group ON subgroups(group_id);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
  subgroup_id TEXT REFERENCES subgroups(id) ON DELETE SET NULL,
  nomination TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '2027',
  stage TEXT NOT NULL CHECK (stage IN ('draft', 'review', 'revision', 'published', 'featured', 'laureate')) DEFAULT 'draft',
  author TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  mentor TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT NOT NULL DEFAULT '',
  video_label TEXT NOT NULL DEFAULT '',
  cover_object_key TEXT,
  score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  review_note TEXT NOT NULL DEFAULT '',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  pd_consent_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_filter ON items(group_id, subgroup_id, year, stage);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items(owner_id);
CREATE INDEX IF NOT EXISTS idx_items_updated ON items(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_title_trgm ON items USING gin (title gin_trgm_ops);

CREATE TABLE IF NOT EXISTS stored_files (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL UNIQUE,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  item_id TEXT REFERENCES items(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('attachment', 'media', 'cover', 'hero', 'logo', 'slide_png')),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  ext TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'deleting')) DEFAULT 'ready',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_item ON stored_files(item_id);

CREATE TABLE IF NOT EXISTS item_slide_pages (
  id BIGSERIAL PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  source_file_id TEXT NOT NULL REFERENCES stored_files(id) ON DELETE CASCADE,
  page_num INTEGER NOT NULL,
  object_key TEXT NOT NULL,
  UNIQUE (source_file_id, page_num)
);

CREATE TABLE IF NOT EXISTS conversion_jobs (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES stored_files(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'done', 'failed')) DEFAULT 'queued',
  error_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pd_consents (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  consent_version TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('submission', 'revision', 'account', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  action_text TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
