CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  channel TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  channel_handle TEXT,
  channel_avatar TEXT,
  published TEXT,
  views INTEGER DEFAULT 0,
  duration REAL DEFAULT 0,
  description TEXT,
  category TEXT,
  category_slug TEXT,
  category_icon TEXT,
  quality REAL DEFAULT 0,
  thumb TEXT
);

CREATE INDEX IF NOT EXISTS idx_v_cat_qual ON videos(category_slug, quality DESC);
