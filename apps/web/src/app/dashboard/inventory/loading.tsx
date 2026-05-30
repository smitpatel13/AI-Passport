export default function InventoryLoading() {
  return (
    <section className="dashboard-section wide" aria-label="Loading inventory">
      <div className="loading-block heading" />
      <div className="loading-panel compact-panel" />
      <div className="loading-table">
        {Array.from({ length: 7 }).map((_, index) => (
          <div className="loading-row" key={index} />
        ))}
      </div>
    </section>
  );
}
