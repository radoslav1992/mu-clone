-- Growth: a fourth class, the trials, and points that outlast an ascension.
-- `class` was created with a list of three, and changing that would mean rebuilding a table that others point at.
-- A Riftblade is stored as a knight with a calling, and the calling wins wherever a hero is read.
ALTER TABLE characters ADD COLUMN calling TEXT;
-- How many of Sister Averil's trials are behind this hero.
ALTER TABLE characters ADD COLUMN trial INTEGER NOT NULL DEFAULT 0;
-- Stat points for good, on top of the 120 that every ascension leaves.
ALTER TABLE characters ADD COLUMN boon INTEGER NOT NULL DEFAULT 0;
