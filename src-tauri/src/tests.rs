//! The same behaviour as tests/data.test.ts checks for the Electron version.
use std::{cell::RefCell, fs, path::PathBuf};

use serde_json::{json, Value};

use crate::{
    api::{Host, Journal},
    covers, db,
    records::{is_program, web_address},
};

#[derive(Default)]
struct Fake {
    picked: Vec<PathBuf>,
    backup: PathBuf,
    opened: RefCell<Vec<String>>,
    shown: RefCell<Vec<String>>,
}

impl Host for Fake {
    fn pick_image(&self) -> Option<PathBuf> {
        self.picked.first().cloned()
    }
    fn pick_files(&self, _one: bool) -> Vec<PathBuf> {
        self.picked.clone()
    }
    fn save_backup_path(&self) -> Option<PathBuf> {
        Some(self.backup.clone())
    }
    fn open_backup_path(&self) -> Option<PathBuf> {
        Some(self.backup.clone())
    }
    fn open_file(&self, path: &str) {
        self.opened.borrow_mut().push(path.into());
    }
    fn show_file(&self, path: &str) {
        self.shown.borrow_mut().push(path.into());
    }
    fn open_external(&self, url: &str) {
        self.opened.borrow_mut().push(url.into());
    }
}

struct Test {
    dir: PathBuf,
    journal: Journal,
    host: Fake,
}

impl Test {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("journal-{}", uuid::Uuid::new_v4()));
        let journal = Journal::open(&dir, "fr-CA".into()).unwrap();
        let host = Fake { backup: dir.join("backup.json"), ..Default::default() };
        Test { dir, journal, host }
    }
    fn call(&self, method: &str, args: Value) -> Value {
        self.try_call(method, args).unwrap()
    }
    fn try_call(&self, method: &str, args: Value) -> Result<Value, String> {
        self.journal.call(&self.host, method, args.as_array().unwrap())
    }
    fn id(&self, method: &str, args: Value) -> i64 {
        self.call(method, args).as_i64().unwrap()
    }
    fn load(&self) -> Value {
        self.call("load", json!([]))
    }
}

