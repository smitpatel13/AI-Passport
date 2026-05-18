export default function Home() {
  return (
    <main className="shell">
      <section className="panel" aria-labelledby="page-title">
        <p className="eyebrow">Access governance</p>
        <h1 id="page-title">AI Passport</h1>
        <p className="lede">
          Review connected apps, permissions, findings, and agent passports inside a protected
          organization workspace.
        </p>

        <div className="hero-actions">
          <a className="button-primary" href="/dashboard">
            Open dashboard
          </a>
          <a className="button-secondary" href="/sign-in">
            Sign in
          </a>
        </div>
      </section>
    </main>
  );
}
