import { dbQuery, withDbTransaction } from "@/lib/db";

type PeerProfileRow = {
  id: string;
  full_name: string | null;
  name: string | null;
  email: string | null;
  semester: number | null;
  preferred_study_time: string | null;
  daily_study_hours: number | null;
  study_style: string | null;
  field_of_study: string | null;
};

type SubjectRow = {
  user_id: string;
  normalized_name: string;
  name: string;
};

const schemaColumnCache = new Map<string, boolean>();

async function tableHasColumn(tableName: string, columnName: string): Promise<boolean> {
  const cacheKey = `${tableName}.${columnName}`;
  const cached = schemaColumnCache.get(cacheKey);
  if (cached != null) {
    return cached;
  }

  const result = await dbQuery<{ exists: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = $1
          AND column_name = $2
      ) AS "exists"
    `,
    [tableName, columnName],
  );

  const exists = Boolean(result.rows[0]?.exists);
  schemaColumnCache.set(cacheKey, exists);
  return exists;
}

function displayName(profile: {
  full_name: string | null;
  name: string | null;
  email: string | null;
}): string {
  return (
    profile.full_name?.trim() ||
    profile.name?.trim() ||
    profile.email?.split("@")[0] ||
    "Student"
  );
}

function normalizeTime(value: string | null): "morning" | "afternoon" | "evening" | null {
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (normalized === "morning" || normalized === "afternoon" || normalized === "evening") {
    return normalized;
  }
  return null;
}

function normalizeStudyStyle(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

function overlapCount(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const value of a) {
    if (b.has(value)) {
      count += 1;
    }
  }
  return count;
}

function scoreCandidate(
  current: PeerProfileRow,
  candidate: PeerProfileRow,
  currentSubjects: Set<string>,
  candidateSubjects: Set<string>,
) {
  let score = 0;
  const reasons: string[] = [];

  if (current.semester != null && candidate.semester != null) {
    const diff = Math.abs(current.semester - candidate.semester);
    if (diff === 0) {
      score += 30;
      reasons.push("Same semester");
    } else if (diff === 1) {
      score += 15;
      reasons.push("Adjacent semester");
    }
  }

  const shared = overlapCount(currentSubjects, candidateSubjects);
  if (shared > 0) {
    score += shared * 10;
    reasons.push(`${shared} subject${shared > 1 ? "s" : ""} in common`);
  }

  const currentTime = normalizeTime(current.preferred_study_time);
  const candidateTime = normalizeTime(candidate.preferred_study_time);
  if (currentTime && candidateTime && currentTime === candidateTime) {
    score += 20;
    reasons.push(`Both prefer ${currentTime}`);
  }

  const currentStyle = normalizeStudyStyle(current.study_style);
  const candidateStyle = normalizeStudyStyle(candidate.study_style);
  if (currentStyle && candidateStyle && currentStyle === candidateStyle) {
    score += 20;
    reasons.push(`Both use ${currentStyle} style`);
  }

  const currentHours = current.daily_study_hours ?? null;
  const candidateHours = candidate.daily_study_hours ?? null;
  if (currentHours != null && candidateHours != null) {
    const diff = Math.abs(currentHours - candidateHours);
    if (diff <= 1) {
      score += 10;
      reasons.push("Similar daily study hours");
    } else if (diff === 2) {
      score += 5;
      reasons.push("Study hours are reasonably close");
    }
  }

  return { score, reasons };
}

export async function getBestPeerMatches(userId: string) {
  const [currentRes, allProfilesRes] = await Promise.all([
    dbQuery<PeerProfileRow>(
      `
        SELECT
          id::text,
          full_name,
          name,
          email,
          semester,
          preferred_study_time,
          daily_study_hours,
          study_style,
          field_of_study
        FROM profiles
        WHERE id = $1::uuid
        LIMIT 1
      `,
      [userId],
    ),
    dbQuery<PeerProfileRow>(
      `
        SELECT
          id::text,
          full_name,
          name,
          email,
          semester,
          preferred_study_time,
          daily_study_hours,
          study_style,
          field_of_study
        FROM profiles
        WHERE id <> $1::uuid
        ORDER BY created_at DESC
        LIMIT 500
      `,
      [userId],
    ),
  ]);

  const current = currentRes.rows[0];
  if (!current) {
    throw new Error("Profile not found.");
  }

  const candidateIds = allProfilesRes.rows.map((row) => row.id);
  const allUserIds = [userId, ...candidateIds];

  const subjectsRes = await dbQuery<SubjectRow>(
    `
      SELECT
        user_id::text,
        LOWER(TRIM(name)) AS normalized_name,
        name
      FROM subjects
      WHERE user_id = ANY($1::uuid[])
    `,
    [allUserIds],
  );

  const subjectMap = new Map<string, Set<string>>();
  const subjectLabelMap = new Map<string, Map<string, string>>();
  for (const row of subjectsRes.rows) {
    const set = subjectMap.get(row.user_id) ?? new Set<string>();
    if (row.normalized_name) {
      set.add(row.normalized_name);
    }
    subjectMap.set(row.user_id, set);

    const labels = subjectLabelMap.get(row.user_id) ?? new Map<string, string>();
    if (row.normalized_name && row.name?.trim()) {
      labels.set(row.normalized_name, row.name.trim());
    }
    subjectLabelMap.set(row.user_id, labels);
  }

  const currentSubjects = subjectMap.get(userId) ?? new Set<string>();
  const currentLabels = subjectLabelMap.get(userId) ?? new Map<string, string>();

  const [activeMatchesRes, outgoingPendingRes, incomingPendingRes] = await Promise.all([
    dbQuery<{ other_id: string }>(
      `
        SELECT CASE WHEN user_a = $1::uuid THEN user_b::text ELSE user_a::text END AS other_id
        FROM peer_matches
        WHERE (user_a = $1::uuid OR user_b = $1::uuid)
          AND status = 'active'
      `,
      [userId],
    ),
    dbQuery<{ other_id: string }>(
      `
        SELECT to_user::text AS other_id
        FROM peer_requests
        WHERE from_user = $1::uuid
          AND status = 'pending'
      `,
      [userId],
    ),
    dbQuery<{ other_id: string }>(
      `
        SELECT from_user::text AS other_id
        FROM peer_requests
        WHERE to_user = $1::uuid
          AND status = 'pending'
      `,
      [userId],
    ),
  ]);

  const activeMatches = new Set(activeMatchesRes.rows.map((row) => row.other_id));
  const outgoingPending = new Set(outgoingPendingRes.rows.map((row) => row.other_id));
  const incomingPending = new Set(incomingPendingRes.rows.map((row) => row.other_id));

  const candidates = allProfilesRes.rows
    .map((candidate) => {
      const candidateSubjects = subjectMap.get(candidate.id) ?? new Set<string>();
      const candidateLabels = subjectLabelMap.get(candidate.id) ?? new Map<string, string>();
      const { score, reasons } = scoreCandidate(
        current,
        candidate,
        currentSubjects,
        candidateSubjects,
      );
      const sharedSubjects = [...currentSubjects].filter((subject) => candidateSubjects.has(subject));
      const sharedSubjectLabels = sharedSubjects
        .slice(0, 3)
        .map((subject) => currentLabels.get(subject) ?? candidateLabels.get(subject) ?? subject);

      let relationship_status: "available" | "pending_outgoing" | "pending_incoming" | "matched" =
        "available";
      if (activeMatches.has(candidate.id)) {
        relationship_status = "matched";
      } else if (outgoingPending.has(candidate.id)) {
        relationship_status = "pending_outgoing";
      } else if (incomingPending.has(candidate.id)) {
        relationship_status = "pending_incoming";
      }

      return {
        id: candidate.id,
        full_name: displayName(candidate),
        email: candidate.email ?? "",
        semester: candidate.semester,
        preferred_study_time: normalizeTime(candidate.preferred_study_time),
        daily_study_hours: candidate.daily_study_hours ?? 3,
        study_style: normalizeStudyStyle(candidate.study_style),
        field_of_study: candidate.field_of_study,
        match_score: score,
        relationship_status,
        why_matched:
          reasons.length > 0 ? reasons : ["Similar academic profile and availability"],
        shared_subjects: sharedSubjectLabels,
        session_intents:
          sharedSubjectLabels.length > 0
            ? sharedSubjectLabels.map((subject) => `Review ${subject}`)
            : ["Doubt clearing", "Weekly accountability"],
        compatibility_note:
          sharedSubjectLabels.length > 0
            ? `Strong overlap in ${sharedSubjectLabels.join(", ")}.`
            : "A useful match for accountability and pacing support.",
      };
    })
    .sort((a, b) => {
      if (b.match_score !== a.match_score) {
        return b.match_score - a.match_score;
      }
      const aSemester = a.semester ?? 999;
      const bSemester = b.semester ?? 999;
      return aSemester - bSemester;
    })
    .slice(0, 20);

  return { candidates };
}

async function findExistingActiveMatch(userA: string, userB: string) {
  const result = await dbQuery<{ id: string; status: string }>(
    `
      SELECT id::text, status
      FROM peer_matches
      WHERE ((user_a = $1::uuid AND user_b = $2::uuid) OR (user_a = $2::uuid AND user_b = $1::uuid))
        AND status = 'active'
      LIMIT 1
    `,
    [userA, userB],
  );
  return result.rows[0] ?? null;
}

export async function sendPeerRequest(
  fromUserId: string,
  toUserId: string,
  message?: string,
) {
  if (fromUserId === toUserId) {
    throw new Error("You cannot send a request to yourself.");
  }

  const existingMatch = await findExistingActiveMatch(fromUserId, toUserId);
  if (existingMatch) {
    return {
      status: "already_matched",
      match_id: existingMatch.id,
      message: "You already have an active match with this user.",
    };
  }

  const duplicatePending = await dbQuery<{ id: string }>(
    `
      SELECT id::text
      FROM peer_requests
      WHERE from_user = $1::uuid
        AND to_user = $2::uuid
        AND status = 'pending'
      LIMIT 1
    `,
    [fromUserId, toUserId],
  );

  if (duplicatePending.rows[0]) {
    return {
      status: "already_pending",
      request_id: duplicatePending.rows[0].id,
      message: "Request already pending.",
    };
  }

  const reversePending = await dbQuery<{ id: string }>(
    `
      SELECT id::text
      FROM peer_requests
      WHERE from_user = $1::uuid
        AND to_user = $2::uuid
        AND status = 'pending'
      LIMIT 1
    `,
    [toUserId, fromUserId],
  );

  if (reversePending.rows[0]) {
    return {
      status: "incoming_pending",
      request_id: reversePending.rows[0].id,
      message: "This user already sent you a request. Check incoming requests.",
    };
  }

  const hasLegacyRequesterId = await tableHasColumn("peer_requests", "requester_id");
  const inserted = await dbQuery<{ id: string }>(
    hasLegacyRequesterId
      ? `
          INSERT INTO peer_requests (
            from_user,
            to_user,
            requester_id,
            message,
            status,
            created_at,
            updated_at
          )
          VALUES ($1::uuid, $2::uuid, $1::uuid, $3, 'pending', NOW(), NOW())
          RETURNING id::text
        `
      : `
          INSERT INTO peer_requests (from_user, to_user, message, status, created_at, updated_at)
          VALUES ($1::uuid, $2::uuid, $3, 'pending', NOW(), NOW())
          RETURNING id::text
        `,
    [fromUserId, toUserId, message?.trim() || null],
  );

  return {
    status: "sent",
    request_id: inserted.rows[0]?.id,
    message: "Request sent.",
  };
}

export async function getIncomingPeerRequests(userId: string) {
  const result = await dbQuery<{
    id: string;
    from_user: string;
    message: string | null;
    created_at: string;
    sender_name: string | null;
    sender_full_name: string | null;
    sender_email: string | null;
    sender_semester: number | null;
    sender_preferred_study_time: string | null;
    sender_daily_study_hours: number | null;
    sender_study_style: string | null;
  }>(
    `
      SELECT
        r.id::text,
        r.from_user::text,
        r.message,
        r.created_at::text,
        p.name AS sender_name,
        p.full_name AS sender_full_name,
        p.email AS sender_email,
        p.semester AS sender_semester,
        p.preferred_study_time AS sender_preferred_study_time,
        p.daily_study_hours AS sender_daily_study_hours,
        p.study_style AS sender_study_style
      FROM peer_requests r
      JOIN profiles p ON p.id = r.from_user
      WHERE r.to_user = $1::uuid
        AND r.status = 'pending'
      ORDER BY r.created_at DESC
    `,
    [userId],
  );

  return {
    requests: result.rows.map((row) => ({
      id: row.id,
      from_user: row.from_user,
      message: row.message,
      created_at: row.created_at,
      sender: {
        id: row.from_user,
        full_name: displayName({
          full_name: row.sender_full_name,
          name: row.sender_name,
          email: row.sender_email,
        }),
        email: row.sender_email ?? "",
        semester: row.sender_semester,
        preferred_study_time: normalizeTime(row.sender_preferred_study_time),
        daily_study_hours: row.sender_daily_study_hours ?? 3,
        study_style: normalizeStudyStyle(row.sender_study_style),
      },
    })),
  };
}

export async function respondToPeerRequest(
  userId: string,
  requestId: string,
  action: "accept" | "decline",
) {
  return withDbTransaction(async (client) => {
    const reqRes = await client.query<{
      id: string;
      from_user: string;
      to_user: string;
      status: string;
    }>(
      `
        SELECT
          id::text,
          from_user::text,
          to_user::text,
          status
        FROM peer_requests
        WHERE id = $1::uuid
        LIMIT 1
        FOR UPDATE
      `,
      [requestId],
    );

    const request = reqRes.rows[0];
    if (!request) {
      throw new Error("Request not found.");
    }

    if (request.to_user !== userId) {
      throw new Error("Only the receiver can respond to this request.");
    }

    if (request.status !== "pending") {
      return {
        status: request.status,
        message: "Request already processed.",
      };
    }

    const nextStatus = action === "accept" ? "accepted" : "declined";
    await client.query(
      `
        UPDATE peer_requests
        SET status = $1, updated_at = NOW()
        WHERE id = $2::uuid
      `,
      [nextStatus, requestId],
    );

    if (action === "decline") {
      return {
        status: "declined",
        message: "Request declined.",
      };
    }

    const existingMatchRes = await client.query<{ id: string }>(
      `
        SELECT id::text
        FROM peer_matches
        WHERE ((user_a = $1::uuid AND user_b = $2::uuid) OR (user_a = $2::uuid AND user_b = $1::uuid))
          AND status = 'active'
        LIMIT 1
      `,
      [request.from_user, request.to_user],
    );

    let matchId = existingMatchRes.rows[0]?.id;
    if (!matchId) {
      const [hasLegacyRequesterId, hasLegacyMatchedUserId] = await Promise.all([
        client.query<{ exists: boolean }>(
          `
            SELECT EXISTS (
              SELECT 1
              FROM information_schema.columns
              WHERE table_schema = 'public'
                AND table_name = 'peer_matches'
                AND column_name = 'requester_id'
            ) AS "exists"
          `,
        ),
        client.query<{ exists: boolean }>(
          `
            SELECT EXISTS (
              SELECT 1
              FROM information_schema.columns
              WHERE table_schema = 'public'
                AND table_name = 'peer_matches'
                AND column_name = 'matched_user_id'
            ) AS "exists"
          `,
        ),
      ]);

      const includeLegacyRequester = Boolean(hasLegacyRequesterId.rows[0]?.exists);
      const includeLegacyMatchedUser = Boolean(hasLegacyMatchedUserId.rows[0]?.exists);

      const insertedMatchRes = await client.query<{ id: string }>(
        includeLegacyRequester && includeLegacyMatchedUser
          ? `
              INSERT INTO peer_matches (
                user_a,
                user_b,
                requester_id,
                matched_user_id,
                status,
                created_at
              )
              VALUES ($1::uuid, $2::uuid, $1::uuid, $2::uuid, 'active', NOW())
              RETURNING id::text
            `
          : `
              INSERT INTO peer_matches (user_a, user_b, status, created_at)
              VALUES ($1::uuid, $2::uuid, 'active', NOW())
              RETURNING id::text
            `,
        [request.from_user, request.to_user],
      );
      matchId = insertedMatchRes.rows[0]?.id;
    }

    return {
      status: "accepted",
      match_id: matchId,
      message: "Request accepted and match created.",
    };
  });
}

export async function getMyPeerMatches(userId: string) {
  const matchesRes = await dbQuery<{
    id: string;
    user_a: string;
    user_b: string;
    status: string;
    created_at: string;
  }>(
    `
      SELECT
        id::text,
        user_a::text,
        user_b::text,
        status,
        created_at::text
      FROM peer_matches
      WHERE (user_a = $1::uuid OR user_b = $1::uuid)
        AND status = 'active'
      ORDER BY created_at DESC
    `,
    [userId],
  );

  const peerIds = matchesRes.rows.map((row) => (row.user_a === userId ? row.user_b : row.user_a));
  if (peerIds.length === 0) {
    return { matches: [] as Array<Record<string, unknown>> };
  }

  const [profilesRes, subjectsRes] = await Promise.all([
    dbQuery<PeerProfileRow>(
      `
        SELECT
          id::text,
          full_name,
          name,
          email,
          semester,
          preferred_study_time,
          daily_study_hours,
          study_style,
          field_of_study
        FROM profiles
        WHERE id = ANY($1::uuid[])
      `,
      [peerIds],
    ),
    dbQuery<SubjectRow>(
      `
        SELECT
          user_id::text,
          LOWER(TRIM(name)) AS normalized_name,
          name
        FROM subjects
        WHERE user_id = ANY($1::uuid[])
      `,
      [[userId, ...peerIds]],
    ),
  ]);

  const profileMap = new Map(profilesRes.rows.map((row) => [row.id, row]));
  const subjectMap = new Map<string, Set<string>>();
  const subjectLabels = new Map<string, Map<string, string>>();
  for (const row of subjectsRes.rows) {
    const values = subjectMap.get(row.user_id) ?? new Set<string>();
    values.add(row.normalized_name);
    subjectMap.set(row.user_id, values);

    const labels = subjectLabels.get(row.user_id) ?? new Map<string, string>();
    labels.set(row.normalized_name, row.name);
    subjectLabels.set(row.user_id, labels);
  }
  const currentSubjects = subjectMap.get(userId) ?? new Set<string>();

  return {
    matches: matchesRes.rows.map((row) => {
      const peerId = row.user_a === userId ? row.user_b : row.user_a;
      const peer = profileMap.get(peerId);
      const peerSubjects = subjectMap.get(peerId) ?? new Set<string>();
      const peerLabels = subjectLabels.get(peerId) ?? new Map<string, string>();
      const sharedSubjects = [...currentSubjects]
        .filter((subject) => peerSubjects.has(subject))
        .slice(0, 3)
        .map((subject) => peerLabels.get(subject) ?? subject);

      return {
        id: row.id,
        status: row.status,
        created_at: row.created_at,
        shared_subjects: sharedSubjects,
        peer: {
          id: peerId,
          full_name: peer ? displayName(peer) : "Student",
          email: peer?.email ?? "",
          semester: peer?.semester ?? null,
          preferred_study_time: normalizeTime(peer?.preferred_study_time ?? null),
          daily_study_hours: peer?.daily_study_hours ?? 3,
          study_style: normalizeStudyStyle(peer?.study_style ?? null),
          field_of_study: peer?.field_of_study ?? null,
        },
      };
    }),
  };
}

async function assertMatchParticipant(userId: string, matchId: string) {
  const matchRes = await dbQuery<{ id: string }>(
    `
      SELECT id::text
      FROM peer_matches
      WHERE id = $1::uuid
        AND (user_a = $2::uuid OR user_b = $2::uuid)
      LIMIT 1
    `,
    [matchId, userId],
  );

  if (!matchRes.rows[0]) {
    throw new Error("You are not a participant in this match.");
  }
}

export async function schedulePeerSession(
  userId: string,
  input: {
    match_id: string;
    scheduled_at: string;
    duration_minutes: number;
    topic?: string | null;
  },
) {
  await assertMatchParticipant(userId, input.match_id);

  const result = await dbQuery<{
    id: string;
    match_id: string;
    topic: string | null;
    scheduled_at: string;
    duration_minutes: number;
    status: string;
    created_at: string;
  }>(
    `
      INSERT INTO peer_sessions (match_id, topic, scheduled_at, duration_minutes, status, created_at)
      VALUES ($1::uuid, $2, $3::timestamptz, $4, 'scheduled', NOW())
      RETURNING
        id::text,
        match_id::text,
        topic,
        scheduled_at::text,
        duration_minutes,
        status,
        created_at::text
    `,
    [
      input.match_id,
      input.topic?.trim() || null,
      input.scheduled_at,
      Math.max(15, Math.min(180, input.duration_minutes)),
    ],
  );

  return { session: result.rows[0] };
}

export async function getUpcomingPeerSessions(userId: string, matchId?: string) {
  if (matchId) {
    await assertMatchParticipant(userId, matchId);
  }

  if (matchId) {
    const result = await dbQuery<{
      id: string;
      match_id: string;
      topic: string | null;
      scheduled_at: string;
      duration_minutes: number;
      status: string;
      created_at: string;
    }>(
      `
        SELECT
          id::text,
          match_id::text,
          topic,
          scheduled_at::text,
          duration_minutes,
          status,
          created_at::text
        FROM peer_sessions
        WHERE match_id = $1::uuid
          AND status = 'scheduled'
          AND scheduled_at >= NOW()
        ORDER BY scheduled_at ASC
      `,
      [matchId],
    );

    return { sessions: result.rows };
  }

  const result = await dbQuery<{
    id: string;
    match_id: string;
    topic: string | null;
    scheduled_at: string;
    duration_minutes: number;
    status: string;
    created_at: string;
  }>(
    `
      SELECT
        s.id::text,
        s.match_id::text,
        s.topic,
        s.scheduled_at::text,
        s.duration_minutes,
        s.status,
        s.created_at::text
      FROM peer_sessions s
      JOIN peer_matches m ON m.id = s.match_id
      WHERE (m.user_a = $1::uuid OR m.user_b = $1::uuid)
        AND s.status = 'scheduled'
        AND s.scheduled_at >= NOW()
      ORDER BY s.scheduled_at ASC
    `,
    [userId],
  );

  return { sessions: result.rows };
}
