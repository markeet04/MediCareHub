# MediCare-Hub — hospital patient-communication platform

One platform, three faces, sitting **on top of** a hospital's existing HMIS:

| Face | Who | Where |
|---|---|---|
| **Patient side** | patients & attendants | WhatsApp — no app to install |
| **Staff panel** | reception PCs, nurse-desk tablets, doctors' phones | web (`apps/web`) |
| **Management** | administrators, management | dashboard in the same web app |

Pilot scope (Gynae OPD): **doctor check-in with live WhatsApp tokens and delay alerts**, **attendant status messages**, **QR complaints with SLA escalation**, and the **management dashboard** that measures them.

---

## Quick start (development)

Requirements: Node ≥ 22, PostgreSQL (local install), Docker (for Redis only).

```bash
npm install
npm run infra:up                       # Redis in Docker (Postgres optional: docker compose --profile postgres up -d)
cp apps/api/.env.example apps/api/.env # then set DATABASE_URL, JWT_ACCESS_SECRET and DEMO_PASSWORD
createdb hospital_platform             # or create it in pgAdmin
npm run db:migrate                     # apply schema
npm run db:seed                        # demo data (resets the database!)
npm run dev                            # shared (watch) + API :3000 + web :5173
```

- Web app: http://localhost:5173 · API docs (Swagger): http://localhost:3000/api/docs · Health: http://localhost:3000/api/health
- Every demo account uses the password you set as `DEMO_PASSWORD` in `apps/api/.env` (set it before seeding). Sign-in starts at a role card (Administrator, Management, Reception, Nurse, Doctor, Lab Technician, Pharmacist); an account can only sign in from its own role's card.

| Username | Role | What to show |
|---|---|---|
| `manager` | Management | Dashboard, demo phone, complaints, policies |
| `reception` | Reception | OPD board, issue tokens, walk-ins, directory, **gate scanner** |
| `nurse` | Gynae nurse | Admissions → one-tap attendant updates |
| `dr.sana` | Doctor (in clinic) | "My clinic" on a phone: call next, finish |
| `dr.amina` | Doctor (running late) | Tap **I have arrived** → warned patients are messaged |
| `dr.kamran` | Doctor (starts soon) | Late alert fires automatically 30 min after start |
| `admin` | Administrator | Staff accounts, departments & TV links, QR codes, **fault tickets** |
| `lab` | Lab technician | Lab worklist: sample collected → upload result (patient gets the report link) |
| `pharmacy` | Pharmacist | Prescriptions to dispense, stock levels and low-stock alerts |

Public pages (no login): TV board `/tv/1?key=demo-gyn-display-key-0001` · complaint form `/c/gyn-opd-waiting` · fault form `/c/gyn-basement-washroom` · visitor pass `/p/GYN4KM2Q` · itemised bill `/b/demo-bill-csection` · lab report `/r/<token>` · package `/pk/<id>`.

> **Run `npm run db:seed` before every demo.** Today's clinics are generated relative to the current time, so the scenario (one clinic running, one doctor late, one about to start) is always live. Seed during the day: right after midnight the clinics are clamped to 00:00, so "running late" shows only a few minutes.

## Demo script (≈10 minutes)

1. **TV board** on a second screen (`/tv/1?key=…`). Leave it open — it updates live.
2. **Doctor late** — sign in as `dr.amina` on a phone-sized window. Patients were already told she is late. Tap **I have arrived**; open **Demo phone** (as `manager`) to show the "doctor has arrived" WhatsApps with fresh wait estimates.
3. **Queue** — as `dr.sana`: **Finish consultation** → **Call next**. The TV flashes the new number; the called patient gets "it is your turn, Block B, Basement…"; patients 3 away get "please come in now".
4. **Walk-in** — as `reception`: Issue token → register a patient with your own name → the confirmation (token, location, wait) appears in the demo phone.
5. **Doctor leaves early** — as `dr.sana`: **Leaving** → the system names the patients still waiting.
6. **Attendant** — as `nurse` on a tablet: open an admission → **Call attendant** → "Gynae basement entrance".
7. **Complaint** — open `/c/gyn-opd-waiting` on a phone, submit → ticket number. As `dr.sana` (Gynae head) it is already in their inbox; as `manager` see escalations and the dashboard's "staff named" list.
8. **Dashboard** — punctuality per consultant (avg delay, late starts, patients affected), waiting times, complaint patterns, plus tiles for ratings, pending results, stock, faults, gate exceptions and claims.

