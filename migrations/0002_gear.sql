-- Options rolled on a piece of gear: luck, bonus and exalted. See shared/options.ts for the format.
-- Everything here has a default, so the release before this one keeps working on the new schema.
ALTER TABLE inventory_items ADD COLUMN opts TEXT NOT NULL DEFAULT '';
-- 0 for heroes made before armour came in five pieces. They are given the missing ones once.
ALTER TABLE characters ADD COLUMN kit INTEGER NOT NULL DEFAULT 0;
