import type { ReactNode } from "react";

export default function ReadingLayout({ children }: { children: ReactNode }) {
  return <div className="site-width pb-20 pt-10 sm:pt-16">{children}</div>;
}
