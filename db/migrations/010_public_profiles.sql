ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS is_profile_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_stats_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_badges_public BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.profiles
SET
  full_name = COALESCE(
    NULLIF(TRIM(full_name), ''),
    NULLIF(TRIM(name), ''),
    NULLIF(SPLIT_PART(COALESCE(email, ''), '@', 1), ''),
    'Student'
  ),
  is_profile_public = COALESCE(is_profile_public, TRUE),
  show_stats_public = COALESCE(show_stats_public, TRUE),
  show_badges_public = COALESCE(show_badges_public, TRUE)
WHERE
  full_name IS NULL OR TRIM(full_name) = ''
  OR is_profile_public IS NULL
  OR show_stats_public IS NULL
  OR show_badges_public IS NULL;

ALTER TABLE IF EXISTS public.user_stats
  ADD COLUMN IF NOT EXISTS current_streak INT NOT NULL DEFAULT 0;

UPDATE public.user_stats
SET current_streak = COALESCE(current_streak, 0)
WHERE current_streak IS NULL;

CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  p.semester,
  p.field_of_study,
  p.is_profile_public,
  p.show_stats_public,
  p.show_badges_public
FROM public.profiles p
WHERE
  auth.uid() IS NOT NULL
  AND (p.is_profile_public = TRUE OR p.id = auth.uid());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON public.public_profiles TO authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.public_profiles FROM anon;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_stats' AND policyname = 'user_stats_select_public_profile'
  ) THEN
    CREATE POLICY user_stats_select_public_profile
      ON public.user_stats
      FOR SELECT
      USING (
        auth.uid() IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.id = user_stats.user_id
            AND p.is_profile_public = TRUE
            AND p.show_stats_public = TRUE
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_badges' AND policyname = 'user_badges_select_public_profile'
  ) THEN
    CREATE POLICY user_badges_select_public_profile
      ON public.user_badges
      FOR SELECT
      USING (
        auth.uid() IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.id = user_badges.user_id
            AND p.is_profile_public = TRUE
            AND p.show_badges_public = TRUE
        )
      );
  END IF;
END $$;
