import { cn } from "@/lib/utils";
import { Code } from "bright";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import Image from "next/image";

function CustomLink({ className, href = "", children, ...props }: React.ComponentProps<"a">) {
  const style = cn(
    "underline decoration-brand/60 underline-offset-4 transition-colors hover:text-brand",
    className,
  );
  if (/^https?:\/\//.test(href)) {
    return (
      <a target="_blank" rel="noreferrer" href={href} className={style} {...props}>
        {children}
        <ExternalLink aria-hidden className="ml-1 inline h-3.5 w-3.5" />
      </a>
    );
  }
  if (href.startsWith("#") || href.startsWith("mailto:")) {
    return (
      <a href={href} className={style} {...props}>
        {children}
      </a>
    );
  }
  const slug = decodeURIComponent(href.split("/").pop())
    .replace(/\.mdx?$/, "")
    .replace(/\s+/g, "_");
  return (
    <Link className={style} href={`/docs/${encodeURIComponent(slug)}`} {...props}>
      {children}
    </Link>
  );
}

export const mdxComponents = {
  h1: ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h1 className={cn("page-title mb-7 scroll-m-24", className)} {...props} />
  ),
  h2: ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h2
      className={cn(
        "mt-12 scroll-m-24 text-2xl font-semibold tracking-tight first:mt-0",
        className,
      )}
      {...props}
    />
  ),
  h3: ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h3
      className={cn(
        "mt-9 scroll-m-24 text-xl font-semibold leading-relaxed tracking-tight",
        className,
      )}
      {...props}
    />
  ),
  h4: ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h4
      className={cn("mt-6 scroll-m-24 text-lg font-semibold tracking-tight", className)}
      {...props}
    />
  ),
  p: ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
    <p className={cn("mt-4 text-foreground/85 first:mt-0", className)} {...props} />
  ),
  ul: ({ className, ...props }: React.HTMLAttributes<HTMLUListElement>) => (
    <ul className={cn("my-4 ml-5 list-disc marker:text-brand", className)} {...props} />
  ),
  ol: ({ className, ...props }: React.HTMLAttributes<HTMLOListElement>) => (
    <ol className={cn("my-4 ml-5 list-decimal marker:text-brand", className)} {...props} />
  ),
  li: ({ className, ...props }: React.HTMLAttributes<HTMLLIElement>) => (
    <li className={cn("mt-1.5 pl-1 text-foreground/85", className)} {...props} />
  ),
  blockquote: ({ className, ...props }: React.HTMLAttributes<HTMLQuoteElement>) => (
    <blockquote
      className={cn("my-6 border-l-2 border-brand pl-5 [&>*]:text-muted-foreground", className)}
      {...props}
    />
  ),
  img: ({ className, alt, src }: React.ImgHTMLAttributes<HTMLImageElement>) => (
    <Image
      src={`/api/image?src=${encodeURIComponent(typeof src === "string" ? src : "")}`}
      alt={alt ?? ""}
      className={cn("my-6 h-auto max-w-full rounded-lg", className)}
      width={1600}
      height={900}
      sizes="(max-width: 768px) 90vw, 736px"
    />
  ),
  a: CustomLink,
  hr: ({ ...props }) => <hr className="my-8 md:my-12" {...props} />,
  pre: Code,
  code: ({ className, ...props }: React.HTMLAttributes<HTMLElement>) => (
    <code
      className={cn("rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]", className)}
      {...props}
    />
  ),
};
