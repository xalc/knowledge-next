import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[448px] px-6 py-14 md:py-24">{children}</div>;
}
