import type { ReactNode } from "react";

export const metadata = { title: "管理后台" };

export default function BoardLayout({ children }: { children: ReactNode }) {
  return <div className="site-width pb-16 pt-6 sm:pt-10">{children}</div>;
}
