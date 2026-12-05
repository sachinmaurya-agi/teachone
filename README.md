# TeachOne — One Hour Can Change a Life

**One Hour. One Learner. One Better Future.**

TeachOne is a free, community-powered volunteer tutoring platform. Learners (or their guardians) find reviewed volunteer tutors, book 30–60 minute online sessions and track their learning. Volunteers record confirmed hours, earn badges and generate verifiable certificates. A public impact dashboard shows the community's real contribution, calculated from database records.

There are no payments, subscriptions or commissions, and the whole platform runs on free hosting tiers.

**Live site:** https://teachone.vercel.app

---

## Features

| Area | What's included |
|---|---|
| Discovery | Landing page, subject catalogue (database-driven), tutor directory with search and filters (subject, language, level, day, experience), public tutor profiles |
| Accounts | Email and password sign-in (bcrypt, HTTP-only session cookies), email verification, password reset, rate limiting, account deactivation with data anonymisation |
| Roles | Learner, Guardian, Tutor, Moderator, Administrator, **enforced on the server** in every service call |
| Learners and guardians | Adult learner onboarding; guardian-managed private profiles for under-18s with recorded consent; consent withdrawal |
| Tutors | Application (draft → submitted → under review → approved / rejected / suspended), weekly availability in the tutor's own timezone, blocked dates |
| Matching | Transparent rule-based scoring (subject 40, level 20, language 15, availability 15, experience 10) with plain-English explanations |
| Booking | Requests only for real open slots; accept, decline or suggest another time; **double booking prevented with Postgres advisory locks**; cancellations |
| Sessions | A private, unguessable Jitsi Meet room per session, shown only to its participants from 15 minutes before the start; no recording; supervision notice for minors |
| Completion | Tutor submits a completion record → learner or guardian confirms → hours recorded **exactly once** (unique constraint); disputes go to moderators |
| Progress | Learning goals, timeline, subject-wise activity and feedback history, with no invented "mastery" claims |
| Recognition | Volunteer hours from confirmed sessions only, quality-gated badges (no leaderboards), certificates with a public verification page |
| Impact | Live impact dashboard (Recharts) with metric definitions, community campaigns, and consented stories labelled as illustrative or verified |
| Safety | "Report a concern" on every session, restricted safeguarding dashboard, suspensions, audit log, contact details blocked in free text, feedback moderation, no private messaging |
| Notifications | In-app notifications and SMTP email (essential vs optional, user-controlled), daily reminder job |
| Administration | Users and roles, tutor verification, session dispute resolution, hour revocation (audited), subjects, campaigns, stories, settings (minimum age, contacts), badge thresholds |

---

## Tech stack

