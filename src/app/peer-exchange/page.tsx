"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { GuidedEmptyState } from "@/components/GuidedEmptyState";
import { SectionCard } from "@/components/SectionCard";
import { useOnboardingGate } from "@/hooks/useOnboardingGate";
import { apiGet, apiSend } from "@/lib/client-api";

type TabKey = "best-matches" | "requests" | "my-matches";

type MatchCandidate = {
  id: string;
  full_name: string;
  email: string;
  semester: number | null;
  preferred_study_time: "morning" | "afternoon" | "evening" | null;
  daily_study_hours: number;
  study_style: string | null;
  field_of_study: string | null;
  match_score: number;
  relationship_status: "available" | "pending_outgoing" | "pending_incoming" | "matched";
  why_matched: string[];
  shared_subjects: string[];
  session_intents: string[];
  compatibility_note: string;
};

type IncomingRequest = {
  id: string;
  from_user: string;
  message: string | null;
  created_at: string;
  sender: {
    id: string;
    full_name: string;
    email: string;
    semester: number | null;
    preferred_study_time: "morning" | "afternoon" | "evening" | null;
    daily_study_hours: number;
    study_style: string | null;
  };
};

type PeerMatch = {
  id: string;
  status: string;
  created_at: string;
  shared_subjects: string[];
  peer: {
    id: string;
    full_name: string;
    email: string;
    semester: number | null;
    preferred_study_time: "morning" | "afternoon" | "evening" | null;
    daily_study_hours: number;
    study_style: string | null;
    field_of_study: string | null;
  };
};

type PeerSession = {
  id: string;
  match_id: string;
  topic?: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  created_at: string;
};

type ScheduleDraft = {
  scheduledAtLocal: string;
  durationMinutes: number;
  topic: string;
};

function toLocalDateTimeInputValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function defaultScheduleValue() {
  const date = new Date();
  date.setHours(date.getHours() + 1, 0, 0, 0);
  return toLocalDateTimeInputValue(date);
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString();
}

