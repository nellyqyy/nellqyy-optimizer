PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
 discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
 role_active INTEGER NOT NULL DEFAULT 0, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS licences (
 licence_id TEXT PRIMARY KEY, licence_type TEXT NOT NULL CHECK(licence_type IN ('lifetime','weekly','monthly')),
 key_hash TEXT UNIQUE, discord_id TEXT REFERENCES users(discord_id), created_at INTEGER NOT NULL,
 activated_at INTEGER, expires_at INTEGER, status TEXT NOT NULL DEFAULT 'active',
 device_limit INTEGER NOT NULL DEFAULT 2, distribution_id TEXT NOT NULL UNIQUE
);
DROP INDEX IF EXISTS one_lifetime;
CREATE UNIQUE INDEX IF NOT EXISTS one_lifetime ON licences(discord_id) WHERE licence_type='lifetime' AND (key_hash IS NULL OR key_hash NOT LIKE 'role-only:%');
CREATE UNIQUE INDEX IF NOT EXISTS one_role_only ON licences(discord_id) WHERE key_hash LIKE 'role-only:%';
CREATE TABLE IF NOT EXISTS devices (
 licence_id TEXT NOT NULL REFERENCES licences(licence_id), device_hash TEXT NOT NULL,
 public_key TEXT NOT NULL, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 first_ip TEXT NOT NULL, last_ip TEXT NOT NULL, app_version TEXT NOT NULL,
 PRIMARY KEY(licence_id,device_hash)
);
CREATE TABLE IF NOT EXISTS sessions (
 session_id TEXT PRIMARY KEY, discord_id TEXT NOT NULL REFERENCES users(discord_id),
 licence_id TEXT NOT NULL REFERENCES licences(licence_id), device_hash TEXT NOT NULL,
 access_hash TEXT NOT NULL UNIQUE, refresh_hash TEXT NOT NULL UNIQUE,
 access_expires INTEGER NOT NULL, refresh_expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0,
 provider_token TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 ip TEXT NOT NULL, windows_user TEXT NOT NULL, app_version TEXT NOT NULL, build_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, event TEXT NOT NULL,
 discord_id TEXT, licence_id TEXT, device_hash TEXT, ip TEXT,
 details TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS audit_user ON audit(discord_id,at);
CREATE TABLE IF NOT EXISTS flags (
 id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 event TEXT NOT NULL, discord_id TEXT, licence_id TEXT, details TEXT NOT NULL,
 resolved_at INTEGER
);
CREATE TABLE IF NOT EXISTS nonces (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
