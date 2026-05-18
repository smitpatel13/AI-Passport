interface PlaceholderPageProps {
  description: string;
  title: string;
}

export function PlaceholderPage({ description, title }: PlaceholderPageProps) {
  return (
    <section className="placeholder-panel" aria-labelledby="placeholder-title">
      <p className="eyebrow">Phase 3 placeholder</p>
      <h1 id="placeholder-title">{title}</h1>
      <p>{description}</p>
    </section>
  );
}
