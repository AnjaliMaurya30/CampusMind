"use client";

import { FormEvent, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import { apiSend } from "@/lib/client-api";

export default function EarlyAccessPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [campus, setCampus] = useState("");
  const [program, setProgram] = useState("");
  const [message, setMessage] = useState("");

  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const submitPilot = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setStatus("");

    try {
      await apiSend("/api/pilot", "POST", {
        name,
        email,
        campus,
        program,
        message,
      }, { auth: false });

      setStatus("Thanks. Your campus pilot request has been received.");
      setName("");
      setEmail("");
      setCampus("");
      setProgram("");
      setMessage("");
    } catch (submissionError) {
      setStatus(submissionError instanceof Error ? submissionError.message : "Failed to submit");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Campus rollout</p>
          <h1 className="text-3xl font-semibold">Campus Pilot / Early Access</h1>
          <p className="mt-2 text-sm text-slate-600">
            Bring CampusMind to your college and help shape a student-first academic OS.
          </p>
        </header>

        <SectionCard title="Request early access" subtitle="No spam, only pilot updates.">
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitPilot}>
            <label className="grid gap-1 text-sm">
              <span>Name</span>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Email</span>
              <input
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Campus</span>
              <input
                required
                value={campus}
                onChange={(event) => setCampus(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Program / Department</span>
              <input
                required
                value={program}
                onChange={(event) => setProgram(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="grid gap-1 text-sm md:col-span-2">
              <span>What should we prioritize for your campus?</span>
              <textarea
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-fit rounded-full bg-[#0e6f62] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading ? "Submitting..." : "Request Early Access"}
            </button>
          </form>

          {status ? (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{status}</p>
          ) : null}
        </SectionCard>
      </div>
    </AppShell>
  );
}

