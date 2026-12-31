import { cn } from "@/lib/utils";

export const HeaderLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 44 34" aria-hidden="true" className={cn("h-8 w-10", className)}>
    <circle cx="30.5" cy="8" r="5.2" fill="#f45120" />
    <path fill="currentColor" d="M0 30 17.3 3l9.1 14.5 3.8-5.1L44 30H0Z" />
    <path
      fill="hsl(var(--background))"
      d="m8 25 9.3-16 5.8 10-5.8-4.3L8 25Zm15.5 3 7-11.2L39 28l-8.4-6.7-7.1 6.7Z"
    />
  </svg>
);
