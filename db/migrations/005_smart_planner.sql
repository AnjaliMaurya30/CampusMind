ALTER TABLE IF EXISTS public.tasks
  ADD COLUMN IF NOT EXISTS priority INT DEFAULT 3,
  ADD COLUMN IF NOT EXISTS difficulty TEXT DEFAULT 'moderate',
  ADD COLUMN IF NOT EXISTS estimated_minutes INT DEFAULT 50,
  ADD COLUMN IF NOT EXISTS due_date DATE NULL,
  ADD COLUMN IF NOT EXISTS planned_for DATE NULL,
  ADD COLUMN IF NOT EXISTS order_in_day INT NULL,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS daily_study_hours INT DEFAULT 3,
  ADD COLUMN IF NOT EXISTS preferred_study_time TEXT NULL;

UPDATE public.profiles
SET daily_study_hours = 3
WHERE daily_study_hours IS NULL OR daily_study_hours <= 0;

UPDATE public.tasks
SET
  priority = COALESCE(NULLIF(priority, 0), 3),
  difficulty = CASE
    WHEN difficulty IN ('easy', 'moderate', 'hard') THEN difficulty
    ELSE 'moderate'
  END,
  estimated_minutes = CASE
    WHEN estimated_minutes IS NULL OR estimated_minutes <= 0 THEN 50
    ELSE estimated_minutes
  END,
  status = CASE
    WHEN status IN ('todo', 'doing', 'done', 'skipped') THEN status
    WHEN status = 'missed' THEN 'todo'
    ELSE 'todo'
  END;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tasks_priority_range_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_priority_range_check CHECK (priority BETWEEN 1 AND 5);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tasks_difficulty_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_difficulty_check CHECK (difficulty IN ('easy', 'moderate', 'hard'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tasks_status_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_status_check CHECK (status IN ('todo', 'doing', 'done', 'skipped'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS tasks_user_planned_for_idx
  ON public.tasks (user_id, planned_for);

CREATE INDEX IF NOT EXISTS tasks_user_due_date_idx
  ON public.tasks (user_id, due_date);
