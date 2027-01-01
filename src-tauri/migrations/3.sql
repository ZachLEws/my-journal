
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
  