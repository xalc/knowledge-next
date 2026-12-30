"use client";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DrawerClose,
} from "@/components/ui/drawer";
import { ListTree, X } from "lucide-react";
import { DocNav } from "./doc-nav";
import { DocNode } from "@/types/docs";
import { useState } from "react";

export function MobileNav({ tree }: { tree: DocNode[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="outline" className="h-10 rounded-lg shadow-none">
          <ListTree aria-hidden />
          笔记目录
        </Button>
      </DrawerTrigger>
      <DrawerContent className="h-[85dvh] px-5 pb-6" aria-describedby={undefined}>
        <DrawerHeader className="flex items-center justify-between px-0">
          <DrawerTitle>笔记目录</DrawerTitle>
          <DrawerClose aria-label="关闭目录" className="grid h-10 w-10 place-items-center">
            <X className="h-5 w-5" />
          </DrawerClose>
        </DrawerHeader>
        <DocNav tree={tree} onNavigate={() => setOpen(false)} />
      </DrawerContent>
    </Drawer>
  );
}
