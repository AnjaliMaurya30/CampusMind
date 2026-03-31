ALTER TABLE IF EXISTS public.tasks
  ADD COLUMN IF NOT EXISTS subject_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tasks_subject_id_fk'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_subject_id_fk
      FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE IF EXISTS public.study_sessions
  ADD COLUMN IF NOT EXISTS subject_id UUID,
  ADD COLUMN IF NOT EXISTS task_id UUID,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duration_minutes INT NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'study_sessions_subject_id_fk'
  ) THEN
    ALTER TABLE public.study_sessions
      ADD CONSTRAINT study_sessions_subject_id_fk
      FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'study_sessions_task_id_fk'
  ) THEN
    ALTER TABLE public.study_sessions
      ADD CONSTRAINT study_sessions_task_id_fk
      FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE SET NULL;
  END IF;
END $$;

UPDATE public.study_sessions
SET started_at = COALESCE(started_at, created_at, NOW())
WHERE started_at IS NULL;

UPDATE public.study_sessions
SET ended_at = COALESCE(
  ended_at,
  started_at + MAKE_INTERVAL(mins => GREATEST(COALESCE(duration_minutes, 0), 0))
)
WHERE ended_at IS NULL;

ALTER TABLE public.study_sessions
  ALTER COLUMN started_at SET NOT NULL,
  ALTER COLUMN ended_at SET NOT NULL,
  ALTER COLUMN duration_minutes SET NOT NULL;

CREATE INDEX IF NOT EXISTS tasks_user_subject_idx
  ON public.tasks(user_id, subject_id);

CREATE INDEX IF NOT EXISTS study_sessions_user_started_idx
  ON public.study_sessions(user_id, started_at);

CREATE INDEX IF NOT EXISTS study_sessions_user_subject_idx
  ON public.study_sessions(user_id, subject_id);

CREATE INDEX IF NOT EXISTS study_sessions_user_task_idx
  ON public.study_sessions(user_id, task_id);
