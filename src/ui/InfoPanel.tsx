import type { InfoRow } from '../engine/info';

export default function InfoPanel({ title, rows }: { title: string; rows: InfoRow[] }) {
  return (
    <details className="info-panel" open>
      <summary>{title}</summary>
      <dl>
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
