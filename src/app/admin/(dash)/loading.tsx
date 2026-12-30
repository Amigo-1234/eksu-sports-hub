import { Skeleton } from "@/components/ui/Skeleton";

export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <Skeleton className="mb-4 h-8 w-56" />
      <div className="space-y-2 rounded-card border border-line bg-surface p-3">
        <Skeleton className="h-9 w-full max-w-xl" />
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </div>
    </div>
  );
}
