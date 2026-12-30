"use client";

import dynamic from "next/dynamic";

/** The designs and editor load only on this screen. */
export const LazyGraphicEditor = dynamic(() => import("./GraphicEditor").then((m) => m.GraphicEditor), {
  ssr: false,
  loading: () => <p className="py-10 text-center text-sm text-ink-muted">Loading the editor…</p>,
});
