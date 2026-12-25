"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";

/**
 * A link for long lists. A plain <Link> fetches its page as soon as it scrolls
 * into view: thirty matches on screen meant thirty requests. This one fetches
 * when the visitor touches or points at it, which is early enough to feel
 * instant and costs nothing for the links nobody uses.
 */
export function IntentLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const done = useRef(false);
  const warm = () => {
    if (done.current) return;
    done.current = true;
    router.prefetch(href);
  };
  return <Link {...rest} href={href} prefetch={false} onPointerEnter={warm} onTouchStart={warm} onFocus={warm} />;
}
