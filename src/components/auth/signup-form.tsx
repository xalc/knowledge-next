"use client";

import { signup } from "@/actions/auth";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const fields = [
  { name: "name", label: "姓名", type: "text", autoComplete: "name" },
  { name: "email", label: "邮箱", type: "email", autoComplete: "email" },
  { name: "password", label: "密码", type: "password", autoComplete: "new-password" },
] as const;

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, undefined);
  return (
    <form action={action}>
      <fieldset disabled className="space-y-5">
        {fields.map(({ name, label, type, autoComplete }) => (
          <div key={name} className="space-y-2">
            <Label htmlFor={name}>{label}</Label>
            <Input
              id={name}
              name={name}
              type={type}
              autoComplete={autoComplete}
              className="h-11 bg-muted shadow-none"
            />
            {state?.errors?.[name]?.map(error => (
              <p key={error} role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ))}
          </div>
        ))}
        <Button type="submit" className="h-11 w-full shadow-none">
          {pending ? "注册中…" : "注册"}
        </Button>
        {state?.message && <p role="status">{state.message}</p>}
      </fieldset>
    </form>
  );
}
