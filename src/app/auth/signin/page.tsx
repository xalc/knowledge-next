import SignInForm from "@/components/auth/signin-form";
import Link from "next/link";

export const metadata = { title: "登录" };

export default function Page() {
  return (
    <>
      <h1 className="page-title">登录</h1>
      <p className="mb-8 mt-3 text-sm text-muted-foreground">登录后可以撰写博客和管理阅读数据。</p>
      <SignInForm />
      <div className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/blogs" className="inline-block py-2 hover:text-foreground">
          直接浏览文章
        </Link>
      </div>
    </>
  );
}
