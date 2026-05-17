import { loadEnv } from "@ai-passport/config";
import { createHealthCheck } from "@ai-passport/core";

export default function Home() {
  const env = loadEnv();
  const health = createHealthCheck("ai-passport-web");

  return (
    <main className="shell">
      <section className="panel" aria-labelledby="page-title">
        <p className="eyebrow">Phase 1 scaffold</p>
        <h1 id="page-title">AI Passport</h1>
        <p className="lede">
          The monorepo is ready for local development with a Next.js web app, worker
          entrypoint, shared packages, and Postgres plus Redis in Docker Compose.
        </p>

        <dl className="status">
          <div>
            <dt>Service</dt>
            <dd>{health.name}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{health.status}</dd>
          </div>
          <div>
            <dt>App URL</dt>
            <dd>{env.NEXT_PUBLIC_APP_URL}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

