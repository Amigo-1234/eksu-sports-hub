import { MatchGroupSkeleton, Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="sm:pt-4">
      <span className="sr-only">Loading match…</span>
      <div className="on-dark -mx-3 px-4 pt-24 pb-20 sm:mx-0 sm:rounded-2xl">
        <div className="grid grid-cols-3 items-center gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className={`animate-pulse rounded bg-subtle ${i === 1 ? "h-12 w-24" : "h-14 w-12"}`} />
              <div className="h-3 w-16 animate-pulse rounded bg-subtle" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex h-12 gap-4 border-b border-line">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="my-auto h-3 flex-1" />
        ))}
      </div>
      <div className="mt-4">
        <MatchGroupSkeleton rows={4} />
      </div>
    </div>
  );
}
