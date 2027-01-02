"use client";

import * as React from "react";
import { User } from "lucide-react";

import { useContext } from "react";
import { UserContext } from "@/context/UserContext";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from "next/link";
import { adminNav } from "@/lib/site-nav";
import { signoff } from "@/actions/auth";

export default function UserProfile() {
  const user = useContext(UserContext);
  const router = useRouter();

  const logInorOut = async () => {
    if (user) {
      await signoff();
    }
    router.push("/auth/signin");
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="个人账户" className="[&_svg]:size-[19px]">
          <User className="h-[1.2rem] w-[1.2rem] scale-100 transition-all" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{user?.name || "访客"}</DropdownMenuLabel>
        {user && (
          <>
            {adminNav.map(item => (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href}>{item.label}</Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={logInorOut}>{user ? "退出登录" : "登录"}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
