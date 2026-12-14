export default function Skeleton({ title, err, rows = 3, head = true }: { title?: string; err?: string | null; rows?: number; head?: boolean }) {
  if (err) return <div className="card"><p className="err" style={{ margin: 0 }}>{err}</p></div>;
  return (
    <div className="grid" style={{ gap: 18 }} aria-busy="true" aria-label="Loading">
      {title ? <div className="page-head"><h1>{title}</h1></div> : head && <div className="sk" style={{ height: 52, width: "45%" }} />}
      <div className="sk" style={{ height: 96 }} />
      {Array.from({ length: rows - 1 }, (_, i) => <div key={i} className="sk" style={{ height: 64 }} />)}
    </div>
  );
}
