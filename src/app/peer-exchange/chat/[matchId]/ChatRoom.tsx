"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { getSupabaseClient } from "@/lib/supabase-client";

type PeerMessage = {
  id: string;
  match_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

type ChatRoomProps = {
  matchId: string;
  currentUserId: string;
  peerName: string;
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ChatRoom({ matchId, currentUserId, peerName }: ChatRoomProps) {
  const [messages, setMessages] = useState<PeerMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    let isActive = true;

    let supabase;
    try {
      supabase = getSupabaseClient();
    } catch (clientError) {
      if (isActive) {
        setLoading(false);
        setError(
          clientError instanceof Error
            ? clientError.message
            : "Supabase is not configured in the browser.",
        );
      }
      return () => {
        isActive = false;
      };
    }

    const loadMessages = async () => {
      const { data, error: loadError } = await supabase
        .from("peer_messages")
        .select("id, match_id, sender_id, body, created_at")
        .eq("match_id", matchId)
        .order("created_at", { ascending: true });

      if (!isActive) {
        return;
      }

      if (loadError) {
        setError(loadError.message);
        setLoading(false);
        return;
      }

      setMessages((data ?? []) as PeerMessage[]);
      setLoading(false);
    };

    void loadMessages();

    const channel = supabase
      .channel(`peer-messages-${matchId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "peer_messages",
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          if (!isActive) {
            return;
          }

          const inserted = payload.new as PeerMessage;
          setMessages((current) => {
            if (current.some((message) => message.id === inserted.id)) {
              return current;
            }
            return [...current, inserted];
          });
        },
      )
      .subscribe();

    return () => {
      isActive = false;
      void supabase.removeChannel(channel);
    };
  }, [matchId]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();

    const body = draft.trim();
    if (!body || sending) {
      return;
    }

    setSending(true);
    setError("");

    try {
      const supabase = getSupabaseClient();
      const { data, error: insertError } = await supabase
        .from("peer_messages")
        .insert({
          match_id: matchId,
          sender_id: currentUserId,
          body,
        })
        .select("id, match_id, sender_id, body, created_at")
        .single();

      if (insertError) {
        throw new Error(insertError.message);
      }

      setMessages((current) => {
        const created = data as PeerMessage;
        if (current.some((message) => message.id === created.id)) {
          return current;
        }
        return [...current, created];
      });
      setDraft("");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm text-slate-600">
        Private chat with <span className="font-semibold text-slate-900">{peerName}</span>.
      </p>

      <div className="h-[420px] overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3">
        {loading ? <p className="text-sm text-slate-600">Loading messages...</p> : null}
        {!loading && messages.length === 0 ? (
          <p className="text-sm text-slate-500">No messages yet. Start the conversation.</p>
        ) : null}

        <ul className="grid gap-2">
          {messages.map((message) => {
            const isMine = message.sender_id === currentUserId;
            return (
              <li key={message.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm ${
                    isMine ? "bg-[#0e6f62] text-white" : "bg-white text-slate-800"
                  }`}
                >
                  <p>{message.body}</p>
                  <p className={`mt-1 text-[11px] ${isMine ? "text-emerald-100" : "text-slate-400"}`}>
                    {isMine ? "You" : peerName} • {formatTime(message.created_at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div ref={listBottomRef} />
      </div>

      <form onSubmit={sendMessage} className="grid gap-2 md:grid-cols-[1fr_auto]">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Type a message..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="rounded-lg bg-[#103c35] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {sending ? "Sending..." : "Send"}
        </button>
      </form>

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
