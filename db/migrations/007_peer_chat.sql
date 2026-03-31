CREATE TABLE IF NOT EXISTS public.peer_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.peer_matches(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.peer_messages
  ADD COLUMN IF NOT EXISTS match_id UUID REFERENCES public.peer_matches(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS body TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DELETE FROM public.peer_messages
WHERE match_id IS NULL
   OR sender_id IS NULL
   OR body IS NULL
   OR TRIM(body) = '';

ALTER TABLE public.peer_messages
  ALTER COLUMN match_id SET NOT NULL,
  ALTER COLUMN sender_id SET NOT NULL,
  ALTER COLUMN body SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_peer_messages_match_id
  ON public.peer_messages(match_id);

ALTER TABLE IF EXISTS public.peer_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS peer_messages_select_participants ON public.peer_messages;
DROP POLICY IF EXISTS peer_messages_insert_participants ON public.peer_messages;

CREATE POLICY peer_messages_select_participants
  ON public.peer_messages
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_messages.match_id
        AND (auth.uid() = m.user_a OR auth.uid() = m.user_b)
    )
  );

CREATE POLICY peer_messages_insert_participants
  ON public.peer_messages
  FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_messages.match_id
        AND (auth.uid() = m.user_a OR auth.uid() = m.user_b)
    )
  );