**Extended modules (the ten pain points)**

9. **Results & handover** — as `dr.sana`, with a patient in consultation: **Order test** → the patient is on *Waiting for results*. As `lab`: upload a result → the patient gets the report link on WhatsApp. As `dr.sana`: **Leaving** now also lists patients waiting for results and who they will be handed to (the department's on-duty doctor, set by the nurse on *Waiting for results*).
10. **Follow-up / reschedule** — **Follow-up** offers only days the doctor actually sits. Reception can **Collect fee** (respecting the "after the doctor arrives" policy) and **Reschedule…** from a token's menu; after a long delay the new visit is free.
11. **Prescribing with live stock** — **Prescribe** → search "roce": Rocephin is out of stock and *Oxidil* is offered. Anything left out of stock is listed for the patient as "buy outside". As `pharmacy`: dispense, restock.
12. **WhatsApp self-service** — *Demo phone* → type a number in the search box → **+** → tap **Hi**: menu for timings, location, fees, Sehat card, booking (issues a real token), token status, visiting hours, packages, complaints. Admin edits the answers under *Services & info*.
13. **Visitors** — on an admission, **Issue pass** (QR sent to the visitor). As `reception` (Gate scanner, phone-sized window): type `GYN4KM2Q` → green/red with the rule (pass valid, visiting hours, visitors per patient). A refusal can only become an exception approved by a named nurse/manager (*Gate approvals*).
14. **Ratings** — after a consultation the patient is asked for 1–5 stars; 4–5 get the Google review link, 1–2 land in *Ratings & reviews* for follow-up.
15. **Sehat card** — health card + automatic eligibility check on the patient; on an admission **Open claim** → document checklist and deadlines with WhatsApp reminders (*Sehat card claims*).
16. **Billing** — on an admission choose a package, record the procedure and tap **Consultant was present** (no attendance → the consultant fee can't be billed); **Finalise & send** the itemised bill. Discharge sends it automatically.
17. **Faults** — open `/c/gyn-basement-washroom` on a phone → one tap "Water" → ticket; as `admin` (Faults) **On my way** → **Fixed** → the reporter is told on WhatsApp.

**Carried over from the Blazor HMS**

18. **Patients & medical history** — as a doctor, *Patients* lists everyone you have seen, tested or written about. **View Details** → **Add Entry**: symptoms, notes, vitals (BMI is computed) and risk factors, exactly the fields of the old form.
19. **Treatment Plans** — doctor notes, optionally linked to a visit; opening a patient's note shows their earlier notes.
20. **AI Predictions** — pick a patient → cardiovascular (QRISK3-style), diabetes (FINDRISC) and pneumonia (CURB-65) scores from the latest history entry, with a clinical recommendation. Missing values are listed with the default that was assumed.
21. **Reports** — as `admin`/`manager`, *Reports* → choose dates and a type (User Statistics, Patient Statistics, Appointments, Lab Results) → **Generate PDF Report**; the history keeps every report, including the old system's.
22. **Lab claiming** — as `lab`, *Available tests* → **Take this test**; it moves to *My tests*.

## Importing the old Blazor HMS data

The old SQL Server database (`HospitalManagementSystem`) can be copied in at any time; the import is re-runnable (rows are matched on their old ids) and never changes SQL Server.

```bash
cd apps/api
powershell -File scripts/legacy/export-blazor.ps1            # SQL Server → scripts/legacy/data/*.json (git-ignored: contains password hashes)
npx tsx scripts/legacy/import-blazor.ts                       # → PostgreSQL; report files copied from ../../../wwwroot
```

| Old | New |
|---|---|
| Admin, Doctor, Receptionist, Lab Technician users | staff accounts — **old passwords keep working** and are upgraded to argon2id at first sign-in; doctors are placed in a department by specialty |
| Patient users | patient records (no login — patients use WhatsApp). No WhatsApp consent was recorded in the old system, so they are not messaged until reception records consent |
| Appointments | past clinic sessions and tokens (Completed → seen, Cancelled → cancelled) |
| PatientHistory, DoctorNotes | medical-history entries, doctor notes (smoking "Former" → "Ex-smoker", diabetes "None" → none) |
| LabOrders | lab orders with report files; completed results count as already reviewed |
| Reports, ActivityLogs, Notifications | report history (PDFs copied where they still exist), audit log, staff notifications |

`npm run db:seed` wipes the database, so run the import again after seeding if you want both the demo data and the old records.

---

## Architecture

```
apps/web  (React 19 + Vite)              apps/api  (NestJS 11)                      infrastructure
──────────────────────────               ───────────────────────────               ───────────────
features/* pages & components   ──HTTP──▶ controllers → services (DTO-validated) ──▶ PostgreSQL (Prisma)
TanStack Query (server state)            domain events (EventEmitter)
socket.io-client ◀──"X changed"──────── RealtimeGateway (Socket.io)
                                          ├─ OpdListener / ComplaintsListener
                                          │     └─ MessagingService → outbox table ──▶ BullMQ (Redis)
                                          │                                                 │
                                          └─ timers (BullMQ delayed jobs)                    ▼
                                             late-doctor check · long delay ·        MessagingProvider
                                             complaint SLA escalation                 ├─ Simulator (demo)
packages/shared — enums, request/response contracts, socket events, templates         └─ WhatsApp Cloud API
```

**Principles**

- **Contracts first.** `packages/shared` holds every enum, request/response shape, socket event and message template. API DTO classes `implement` the request interfaces and services return the response interfaces — drift breaks the build. `apps/api/src/common/enum-parity.ts` fails compilation if Prisma and shared enums diverge.
- **DTOs.** Every input is a class-validator DTO; the global `ValidationPipe` uses `whitelist` + `forbidNonWhitelisted` + `transform`. Phones are normalised to E.164 and CNICs to `12345-1234567-1` in the DTO layer. The acting user always comes from the JWT, never from the request body.
- **Security.** argon2id passwords; 15-minute access tokens in memory; rotating httpOnly refresh cookie with reuse detection; global JWT + role guards (`@Roles`, `@Public`); forced password change for new/reset accounts; rate limits on login and the public complaint form; Helmet; audit log of every state change.
- **Events, not coupling.** Services change state and emit domain events after commit; listeners turn them into WhatsApp messages, staff notifications and socket pushes. A doctor's check-in fans out to hundreds of messages without blocking the request.
- **Outbox + queue.** Every message is a `messages` row first (auditable, retryable), then delivered by a rate-limited BullMQ worker with exponential retries. Patients without consent are recorded as `SKIPPED`, never sent.
- **Idempotent timers.** Late-doctor and SLA checks are BullMQ delayed jobs with deterministic ids; processors re-read state, so restarts and duplicates are harmless.
- **State machines in the database.** Token and session transitions are conditional updates (`WHERE status IN (…)`), so two staff tapping at once can't corrupt a queue. Token numbers come from an atomic per-session counter.
- **Time zones.** All instants are `timestamptz` (UTC); schedules and "today" are evaluated in `Asia/Karachi`.
- **React.** Feature folders (`features/opd`, `features/admissions`, …) built from a small UI kit (`components/ui`); data access only through typed hooks in `src/api`; realtime events invalidate exactly the affected queries; routes are lazy-loaded and role-guarded (the API enforces the same rules).

**Wait estimate** = time until the doctor is available + patients ahead × the doctor's **median real consultation time** (learned from the last 30 consultations; the policy default is used until there are 5). See `apps/api/src/opd/eta.ts` (unit-tested).

## Repository layout

```
packages/shared/     contracts shared by API and web
apps/api/
  prisma/            schema.prisma, migrations, seed.ts (demo data)
  scripts/legacy/    export/import of the old Blazor HMS data
  src/
    auth/ users/ departments/ scheduling/ patients/
    opd/             sessions, tokens, ETA, timers, TV board, event listener
    admissions/      admissions + attendant updates
    complaints/      public QR form, tickets, SLA escalation, QR locations
    labs/            lab orders, claiming, results upload, referrals, results handover
    clinical-record/ My Patients, medical history (vitals), doctor notes, risk calculators (unit-tested)
    reports/         admin PDF reports (pdfkit) and report history
    pharmacy/        medicines, stock movements, prescriptions, dispensing
    billing/         packages, procedures + consultant attendance, itemised bills
    visitors/        visitor passes, gate rules (unit-tested), exceptions
    claims/          Sehat card eligibility (pluggable provider), claims, deadline reminders
    faults/          QR fault tickets with SLA escalation
    directory/       services and information topics (assistant answers)
    feedback/        post-visit ratings, review invites, flagged follow-ups
    assistant/       WhatsApp menu/booking assistant, chat threads
    storage/         report file storage (local disk; swap for S3 in production)
    messaging/       outbox service, BullMQ processor, providers, Meta webhook
    dashboard/ settings/ audit/ notifications/ realtime/ health/
    common/          guards, decorators, validation, time-zone helpers
apps/web/src/
  api/               typed query/mutation hooks per domain
  auth/ realtime/    providers, guards, role map
  components/        ui kit + app shell
  features/          one folder per feature (pages + their components)
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | shared (watch) + API (watch) + web |
| `npm run build` | production build of all packages |
| `npm run typecheck` | type-check shared, API and web |
| `npm test` | API unit tests |
| `npm run db:migrate` | create/apply migrations (dev) |
| `npm run db:seed` | **reset** and load demo data |
| `npm run prisma:deploy -w @hp/api` | apply migrations in production |

---

## Going live with real patients (WhatsApp)

The platform runs in **SIMULATOR** mode by default — nothing leaves the server. To switch to real WhatsApp:

1. The hospital creates/owns a **Meta Business** account and a **WhatsApp Business** number (business verification can take days — start early).
2. In WhatsApp Manager, submit every template listed under **Message log → Templates** (names, variables and text are generated from `packages/shared/src/templates.ts`). Category: *Utility*.
3. Create a system-user access token with `whatsapp_business_messaging` permission.
4. Set in `apps/api/.env`:
   ```
   MESSAGING_PROVIDER=WHATSAPP
   WHATSAPP_PHONE_NUMBER_ID=…
   WHATSAPP_ACCESS_TOKEN=…
   WHATSAPP_APP_SECRET=…        # for webhook signature verification
   WHATSAPP_VERIFY_TOKEN=…      # any random string, also entered in the Meta dashboard
   ```
5. Configure the webhook URL `https://<api-host>/api/webhooks/whatsapp` (fields: `messages`) so delivery/read receipts update the message log and patients' replies reach the WhatsApp assistant. Free-text replies (assistant answers, feedback replies) are only possible within 24 h of the patient's last message — WhatsApp's rule; everything else uses approved templates.
6. Only patients/attendants with **WhatsApp consent** recorded at registration are messaged.

Adding another channel (e.g. an SMS gateway later) = implement `MessagingProviderPort` in `apps/api/src/messaging/providers/` and select it in `messaging.module.ts`.

## HMIS integration (when available)

Patients carry `source` (`LOCAL` / `HMIS`) and `externalRef`. Until the hospital provides an API, database view or CSV export, patients are registered here keyed on phone + CNIC; a sync job can later upsert on `(source, externalRef)` without changing anything else.

## Production deployment notes

- Run the API behind a TLS reverse proxy (Nginx/Caddy) and serve `apps/web/dist` from the same domain so the refresh cookie stays first-party (`/api` and `/socket.io` proxied to the API).
- `NODE_ENV=production` (secure cookies, no Swagger, JSON logs). Use a strong random `JWT_ACCESS_SECRET`.
- Managed PostgreSQL with daily backups; Redis with persistence (AOF). Servers can be hosted in Pakistan if the client requires data residency.
- More than one API instance? Add `@socket.io/redis-adapter` so socket events reach clients on every instance (BullMQ is already multi-instance safe).

## Integrations still simulated

- **Sehat card eligibility** — `SimulatedEligibilityProvider` (CNIC province rule). Replace it with the programme's API behind `ELIGIBILITY_PROVIDER` when access is granted.
- **Report files** — stored on local disk under `apps/api/storage`; use object storage (S3-compatible) for multi-server deployments.
- **Google reviews** — the platform sends the review link; posting happens on Google.
