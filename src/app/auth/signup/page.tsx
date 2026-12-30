import { SignupForm } from "@/components/auth/signup-form";
import Link from "next/link";

export const metadata = { title: "注册" };

export default function SignupPage() {
  return (
    <>
      <h1 className="page-title">注册</h1>
      <p className="mb-8 mt-3 text-sm text-muted-foreground">
        暂未开放注册。已有账号？
        <Link
          className="font-medium text-foreground underline underline-offset-4 hover:text-brand"
          href="/auth/signin"
        >
          前往登录
        </Link>
      </p>
      <SignupForm />
    </>
  );
}
