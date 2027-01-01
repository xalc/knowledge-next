import { ArrowUpRight, FolderOpen, Wrench } from "lucide-react";
import Link from "next/link";
import { SectionHeading } from "./section-heading";

const notes = [
  ["软件技术", "前端、后端与部署笔记", "/docs/软件技术"],
  ["写作", "灵感、选题与文章草稿", "/docs/写作"],
  ["PMP", "项目管理与备考笔记", "/docs/PMP"],
];
const tools = [
  ["节假日日历", "/utils/calendar"],
  ["文章管理", "/dashboard/posts"],
  ["3D 时间轴", "/utils/timeline"],
];

export default function ContentCard() {
  return (
    <div
      className="grid grid-cols-1 gap-y-12 md:grid-cols-[minmax(0,1.9fr)_minmax(270px,1fr)] md:gap-x-10 lg:gap-x-20"
      id="contentCard"
    >
      <section>
        <SectionHeading icon={FolderOpen} title="知识笔记" label="全部笔记" href="/docs" />
        <ul className="divide-y">
          {notes.map(([title, description, href]) => (
            <li key={href}>
              <Link href={href} className="group flex items-center gap-2 py-5 hover:text-brand">
                <h3 className="w-20 font-semibold sm:w-32">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
                <ArrowUpRight className="ml-auto size-4 text-muted-foreground group-hover:text-brand" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <SectionHeading icon={Wrench} title="工具箱" label="全部工具" href="/utils" />
        <ul className="divide-y">
          {tools.map(([title, href]) => (
            <li key={href}>
              <Link
                href={href}
                className="flex items-center justify-between py-5 font-medium hover:text-brand"
              >
                {title}
                <ArrowUpRight className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
