use std::path::Path;

use rusqlite::Connection;
use serde_json::{Map, Value};
use url::Url;

use crate::paths::Places;
use crate::{
    api::{too_close, Host, Journal},
    db::{all, run, save, transaction, Result},
};

pub const MAX_LINKS: usize = 5;

// Opening one of these would run it, so the journal only shows it in its folder.
const PROGRAMS: &str = "app appref-ms application bash bat cmd com command cpl desktop dmg exe gadget hta inf iso img \
    jar js jse lnk msc msi msp pif pkg pl ps1 psm1 py pyw rb reg scpt scr sh terminal tool url vbe vbs workflow wsf \
    wsh zsh accde ade adp apk appinstaller appx appxbundle chm csh diagcab fileloc fish inetloc jnlp ksh library-ms \
    mde mpkg msix msixbundle mst msu prefpane ps1xml psd1 pyz pyzw scf sct search-ms settingcontent-ms vb vbscript webloc \
    website ws wsc xll";

/// For each kind: its table, and the column behind each field.
fn kind(kind: &str) -> Result<(&'static str, &'static [(&'static str, &'static str)])> {
    macro_rules! same {
        ($($n:literal),*) => { &[$(($n, $n)),*] };
    }
    Ok(match kind {
        "course" => ("courses", same!("name")),
        "work" => ("works", &[
            ("courseId", "course_id"), ("kind", "kind"), ("title", "title"), ("date", "date"), ("notes", "notes"),
            ("ideas", "ideas"),
        ]),
        "todo" => ("todos", &[("workId", "work_id"), ("text", "text"), ("percent", "percent"), ("done", "done")]),
        "document" => ("documents", same!("name", "description")),
        "link" => ("links", same!("name", "url")),
        "thoughtCategory" => ("thought_categories", same!("name")),
        "thought" => ("thoughts", &[("categoryId", "category_id"), ("text", "text"), ("date", "date")]),
        "victory" => ("victories", same!("title", "details", "date")),
        "memory" => ("memories", same!("title", "story", "date", "pictures")),
        "meal" => ("meals", same!(
            "name", "date", "type", "status", "picture", "zoom", "x", "y", "ingredients", "recipe", "link"
        )),
        "note" => ("notes", same!("text", "color", "x", "y", "page")),
        _ => return Err("Unknown kind".into()),
    })
}

/// A list kept as text; a damaged one counts as empty, so that the journal still opens.
pub fn list_of(value: &Value) -> Value {
    let found: Vec<Value> = serde_json::from_str(value.as_str().unwrap_or("[]")).unwrap_or_default();
    found.into()
}

pub fn load(db: &Connection, journal: &mut Map<String, Value>) -> Result<()> {
    const LISTS: [(&str, &str); 11] = [
        ("courses", "course"), ("works", "work"), ("todos", "todo"), ("documents", "document"), ("links", "link"),
        ("thoughtCategories", "thoughtCategory"), ("thoughts", "thought"), ("victories", "victory"),
        ("memories", "memory"), ("meals", "meal"), ("notes", "note"),
    ];
    for (list, name) in LISTS {
        let (table, fields) = kind(name)?;
        let extra: &[(&str, &str)] =
            if name == "document" { &[("workId", "work_id"), ("role", "role"), ("path", "path")] } else { &[] };
        let columns: Vec<String> =
            fields.iter().chain(extra).map(|(field, column)| format!("{column} AS {field}")).collect();
        // Courses take the place of their calendar category. Until arranged by hand, they go by name and the others by age.
        let order = match name {
            "course" => {
                "(SELECT position FROM categories WHERE course_id = courses.id) IS NULL,
                 (SELECT position FROM categories WHERE course_id = courses.id), name COLLATE NOCASE"
            }
            "todo" | "thoughtCategory" => "position IS NULL, position, id",
            _ => "id",
        };
        let mut rows = all(db, &format!("SELECT id, {} FROM {table} ORDER BY {order}", columns.join(", ")), &[])?;
        for row in &mut rows {
            if name == "todo" {
                row["done"] = (row["done"] != 0).into();
            }
            if name == "memory" {
                row["pictures"] = list_of(&row["pictures"]);
            }
        }
        journal.insert(list.into(), rows.into());
    }
    Ok(())
}

pub fn is_program(path: &str) -> bool {
    // Windows ignores trailing dots and spaces, so "run.exe. " is still a program.
    let name = path.trim_end_matches(['.', ' ']).to_lowercase();
    let extension = name.rsplit('.').next().unwrap_or_default();
    // "run.exe::$DATA" is Windows' other way of writing run.exe.
    name.contains("::$") || PROGRAMS.split_whitespace().any(|p| p == extension)
}

