CREATE TABLE study_progress (
  user_id TEXT PRIMARY KEY NOT NULL,
  revision TEXT NOT NULL,
  updated INTEGER NOT NULL,
  progress TEXT NOT NULL
);