export default function PeerExchangePage() {
  const { user, loading: gateLoading, isAllowed } = useOnboardingGate("protected");

  const [activeTab, setActiveTab] = useState<TabKey>("best-matches");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<IncomingRequest[]>([]);
  const [myMatches, setMyMatches] = useState<PeerMatch[]>([]);
  const [sessionsByMatch, setSessionsByMatch] = useState<Record<string, PeerSession[]>>({});
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, ScheduleDraft>>({});

  const [requestModalUser, setRequestModalUser] = useState<MatchCandidate | null>(null);
  const [requestMessage, setRequestMessage] = useState("");

  const refreshSessionsForMatch = useCallback(async (matchId: string) => {
    const payload = await apiGet<{ sessions: PeerSession[] }>(
      `/api/peer/sessions?match_id=${encodeURIComponent(matchId)}`,
    );
    setSessionsByMatch((current) => ({
      ...current,
      [matchId]: payload.sessions,
    }));
  }, []);

  const loadPeerExchange = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [matchesPayload, requestsPayload, myMatchesPayload] = await Promise.all([
        apiGet<{ candidates: MatchCandidate[] }>("/api/peer/matches"),
        apiGet<{ requests: IncomingRequest[] }>("/api/peer/requests"),
        apiGet<{ matches: PeerMatch[] }>("/api/peer/my-matches"),
      ]);

      setCandidates(matchesPayload.candidates);
      setIncomingRequests(requestsPayload.requests);
      setMyMatches(myMatchesPayload.matches);

      const sessionsEntries = await Promise.all(
        myMatchesPayload.matches.map(async (match) => {
          const payload = await apiGet<{ sessions: PeerSession[] }>(
            `/api/peer/sessions?match_id=${encodeURIComponent(match.id)}`,
          );
          return [match.id, payload.sessions] as const;
        }),
      );

      const nextSessions: Record<string, PeerSession[]> = {};
      for (const [matchId, sessions] of sessionsEntries) {
        nextSessions[matchId] = sessions;
      }
      setSessionsByMatch(nextSessions);

      setScheduleDrafts((current) => {
        const next = { ...current };
        for (const match of myMatchesPayload.matches) {
          if (!next[match.id]) {
            next[match.id] = {
              scheduledAtLocal: defaultScheduleValue(),
              durationMinutes: 50,
              topic: "",
            };
          }
        }
        return next;
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load peer exchange.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAllowed || !user) return;
    void loadPeerExchange();
  }, [isAllowed, user, loadPeerExchange]);

  const tabLabels = useMemo(
    () => [
      { key: "best-matches" as const, label: "Best Matches" },
      { key: "requests" as const, label: "Requests" },
      { key: "my-matches" as const, label: "My Matches" },
    ],
    [],
  );

  const sendRequest = async () => {
    if (!requestModalUser) {
      return;
    }

    try {
      const payload = await apiSend<{ status: string; message: string }>(
        "/api/peer/request",
        "POST",
        {
          to_user: requestModalUser.id,
          message: requestMessage.trim() || null,
        },
      );

      setNotice(payload.message || "Request sent.");
      setRequestModalUser(null);
      setRequestMessage("");
      await loadPeerExchange();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send request.");
    }
  };

  const respondRequest = async (requestId: string, action: "accept" | "decline") => {
    try {
      const payload = await apiSend<{ message: string }>(
        `/api/peer/requests/${requestId}/respond`,
        "POST",
        { action },
      );
      setNotice(payload.message || `Request ${action}ed.`);
      await loadPeerExchange();
    } catch (responseError) {
      setError(
        responseError instanceof Error ? responseError.message : "Could not respond to request.",
      );
    }
  };

  const setScheduleDraft = (matchId: string, patch: Partial<ScheduleDraft>) => {
    setScheduleDrafts((current) => ({
      ...current,
      [matchId]: {
        ...(current[matchId] ?? {
          scheduledAtLocal: defaultScheduleValue(),
          durationMinutes: 50,
          topic: "",
        }),
        ...patch,
      },
    }));
  };

  const createSession = async (matchId: string) => {
    const draft = scheduleDrafts[matchId];
    if (!draft?.scheduledAtLocal) {
      setError("Please select date and time.");
      return;
    }

    try {
      await apiSend("/api/peer/sessions", "POST", {
        match_id: matchId,
        scheduled_at: new Date(draft.scheduledAtLocal).toISOString(),
        duration_minutes: draft.durationMinutes,
        topic: draft.topic.trim() || null,
      });

      setNotice("Session scheduled.");
      await refreshSessionsForMatch(matchId);
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : "Could not schedule session.");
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
        <SectionCard title="Redirecting" subtitle="Taking you to onboarding...">
          <p className="text-sm text-slate-600">Please wait.</p>
        </SectionCard>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Collaborative learning</p>
          <h1 className="text-3xl font-semibold">Peer Exchange</h1>
          <p className="mt-2 text-sm text-slate-600">
            Match with relevant peers, exchange requests, and schedule focused sessions.
          </p>
        </header>

        <section className="flex flex-wrap gap-2">
          {tabLabels.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                activeTab === tab.key
                  ? "bg-[#103c35] text-white"
                  : "border border-slate-300 bg-white text-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </section>

        {loading ? (
          <div className="cm-status-banner cm-animate-in" data-tone="info">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Refreshing peer activity</p>
              <p className="mt-1 text-sm text-slate-600">Checking match quality, requests, and upcoming sessions.</p>
            </div>
          </div>
        ) : null}
        {error ? (
          <div className="cm-status-banner" data-tone="error">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Peer exchange needs another try</p>
              <p className="mt-1 text-sm text-slate-600">{error}</p>
            </div>
          </div>
        ) : null}
        {notice ? (
          <div className="cm-status-banner cm-animate-in" data-tone="success">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Peer update saved</p>
              <p className="mt-1 text-sm text-slate-600">{notice}</p>
            </div>
          </div>
        ) : null}

        {activeTab === "best-matches" ? (
          <SectionCard
            title="Best Matches"
            subtitle="Top matches by semester, shared subjects, study time, style, and study-hour alignment."
          >
            {candidates.length === 0 ? (
              <GuidedEmptyState
                title="No matches are ready yet"
                description="Add a stronger subject mix and preferred study rhythm so CampusMind can surface more relevant peers."
                actions={[{ label: "Update profile", href: "/profile" }]}
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {candidates.map((candidate) => (
                  <article key={candidate.id} className="cm-list-card">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{candidate.full_name}</p>
                        <p className="text-xs text-slate-500">{candidate.email}</p>
                      </div>
                      <span className="cm-chip" data-tone="accent">
                        Score {candidate.match_score}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      Semester {candidate.semester ?? "-"} • {candidate.preferred_study_time ?? "-"} •{" "}
                      {candidate.daily_study_hours}h/day
                    </p>
                    {candidate.compatibility_note ? (
                      <p className="mt-2 text-sm text-slate-700">{candidate.compatibility_note}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {candidate.why_matched.map((reason) => (
                        <span
                          key={`${candidate.id}-${reason}`}
                          className="cm-chip"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                    {candidate.shared_subjects.length > 0 ? (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                          Shared subjects
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {candidate.shared_subjects.map((subject) => (
                            <span
                              key={`${candidate.id}-subject-${subject}`}
                              className="rounded-full bg-[#fff1e7] px-2 py-1 text-[11px] text-[#cf744b]"
                            >
                              {subject}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Suggested session intents
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {candidate.session_intents.map((intent) => (
                          <span
                            key={`${candidate.id}-${intent}`}
                            className="rounded-full border border-[#f0ddd0] bg-white px-2 py-1 text-[11px] text-slate-600"
                          >
                            {intent}
                          </span>
                        ))}
                      </div>
                    </div>
                    {candidate.relationship_status === "available" ? (
                      <button
                        onClick={() => {
                          setRequestModalUser(candidate);
                          setRequestMessage("");
                        }}
                        className="mt-3 rounded-md bg-[#0e6f62] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Send Request
                      </button>
                    ) : (
                      <span className="cm-chip mt-3" data-tone="soft">
                        {candidate.relationship_status === "matched"
                          ? "Already matched"
                          : candidate.relationship_status === "pending_outgoing"
                            ? "Request pending"
                            : "Requested you"}
                      </span>
                    )}
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        ) : null}

        {activeTab === "requests" ? (
          <SectionCard
            title="Incoming Requests"
            subtitle="Accept to create a peer match, or decline to clear the queue."
          >
            {incomingRequests.length === 0 ? (
              <GuidedEmptyState
                title="No incoming requests yet"
                description="Use Best Matches to start one or wait for another student to reach out with a specific topic."
                actions={[{ label: "Browse matches", onClick: () => setActiveTab("best-matches") }]}
              />
            ) : (
              <div className="grid gap-3">
                {incomingRequests.map((request) => (
                  <article key={request.id} className="cm-list-card">
                    <p className="font-semibold text-slate-900">{request.sender.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {request.sender.email} • Semester {request.sender.semester ?? "-"} •{" "}
                      {request.sender.preferred_study_time ?? "-"}
                    </p>
                    <p className="mt-2 text-sm text-slate-700">
                      {request.message?.trim() || "No message provided."}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Received {formatWhen(request.created_at)}</p>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => void respondRequest(request.id, "accept")}
                        className="rounded-md bg-[#0e6f62] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => void respondRequest(request.id, "decline")}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Decline
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        ) : null}

        {activeTab === "my-matches" ? (
          <SectionCard
            title="My Matches"
            subtitle="Schedule focused sessions with your active matches and track upcoming plans."
          >
            {myMatches.length === 0 ? (
              <GuidedEmptyState
                title="No active matches yet"
                description="Once a request is accepted, this area becomes your calm coordination space for peer support."
                actions={[{ label: "Find your first peer", onClick: () => setActiveTab("best-matches") }]}
              />
            ) : (
              <div className="grid gap-4">
                {myMatches.map((match) => (
                  <article key={match.id} className="cm-list-card">
                    <p className="font-semibold text-slate-900">{match.peer.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {match.peer.email} • Semester {match.peer.semester ?? "-"} •{" "}
                      {match.peer.preferred_study_time ?? "-"} • {match.peer.daily_study_hours}h/day
                    </p>

                    <div className="mt-3">
                      <Link
                        href={`/peer-exchange/chat/${match.id}`}
                        className="inline-flex rounded-lg border border-[#0e6f62] bg-white px-3 py-1.5 text-xs font-semibold text-[#0e6f62]"
                      >
                        Chat
                      </Link>
                    </div>

                    {match.shared_subjects.length > 0 ? (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                          Why this match works
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {match.shared_subjects.map((subject) => (
                            <span
                              key={`${match.id}-${subject}`}
                              className="rounded-full bg-[#fff1e7] px-2 py-1 text-[11px] text-[#cf744b]"
                            >
                              Shared: {subject}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-3 grid gap-2 md:grid-cols-[1fr_120px]">
                      <input
                        type="text"
                        placeholder="Suggested topic or help intent"
                        value={scheduleDrafts[match.id]?.topic ?? ""}
                        onChange={(event) =>
                          setScheduleDraft(match.id, { topic: event.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                      />
                    </div>

                    <div className="mt-2 grid gap-2 md:grid-cols-[1fr_120px_auto]">
                      <input
                        type="datetime-local"
                        value={scheduleDrafts[match.id]?.scheduledAtLocal ?? ""}
                        onChange={(event) =>
                          setScheduleDraft(match.id, { scheduledAtLocal: event.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={scheduleDrafts[match.id]?.durationMinutes ?? 50}
                        onChange={(event) =>
                          setScheduleDraft(match.id, { durationMinutes: Number(event.target.value) })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        {[25, 50, 75, 90].map((duration) => (
                          <option key={duration} value={duration}>
                            {duration} min
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => void createSession(match.id)}
                        className="rounded-lg bg-[#103c35] px-3 py-2 text-sm font-semibold text-white"
                      >
                        Schedule Session
                      </button>
                    </div>

                    <div className="mt-3">
                      <p className="text-sm font-semibold text-slate-700">Upcoming Sessions</p>
                      {sessionsByMatch[match.id] && sessionsByMatch[match.id].length > 0 ? (
                        <ul className="mt-2 grid gap-2">
                          {sessionsByMatch[match.id].map((session) => (
                            <li key={session.id} className="rounded-[18px] bg-slate-50 p-3 text-xs text-slate-700">
                              {formatWhen(session.scheduled_at)} • {session.duration_minutes} min •{" "}
                              {session.status}
                              {session.topic ? ` • ${session.topic}` : ""}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">No upcoming sessions for this match.</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        ) : null}

        {requestModalUser ? (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <h2 className="text-lg font-semibold text-slate-900">
                Send request to {requestModalUser.full_name}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Optional message: what topic do you want help with?
              </p>
              <textarea
                value={requestMessage}
                onChange={(event) => setRequestMessage(event.target.value)}
                rows={4}
                className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Example: I need help with DBMS normalization and query optimization."
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setRequestModalUser(null);
                    setRequestMessage("");
                  }}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void sendRequest()}
                  className="rounded-md bg-[#0e6f62] px-4 py-2 text-sm font-semibold text-white"
                >
                  Send Request
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
