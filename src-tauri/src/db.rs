use std::path::Path;

use rusqlite::{params_from_iter, types::ValueRef, Connection};
use serde_json::{Map, Value};

pub const MIGRATIONS: [&str; 5] = [
    include_str!("../migrations/1.sql"),
    include_str!("../migrations/2.sql"),
    include_str!("../migrations/3.sql"),
    include_str!("../migrations/4.sql"),
    concat!(include_str!("../migrations/5.sql"), include_str!("../migrations/course_categories.sql")),
];
pub const COURSE_CATEGORIES: &str = include_str!("../migrations/course_categories.sql");
pub const FIX_DATES: &str = include_str!("../migrations/fix_dates.sql");

pub type Result<T> = std::result::Result<T, String>;

pub fn text<E: ToString>(error: E) -> String {
    error.to_string()
}

fn version(db: &Connection) -> Result<usize> {
    db.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)).map(|v| v as usize).map_err(text)
}

pub fn open(file: &Path) -> Result<Connection> {
    let db = Connection::open(file).map_err(text)?;
    db.execute_batch("PRAGMA foreign_keys = ON").map_err(text)?;
    let from = version(&db)?;
    // Keep a copy of an existing journal before changing its structure.
    if from > 0 && from < MIGRATIONS.len() {
        let copy = format!("{}.v{from}.bak", file.display());
        if !Path::new(&copy).exists() {
            db.execute("VACUUM INTO ?", [&copy]).map_err(text)?;
        }
    }
    for (v, sql) in MIGRATIONS.iter().enumerate().skip(from) {
        db.execute_batch(&format!("BEGIN;{sql};PRAGMA user_version = {};COMMIT", v + 1)).map_err(text)?;
    }
    Ok(db)
}

/// JSON values go to SQLite as JavaScript values did: booleans as 0 or 1, lists as text.
fn sql(value: &Value) -> rusqlite::types::Value {
    use rusqlite::types::Value as Sql;
    match value {
        Value::Null => Sql::Null,
        Value::Bool(b) => Sql::Integer(*b as i64),
        Value::Number(n) => match n.as_i64() {
            Some(i) => Sql::Integer(i),
            None => Sql::Real(n.as_f64().unwrap_or_default()),
        },
        Value::String(s) => Sql::Text(s.clone()),
        other => Sql::Text(other.to_string()),
    }
}

pub fn all(db: &Connection, query: &str, args: &[Value]) -> Result<Vec<Value>> {
    let mut statement = db.prepare(query).map_err(text)?;
    let names: Vec<String> = statement.column_names().map(str::to_string).collect();
    let mut rows = statement.query(params_from_iter(args.iter().map(sql))).map_err(text)?;
    let mut found = Vec::new();
    while let Some(row) = rows.next().map_err(text)? {
        let mut object = Map::new();
        for (i, name) in names.iter().enumerate() {
            let value = match row.get_ref(i).map_err(text)? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(n) => n.into(),
                ValueRef::Real(n) => n.into(),
                ValueRef::Text(s) | ValueRef::Blob(s) => String::from_utf8_lossy(s).into_owned().into(),
            };
            object.insert(name.clone(), value);
        }
        found.push(Value::Object(object));
    }
    Ok(found)
}

pub fn run(db: &Connection, query: &str, args: &[Value]) -> Result<()> {
    db.execute(query, params_from_iter(args.iter().map(sql))).map(drop).map_err(text)
}

/// Inserts when id is 0, updates otherwise. Table and column names come from the code, never from input.
pub fn save(db: &Connection, table: &str, id: i64, row: &[(&str, Value)]) -> Result<i64> {
    let columns: Vec<&str> = row.iter().map(|(c, _)| *c).collect();
    let mut values: Vec<Value> = row.iter().map(|(_, v)| v.clone()).collect();
    if id != 0 {
        let set: Vec<String> = columns.iter().map(|c| format!("{c} = ?")).collect();
        values.push(id.into());
        run(db, &format!("UPDATE {table} SET {} WHERE id = ?", set.join(", ")), &values)?;
        return Ok(id);
    }
    let marks = vec!["?"; columns.len()].join(", ");
    run(db, &format!("INSERT INTO {table} ({}) VALUES ({marks})", columns.join(", ")), &values)?;
    Ok(db.last_insert_rowid())
}

pub fn transaction<T>(db: &Connection, work: impl FnOnce() -> Result<T>) -> Result<T> {
    // Rolled back when dropped without a commit.
    let transaction = db.unchecked_transaction().map_err(text)?;
    let result = work()?;
    transaction.commit().map_err(text)?;
    Ok(result)
}
