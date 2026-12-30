import type { ReadingSummaryType } from "@/types/reading-summary";
import { getCurrentDayofYear } from "./utils";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
});

export default function ReadingStats({
  summarys,
  year,
}: {
  summarys: ReadingSummaryType[];
  year: number;
}) {
  const days = getCurrentDayofYear(year);
  const totalSeconds = summarys.reduce((sum, item) => sum + item.readingSeconds, 0);
  const daysRead = summarys.filter(summary => summary.readingSeconds > 0).length;
  const longest = summarys.reduce(
    (best, item) => (item.readingSeconds >= best.readingSeconds ? item : best),
    { id: "", readingSeconds: 0 },
  );

  const stats = [
    {
      label: "总阅读时长",
      value: Number((totalSeconds / 3600).toFixed(1)),
      unit: "小时",
      subtitle: `共 ${Math.round(totalSeconds / 60).toLocaleString("zh-CN")} 分钟`,
    },
    {
      label: "累计阅读",
      value: daysRead,
      unit: "天",
      subtitle: `活跃率 ${((daysRead / days) * 100).toFixed(1)}%`,
    },
    {
      label: "平均每日阅读",
      value: Math.round(totalSeconds / days / 60),
      unit: "分钟",
      subtitle: "按自然日计算",
    },
    {
      label: "单日最长阅读",
      value: Math.round(longest.readingSeconds / 60),
      unit: "分钟",
      subtitle: longest.readingSeconds
        ? dateFormatter.format(new Date(Number(longest.id) * 1000))
        : "暂无记录",
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-y-8 border-b py-8 sm:py-10 md:grid-cols-4">
      {stats.map(stat => (
        <div
          key={stat.label}
          className="space-y-2 even:border-l even:pl-6 md:[&:not(:first-child)]:border-l md:[&:not(:first-child)]:pl-8 lg:[&:not(:first-child)]:pl-12"
        >
          <dt className="text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="flex items-baseline gap-1.5 text-sm">
            <span className="text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl lg:text-[42px] lg:leading-tight">
              {stat.value}
            </span>
            {stat.unit}
          </dd>
          <dd className="text-xs tabular-nums text-muted-foreground sm:text-sm">{stat.subtitle}</dd>
        </div>
      ))}
    </dl>
  );
}
