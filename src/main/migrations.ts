import type { DatabaseSync } from 'node:sqlite'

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
  `
]

export function migrate(db: DatabaseSync) {
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN')
    db.exec(MIGRATIONS[v])
    db.exec(`PRAGMA user_version = ${v + 1}`)
    db.exec('COMMIT')
  }
}
