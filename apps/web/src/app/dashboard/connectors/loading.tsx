export default function ConnectorsLoading() {
  return (
    <section className="dashboard-section" aria-label="Loading connectors">
      <div className="loading-block heading" />
      <div className="metric-grid">
        {Array.from({ length: 3 }).map((_, index) => (
          <div className="loading-card" key={index} />
        ))}
      </div>
      <div className="loading-table">
        {Array.from({ length: 4 }).map((_, index) => (
          <div className="loading-row" key={index} />
        ))}
      </div>
    </section>
  );
}
