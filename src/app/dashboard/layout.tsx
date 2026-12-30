import type { ReactNode } from "react";

export const metadata = { title: "管理后台" };

export default function BoardLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">{children}</div>;
}
