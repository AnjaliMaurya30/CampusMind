"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import type { OnboardingStatusPayload } from "@/hooks/useOnboardingGate";
import { setOnboardingStatusCache, useOnboardingGate } from "@/hooks/useOnboardingGate";
import { apiSend } from "@/lib/client-api";

type SubjectDifficulty = "easy" | "moderate" | "hard";

type SubjectInput = {
  name: string;
  difficulty: SubjectDifficulty;
};

const FIELD_OF_STUDY_OPTIONS = [
  "Computer Science",
  "Engineering",
  "Data Science",
  "Business",
  "Arts & Humanities",
  "Medicine",
  "Law",
  "Other",
] as const;

const ENERGY_CARDS = [
  {
    title: "Deep Work",
    description: "Best for hard chapters, revision bursts, and high-focus learning.",
  },
  {
    title: "Light Work",
    description: "Use for summaries, short quizzes, and low-pressure task completion.",
  },
  {
    title: "Recovery",
    description: "Intentional low-load windows to prevent burnout and keep consistency stable.",
  },
];

const WELCOME_SECTIONS = [
  {
    title: "Planner",
    description: "CampusMind turns your subject load into a realistic week with calmer pacing.",
  },
  {
    title: "Peer Exchange",
    description: "When a topic gets stuck, you can reach the right peer instead of struggling alone.",
  },
  {
    title: "Insights",
    description: "Your patterns become visible once sessions and tasks start building up.",
  },
  {
    title: "Study Wrapped",
    description: "At the end of the cycle, your consistency becomes a story worth revisiting.",
  },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: gateLoading, isAllowed, status } = useOnboardingGate("onboarding");

  const [step, setStep] = useState(1);
  const [fieldOfStudySelection, setFieldOfStudySelection] = useState<
    (typeof FIELD_OF_STUDY_OPTIONS)[number]
  >("Computer Science");
  const [customFieldOfStudy, setCustomFieldOfStudy] = useState("");
  const [semester, setSemester] = useState(1);
  const [subjects, setSubjects] = useState<SubjectInput[]>([{ name: "", difficulty: "moderate" }]);
  const [preferredStudyTime, setPreferredStudyTime] = useState<"morning" | "afternoon" | "evening">(
    "morning",
  );
  const [dailyStudyHours, setDailyStudyHours] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const resolvedFieldOfStudy = useMemo(() => {
    if (fieldOfStudySelection !== "Other") {
      return fieldOfStudySelection;
    }

    return customFieldOfStudy.trim();
  }, [customFieldOfStudy, fieldOfStudySelection]);

  const updateSubject = (index: number, patch: Partial<SubjectInput>) => {
    setSubjects((current) =>
      current.map((subject, currentIndex) =>
        currentIndex === index ? { ...subject, ...patch } : subject,
      ),
    );
  };

  const addSubject = () => {
    setSubjects((current) => [...current, { name: "", difficulty: "moderate" }]);
  };

  const removeSubject = (index: number) => {
    setSubjects((current) => {
      if (current.length <= 1) {
        return current;
      }

      return current.filter((_, currentIndex) => currentIndex !== index);
    });
  };

  const nextStep = () => {
    setError("");

    if (step === 1) {
      if (!resolvedFieldOfStudy) {
        setError("Select a field of study before continuing.");
        return;
      }
    }

    if (step === 2) {
      const validSubjects = subjects.filter((subject) => subject.name.trim().length > 0);
      if (validSubjects.length === 0) {
        setError("Add at least one subject.");
        return;
      }
    }

    setStep((current) => Math.min(4, current + 1));
  };

  const previousStep = () => {
    setError("");
    setStep((current) => Math.max(1, current - 1));
  };

  const startPlanning = async () => {
    if (!user) {
      return;
    }

    setSubmitting(true);
    setError("");

    const cleanSubjects = subjects
      .map((subject) => ({
        name: subject.name.trim(),
        difficulty: subject.difficulty,
      }))
      .filter((subject) => subject.name.length > 0);

    if (!resolvedFieldOfStudy || cleanSubjects.length === 0) {
      setSubmitting(false);
      setError("Please complete all required onboarding details.");
      return;
    }

    try {
      await apiSend<{ userId: string; message: string }>("/api/onboarding", "POST", {
        fieldOfStudy: resolvedFieldOfStudy,
        semester,
        subjects: cleanSubjects,
        preferredStudyTime,
        dailyStudyHours,
        energyInfoSeen: true,
      });

      const cachePayload: OnboardingStatusPayload = {
        role: "student",
        onboardingCompleted: true,
        profile: {
          fieldOfStudy: resolvedFieldOfStudy,
          semester,
          preferredStudyTime,
          dailyStudyHours,
          energyInfoSeen: true,
        },
        subjects: cleanSubjects.map((subject, index) => ({
          id: `local-${index}`,
          name: subject.name,
          difficulty: subject.difficulty,
        })),
      };

      setOnboardingStatusCache(user.id, cachePayload);
      router.push("/dashboard");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to finish onboarding.");
    } finally {
      setSubmitting(false);
    }
  };

  if (gateLoading) {
    return (
      <AppShell>
        <SectionCard title="Checking access" subtitle="Confirming your onboarding status...">
          <p className="text-sm text-slate-600">Please wait.</p>
        </SectionCard>
      </AppShell>
    );
  }

  if (!isAllowed) {
    return (
      <AppShell>
        <SectionCard title="Redirecting" subtitle="Taking you to the correct page...">
          <p className="text-sm text-slate-600">Please wait.</p>
        </SectionCard>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto grid w-full max-w-3xl gap-6">
        <SectionCard
          title="Welcome to CampusMind"
          subtitle="Set this up once. The planner, peer exchange, insights, and wrapped view will personalize from here."
        >
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {WELCOME_SECTIONS.map((section) => (
              <article
                key={section.title}
                className="rounded-[22px] border border-[#f0ddd0] bg-white/80 p-4"
              >
                <p className="text-sm font-semibold text-[#2d2943]">{section.title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-600">{section.description}</p>
              </article>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Onboarding Survey"
          subtitle="A short setup so your first dashboard is useful instead of empty."
        >
          <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {[1, 2, 3, 4].map((index) => (
              <span
                key={index}
                className={`rounded-full px-3 py-1 ${
                  step === index ? "bg-[#0e6f62] text-white" : "bg-slate-100"
                }`}
              >
                Step {index}
              </span>
            ))}
          </div>

          {step === 1 ? (
            <div className="grid gap-4">
              <h3 className="text-sm font-semibold text-slate-700">Step 1: Welcome</h3>
              <p className="text-sm leading-6 text-slate-600">
                Tell CampusMind what you are studying so your planner, peer matches, and insights
                start from the right academic context.
              </p>
              <label className="grid gap-1 text-sm">
                <span>Field of study</span>
                <select
                  value={fieldOfStudySelection}
                  onChange={(event) =>
                    setFieldOfStudySelection(
                      event.target.value as (typeof FIELD_OF_STUDY_OPTIONS)[number],
                    )
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  {FIELD_OF_STUDY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              {fieldOfStudySelection === "Other" ? (
                <label className="grid gap-1 text-sm">
                  <span>Enter your field</span>
                  <input
                    value={customFieldOfStudy}
                    onChange={(event) => setCustomFieldOfStudy(event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
              ) : null}

              <label className="grid gap-1 text-sm max-w-xs">
                <span>Semester</span>
                <select
                  value={semester}
                  onChange={(event) => setSemester(Number(event.target.value))}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((option) => (
                    <option key={option} value={option}>
                      Semester {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">Step 2: Subjects</h3>
                <button
                  type="button"
                  onClick={addSubject}
                  className="rounded-md border border-slate-300 px-3 py-1 text-xs"
                >
                  Add Subject
                </button>
              </div>
              <p className="text-sm leading-6 text-slate-600">
                Add the subjects that matter this semester. Difficulty helps the planner pace them
                more realistically.
              </p>

              <div className="grid gap-3">
                {subjects.map((subject, index) => (
                  <div
                    key={`subject-${index}`}
                    className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[1fr_170px_auto]"
                  >
                    <input
                      placeholder="Subject name"
                      value={subject.name}
                      onChange={(event) => updateSubject(index, { name: event.target.value })}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <select
                      value={subject.difficulty}
                      onChange={(event) =>
                        updateSubject(index, {
                          difficulty: event.target.value as SubjectDifficulty,
                        })
                      }
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="easy">Easy</option>
                      <option value="moderate">Moderate</option>
                      <option value="hard">Hard</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeSubject(index)}
                      className="rounded-md border border-slate-300 px-3 py-2 text-xs"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-4 md:grid-cols-2">
              <h3 className="md:col-span-2 text-sm font-semibold text-slate-700">Step 3: Schedule</h3>
              <p className="md:col-span-2 text-sm leading-6 text-slate-600">
                Choose the rhythm that feels sustainable. This becomes the base capacity for your
                weekly plan.
              </p>
              <label className="grid gap-1 text-sm">
                <span>Preferred study time</span>
                <select
                  value={preferredStudyTime}
                  onChange={(event) =>
                    setPreferredStudyTime(
                      event.target.value as "morning" | "afternoon" | "evening",
                    )
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                </select>
              </label>

              <label className="grid gap-1 text-sm">
                <span>Daily study hours</span>
                <select
                  value={dailyStudyHours}
                  onChange={(event) => setDailyStudyHours(Number(event.target.value))}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  {[1, 2, 3, 4, 5, 6].map((hours) => (
                    <option key={hours} value={hours}>
                      {hours} hour{hours > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="grid gap-4">
              <h3 className="text-sm font-semibold text-slate-700">Step 4: Energy Info</h3>
              <p className="text-sm leading-6 text-slate-600">
                CampusMind uses a calm energy model so hard work, lighter admin tasks, and recovery
                can coexist in one realistic system.
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                {ENERGY_CARDS.map((card) => (
                  <article key={card.title} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-800">{card.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{card.description}</p>
                  </article>
                ))}
              </div>
              <p className="text-sm text-slate-600">
                Click <span className="font-semibold">Start Planning</span> to save onboarding and
                open your dashboard.
              </p>
            </div>
          ) : null}

          {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={previousStep}
                className="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold"
              >
                Back
              </button>
            ) : null}

            {step < 4 ? (
              <button
                type="button"
                onClick={nextStep}
                className="rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startPlanning()}
                disabled={submitting}
                className="rounded-full bg-[#0e6f62] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {submitting ? "Saving..." : "Start Planning"}
              </button>
            )}
          </div>

          {status ? (
            <p className="mt-3 text-xs text-slate-500">
              Existing profile snapshot: {status.profile.fieldOfStudy || "Not set"}.
            </p>
          ) : null}
        </SectionCard>
      </div>
    </AppShell>
  );
}
