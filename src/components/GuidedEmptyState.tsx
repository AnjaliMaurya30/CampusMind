import Link from "next/link";

type EmptyAction = {
  label: string;
  href?: string;
  onClick?: () => void;
};

export function GuidedEmptyState({
  title,
  description,
  actions = [],
}: {
  title: string;
  description: string;
  actions?: EmptyAction[];
}) {
  return (
    <div className="rounded-[26px] border border-dashed border-[#edd3c0] bg-[linear-gradient(180deg,rgba(255,255,255,0.88),rgba(255,247,240,0.84))] p-5 shadow-[0_14px_35px_rgba(223,136,92,0.06)]">
      <span className="cm-chip" data-tone="accent">
        Start here
      </span>
      <p className="text-sm font-semibold text-[#2d2943]">{title}</p>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">{description}</p>
      {actions.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((action) =>
            action.href ? (
              <Link
                key={`${action.label}-${action.href}`}
                href={action.href}
                className="inline-flex rounded-full bg-[#e68458] px-4 py-2 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(214,121,73,0.18)]"
              >
                {action.label}
              </Link>
            ) : (
              <button
                key={action.label}
                onClick={action.onClick}
                className="inline-flex rounded-full bg-[#e68458] px-4 py-2 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(214,121,73,0.18)]"
              >
                {action.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
