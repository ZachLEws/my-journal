import type { DatabaseSync } from 'node:sqlite'

// Release dates used to be free text. Books keep the year; anything a date picker cannot show moves to the comments.
export const FIX_DATES = `
  UPDATE items SET comments = trim(comments || char(10) || date, char(10))
  WHERE date != '' AND CASE WHEN type = 'book'
    THEN date NOT GLOB '[0-9][0-9][0-9][0-9]'
    ELSE date(date) IS NOT date END;
  UPDATE items SET date = CASE
    WHEN type = 'book' AND date GLOB '[0-9][0-9][0-9][0-9]*' THEN substr(date, 1, 4)
    WHEN type != 'book' AND date(date) IS date THEN date
    ELSE '' END;
`

// Gives every course its calendar category. Safe to run again: it only fills in what is missing.
export const COURSE_CATEGORIES = `
  INSERT INTO categories (name, color, course_id)
  SELECT name, CASE (SELECT count(*) FROM courses other WHERE other.id < courses.id) % 8
    WHEN 0 THEN '#2e8b57' WHEN 1 THEN '#d9822b' WHEN 2 THEN '#7b4fa3' WHEN 3 THEN '#138d90'
    WHEN 4 THEN '#b8892f' WHEN 5 THEN '#c2577a' WHEN 6 THEN '#5d6d1e' ELSE '#8a5a44' END, id
  FROM courses WHERE id NOT IN (SELECT course_id FROM categories WHERE course_id IS NOT NULL);
`

// Never edit a released migration: add a new one at the end so existing data survives updates.
export const MIGRATIONS = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE items (
    id INTEGER PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('movie','book','song')),
    title TEXT NOT NULL,
    creator TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    genre TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    comments TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
    status TEXT NOT NULL DEFAULT 'want' CHECK (status IN ('want','progress','done'))
  );

  CREATE TABLE shelf_layouts (shelf INTEGER PRIMARY KEY, signature TEXT NOT NULL, positions TEXT NOT NULL);

  CREATE TABLE boards (id INTEGER PRIMARY KEY, name TEXT NOT NULL, is_calendar INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE legend (
    id INTEGER PRIMARY KEY,
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    color TEXT NOT NULL,
    label TEXT NOT NULL
  );
  CREATE TABLE marks (
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    legend_id INTEGER NOT NULL REFERENCES legend(id) ON DELETE CASCADE,
    PRIMARY KEY (board_id, date)
  );

  CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL);
  CREATE TABLE events (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    notes TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    frequency TEXT NOT NULL,
    interval INTEGER NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'day',
    weekday INTEGER NOT NULL DEFAULT 1,
    day_of_month INTEGER NOT NULL DEFAULT 1,
    months TEXT NOT NULL DEFAULT '[]',
    start_date TEXT NOT NULL
  );
  CREATE TABLE completions (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    PRIMARY KEY (task_id, date)
  );

  INSERT INTO boards (id, name, is_calendar) VALUES (1, 'Mood / Humeur', 1);
  INSERT INTO legend (board_id, color, label) VALUES
    (1, '#5fb36a', '😄'), (1, '#a8cf5b', '🙂'), (1, '#f2c94c', '😐'), (1, '#f29a4a', '🙁'), (1, '#dd5c5c', '😢');
  `,
  `
  ALTER TABLE items ADD COLUMN color TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN planned_on TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN started_on TEXT NOT NULL DEFAULT '';
  ALTER TABLE items ADD COLUMN done_on TEXT NOT NULL DEFAULT '';
  ${FIX_DATES}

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
  `,
  `
  CREATE TABLE courses (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE works (
    id INTEGER PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('work','exam')),
    title TEXT NOT NULL,
    date TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    ideas TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE todos (
    id INTEGER PRIMARY KEY,
    work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    percent REAL,
    done INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE documents (
    id INTEGER PRIMARY KEY,
    work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('instructions','work','revision','idea')),
    path TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE links (id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL);

  CREATE TABLE thought_categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE thoughts (
    id INTEGER PRIMARY KEY,
    category_id INTEGER REFERENCES thought_categories(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    date TEXT NOT NULL
  );
  CREATE TABLE victories (id INTEGER PRIMARY KEY, title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', date TEXT NOT NULL);
  CREATE TABLE memories (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    story TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL DEFAULT '',
    pictures TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE meals (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    date TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'dinner',
    status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('want','done')),
    picture TEXT NOT NULL DEFAULT '',
    zoom REAL NOT NULL DEFAULT 1,
    x REAL NOT NULL DEFAULT 0,
    y REAL NOT NULL DEFAULT 0,
    ingredients TEXT NOT NULL DEFAULT '',
    recipe TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE notes (
    id INTEGER PRIMARY KEY,
    text TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#fff2a8',
    x REAL NOT NULL, y REAL NOT NULL,
    page INTEGER NOT NULL DEFAULT 0
  );
  `,
  `
  ALTER TABLE items ADD COLUMN format TEXT NOT NULL DEFAULT 'movie' CHECK (format IN ('movie','series'));
  `,
  `
  ALTER TABLE categories ADD COLUMN course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE;
  ALTER TABLE categories ADD COLUMN position INTEGER;
  ALTER TABLE legend ADD COLUMN position INTEGER;
  ALTER TABLE boards ADD COLUMN position INTEGER;
  ALTER TABLE thought_categories ADD COLUMN position INTEGER;
  ALTER TABLE courses ADD COLUMN position INTEGER;
  ALTER TABLE todos ADD COLUMN position INTEGER;
  ${COURSE_CATEGORIES}
  `
]

export const version = (db: DatabaseSync) =>
  (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version

export function migrate(db: DatabaseSync) {
  for (let v = version(db); v < MIGRATIONS.length; v++) {
    db.exec('BEGIN')
    db.exec(MIGRATIONS[v])
    db.exec(`PRAGMA user_version = ${v + 1}`)
    db.exec('COMMIT')
  }
}
