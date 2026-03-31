CREATE TABLE IF NOT EXISTS public.user_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  xp INT NOT NULL DEFAULT 0,
  level INT NOT NULL DEFAULT 1,
  total_minutes INT NOT NULL DEFAULT 0,
  best_streak INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.user_stats
  ADD COLUMN IF NOT EXISTS xp INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS level INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total_minutes INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS best_streak INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.user_stats
SET
  xp = GREATEST(COALESCE(xp, 0), 0),
  level = GREATEST(COALESCE(level, 1), 1),
  total_minutes = GREATEST(COALESCE(total_minutes, 0), 0),
  best_streak = GREATEST(COALESCE(best_streak, 0), 0),
  updated_at = NOW();

INSERT INTO public.user_stats (user_id, xp, level, total_minutes, best_streak, updated_at)
SELECT p.id, 0, 1, 0, 0, NOW()
FROM public.profiles p
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  xp_reward INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.badges
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS xp_reward INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.user_badges (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, badge_id)
);

ALTER TABLE IF EXISTS public.user_badges
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS badge_id UUID REFERENCES public.badges(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS user_badges_user_badge_uidx
  ON public.user_badges(user_id, badge_id);

CREATE TABLE IF NOT EXISTS public.user_xp_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_ref TEXT NOT NULL DEFAULT '',
  event_date DATE NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, event_type, event_ref)
);

CREATE INDEX IF NOT EXISTS user_xp_events_user_date_idx
  ON public.user_xp_events(user_id, event_date DESC);

ALTER TABLE IF EXISTS public.user_xp_events
  ADD COLUMN IF NOT EXISTS event_ref TEXT NOT NULL DEFAULT '';

UPDATE public.user_xp_events
SET event_ref = COALESCE(NULLIF(event_ref, ''), event_date::text)
WHERE event_ref IS NULL OR event_ref = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_xp_events_user_id_event_type_event_date_key'
  ) THEN
    ALTER TABLE public.user_xp_events
      DROP CONSTRAINT user_xp_events_user_id_event_type_event_date_key;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_xp_events_user_event_ref_uniq'
  ) THEN
    ALTER TABLE public.user_xp_events
      ADD CONSTRAINT user_xp_events_user_event_ref_uniq
      UNIQUE (user_id, event_type, event_ref);
  END IF;
END $$;

INSERT INTO public.badges (code, name, description, xp_reward)
VALUES
  ('FIRST_FOCUS', 'First Focus', 'Completed your first study session.', 0),
  ('FIRST_TASK', 'First Task', 'Completed your first task.', 0),
  ('STREAK_3', '3-Day Streak', 'Maintained 3 consecutive study days.', 0),
  ('PLANNER_PRO', 'Planner Pro', 'Completed 20 tasks.', 0),
  ('DEEP_WORKER', 'Deep Worker', 'Completed 10 deep sessions (50+ min).', 0)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  xp_reward = EXCLUDED.xp_reward;

ALTER TABLE IF EXISTS public.user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_xp_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_stats' AND policyname = 'user_stats_select_own'
  ) THEN
    CREATE POLICY user_stats_select_own
      ON public.user_stats
      FOR SELECT
      USING (user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_stats' AND policyname = 'user_stats_update_own'
  ) THEN
    CREATE POLICY user_stats_update_own
      ON public.user_stats
      FOR UPDATE
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_badges' AND policyname = 'user_badges_select_own'
  ) THEN
    CREATE POLICY user_badges_select_own
      ON public.user_badges
      FOR SELECT
      USING (user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'badges' AND policyname = 'badges_select_all_authenticated'
  ) THEN
    CREATE POLICY badges_select_all_authenticated
      ON public.badges
      FOR SELECT
      USING (auth.uid() IS NOT NULL);
  END IF;
END $$;

DROP POLICY IF EXISTS user_stats_admin_read_all ON public.user_stats;
DROP POLICY IF EXISTS user_stats_admin_read_all_v2 ON public.user_stats;
DROP POLICY IF EXISTS user_stats_admin_read_all_v3 ON public.user_stats;
DROP POLICY IF EXISTS user_stats_admin_read_all_v4 ON public.user_stats;

CREATE POLICY user_stats_admin_read_all_v4
  ON public.user_stats
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS user_badges_admin_read_all ON public.user_badges;
DROP POLICY IF EXISTS user_badges_admin_read_all_v2 ON public.user_badges;

CREATE POLICY user_badges_admin_read_all_v2
  ON public.user_badges
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_xp_events' AND policyname = 'user_xp_events_select_own'
  ) THEN
    CREATE POLICY user_xp_events_select_own
      ON public.user_xp_events
      FOR SELECT
      USING (user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_xp_events' AND policyname = 'user_xp_events_insert_own'
  ) THEN
    CREATE POLICY user_xp_events_insert_own
      ON public.user_xp_events
      FOR INSERT
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

DROP POLICY IF EXISTS user_xp_events_admin_read_all ON public.user_xp_events;

CREATE POLICY user_xp_events_admin_read_all
  ON public.user_xp_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );
