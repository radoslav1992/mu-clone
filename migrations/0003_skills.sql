-- Skills learned from orbs and scrolls, and the five on the bar.
-- An empty bar means the hero never changed it and has the three skills they were born with.
ALTER TABLE characters ADD COLUMN skills TEXT NOT NULL DEFAULT '';
ALTER TABLE characters ADD COLUMN bar TEXT NOT NULL DEFAULT '';
