use std::{collections::HashSet, fs, path::Path};

use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::Connection;
use serde_json::{json, Map, Value};

use crate::{
    check,
    covers::{is_cover_name, used_images},
    db::{all, run, text, transaction, Result, COURSE_CATEGORIES, FIX_DATES, MIGRATIONS},
    paths::Places,
};

// Parents come before children so foreign keys hold while restoring.
const TABLES: [&str; 22] = [
    "settings", "items", "boards", "legend", "marks", "courses", "categories", "events", "event_exceptions", "tasks",
    "completions", "decorations", "works", "todos", "documents", "links", "thought_categories",
    "thoughts", "victories", "memories", "meals", "notes",
];
const SECRET: &str = "tmdbKey";

/// Same file format as the Electron version, so a backup moves from one to the other.
/// Every table. Without a cover folder, the pictures stay behind: that is what goes online.
fn collect(db: &Connection, cover_dir: Option<&Path>) -> Result<Value> {
    let mut tables = Map::new();
    for table in TABLES {
        let order = if table == "categories" { " ORDER BY parent_id IS NOT NULL" } else { "" };
        let mut rows = all(db, &format!("SELECT * FROM {table}{order}"), &[])?;
        if table == "settings" {
            rows.retain(|row| row["key"] != SECRET);
        }
        tables.insert(table.into(), rows.into());
    }
    let mut covers = Map::new();
    if let Some(cover_dir) = cover_dir {
        for cover in used_images(db)? {
            let data = fs::read(cover_dir.join(&cover)).map(|bytes| STANDARD.encode(bytes)).unwrap_or_default();
            covers.insert(cover, data.into());
        }
    }
    Ok(json!({ "app": "my-journal", "version": MIGRATIONS.len(), "tables": tables, "covers": covers }))
}

pub fn write(db: &Connection, cover_dir: &Path, file: &Path) -> Result<()> {
    let mut backup = collect(db, Some(cover_dir))?;
    // A backup file says where the documents are on this device.
    let places = Places::beside(cover_dir);
    for document in backup["tables"]["documents"].as_array_mut().into_iter().flatten() {
        places.apply(document);
    }
    fs::write(file, backup.to_string()).map_err(text)
}

pub fn snapshot(db: &Connection) -> Result<String> {
    Ok(collect(db, None)?.to_string())
}

pub fn read(db: &Connection, cover_dir: &Path, file: &Path) -> Result<()> {
    restore(db, cover_dir, &fs::read_to_string(file).map_err(text)?)
}

/// Replaces the journal with a backup or a snapshot. Secrets of this device are kept.
pub fn restore(db: &Connection, cover_dir: &Path, data: &str) -> Result<()> {
    let backup: Value = serde_json::from_str(data).map_err(text)?;
    let version = backup["version"].as_u64().unwrap_or(0);
    if backup["app"] != "my-journal" || version < 1 || version > MIGRATIONS.len() as u64 {
        return Err("Not a compatible backup".into());
    }

    for (name, data) in backup["covers"].as_object().into_iter().flatten() {
        let data = data.as_str().unwrap_or_default();
        if is_cover_name(name) && !data.is_empty() {
            fs::write(cover_dir.join(name), STANDARD.decode(data).map_err(text)?).map_err(text)?;
        }
    }

    transaction(db, || {
        let secrets = all(db, "SELECT * FROM settings WHERE key = ?", &[SECRET.into()])?;
        for table in TABLES.iter().rev() {
            run(db, &format!("DELETE FROM {table}"), &[])?;
        }
        for table in TABLES {
            let known: HashSet<String> = all(db, &format!("PRAGMA table_info({table})"), &[])?
                .iter()
                .filter_map(|c| c["name"].as_str().map(String::from))
                .collect();
            for row in backup["tables"][table].as_array().into_iter().flatten() {
                let row = row.as_object().ok_or("Not a compatible backup")?;
                let (columns, values): (Vec<&str>, Vec<Value>) =
                    row.iter().filter(|(c, _)| known.contains(*c)).map(|(c, v)| (c.as_str(), v.clone())).unzip();
                let marks = vec!["?"; columns.len()].join(", ");
                run(db, &format!("INSERT INTO {table} ({}) VALUES ({marks})", columns.join(", ")), &values)?;
            }
        }
        if version < 2 {
            db.execute_batch(FIX_DATES).map_err(text)?;
        }
        db.execute_batch(COURSE_CATEGORIES).map_err(text)?;
        check::restored(db)?;
        for s in &secrets {
            run(db, "INSERT OR REPLACE INTO settings VALUES (?, ?)", &[s["key"].clone(), s["value"].clone()])?;
        }
        Ok(())
    })
}
