ALTER TABLE items ADD COLUMN format TEXT NOT NULL DEFAULT 'movie' CHECK (format IN ('movie','series'));
