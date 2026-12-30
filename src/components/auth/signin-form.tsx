"use client";
import { Eye, EyeOff } from "lucide-react";
import { SigninFormSchema } from "./signin";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signin } from "@/actions/auth";

import { useActionState, startTransition, useState } from "react";

export default function SignInForm() {
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.infer<typeof SigninFormSchema>>({
    resolver: zodResolver(SigninFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });
  const [state, formAction, pending] = useActionState(signin, undefined);
  const onSubmit = async (values: z.infer<typeof SigninFormSchema>) => {
    const formData = new FormData();
    for (const key in values) {
      formData.append(key, values[key]);
    }
    startTransition(async () => {
      await formAction(formData);
    });
  };
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>邮箱</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  autoComplete="username"
                  required
                  className="h-11 bg-card shadow-none"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>密码</FormLabel>
              <div className="relative">
                <FormControl>
                  <Input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    className="h-11 bg-card pr-12 shadow-none"
                    {...field}
                  />
                </FormControl>
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  onClick={() => setShowPassword(value => !value)}
                >
                  {showPassword ? (
                    <EyeOff aria-hidden className="size-[18px]" />
                  ) : (
                    <Eye aria-hidden className="size-[18px]" />
                  )}
                </button>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        {state?.message && (
          <p role="alert" className="text-sm text-destructive">
            {["User not found", "Invalid password"].includes(state.message)
              ? "邮箱或密码有误，请重新输入。"
              : state.message}
          </p>
        )}
        <Button type="submit" className="h-11 w-full text-base shadow-none" disabled={pending}>
          {pending ? "登录中…" : "登录"}
        </Button>
      </form>
    </Form>
  );
}
