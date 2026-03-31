type ActivityItem = {
  id: string;
  label: string;
  detail: string;
  atLabel: string;
  tone?: "default" | "success" | "warning";
};

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return (
      <div className="rounded-[22px] border border-dashed border-[#edd3c0] bg-white/70 px-4 py-5 text-sm text-slate-500">
        Your recent wins and planning updates will appear here.
      </div>
    );
  }

  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.id} className="cm-list-card flex gap-3">
          <span
            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
              item.tone === "success"
                ? "bg-[#e68458]"
                : item.tone === "warning"
                  ? "bg-[#f1b07b]"
                  : "bg-[#d8c3b2]"
            }`}
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#2d2943]">{item.label}</p>
            <p className="text-sm text-slate-600">{item.detail}</p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-slate-400">{item.atLabel}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
