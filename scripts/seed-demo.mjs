import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

async function loadEnvFileIfPresent() {
  const envPath = path.join(__dirname, "..", ".env.local");

  try {
    const raw = await fs.readFile(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }

      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) {
        continue;
      }

      const key = trimmed.slice(0, eqIndex).trim();
      const value = unquote(trimmed.slice(eqIndex + 1));
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Ignore missing file and rely on process env.
  }
}

function toDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function atUtc(date, hour, minute = 0) {
  const next = new Date(date.getTime());
  next.setUTCHours(hour, minute, 0, 0);
  return next;
}

function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function uuid() {
  return crypto.randomUUID();
}

function levelFromXp(xp) {
  return Math.floor(xp / 200) + 1;
}

function createSwatiData() {
  return {
    email: "swati@gmail.com",
    fullName: "Swati Verma",
    shortName: "swati",
    fieldOfStudy: "Computer Science",
    semester: 3,
    preferredStudyTime: "morning",
    dailyStudyHours: 3,
    studyStyle: "accountability",
    avatarUrl: null,
    subjects: [
      { name: "Java", difficulty: "moderate" },
      { name: "DSA", difficulty: "hard" },
      { name: "DBMS", difficulty: "hard" },
      { name: "Discrete Mathematics", difficulty: "easy" },
    ],
    tasks: [
      {
        title: "Finish Java collections revision",
        subject: "Java",
        priority: 3,
        difficulty: "moderate",
        estimatedMinutes: 45,
        status: "done",
        plannedOffset: -7,
        dueOffset: -7,
        completedOffset: -7,
      },
      {
        title: "Finish DBMS normalization notes",
        subject: "DBMS",
        priority: 4,
        difficulty: "moderate",
        estimatedMinutes: 50,
        status: "done",
        plannedOffset: -6,
        dueOffset: -6,
        completedOffset: -6,
      },
      {
        title: "Practice recursion problem set",
        subject: "DSA",
        priority: 3,
        difficulty: "hard",
        estimatedMinutes: 75,
        status: "done",
        plannedOffset: -4,
        dueOffset: -4,
        completedOffset: -4,
      },
      {
        title: "Prepare discrete math induction notes",
        subject: "Discrete Mathematics",
        priority: 2,
        difficulty: "easy",
        estimatedMinutes: 35,
        status: "done",
        plannedOffset: -3,
        dueOffset: -2,
        completedOffset: -3,
      },
      {
        title: "Revise SQL joins and subqueries",
        subject: "DBMS",
        priority: 4,
        difficulty: "moderate",
        estimatedMinutes: 60,
        status: "doing",
        plannedOffset: 0,
        dueOffset: 1,
      },
      {
        title: "Debug linked list assignment",
        subject: "DSA",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 75,
        status: "todo",
        plannedOffset: 0,
        dueOffset: 2,
      },
      {
        title: "Practice Java exception handling set",
        subject: "Java",
        priority: 3,
        difficulty: "moderate",
        estimatedMinutes: 50,
        status: "todo",
        plannedOffset: 1,
        dueOffset: 3,
      },
      {
        title: "Revise DBMS transactions",
        subject: "DBMS",
        priority: 5,
        difficulty: "hard",
        estimatedMinutes: 90,
        status: "todo",
        plannedOffset: 2,
        dueOffset: 3,
      },
      {
        title: "Solve graph traversal worksheet",
        subject: "DSA",
        priority: 3,
        difficulty: "hard",
        estimatedMinutes: 60,
        status: "todo",
        plannedOffset: 3,
        dueOffset: 4,
      },
      {
        title: "Discrete math quiz review",
        subject: "Discrete Mathematics",
        priority: 2,
        difficulty: "easy",
        estimatedMinutes: 30,
        status: "todo",
        plannedOffset: 4,
        dueOffset: 5,
      },
    ],
    sessions: [
      { subject: "Java", duration: 45, dayOffset: -7, hour: 8, task: "Finish Java collections revision" },
      { subject: "DBMS", duration: 60, dayOffset: -6, hour: 8, task: "Finish DBMS normalization notes" },
      { subject: "DSA", duration: 75, dayOffset: -4, hour: 9, task: "Practice recursion problem set" },
      { subject: "Discrete Mathematics", duration: 35, dayOffset: -3, hour: 8, task: "Prepare discrete math induction notes" },
      { subject: "DBMS", duration: 50, dayOffset: -2, hour: 8, task: "Revise SQL joins and subqueries" },
      { subject: "DSA", duration: 45, dayOffset: -1, hour: 7, task: "Debug linked list assignment" },
      { subject: "DBMS", duration: 55, dayOffset: 0, hour: 7, task: "Revise SQL joins and subqueries" },
    ],
    stats: {
      xp: 260,
      totalMinutes: 365,
      currentStreak: 4,
      bestStreak: 4,
    },
    badges: ["FIRST_FOCUS", "STREAK_3"],
  };
}

