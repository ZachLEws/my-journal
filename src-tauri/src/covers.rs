use std::{collections::HashSet, fs, path::Path, time::Duration};

use rusqlite::Connection;
use uuid::Uuid;

use crate::db::{all, text, Result};

const TYPES: [(&str, &str); 5] = [
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("png", "image/png"),
    ("webp", "image/webp"),
    ("gif", "image/gif"),
];

pub fn is_cover_name(name: &str) -> bool {
    name.split_once('.').is_some_and(|(id, extension)| {
        id.len() == 36
            && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f' | b'-'))
            && TYPES.iter().any(|(e, _)| *e == extension)
    })
}

pub fn content_type(name: &str) -> &'static str {
    TYPES.iter().find(|(e, _)| name.ends_with(e)).map_or("application/octet-stream", |(_, t)| t)
}

pub fn import_file(dir: &Path, source: &Path) -> Result<String> {
    let extension = source.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    let name = format!("{}.{extension}", Uuid::new_v4());
    if !is_cover_name(&name) {
        return Err("Unsupported image type".into());
    }
    fs::copy(source, dir.join(&name)).map_err(text)?;
    Ok(name)
}

fn allowed(url: &str) -> bool {
    url::Url::parse(url).is_ok_and(|u| {
        let host = u.host_str().unwrap_or_default();
        u.scheme() == "https"
            && (host == "image.tmdb.org" || host == "covers.openlibrary.org" || host.ends_with(".mzstatic.com"))
    })
}

pub fn download(dir: &Path, url: &str) -> Result<String> {
    if !allowed(url) {
        return Err("Cover host not allowed".into());
    }
    let mut response = crate::search::agent(Duration::from_secs(15)).get(url).call().map_err(text)?;
    let kind = response.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or_default();
    let kind = kind.split(';').next().unwrap_or_default().to_string();
    let (extension, _) = TYPES.iter().find(|(_, t)| *t == kind).ok_or("Cover download failed")?;
    let name = format!("{}.{extension}", Uuid::new_v4());
    let bytes = response.body_mut().with_config().limit(20_000_000).read_to_vec().map_err(text)?;
    fs::write(dir.join(&name), bytes).map_err(text)?;
    Ok(name)
}

/// Every picture the journal shows.
pub fn used_images(db: &Connection) -> Result<Vec<String>> {
    let rows = all(
        db,
        "SELECT cover AS name FROM items WHERE cover != ''
         UNION SELECT content FROM decorations WHERE kind = 'image'
         UNION SELECT picture FROM meals WHERE picture != ''
         UNION SELECT value FROM memories,
         json_each(CASE WHEN json_valid(memories.pictures) THEN memories.pictures ELSE '[]' END)",
        &[],
    )?;
    Ok(rows.iter().filter_map(|r| r["name"].as_str().map(String::from)).collect())
}

/// Deletes covers that no item uses any more (replaced, deleted or never saved).
pub fn remove_unused(dir: &Path, used: &HashSet<String>) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if is_cover_name(&name) && !used.contains(&name) {
            let _ = fs::remove_file(entry.path());
        }
    }
}
