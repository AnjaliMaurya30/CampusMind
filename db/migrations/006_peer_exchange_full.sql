ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS semester INT,
  ADD COLUMN IF NOT EXISTS preferred_study_time TEXT,
  ADD COLUMN IF NOT EXISTS daily_study_hours INT DEFAULT 3,
  ADD COLUMN IF NOT EXISTS study_style TEXT;

UPDATE public.profiles
SET full_name = COALESCE(NULLIF(TRIM(full_name), ''), NULLIF(TRIM(name), ''), NULLIF(SPLIT_PART(COALESCE(email, ''), '@', 1), ''), 'Student')
WHERE full_name IS NULL OR TRIM(full_name) = '';

UPDATE public.profiles
SET daily_study_hours = 3
WHERE daily_study_hours IS NULL OR daily_study_hours <= 0;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    -- Keep signup profile bootstrap aligned with matching fields.
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $inner$
    DECLARE
      display_name TEXT;
    BEGIN
      display_name := COALESCE(
        NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
        NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), ''),
        NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
        'Student'
      );

      INSERT INTO public.profiles (
        id,
        email,
        name,
        full_name,
        role,
        onboarding_completed,
        daily_study_hours,
        created_at,
        updated_at
      )
      VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        display_name,
        display_name,
        'student',
        FALSE,
        3,
        NOW(),
        NOW()
      )
      ON CONFLICT (id) DO UPDATE
        SET email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
            name = COALESCE(public.profiles.name, EXCLUDED.name),
            full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
            updated_at = NOW();

      INSERT INTO public.user_stats (user_id)
      VALUES (NEW.id)
      ON CONFLICT (user_id) DO NOTHING;

      RETURN NEW;
    END;
    $inner$;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.peer_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.peer_requests
  ADD COLUMN IF NOT EXISTS from_user UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS to_user UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_requests'
      AND column_name = 'requester_id'
  ) THEN
    UPDATE public.peer_requests
    SET from_user = requester_id
    WHERE from_user IS NULL;
  END IF;
END $$;

UPDATE public.peer_requests
SET status = CASE
  WHEN status IN ('pending', 'accepted', 'declined', 'cancelled') THEN status
  WHEN status = 'open' THEN 'pending'
  ELSE 'pending'
END;

DELETE FROM public.peer_requests
WHERE from_user IS NULL
   OR to_user IS NULL
   OR from_user = to_user;

ALTER TABLE public.peer_requests
  ALTER COLUMN from_user SET NOT NULL,
  ALTER COLUMN to_user SET NOT NULL,
  ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_requests'
      AND column_name = 'requester_id'
  ) THEN
    ALTER TABLE public.peer_requests
      ALTER COLUMN requester_id DROP NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'no_self_request'
  ) THEN
    ALTER TABLE public.peer_requests
      ADD CONSTRAINT no_self_request CHECK (from_user <> to_user);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.peer_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  user_b UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.peer_matches
  ADD COLUMN IF NOT EXISTS user_a UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_b UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_matches'
      AND column_name = 'requester_id'
  ) THEN
    UPDATE public.peer_matches
    SET user_a = requester_id
    WHERE user_a IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_matches'
      AND column_name = 'matched_user_id'
  ) THEN
    UPDATE public.peer_matches
    SET user_b = matched_user_id
    WHERE user_b IS NULL;
  END IF;
END $$;

UPDATE public.peer_matches
SET status = CASE
  WHEN status IN ('active', 'blocked', 'ended') THEN status
  WHEN status = 'scheduled' THEN 'active'
  ELSE 'active'
END;

DELETE FROM public.peer_matches
WHERE user_a IS NULL
   OR user_b IS NULL
   OR user_a = user_b;