function createDivyaData() {
  return {
    email: "divya@gmail.com",
    fullName: "Divya Nair",
    shortName: "divya",
    fieldOfStudy: "Computer Science",
    semester: 4,
    preferredStudyTime: "evening",
    dailyStudyHours: 4,
    studyStyle: "discussion",
    avatarUrl: null,
    subjects: [
      { name: "Operating Systems", difficulty: "hard" },
      { name: "Computer Networks", difficulty: "hard" },
      { name: "DBMS", difficulty: "moderate" },
      { name: "Aptitude", difficulty: "easy" },
      { name: "DSA", difficulty: "hard" },
    ],
    tasks: [
      {
        title: "Refactor deadlock prevention notes",
        subject: "Operating Systems",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 70,
        status: "done",
        plannedOffset: -8,
        dueOffset: -8,
        completedOffset: -8,
      },
      {
        title: "Practice Dijkstra and MST questions",
        subject: "DSA",
        priority: 5,
        difficulty: "hard",
        estimatedMinutes: 90,
        status: "done",
        plannedOffset: -7,
        dueOffset: -6,
        completedOffset: -7,
      },
      {
        title: "DBMS query optimization revision",
        subject: "DBMS",
        priority: 4,
        difficulty: "moderate",
        estimatedMinutes: 50,
        status: "done",
        plannedOffset: -6,
        dueOffset: -5,
        completedOffset: -6,
      },
      {
        title: "Computer Networks protocol summary",
        subject: "Computer Networks",
        priority: 5,
        difficulty: "hard",
        estimatedMinutes: 75,
        status: "done",
        plannedOffset: -5,
        dueOffset: -4,
        completedOffset: -5,
      },
      {
        title: "Aptitude speed math set",
        subject: "Aptitude",
        priority: 3,
        difficulty: "easy",
        estimatedMinutes: 35,
        status: "done",
        plannedOffset: -4,
        dueOffset: -3,
        completedOffset: -4,
      },
      {
        title: "OS paging and segmentation recap",
        subject: "Operating Systems",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 70,
        status: "done",
        plannedOffset: -3,
        dueOffset: -2,
        completedOffset: -3,
      },
      {
        title: "CN transport layer case study",
        subject: "Computer Networks",
        priority: 4,
        difficulty: "moderate",
        estimatedMinutes: 60,
        status: "done",
        plannedOffset: -2,
        dueOffset: -1,
        completedOffset: -2,
      },
      {
        title: "Algorithms contest warm-up",
        subject: "DSA",
        priority: 5,
        difficulty: "hard",
        estimatedMinutes: 90,
        status: "doing",
        plannedOffset: 0,
        dueOffset: 1,
      },
      {
        title: "DBMS transaction isolation flashcards",
        subject: "DBMS",
        priority: 3,
        difficulty: "moderate",
        estimatedMinutes: 30,
        status: "todo",
        plannedOffset: 1,
        dueOffset: 2,
      },
      {
        title: "Aptitude mock test review",
        subject: "Aptitude",
        priority: 3,
        difficulty: "easy",
        estimatedMinutes: 40,
        status: "todo",
        plannedOffset: 2,
        dueOffset: 3,
      },
      {
        title: "Networks unit test revision",
        subject: "Computer Networks",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 75,
        status: "todo",
        plannedOffset: 3,
        dueOffset: 4,
      },
      {
        title: "OS viva preparation sheet",
        subject: "Operating Systems",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 75,
        status: "todo",
        plannedOffset: 4,
        dueOffset: 5,
      },
    ],
    sessions: [
      { subject: "Operating Systems", duration: 70, dayOffset: -8, hour: 19, task: "Refactor deadlock prevention notes" },
      { subject: "DSA", duration: 95, dayOffset: -7, hour: 19, task: "Practice Dijkstra and MST questions" },
      { subject: "DBMS", duration: 50, dayOffset: -6, hour: 19, task: "DBMS query optimization revision" },
      { subject: "Computer Networks", duration: 75, dayOffset: -5, hour: 20, task: "Computer Networks protocol summary" },
      { subject: "Aptitude", duration: 35, dayOffset: -4, hour: 18, task: "Aptitude speed math set" },
      { subject: "Operating Systems", duration: 70, dayOffset: -3, hour: 20, task: "OS paging and segmentation recap" },
      { subject: "Computer Networks", duration: 60, dayOffset: -2, hour: 20, task: "CN transport layer case study" },
      { subject: "DSA", duration: 90, dayOffset: -1, hour: 19, task: "Algorithms contest warm-up" },
      { subject: "DSA", duration: 90, dayOffset: 0, hour: 19, task: "Algorithms contest warm-up" },
    ],
    stats: {
      xp: 520,
      totalMinutes: 635,
      currentStreak: 6,
      bestStreak: 6,
    },
    badges: [
      "FIRST_FOCUS",
      "FIRST_TASK",
      "STREAK_3",
      "WEEKLY_PLANNER",
    ],
  };
}

