import { BadgeCard } from "./badge-card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { Badge } from "@/types/badge";

export default function BadgeWithActions({ badges }: { badges: Badge[] }) {
  return (
    <Accordion type="single" defaultValue="badges" collapsible>
      <AccordionItem value="badges">
        <AccordionTrigger className="py-6 text-xl font-semibold hover:text-brand hover:no-underline">
          徽章墙
        </AccordionTrigger>
        <AccordionContent>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {badges.map(badge => (
              <BadgeCard key={badge.id} badge={badge} />
            ))}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
