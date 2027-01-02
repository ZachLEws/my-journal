use std::time::Duration;

use serde_json::{json, Value};
use ureq::{
    tls::{TlsConfig, TlsProvider},
    Agent,
};
use url::Url;

use crate::db::{text, Result};

/// Uses the certificates and encryption that come with the system.
pub fn agent(timeout: Duration) -> Agent {
    #[cfg(not(target_os = "android"))]
    let provider = TlsProvider::NativeTls;
    #[cfg(target_os = "android")]
    let provider = TlsProvider::Rustls;
    Agent::config_builder()
        .timeout_global(Some(timeout))
        .tls_config(TlsConfig::builder().provider(provider).build())
        .build()
        .into()
}

fn get_json(url: &Url, bearer: Option<&str>) -> Result<Value> {
    let mut request = agent(Duration::from_secs(15)).get(url.as_str()).header("User-Agent", "my-journal");
    if let Some(key) = bearer {
        request = request.header("Authorization", format!("Bearer {key}"));
    }
    let body = request.call().map_err(text)?.body_mut().read_to_string().map_err(text)?;
    serde_json::from_str(&body).map_err(text)
}

fn url(base: &str, params: &[(&str, &str)]) -> Result<Url> {
    Url::parse_with_params(base, params).map_err(text)
}

fn tmdb(path: &str, key: &str, params: &[(&str, &str)]) -> Result<Value> {
    // TMDB gives both a short API key and a long "read access token"; accept either.
    let bearer = key.starts_with("eyJ");
    let mut params = params.to_vec();
    if !bearer {
        params.push(("api_key", key));
    }
    get_json(&url(&format!("https://api.themoviedb.org/3/{path}"), &params)?, bearer.then_some(key))
}

fn s(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

fn list(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn movies(query: &str, language: &str, key: &str) -> Result<Vec<Value>> {
    if key.is_empty() {
        return Err("NO_TMDB_KEY".into());
    }
    let locale = if language == "fr" { "fr-FR" } else { "en-US" };
    let found = tmdb("search/multi", key, &[("query", query), ("language", locale)])?;
    let movie_genres = tmdb("genre/movie/list", key, &[("language", locale)])?;
    let tv_genres = tmdb("genre/tv/list", key, &[("language", locale)])?;
    Ok(list(&found["results"])
        // "multi" also returns people, which are not something to watch.
        .filter(|m| m["media_type"] == "movie" || m["media_type"] == "tv")
        .take(8)
        .map(|m| {
            let series = m["media_type"] == "tv";
            let poster = s(&m["poster_path"]);
            let genre: Vec<&str> = list(&m["genre_ids"])
                .filter_map(|id| {
                    list(&movie_genres["genres"])
                        .chain(list(&tv_genres["genres"]))
                        .find(|g| g["id"] == *id)
                        .map(|g| s(&g["name"]))
                })
                .collect();
            json!({
                "format": if series { "series" } else { "movie" },
                "title": if series { &m["name"] } else { &m["title"] },
                "creator": "",
                "cover": if poster.is_empty() { String::new() } else { format!("https://image.tmdb.org/t/p/w500{poster}") },
                "genre": genre.join(", "),
                "date": s(&m[if series { "first_air_date" } else { "release_date" }]),
                "description": s(&m["overview"]),
            })
        })
        .collect())
}

fn books(query: &str) -> Result<Vec<Value>> {
    let params = [("q", query), ("limit", "8"), ("fields", "key,title,author_name,first_publish_year,cover_i,subject")];
    let found = get_json(&url("https://openlibrary.org/search.json", &params)?, None)?;
    Ok(list(&found["docs"])
        .map(|b| {
            let authors: Vec<&str> = list(&b["author_name"]).map(s).collect();
            let cover = b["cover_i"].as_i64().map(|i| format!("https://covers.openlibrary.org/b/id/{i}-L.jpg"));
            json!({
                "title": b["title"],
                "creator": authors.join(", "),
                "cover": cover.unwrap_or_default(),
                "genre": s(&b["subject"][0]),
                "date": b["first_publish_year"].as_i64().map(|y| y.to_string()).unwrap_or_default(),
                "description": "",
                "ref": b["key"],
            })
        })
        .collect())
}

fn songs(query: &str, language: &str) -> Result<Vec<Value>> {
    let country = if language == "fr" { "FR" } else { "US" };
    let params = [("term", query), ("media", "music"), ("entity", "song"), ("limit", "8"), ("country", country)];
    let found = get_json(&url("https://itunes.apple.com/search", &params)?, None)?;
    Ok(list(&found["results"])
        .map(|r| {
            json!({
                "title": r["trackName"],
                "creator": s(&r["artistName"]),
                "cover": s(&r["artworkUrl100"]).replace("100x100", "600x600"),
                "genre": s(&r["primaryGenreName"]),
                "date": s(&r["releaseDate"]).chars().take(10).collect::<String>(),
                "description": "",
            })
        })
        .collect())
}

pub fn search(kind: &str, query: &str, language: &str, key: &str) -> Result<Vec<Value>> {
    match kind {
        "movie" => movies(query, language, key),
        "book" => books(query),
        _ => songs(query, language),
    }
}

pub fn details(kind: &str, mut result: Value) -> Result<Value> {
    let reference = s(&result["ref"]);
    // Only an Open Library work address is followed.
    let work = reference
        .strip_prefix("/works/OL")
        .and_then(|r| r.strip_suffix('W'))
        .is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()));
    if kind != "book" || !work {
        return Ok(result);
    }
    let found = get_json(&url(&format!("https://openlibrary.org{reference}.json"), &[])?, None)?;
    let description = &found["description"];
    result["description"] = description.as_str().unwrap_or_else(|| s(&description["value"])).into();
    Ok(result)
}
