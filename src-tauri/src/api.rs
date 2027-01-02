use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};

use chrono::{Days, NaiveDate};
use rusqlite::Connection;
use serde_json::{json, Map, Value};

use crate::{
    backup, covers,
    db::{self, all, run, save, text, transaction, Result},
    paths::Places,
    records, search,
};

/// Everything that needs a window or a dialog, so the rest can be tested without one.
pub trait Host {
    fn pick_image(&self) -> Option<PathBuf>;
    /// File dialog; `one` allows a single file.
    fn pick_files(&self, one: bool) -> Vec<PathBuf>;
    fn save_backup_path(&self) -> Option<PathBuf>;
    /// Called once the backup is written, for hosts that cannot write to the chosen place directly.
    fn finish_backup(&self, _written: &Path) -> Result<()> {
        Ok(())
    }
    fn open_backup_path(&self) -> Option<PathBuf>;
    fn open_file(&self, path: &str);
    fn show_file(&self, path: &str);
    fn open_external(&self, url: &str);
}

pub const API_METHODS: &[&str] = &[
    "load", "setSettings",
    "saveItem", "deleteItem", "pickCover", "searchOnline", "searchDetails",
    "saveBoard", "deleteBoard", "saveLegendEntry", "deleteLegendEntry", "setMark",
    "saveCategory", "deleteCategory", "saveEvent", "moveSeries", "detachOccurrence", "skipOccurrence", "deleteEvent",
    "saveTask", "deleteTask", "setCompletion", "saveDecorations",
    "saveRecord", "deleteRecord", "reorder", "addDocuments", "relocateDocument", "openDocument", "openLink", "openRecipe",
    "exportBackup", "importBackup", "snapshot", "applySnapshot",
];

const JSON_SETTINGS: &[&str] = &[
    "order", "names", "views", "cleaningPeriods", "theme", "furniture", "tabColors", "periodColors", "schoolColors",
    "groups",
];

/// Colors a person could not tell apart.
pub(crate) fn too_close(a: &str, b: &str) -> bool {
    let channel = |hex: &str, i: usize| hex.get(i..i + 2).and_then(|h| u8::from_str_radix(h, 16).ok());
    let mut sum = 0.0;
    for i in [1, 3, 5] {
        match (channel(a, i), channel(b, i)) {
            (Some(x), Some(y)) => sum += (x as f64 - y as f64).powi(2),
            _ => return false,
        }
    }
    sum.sqrt() < 45.0
}

fn add_days(date: &str, days: i64) -> Result<String> {
    let from = NaiveDate::parse_from_str(date, "%Y-%m-%d").map_err(text)?;
    let shift = Days::new(days.unsigned_abs());
    let to = if days < 0 { from.checked_sub_days(shift) } else { from.checked_add_days(shift) };
    Ok(to.ok_or("Date out of range")?.format("%Y-%m-%d").to_string())
}

/// The named fields of an object sent by the page, as columns.
fn row<'a>(value: &Value, columns: &[(&str, &'a str)]) -> Vec<(&'a str, Value)> {
    columns.iter().map(|(field, column)| (*column, value[*field].clone())).collect()
}

fn id_of(value: &Value) -> i64 {
    value["id"].as_i64().unwrap_or(0)
}

fn write_event(db: &Connection, event: &Value) -> Result<i64> {
    let columns = [
        ("title", "title"), ("date", "date"), ("time", "time"), ("categoryId", "category_id"), ("notes", "notes"),
        ("repeat", "repeat"), ("repeatInterval", "repeat_interval"), ("repeatUnit", "repeat_unit"),
        ("repeatUntil", "repeat_until"),
    ];
    save(db, "events", id_of(event), &row(event, &columns))
}

fn skip(db: &Connection, id: Value, date: Value) -> Result<()> {
    run(db, "INSERT OR IGNORE INTO event_exceptions VALUES (?, ?)", &[id, date])
}

