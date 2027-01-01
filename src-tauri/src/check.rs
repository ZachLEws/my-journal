//! A backup may be damaged, or come from someone else. Run inside the restore, so that refusing it
//! leaves the journal as it was. The same rules as src/main/check.ts.

use rusqlite::Connection;
use serde_json::Value;

use crate::{
    covers::is_cover_name,
    db::{all, run, Result},
};

/// `d` stands for a digit; a date's year may have up to six.
fn shaped(value: &str, shape: &str) -> bool {
    value.len() == shape.len()
        && value.bytes().zip(shape.bytes()).all(|(v, s)| if s == b'd' { v.is_ascii_digit() } else { v == s })
}

fn is_date(value: &str) -> bool {
    ["dddd-dd-dd", "ddddd-dd-dd", "dddddd-dd-dd"].iter().any(|shape| shaped(value, shape))
}

fn is_time(value: &str) -> bool {
    shaped(value, "dd:dd")
}

// Table, column, whether it may be empty, and which rows it applies to.
const FORMATS: [(&str, &str, fn(&str) -> bool, bool, &str); 16] = [
    ("events", "date", is_date, false, ""),
    ("events", "time", is_time, true, ""),
    ("events", "repeat_until", is_date, true, ""),
    ("event_exceptions", "date", is_date, false, ""),
    ("tasks", "start_date", is_date, false, ""),
    ("completions", "date", is_date, false, ""),
    ("marks", "date", is_date, false, ""),
    ("items", "date", is_date, true, " WHERE type != 'book'"),
    ("items", "planned_on", is_date, true, ""),
    ("items", "started_on", is_date, true, ""),
    ("items", "done_on", is_date, true, ""),
    ("works", "date", is_date, true, ""),
    ("thoughts", "date", is_date, false, ""),
    ("victories", "date", is_date, false, ""),
    ("memories", "date", is_date, true, ""),
    ("meals", "date", is_date, true, ""),
];

const LISTS: [&str; 3] = ["order", "cleaningPeriods", "groups"];
const OBJECTS: [&str; 7] = ["names", "views", "theme", "furniture", "tabColors", "periodColors", "schoolColors"];

fn refuse<T>() -> Result<T> {
    Err("Not a compatible backup".into())
}

fn parse(value: &Value) -> Result<Value> {
    serde_json::from_str(value.as_str().unwrap_or_default()).or_else(|_| refuse())
}

pub fn restored(db: &Connection) -> Result<()> {
    for (table, column, fits, may_be_empty, filter) in FORMATS {
        for row in all(db, &format!("SELECT {column} AS value FROM {table}{filter}"), &[])? {
            let value = row["value"].as_str();
            if !value.is_some_and(|v| (may_be_empty && v.is_empty()) || fits(v)) {
                return refuse();
            }
        }
    }

    for entry in all(db, "SELECT * FROM settings", &[])? {
        let key = entry["key"].as_str().unwrap_or_default();
        if LISTS.contains(&key) {
            let value = parse(&entry["value"])?;
            let Some(list) = value.as_array() else { return refuse() };
            if key == "groups" && !list.iter().all(|g| g["sections"].is_array()) {
                return refuse();
            }
        } else if OBJECTS.contains(&key) && !parse(&entry["value"])?.is_object() {
            return refuse();
        }
    }

    for task in all(db, "SELECT months AS value FROM tasks", &[])? {
        if !parse(&task["value"])?.is_array() {
            return refuse();
        }
    }

    // Pictures are files of this journal, never addresses: one from elsewhere would tell its owner when you look.
    for (table, column) in [("items", "cover"), ("meals", "picture")] {
        for row in all(db, &format!("SELECT id, {column} AS name FROM {table}"), &[])? {
            let name = row["name"].as_str().unwrap_or_default();
            if !name.is_empty() && !is_cover_name(name) {
                run(db, &format!("UPDATE {table} SET {column} = '' WHERE id = ?"), &[row["id"].clone()])?;
            }
        }
    }
    for row in all(db, "SELECT id, content FROM decorations WHERE kind = 'image'", &[])? {
        if !is_cover_name(row["content"].as_str().unwrap_or_default()) {
            run(db, "DELETE FROM decorations WHERE id = ?", &[row["id"].clone()])?;
        }
    }
    for row in all(db, "SELECT id, pictures FROM memories", &[])? {
        let value = parse(&row["pictures"])?;
        let Some(list) = value.as_array() else { return refuse() };
        let kept: Vec<&str> = list.iter().filter_map(Value::as_str).filter(|p| is_cover_name(p)).collect();
        let text = serde_json::to_string(&kept).unwrap_or_else(|_| "[]".into());
        run(db, "UPDATE memories SET pictures = ? WHERE id = ?", &[text.into(), row["id"].clone()])?;
    }
    Ok(())
}
