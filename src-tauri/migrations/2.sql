
  ALTER TABLE items ADD COLUMN color TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN planned_on TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN started_on TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN done_on TEXT NOT NULL DEFAULT '';
  
  UPDATE items SET comments = trim(comments || char(10) || date, char(10))
  WHERE date != '' AND CASE WHEN type = 'book'
    THEN date NOT GLOB '[0-9][0-9][0-9][0-9]'
    ELSE date(date) IS NOT date END;
  UPDATE items SET date = CASE
    WHEN type = 'book' AND date GLOB '[0-9][0-9][0-9][0-9]*' THEN substr(date, 1, 4)
    WHEN type != 'book' AND date(date) IS date THEN date
    ELSE '' END;


  ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE;

  ALTER TABLE events ADD COLUMN repeat TEXT NOT NULL DEFAULT '';
  ALTER TABLE events ADD COLUMN repeat_interval INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE events ADD COLUMN repeat_unit TEXT NOT NULL DEFAULT 'week';
  ALTER TABLE events ADD COLUMN repeat_until TEXT NOT NULL DEFAULT '';
  CREATE TABLE event_exceptions (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    PRIMARY KEY (event_id, date)
  );

  CREATE TABLE decorations (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('text','image','sticker')),
    content TEXT NOT NULL,
    x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL,
    rotation REAL NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT '#7a2f4b',
    font TEXT NOT NULL DEFAULT 'hand',
    size REAL NOT NULL DEFAULT 40
  );
  INSERT INTO decorations (kind, content, x, y, w, h, rotation, size) VALUES
    ('text', 'My Journal', 90, 190, 360, 110, -3, 72),
    ('sticker', 'tape', 190, 160, 160, 44, -6, 40),
    ('sticker', 'flower', 340, 470, 110, 110, 12, 40),
    ('sticker', 'heart', 110, 500, 80, 80, -14, 40);
  