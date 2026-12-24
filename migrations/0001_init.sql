-- Vaelmoor schema. Timestamps are Unix milliseconds.
-- CHECK constraints are load-bearing: a batch that would overdraw a balance fails and rolls back.

CREATE TABLE users (
  id                  TEXT PRIMARY KEY,
  email               TEXT UNIQUE COLLATE NOCASE,
  password_hash       TEXT,
  password_salt       TEXT,
  password_iterations INTEGER,
  is_guest            INTEGER NOT NULL DEFAULT 1 CHECK (is_guest IN (0, 1)),
  astral_shards       INTEGER NOT NULL DEFAULT 0 CHECK (astral_shards >= 0),
  vip_until           INTEGER NOT NULL DEFAULT 0,
  created_at          INTEGER NOT NULL
);

CREATE TABLE characters (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  class         TEXT NOT NULL CHECK (class IN ('knight', 'warlock', 'ranger')),
  level         INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  exp           INTEGER NOT NULL DEFAULT 0 CHECK (exp >= 0),
  resets        INTEGER NOT NULL DEFAULT 0,
  str           INTEGER NOT NULL,
  agi           INTEGER NOT NULL,
  vit           INTEGER NOT NULL,
  ene           INTEGER NOT NULL,
  stat_points   INTEGER NOT NULL DEFAULT 0 CHECK (stat_points >= 0),
  hp            INTEGER NOT NULL DEFAULT 1,
  mp            INTEGER NOT NULL DEFAULT 1,
  gold          INTEGER NOT NULL DEFAULT 0 CHECK (gold >= 0),
  hp_potions    INTEGER NOT NULL DEFAULT 0 CHECK (hp_potions >= 0),
  mp_potions    INTEGER NOT NULL DEFAULT 0 CHECK (mp_potions >= 0),
  forge_charms  INTEGER NOT NULL DEFAULT 0 CHECK (forge_charms >= 0),
  bag_rows      INTEGER NOT NULL DEFAULT 4,
  wing_skin     TEXT,
  aura_skin     TEXT,
  pet_active    INTEGER NOT NULL DEFAULT 0 CHECK (pet_active IN (0, 1)),
  zone          TEXT NOT NULL DEFAULT 'haven',
  x             REAL NOT NULL DEFAULT 0,
  z             REAL NOT NULL DEFAULT 0,
  -- Set by the zone room that currently owns the character. A room whose nonce is stale stops writing.
  session_nonce TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX idx_characters_user ON characters(user_id);

CREATE TABLE inventory_items (
  id           TEXT PRIMARY KEY,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  base_id      TEXT NOT NULL,
  location     TEXT NOT NULL CHECK (location IN ('bag', 'vault', 'equip')),
  slot         INTEGER NOT NULL,
  upgrade      INTEGER NOT NULL DEFAULT 0 CHECK (upgrade BETWEEN 0 AND 11),
  quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  created_at   INTEGER NOT NULL
);
-- One item per cell. Pickups race for free cells and rely on this to lose cleanly.
CREATE UNIQUE INDEX idx_items_cell ON inventory_items(character_id, location, slot);

-- Real-money payment ledger. A row moves pending -> completed exactly once.
CREATE TABLE transactions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id),
  provider     TEXT NOT NULL,
  provider_ref TEXT UNIQUE,
  event_id     TEXT UNIQUE,
  bundle_id    TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency     TEXT NOT NULL DEFAULT 'usd',
  shards       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  created_at   INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX idx_transactions_user ON transactions(user_id, created_at);

-- Astral Shard spending. Also the ownership record for account-wide unlocks (pet, skins).
CREATE TABLE shop_purchases (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id),
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  sku          TEXT NOT NULL,
  price_shards INTEGER NOT NULL,
  request_id   TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  UNIQUE (user_id, request_id)
);
CREATE INDEX idx_purchases_user_sku ON shop_purchases(user_id, sku);
