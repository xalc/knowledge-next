"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

type ActiveImage = { src: string; alt: string };

export function ImageLightbox({ children }: { children: ReactNode }) {
  const [image, setImage] = useState<ActiveImage | null>(null);

  const openImage = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLButtonElement>("button[data-blog-image]");
    if (!trigger?.dataset.src) return;
    setImage({ src: trigger.dataset.src, alt: trigger.dataset.alt || "文章图片" });
  };

  return (
    <div onClick={openImage}>
      {children}
      <Dialog open={image !== null} onOpenChange={open => !open && setImage(null)}>
        <DialogContent className="max-h-[94svh] max-w-[min(94vw,1200px)] border-0 bg-background/95 p-2 sm:p-3">
          <DialogTitle className="sr-only">{image?.alt || "文章图片预览"}</DialogTitle>
          {image && (
            <img
              src={image.src}
              alt={image.alt}
              className="max-h-[88svh] w-full rounded-md object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