pub struct Journal {
    db: Mutex<Connection>,
    pub cover_dir: PathBuf,
    data_dir: PathBuf,
    locale: String,
}

impl Journal {
    pub fn open(data_dir: &Path, locale: String) -> Result<Self> {
        let cover_dir = data_dir.join("covers");
        fs::create_dir_all(&cover_dir).map_err(text)?;
        let db = db::open(&data_dir.join("journal.db"))?;
        let used: HashSet<String> = covers::used_images(&db)?.into_iter().collect();
        covers::remove_unused(&cover_dir, &used);
        Ok(Self { db: Mutex::new(db), cover_dir, data_dir: data_dir.into(), locale })
    }

    pub fn db(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn settings(&self, db: &Connection) -> Result<Value> {
        let mut settings = json!({
            "timeFormat": "24", "tmdbKey": "", "bookmarkSide": "right", "order": [], "names": {}, "views": {}, "cleaningPeriods": [],
            "coverColor": "#e8a6ba",
            "theme": { "paper": "#fdeef1", "accent": "#b8466a", "binding": "#a8516e", "ink": "#4a2a36" },
            "furniture": { "bookcase": "#b9788a", "film": "#3d222c" },
            "tabColors": {}, "periodColors": {},
            "schoolColors": { "work": "#4a6fb5", "exam": "#c0392b" },
            "groups": []
        });
        let mut stored = Map::new();
        for entry in all(db, "SELECT * FROM settings", &[])? {
            let key = entry["key"].as_str().unwrap_or_default().to_string();
            let value = if JSON_SETTINGS.contains(&key.as_str()) {
                // A damaged setting goes back to its default rather than keeping the journal shut.
                let Ok(value) = serde_json::from_str(entry["value"].as_str().unwrap_or("null")) else { continue };
                value
            } else {
                entry["value"].clone()
            };
            stored.insert(key, value);
        }
        let language = stored.get("language").and_then(Value::as_str).unwrap_or(&self.locale);
        let language = if language.starts_with("fr") { "fr" } else { "en" };
        // Version 2 showed one period at a time.
        if let Some(old) = stored.remove("cleaningPeriod") {
            if old != "all" && old != "" {
                settings["cleaningPeriods"] = json!([old]);
            }
        }
        for (key, value) in stored {
            settings[key] = value;
        }
        settings["language"] = language.into();
        Ok(settings)
    }

    fn load(&self) -> Result<Value> {
        let db = self.db();
        let query = |sql: &str| all(&db, sql, &[]);
        let mut journal = Map::new();
        journal.insert("settings".into(), self.settings(&db)?);
        let mut put = |name: &str, rows: Vec<Value>| journal.insert(name.into(), rows.into());

        put("items", query(
            "SELECT id, type, format, title, creator, cover, color, genre, date, planned_on AS plannedOn,
             started_on AS startedOn, done_on AS doneOn, description, comments, rating, status FROM items ORDER BY id",
        )?);
        let mut boards = query("SELECT id, name, is_calendar AS isCalendar FROM boards ORDER BY position IS NULL, position, id")?;
        for board in &mut boards {
            board["isCalendar"] = (board["isCalendar"] != 0).into();
        }
        put("boards", boards);
        put("legend", query("SELECT id, board_id AS boardId, color, label FROM legend ORDER BY position IS NULL, position, id")?);
        put("marks", query("SELECT board_id AS boardId, date, legend_id AS legendId FROM marks")?);
        put("categories", query("SELECT id, name, color, parent_id AS parentId, course_id AS courseId FROM categories
             ORDER BY position IS NULL, position, name")?);
        put("events", query(
            "SELECT id, title, date, time, category_id AS categoryId, notes, repeat,
             repeat_interval AS repeatInterval, repeat_unit AS repeatUnit, repeat_until AS repeatUntil
             FROM events ORDER BY date, time, id",
        )?);
        put("exceptions", query("SELECT event_id AS eventId, date FROM event_exceptions")?);
        let mut tasks = query(
            "SELECT id, name, frequency, interval, unit, weekday, day_of_month AS dayOfMonth, months,
             start_date AS startDate FROM tasks ORDER BY name",
        )?;
        for task in &mut tasks {
            task["months"] = records::list_of(&task["months"]);
        }
        put("tasks", tasks);
        put("completions", query("SELECT task_id AS taskId, date FROM completions")?);
        put("decorations", query(
            "SELECT kind, content, x, y, w, h, rotation, color, font, size FROM decorations ORDER BY id",
        )?);
        records::load(&db, &mut journal)?;
        let places = Places::beside(&self.cover_dir);
        for document in journal.get_mut("documents").and_then(Value::as_array_mut).into_iter().flatten() {
            places.apply(document);
        }
        Ok(journal.into())
    }

    fn set_settings(&self, patch: &Map<String, Value>) -> Result<()> {
        let db = self.db();
        if let Some(colors) = patch.get("schoolColors") {
            let (work, exam) = (colors["work"].as_str().unwrap_or_default(), colors["exam"].as_str().unwrap_or_default());
            let used = all(&db, "SELECT color FROM categories WHERE parent_id IS NULL", &[])?;
            let clashes = used.iter().any(|c| {
                let color = c["color"].as_str().unwrap_or_default();
                too_close(color, work) || too_close(color, exam)
            });
            if too_close(work, exam) || clashes {
                return Err("RESERVED_COLOR".into());
            }
        }
        for (key, value) in patch {
            let stored = match value.as_str() {
                Some(plain) if !JSON_SETTINGS.contains(&key.as_str()) => plain.to_string(),
                _ => value.to_string(),
            };
            run(&db, "INSERT OR REPLACE INTO settings VALUES (?, ?)", &[key.as_str().into(), stored.into()])?;
        }
        Ok(())
    }

    fn save_item(&self, item: &Value) -> Result<i64> {
        let mut item = item.clone();
        let cover = item["cover"].as_str().unwrap_or_default().to_string();
        if cover.starts_with("https:") {
            // Books are shown with a color, so their pictures are not downloaded.
            // A failed download must not lose what was typed: save without a cover instead.
            let local = if item["type"] == "book" {
                String::new()
            } else {
                covers::download(&self.cover_dir, &cover).unwrap_or_default()
            };
            item["cover"] = local.into();
        }
        let columns = [
            ("type", "type"), ("format", "format"), ("title", "title"), ("creator", "creator"), ("cover", "cover"), ("color", "color"),
            ("genre", "genre"), ("date", "date"), ("plannedOn", "planned_on"), ("startedOn", "started_on"),
            ("doneOn", "done_on"), ("description", "description"), ("comments", "comments"), ("rating", "rating"),
            ("status", "status"),
        ];
        save(&self.db(), "items", id_of(&item), &row(&item, &columns))
    }

    fn import_backup(&self, host: &dyn Host) -> Result<bool> {
        let Some(file) = host.open_backup_path() else { return Ok(false) };
        let db = self.db();
        // Keep a copy of what is about to be replaced.
        backup::write(&db, &self.cover_dir, &self.data_dir.join("before-last-import.json"))?;
        backup::read(&db, &self.cover_dir, &file)?;
        Ok(true)
    }

    /// One call from the page: a method name and its arguments, as in `JournalApi`.
    pub fn call(&self, host: &dyn Host, method: &str, args: &[Value]) -> Result<Value> {
        let null = Value::Null;
        let arg = |i: usize| args.get(i).unwrap_or(&null);
        let number = |i: usize| arg(i).as_i64().ok_or_else(|| format!("Expected a number for {method}"));
        let string = |i: usize| arg(i).as_str().unwrap_or_default();
        let object = |i: usize| arg(i).as_object().cloned().ok_or_else(|| format!("Expected an object for {method}"));
        let remove = |table: &str| -> Result<Value> {
            run(&self.db(), &format!("DELETE FROM {table} WHERE id = ?"), &[number(0)?.into()])?;
            Ok(Value::Null)
        };

        Ok(match method {
            "load" => self.load()?,
            "setSettings" => self.set_settings(&object(0)?).map(|_| null.clone())?,

            "saveItem" => self.save_item(arg(0))?.into(),
            "deleteItem" => remove("items")?,
            "pickCover" => match host.pick_image() {
                Some(file) => covers::import_file(&self.cover_dir, &file)?.into(),
                None => "".into(),
            },
            "searchOnline" => {
                let settings = self.settings(&self.db())?;
                let language = settings["language"].as_str().unwrap_or("en");
                let key = settings["tmdbKey"].as_str().unwrap_or_default();
                search::search(string(0), string(1), language, key)?.into()
            }
            "searchDetails" => search::details(string(0), arg(1).clone())?,

            "saveBoard" => {
                let board = arg(0);
                let db = self.db();
                transaction(&db, || {
                    if board["isCalendar"] == true {
                        run(&db, "UPDATE boards SET is_calendar = 0", &[])?;
                    }
                    save(&db, "boards", id_of(board), &row(board, &[("name", "name"), ("isCalendar", "is_calendar")]))
                })?
                .into()
            }
            "deleteBoard" => remove("boards")?,
            "saveLegendEntry" => {
                let columns = [("boardId", "board_id"), ("color", "color"), ("label", "label")];
                save(&self.db(), "legend", id_of(arg(0)), &row(arg(0), &columns))?.into()
            }
            "deleteLegendEntry" => remove("legend")?,
            "setMark" => {
                let (board, date) = (arg(0).clone(), arg(1).clone());
                if arg(2).is_null() {
                    run(&self.db(), "DELETE FROM marks WHERE board_id = ? AND date = ?", &[board, date])?;
                } else {
                    run(&self.db(), "INSERT OR REPLACE INTO marks VALUES (?, ?, ?)", &[board, date, arg(2).clone()])?;
                }
                null.clone()
            }

            "saveCategory" => {
                let category = arg(0);
                let db = self.db();
                // The school colors stay recognisable on the calendar.
                if category["parentId"].is_null() {
                    let settings = self.settings(&db)?;
                    let color = category["color"].as_str().unwrap_or_default();
                    let reserved = ["work", "exam"]
                        .iter()
                        .any(|k| too_close(color, settings["schoolColors"][k].as_str().unwrap_or_default()));
                    if reserved {
                        return Err("RESERVED_COLOR".into());
                    }
                }
                let columns = [("name", "name"), ("color", "color"), ("parentId", "parent_id")];
                save(&db, "categories", id_of(category), &row(category, &columns))?.into()
            }
            "deleteCategory" => {
                let id = Value::from(number(0)?);
                let db = self.db();
                transaction(&db, || {
                    // Events of a subcategory move up; subcategories of a category go with it.
                    run(
                        &db,
                        "UPDATE events SET category_id = (SELECT parent_id FROM categories WHERE id = ?)
                         WHERE category_id = ? AND (SELECT parent_id FROM categories WHERE id = ?) IS NOT NULL",
                        &[id.clone(), id.clone(), id.clone()],
                    )?;
                    run(&db, "DELETE FROM categories WHERE id = ?", &[id.clone()])
                })?;
                null.clone()
            }
            "saveEvent" => write_event(&self.db(), arg(0))?.into(),
            "moveSeries" => {
                let (event, days) = (arg(0), number(1)?);
                let db = self.db();
                transaction(&db, || {
                    write_event(&db, event)?;
                    if days == 0 {
                        return Ok(());
                    }
                    let id = event["id"].clone();
                    let dates = all(&db, "SELECT date FROM event_exceptions WHERE event_id = ?", &[id.clone()])?;
                    run(&db, "DELETE FROM event_exceptions WHERE event_id = ?", &[id.clone()])?;
                    for row in dates {
                        let moved = add_days(row["date"].as_str().unwrap_or_default(), days)?;
                        skip(&db, id.clone(), moved.into())?;
                    }
                    Ok(())
                })?;
                null.clone()
            }
            "detachOccurrence" => {
                let (series, date) = (arg(0).clone(), arg(1).clone());
                let mut event = arg(2).clone();
                event["id"] = 0.into();
                event["repeat"] = "".into();
                event["repeatUntil"] = "".into();
                let db = self.db();
                transaction(&db, || {
                    skip(&db, series, date)?;
                    write_event(&db, &event)
                })?
                .into()
            }
            "skipOccurrence" => skip(&self.db(), arg(0).clone(), arg(1).clone()).map(|_| null.clone())?,
            "deleteEvent" => remove("events")?,

            "saveTask" => {
                let columns = [
                    ("name", "name"), ("frequency", "frequency"), ("interval", "interval"), ("unit", "unit"),
                    ("weekday", "weekday"), ("dayOfMonth", "day_of_month"), ("months", "months"),
                    ("startDate", "start_date"),
                ];
                save(&self.db(), "tasks", id_of(arg(0)), &row(arg(0), &columns))?.into()
            }
            "deleteTask" => remove("tasks")?,
            "setCompletion" => {
                let sql = if arg(2) == true {
                    "INSERT OR IGNORE INTO completions VALUES (?, ?)"
                } else {
                    "DELETE FROM completions WHERE task_id = ? AND date = ?"
                };
                run(&self.db(), sql, &[arg(0).clone(), arg(1).clone()])?;
                null.clone()
            }

            // The list is replaced as a whole; its order is the stacking order.
            "saveDecorations" => {
                let list = arg(0).as_array().ok_or("Expected a list")?;
                let db = self.db();
                transaction(&db, || {
                    run(&db, "DELETE FROM decorations", &[])?;
                    let names = ["kind", "content", "x", "y", "w", "h", "rotation", "color", "font", "size"];
                    let columns: Vec<(&str, &str)> = names.iter().map(|n| (*n, *n)).collect();
                    for decoration in list {
                        save(&db, "decorations", 0, &row(decoration, &columns))?;
                    }
                    Ok(())
                })?;
                null.clone()
            }

            "saveRecord" => records::save_record(&self.db(), string(0), object(1)?)?.into(),
            "deleteRecord" => records::delete_record(&self.db(), string(0), number(1)?).map(|_| null.clone())?,
            "reorder" => {
                let ids = arg(1).as_array().ok_or("Expected a list")?;
                records::reorder(&self.db(), string(0), ids).map(|_| null.clone())?
            }
            "addDocuments" => records::add_documents(self, host, number(0)?, string(1)).map(|_| null.clone())?,
            "relocateDocument" => records::relocate_document(self, host, number(0)?).map(|_| null.clone())?,
            "openDocument" => records::open_document(self, host, number(0)?)?.into(),
            "openLink" => {
                let query = "SELECT url AS value FROM links WHERE id = ?";
                records::open_address(self, host, query, number(0)?).map(|_| null.clone())?
            }
            "openRecipe" => {
                let query = "SELECT link AS value FROM meals WHERE id = ?";
                records::open_address(self, host, query, number(0)?).map(|_| null.clone())?
            }

            "exportBackup" => match host.save_backup_path() {
                Some(file) => {
                    backup::write(&self.db(), &self.cover_dir, &file)?;
                    host.finish_backup(&file)?;
                    true.into()
                }
                None => false.into(),
            },
            "importBackup" => self.import_backup(host)?.into(),
            "snapshot" => backup::snapshot(&self.db())?.into(),
            "applySnapshot" => {
                let db = self.db();
                // Unused pictures are deleted at the next start, so a copy holds on to the ones being dropped.
                if arg(1) == true {
                    backup::write(&db, &self.cover_dir, &self.data_dir.join("before-sync.json"))?;
                }
                backup::restore(&db, &self.cover_dir, string(0))?;
                null.clone()
            }

            _ => return Err("Unknown method".into()),
        })
    }
}
