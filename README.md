# CampusMind

*A calm student operating system for planning, focus, peer support, and academic reflection.*

## Overview

CampusMind is a full-stack academic workspace designed for college students who need more than a to-do list. It brings together realistic planning, focus tracking, peer collaboration, and reflective insights in one system.

Most student tools help with one narrow task: making a checklist, running a timer, or storing notes. CampusMind is built around the actual semester loop: planning what matters, staying accountable during the week, asking for help when stuck, and learning from your patterns over time.

It matters because students do not usually fail from lack of ambition. They fail from fragmented systems, inconsistent routines, and not knowing what to fix next.

## Problem Statement

Most student productivity tools fail because they are reactive, isolated, and shallow.

Students often deal with:

- chaotic schedules that change faster than their plan
- task lists that grow without helping them prioritize
- no accountability once motivation drops
- no structured way to get peer help when they are stuck
- no insight into how they are actually studying

The result is familiar:

- deadlines pile up
- planning becomes aspirational instead of realistic
- study habits become inconsistent
- students work alone even when peer learning would help
- reflection happens too late, usually after poor results

CampusMind addresses that gap directly.

## Solution

CampusMind solves the problem by treating student life as a connected system rather than a collection of disconnected tools.

- **Calm structured planning** helps students build realistic weekly schedules based on deadlines, effort, and daily capacity.
- **Focus sessions and study logging** turn effort into measurable progress without noisy or stressful productivity design.
- **Peer Exchange** helps students find relevant classmates for topic-specific support instead of relying on random group chat messages.
- **Academic Insight Engine** converts sessions, tasks, and completion patterns into useful weekly feedback.
- **Study Wrapped** turns a semester into a reflective summary students can review and share.

The product is designed to support the loop:

**Plan → Focus → Connect → Reflect**

## Key Features

- **Smart Weekly Planner**  
  Auto-plans tasks across the next 7 days using urgency, effort, deadlines, and available study capacity.

- **Focus Timer + Study Logging**  
  Lets students start focus blocks quickly and convert study effort into real tracked progress.

- **XP, Levels & Streaks**  
  Adds elegant gamification through progress milestones, streaks, and earned momentum instead of childish rewards.

- **Peer Exchange Matching**  
  Matches students based on semester, subjects, study preferences, and compatibility signals.

- **Leaderboard**  
  Shows friendly comparative standing with a calm framing that rewards consistency rather than pressure.

- **Academic Insight Engine**  
  Surfaces weekly study patterns, completion trends, subject pressure, and actionable recommendations.

- **Study Wrapped**  
  Generates a reflective semester recap with performance highlights, consistency signals, and narrative summary cards.

- **Profile & Progress Tracking**  
  Shows a student’s academic identity, progress summary, badges, public profile preview, and study preferences.

## What Makes It Unique

CampusMind is different because it is not built like a standard productivity dashboard.

- **Calm UX instead of stressful productivity**  
  The interface avoids hustle-culture pressure and uses a softer, supportive structure for academic work.

- **Planner + peer support + insights in one system**  
  Most tools stop at task management. CampusMind connects planning, accountability, collaboration, and reflection.

- **Reflection-driven, not just action-driven**  
  Students do not only see what to do next. They also see what patterns are helping or hurting them.

- **Guidance over tracking**  
  CampusMind is designed to shape better behavior, not just collect activity data.

This makes it feel more like an academic operating system than a study tracker.

## Demo Users

CampusMind includes seeded demo users so the product feels alive immediately during judging and review.

- **swati**  
  A moderate performer who is improving, with some pending work, a smaller streak, moderate XP, and visible planner pressure.

- **divya**  
  A more consistent student with stronger momentum, higher XP, a better streak, richer insights, and higher leaderboard standing.

Judges can use these seeded users to explore:

- dashboard momentum and recent activity
- planner scheduling and deadline pacing
- peer exchange requests, matches, and sessions
- insights and charts
- leaderboard movement and gamification
- study wrapped narrative summaries

If you are running the project locally, seed data is available through the included demo seed flow.

## Tech Stack

### Frontend

- Next.js
- React
- Tailwind CSS

### Backend

- Supabase Auth
- Supabase/PostgreSQL-backed data model
- Next.js Route Handlers for server-side application logic

### Other

- TypeScript
- Recharts for analytics visualizations
- Vitest for tests

## System Design

CampusMind follows a straightforward full-stack architecture:

- **Frontend**  
  Next.js App Router renders the product UI, handles navigation, and manages interactive student workflows.

- **Backend**  
  Route handlers and server utilities manage authentication, planner logic, peer workflows, gamification, and analytics.

- **Database**  
  PostgreSQL stores users, profiles, subjects, tasks, study sessions, peer requests, matches, badges, XP, and insight-ready activity data.

This keeps the system simple enough to reason about while still supporting realistic multi-feature product behavior.

## How to Run Locally

```bash
git clone <repo>
cd CampusMind
npm install
```

Create a `.env.local` file and configure:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`

Run migrations:

```bash
npm run db:migrate
```

If you want the competition/demo experience, create these Supabase auth users once if they do not already exist:

- `swati@gmail.com`
- `divya@gmail.com`
- `pooja@gmail.com`

Then seed the demo data:

```bash
npm run seed:demo
```

Start the development server:

```bash
npm run dev
```

Open:

```bash
http://localhost:3000
```

### Local Notes

- The demo seed does **not** create auth users or passwords. It populates application data for existing auth accounts.
- If you update Next.js and hit stale generated build artifacts, remove `.next` and run the build again.
- The project currently runs in webpack mode for compatibility on Windows setups:

```bash
npm run build
npm run lint
npm run test
```
