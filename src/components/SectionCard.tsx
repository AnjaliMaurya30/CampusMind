import { ReactNode } from "react";

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`cm-card-hover relative overflow-hidden rounded-[30px] border border-[#f2ddd1] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(255,247,239,0.9))] p-5 shadow-[0_18px_50px_rgba(223,136,92,0.10)] ${className}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(250,214,191,0.38),transparent_34%),linear-gradient(180deg,rgba(255,255,255,0.28),rgba(255,255,255,0.10))]" />
      <div className="pointer-events-none absolute inset-x-5 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(232,133,89,0.45),transparent)]" />
      <header className="relative mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#2d2943]">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
        </div>
        {actions}
      </header>
      <div className="relative">{children}</div>
    </section>
  );
}

