-- Fruit from the Rift Crucible: how many stat points a hero has eaten, which is capped by level.
ALTER TABLE characters ADD COLUMN fruit INTEGER NOT NULL DEFAULT 0;
