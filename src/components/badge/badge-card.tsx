import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ArrowUpRight } from "lucide-react";
import type { Badge } from "@/types/badge";
import Image from "next/image";

export function BadgeCard({ badge }: { badge: Badge }) {
  const { badge_template: template } = badge;
  const issuer = template.issuer.entities[0]?.entity.name;
  return (
    <Dialog>
      <DialogTrigger className="group flex items-center gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/35 sm:flex-col sm:items-start sm:p-5">
        <Image
          src={template.image_url}
          width={80}
          height={80}
          alt=""
          className="size-16 shrink-0 object-contain sm:size-20"
        />
        <span>
          <span className="line-clamp-2 text-base font-semibold leading-snug group-hover:text-brand">
            {template.name}
          </span>
          <span className="mt-1 line-clamp-1 text-sm text-muted-foreground">{issuer}</span>
        </span>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[92%] overflow-y-auto rounded-xl sm:max-w-xl">
        <DialogTitle className="pr-5 leading-snug">{template.name}</DialogTitle>
        <DialogDescription className="leading-relaxed">{template.description}</DialogDescription>
        <p className="text-sm">
          {[issuer, template.level, template.type_category].filter(Boolean).join(" · ")}
        </p>
        {template.skills?.length > 0 && (
          <div>
            <h3 className="mb-2 font-medium">相关技能</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {template.skills.map(skill => skill.name).join(" / ")}
            </p>
          </div>
        )}
        {template.badge_template_activities?.length > 0 && (
          <div>
            <h3 className="mb-2 font-medium">完成活动</h3>
            <ul className="list-disc space-y-2 pl-4 text-sm text-muted-foreground">
              {template.badge_template_activities.map(activity => (
                <li key={activity.title}>{activity.title}</li>
              ))}
            </ul>
          </div>
        )}
        <a
          href={template.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-fit items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground"
        >
          查看证书 <ArrowUpRight size={16} />
        </a>
      </DialogContent>
    </Dialog>
  );
}
