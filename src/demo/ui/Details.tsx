export default function Details({ rows }: { rows: [string, string | undefined][] }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="font-semibold">{label}</dt>
          <dd className="break-words">{value || "Not given"}</dd>
        </div>
      ))}
    </dl>
  );
}