- **Next.js 15 (App Router), React 19, TypeScript**
- **Tailwind CSS v4**, shadcn/ui-style components (`class-variance-authority` + `tailwind-merge`, in `src/components/ui.tsx`), **Lucide** icons, **Recharts**
- **PostgreSQL** with **Prisma ORM** (through Neon's serverless driver in production), **Zod** validation on the server
- Authentication: a small, self-contained session system (bcrypt, hashed session tokens in HTTP-only cookies), equivalent to Auth.js credentials sign-in, with email verification and password reset
- Email: **Nodemailer** (any SMTP provider). Meetings: **Jitsi Meet** (free, no API key)
- Tests: **Vitest** (unit and integration against real Postgres) and **Playwright** (end-to-end, desktop and mobile)

---

## Run it locally (Windows, macOS, Linux)

Requirements: **Node.js 20+**. You do **not** need to install PostgreSQL or Docker.

```bash
npm install
cp .env.example .env          # Windows PowerShell: copy .env.example .env

# 1. Start a local PostgreSQL (embedded; keep this terminal open)
npm run db:local

# 2. In a second terminal: create the tables and load reference data
npm run db:migrate
npm run db:seed               # subject catalogue and badges only, no people

# 3. Create your administrator account
npm run admin:create -- --email you@example.com --name "Your Name"

# 4. Start the app
npm run dev                   # http://localhost:3000
```

`admin:create` prints a temporary password once. Log in and change it under **Settings**. To choose the password yourself, set `ADMIN_PASSWORD` for that command.

> Already have Postgres? Put its URL in `DATABASE_URL` and `DIRECT_URL` in `.env` and skip `npm run db:local`.

The seed only adds what is missing (categories, subjects, badges) and never deletes anything, so it is safe to run again. Administrators can add, rename or deactivate subjects and adjust badge thresholds in the admin area.

---

## Deploy for free (Vercel + Neon)

Cost: **$0** for you and for every user. Nothing in TeachOne needs a paid API.

| Piece | Free service | Notes |
|---|---|---|
| Web app | [Vercel](https://vercel.com) Hobby | HTTPS, global CDN, one daily cron job. Functions run in Singapore (`sin1`, set in `vercel.json`) next to the database |
| Database | [Neon](https://neon.tech) Free | 0.5 GB Postgres in `aws-ap-southeast-1` (Singapore). It sleeps when idle; the first request wakes it in about a second |
| Email | [Brevo](https://www.brevo.com) (300/day) or Gmail SMTP with an app password | Needed for email verification, password reset and reminders |
| Video calls | Jitsi Meet (`meet.jit.si`) | No account or key needed for TeachOne; the first person to join a room may be asked to sign in to Jitsi |

### Steps for a new deployment

1. **Create the database on Neon.** Create a project in the region nearest your users and open **Connect**. Copy:
   - the **pooled** connection string (the host contains `-pooler`) → `DATABASE_URL`
   - the **direct** connection string → `DIRECT_URL`

   Add `&connect_timeout=15` to both so the first request after the database sleeps doesn't time out.

2. **Create the Vercel project.** Choose *Add New → Project* and import this GitHub repository. Leave the build settings as they are. Vercel runs the `vercel-build` script, which applies migrations (`prisma migrate deploy`), loads the reference data and then builds. Add these **environment variables**:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled URL |
   | `DIRECT_URL` | Neon direct URL |
   | `CRON_SECRET` | any long random string |
   | `MEETING_BASE_URL` | `https://meet.jit.si` |
   | `REQUIRE_EMAIL_VERIFICATION` | `false` until email works, then `true` |
   | `APP_URL` | optional; defaults to your Vercel production URL. Set it if you use a custom domain |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | from your email provider (see below) |

   If you deploy to another region, change `regions` in `vercel.json` to match the database.

3. **Create the first administrator** from your computer, against the production database. Put the Neon URLs in a private `.env.neon` file (any `.env*` file is git-ignored):

   ```bash
   # .env.neon
   DATABASE_URL="<neon pooled url>"
   DIRECT_URL="<neon direct url>"
   ```

   ```bash
   npx tsx --env-file=.env.neon scripts/create-admin.ts --email you@example.com --name "Your Name"
   ```

   Then log in on the live site, change the temporary password under **Settings**, and fill in the support email and safeguarding contact under **Admin → Settings**. Further moderators and administrators can be promoted under **Admin → Users**.

Session reminders run daily through `vercel.json` (`/api/cron/reminders`, authorised with `CRON_SECRET`). `/api/health` returns `{"status":"ok"}` when the app can reach its database, so you can point a free uptime monitor at it.

When `DATABASE_URL` points at Neon, `src/lib/db.ts` uses Neon's serverless driver (WebSockets), which suits short-lived serverless functions. Other databases, such as the local one, use Prisma's standard connection.

### Setting up email

Without SMTP, the site works but cannot send emails, so people can't reset forgotten passwords or verify their address. The free options:

- **Gmail:** turn on 2-Step Verification, create an *App password*, then set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=<your gmail>`, `SMTP_PASSWORD=<app password>`.
- **Brevo:** create a free account, open *SMTP & API*, and copy the SMTP host, port, login and key into the same variables.

Redeploy, then set `REQUIRE_EMAIL_VERIFICATION=true` so new accounts must verify their email before booking or applying to teach.

---

## Tests

```bash
npm run db:local           # in another terminal; tests use their own databases
npm test                   # unit + integration (Vitest), database "teachone_test"

npm run build              # end-to-end tests run against the production build
npx playwright install chromium        # once, or use an installed browser:
PW_CHANNEL=chrome npm run test:e2e     # PowerShell: $env:PW_CHANNEL="chrome"; npm run test:e2e
```

The end-to-end suite uses a separate, disposable database (`teachone_e2e`). Each run, Playwright migrates it, loads the fixtures in `tests/e2e/fixtures.ts` and starts the app on port 3100 with `DISABLE_RATE_LIMIT=true`, because the suite logs in to the same test accounts many times. Never set that variable in production. Your development and production data are never touched.

**Latest results:** type-check clean, production build clean, 34/34 Vitest tests passing (19 unit + 15 integration) and 19/19 Playwright tests passing (desktop + mobile, including the full journey), three runs in a row.

- **Unit** (`tests/unit`): matching scores and explanations, timezone and DST conversion, availability and slot generation, permission rules, contact-detail screening.
- **Integration** (`tests/integration/scenarios.test.ts`): all 10 SRS acceptance scenarios against a real PostgreSQL database, through the same services the UI uses (no mocks). Includes concurrent double-booking attempts, exactly-once hour recording, disputes, minor supervision and safety reports.
- **End-to-end** (`tests/e2e`): visitor browsing, sign-in redirects, and the learner, guardian, tutor and admin journeys on desktop and mobile. `full-journey.spec.ts` clicks through the whole SRS journey: a volunteer registers → an admin approves → a learner requests → the tutor accepts → completion → confirmation → hours, feedback and badge.

---

## Project structure

```
prisma/
  schema.prisma            normalised models, enums, indexes, unique constraints
  migrations/              SQL migrations
  reference-data.ts        subject catalogue and badges
  seed.ts                  loads the reference data (idempotent)
scripts/
  create-admin.ts          creates an administrator account
  local-db.mjs             zero-install local PostgreSQL
src/
  app/                     pages (App Router), one folder per URL in the SRS
  components/              UI primitives (ui.tsx), forms, cards, charts
  lib/
    services/              business logic and server-side authorisation (no UI code)
    actions/               thin server actions: validate → call service → revalidate
    permissions.ts         pure role and ownership rules
    matching.ts            transparent scoring algorithm
    time.ts                timezone-safe availability and slot maths (UTC storage)
    validation.ts          Zod schemas
tests/                     unit, integration and end-to-end tests
```

### Data model highlights

- `User` (role, account status, timezone) → `LearnerProfile` (an adult with `userId`, or a minor with `guardianId` and no account) → `GuardianRelationship` (consent status and timestamp).
- `TutorProfile` (verification status, method, review date) with `TutorSubject`, `TutorLanguage`, `TutorAvailability` (minutes in the tutor's timezone) and `TutorBlockedDate`.
- `SessionRequest` → `LearningSession` (UTC times, private `meetingReference`) → `SessionCompletion`, `SessionAttendance`, `SessionFeedback`, `VolunteerContribution` (**unique per session**).
- `Badge`/`UserBadge`, `VolunteerCertificate`, `Notification`, `SafetyReport`, `Campaign`/`CampaignRegistration`, `Story`, `AuditLog`, `PlatformSetting`, `RateLimit`.

---

## Security and safeguarding

- Every read and write of sensitive data goes through a service that checks the actor's role and ownership; hidden buttons are never relied on. Protected pages redirect on the server before any data is rendered.
- Minors have no account and no public profile. Tutors see only a display name, level and language, and only for sessions booked with them. Guardians book, supervise and confirm.
- No private messaging. Phone numbers, emails and messaging handles are rejected in requests, completion notes and cancellation reasons.
- Meeting links are visible only to the two sides of a session (not even to staff), and only while it is scheduled.
- Passwords are hashed with bcrypt and session tokens are stored as SHA-256 hashes; cookies are secure and HTTP-only; security headers (HSTS, frame denial, nosniff) are set.
- Registration, login, password reset, session requests and reports are rate-limited in the database.
- All moderation, verification, role, settings and hour-correction actions are written to the audit log.
- In production, emails are never written to logs, so verification and reset links stay private.

Before working with children in a new country, adopt a safeguarding policy that fits local law, name a safeguarding lead and agree an incident-response process (see `/safeguarding`).

## Roadmap

Not yet included: AI lesson preparation and an AI learning assistant (left out so the platform needs no paid API), institution partner portals, a resource library, in-person sessions (only ever through approved partner venues), and file uploads (tutor photos use an optional https link).
