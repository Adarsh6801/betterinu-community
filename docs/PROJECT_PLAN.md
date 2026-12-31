# Session Site: Project Plan

A website where people register for webinars and workshops, attend them on Zoom, and earn a certificate. Admins create, schedule and manage everything.

**Stack:** Next.js, Supabase, Zoom (free plan first, Pro later)
**Budget:** no paid services; see [section 11](#11-accounts-and-settings-to-prepare)
**Status:** stage 1 is built. Set it up with [README.md](../README.md). Stage 2 (Zoom Pro) is not built yet

> **Changes since this plan was written (29 December 2026):** LinkedIn sign-in was removed at your request, so people sign in with email only. Email sending is controlled by the admin in **Admin > Email** and is off by default. Times follow each visitor's own time zone. Where the text below differs, this note applies.
**Written:** 29 December 2026

Items marked **(added)** were not in the original brief. They are gaps I filled or suggestions. The original brief is kept word for word in [section 14](#14-original-brief), with a table showing where each point is covered.

## Contents

1. [How it works](#1-how-it-works)
2. [Decisions needed from you](#2-decisions-needed-from-you)
3. [Users and sign-in](#3-users-and-sign-in)
4. [Features](#4-features)
5. [The one-time attendance rule](#5-the-one-time-attendance-rule)
6. [Zoom: registered users only, attendance](#6-zoom-registered-users-only-attendance)
7. [Certificates](#7-certificates)
8. [Database](#8-database)
9. [Project structure](#9-project-structure)
10. [Security](#10-security)
11. [Accounts and settings to prepare](#11-accounts-and-settings-to-prepare)
12. [Build order](#12-build-order)
13. [Tests that must pass](#13-tests-that-must-pass)
14. [Original brief](#14-original-brief)

## 1. How it works

Two words matter throughout:

- **Session:** the topic, such as "Welcome to GenAI". It has a type, tags, certificate and conditions.
- **Schedule:** one date and time when that session runs. A session can have many schedules.

Keeping them separate is what makes "attend once, but register again if you missed it" possible.

```text
Admin creates session -> adds a schedule -> pastes the Zoom link
                                  |
User signs in -> registers -> Join opens at the start time -> Zoom
                                  |
Admin marks who attended (automatic later, with Zoom Pro)
                                  |
User completes quiz / task / feedback (if required) -> certificate
```

## 2. Decisions needed from you

Work can start using the defaults. Questions 1, 2 and 5 are the most expensive to change later.

| # | Question | Default in this plan |
|---|---|---|
| 1 | What counts as "attended"? | Entering the Zoom meeting, even briefly. This follows your brief ("once joined"). For now the admin confirms it. |
| 2 | Must someone stay a minimum time to get a certificate? | Off. Admin can set minimum minutes per session, once Zoom Pro is in use. **(added)** |
| 3 | Are "freshers" and "professionals" labels or restrictions? | Labels and filters. Anyone can register for any session. |
| 4 | How will webinars and workshops differ in Zoom? | Both use free Zoom Meetings. Webinars start with attendees muted. Zoom Webinars is a paid product and is not used. |
| 5 | Can sessions fit the free Zoom limits? | Yes: up to 95 users, and about 35 minutes or split into parts. |
| 6 | Are all sessions free, and is the site non-commercial? | Yes. Payments are not included. This also affects which free hosting is allowed. |
| 7 | If an admin permits a second attendance, is a second certificate issued? | No. One certificate per user per session. |
| 8 | Which time zone should admins use? | One site-wide setting, to be chosen. Users see their local time. |

## 3. Users and sign-in

### Roles

| Role | Can do |
|---|---|
| Visitor | Browse upcoming sessions |
| User | Register, join, complete conditions, download certificates |
| Admin | Manage everything below, including permitting repeat attendance |

### Sign-in

- **Email:** password with email verification and password reset **(added)**.
- **LinkedIn:** Supabase's `linkedin_oidc` provider. The older `linkedin` provider is deprecated.
- **After first sign-in (added):** ask for the full name to print on certificates, and whether they are a fresher or a professional.
- **First admin (added):** set directly in the database. After that, admins can promote others. Nobody can choose the admin role at sign-up.

**Duplicate accounts:** someone whose LinkedIn email differs from their normal email could end up with two accounts and attend twice. The profile page should offer "Connect LinkedIn", and admins should be able to see likely duplicates. This cannot be fully prevented.

## 4. Features

### Public and user pages

| Page | What it does |
|---|---|
| Home / Sessions | Upcoming webinars and workshops; filter by type and tag |
| Session details | Description, speaker, dates, seats left, Register button |
| My sessions | Upcoming, attended and missed sessions; cancel a registration **(added)** |
| Join page | Countdown, then a Join button that opens Zoom at the start time |
| Complete | Quiz, task upload and feedback, depending on the session |
| My certificates | View and download |
| Verify certificate | Public page confirming a certificate is genuine **(added)** |
| Discuss | Community posts like LeetCode Discuss: categories, tags, Markdown and code, up and down votes, views, threaded comments, pinned posts; signed-in users only |
| Certificates | View each certificate on screen, download the PDF, share its verification link |
| Profile | Name, phone number, fresher/professional, LinkedIn link, student tag and batches |

### Admin panel

Separate from the website: its own sign-in at `/admin/login`, its own sidebar and its own pages under `/admin`. Only admin accounts can enter.

| Area | What it does |
|---|---|
| Dashboard **(added)** | Upcoming schedules, registrations, attendance rate, tasks to review |
| Add session | Choose **webinar or workshop**, then title, description, speaker, image, tags |
| Schedule | Separate from sessions. Choose a session, then add one or many dates with duration, seats and Zoom links |
| Batches | Group users; a person can be in several batches |
| Discussions | Answer users' questions as the Betterinu team; delete or resolve them |
| Betterinu students | Mark internal students, who then carry a tag on the website |
| Session details | **Registered** and **attended** users, plus missed and cancelled; search and CSV export **(added)** |
| Mark attendance | Tick registered users who attended, then finish attendance |
| Permit again | Allow a user who already attended to attend once more, with a reason |
| Fix attendance **(added)** | Correct someone marked attended or missed by mistake |
| Certificate design | Choose a template, change its content, preview it |
| Certificate conditions | Select quiz, hands-on task, feedback, any combination, or nothing; add the questions |
| Task review **(added)** | Approve, or ask for changes with a comment |
| Schedule, registrations and certificates lists **(added)** | Everything across all sessions, with search and filters |
| Users **(added)** | Search people, see one person's history, make a password reset link, change admin access |
| Tags | Add and remove tags |
| Email | Turn email on or off and enter SMTP details |
| Activity log **(added)** | Who changed attendance, permissions and certificates |

### Emails (added)

Registration confirmed, reminders one day and one hour before, schedule changed or cancelled, "you missed it, register again", task reviewed, certificate ready.

Every email links to the website's join page, **never to Zoom directly**. Include a calendar file with the same website link.

## 5. The one-time attendance rule

| Situation | Can register for another schedule of this session? |
|---|---|
| Never registered | Yes |
| Registered for a schedule that has not finished | No; cancel the first one to switch |
| Registered but never joined (missed) | **Yes** |
| Cancelled before joining | Yes |
| Joined (attended) | **No** |
| Joined, and admin permitted it | **Yes, once.** The permission is then used up |

Details that need care:

- **Clicking Join is not attending.** Only the admin's confirmation (or Zoom's, in stage 2) counts, so someone whose Zoom fails to open keeps their chance.
- **Dropped connections are fine.** A user can rejoin the *same* schedule while it is running. The lock applies to *other* schedules.
- **The database enforces the rule.** Registration goes through a single database function that checks attendance, permission and remaining seats together. Two quick clicks or two people taking the last seat cannot break it.
- **A cancelled schedule does not count.** If an admin cancels it, everyone registered may register again.

### Registration status

```text
registered --> attended     admin marks them, or Zoom confirms (stage 2)
registered --> missed       attendance finished and they did not join
registered --> cancelled    the user or admin cancelled
missed     --> attended     admin correction, or a late Zoom message (stage 2)
```

If a late correction marks someone attended after they have registered for a newer schedule, flag it for the admin rather than cancelling the new registration silently.

## 6. Zoom: registered users only, attendance

This is built in two stages. The website works fully on the **free Zoom plan** first, and automatic attendance is switched on when you have **Zoom Pro**.

| | Stage 1: free Zoom (now) | Stage 2: Zoom Pro (later) |
|---|---|---|
| Zoom meeting | Admin creates it in Zoom and pastes the link | Website creates it automatically |
| Link | One link per schedule, hidden until the start time | A personal link for each user |
| Who gets in | Registered users; the host checks names in the waiting room | Registered users, checked by Zoom |
| Attended status | **Admin marks it from the registered list** | **Zoom marks it automatically** |
| Meeting length | 40 minutes, then restart | Longer meetings |
| Zoom keys needed | None | Yes |

### Stage 1: free Zoom with manual attendance

1. **Admin creates the meeting** in Zoom with a passcode and the waiting room on, then pastes the link into the schedule.
2. **User registers.** The page says "The Join button opens 10 minutes before the start". The link is not shown or emailed.
3. **At the start time, the Join button opens.** The server checks that the user is signed in, registered for this schedule, and allowed to attend, then opens Zoom. The link is never sent to the browser before this.
4. **The website records who clicked Join** and when. This helps the admin but does not mark anyone attended.
5. **Host admits people** from the waiting room by comparing names with the registered list. The Join page asks users to enter Zoom with their registered name.
6. **Admin marks attendance.** On the schedule page, the admin ticks registered users who attended. People who clicked Join are highlighted, and "Select all who clicked Join" saves time.
7. **Admin clicks "Finish attendance".** Ticked users become **Attended** and everyone else becomes **Missed**.

What happens after "Finish attendance":

- **Attended** users can complete the quiz, task or feedback and get their certificate. They cannot register for this session again unless an admin permits it.
- **Missed** users can register again when the session is rescheduled.
- The admin can still correct a mistake afterwards. Each change goes in the activity log.

If attendance is not finished, nobody gets a certificate and missed users cannot register again. The dashboard should therefore remind the admin about past schedules that are still open.

**Limits of stage 1**

- **40 minutes and 100 people**, including the host. Set the seat limit to 95 or lower. For longer sessions, the host restarts the same meeting and users click Join again; it still counts as one attendance.
- **The link can be shared** once a user has opened it. The waiting room and the host's name check are the protection. Use a new meeting and passcode for every schedule, never your personal meeting room.
- **There is no Zoom attendance report.** The host should note or screenshot the participant list before ending the meeting.
- **Minutes attended are unknown**, so the minimum-minutes condition is available only in stage 2.

### Moving to stage 2

Each schedule has an attendance mode: **Manual** or **Automatic (Zoom)**. After you buy Pro and add the Zoom keys, the admin can choose Automatic for new schedules. Existing registrations, attendance and certificates are unaffected, and manual correction remains available in both modes.

### Stage 2: Zoom Pro with automatic attendance

Give each registered user a **personal Zoom link**, released only through your website. Zoom reports that user's registration ID when they join, which lets the website mark the right person as attended.

#### Step by step

1. **Admin schedules.** The website creates a Zoom meeting with registration switched on.
2. **User registers on the website.** The registration is saved in Supabase. The user does not see a Zoom link.
3. **About 30 minutes before the start,** a background job adds the registered users to the Zoom meeting and saves each personal link privately. Later registrations are added when the user clicks Join.
4. **User clicks Join.** The server checks that they are signed in, registered for this schedule, allowed to attend, and inside the join window. Only then does it redirect them to their own link.
5. **User enters Zoom.** Zoom sends `meeting.participant_joined` with the `registrant_id`. The website finds the registration and marks it **Attended**.
6. **User leaves.** Zoom sends `meeting.participant_left`, which gives the time spent.
7. **After the meeting,** the website fetches Zoom's participant report, corrects anything the live messages missed, and marks everyone else **Missed**.

#### Zoom meeting settings

| Setting | Value | Why |
|---|---|---|
| `approval_type` | `1` (manual) | A stranger who finds Zoom's registration page stays pending and cannot enter |
| `auto_approve` when the website adds a user | `true` | Your registered users are approved immediately |
| `registrants_confirmation_email` | `false` | Stops Zoom emailing the link |
| `registrants_email_notification` | `false` | Stops other Zoom registration emails |
| `allow_multiple_devices` | `false` | Makes link sharing harder |
| `join_before_host` | `false` | Nobody enters an unattended meeting |
| `waiting_room` | `true` for small workshops | The host can check names. Impractical for large webinars |
| `meeting_authentication` | `false` | `true` would require every user to have a Zoom account |

**Important:** with manual approval, Zoom does *not* return the personal link when a user is added. Fetch it afterwards from the "List meeting registrants" endpoint. The background job in step 3 can do this once for everyone.

#### Can a registered user still share their link?

This makes sharing difficult, not impossible. After the redirect, a determined user can copy the link from the browser. The protection is:

- The link appears only after sign-in and only near the start time.
- Zoom's documentation says a personal link can be used by one person at a time.
- Whoever uses it is recorded as the original user, who loses their one attendance.
- The host can remove people or use the waiting room.

If this is not strict enough, a later version could embed Zoom in the website with Zoom's Meeting SDK, so the link is never displayed. That is considerably more work and gives a weaker experience on phones, so I would not start with it.

#### Making attendance reliable

- **Verify every message.** Check Zoom's `x-zm-signature` against the *raw* request body, and reject old timestamps.
- **Answer Zoom's validation check** (`endpoint.url_validation`) within 3 seconds. Zoom repeats it every 72 hours.
- **Save first, then process.** If saving fails, return a 500 error. Zoom retries 5xx errors three times (after 5, 20 and 60 minutes) but does not retry 4xx errors.
- **Expect duplicates and wrong order.** Handling the same message twice must change nothing.
- **Match on `registrant_id`, not email.** Zoom usually leaves the email blank for people outside your Zoom account.
- **If the ID is missing,** put the entry in an "Unmatched" list for the admin. Never guess from the display name. Ignore the host.
- **Wait before marking people missed.** Hosts sometimes end and restart a meeting, and each restart gets a new meeting UUID. Wait until about 30 minutes after the scheduled end, then read the report for every UUID.
- **Calculate time correctly.** Each rejoin is a separate record. Merge overlapping periods instead of simply adding durations.
- **One-person meetings:** the report requires at least two participants including the host, so use the live messages for this case.

#### Zoom requirements and limits

| Item | Detail |
|---|---|
| Plan | **Pro or higher**, with a **Licensed** host. The free plan will not work for this design |
| Registrants | Maximum 4,999 per meeting. The plan's participant limit is usually much lower |
| Adding the same person | 3 requests per day per meeting, so save the result and do not repeat calls |
| Creating or updating meetings | 300 per day per host on paid accounts |
| Overlapping sessions | Prevent one host from being scheduled twice at the same time. Overlaps need another licensed host |

Create a **Server-to-Server OAuth** app in the Zoom Marketplace with these permissions:

```text
meeting:write:meeting:admin
meeting:read:meeting:admin
meeting:update:meeting:admin
meeting:delete:meeting:admin
meeting:write:registrant:admin
meeting:read:list_registrants:admin
meeting:update:registrant_status:admin
meeting:read:participant:admin
report:read:list_meeting_participants:admin
```

Subscribe to: `meeting.started`, `meeting.ended`, `meeting.participant_joined`, `meeting.participant_left`.

**Test before switching it on.** Some developers have reported missing registrant IDs in Zoom's messages. Before using Automatic mode, run one real meeting with a signed-in Zoom user, a guest and a phone user, and confirm each ID arrives.

### Other meeting services considered

Daily, Cloudflare RealtimeKit and LiveKit also have free allowances and can record attendance automatically without Zoom Pro. They remain an option if stage 1 becomes too much manual work.

Sources: [Zoom free plan](https://www.zoom.com/en/products/virtual-meetings/features/free-video-conferencing/), [Zoom Meetings API](https://developers.zoom.us/docs/api/meetings/), [meeting events](https://developers.zoom.us/docs/api/meetings/events/), [webhooks](https://developers.zoom.us/docs/api/webhooks/), [rate limits](https://developers.zoom.us/docs/api/rate-limits/), [join with registration](https://developers.zoom.us/docs/isv/workflows/join-meeting-reg/).

## 7. Certificates

### Conditions

The admin selects any combination for each session:

| Condition | Admin sets | Passed when |
|---|---|---|
| Nothing | - | The user attended |
| Short quiz | Questions, correct answers, pass mark, attempts allowed | Score reaches the pass mark |
| Hands-on task | Instructions, file or link, deadline | Admin approves the submission |
| Feedback | Rating and text questions | The form is submitted |

Attendance is always required. If several conditions are selected, all must be passed.

**(added)** Once someone has submitted an answer, that condition is locked so everyone is judged the same way.

### Template design

Start with a fixed set of designs whose content can be edited, not a full drag-and-drop editor:

- Upload a background, logo and signature image.
- Edit the heading, body text, signatory name and title.
- Insert fields: `{{name}}`, `{{session_title}}`, `{{session_type}}`, `{{date}}`, `{{certificate_id}}`.
- Adjust text position, size and colour, with a live preview using a long sample name.

### Issuing

When the last condition is passed, the website creates the certificate and emails the user. The PDF is drawn when it is downloaded, from details saved at the time of issue. Each has a unique ID and a QR code leading to the public verification page **(added)**.

Save the name and design as they were at the time of issue, so later template edits do not alter old certificates. Admins can revoke or reissue one, for example to fix a misspelt name **(added)**.

## 8. Database

All times are stored in UTC. The tables below are the design; the exact stage 1 tables are in `supabase/migrations`. The Zoom event tables, minimum minutes and attendance mode are added with stage 2.

### People and sessions

| Table | Main fields |
|---|---|
| `profiles` | user id, full name, audience (fresher/professional), LinkedIn URL |
| `user_roles` | user id, role. Kept separate so users cannot edit their own role |
| `sessions` | type (webinar/workshop), title, slug, description, speaker, image, status (draft/published/archived), certificate template, minimum minutes |
| `tags`, `session_tags` | Freshers, Professionals and any future tags; a session can have several |
| `schedules` | session, start, end, time zone, seat limit, host, attendance mode (manual/automatic), attendance finished time, status (scheduled/live/completed/cancelled) |

### Registration and attendance

| Table | Main fields |
|---|---|
| `registrations` | user, session, schedule, clicked Join time, status, attended time, total minutes, how attendance was set (Zoom/admin) |
| `attendance_permits` | user, session, permitted by, reason, registration that used it |
| `attendance_periods` | registration, Zoom meeting UUID, Zoom participant ID, joined time, left time |

### Zoom (server access only)

Stage 1 needs only `zoom_meetings`. The others are added with Zoom Pro.

| Table | Main fields |
|---|---|
| `zoom_meetings` | schedule, join link, Zoom meeting ID (stage 2) |
| `zoom_meeting_instances` | Zoom meeting, UUID, started, ended. A new row for each restart |
| `zoom_registrants` | registration, Zoom registrant ID, personal join link |
| `zoom_events` | unique event key, raw message, processed time, error |
| `zoom_unmatched` | event, display name, resolved by |

### Conditions and certificates

| Table | Main fields |
|---|---|
| `requirements` | session, type (quiz/task/feedback), settings, version |
| `questions`, `question_options` | requirement, text, type, order |
| `answer_keys` | question, correct answer. **Server access only** |
| `submissions` | user, requirement, attempt, answers or file, score, status, reviewer comment |
| `certificate_templates` | name, background, layout, content, version |
| `certificates` | public ID, user, session, registration, saved name and design, PDF, issued, revoked |

### Operations

| Table | Main fields |
|---|---|
| `email_log` | user, type, related record, status. Prevents duplicate reminders |
| `audit_log` | admin, action, record, before and after |

### Rules the database must enforce

- One registration per user per schedule. Registering again after cancelling reactivates the same row.
- One active (`registered`) registration per user per session.
- One unused permit per user per session.
- One certificate per user per session, excluding revoked ones.
- A registration's session must match its schedule's session.
- In stage 2, one Zoom registrant ID per Zoom meeting and one row per Zoom event.

### File storage

| Bucket | Access |
|---|---|
| `session-images` | Public |
| `certificate-assets` | Admin only |
| `task-submissions` | Private: owner and admins |

## 9. Project structure

Suggested versions, current on npm today: Next.js 16, React 19, Tailwind CSS 4, `@supabase/ssr`, Zod 4. Use TypeScript. Your installed Node 22 is supported.

```text
session-site/
|-- docs/PROJECT_PLAN.md
|-- public/fonts/                 Certificate fonts
|-- src/
|   |-- app/
|   |   |-- (public)/             Home, sessions, certificate check, privacy, terms
|   |   |-- (auth)/               Sign in, sign up, reset password
|   |   |-- (user)/               My sessions, join, complete, certificates, profile
|   |   |-- admin/                Sessions, schedules, designs, reviews, users, activity
|   |   |-- auth/callback/        LinkedIn and email links
|   |   `-- api/                  Join, calendar, certificate PDF, CSV, email job
|   |-- components/               Shared forms, uploads and labels
|   |-- features/                 One folder per area: auth, sessions, registrations,
|   |                             requirements, certificates, emails, admin
|   |-- lib/                      Supabase connections, sign-in checks, time, errors
|   `-- proxy.ts                  Keeps people signed in
|-- supabase/
|   |-- migrations/               Tables, rules, access and file storage
|   `-- seed.sql                  Sample content for local use only
`-- tests/                        Database rules, shared code, full browser journey
```

### Background jobs

| Job | When | What |
|---|---|---|
| Prepare (stage 2) | Every 5 minutes | Add registered users to Zoom for schedules starting soon |
| Finalise (stage 2) | Every 10 minutes | Read Zoom's report, correct attendance, mark missed |
| Emails | Every 5 minutes | Send due reminders |
| Retry (stage 2) | Every 5 minutes | Process Zoom events that failed |

Use Supabase Cron to call the job routes, protected by a secret. Vercel's free plan runs scheduled jobs only once a day, which is not enough.

## 10. Security

- Turn on Row Level Security for **every** table. Users read only their own registrations, submissions and certificates.
- Check the admin role on the server for every admin action. Hiding a button is not protection.
- On the server, verify users with `supabase.auth.getClaims()`. Do not trust `getSession()`.
- Users never update registration status, scores or certificates directly.
- Keep Zoom secrets, the Supabase secret key and correct quiz answers off the browser.
- Limit task uploads by type and size, and never open uploads inside the admin page itself.
- Supabase limits repeated sign-in and sign-up attempts. Registration and join have no separate limit yet.
- Publish a privacy policy and terms, explain that Zoom attendance is recorded, get consent for recordings, and support account deletion **(added)**.

## 11. Accounts and settings to prepare

Everything here can start at no cost. The limits matter as the site grows.

| Service | Free limits | What to do |
|---|---|---|
| Zoom Basic | 40 minutes, 100 participants | Create a free account. No developer app or keys are needed until stage 2 |
| Supabase Free | 2 active projects, 500 MB database, **paused after 1 week of inactivity** | Create development and production projects. No automatic backups, so export regularly |
| LinkedIn sign-in | Free | Create a developer app with a LinkedIn Page, request "Sign In with LinkedIn using OpenID Connect", and add the Supabase callback URL |
| Hosting: Vercel Hobby | Personal, **non-commercial** use only | Suitable for a personal or trial site. A business needs a paid plan or a host whose free plan permits commercial use |
| Email: Gmail SMTP | Daily sending limit | Needs no domain. Use a dedicated Gmail account with an app password |
| Email: Resend (alternative) | 100 emails a day | More professional, but needs your own domain |
| Web address | Free `vercel.app` address | A custom domain is optional and is the one item here that normally costs money |
| Branding | - | Site name, logo, colours, certificate signature |

**Watch the email limit.** One session with 95 users and two reminders is 190 emails, plus confirmations. If you use Resend's free plan, send only one reminder and spread sending over time.

In stage 2, Zoom needs a public HTTPS address for its messages. Use the deployed test site or a tunnel when working locally.

All settings are listed and explained in `.env.example`. Zoom keys are needed only in stage 2.

LinkedIn's ID and secret go in the Supabase dashboard, not in this file. Never commit real values.

## 12. Build order

| Phase | Result |
|---|---|
| 1. Foundation | Project setup, database, access rules, email and LinkedIn sign-in |
| 2. Sessions | Admin creates and schedules; visitors browse and filter |
| 3. Registration | Register, cancel, seat limits, one-time rule, admin permits |
| 4. Zoom stage 1 | Timed Join button, admin marks attendance, attended and missed status |
| 5. Conditions | Quiz, task and review, feedback |
| 6. Certificates | Template editor, PDF, download, verification |
| 7. Launch | Emails, exports, activity log, privacy pages, full testing |
| Later: Zoom stage 2 | After buying Zoom Pro: automatic meetings, personal links, automatic attendance |

Phases 1 to 4 make a usable first release. Certificates can be issued shortly after, because attendance is already recorded.

**Not in the first release (added):** payments, automatic Zoom attendance (stage 2), mobile app, recordings library, drag-and-drop certificate editor, several organisations.

## 13. Tests that must pass

**Registration**
- A user who attended cannot register for another schedule; one who missed it can.
- An admin permit works exactly once.
- Two people requesting the last seat at the same moment: only one gets it.

**Zoom**
- An unregistered or signed-out user never receives the Zoom link.
- The link is not available before the join window opens, even in the page source.
- Finishing attendance marks ticked users attended and everyone else missed.
- Restarting after 40 minutes counts as the same attendance.
- Clicking Join without entering Zoom does not mark attendance.
- Rejoining after a dropped connection works.
- Stage 2: duplicate, late and forged Zoom messages are handled correctly.
- Stage 2: attendance is still correct if live messages were lost.

**Certificates**
- None is issued until attendance and every selected condition are complete.
- Correct quiz answers never reach the browser before submission.
- Editing a template does not change certificates already issued.

**Access**
- A normal user cannot open admin pages, call admin actions, or read another user's data.

## 14. Original brief

### Your words, unchanged

> I needs to create a project which users can register and signin in with email and LinkedIn there we have upcoming webinar or workshop with tag may have freshers and professionals they can join the webinar. On the admin panel we have like add session by selecting webinar or workshop with details. And another settings we created session we can schedule the session for a day and time. On the details we can view the registered and attended users and design a template for the certificate change the content like that and we have condition for the certificate may some session needs short quiz, hand-on task submission, feedback or nothing admin can select that and add the questions or question regarding that. 1 user only able to attend a that session 1 time. If he not joined if there has session which is scheduled again he can register again once joined not able to attend that session but admin have access that to permit.
>
> I needed a next project with supbase as the database
>
> Structure the project and anything that I am missing for start the project give me documentation without loosing any my content

> I preffer the zoom for the meeting and give me a better idea for the zoom only able to attend the registered users and needs to make them attend status

> I don't have zoom plan I needed no cost plan

> can we do like that like at the time only the link will open in the we can use the zoom and admin will have the option from registered users attended in from the meeting once do the subscirption flow once I have pro account I will ad that at that time we can do that

### Where each point is covered

| Your requirement | Section |
|---|---|
| Register and sign in with email and LinkedIn | 3 |
| Upcoming webinars and workshops | 4 |
| Freshers and professionals tags | 2, 4, 8 |
| Users can join the webinar | 4, 6 |
| Admin adds a session as webinar or workshop, with details | 4 |
| Schedule a created session for a day and time | 1, 4 |
| View registered and attended users | 4 |
| Design a certificate template and change its content | 7 |
| Quiz, hands-on task, feedback or nothing | 7 |
| Admin adds the questions | 7 |
| One user attends a session only once | 5 |
| Not joined: can register again when rescheduled | 5 |
| Joined: blocked unless admin permits | 5 |
| Next.js with Supabase | 8, 9 |
| Project structure | 9 |
| Anything missing | 2, 11, and items marked **(added)** |
| Zoom for meetings | 6 |
| Only registered users can enter Zoom | 6 |
| Mark users as attended | 6 |
| No-cost plan | 6, 11 |
| Link opens only at the meeting time | 6 (stage 1) |
| Admin marks attendance from registered users | 4, 6 (stage 1) |
| Automatic flow once you have Zoom Pro | 6 (stage 2) |
