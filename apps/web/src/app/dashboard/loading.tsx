export default function DashboardLoading() {
  return (
    <section className="dashboard-section" aria-label="Loading dashboard">
      <div className="loading-block heading" />
      <div className="metric-grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <div className="loading-card" key={index} />
        ))}
      </div>
      <div className="loading-panel" />
    </section>
  );
}
