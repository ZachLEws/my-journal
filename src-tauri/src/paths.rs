//! Where this device found documents whose recorded location is another device's. Kept beside the
//! journal and never synced, so finding a file here does not lose it over there.

use std::{
    fs,
    path::{Path, PathBuf},
};

use serde_json::{json, Map, Value};

use crate::db::{text, Result};

pub struct Places {
    file: PathBuf,
    found: Map<String, Value>,
}

impl Places {
    pub fn beside(cover_dir: &Path) -> Self {
        let file = cover_dir.with_file_name("local-paths.json");
        let found = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        Self { file, found }
    }

    pub fn find(&self, id: i64, original: &str) -> String {
        // The record may since have changed, or its number been given to another document.
        match self.found.get(&id.to_string()) {
            Some(place) if place["original"] == original => place["path"].as_str().unwrap_or(original).into(),
            _ => original.into(),
        }
    }

    /// Puts this device's location into a document.
    pub fn apply(&self, document: &mut Value) {
        let path = self.find(document["id"].as_i64().unwrap_or(0), document["path"].as_str().unwrap_or_default());
        document["path"] = path.into();
    }

    pub fn keep(mut self, id: i64, original: &str, path: &str) -> Result<()> {
        self.found.insert(id.to_string(), json!({ "original": original, "path": path }));
        fs::write(&self.file, Value::from(self.found).to_string()).map_err(text)
    }
}
