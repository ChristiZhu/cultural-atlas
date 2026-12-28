CREATE TABLE voices (
  id TEXT PRIMARY KEY NOT NULL,
  request_key TEXT NOT NULL UNIQUE,
  receipt TEXT NOT NULL,
  created INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','published','revision','rejected')),
  version INTEGER NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data))
);
--> statement-breakpoint
CREATE INDEX voices_gallery ON voices(status, created);
--> statement-breakpoint
CREATE TABLE sessions (digest TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE limits (bucket TEXT PRIMARY KEY NOT NULL, count INTEGER NOT NULL, expires INTEGER NOT NULL);