impl Drop for Test {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

fn event(patch: Value) -> Value {
    let mut event = json!({
        "id": 0, "title": "x", "date": "2027-02-20", "time": "", "categoryId": null, "notes": "",
        "repeat": "", "repeatInterval": 1, "repeatUnit": "week", "repeatUntil": ""
    });
    for (key, value) in patch.as_object().unwrap() {
        event[key] = value.clone();
    }
    event
}

fn item(kind: &str, title: &str) -> Value {
    json!({
        "id": 0, "type": kind, "format": "movie", "title": title, "creator": "", "cover": "", "color": "", "genre": "", "date": "",
        "plannedOn": "2027-03-01", "startedOn": "", "doneOn": "", "description": "", "comments": "", "rating": 4,
        "status": "want"
    })
}

fn category(name: &str, parent: Value) -> Value {
    json!([{ "id": 0, "name": name, "color": "#000000", "parentId": parent }])
}

#[test]
fn starts_empty_and_takes_the_language_from_the_computer() {
    let t = Test::new();
    let journal = t.load();
    assert_eq!(journal["settings"]["language"], "fr");
    assert_eq!(journal["boards"][0]["isCalendar"], true);
    assert_eq!(journal["decorations"].as_array().unwrap().len(), 4);
    t.call("setSettings", json!([{ "language": "en", "order": ["music"], "names": { "music": "Songs" } }]));
    let settings = &t.load()["settings"];
    assert_eq!(settings["language"], "en");
    assert_eq!(settings["order"], json!(["music"]));
    assert_eq!(settings["names"]["music"], "Songs");
}

#[test]
fn upgrades_a_version_1_journal_and_keeps_a_copy() {
    let dir = std::env::temp_dir().join(format!("journal-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&dir).unwrap();
    let old = rusqlite::Connection::open(dir.join("journal.db")).unwrap();
    old.execute_batch(db::MIGRATIONS[0]).unwrap();
    old.execute_batch(
        "PRAGMA user_version = 1;
         INSERT INTO items (type, title, date, comments) VALUES
           ('movie', 'Vague', 'spring 99', 'liked it'), ('book', 'Full', '1965-08-01', '');",
    )
    .unwrap();
    drop(old);
    let journal = Journal::open(&dir, "en".into()).unwrap();
    let loaded = journal.call(&Fake::default(), "load", &[]).unwrap();
    assert_eq!(loaded["items"][0]["comments"], "liked it\nspring 99");
    assert_eq!(loaded["items"][1]["date"], "1965");
    assert!(dir.join("journal.db.v1.bak").exists());
    drop(journal);
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn keeps_categories_events_and_series_right() {
    let t = Test::new();
    let school = t.id("saveCategory", category("School", Value::Null));
    let exams = t.id("saveCategory", category("Exams", school.into()));
    t.call("saveEvent", json!([event(json!({ "categoryId": exams }))]));
    t.call("deleteCategory", json!([school]));
    assert_eq!(t.load()["events"], json!([]));

    let series = event(json!({ "date": "2027-01-04", "repeat": "weekly" }));
    let id = t.id("saveEvent", json!([series]));
    t.call("skipOccurrence", json!([id, "2027-01-11"]));
    t.call("detachOccurrence", json!([id, "2027-01-18", event(json!({ "date": "2027-01-19" }))]));
    let mut moved = series.clone();
    moved["id"] = id.into();
    moved["date"] = "2027-01-05".into();
    t.call("moveSeries", json!([moved, 1]));
    let exceptions = t.load()["exceptions"].clone();
    assert_eq!(exceptions, json!([{ "eventId": id, "date": "2027-01-12" }, { "eventId": id, "date": "2027-01-19" }]));
}

#[test]
fn keeps_one_calendar_board_and_reserves_the_school_colors() {
    let t = Test::new();
    t.call("saveBoard", json!([{ "id": 0, "name": "Sleep", "isCalendar": true }]));
    let calendars: Vec<Value> =
        t.load()["boards"].as_array().unwrap().iter().filter(|b| b["isCalendar"] == true).cloned().collect();
    assert_eq!(calendars.len(), 1);
    let clash = json!([{ "id": 0, "name": "c", "color": "#c0392b", "parentId": null }]);
    assert_eq!(t.try_call("saveCategory", clash).unwrap_err(), "RESERVED_COLOR");
}

#[test]
fn checks_to_dos_links_and_documents() {
    let t = Test::new();
    let course = t.id("saveRecord", json!(["course", { "id": 0, "name": "History" }]));
    let work = t.id("saveRecord", json!(["work", { "id": 0, "courseId": course, "kind": "work", "title": "Essay" }]));
    let todo = |percent: Value| json!(["todo", { "id": 0, "workId": work, "text": "a", "percent": percent, "done": true }]);
    t.call("saveRecord", todo(json!(50)));
    t.call("saveRecord", todo(Value::Null));
    assert_eq!(t.try_call("saveRecord", todo(json!(60))).unwrap_err(), "OVER_100");
    assert_eq!(t.load()["todos"][0]["done"], true);

    let link = |url: &str| json!(["link", { "id": 0, "name": "", "url": url }]);
    assert_eq!(t.try_call("saveRecord", link("file:///c:/x")).unwrap_err(), "NOT_A_WEB_ADDRESS");
    let id = t.id("saveRecord", link("moodle.example.ca"));
    t.call("openLink", json!([id]));
    assert_eq!(t.host.opened.borrow()[0], "https://moodle.example.ca/");
    for _ in 0..4 {
        t.call("saveRecord", link("example.com"));
    }
    assert_eq!(t.try_call("saveRecord", link("example.com")).unwrap_err(), "TOO_MANY_LINKS");
}

#[test]
fn opens_documents_but_only_shows_programs() {
    let mut t = Test::new();
    let (essay, script) = (t.dir.join("essay.txt"), t.dir.join("run.bat"));
    fs::write(&essay, "x").unwrap();
    fs::write(&script, "x").unwrap();
    t.host.picked = vec![essay.clone(), script];
    let course = t.id("saveRecord", json!(["course", { "id": 0, "name": "c" }]));
    let work = t.id("saveRecord", json!(["work", { "id": 0, "courseId": course, "kind": "work", "title": "w" }]));
    t.call("addDocuments", json!([work, "work"]));
    let documents = t.load()["documents"].clone();
    assert_eq!(t.call("openDocument", json!([documents[0]["id"]])), "opened");
    assert_eq!(t.call("openDocument", json!([documents[1]["id"]])), "shown");
    fs::remove_file(essay).unwrap();
    assert_eq!(t.call("openDocument", json!([documents[0]["id"]])), "missing");
    assert!(is_program("C:\\x\\run.EXE. "));
    assert_eq!(web_address("javascript:alert(1)"), "");
}

#[test]
fn restores_a_backup_with_pictures_without_exporting_the_key() {
    let t = Test::new();
    let picture = "11111111-1111-1111-1111-111111111111.png";
    let path = t.journal.cover_dir.join(picture);
    fs::write(&path, "picture").unwrap();
    t.call("setSettings", json!([{ "tmdbKey": "secret" }]));
    t.call("saveDecorations", json!([[{ "kind": "image", "content": picture, "x": 1, "y": 2, "w": 3, "h": 4,
        "rotation": 5, "color": "#000000", "font": "hand", "size": 40 }]]));
    t.call("saveItem", json!([item("book", "Kept")]));
    assert_eq!(t.call("exportBackup", json!([])), true);
    assert!(!fs::read_to_string(&t.host.backup).unwrap().contains("secret"));

    fs::remove_file(&path).unwrap();
    t.call("saveItem", json!([item("book", "Added later")]));
    t.call("saveDecorations", json!([[]]));
    assert_eq!(t.call("importBackup", json!([])), true);
    let journal = t.load();
    assert_eq!(journal["items"].as_array().unwrap().len(), 1);
    assert_eq!(journal["decorations"].as_array().unwrap().len(), 1);
    assert_eq!(journal["settings"]["tmdbKey"], "secret");
    assert!(path.exists() && t.dir.join("before-last-import.json").exists());
}

#[test]
fn goes_online_without_pictures_and_keeps_its_own_document_locations() {
    let mut t = Test::new();
    let picture = "22222222-2222-2222-2222-222222222222.png";
    fs::write(t.journal.cover_dir.join(picture), "picture").unwrap();
    t.call("setSettings", json!([{ "tmdbKey": "secret" }]));
    t.call("saveDecorations", json!([[{ "kind": "image", "content": picture, "x": 1, "y": 2, "w": 3, "h": 4,
        "rotation": 0, "color": "#000000", "font": "hand", "size": 40 }]]));
    let course = t.call("saveRecord", json!(["course", { "id": 0, "name": "Art" }]));
    let work = t.call("saveRecord", json!(["work", { "id": 0, "courseId": course, "kind": "work", "title": "Essay" }]));
    let elsewhere = t.dir.join("other-device").join("essay.txt");
    t.host.picked = vec![elsewhere.clone()];
    t.call("addDocuments", json!([work, "work"]));

    let here = t.dir.join("essay.txt");
    fs::write(&here, "words").unwrap();
    t.host.picked = vec![here.clone()];
    let id = t.load()["documents"][0]["id"].clone();
    t.call("relocateDocument", json!([id]));
    assert_eq!(t.load()["documents"][0]["path"], here.to_string_lossy().as_ref());
    assert_eq!(t.call("openDocument", json!([id])), "opened");

    let online = t.call("snapshot", json!([]));
    let sent: Value = serde_json::from_str(online.as_str().unwrap()).unwrap();
    assert!(!online.as_str().unwrap().contains("secret"));
    assert_eq!(sent["covers"], json!({}));
    assert_eq!(sent["tables"]["documents"][0]["path"], elsewhere.to_string_lossy().as_ref());

    t.call("saveItem", json!([item("book", "Only here")]));
    t.call("applySnapshot", json!([online, true]));
    assert_eq!(t.load()["items"], json!([]));
    assert_eq!(t.load()["settings"]["tmdbKey"], "secret");
    assert!(fs::read_to_string(t.dir.join("before-sync.json")).unwrap().contains("Only here"));
}

#[test]
fn accepts_only_its_own_picture_names_and_known_methods() {
    assert!(covers::is_cover_name("11111111-1111-1111-1111-111111111111.jpg"));
    assert!(!covers::is_cover_name("..\\..\\journal.db"));
    assert_eq!(Test::new().try_call("dropEverything", json!([])).unwrap_err(), "Unknown method");
}

#[test]
fn a_damaged_or_hostile_backup_changes_nothing() {
    let test = Test::new();
    test.call("saveRecord", json!(["victory", { "id": 0, "title": "Kept", "date": "2027-01-01" }]));
    let backup = |tables: Value| json!({ "app": "my-journal", "version": 3, "tables": tables, "covers": {} }).to_string();
    let bad = [
        backup(json!({ "settings": [{ "key": "theme", "value": "{oops" }] })),
        backup(json!({ "memories": [{ "id": 1, "title": "m", "pictures": "{oops" }] })),
        backup(json!({ "tasks": [{ "id": 1, "name": "t", "frequency": "daily", "months": "x", "start_date": "2027-01-01" }] })),
        backup(json!({ "victories": [{ "id": 1, "title": "v", "date": "soon" }] })),
        json!({ "app": "my-journal", "tables": {}, "covers": {} }).to_string(),
    ];
    for text in bad {
        assert!(test.try_call("applySnapshot", json!([text, false])).is_err());
        assert_eq!(test.load()["victories"][0]["title"], "Kept");
    }

    let url = "https://tracker.example/pixel.png";
    let pictures = json!([url, "../journal.db"]).to_string();
    let text = backup(json!({
        "items": [{ "id": 1, "type": "movie", "title": "f", "cover": url }],
        "memories": [{ "id": 1, "title": "m", "pictures": pictures }],
        "decorations": [{ "id": 1, "kind": "image", "content": url, "x": 0, "y": 0, "w": 1, "h": 1 }]
    }));
    test.call("applySnapshot", json!([text, false]));
    let journal = test.load();
    assert_eq!(journal["items"][0]["cover"], "");
    assert_eq!(journal["memories"][0]["pictures"], json!([]));
    assert_eq!(journal["decorations"], json!([]));
}

#[test]
fn damaged_values_do_not_keep_the_journal_shut() {
    let test = Test::new();
    let db = test.journal.db();
    db.execute_batch(
        "INSERT INTO settings VALUES ('theme', '{oops'); INSERT INTO memories (title, pictures) VALUES ('m', '{oops')",
    )
    .unwrap();
    drop(db);
    assert_eq!(test.load()["settings"]["theme"]["paper"], "#fdeef1");
    assert_eq!(test.load()["memories"][0]["pictures"], json!([]));
    assert!(Journal::open(&test.dir, "en".into()).is_ok());
}

#[test]
fn installers_and_other_runnable_files_are_only_shown() {
    for name in ["a.msix", "a.chm", "a.xll", "a.apk", "a.settingcontent-ms", "C:\\a\\run.exe::$DATA"] {
        assert!(is_program(name), "{name}");
    }
    assert!(!is_program("essay.docx"));
}

#[test]
fn gives_courses_a_category_and_keeps_the_chosen_order() {
    let t = Test::new();
    let add = |name: &str| t.id("saveRecord", json!(["course", { "id": 0, "name": name }]));
    let (english, maths) = (add("English"), add("Maths"));
    let categories = t.load()["categories"].clone();
    assert_ne!(categories[0]["color"], categories[1]["color"]);

    let of = |course: i64| categories.as_array().unwrap().iter().find(|c| c["courseId"] == course).unwrap()["id"].clone();
    t.call("reorder", json!(["categories", [of(maths), of(english)]]));
    assert_eq!(t.load()["courses"][0]["name"], "Maths");

    t.call("saveRecord", json!(["course", { "id": english, "name": "Anglais", "color": "#112233" }]));
    let renamed = t.load()["categories"].clone();
    assert!(renamed.as_array().unwrap().iter().any(|c| c["name"] == "Anglais" && c["color"] == "#112233"));

    t.call("deleteRecord", json!(["course", english]));
    assert_eq!(t.load()["categories"].as_array().unwrap().len(), 1);
}
