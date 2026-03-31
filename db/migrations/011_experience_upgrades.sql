ALTER TABLE IF EXISTS public.peer_sessions
  ADD COLUMN IF NOT EXISTS topic TEXT;

INSERT INTO public.badges (code, name, description, xp_reward)
VALUES
  ('STREAK_7', '7-Day Streak', 'Built a full week of steady study days.', 10),
  ('TASK_FINISHER', 'Task Finisher', 'Completed 10 tasks and built follow-through.', 10),
  ('WEEKLY_PLANNER', 'Weekly Planner', 'Filled this week with a balanced plan.', 10),
  ('HELPFUL_PEER', 'Helpful Peer', 'Showed up for collaborative study support.', 10),
  ('COMEBACK_STUDENT', 'Comeback Student', 'Returned to your rhythm after a difficult gap.', 10),
  ('DEEP_WORK_STARTER', 'Deep Work Starter', 'Completed 3 deep focus sessions of 50+ minutes.', 10)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  xp_reward = EXCLUDED.xp_reward;