/// An address the browser can open, or "" when it is not a web address.
pub fn web_address(input: &str) -> String {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let has_scheme = trimmed.split_once(':').is_some_and(|(scheme, _)| {
        scheme.starts_with(|c: char| c.is_ascii_alphabetic())
            && scheme.chars().all(|c| c.is_ascii_alphanumeric() || "+.-".contains(c))
    });
    let full = if has_scheme { trimmed.to_string() } else { format!("https://{trimmed}") };
    match Url::parse(&full) {
        Ok(url) if url.scheme() == "https" || url.scheme() == "http" => url.into(),
        _ => String::new(),
    }
}

/// Whether item `id` (0 for a new one) can take this percentage without the total passing 100.
fn fits(todos: &[Value], id: i64, percent: Option<f64>) -> bool {
    let others: Vec<&Value> = todos.iter().filter(|t| t["id"].as_i64() != Some(id)).collect();
    let total: f64 = others.iter().filter_map(|t| t["percent"].as_f64()).sum::<f64>() + percent.unwrap_or(0.0);
    let blanks = others.iter().filter(|t| t["percent"].is_null()).count() + percent.is_none() as usize;
    if percent.is_some_and(|p| !(p > 0.0)) {
        return false;
    }
    // Blank items need something left to share.
    // Decimals do not add up exactly: 0.2 + 83.9 + 15.9 gives slightly more than 100.
    if blanks > 0 { total < 100.0 - 1e-9 } else { total <= 100.0 + 1e-9 }
}

const COURSE_COLORS: [&str; 8] =
    ["#2e8b57", "#d9822b", "#7b4fa3", "#138d90", "#b8892f", "#c2577a", "#5d6d1e", "#8a5a44"];

/// The colors of work and exams.
fn school_colors(db: &Connection) -> Result<[String; 2]> {
    let stored = all(db, "SELECT value FROM settings WHERE key = 'schoolColors'", &[])?;
    let colors: Value =
        stored.first().and_then(|s| serde_json::from_str(s["value"].as_str()?).ok()).unwrap_or_default();
    let color = |kind: &str, usual: &str| colors[kind].as_str().unwrap_or(usual).to_string();
    Ok([color("work", "#4a6fb5"), color("exam", "#c0392b")])
}

/// The category of a course has its name, and the color chosen for it.
fn follow_course(db: &Connection, course: i64, record: &Map<String, Value>) -> Result<()> {
    let name = record.get("name");
    let color = record.get("color").and_then(Value::as_str).filter(|c| !c.is_empty());
    let found = all(db, "SELECT id FROM categories WHERE course_id = ?", &[course.into()])?;
    if let Some(category) = found.first() {
        let id = category["id"].clone();
        if let Some(name) = name {
            run(db, "UPDATE categories SET name = ? WHERE id = ?", &[name.clone(), id.clone()])?;
        }
        if let Some(color) = color {
            run(db, "UPDATE categories SET color = ? WHERE id = ?", &[color.into(), id])?;
        }
        return Ok(());
    }
    let used = all(db, "SELECT color FROM categories WHERE course_id IS NOT NULL", &[])?;
    let reserved = school_colors(db)?;
    let free: Vec<&str> =
        COURSE_COLORS.into_iter().filter(|c| !reserved.iter().any(|r| too_close(c, r))).collect();
    let next = free
        .iter()
        .find(|c| !used.iter().any(|u| u["color"] == **c))
        .or_else(|| free.get(used.len() % free.len().max(1)))
        .copied()
        .unwrap_or(COURSE_COLORS[0]);
    let row = [
        ("name", name.cloned().unwrap_or_else(|| "".into())),
        ("color", color.unwrap_or(next).into()),
        ("course_id", course.into()),
    ];
    save(db, "categories", 0, &row).map(drop)
}

/// Puts a list in the order of the ids given.
pub fn reorder(db: &Connection, list: &str, ids: &[Value]) -> Result<()> {
    let table = match list {
        "categories" | "legend" | "boards" | "todos" => list,
        "thoughtCategories" => "thought_categories",
        _ => return Err("Unknown list".into()),
    };
    transaction(db, || {
        for (position, id) in ids.iter().enumerate() {
            let query = format!("UPDATE {table} SET position = ? WHERE id = ?");
            run(db, &query, &[position.into(), id.clone()])?;
        }
        Ok(())
    })
}

