import { progressSegments } from "@/lib/reader/progress";

/** Progression dans la playlist, décorative (la position « 3 / 12 » est déjà dite en texte). */
export function ReaderProgress({ index, total }: { index: number; total: number }) {
  if (total < 2) return null;
  if (progressSegments(total) === "bar") {
    return (
      <div aria-hidden="true" className="mx-auto mt-2 h-1 max-w-reader overflow-hidden rounded-full bg-reader-control">
        <div className="h-full bg-reader-accent" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="mx-auto mt-2 flex max-w-reader gap-0.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-reader-accent" : "bg-reader-control"}`} />
      ))}
    </div>
  );
}
