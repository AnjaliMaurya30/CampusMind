type BadgeItem = {
  code: string;
  name: string;
  description: string | null;
  earnedAt?: string;
};

const BADGE_TONES: Record<string, string> = {
  FIRST_FOCUS: "linear-gradient(135deg, #f6d5bf, #fff4e7)",
  FIRST_TASK: "linear-gradient(135deg, #f3dcc8, #fff6ef)",
  STREAK_3: "linear-gradient(135deg, #ffe0d0, #fff2ea)",
  STREAK_7: "linear-gradient(135deg, #ffd7c4, #fff0e6)",
  TASK_FINISHER: "linear-gradient(135deg, #f9d6bf, #fff3e8)",
  WEEKLY_PLANNER: "linear-gradient(135deg, #f5e0d5, #fff7f0)",
  HELPFUL_PEER: "linear-gradient(135deg, #f6ddd0, #fff4ee)",
  COMEBACK_STUDENT: "linear-gradient(135deg, #f8d8d1, #fff2ee)",
  DEEP_WORK_STARTER: "linear-gradient(135deg, #f4ddcb, #fff5ec)",
  DEEP_WORKER: "linear-gradient(135deg, #eedbc9, #fff3ea)",
  PLANNER_PRO: "linear-gradient(135deg, #f3d7c3, #fff1e7)",
};

export function BadgeCollection({
  badges,
  emptyLabel = "No badges unlocked yet.",
  compact = false,
}: {
  badges: BadgeItem[];
  emptyLabel?: string;
  compact?: boolean;
}) {
  if (badges.length === 0) {
    return <p className="text-sm text-slate-500">{emptyLabel}</p>;
  }

  return (
    <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}>
      {badges.map((badge, index) => (
        <article
          key={`${badge.code}-${badge.earnedAt ?? badge.name}`}
          className="relative overflow-hidden rounded-[24px] border border-[#f1ddd0] p-4 shadow-[0_12px_30px_rgba(220,133,93,0.08)]"
          style={{
            background: BADGE_TONES[badge.code] ?? "linear-gradient(135deg, #f4ddd0, #fff5ec)",
          }}
        >
          {badge.earnedAt && index === 0 ? (
            <span className="cm-chip absolute right-3 top-3" data-tone="success">
              New
            </span>
          ) : null}
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#cc7a53]">
            {badge.code.replaceAll("_", " ")}
          </p>
          <p className="mt-2 text-base font-semibold text-[#2d2943]">{badge.name}</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {badge.description ?? "Milestone unlocked."}
          </p>
          {badge.earnedAt ? (
            <p className="mt-3 text-[11px] text-slate-500">
              Earned {new Date(badge.earnedAt).toLocaleDateString()}
            </p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
