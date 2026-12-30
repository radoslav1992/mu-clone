-- Rivalry: what a hero has on their conscience, and guilds.
-- Seconds of infamy that are still to run out. Every innocent hero killed adds to them.
ALTER TABLE characters ADD COLUMN infamy INTEGER NOT NULL DEFAULT 0;

CREATE TABLE guilds (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  -- Eight by eight squares, one hexadecimal digit each.
  crest      TEXT NOT NULL,
  won        INTEGER NOT NULL DEFAULT 0,
  lost       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- The character is the key, so nobody is ever in two guilds. Rank 0 is a member, 1 an officer and 2 the master.
CREATE TABLE guild_members (
  character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  guild_id     TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  rank         INTEGER NOT NULL DEFAULT 0 CHECK (rank IN (0, 1, 2)),
  joined_at    INTEGER NOT NULL
);
CREATE INDEX idx_guild_members ON guild_members(guild_id);
-- One master to a guild.
CREATE UNIQUE INDEX idx_guild_master ON guild_members(guild_id) WHERE rank = 2;
