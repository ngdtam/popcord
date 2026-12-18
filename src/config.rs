use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use argon2::password_hash::SaltString;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct RuntimeConfig {
    #[serde(default)]
    pub discord_client_id: Option<String>,
    #[serde(default)]
    pub discord_client_secret: Option<String>,
    #[serde(default)]
    pub discord_public_key: Option<String>,
    #[serde(default)]
    pub allowed_guild_ids: Vec<String>,
    #[serde(default)]
    pub jellyfin_internal_url: Option<String>,
    #[serde(default)]
    pub jellyfin_username: Option<String>,
    #[serde(default)]
    pub jellyfin_password: Option<String>,
    #[serde(default)]
    pub admin_password_hash: Option<String>,
    #[serde(default)]
    pub session_secret: String,
    #[serde(default)]
    pub admin_session_secret: String,
}

#[derive(Debug, Clone, Default)]
pub struct EnvBootstrap {
    pub discord_client_id: Option<String>,
    pub discord_client_secret: Option<String>,
    pub discord_public_key: Option<String>,
    pub allowed_guild_ids: Vec<String>,
    pub jellyfin_internal_url: Option<String>,
    pub jellyfin_username: Option<String>,
    pub jellyfin_password: Option<String>,
}

impl EnvBootstrap {
    pub fn from_env() -> Self {
        let non_empty = |key: &str| {
            std::env::var(key)
                .ok()
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        };
        let allowed_guild_ids = non_empty("ALLOWED_GUILD_IDS")
            .map(|raw| {
                raw.split(',')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default();

        Self {
            discord_client_id: non_empty("DISCORD_CLIENT_ID"),
            discord_client_secret: non_empty("DISCORD_CLIENT_SECRET"),
            discord_public_key: non_empty("DISCORD_PUBLIC_KEY"),
            allowed_guild_ids,
            jellyfin_internal_url: non_empty("JELLYFIN_INTERNAL_URL"),
            jellyfin_username: non_empty("JELLYFIN_USERNAME"),
            jellyfin_password: non_empty("JELLYFIN_PASSWORD"),
        }
    }
}

impl RuntimeConfig {
    pub fn is_configured(&self) -> bool {
        let has = |opt: &Option<String>| opt.as_deref().is_some_and(|s| !s.trim().is_empty());
        has(&self.discord_client_id)
            && has(&self.discord_client_secret)
            && !self.allowed_guild_ids.is_empty()
            && has(&self.jellyfin_internal_url)
            && has(&self.jellyfin_username)
            && has(&self.jellyfin_password)
    }

    pub fn has_jellyfin_config(&self) -> bool {
        let has = |opt: &Option<String>| opt.as_deref().is_some_and(|s| !s.trim().is_empty());
        has(&self.jellyfin_internal_url)
            && has(&self.jellyfin_username)
            && has(&self.jellyfin_password)
    }

    pub fn config_path(data_dir: &Path) -> PathBuf {
        data_dir.join("config.json")
    }

    /// Loads `/data/config.json` if present; seeds missing fields from env vars
    /// without overwriting saved `/admin` values; generates signing secrets if absent.
    pub fn load_or_init(data_dir: &Path, env: &EnvBootstrap) -> Result<Self, String> {
        fs::create_dir_all(data_dir).map_err(|e| format!("create data dir: {e}"))?;
        let path = Self::config_path(data_dir);
        let mut cfg = if path.exists() {
            let raw = fs::read_to_string(&path).map_err(|e| format!("read config.json: {e}"))?;
            serde_json::from_str::<RuntimeConfig>(&raw)
                .map_err(|e| format!("parse config.json: {e}"))?
        } else {
            RuntimeConfig::default()
        };

        let mut dirty = !path.exists();

        let seed_opt = |target: &mut Option<String>, seed: &Option<String>, dirty: &mut bool| {
            let empty = target.as_deref().is_none_or(|s| s.trim().is_empty());
            if empty {
                if let Some(val) = seed.as_deref().filter(|s| !s.trim().is_empty()) {
                    *target = Some(val.trim().to_string());
                    *dirty = true;
                }
            }
        };

        seed_opt(&mut cfg.discord_client_id, &env.discord_client_id, &mut dirty);
        seed_opt(
            &mut cfg.discord_client_secret,
            &env.discord_client_secret,
            &mut dirty,
        );
        seed_opt(
            &mut cfg.discord_public_key,
            &env.discord_public_key,
            &mut dirty,
        );
        if cfg.allowed_guild_ids.is_empty() && !env.allowed_guild_ids.is_empty() {
            cfg.allowed_guild_ids = env.allowed_guild_ids.clone();
            dirty = true;
        }
        seed_opt(
            &mut cfg.jellyfin_internal_url,
            &env.jellyfin_internal_url,
            &mut dirty,
        );
        seed_opt(&mut cfg.jellyfin_username, &env.jellyfin_username, &mut dirty);
        seed_opt(&mut cfg.jellyfin_password, &env.jellyfin_password, &mut dirty);

        if cfg.session_secret.trim().is_empty() {
            cfg.session_secret = generate_secret();
            dirty = true;
        }
        if cfg.admin_session_secret.trim().is_empty() {
            cfg.admin_session_secret = generate_secret();
            dirty = true;
        }

        if dirty {
            cfg.save_atomic(data_dir)?;
        }

        Ok(cfg)
    }

    pub fn save_atomic(&self, data_dir: &Path) -> Result<(), String> {
        fs::create_dir_all(data_dir).map_err(|e| format!("create data dir: {e}"))?;
        let target = Self::config_path(data_dir);
        let tmp = data_dir.join(format!(".config.json.tmp.{}", generate_secret()));
        let payload =
            serde_json::to_vec_pretty(self).map_err(|e| format!("serialize config: {e}"))?;

        let mut file = fs::File::create(&tmp).map_err(|e| format!("create temp config: {e}"))?;
        set_owner_only_perms(&tmp)?;
        file.write_all(&payload)
            .map_err(|e| format!("write temp config: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("sync temp config: {e}"))?;
        drop(file);

        fs::rename(&tmp, &target).map_err(|e| format!("rename config: {e}"))?;
        set_owner_only_perms(&target)?;
        Ok(())
    }

    pub fn has_admin_password(&self, env_override: Option<&str>) -> bool {
        env_override.is_some_and(|s| !s.is_empty())
            || self
                .admin_password_hash
                .as_deref()
                .is_some_and(|s| !s.is_empty())
    }

    pub fn verify_admin_password(&self, candidate: &str, env_override: Option<&str>) -> bool {
        if let Some(env_pw) = env_override.filter(|s| !s.is_empty()) {
            return constant_time_eq(candidate.as_bytes(), env_pw.as_bytes());
        }
        let Some(stored_hash) = self.admin_password_hash.as_deref() else {
            return false;
        };
        let Ok(parsed) = PasswordHash::new(stored_hash) else {
            return false;
        };
        Argon2::default()
            .verify_password(candidate.as_bytes(), &parsed)
            .is_ok()
    }
}

pub fn hash_admin_password(password: &str) -> Result<String, String> {
    if password.len() < 8 {
        return Err("admin password must be at least 8 characters".to_string());
    }
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| format!("hash password: {e}"))
}

pub fn generate_secret() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

#[cfg(unix)]
fn set_owner_only_perms(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let perms = fs::Permissions::from_mode(0o600);
    fs::set_permissions(path, perms).map_err(|e| format!("chmod 0600: {e}"))
}

#[cfg(not(unix))]
fn set_owner_only_perms(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn missing_config_creates_unconfigured_file_with_secrets_and_0600_perms() {
        let dir = tempdir().unwrap();
        let cfg = RuntimeConfig::load_or_init(dir.path(), &EnvBootstrap::default()).unwrap();

        assert!(!cfg.is_configured());
        assert!(!cfg.session_secret.is_empty());
        assert!(!cfg.admin_session_secret.is_empty());
        assert_ne!(cfg.session_secret, cfg.admin_session_secret);

        let path = RuntimeConfig::config_path(dir.path());
        assert!(path.exists());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }

        let reloaded = RuntimeConfig::load_or_init(dir.path(), &EnvBootstrap::default()).unwrap();
        assert_eq!(reloaded.session_secret, cfg.session_secret);
        assert_eq!(reloaded.admin_session_secret, cfg.admin_session_secret);
    }

    #[test]
    fn saved_admin_values_survive_restart_even_when_bootstrap_env_vars_present() {
        let dir = tempdir().unwrap();
        let seed_env = EnvBootstrap {
            discord_client_id: Some("env-client-id".into()),
            discord_client_secret: Some("env-secret".into()),
            allowed_guild_ids: vec!["111".into()],
            jellyfin_internal_url: Some("http://jellyfin-env:8096".into()),
            jellyfin_username: Some("env-user".into()),
            jellyfin_password: Some("env-pass".into()),
            ..Default::default()
        };

        let mut cfg = RuntimeConfig::load_or_init(dir.path(), &seed_env).unwrap();
        assert!(cfg.is_configured());
        assert_eq!(cfg.discord_client_id.as_deref(), Some("env-client-id"));

        // Simulate operator editing values in /admin and saving.
        cfg.discord_client_id = Some("admin-client-id".into());
        cfg.jellyfin_internal_url = Some("http://jellyfin-admin:8096".into());
        cfg.allowed_guild_ids = vec!["222".into()];
        cfg.save_atomic(dir.path()).unwrap();

        // Reload with the old bootstrap env vars still set.
        let reloaded = RuntimeConfig::load_or_init(dir.path(), &seed_env).unwrap();
        assert_eq!(reloaded.discord_client_id.as_deref(), Some("admin-client-id"));
        assert_eq!(
            reloaded.jellyfin_internal_url.as_deref(),
            Some("http://jellyfin-admin:8096")
        );
        assert_eq!(reloaded.allowed_guild_ids, vec!["222".to_string()]);
    }

    #[test]
    fn admin_password_supports_env_override_and_argon2_hash() {
        let mut cfg = RuntimeConfig::default();
        assert!(!cfg.has_admin_password(None));
        assert!(!cfg.verify_admin_password("anything", None));

        assert!(cfg.has_admin_password(Some("env-recovery-pass")));
        assert!(cfg.verify_admin_password("env-recovery-pass", Some("env-recovery-pass")));
        assert!(!cfg.verify_admin_password("wrong", Some("env-recovery-pass")));

        assert!(hash_admin_password("short").is_err());
        let hash = hash_admin_password("super-secret-123").unwrap();
        cfg.admin_password_hash = Some(hash);
        assert!(cfg.verify_admin_password("super-secret-123", None));
        assert!(!cfg.verify_admin_password("wrong-password", None));
    }
}