ALTER TABLE public.peer_matches
  ALTER COLUMN user_a SET NOT NULL,
  ALTER COLUMN user_b SET NOT NULL,
  ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_matches'
      AND column_name = 'requester_id'
  ) THEN
    ALTER TABLE public.peer_matches
      ALTER COLUMN requester_id DROP NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'peer_matches'
      AND column_name = 'matched_user_id'
  ) THEN
    ALTER TABLE public.peer_matches
      ALTER COLUMN matched_user_id DROP NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'no_self_match'
  ) THEN
    ALTER TABLE public.peer_matches
      ADD CONSTRAINT no_self_match CHECK (user_a <> user_b);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.peer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.peer_matches(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.peer_sessions
  ADD COLUMN IF NOT EXISTS match_id UUID REFERENCES public.peer_matches(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duration_minutes INT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DELETE FROM public.peer_sessions
WHERE match_id IS NULL OR scheduled_at IS NULL;

ALTER TABLE public.peer_sessions
  ALTER COLUMN match_id SET NOT NULL,
  ALTER COLUMN scheduled_at SET NOT NULL,
  ALTER COLUMN status SET NOT NULL;

CREATE INDEX IF NOT EXISTS peer_requests_to_user_idx
  ON public.peer_requests(to_user);
CREATE INDEX IF NOT EXISTS peer_requests_from_user_idx
  ON public.peer_requests(from_user);
CREATE INDEX IF NOT EXISTS peer_matches_user_a_idx
  ON public.peer_matches(user_a);
CREATE INDEX IF NOT EXISTS peer_matches_user_b_idx
  ON public.peer_matches(user_b);
CREATE INDEX IF NOT EXISTS peer_sessions_match_id_idx
  ON public.peer_sessions(match_id);
CREATE INDEX IF NOT EXISTS peer_sessions_scheduled_at_idx
  ON public.peer_sessions(scheduled_at);

ALTER TABLE IF EXISTS public.peer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.peer_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.peer_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS peer_requests_select_own ON public.peer_requests;
DROP POLICY IF EXISTS peer_requests_insert_own ON public.peer_requests;
DROP POLICY IF EXISTS peer_requests_admin_read_all ON public.peer_requests;
DROP POLICY IF EXISTS peer_requests_select_participant ON public.peer_requests;
DROP POLICY IF EXISTS peer_requests_insert_sender ON public.peer_requests;
DROP POLICY IF EXISTS peer_requests_update_participant ON public.peer_requests;
DROP POLICY IF EXISTS peer_matches_select_own ON public.peer_matches;
DROP POLICY IF EXISTS peer_matches_insert_own ON public.peer_matches;
DROP POLICY IF EXISTS peer_matches_admin_read_all ON public.peer_matches;
DROP POLICY IF EXISTS peer_matches_select_participant ON public.peer_matches;
DROP POLICY IF EXISTS peer_matches_insert_participant ON public.peer_matches;
DROP POLICY IF EXISTS peer_matches_update_participant ON public.peer_matches;
DROP POLICY IF EXISTS peer_sessions_select_participant ON public.peer_sessions;
DROP POLICY IF EXISTS peer_sessions_insert_participant ON public.peer_sessions;
DROP POLICY IF EXISTS peer_sessions_update_participant ON public.peer_sessions;

CREATE POLICY peer_requests_select_participant
  ON public.peer_requests
  FOR SELECT
  USING (auth.uid() = from_user OR auth.uid() = to_user);

CREATE POLICY peer_requests_insert_sender
  ON public.peer_requests
  FOR INSERT
  WITH CHECK (auth.uid() = from_user);

CREATE POLICY peer_requests_update_participant
  ON public.peer_requests
  FOR UPDATE
  USING (auth.uid() = to_user OR auth.uid() = from_user)
  WITH CHECK (auth.uid() = to_user OR auth.uid() = from_user);

CREATE POLICY peer_matches_select_participant
  ON public.peer_matches
  FOR SELECT
  USING (auth.uid() = user_a OR auth.uid() = user_b);

CREATE POLICY peer_matches_insert_participant
  ON public.peer_matches
  FOR INSERT
  WITH CHECK (auth.uid() = user_a OR auth.uid() = user_b);

CREATE POLICY peer_matches_update_participant
  ON public.peer_matches
  FOR UPDATE
  USING (auth.uid() = user_a OR auth.uid() = user_b)
  WITH CHECK (auth.uid() = user_a OR auth.uid() = user_b);

CREATE POLICY peer_sessions_select_participant
  ON public.peer_sessions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_sessions.match_id
        AND (m.user_a = auth.uid() OR m.user_b = auth.uid())
    )
  );

CREATE POLICY peer_sessions_insert_participant
  ON public.peer_sessions
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_sessions.match_id
        AND (m.user_a = auth.uid() OR m.user_b = auth.uid())
    )
  );

CREATE POLICY peer_sessions_update_participant
  ON public.peer_sessions
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_sessions.match_id
        AND (m.user_a = auth.uid() OR m.user_b = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.peer_matches m
      WHERE m.id = peer_sessions.match_id
        AND (m.user_a = auth.uid() OR m.user_b = auth.uid())
    )
  );
