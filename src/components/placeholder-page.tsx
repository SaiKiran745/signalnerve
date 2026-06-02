type PlaceholderPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  rows: [string, string][];
};

export function PlaceholderPage({ eyebrow, title, description, rows }: PlaceholderPageProps) {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </section>

      <section className="placeholder-list" aria-label={`${eyebrow} readiness`}>
        {rows.map(([label, status]) => (
          <div className="placeholder-row" key={label}>
            <strong>{label}</strong>
            <span>{status}</span>
          </div>
        ))}
      </section>
    </>
  );
}
