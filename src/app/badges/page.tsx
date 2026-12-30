import { getCredly } from "@/lib/credly";
import { ArrowUpRight } from "lucide-react";
import SkillsOverView, { countSkills } from "@/components/badge/skills-overview";
import BadgeWithActions from "@/components/badge/filter-bages";
import CertificationTypeStats from "@/components/badge/certification-type-stats";
import type { Badge } from "@/types/badge";

export const metadata = { title: "技能认证" };
export const dynamic = "force-static";
export const revalidate = 120;

export default async function BadgesPage() {
  const badges: Badge[] = await getCredly();
  const categories = new Map<string, number>();
  for (const badge of badges) {
    const name = badge.badge_template.type_category || "其他";
    categories.set(name, (categories.get(name) ?? 0) + 1);
  }
  const skills = countSkills(badges);
  return (
    <div className="site-width pb-20 pt-10 sm:pt-16">
      <div className="flex items-center justify-between gap-4">
        <h1 className="page-title">技能认证</h1>
        <a
          href="https://www.credly.com/users/xalc"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted"
        >
          Credly <ArrowUpRight size={16} />
        </a>
      </div>
      {badges.length ? (
        <>
          <p className="mt-4 text-muted-foreground">
            {badges.length} 枚徽章，涵盖 {skills.length} 项技能
          </p>
          <CertificationTypeStats categories={[...categories].sort((a, b) => b[1] - a[1])} />
          <SkillsOverView skills={skills} />
          <BadgeWithActions badges={badges} />
        </>
      ) : (
        <p className="mt-8 text-muted-foreground">暂时无法显示技能认证，可前往 Credly 查看。</p>
      )}
    </div>
  );
}
