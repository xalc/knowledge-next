import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { Badge } from "@/types/badge";

export function countSkills(badges: Badge[]) {
  const counts = new Map<string, number>();
  for (const badge of badges) {
    for (const skill of badge.badge_template.skills ?? []) {
      counts.set(skill.name, (counts.get(skill.name) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export default function SkillsOverView({ skills }: { skills: [string, number][] }) {
  if (!skills.length) return null;
  return (
    <Accordion type="single" collapsible className="border-t">
      <AccordionItem value="skills">
        <AccordionTrigger className="font-semibold hover:text-brand hover:no-underline">
          技能图谱
        </AccordionTrigger>
        <AccordionContent>
          <ul className="flex flex-wrap gap-2">
            {skills.slice(0, 50).map(([name, count]) => (
              <li key={name} className="rounded-md bg-muted px-2.5 py-1.5 text-sm">
                {name} <span className="ml-1 text-muted-foreground">{count}</span>
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
