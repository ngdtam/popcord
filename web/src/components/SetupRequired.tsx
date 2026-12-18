import { BrandMark } from './Icons';

export function SetupRequired() {
  return (
    <main className="app-shell">
      <section className="center-card" aria-labelledby="setup-title">
        <div className="brand">
          <BrandMark size="lg" />
          <span>Popcord</span>
        </div>
        <h1 id="setup-title">Configure Popcord before starting a watch party</h1>
        <p>
          Popcord needs your Discord Application credentials and internal Jellyfin service account
          before viewers can browse and stream.
        </p>
        <ol className="setup-steps">
          <li className="setup-step">
            <span className="setup-step-num" aria-hidden="true">
              1
            </span>
            <span>
              Open the local operator panel at <code className="inline-code">http://localhost:8081/admin</code>{' '}
              on your host or LAN.
            </span>
          </li>
          <li className="setup-step">
            <span className="setup-step-num" aria-hidden="true">
              2
            </span>
            <span>
              Save your Discord Client ID, secret, allowed server ID, and Jellyfin service user,
              then reopen this Activity. No restart needed.
            </span>
          </li>
        </ol>
      </section>
    </main>
  );
}
