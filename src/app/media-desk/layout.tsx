import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Media Desk", template: "%s · Media Desk · EKSU Sports" },
  robots: { index: false, follow: false },
};

export default function MediaDeskRootLayout({ children }: LayoutProps<"/media-desk">) {
  return <>{children}</>;
}