fn check(db: &Connection, name: &str, record: &mut Map<String, Value>) -> Result<()> {
    let id = record.get("id").and_then(Value::as_i64).unwrap_or(0);
    let address = |v: Option<&Value>| web_address(v.and_then(Value::as_str).unwrap_or_default());
    match name {
        "document" if id == 0 => return Err("Documents are added with the file dialog".into()),
        "link" => {
            if id == 0 && all(db, "SELECT id FROM links", &[])?.len() >= MAX_LINKS {
                return Err("TOO_MANY_LINKS".into());
            }
            if record.contains_key("url") {
                let url = address(record.get("url"));
                if url.is_empty() {
                    return Err("NOT_A_WEB_ADDRESS".into());
                }
                record.insert("url".into(), url.into());
            }
        }
        "course" => {
            if let Some(color) = record.get("color").and_then(Value::as_str) {
                if school_colors(db)?.iter().any(|reserved| too_close(color, reserved)) {
                    return Err("RESERVED_COLOR".into());
                }
            }
        }
        "meal" if record.contains_key("link") => {
            let link = address(record.get("link"));
            record.insert("link".into(), link.into());
        }
        "todo" if record.contains_key("percent") => {
            let work = match record.get("workId") {
                Some(work) => work.clone(),
                None => all(db, "SELECT work_id AS workId FROM todos WHERE id = ?", &[id.into()])?
                    .first()
                    .map(|t| t["workId"].clone())
                    .ok_or("Unknown to-do")?,
            };
            let todos = all(db, "SELECT id, percent FROM todos WHERE work_id = ?", &[work])?;
            if !fits(&todos, id, record["percent"].as_f64()) {
                return Err("OVER_100".into());
            }
        }
        _ => {}
    }
    Ok(())
}

pub fn save_record(db: &Connection, name: &str, mut record: Map<String, Value>) -> Result<i64> {
    check(db, name, &mut record)?;
    let (table, fields) = kind(name)?;
    let row: Vec<(&str, Value)> =
        fields.iter().filter_map(|(field, column)| record.get(*field).map(|v| (*column, v.clone()))).collect();
    let id = record.get("id").and_then(Value::as_i64).unwrap_or(0);
    if name != "course" {
        return save(db, table, id, &row);
    }
    transaction(db, || {
        let id = save(db, table, id, &row)?;
        follow_course(db, id, &record)?;
        Ok(id)
    })
}

pub fn delete_record(db: &Connection, name: &str, id: i64) -> Result<()> {
    let table = kind(name)?.0;
    transaction(db, || {
        // The category of a course goes with it, and so do the events in it.
        if name == "course" {
            let query = "DELETE FROM events WHERE category_id IN (SELECT id FROM categories WHERE course_id = ?)";
            run(db, query, &[id.into()])?;
        }
        run(db, &format!("DELETE FROM {table} WHERE id = ?"), &[id.into()])
    })
}

fn column(journal: &Journal, query: &str, id: i64) -> Result<String> {
    let rows = all(&journal.db(), query, &[id.into()])?;
    Ok(rows.first().and_then(|r| r["value"].as_str()).unwrap_or_default().to_string())
}

pub fn add_documents(journal: &Journal, host: &dyn Host, work: i64, role: &str) -> Result<()> {
    // The database is not held while the dialog is open.
    let paths = host.pick_files(false);
    let db = journal.db();
    for path in paths {
        let row = [("work_id", work.into()), ("role", role.into()), ("path", path.to_string_lossy().into())];
        save(&db, "documents", 0, &row)?;
    }
    Ok(())
}

pub fn relocate_document(journal: &Journal, host: &dyn Host, id: i64) -> Result<()> {
    let Some(path) = host.pick_files(true).into_iter().next() else { return Ok(()) };
    let original = column(journal, "SELECT path AS value FROM documents WHERE id = ?", id)?;
    // A location that does not exist here may well exist on the device that recorded it.
    if Path::new(&original).exists() {
        save(&journal.db(), "documents", id, &[("path", path.to_string_lossy().into())])?;
    } else {
        Places::beside(&journal.cover_dir).keep(id, &original, &path.to_string_lossy())?;
    }
    Ok(())
}

// The page only names a document; the path to open always comes from the database.
pub fn open_document(journal: &Journal, host: &dyn Host, id: i64) -> Result<&'static str> {
    let original = column(journal, "SELECT path AS value FROM documents WHERE id = ?", id)?;
    let path = Places::beside(&journal.cover_dir).find(id, &original);
    if path.is_empty() || !Path::new(&path).exists() {
        return Ok("missing");
    }
    if is_program(&path) {
        host.show_file(&path);
        return Ok("shown");
    }
    host.open_file(&path);
    Ok("opened")
}

pub fn open_address(journal: &Journal, host: &dyn Host, query: &str, id: i64) -> Result<()> {
    let url = web_address(&column(journal, query, id)?);
    if !url.is_empty() {
        host.open_external(&url);
    }
    Ok(())
}
