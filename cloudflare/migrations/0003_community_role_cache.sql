CREATE TABLE IF NOT EXISTS community_role_checks (session_id TEXT PRIMARY KEY REFERENCES sessions(session_id) ON DELETE CASCADE, verified_at INTEGER NOT NULL);
