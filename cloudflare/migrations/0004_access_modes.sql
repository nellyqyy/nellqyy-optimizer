DROP INDEX IF EXISTS one_lifetime;
CREATE UNIQUE INDEX IF NOT EXISTS one_lifetime ON licences(discord_id) WHERE licence_type='lifetime' AND (key_hash IS NULL OR key_hash NOT LIKE 'role-only:%');
CREATE UNIQUE INDEX IF NOT EXISTS one_role_only ON licences(discord_id) WHERE key_hash LIKE 'role-only:%';
