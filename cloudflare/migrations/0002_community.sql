CREATE TABLE IF NOT EXISTS community_profiles (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL, game TEXT NOT NULL,
 name TEXT NOT NULL, description TEXT NOT NULL, hardware TEXT NOT NULL,
 config TEXT NOT NULL, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS community_game_date ON community_profiles(game,hidden,created_at DESC);
CREATE TABLE IF NOT EXISTS community_favourites (
 profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL, PRIMARY KEY(profile_id,user_id)
);
CREATE TABLE IF NOT EXISTS community_reports (
 profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(profile_id,user_id)
);
CREATE TABLE IF NOT EXISTS key_batches (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL, quantity INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS key_batch_items (
 batch_id TEXT NOT NULL REFERENCES key_batches(id), licence_id TEXT NOT NULL REFERENCES licences(licence_id),
 PRIMARY KEY(batch_id,licence_id)
);
