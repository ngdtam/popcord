use std::path::{Path, PathBuf};

use axum::body::Body;
use axum::http::header::CONTENT_TYPE;
use axum::http::{Response, StatusCode, Uri};
use axum::response::IntoResponse;

pub fn static_dir() -> PathBuf {
    PathBuf::from(std::env::var("STATIC_DIR").unwrap_or_else(|_| "web/dist".into()))
}

pub async fn serve_public_spa(uri: Uri) -> impl IntoResponse {
    let raw_path = uri.path();
    let path = raw_path.strip_prefix("/.proxy").unwrap_or(raw_path);
    // Never expose /admin or backend namespaces through the public SPA fallback.
    if path == "/admin"
        || path.starts_with("/admin/")
        || path.starts_with("/api/")
        || path.starts_with("/media/")
        || path == "/ws"
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    serve_from_dir(&static_dir(), path, true)
}

pub async fn serve_admin_spa(uri: Uri) -> impl IntoResponse {
    let path = uri.path();
    if path.starts_with("/admin/api/") {
        return StatusCode::NOT_FOUND.into_response();
    }
    if path == "/" {
        return Response::builder()
            .status(StatusCode::TEMPORARY_REDIRECT)
            .header("location", "/admin")
            .body(Body::empty())
            .unwrap();
    }
    serve_from_dir(&static_dir(), path, true)
}

fn serve_from_dir(root: &Path, request_path: &str, spa_fallback: bool) -> Response<Body> {
    let rel = request_path.trim_start_matches('/');
    if rel.split('/').any(|seg| seg == "..") {
        return StatusCode::BAD_REQUEST.into_response();
    }

    if !rel.is_empty() {
        let candidate = root.join(rel);
        if candidate.is_file() {
            return file_response(&candidate);
        }
    }

    if spa_fallback {
        let index = root.join("index.html");
        if index.is_file() {
            return file_response(&index);
        }
    }

    StatusCode::NOT_FOUND.into_response()
}

fn file_response(path: &Path) -> Response<Body> {
    match std::fs::read(path) {
        Ok(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header(CONTENT_TYPE, content_type_for(path))
            .body(Body::from(bytes))
            .unwrap(),
        Err(_) => StatusCode::NOT_FOUND.into_response(),
    }
}

fn content_type_for(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "json" => "application/json",
        "woff2" => "font/woff2",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}
