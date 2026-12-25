import { ListPageSkeleton } from "@/components/ui/Skeleton";

/*
 * Placeholder while a page streams in. Fixtures, Results, Players, News and
 * Media deliberately have none: they are sent complete, so their lists and
 * page numbers work with JavaScript off (NavProgress shows that a tap was
 * received instead).
 */
export default function Loading() {
  return <ListPageSkeleton />;
}
