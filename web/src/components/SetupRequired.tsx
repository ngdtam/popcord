export function SetupRequired() {
  return (
    <main className="app-shell">
      <section className="center-card" aria-labelledby="setup-title">
        <div className="brand">
          <span className="brand-dot" aria-hidden="true" />
          <span>Popcord</span>
        </div>
        <h1 id="setup-title">Popcord is not configured yet</h1>
        <p>
          Open the local operator admin panel (for example{' '}
          <code>http://localhost:8081/admin</code> on your host or LAN) to save your Discord
          Application credentials, allowed Discord server ID, and internal Jellyfin service account.
        </p>
        <p>Once saved, reopen this Activity — no container restart is needed.</p>
      </section>
    </main>
  );
}
