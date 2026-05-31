export default function PassportsLoading() {
  return (
    <section className="dashboard-section wide" aria-label="Loading passports">
      <div className="loading-block heading" />
      <div className="loading-table">
        {Array.from({ length: 5 }).map((_, index) => (
          <div className="loading-row" key={index} />
        ))}
      </div>
    </section>
  );
}
