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
import { BrandMark, IconAlert, IconCheck, IconLogout } from './Icons';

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
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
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
      await loadAll();
      setMessage('Settings saved and applied live.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setBusy(false);
    }
  };

  const handleTestJellyfin = async () => {
    setTestResult(null);
    setBusy(true);
    try {
      const res = await testJellyfinConnection({
        jellyfin_internal_url: jellyfinUrl,
        jellyfin_username: jellyfinUser,
        jellyfin_password: jellyfinPass,
      });
      setTestResult({
        ok: true,
        text: `Connected to Jellyfin (service user ID: ${res.jellyfin_user_id}).`,
      });
    } catch (err: unknown) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Jellyfin connection failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const header = (rightSlot?: React.ReactNode) => (
    <header className="admin-header">
      <div className="admin-header-inner">
        <div className="brand">
          <BrandMark />
          <span>Popcord</span>
          <span className="brand-divider" aria-hidden="true">/</span>
          <span className="brand-sub">Admin</span>
        </div>
        {rightSlot && <div className="admin-header-actions">{rightSlot}</div>}
      </div>
    </header>
  );

  if (!status) {
    return (
      <div className="admin-shell">
        {header()}
        <main className="admin-auth-wrap">
          <section className="admin-auth-card" aria-busy={!error}>
            <h1>Popcord Local Admin</h1>
            {error ? (
              <div className="banner-inline banner-error" role="alert">
                <IconAlert />
                <span>{error}</span>
              </div>
            ) : (
              <>
                <div className="loading-bar" aria-hidden="true" />
                <p>Loading operator status...</p>
              </>
            )}
          </section>
        </main>
      </div>
    );
  }

  if (!status.authenticated) {
    return (
      <div className="admin-shell">
        {header()}
        <main className="admin-auth-wrap">
          <form className="admin-auth-card" onSubmit={handleAuthSubmit}>
            <BrandMark size="lg" />
            <h1>{status.has_password ? 'Sign in to Popcord Admin' : 'Set admin password'}</h1>
            <p>
              {status.has_password
                ? 'Enter your local operator password to manage Discord and Jellyfin credentials.'
                : 'Create a local operator password (at least 8 characters) to protect this admin interface.'}
            </p>
            <div className="field">
              <label htmlFor="admin-password">Admin password</label>
              <input
                id="admin-password"
                type="password"
                className="field-input"
                autoComplete={status.has_password ? 'current-password' : 'new-password'}
                required
                minLength={status.has_password ? 1 : 8}
                placeholder={status.has_password ? 'Enter password' : 'At least 8 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {authError && (
              <div className="banner-inline banner-error" role="alert">
                <IconAlert />
                <span>{authError}</span>
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {status.has_password ? 'Sign in' : 'Save password'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  const discordReady =
    Boolean(config?.discord_client_id) &&
    Boolean(config?.has_discord_client_secret) &&
    (config?.allowed_guild_ids.length ?? 0) > 0;
  const jellyfinReady =
    Boolean(config?.jellyfin_internal_url) &&
    Boolean(config?.jellyfin_username) &&
    Boolean(config?.has_jellyfin_password);

  return (
    <div className="admin-shell">
      {header(
        <>
          <span className={`badge ${status.configured ? 'badge-ok' : 'badge-notice'}`}>
            <span className="badge-dot" aria-hidden="true" />
            {status.configured ? 'Configured' : 'Setup required'}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              await logoutAdmin();
              await loadAll();
            }}
          >
            <IconLogout />
            <span>Sign out</span>
          </button>
        </>,
      )}

      <main className="admin-main">
        <div className="admin-layout">
          <aside className="admin-rail" aria-label="Deployment readiness">
            <h2 className="admin-rail-title">Readiness</h2>
            <p className="field-hint">
              Changes apply immediately to the Activity server without a container restart.
            </p>
            <ul className="checklist">
              <li className="check-item">
                <span className="check-icon check-icon-ok" aria-hidden="true">
                  <IconCheck />
                </span>
                <div>
                  <div className="check-label">Operator access</div>
                  <div className="check-detail">
                    {status.using_env_password ? 'Managed by environment' : 'Saved locally'}
                  </div>
                </div>
              </li>
              <li className="check-item">
                <span
                  className={`check-icon ${discordReady ? 'check-icon-ok' : 'check-icon-pending'}`}
                  aria-hidden="true"
                >
                  {discordReady ? <IconCheck /> : <IconAlert />}
                </span>
                <div>
                  <div className="check-label">Discord Application</div>
                  <div className="check-detail">
                    {discordReady
                      ? `${config?.allowed_guild_ids.length ?? 0} server(s) allowed`
                      : 'Client ID, secret, and server ID required'}
                  </div>
                </div>
              </li>
              <li className="check-item">
                <span
                  className={`check-icon ${jellyfinReady ? 'check-icon-ok' : 'check-icon-pending'}`}
                  aria-hidden="true"
                >
                  {jellyfinReady ? <IconCheck /> : <IconAlert />}
                </span>
                <div>
                  <div className="check-label">Jellyfin service user</div>
                  <div className="check-detail">
                    {jellyfinReady ? config?.jellyfin_username : 'Internal URL and account required'}
                  </div>
                </div>
              </li>
            </ul>
          </aside>

          <form className="admin-sections" onSubmit={handleSave}>
            <section className="settings-card" aria-labelledby="discord-heading">
              <div className="settings-card-head">
                <h2 id="discord-heading">Discord Application</h2>
                <p>OAuth2 credentials and server allowlist for your Discord Activity.</p>
              </div>

              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="discord-client-id">Discord Client ID</label>
                  <input
                    id="discord-client-id"
                    className="field-input field-input-mono"
                    placeholder="123456789012345678"
                    value={discordClientId}
                    onChange={(e) => setDiscordClientId(e.target.value)}
                  />
                </div>

                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="discord-client-secret">Discord Client Secret</label>
                    {config?.has_discord_client_secret && <span className="badge">Saved</span>}
                  </div>
                  <input
                    id="discord-client-secret"
                    type="password"
                    className="field-input field-input-mono"
                    placeholder={
                      config?.has_discord_client_secret
                        ? 'Leave blank to keep saved secret'
                        : 'Enter client secret'
                    }
                    value={discordClientSecret}
                    onChange={(e) => setDiscordClientSecret(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="allowed-guilds">Allowed Discord Server IDs</label>
                <input
                  id="allowed-guilds"
                  className="field-input field-input-mono"
                  placeholder="123456789012345678, 987654321098765432"
                  value={allowedGuildIds}
                  onChange={(e) => setAllowedGuildIds(e.target.value)}
                />
                <p className="field-hint">
                  Comma-separated guild IDs. Only members of these servers can join Popcord.
                </p>
              </div>

              <div className="field">
                <label htmlFor="discord-public-key">Discord Public Key (optional)</label>
                <input
                  id="discord-public-key"
                  className="field-input field-input-mono"
                  placeholder="Hex Ed25519 public key"
                  value={discordPublicKey}
                  onChange={(e) => setDiscordPublicKey(e.target.value)}
                />
              </div>
            </section>

            <section className="settings-card" aria-labelledby="jellyfin-heading">
              <div className="settings-card-head">
                <h2 id="jellyfin-heading">Jellyfin Service Account</h2>
                <p>Internal network endpoint and dedicated non-admin Jellyfin credentials.</p>
              </div>

              <div className="field">
                <label htmlFor="jf-url">Jellyfin Internal URL</label>
                <input
                  id="jf-url"
                  className="field-input field-input-mono"
                  placeholder="http://jellyfin:8096"
                  value={jellyfinUrl}
                  onChange={(e) => setJellyfinUrl(e.target.value)}
                />
                <p className="field-hint">
                  Must be reachable from this container on the Docker or LAN network.
                </p>
              </div>

              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="jf-user">Service Username</label>
                  <input
                    id="jf-user"
                    className="field-input"
                    placeholder="popcord-viewer"
                    value={jellyfinUser}
                    onChange={(e) => setJellyfinUser(e.target.value)}
                  />
                </div>

                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="jf-pass">Service Password</label>
                    {config?.has_jellyfin_password && <span className="badge">Saved</span>}
                  </div>
                  <input
                    id="jf-pass"
                    type="password"
                    className="field-input"
                    placeholder={
                      config?.has_jellyfin_password
                        ? 'Leave blank to keep saved password'
                        : 'Enter password'
                    }
                    value={jellyfinPass}
                    onChange={(e) => setJellyfinPass(e.target.value)}
                  />
                </div>
              </div>

              <div className="settings-card-foot">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void handleTestJellyfin()}
                >
                  Test connection
                </button>
                {testResult && (
                  <div
                    className={`banner-inline ${testResult.ok ? 'banner-ok' : 'banner-error'}`}
                    role="status"
                  >
                    {testResult.ok ? <IconCheck /> : <IconAlert />}
                    <span>{testResult.text}</span>
                  </div>
                )}
              </div>
            </section>

            <div className="admin-save-bar">
              <div className="admin-save-status" aria-live="polite">
                {message && (
                  <div className="banner-inline banner-ok">
                    <IconCheck />
                    <span>{message}</span>
                  </div>
                )}
                {error && (
                  <div className="banner-inline banner-error" role="alert">
                    <IconAlert />
                    <span>{error}</span>
                  </div>
                )}
                {!message && !error && (
                  <p className="field-hint">
                    Tokens and passwords stay encrypted/server-side and are never sent to viewers.
                  </p>
                )}
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save settings
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
