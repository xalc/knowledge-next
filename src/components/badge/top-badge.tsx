import { Award } from "lucide-react";
import { getCredly } from "@/lib/credly";
import { SectionHeading } from "../about/section-heading";
import type { Badge } from "@/types/badge";
import { BadgeCard } from "./badge-card";
import SkillsOverView, { countSkills } from "./skills-overview";

export default async function TopBadge() {
  const badges: Badge[] = await getCredly();
  if (!badges.length) return null;

  return (
    <section>
      <SectionHeading icon={Award} title="技能认证" href="/badges" label="全部认证" />
      <div className="grid gap-5 py-6 sm:grid-cols-2 lg:grid-cols-4">
        {badges.slice(0, 4).map(badge => (
          <BadgeCard key={badge.id} badge={badge} />
        ))}
      </div>
      <SkillsOverView skills={countSkills(badges)} />
    </section>
  );
}
