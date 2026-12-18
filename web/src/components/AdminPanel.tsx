import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchAdminConfig,
  fetchAdminStatus,
  loginAdmin,
  logoutAdmin,
  saveAdminConfig,
  setupAdminPassword,
  testJellyfinConnection,
  type AdminConfig,
  type AdminStatus,
} from '../lib/api';

export function AdminPanel() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [discordClientId, setDiscordClientId] = useState('');
  const [discordClientSecret, setDiscordClientSecret] = useState('');
  const [discordPublicKey, setDiscordPublicKey] = useState('');
  const [allowedGuildIds, setAllowedGuildIds] = useState('');
  const [jellyfinUrl, setJellyfinUrl] = useState('');
  const [jellyfinUser, setJellyfinUser] = useState('');
  const [jellyfinPass, setJellyfinPass] = useState('');

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    const st = await fetchAdminStatus();
    setStatus(st);
    if (st.authenticated) {
      const cfg = await fetchAdminConfig();
      setConfig(cfg);
      setDiscordClientId(cfg.discord_client_id ?? '');
      setDiscordClientSecret('');
      setDiscordPublicKey(cfg.discord_public_key ?? '');
      setAllowedGuildIds(cfg.allowed_guild_ids.join(', '));
      setJellyfinUrl(cfg.jellyfin_internal_url ?? '');
      setJellyfinUser(cfg.jellyfin_username ?? '');
      setJellyfinPass('');
    }
  };

  useEffect(() => {
    void loadAll().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Failed to reach admin API');
    });
  }, []);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      if (status && !status.has_password) {
        await setupAdminPassword(password);
      } else {
        await loginAdmin(password);
      }
      setPassword('');
      await loadAll();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const updated = await saveAdminConfig({
        discord_client_id: discordClientId,
        discord_client_secret: discordClientSecret,
        discord_public_key: discordPublicKey,
        allowed_guild_ids: allowedGuildIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        jellyfin_internal_url: jellyfinUrl,
        jellyfin_username: jellyfinUser,
        jellyfin_password: jellyfinPass,
      });
      setConfig(updated);
      setDiscordClientSecret('');
      setJellyfinPass('');
      setMessage('Settings saved and applied live.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setBusy(false);
    }
  };

  const handleTestJellyfin = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await testJellyfinConnection({
        jellyfin_internal_url: jellyfinUrl,
        jellyfin_username: jellyfinUser,
        jellyfin_password: jellyfinPass,
      });
      setMessage(`Connected to Jellyfin (service user ID: ${res.jellyfin_user_id}).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Jellyfin connection failed');
    } finally {
      setBusy(false);
    }
  };

  if (!status) {
    return (
      <main className="admin-page">
        <section className="admin-card">
          <h1>Popcord Local Admin</h1>
          <p className="field-hint">{error ?? 'Loading admin status...'}</p>
        </section>
      </main>
    );
  }

  if (!status.authenticated) {
    return (
      <main className="admin-page">
        <form className="admin-card" onSubmit={handleAuthSubmit}>
          <div className="brand">
            <span className="brand-dot" aria-hidden="true" />
            <span>Popcord Local Admin</span>
          </div>
          <h1>{status.has_password ? 'Sign in' : 'Create admin password'}</h1>
          <p className="field-hint">
            {status.has_password
              ? 'Enter your local operator password to manage Discord and Jellyfin settings.'
              : 'Set a local operator password (at least 8 characters) to protect this admin page.'}
          </p>
          <div className="field">
            <label htmlFor="admin-password">Admin password</label>
            <input
              id="admin-password"
              type="password"
              className="field-input"
              required
              minLength={status.has_password ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {authError && <div className="status-err">{authError}</div>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {status.has_password ? 'Sign in' : 'Save password'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <form className="admin-card" onSubmit={handleSave}>
        <div className="controls-row">
          <div className="brand">
            <span className="brand-dot" aria-hidden="true" />
            <span>Popcord Settings</span>
          </div>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await logoutAdmin();
              await loadAll();
            }}
          >
            Sign out
          </button>
        </div>

        <div className="field">
          <label htmlFor="discord-client-id">Discord Client ID</label>
          <input
            id="discord-client-id"
            className="field-input"
            value={discordClientId}
            onChange={(e) => setDiscordClientId(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="discord-client-secret">Discord Client Secret</label>
          <input
            id="discord-client-secret"
            type="password"
            className="field-input"
            placeholder={
              config?.has_discord_client_secret ? 'Saved (leave blank to keep)' : 'Enter secret'
            }
            value={discordClientSecret}
            onChange={(e) => setDiscordClientSecret(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="discord-public-key">Discord Public Key (optional)</label>
          <input
            id="discord-public-key"
            className="field-input"
            value={discordPublicKey}
            onChange={(e) => setDiscordPublicKey(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="allowed-guilds">Allowed Discord Server IDs (comma-separated)</label>
          <input
            id="allowed-guilds"
            className="field-input"
            placeholder="123456789012345678"
            value={allowedGuildIds}
            onChange={(e) => setAllowedGuildIds(e.target.value)}
          />
          <span className="field-hint">
            Only members of these Discord servers can sign in to Popcord.
          </span>
        </div>

        <div className="field">
          <label htmlFor="jf-url">Jellyfin Internal URL</label>
          <input
            id="jf-url"
            className="field-input"
            placeholder="http://jellyfin:8096"
            value={jellyfinUrl}
            onChange={(e) => setJellyfinUrl(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="jf-user">Jellyfin Non-Admin Service Username</label>
          <input
            id="jf-user"
            className="field-input"
            value={jellyfinUser}
            onChange={(e) => setJellyfinUser(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="jf-pass">Jellyfin Service Password</label>
          <input
            id="jf-pass"
            type="password"
            className="field-input"
            placeholder={config?.has_jellyfin_password ? 'Saved (leave blank to keep)' : 'Enter password'}
            value={jellyfinPass}
            onChange={(e) => setJellyfinPass(e.target.value)}
          />
        </div>

        {message && <div className="status-ok">{message}</div>}
        {error && <div className="status-err">{error}</div>}

        <div className="controls-group">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save Settings
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void handleTestJellyfin()}
          >
            Test Jellyfin Connection
          </button>
        </div>
      </form>
    </main>
  );
}
