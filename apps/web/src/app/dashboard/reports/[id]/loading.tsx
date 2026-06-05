export default function ReportDetailLoading() {
  return (
    <section className="dashboard-section wide" aria-label="Loading report">
      <div className="loading-block heading" />
      <div className="loading-panel" />
      <div className="loading-table">
        {Array.from({ length: 8 }).map((_, index) => (
          <div className="loading-row" key={index} />
        ))}
      </div>
    </section>
  );
}