function createPoojaData() {
  return {
    email: "pooja@gmail.com",
    fullName: "Pooja Sharma",
    shortName: "pooja",
    fieldOfStudy: "Computer Science",
    semester: 3,
    preferredStudyTime: "afternoon",
    dailyStudyHours: 3,
    studyStyle: "silent",
    avatarUrl: null,
    subjects: [
      { name: "DBMS", difficulty: "moderate" },
      { name: "Operating Systems", difficulty: "hard" },
      { name: "Python Programming", difficulty: "easy" },
    ],
    tasks: [
      {
        title: "Complete Python lab notebook",
        subject: "Python Programming",
        priority: 2,
        difficulty: "easy",
        estimatedMinutes: 35,
        status: "done",
        plannedOffset: -4,
        dueOffset: -4,
        completedOffset: -4,
      },
      {
        title: "DBMS ER diagram practice",
        subject: "DBMS",
        priority: 3,
        difficulty: "moderate",
        estimatedMinutes: 45,
        status: "todo",
        plannedOffset: 1,
        dueOffset: 2,
      },
      {
        title: "OS memory management revision",
        subject: "Operating Systems",
        priority: 4,
        difficulty: "hard",
        estimatedMinutes: 60,
        status: "doing",
        plannedOffset: 2,
        dueOffset: 3,
      },
    ],
    sessions: [
      { subject: "Python Programming", duration: 35, dayOffset: -4, hour: 14, task: "Complete Python lab notebook" },
      { subject: "DBMS", duration: 40, dayOffset: -1, hour: 15 },
      { subject: "Operating Systems", duration: 55, dayOffset: 0, hour: 14 },
    ],
    stats: {
      xp: 165,
      totalMinutes: 130,
      currentStreak: 1,
      bestStreak: 2,
    },
    badges: ["FIRST_FOCUS", "FIRST_TASK"],
  };
}

async function tableHasColumn(client, tableName, columnName) {
  const result = await client.query(
    `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = $1
          AND column_name = $2
      ) AS exists
    `,
    [tableName, columnName],
  );
  return Boolean(result.rows[0]?.exists);
}

