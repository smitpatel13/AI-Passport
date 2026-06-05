export default function ReportsLoading() {
  return (
    <section className="dashboard-section wide" aria-label="Loading reports">
      <div className="loading-block heading" />
      <div className="metric-grid">
        {Array.from({ length: 3 }).map((_, index) => (
          <div className="loading-card" key={index} />
        ))}
      </div>
      <div className="loading-table">
        {Array.from({ length: 5 }).map((_, index) => (
          <div className="loading-row" key={index} />
        ))}
      </div>
    </section>
  );
}
