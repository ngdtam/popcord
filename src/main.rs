use std::net::SocketAddr;
use std::path::PathBuf;

use popcord::config::{EnvBootstrap, RuntimeConfig};
use popcord::jellyfin::stop_all_encodings_with_client;
use popcord::state::AppState;
use popcord::{admin_router, public_router};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let data_dir = PathBuf::from(std::env::var("DATA_DIR").unwrap_or_else(|_| "/data".into()));
    let admin_password_env = std::env::var("ADMIN_PASSWORD")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let env_bootstrap = EnvBootstrap::from_env();
    let cfg = RuntimeConfig::load_or_init(&data_dir, &env_bootstrap)?;
    let state = AppState::new(data_dir, admin_password_env, cfg);

    let public_addr: SocketAddr = std::env::var("PUBLIC_BIND_ADDR")
        .unwrap_or_else(|_| "0.0.0.0:8080".into())
        .parse()?;
    let admin_addr: SocketAddr = std::env::var("ADMIN_BIND_ADDR")
        .unwrap_or_else(|_| "0.0.0.0:8081".into())
        .parse()?;

    let public_listener = tokio::net::TcpListener::bind(public_addr).await?;
    let admin_listener = tokio::net::TcpListener::bind(admin_addr).await?;

    tracing::info!(%public_addr, %admin_addr, "popcord listeners ready");

    let public_server = axum::serve(public_listener, public_router(state.clone()))
        .with_graceful_shutdown(shutdown_signal());
    let admin_server = axum::serve(admin_listener, admin_router(state.clone()))
        .with_graceful_shutdown(shutdown_signal());

    tokio::try_join!(public_server, admin_server)?;

    let active_client = state.jellyfin.write().await.take();
    stop_all_encodings_with_client(&state, active_client).await;
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}
