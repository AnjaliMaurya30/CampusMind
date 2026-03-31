import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";

const loopSteps = [
  "Plan realistic tasks",
  "Notice struggles early",
  "Get structured peer help",
  "Reflect with insight",
  "Adapt next week calmly",
];

const featureCards = [
  {
    title: "Planner",
    text: "Build a realistic weekly flow from deadlines, chapters, and available energy.",
  },
  {
    title: "Peer Exchange",
    text: "Get matched with students who can unblock the exact topic you are stuck on.",
  },
  {
    title: "Insights",
    text: "Track what is slipping, what is improving, and where your focus works best.",
  },
  {
    title: "Study Wrapped",
    text: "Turn the semester into a reflective summary instead of another leaderboard.",
  },
];

export default function LandingPage() {
  return (
    <AppShell>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_340px]">
        <div className="grid gap-6">
          <section className="cm-page-hero min-h-[340px]">
            <p className="cm-page-eyebrow">Academic operating system</p>
            <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-tight text-[#2c244a] md:text-5xl xl:text-6xl">
              Plan your semester with calm structure, better peer support, and insight that actually helps.
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-600 md:text-lg">
              CampusMind brings planning, accountability, peer help, and reflection into one student-first workspace so the whole semester feels designed instead of chaotic.
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full border border-[#f2ddd1] bg-white px-3 py-1.5 text-sm text-slate-700">
                undergraduate
              </span>
              <span className="rounded-full border border-[#f2ddd1] bg-white px-3 py-1.5 text-sm text-slate-700">
                postgraduate
              </span>
              <span className="rounded-full border border-[#f2ddd1] bg-white px-3 py-1.5 text-sm text-slate-700">
                exam-heavy
              </span>
              <span className="rounded-full border border-[#f2ddd1] bg-white px-3 py-1.5 text-sm text-slate-700">
                project-heavy
              </span>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/auth/signin"
                className="rounded-full bg-[#e68458] px-6 py-3 text-sm font-semibold text-white shadow-[0_16px_38px_rgba(214,121,73,0.28)]"
              >
                Open CampusMind
              </Link>
              <Link
                href="/early-access"
                className="rounded-full border border-[#f1ddd0] bg-white px-6 py-3 text-sm font-semibold text-slate-700"
              >
                Request Early Access
              </Link>
            </div>
          </section>

          <SectionCard title="Closed feedback loop" subtitle="A weekly rhythm instead of disconnected tools.">
            <div className="flex flex-wrap gap-2">
              {loopSteps.map((step) => (
                <span
                  key={step}
                  className="rounded-full border border-[#f2ddd1] bg-white px-3 py-1.5 text-sm text-slate-700"
                >
                  {step}
                </span>
              ))}
            </div>
          </SectionCard>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {featureCards.map((card, index) => (
              <SectionCard key={card.title} title={card.title} className="min-h-[220px]">
                <div
                  className={`mb-4 h-28 rounded-[22px] ${
                    index === 0
                      ? "bg-[linear-gradient(135deg,#eda372,#ffe1c5)]"
                      : index === 1
                        ? "bg-[linear-gradient(135deg,#ffd7c9,#ffeccc)]"
                        : index === 2
                          ? "bg-[linear-gradient(135deg,#ffd3bb,#fff1de)]"
                          : "bg-[linear-gradient(135deg,#f9c8b1,#ffe2d8)]"
                  }`}
                />
                <p className="text-sm leading-7 text-slate-600">{card.text}</p>
              </SectionCard>
            ))}
          </section>
        </div>

        <div className="grid gap-6">
          <SectionCard
            title="Calm Semester"
            subtitle="A softer interface for hard academic work."
            className="bg-[linear-gradient(180deg,rgba(255,250,245,0.98),rgba(255,241,233,0.92))]"
          >
            <div className="mx-auto max-w-[220px] rounded-[28px] border border-[#f0d8c7] bg-[#fff9f4] p-4 shadow-[0_12px_30px_rgba(199,163,140,0.18)]">
              <div className="rounded-[24px] bg-[linear-gradient(180deg,#fffefb,#fff2ea_74%,#fde0ce)] px-4 py-8 text-center">
                <p className="text-xs uppercase tracking-[0.26em] text-[#8b6e77]">CampusMind</p>
                <p className="mt-6 text-2xl font-semibold text-[#2c244a]">Student OS</p>
                <p className="mt-2 text-sm text-slate-500">planner + peer help + reflection</p>
                <div className="mt-8 space-y-3">
                  <div className="mx-auto h-2 w-2 rounded-full bg-[#e68458]" />
                  <div className="mx-auto h-24 w-24 rounded-full border border-dashed border-[#cbb3a5] bg-white/60" />
                  <div className="mx-auto h-2 w-2 rounded-full bg-[#f0b38f]" />
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Today’s focus">
            <p className="text-sm leading-7 text-slate-600">
              Three tasks, energy-aware pacing, and automatic rescheduling when a plan slips.
            </p>
          </SectionCard>

          <SectionCard title="Peer Exchange">
            <p className="text-sm leading-7 text-slate-600">
              Match with the right classmate instead of posting into a noisy group chat.
            </p>
          </SectionCard>
        </div>
      </div>
    </AppShell>
  );
}
