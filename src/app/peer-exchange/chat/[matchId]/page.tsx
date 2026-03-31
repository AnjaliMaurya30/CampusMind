import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";

import { ChatRoom } from "./ChatRoom";

type PageProps = {
  params: Promise<{
    matchId: string;
  }>;
};

function displayName(profile: {
  full_name: string | null;
  name: string | null;
  email: string | null;
}): string {
  return (
    profile.full_name?.trim() ||
    profile.name?.trim() ||
    profile.email?.split("@")[0] ||
    "Peer"
  );
}

export default async function PeerChatPage({ params }: PageProps) {
  const { matchId } = await params;
  const cleanedMatchId = matchId?.trim();

  if (!cleanedMatchId) {
    redirect("/peer-exchange");
  }

  const { user, accessToken } = await getServerSessionUser();
  if (!user || !accessToken) {
    redirect("/auth/signin");
  }

  const supabase = createServerSupabaseForToken(accessToken);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    redirect("/auth/signin");
  }

  if (profile.role === "admin") {
    redirect("/admin");
  }

  if (!profile.onboarding_completed) {
    redirect("/onboarding");
  }

  const { data: match, error: matchError } = await supabase
    .from("peer_matches")
    .select("id, user_a, user_b")
    .eq("id", cleanedMatchId)
    .single();

  if (matchError || !match) {
    redirect("/peer-exchange");
  }

  const isParticipant = match.user_a === user.id || match.user_b === user.id;
  if (!isParticipant) {
    redirect("/peer-exchange");
  }

  const peerId = match.user_a === user.id ? match.user_b : match.user_a;
  const { data: peerProfile } = await supabase
    .from("profiles")
    .select("full_name, name, email")
    .eq("id", peerId)
    .single();

  const peerName = displayName({
    full_name: peerProfile?.full_name ?? null,
    name: peerProfile?.name ?? null,
    email: peerProfile?.email ?? null,
  });

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Peer exchange</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-900">Chat with {peerName}</h1>
          <p className="mt-2 text-sm text-slate-600">
            Stay focused with short, clear study messages and quick follow-ups.
          </p>
          <Link
            href="/peer-exchange"
            className="mt-4 inline-flex rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-semibold text-slate-700"
          >
            Back to Peer Exchange
          </Link>
        </header>

        <SectionCard
          title="Realtime Chat"
          subtitle="Messages sync instantly for both matched participants."
        >
          <ChatRoom matchId={cleanedMatchId} currentUserId={user.id} peerName={peerName} />
        </SectionCard>
      </div>
    </AppShell>
  );
}
