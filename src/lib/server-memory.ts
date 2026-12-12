import { getHeapStatistics } from "node:v8";

const mb = (n: number) => Math.round(n / 1048576);

/** Process memory in MB: resident set, V8 heap in use and its ceiling. No request data. */
export function memorySnapshot() {
  const m = process.memoryUsage();
  return {
    rssMb: mb(m.rss),
    heapUsedMb: mb(m.heapUsed),
    heapLimitMb: mb(getHeapStatistics().heap_size_limit),
    externalMb: mb(m.external + m.arrayBuffers),
    uptimeMin: Math.round(process.uptime() / 60),
  };
}