async function run() {
  await loadEnvFileIfPresent();

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to seed demo data.");
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes("localhost")
      ? false
      : { rejectUnauthorized: false },
  });

  await client.connect();

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const demoUsers = [createSwatiData(), createDivyaData(), createPoojaData()];
  const emails = demoUsers.map((user) => user.email);

  const authRes = await client.query(
    `
      SELECT id::text, email
      FROM auth.users
      WHERE email = ANY($1::text[])
    `,
    [emails],
  );

  const authByEmail = new Map(authRes.rows.map((row) => [row.email, row.id]));
  const missing = emails.filter((email) => !authByEmail.has(email));
  if (missing.length > 0) {
    throw new Error(
      `Missing auth users for: ${missing.join(", ")}. Sign into those accounts once before seeding.`,
    );
  }

  const demoUserIds = demoUsers.map((user) => authByEmail.get(user.email));
  const peerRequestsHasLegacyRequesterId = await tableHasColumn(client, "peer_requests", "requester_id");
  const peerMatchesHasLegacyRequesterId = await tableHasColumn(client, "peer_matches", "requester_id");
  const peerMatchesHasLegacyMatchedUserId = await tableHasColumn(client, "peer_matches", "matched_user_id");
  const peerSessionsHasTopic = await tableHasColumn(client, "peer_sessions", "topic");

  try {
    await client.query("BEGIN");

    await client.query(
      `
        DELETE FROM public.peer_messages
        WHERE match_id IN (
          SELECT id
          FROM public.peer_matches
          WHERE user_a = ANY($1::uuid[])
             OR user_b = ANY($1::uuid[])
        )
      `,
      [demoUserIds],
    );
    await client.query(
      `
        DELETE FROM public.peer_sessions
        WHERE match_id IN (
          SELECT id
          FROM public.peer_matches
          WHERE user_a = ANY($1::uuid[])
             OR user_b = ANY($1::uuid[])
        )
      `,
      [demoUserIds],
    );
    await client.query(
      `
        DELETE FROM public.peer_matches
        WHERE user_a = ANY($1::uuid[])
           OR user_b = ANY($1::uuid[])
      `,
      [demoUserIds],
    );
    await client.query(
      `
        DELETE FROM public.peer_requests
        WHERE from_user = ANY($1::uuid[])
           OR to_user = ANY($1::uuid[])
      `,
      [demoUserIds],
    );
    await client.query(`DELETE FROM public.user_badges WHERE user_id = ANY($1::uuid[])`, [demoUserIds]);
    await client.query(`DELETE FROM public.user_xp_events WHERE user_id = ANY($1::uuid[])`, [demoUserIds]);
    await client.query(`DELETE FROM public.study_sessions WHERE user_id = ANY($1::uuid[])`, [demoUserIds]);
    await client.query(`DELETE FROM public.tasks WHERE user_id = ANY($1::uuid[])`, [demoUserIds]);
    await client.query(`DELETE FROM public.subjects WHERE user_id = ANY($1::uuid[])`, [demoUserIds]);

    const subjectIdsByUser = new Map();
    const taskIdsByUser = new Map();

    for (const user of demoUsers) {
      const userId = authByEmail.get(user.email);
      const xp = user.stats.xp;
      const level = levelFromXp(xp);

      await client.query(
        `
          INSERT INTO public.profiles (
            id,
            email,
            name,
            full_name,
            role,
            onboarding_completed,
            field_of_study,
            semester,
            preferred_study_time,
            daily_study_hours,
            study_style,
            energy_info_seen,
            is_profile_public,
            show_stats_public,
            show_badges_public,
            avatar_url,
            created_at,
            updated_at
          )
          VALUES (
            $1::uuid,
            $2,
            $3,
            $4,
            'student',
            TRUE,
            $5,
            $6,
            $7,
            $8,
            $9,
            TRUE,
            TRUE,
            TRUE,
            TRUE,
            $10,
            NOW(),
            NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            email = EXCLUDED.email,
            name = EXCLUDED.name,
            full_name = EXCLUDED.full_name,
            role = 'student',
            onboarding_completed = TRUE,
            field_of_study = EXCLUDED.field_of_study,
            semester = EXCLUDED.semester,
            preferred_study_time = EXCLUDED.preferred_study_time,
            daily_study_hours = EXCLUDED.daily_study_hours,
            study_style = EXCLUDED.study_style,
            energy_info_seen = TRUE,
            is_profile_public = TRUE,
            show_stats_public = TRUE,
            show_badges_public = TRUE,
            avatar_url = EXCLUDED.avatar_url,
            updated_at = NOW()
        `,
        [
          userId,
          user.email,
          user.shortName,
          user.fullName,
          user.fieldOfStudy,
          user.semester,
          user.preferredStudyTime,
          user.dailyStudyHours,
          user.studyStyle,
          user.avatarUrl,
        ],
      );

      await client.query(
        `
          INSERT INTO public.user_stats (
            user_id,
            xp,
            level,
            total_minutes,
            current_streak,
            best_streak,
            updated_at
          )
          VALUES ($1::uuid, $2::int, $3::int, $4::int, $5::int, $6::int, NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            xp = EXCLUDED.xp,
            level = EXCLUDED.level,
            total_minutes = EXCLUDED.total_minutes,
            current_streak = EXCLUDED.current_streak,
            best_streak = EXCLUDED.best_streak,
            updated_at = NOW()
        `,
        [
          userId,
          xp,
          level,
          user.stats.totalMinutes,
          user.stats.currentStreak,
          user.stats.bestStreak,
        ],
      );

      const subjectIdMap = new Map();
      for (const subject of user.subjects) {
        const subjectId = uuid();
        subjectIdMap.set(subject.name, subjectId);
        await client.query(
          `
            INSERT INTO public.subjects (id, user_id, name, difficulty, created_at)
            VALUES ($1::uuid, $2::uuid, $3, $4, NOW())
          `,
          [subjectId, userId, subject.name, subject.difficulty],
        );
      }
      subjectIdsByUser.set(user.email, subjectIdMap);

      const taskIdMap = new Map();
      for (let index = 0; index < user.tasks.length; index += 1) {
        const task = user.tasks[index];
        const taskId = uuid();
        taskIdMap.set(task.title, taskId);
        const plannedFor =
          task.plannedOffset == null ? null : toDateKey(addDays(today, task.plannedOffset));
        const dueDate = task.dueOffset == null ? null : toDateKey(addDays(today, task.dueOffset));
        const completedAt =
          task.completedOffset == null
            ? null
            : atUtc(addDays(today, task.completedOffset), user.preferredStudyTime === "evening" ? 20 : 9, 15)
                .toISOString();

        await client.query(
          `
            INSERT INTO public.tasks (
              id,
              user_id,
              subject_id,
              title,
              status,
              priority,
              difficulty,
              estimated_minutes,
              due_date,
              planned_for,
              order_in_day,
              completed_at,
              created_at,
              updated_at
            )
            VALUES (
              $1::uuid,
              $2::uuid,
              $3::uuid,
              $4,
              $5,
              $6::int,
              $7,
              $8::int,
              $9::date,
              $10::date,
              $11::int,
              $12::timestamptz,
              NOW() - (($13::int + 1) * interval '1 day'),
              NOW()
            )
          `,
          [
            taskId,
            userId,
            subjectIdMap.get(task.subject),
            task.title,
            task.status,
            task.priority,
            task.difficulty,
            task.estimatedMinutes,
            dueDate,
            plannedFor,
            plannedFor ? index + 1 : null,
            completedAt,
            index,
          ],
        );
      }
      taskIdsByUser.set(user.email, taskIdMap);

      for (const session of user.sessions) {
        const startedAt = atUtc(addDays(today, session.dayOffset), session.hour, 0);
        const endedAt = new Date(startedAt.getTime() + session.duration * 60_000);
        const subjectId = subjectIdMap.get(session.subject) ?? null;
        const taskId = session.task ? taskIdMap.get(session.task) ?? null : null;

        await client.query(
          `
            INSERT INTO public.study_sessions (
              id,
              user_id,
              subject_id,
              task_id,
              duration_minutes,
              started_at,
              ended_at,
              difficulty,
              created_at,
              updated_at
            )
            VALUES (
              $1::uuid,
              $2::uuid,
              $3::uuid,
              $4::uuid,
              $5::int,
              $6::timestamptz,
              $7::timestamptz,
              $8,
              NOW(),
              NOW()
            )
          `,
          [
            uuid(),
            userId,
            subjectId,
            taskId,
            session.duration,
            startedAt.toISOString(),
            endedAt.toISOString(),
            session.duration >= 50 ? "hard" : "moderate",
          ],
        );
      }

      for (const badgeCode of user.badges) {
        await client.query(
          `
            INSERT INTO public.user_badges (user_id, badge_id, earned_at)
            SELECT $1::uuid, b.id, NOW() - interval '2 days'
            FROM public.badges b
            WHERE b.code = $2
            ON CONFLICT (user_id, badge_id) DO NOTHING
          `,
          [userId, badgeCode],
        );
      }

      await client.query(
        `
          INSERT INTO public.user_xp_events (
            user_id,
            event_type,
            event_ref,
            event_date,
            metadata,
            created_at
          )
          VALUES
            ($1::uuid, 'seed_profile', $2, CURRENT_DATE - 6, jsonb_build_object('seed', true), NOW() - interval '6 days'),
            ($1::uuid, 'seed_momentum', $3, CURRENT_DATE - 2, jsonb_build_object('seed', true), NOW() - interval '2 days'),
            ($1::uuid, 'seed_today', $4, CURRENT_DATE, jsonb_build_object('seed', true), NOW())
          ON CONFLICT (user_id, event_type, event_ref) DO NOTHING
        `,
        [userId, `${user.shortName}-profile`, `${user.shortName}-momentum`, `${user.shortName}-today`],
      );
    }

    const swatiId = authByEmail.get("swati@gmail.com");
    const divyaId = authByEmail.get("divya@gmail.com");
    const poojaId = authByEmail.get("pooja@gmail.com");

    const acceptedRequestId = uuid();
    const pendingRequestId = uuid();
    const matchOneId = uuid();
    const matchTwoId = uuid();

    await client.query(
      peerRequestsHasLegacyRequesterId
        ? `
            INSERT INTO public.peer_requests (
              id,
              from_user,
              to_user,
              requester_id,
              message,
              status,
              created_at,
              updated_at
            )
            VALUES
              ($1::uuid, $2::uuid, $3::uuid, $2::uuid, $4, 'accepted', NOW() - interval '3 days', NOW() - interval '3 days'),
              ($5::uuid, $6::uuid, $7::uuid, $6::uuid, $8, 'pending', NOW() - interval '12 hours', NOW() - interval '12 hours')
          `
        : `
            INSERT INTO public.peer_requests (
              id,
              from_user,
              to_user,
              message,
              status,
              created_at,
              updated_at
            )
            VALUES
              ($1::uuid, $2::uuid, $3::uuid, $4, 'accepted', NOW() - interval '3 days', NOW() - interval '3 days'),
              ($5::uuid, $6::uuid, $7::uuid, $8, 'pending', NOW() - interval '12 hours', NOW() - interval '12 hours')
          `,
      [
        acceptedRequestId,
        swatiId,
        divyaId,
        "Can we do a quick DBMS revision sprint before Thursday?",
        pendingRequestId,
        poojaId,
        swatiId,
        "Need help with OS memory management examples.",
      ],
    );

    await client.query(
      peerMatchesHasLegacyRequesterId && peerMatchesHasLegacyMatchedUserId
        ? `
            INSERT INTO public.peer_matches (
              id,
              user_a,
              user_b,
              requester_id,
              matched_user_id,
              status,
              created_at
            )
            VALUES
              ($1::uuid, $2::uuid, $3::uuid, $2::uuid, $3::uuid, 'active', NOW() - interval '3 days'),
              ($4::uuid, $3::uuid, $5::uuid, $3::uuid, $5::uuid, 'active', NOW() - interval '2 days')
          `
        : `
            INSERT INTO public.peer_matches (
              id,
              user_a,
              user_b,
              status,
              created_at
            )
            VALUES
              ($1::uuid, $2::uuid, $3::uuid, 'active', NOW() - interval '3 days'),
              ($4::uuid, $3::uuid, $5::uuid, 'active', NOW() - interval '2 days')
          `,
      [matchOneId, swatiId, divyaId, matchTwoId, poojaId],
    );

    await client.query(
      peerSessionsHasTopic
        ? `
            INSERT INTO public.peer_sessions (
              id,
              match_id,
              topic,
              scheduled_at,
              duration_minutes,
              status,
              created_at
            )
            VALUES
              ($1::uuid, $2::uuid, $3, $4::timestamptz, 50, 'scheduled', NOW() - interval '1 day'),
              ($5::uuid, $2::uuid, $6, $7::timestamptz, 35, 'completed', NOW() - interval '4 days'),
              ($8::uuid, $9::uuid, $10, $11::timestamptz, 50, 'scheduled', NOW() - interval '1 day'),
              ($12::uuid, $9::uuid, $13, $14::timestamptz, 45, 'completed', NOW() - interval '5 days')
          `
        : `
            INSERT INTO public.peer_sessions (
              id,
              match_id,
              scheduled_at,
              duration_minutes,
              status,
              created_at
            )
            VALUES
              ($1::uuid, $2::uuid, $4::timestamptz, 50, 'scheduled', NOW() - interval '1 day'),
              ($5::uuid, $2::uuid, $7::timestamptz, 35, 'completed', NOW() - interval '4 days'),
              ($8::uuid, $9::uuid, $11::timestamptz, 50, 'scheduled', NOW() - interval '1 day'),
              ($12::uuid, $9::uuid, $14::timestamptz, 45, 'completed', NOW() - interval '5 days')
          `,
      [
        uuid(),
        matchOneId,
        "DBMS normalization + joins",
        atUtc(addDays(today, 1), 17, 30).toISOString(),
        uuid(),
        "DSA recursion doubt clearing",
        atUtc(addDays(today, -4), 18, 0).toISOString(),
        uuid(),
        matchTwoId,
        "Operating Systems memory walkthrough",
        atUtc(addDays(today, 2), 16, 30).toISOString(),
        uuid(),
        "Computer Networks protocol recap",
        atUtc(addDays(today, -5), 17, 0).toISOString(),
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }

  console.log("Demo data seeded for swati, divya, and pooja.");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
