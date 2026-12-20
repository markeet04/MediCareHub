/**
 * Demo seed — resets the database and job queues, then creates:
 *  - departments, staff, weekly schedules, patients, QR locations, settings
 *  - 30 days of history (punctuality, wait times, complaints, messages) for the dashboard
 *  - a live scenario for *today* relative to the current time:
 *      Gynae: Dr. Sana in clinic (queue moving), Dr. Amina running late (patients already warned)
 *      Paeds: Dr. Farah in clinic
 *      Medicine: Dr. Kamran starting soon
 *
 * Run before every demo:  npm run db:seed
 * All demo accounts use the password printed at the end.
 */
import '../src/load-env';
import {
  AdmissionStatus,
  AttendantUpdateType,
  BookingChannel,
  ComplaintEventType,
  ComplaintStatus,
  Gender,
  MessageStatus,
  Prisma,
  PrismaClient,
  QrLocationType,
  Role,
  SessionStatus,
  TokenStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { Queue } from 'bullmq';
import { DEFAULT_CLAIM_CHECKLIST, MESSAGE_TEMPLATES, renderTemplate, type MessageTemplateKey } from '@hp/shared';
import { addDays, dateOnly, formatLocalDate, formatLocalTime, localDate, localDateTimeToUtc, weekdayOf } from '../src/common/time';
import { Queues, redisOptionsFromUrl } from '../src/jobs/redis';

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? '';
if (!DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD in apps/api/.env before seeding.');
const HISTORY_DAYS = 30;

// ───────── deterministic randomness ─────────
let rngState = 20261016;
function rand(): number {
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (min: number, max: number) => min + rand() * (max - min);
const int = (min: number, max: number) => Math.floor(between(min, max + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const chance = (p: number) => rand() < p;
const normal = (mean: number, sd: number) => {
  const u = 1 - rand();
  const v = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

// ───────── reference data ─────────
const FEMALE = ['Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Rabia', 'Nimra', 'Iqra', 'Mehwish', 'Saima', 'Kiran', 'Asma', 'Bushra', 'Nadia', 'Farzana', 'Shazia', 'Uzma', 'Sadia', 'Amna', 'Komal', 'Rukhsana', 'Naila', 'Sobia', 'Tahira'];
const MALE = ['Ahmed', 'Ali', 'Hassan', 'Usman', 'Bilal', 'Imran', 'Faisal', 'Kashif', 'Tariq', 'Naveed', 'Shahid', 'Asif', 'Zubair', 'Adnan', 'Waqas'];
const SURNAMES = ['Khan', 'Malik', 'Butt', 'Sheikh', 'Chaudhry', 'Qureshi', 'Raza', 'Hussain', 'Iqbal', 'Javed', 'Akhtar', 'Siddiqui', 'Mirza', 'Abbasi', 'Rana', 'Bhatti', 'Gill', 'Anwar'];
const RELATIONS = ['Husband', 'Mother', 'Brother', 'Sister', 'Father', 'Son'];
const REASONS = ['Antenatal check-up', 'Follow-up', 'Ultrasound review', 'Lab results review', 'Pain in abdomen', 'Fever', 'Routine check-up', null, null];

interface DoctorSeed {
  username: string;
  fullName: string;
  specialty: string;
  qualifications: string;
  fee: number;
  dept: string;
  /** Typical arrival delay (minutes) and spread — drives the punctuality report. */
  delay: [number, number];
  consultMinutes: number;
  /** Weekly clinic (local time). Today's slot is overridden by the live scenario. */
  weekly: { days: number[]; start: string; end: string; room: string };
}

const DOCTORS: DoctorSeed[] = [
  { username: 'dr.sana', fullName: 'Dr. Sana Malik', specialty: 'Gynaecology', qualifications: 'MBBS, FCPS (Obs & Gynae)', fee: 2500, dept: 'GYN', delay: [6, 5], consultMinutes: 9.5, weekly: { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '13:00', room: 'OPD Room 4' } },
  { username: 'dr.amina', fullName: 'Dr. Amina Qureshi', specialty: 'Obstetrics', qualifications: 'MBBS, MCPS, FCPS', fee: 3000, dept: 'GYN', delay: [18, 12], consultMinutes: 11, weekly: { days: [1, 3, 5, 6], start: '14:00', end: '18:00', room: 'OPD Room 5' } },
  { username: 'dr.farah', fullName: 'Dr. Farah Javed', specialty: 'Paediatrics', qualifications: 'MBBS, FCPS (Paeds)', fee: 2000, dept: 'PED', delay: [10, 8], consultMinutes: 7, weekly: { days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '14:00', room: 'Room 12' } },
  { username: 'dr.kamran', fullName: 'Dr. Kamran Raza', specialty: 'Internal Medicine', qualifications: 'MBBS, FCPS (Medicine)', fee: 2000, dept: 'MED', delay: [38, 18], consultMinutes: 6, weekly: { days: [1, 2, 3, 4, 5], start: '17:00', end: '21:00', room: 'Room 21' } },
];

const hhmm = (s: string) => {
  const [h, m] = s.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

async function hash(password: string) {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
}

async function resetQueues() {
  const connection = redisOptionsFromUrl(process.env.REDIS_URL ?? 'redis://localhost:6379');
  for (const name of Object.values(Queues)) {
    const q = new Queue(name, { connection });
    await q.obliterate({ force: true }).catch(() => undefined);
    await q.close();
  }
}

async function resetDatabase() {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

/** Message row mirroring what the platform would have sent. */
function message(template: MessageTemplateKey, to: string, name: string | null, vars: Record<string, string | number>, at: Date, entity: { type: string; id: number }, status: MessageStatus = MessageStatus.DELIVERED): Prisma.MessageCreateManyInput {
  const v = Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, String(x)]));
  return {
    provider: 'SIMULATOR',
    toPhone: to,
    recipientName: name,
    template,
    variables: v,
    body: renderTemplate(MESSAGE_TEMPLATES[template], v),
    status,
    providerMessageId: `sim-seed-${template}-${entity.type}-${entity.id}-${at.getTime()}-${int(0, 1e9)}`,
    attempts: 1,
    entityType: entity.type,
    entityId: entity.id,
    createdAt: at,
    sentAt: addMin(at, 0.05),
    deliveredAt: addMin(at, 0.1),
    readAt: status === MessageStatus.READ ? addMin(at, between(1, 30)) : null,
  };
}

async function main() {
  console.log('Resetting job queues and database…');
  await resetQueues();
  await resetDatabase();

  const now = new Date();
  const today = localDate(now);
  const passwordHash = await hash(DEMO_PASSWORD);

  // ───────── settings ─────────
  const settings = {
    hospitalName: 'Demo Teaching Hospital',
    helpline: '042-111-222-333',
    lateThresholdMinutes: 30,
    longDelayMinutes: 120,
    offerFreeReschedule: false,
    collectFeeAfterArrival: false,
    nearTurnThreshold: 3,
    defaultConsultMinutes: 8,
    complaintSlaHours: 48,
  };
  await prisma.setting.createMany({ data: Object.entries(settings).map(([key, value]) => ({ key, value })) });

  // ───────── departments ─────────
  const departments = {
    GYN: await prisma.department.create({ data: { name: 'Gynae & Obstetrics', code: 'GYN', block: 'Block B', floor: 'Basement', room: 'OPD Room 4', directions: 'next to the pharmacy', displayKey: 'demo-gyn-display-key-0001' } }),
    PED: await prisma.department.create({ data: { name: 'Paediatrics', code: 'PED', block: 'Block A', floor: 'Ground floor', room: 'Room 12', directions: 'opposite the main reception', displayKey: 'demo-ped-display-key-0002' } }),
    MED: await prisma.department.create({ data: { name: 'General Medicine', code: 'MED', block: 'Block C', floor: 'First floor', room: 'Room 21', directions: 'take the stairs beside the blood bank', displayKey: 'demo-med-display-key-0003' } }),
  };
  type DeptCode = keyof typeof departments;

  // ───────── staff ─────────
  const staff = async (username: string, fullName: string, role: Role, dept?: DeptCode, phone?: string) =>
    prisma.user.create({
      data: { username, fullName, role, phone, passwordHash, mustChangePassword: false, departmentId: dept ? departments[dept].id : null },
    });
  const admin = await staff('admin', 'System Administrator', Role.ADMIN);
  const manager = await staff('manager', 'Ayesha Siddiqui', Role.MANAGER, undefined, '+923001110001');
  const reception = await staff('reception', 'Bilal Ahmed', Role.RECEPTIONIST, undefined, '+923001110002');
  const nurse = await staff('nurse', 'Sister Rubina Khan', Role.NURSE, 'GYN', '+923001110003');

  const doctors = new Map<string, { id: number; seed: DoctorSeed }>();
  for (const d of DOCTORS) {
    const u = await prisma.user.create({
      data: {
        username: d.username,
        fullName: d.fullName,
        role: Role.DOCTOR,
        passwordHash,
        mustChangePassword: false,
        departmentId: departments[d.dept as DeptCode].id,
        doctorProfile: { create: { specialty: d.specialty, qualifications: d.qualifications, consultationFee: d.fee, avgConsultSeconds: Math.round(d.consultMinutes * 60) } },
      },
    });
    doctors.set(d.username, { id: u.id, seed: d });
  }
  const doc = (u: string) => doctors.get(u)!;
  await prisma.department.update({ where: { id: departments.GYN.id }, data: { headUserId: doc('dr.sana').id } });
  await prisma.department.update({ where: { id: departments.PED.id }, data: { headUserId: doc('dr.farah').id } });
  await prisma.department.update({ where: { id: departments.MED.id }, data: { headUserId: doc('dr.kamran').id } });

  // ───────── live scenario times (today, relative to now) ─────────
  const nowMinute = Math.round(((now.getTime() - localDateTimeToUtc(today, 0).getTime()) / 60_000) / 5) * 5;
  const window = (startOffset: number, length: number) => {
    const start = clamp(nowMinute + startOffset, 0, 1439 - 60);
    return { start, end: clamp(start + length, start + 30, 1439) };
  };
  const live = {
    'dr.sana': window(-45, 240),
    'dr.amina': window(-35, 240),
    'dr.farah': window(-60, 240),
    'dr.kamran': window(20, 180),
  } as const;
  const todayWeekday = weekdayOf(today);

  // ───────── weekly schedules ─────────
  const schedules = new Map<string, number>(); // `${doctor}:${weekday}` → schedule id
  for (const { id, seed } of doctors.values()) {
    const days = new Set([...seed.weekly.days, todayWeekday]);
    for (const weekday of days) {
      const isToday = weekday === todayWeekday;
      const w = isToday ? live[seed.username as keyof typeof live] : { start: hhmm(seed.weekly.start), end: hhmm(seed.weekly.end) };
      const s = await prisma.doctorSchedule.create({
        data: { doctorId: id, departmentId: departments[seed.dept as DeptCode].id, weekday, startMinute: w.start, endMinute: w.end, room: seed.weekly.room },
      });
      schedules.set(`${seed.username}:${weekday}`, s.id);
    }
  }

  // ───────── patients ─────────
  const patients: Array<{ id: number; fullName: string; phone: string; whatsappOptIn: boolean; gender: Gender }> = [];
  for (let i = 0; i < 90; i++) {
    const female = i < 70;
    const fullName = `${pick(female ? FEMALE : MALE)} ${pick(SURNAMES)}`;
    const phone = `+92300${String(2_000_000 + i * 137).padStart(7, '0')}`;
    const whatsappOptIn = chance(0.88);
    const cnicDigits = `35202${String(1_000_000 + i * 7919).slice(0, 7)}${female ? 2 : 1}`;
    const p = await prisma.patient.create({
      data: {
        fullName,
        phone,
        cnic: chance(0.7) ? `${cnicDigits.slice(0, 5)}-${cnicDigits.slice(5, 12)}-${cnicDigits.slice(12)}` : null,
        gender: female ? Gender.FEMALE : Gender.MALE,
        dateOfBirth: dateOnly.toDb(`${int(1965, 2003)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`),
        whatsappOptIn,
        optInAt: whatsappOptIn ? new Date(now.getTime() - 40 * 86_400_000) : null,
      },
    });
    patients.push({ id: p.id, fullName, phone, whatsappOptIn, gender: p.gender! });
  }
  const females = patients.filter((p) => p.gender === Gender.FEMALE);
  const patientsFor = (dept: string) => (dept === 'GYN' ? females : patients);

  const messages: Prisma.MessageCreateManyInput[] = [];
  const locationOf = (dept: DeptCode, room: string) => {
    const d = departments[dept];
    return `${d.block}, ${d.floor}, ${room} — ${d.directions}`;
  };

  // ───────── history: past 30 days ─────────
  console.log(`Generating ${HISTORY_DAYS} days of clinic history…`);
  for (let back = HISTORY_DAYS; back >= 1; back--) {
    const date = addDays(today, -back);
    const weekday = weekdayOf(date);
    for (const { id: doctorId, seed } of doctors.values()) {
      if (!seed.weekly.days.includes(weekday)) continue;
      const scheduleId = schedules.get(`${seed.username}:${weekday}`) ?? null;
      const start = localDateTimeToUtc(date, hhmm(seed.weekly.start));
      const end = localDateTimeToUtc(date, hhmm(seed.weekly.end));
      const delay = clamp(Math.round(normal(seed.delay[0], seed.delay[1])), 0, 150);
      const arrivedAt = addMin(start, delay);
      const lateNotified = delay >= settings.lateThresholdMinutes;

      const session = await prisma.clinicSession.create({
        data: {
          doctorId,
          departmentId: departments[seed.dept as DeptCode].id,
          scheduleId,
          date: dateOnly.toDb(date),
          scheduledStart: start,
          scheduledEnd: end,
          room: seed.weekly.room,
          status: SessionStatus.CLOSED,
          arrivedAt,
          arrivedById: doctorId,
          leftAt: addMin(end, int(-10, 25)),
          lateNotifiedAt: lateNotified ? addMin(start, settings.lateThresholdMinutes) : null,
        },
      });

      const count = int(9, 17);
      let cursor = arrivedAt;
      const tokens: Prisma.QueueTokenCreateManyInput[] = [];
      const pool = patientsFor(seed.dept);
      for (let n = 1; n <= count; n++) {
        const patient = pick(pool);
        const roll = rand();
        const status = roll < 0.85 ? TokenStatus.DONE : roll < 0.93 ? TokenStatus.NO_SHOW : TokenStatus.CANCELLED;
        const checkedInAt = status === TokenStatus.CANCELLED ? null : addMin(start, -20 + n * seed.consultMinutes * 0.75 + between(-8, 8));
        let consultStartedAt: Date | null = null;
        let consultEndedAt: Date | null = null;
        if (status === TokenStatus.DONE && checkedInAt) {
          consultStartedAt = cursor > checkedInAt ? cursor : checkedInAt;
          consultEndedAt = addMin(consultStartedAt, clamp(normal(seed.consultMinutes, 2.5), 2.5, 30));
          cursor = addMin(consultEndedAt, between(0.5, 2));
        }
        tokens.push({
          sessionId: session.id,
          patientId: patient.id,
          tokenNo: n,
          status,
          channel: pick([BookingChannel.RECEPTION, BookingChannel.RECEPTION, BookingChannel.PHONE, BookingChannel.WALK_IN]),
          reason: pick(REASONS),
          issuedById: reception.id,
          checkedInAt,
          calledAt: consultStartedAt ? addMin(consultStartedAt, -1) : null,
          consultStartedAt,
          consultEndedAt,
          nearTurnNotifiedAt: consultStartedAt ? addMin(consultStartedAt, -3 * seed.consultMinutes) : null,
          createdAt: addMin(start, -int(60, 60 * 48)),
        });
      }
      await prisma.queueToken.createMany({ data: tokens });
      await prisma.clinicSession.update({ where: { id: session.id }, data: { nextTokenNo: count + 1 } });

      const created = await prisma.queueToken.findMany({ where: { sessionId: session.id }, include: { patient: true } });
      for (const t of created) {
        if (!t.patient.whatsappOptIn) continue;
        messages.push(
          message('TOKEN_ISSUED', t.patient.phone, t.patient.fullName, {
            patientName: t.patient.fullName, tokenNo: t.tokenNo, doctorName: seed.fullName, date: formatLocalDate(start), time: formatLocalTime(start),
            location: locationOf(seed.dept as DeptCode, seed.weekly.room), eta: `about ${Math.max(5, Math.round((t.tokenNo - 1) * seed.consultMinutes / 5) * 5)} min`,
          }, t.createdAt, { type: 'QueueToken', id: t.id }, chance(0.7) ? MessageStatus.READ : MessageStatus.DELIVERED),
        );
        if (lateNotified && t.status !== TokenStatus.CANCELLED) {
          messages.push(message('DOCTOR_LATE', t.patient.phone, t.patient.fullName, { patientName: t.patient.fullName, doctorName: seed.fullName }, addMin(start, 30), { type: 'QueueToken', id: t.id }));
        }
      }
    }
  }

  // ───────── today: live scenario ─────────
  console.log('Creating today’s live clinics…');
  const todaySession = async (username: keyof typeof live, status: SessionStatus, arrivedAfter: number | null, extra: Partial<Prisma.ClinicSessionUncheckedCreateInput> = {}) => {
    const { id: doctorId, seed } = doc(username);
    const w = live[username];
    const start = localDateTimeToUtc(today, w.start);
    return prisma.clinicSession.create({
      data: {
        doctorId,
        departmentId: departments[seed.dept as DeptCode].id,
        scheduleId: schedules.get(`${username}:${todayWeekday}`),
        date: dateOnly.toDb(today),
        scheduledStart: start,
        scheduledEnd: localDateTimeToUtc(today, w.end),
        room: seed.weekly.room,
        status,
        arrivedAt: arrivedAfter === null ? null : addMin(start, arrivedAfter),
        arrivedById: arrivedAfter === null ? null : doctorId,
        ...extra,
      },
    });
  };

  /** Creates tokens with the given statuses (in token order) and their message history. */
  const fillQueue = async (sessionId: number, username: keyof typeof live, statuses: TokenStatus[], startedAt: Date | null) => {
    const { seed } = doc(username);
    const session = await prisma.clinicSession.findUniqueOrThrow({ where: { id: sessionId } });
    const used = new Set<number>();
    let cursor = startedAt ?? session.scheduledStart;
    for (const [i, status] of statuses.entries()) {
      let patient = pick(patientsFor(seed.dept));
      while (used.has(patient.id)) patient = pick(patientsFor(seed.dept));
      used.add(patient.id);
      const tokenNo = i + 1;
      const createdAt = addMin(session.scheduledStart, -int(90, 60 * 30));
      const arrived = status !== TokenStatus.BOOKED && status !== TokenStatus.CANCELLED;
      const checkedInAt = arrived ? new Date(Math.min(now.getTime() - 60_000, addMin(session.scheduledStart, -15 + i * 4).getTime())) : null;
      let consultStartedAt: Date | null = null;
      let consultEndedAt: Date | null = null;
      let calledAt: Date | null = null;
      if (status === TokenStatus.DONE) {
        consultStartedAt = cursor;
        consultEndedAt = addMin(cursor, clamp(normal(seed.consultMinutes, 2), 3, 20));
        calledAt = addMin(consultStartedAt, -1);
        cursor = addMin(consultEndedAt, 1);
      } else if (status === TokenStatus.IN_CONSULT) {
        consultStartedAt = new Date(Math.min(now.getTime() - 3 * 60_000, cursor.getTime()));
        calledAt = addMin(consultStartedAt, -1);
      }
      const t = await prisma.queueToken.create({
        data: {
          sessionId, patientId: patient.id, tokenNo, status, reason: pick(REASONS), issuedById: reception.id,
          channel: arrived && i > 8 ? BookingChannel.WALK_IN : pick([BookingChannel.RECEPTION, BookingChannel.PHONE]),
          checkedInAt, calledAt, consultStartedAt, consultEndedAt, createdAt,
          nearTurnNotifiedAt: status === TokenStatus.DONE || status === TokenStatus.IN_CONSULT ? calledAt && addMin(calledAt, -20) : null,
        },
      });
      if (patient.whatsappOptIn) {
        messages.push(message('TOKEN_ISSUED', patient.phone, patient.fullName, {
          patientName: patient.fullName, tokenNo, doctorName: seed.fullName, date: formatLocalDate(session.scheduledStart), time: formatLocalTime(session.scheduledStart),
          location: locationOf(seed.dept as DeptCode, seed.weekly.room), eta: `about ${Math.max(5, Math.round((i * seed.consultMinutes) / 5) * 5)} min`,
        }, createdAt, { type: 'QueueToken', id: t.id }, MessageStatus.READ));
        if (calledAt) {
          messages.push(message('NEAR_TURN', patient.phone, patient.fullName, { patientName: patient.fullName, tokenNo, ahead: 2, location: locationOf(seed.dept as DeptCode, seed.weekly.room) }, addMin(calledAt, -20), { type: 'QueueToken', id: t.id }, MessageStatus.READ));
          messages.push(message('YOUR_TURN', patient.phone, patient.fullName, { patientName: patient.fullName, tokenNo, location: locationOf(seed.dept as DeptCode, seed.weekly.room) }, calledAt, { type: 'QueueToken', id: t.id }, MessageStatus.READ));
        }
      }
    }
    await prisma.clinicSession.update({ where: { id: sessionId }, data: { nextTokenNo: statuses.length + 1 } });
  };

  const D = TokenStatus.DONE, C = TokenStatus.IN_CONSULT, W = TokenStatus.WAITING, B = TokenStatus.BOOKED;

  // Gynae — Dr. Sana: arrived 7 min late, clinic moving.
  const sana = await todaySession('dr.sana', SessionStatus.ACTIVE, 7);
  await fillQueue(sana.id, 'dr.sana', [D, D, D, C, W, W, W, W, W, B, B, B, B, B], sana.arrivedAt);

  // Gynae — Dr. Amina: 35 min past start, not here; patients were already warned.
  const aminaStart = localDateTimeToUtc(today, live['dr.amina'].start);
  const amina = await todaySession('dr.amina', SessionStatus.SCHEDULED, null, { lateNotifiedAt: addMin(aminaStart, settings.lateThresholdMinutes) });
  await fillQueue(amina.id, 'dr.amina', [W, W, W, B, B, B, B, B, B], null);
  for (const t of await prisma.queueToken.findMany({ where: { sessionId: amina.id }, include: { patient: true } })) {
    if (t.patient.whatsappOptIn) {
      messages.push(message('DOCTOR_LATE', t.patient.phone, t.patient.fullName, { patientName: t.patient.fullName, doctorName: doc('dr.amina').seed.fullName }, amina.lateNotifiedAt!, { type: 'QueueToken', id: t.id }, MessageStatus.READ));
    }
  }

  // Paeds — Dr. Farah: in clinic.
  const farah = await todaySession('dr.farah', SessionStatus.ACTIVE, 12);
  await fillQueue(farah.id, 'dr.farah', [D, D, D, D, D, C, W, W, W, B, B], farah.arrivedAt);

  // Medicine — Dr. Kamran: starts in 20 minutes.
  const kamran = await todaySession('dr.kamran', SessionStatus.SCHEDULED, null);
  await fillQueue(kamran.id, 'dr.kamran', [B, B, B, B, B, B], null);

  // ───────── admissions ─────────
  console.log('Creating admissions and attendant updates…');
  const admissionsSeed = [
    { ward: 'Labour Ward', bed: 'L-3', hoursAgo: 9, updates: [[AttendantUpdateType.IN_THEATRE, 'Caesarean section in progress.', 150], [AttendantUpdateType.DELIVERED, 'Baby girl, 3.1 kg. Mother and baby are stable.', 95]] },
    { ward: 'Gynae Ward', bed: 'G-11', hoursAgo: 30, updates: [[AttendantUpdateType.MEDICINE_NEEDED, 'Inj. Ceftriaxone 1g × 2 (from the hospital pharmacy).', 300], [AttendantUpdateType.READY_FOR_DISCHARGE, '4:00 PM tomorrow', 40]] },
    { ward: 'Labour Ward', bed: 'L-1', hoursAgo: 3, updates: [] },
    { ward: 'Gynae Ward', bed: 'G-4', hoursAgo: 50, updates: [[AttendantUpdateType.OUT_OF_THEATRE, '', 1500]] },
  ] as const;
  for (const a of admissionsSeed) {
    const patient = pick(females.filter((p) => p.whatsappOptIn));
    const attendantName = `${pick(MALE)} ${patient.fullName.split(' ')[1]}`;
    const attendantPhone = `+92321${String(int(1_000_000, 9_999_999))}`;
    const adm = await prisma.admission.create({
      data: {
        patientId: patient.id, departmentId: departments.GYN.id, ward: a.ward, bed: a.bed, status: AdmissionStatus.ADMITTED,
        admittedAt: addMin(now, -a.hoursAgo * 60), admittedById: nurse.id,
        attendantName, attendantPhone, attendantRelation: 'Husband', attendantOptIn: true,
      },
    });
    for (const [type, detail, minutesAgo] of a.updates) {
      const text =
        type === AttendantUpdateType.DELIVERED ? `Delivered. ${detail}` :
        type === AttendantUpdateType.IN_THEATRE ? `${patient.fullName} has been taken to the operation theatre. ${detail}` :
        type === AttendantUpdateType.MEDICINE_NEEDED ? `Please buy the following and bring it to ${a.ward}: ${detail}` :
        type === AttendantUpdateType.READY_FOR_DISCHARGE ? `${patient.fullName} will be ready for discharge at ${detail}. Please come to ${a.ward} to complete the formalities.` :
        `${patient.fullName} is out of theatre and has been moved to recovery.`;
      const at = addMin(now, -minutesAgo);
      const m = await prisma.message.create({
        data: message('ATTENDANT_UPDATE', attendantPhone, attendantName, { attendantName, patientName: patient.fullName, update: text }, at, { type: 'Admission', id: adm.id }, MessageStatus.READ) as Prisma.MessageUncheckedCreateInput,
      });
      await prisma.attendantUpdate.create({ data: { admissionId: adm.id, type, text, sentById: nurse.id, messageId: m.id, createdAt: at } });
    }
  }
  // A few discharged admissions for history.
  for (let i = 0; i < 6; i++) {
    const patient = pick(females);
    await prisma.admission.create({
      data: {
        patientId: patient.id, departmentId: departments.GYN.id, ward: pick(['Gynae Ward', 'Labour Ward']), bed: `G-${int(1, 20)}`,
        status: AdmissionStatus.DISCHARGED, admittedAt: addMin(now, -int(4, 25) * 1440), dischargedAt: addMin(now, -int(1, 3) * 1440),
        admittedById: nurse.id, attendantName: `${pick(MALE)} ${pick(SURNAMES)}`, attendantPhone: `+92321${String(int(1_000_000, 9_999_999))}`,
        attendantRelation: pick(RELATIONS), attendantOptIn: true,
      },
    });
  }

  // ───────── QR locations ─────────
  const qr = async (code: string, label: string, type: QrLocationType, dept?: DeptCode) =>
    prisma.qrLocation.create({ data: { code, label, type, departmentId: dept ? departments[dept].id : null } });
  const qrs = {
    gynWait: await qr('gyn-opd-waiting', 'Gynae OPD waiting area', QrLocationType.WAITING_AREA, 'GYN'),
    labour: await qr('labour-ward', 'Labour Ward', QrLocationType.WARD, 'GYN'),
    gynWash: await qr('gyn-basement-washroom', 'Gynae basement washroom', QrLocationType.WASHROOM, 'GYN'),
    pedWait: await qr('paeds-opd-waiting', 'Paeds OPD waiting area', QrLocationType.WAITING_AREA, 'PED'),
    medWait: await qr('medical-opd-waiting', 'Medical OPD waiting area', QrLocationType.WAITING_AREA, 'MED'),
    lobby: await qr('main-lobby', 'Main lobby', QrLocationType.OTHER),
  };

  // ───────── complaints ─────────
  console.log('Creating complaint history…');
  const COMPLAINTS: Array<{ text: string; qr: keyof typeof qrs; staff?: string }> = [
    { text: 'Waited 3 hours for the doctor. Nobody at reception could tell us when she would come.', qr: 'gynWait' },
    { text: 'The guard at gate 2 did not let my mother in but let another family in after they talked to him privately.', qr: 'labour', staff: 'Guard at gate 2' },
    { text: 'No water in the washroom since morning.', qr: 'gynWash' },
    { text: 'Reception gave us the wrong timing for the doctor. We came at 9 but OPD started at 11.', qr: 'gynWait', staff: 'Reception counter' },
    { text: 'Was asked to buy medicine from outside although it was available in the hospital pharmacy.', qr: 'labour' },
    { text: 'Fan not working in the waiting area, very hot for pregnant women.', qr: 'gynWait' },
    { text: 'Doctor left before our test reports came back and we were told to come again tomorrow.', qr: 'medWait' },
    { text: 'Staff were rude when I asked about my wife’s condition.', qr: 'labour', staff: 'Night shift nurse' },
    { text: 'Child waited very long even with high fever. Emergency cases should be seen first.', qr: 'pedWait' },
    { text: 'Called the helpline three times, nobody picked up.', qr: 'lobby' },
    { text: 'Washroom is dirty and there is no soap.', qr: 'gynWash' },
    { text: 'Guard was asking for money to let the attendant inside.', qr: 'labour', staff: 'Guard at gate 2' },
    { text: 'Doctor arrived at 12:30 though the card says 10:00.', qr: 'medWait' },
    { text: 'We were not told the total charges before admission. Bill was much higher than expected.', qr: 'labour' },
    { text: 'Reception staff was talking on the phone and ignored the queue.', qr: 'gynWait', staff: 'Reception counter' },
    { text: 'Nobody told us which floor the ultrasound room is on.', qr: 'lobby' },
    { text: 'Long queue at the paeds counter, only one person handling tokens.', qr: 'pedWait' },
    { text: 'Water cooler in the waiting area is not working.', qr: 'medWait' },
  ];
  const yearCounters = new Map<number, number>();
  for (let i = 0; i < 46; i++) {
    const tpl = COMPLAINTS[i % COMPLAINTS.length]!;
    const location = qrs[tpl.qr];
    const daysAgo = i < 40 ? between(3, 58) : between(0.05, 2.5);
    const createdAt = addMin(now, -daysAgo * 1440);
    const dueAt = addMin(createdAt, settings.complaintSlaHours * 60);
    const dept = location.departmentId;
    const head = dept ? (await prisma.department.findUniqueOrThrow({ where: { id: dept } })).headUserId : null;
    const year = createdAt.getUTCFullYear();
    const seq = (yearCounters.get(year) ?? 0) + 1;
    yearCounters.set(year, seq);

    const lateResolution = chance(0.25);
    const resolved = i < 40 && !(i % 13 === 0);
    const resolvedAt = resolved ? addMin(createdAt, (lateResolution ? between(50, 120) : between(2, 40)) * 60) : null;
    const escalatedAt = (resolved && lateResolution) || (!resolved && dueAt < now) ? dueAt : null;
    const phone = chance(0.6) ? pick(patients).phone : null;

    const c = await prisma.complaint.create({
      data: {
        ticketNo: `CMP-${String(year).slice(2)}-${String(seq).padStart(5, '0')}`,
        description: tpl.text,
        phone,
        staffNamed: tpl.staff ?? null,
        status: resolved ? ComplaintStatus.RESOLVED : i % 2 ? ComplaintStatus.IN_PROGRESS : ComplaintStatus.OPEN,
        departmentId: dept,
        qrLocationId: location.id,
        assigneeId: head,
        dueAt,
        escalatedAt,
        resolution: resolved ? pick(['Washroom repaired and cleaning schedule posted.', 'Staff member counselled; visitor policy re-briefed to all guards.', 'Doctor’s OPD timings corrected on the board and in the system.', 'Fan replaced the same day.', 'Apology conveyed; reception staff trained on queue handling.', 'Medicine stock restocked; pharmacy now checks before referring outside.']) : null,
        resolvedAt,
        createdAt,
      },
    });
    const events: Prisma.ComplaintEventCreateManyInput[] = [
      { complaintId: c.id, type: ComplaintEventType.CREATED, note: `Submitted via QR — ${location.label}`, createdAt },
    ];
    if (head) events.push({ complaintId: c.id, type: ComplaintEventType.ASSIGNED, note: 'Auto-assigned to the department head', createdAt: addMin(createdAt, 0.1) });
    if (c.status !== ComplaintStatus.OPEN) events.push({ complaintId: c.id, type: ComplaintEventType.STATUS_CHANGED, note: 'Investigation started', actorId: head ?? manager.id, createdAt: addMin(createdAt, between(30, 300)) });
    if (escalatedAt) events.push({ complaintId: c.id, type: ComplaintEventType.ESCALATED, note: 'Deadline passed — escalated to the administrator', createdAt: escalatedAt });
    if (resolvedAt) events.push({ complaintId: c.id, type: ComplaintEventType.RESOLVED, note: c.resolution, actorId: head ?? manager.id, createdAt: resolvedAt });
    await prisma.complaintEvent.createMany({ data: events });
    if (phone) {
      messages.push(message('COMPLAINT_RECEIVED', phone, null, { ticketNo: c.ticketNo, hours: settings.complaintSlaHours }, addMin(createdAt, 0.2), { type: 'Complaint', id: c.id }));
      if (resolvedAt) messages.push(message('COMPLAINT_RESOLVED', phone, null, { ticketNo: c.ticketNo, resolution: c.resolution! }, resolvedAt, { type: 'Complaint', id: c.id }, MessageStatus.READ));
    }
  }
  for (const [year, value] of yearCounters) await prisma.counter.create({ data: { key: `complaint-${year}`, value } });

  // ───────── full platform: labs, pharmacy, billing, visitors, claims, faults, feedback, directory ─────────
  console.log('Creating labs, pharmacy, billing, visitors, claims, faults, feedback and directory data…');
  await seedExtended({
    now,
    today,
    departments,
    doctorId: (u: string) => doc(u).id,
    patients,
    females,
    staffIds: { admin: admin.id, manager: manager.id, reception: reception.id, nurse: nurse.id, passwordHash },
    sanaSessionId: sana.id,
    qrs,
    messages,
  });

  // ───────── messages + notifications ─────────
  console.log(`Writing ${messages.length} historical messages…`);
  for (let i = 0; i < messages.length; i += 1000) await prisma.message.createMany({ data: messages.slice(i, i + 1000) });

  await prisma.notification.createMany({
    data: [
      { userId: reception.id, title: 'Dr. Amina Qureshi has not checked in', body: 'Booked patients were told the doctor is running late.', link: `/opd/sessions/${amina.id}`, createdAt: amina.lateNotifiedAt! },
      { userId: nurse.id, title: 'Dr. Amina Qureshi has not checked in', body: 'Booked patients were told the doctor is running late.', link: `/opd/sessions/${amina.id}`, createdAt: amina.lateNotifiedAt! },
      { userId: manager.id, title: 'Dr. Amina Qureshi has not checked in', body: 'Booked patients were told the doctor is running late.', link: `/opd/sessions/${amina.id}`, createdAt: amina.lateNotifiedAt! },
    ],
  });

  console.log('\n✔ Demo data ready.\n');
  console.log(`  Password for every account: ${DEMO_PASSWORD}\n`);
  console.log('  admin      – administrator          manager    – management dashboard');
  console.log('  reception  – reception desk         nurse      – Gynae nurse desk');
  console.log('  dr.sana    – Gynae (in clinic)      dr.amina   – Gynae (running late)');
  console.log('  dr.farah   – Paeds (in clinic)      dr.kamran  – Medicine (starts soon)');
  console.log('  lab        – lab technician         pharmacy   – pharmacist\n');
  console.log(`  TV screen (Gynae):  /tv/${departments.GYN.id}?key=${departments.GYN.displayKey}`);
  console.log('  Complaint QR form:  /c/gyn-opd-waiting   Fault QR form: /c/gyn-basement-washroom\n');
}

// ═════════════════════════════ extended demo data ═════════════════════════════

interface ExtendedCtx {
  now: Date;
  today: string;
  departments: Record<'GYN' | 'PED' | 'MED', { id: number }>;
  doctorId: (username: string) => number;
  patients: Array<{ id: number; fullName: string; phone: string; whatsappOptIn: boolean }>;
  females: Array<{ id: number; fullName: string; phone: string; whatsappOptIn: boolean }>;
  staffIds: { admin: number; manager: number; reception: number; nurse: number; passwordHash: string };
  sanaSessionId: number;
  qrs: Record<string, { id: number; label: string }>;
  messages: Prisma.MessageCreateManyInput[];
}

async function seedExtended(c: ExtendedCtx) {
  const { now, departments: D, doctorId, staffIds: S, messages } = c;
  const sana = doctorId('dr.sana');
  const amina = doctorId('dr.amina');
  const user = (username: string, fullName: string, role: Role, phone?: string) =>
    prisma.user.create({ data: { username, fullName, role, phone, passwordHash: S.passwordHash, mustChangePassword: false } });
  const lab = await user('lab', 'Imran Shah (Lab)', Role.LAB_TECH);
  const pharmacist = await user('pharmacy', 'Nadia Pervez (Pharmacy)', Role.PHARMACIST);
  // Gate scanning is done at the reception desk; fault tickets are handled by the administrator.
  const guard = { id: S.reception };
  const maint = { id: S.admin };

  // Departments: on-duty doctor and visiting rules.
  await prisma.department.update({ where: { id: D.GYN.id }, data: { onDutyDoctorId: amina, visitingStartMinute: 8 * 60, visitingEndMinute: 20 * 60, maxVisitorsPerPatient: 2 } });
  await prisma.department.update({ where: { id: D.PED.id }, data: { visitingStartMinute: 9 * 60, visitingEndMinute: 21 * 60, maxVisitorsPerPatient: 2 } });

  // ── Service directory & information topics (one source for reception and WhatsApp) ──
  const svc = (name: string, category: Prisma.ServiceItemCreateInput['category'], o: Partial<Prisma.ServiceItemUncheckedCreateInput>, sortOrder: number) =>
    prisma.serviceItem.create({ data: { name, category, sortOrder, ...o } });
  await svc('Emergency', 'EMERGENCY', { location: 'Block A, Ground floor — main gate entrance', timings: 'Open 24 hours', phone: '042-111-222-911', keywords: 'accident, urgent, casualty' }, 1);
  await svc('Blood bank', 'BLOOD_BANK', { location: 'Block C, Ground floor — behind the laboratory', timings: '24 hours (donations 9 am – 5 pm)', fee: 1500, keywords: 'blood, donor, plasma, platelets' }, 2);
  await svc('Dialysis unit', 'DIALYSIS', { location: 'Block C, Second floor', timings: 'Mon–Sat, 8 am – 8 pm (by appointment)', fee: 4500, keywords: 'kidney, renal, haemodialysis' }, 3);
  await svc('Ultrasound', 'DIAGNOSTIC', { departmentId: D.GYN.id, location: 'Block B, Basement — Room 6', timings: 'Daily, 9 am – 4 pm', fee: 2500, keywords: 'scan, pregnancy, obstetric scan' }, 4);
  await svc('X-ray', 'DIAGNOSTIC', { location: 'Block A, Ground floor — Radiology', timings: '24 hours', fee: 1200, keywords: 'radiology, chest x-ray' }, 5);
  await svc('Laboratory (blood tests)', 'DIAGNOSTIC', { location: 'Block C, Ground floor', timings: 'Samples 7 am – 9 pm; reports on WhatsApp', fee: null, keywords: 'cbc, sugar, urine, test, lab' }, 6);
  await svc('Hospital pharmacy', 'PHARMACY', { location: 'Block B, Basement — next to Gynae OPD', timings: 'Open 24 hours', keywords: 'medicine, chemist' }, 7);
  await svc('Gynae & Obstetrics OPD', 'CLINIC', { departmentId: D.GYN.id, location: 'Block B, Basement, OPD Room 4 — next to the pharmacy', timings: 'Mon–Sat, 9 am – 1 pm and 2 pm – 6 pm', fee: 2500, keywords: 'pregnancy, antenatal, women' }, 8);
  await svc('Paediatrics OPD', 'CLINIC', { departmentId: D.PED.id, location: 'Block A, Ground floor, Room 12', timings: 'Mon–Sat, 10 am – 2 pm', fee: 2000, keywords: 'children, child, baby, vaccination' }, 9);
  await svc('Vaccination (EPI)', 'CLINIC', { departmentId: D.PED.id, location: 'Block A, Ground floor, Room 14', timings: 'Mon–Sat, 9 am – 1 pm', fee: 0, keywords: 'vaccine, polio, injection, epi' }, 10);
  await prisma.infoTopic.createMany({
    data: [
      {
        key: 'sehat-card',
        title: 'Sehat card (Punjab & KPK)',
        body: 'We accept the Punjab and KPK Sehat cards for admissions, deliveries and surgery. Bring the patient’s original CNIC (and the head of family’s CNIC) to the Sehat desk next to reception. We check eligibility on the spot. Covered treatment is cashless — do not pay for covered medicines or procedures. Keep all discharge papers: we will remind you on WhatsApp before each claim deadline.',
      },
      {
        key: 'visiting-rules',
        title: 'Visiting rules',
        body: 'Each admitted patient can register visitors; every visitor gets a QR pass on WhatsApp to show at the gate. Exceptions outside visiting hours need approval from the ward nurse or management and are recorded with their name.',
      },
    ],
  });

  // ── Care packages ──
  const pkgNormal = await prisma.carePackage.create({
    data: {
      name: 'Normal delivery', departmentId: D.GYN.id, price: 45000,
      inclusions: ['Labour room and delivery charges', '24-hour stay in a general ward bed', 'Routine medicines and consumables', 'Newborn check-up by a paediatrician', 'Consultant gynaecologist fee'],
      exclusions: ['Blood transfusion', 'NICU admission', 'Private room upgrade', 'Medicines bought outside on request'],
    },
  });
  const pkgCsec = await prisma.carePackage.create({
    data: {
      name: 'C-section (caesarean)', departmentId: D.GYN.id, price: 120000,
      inclusions: ['Operation theatre and anaesthesia', '3-day stay in a general ward bed', 'Routine post-operative medicines', 'Consultant surgeon and anaesthetist fees', 'Newborn check-up'],
      exclusions: ['Blood transfusion', 'NICU admission', 'Extra days beyond 3', 'Private room upgrade'],
    },
  });
  await prisma.carePackage.create({
    data: {
      name: 'Antenatal care (9 visits)', departmentId: D.GYN.id, price: 15000,
      inclusions: ['9 consultant visits', '2 routine ultrasounds', 'Routine blood and urine tests'],
      exclusions: ['Specialised scans', 'Medicines'],
    },
  });

  // ── Pharmacy ──
  const meds = [
    ['Panadol', 'Paracetamol', 'Tablet', '500 mg', 900, 100],
    ['Calpol', 'Paracetamol', 'Syrup', '120 mg/5 ml', 60, 20],
    ['Augmentin', 'Amoxicillin + clavulanate', 'Tablet', '625 mg', 14, 30],
    ['Amclav', 'Amoxicillin + clavulanate', 'Tablet', '625 mg', 220, 30],
    ['Rocephin', 'Ceftriaxone', 'Injection', '1 g', 0, 20],
    ['Oxidil', 'Ceftriaxone', 'Injection', '1 g', 85, 20],
    ['Flagyl', 'Metronidazole', 'Tablet', '400 mg', 300, 50],
    ['Ferrous sulphate', 'Iron', 'Tablet', '200 mg', 500, 80],
    ['Folic acid', 'Folic acid', 'Tablet', '5 mg', 640, 80],
    ['Calcium + D3', 'Calcium carbonate + vitamin D3', 'Tablet', '600 mg', 18, 40],
    ['Methergine', 'Methylergometrine', 'Injection', '0.2 mg', 40, 10],
    ['Syntocinon', 'Oxytocin', 'Injection', '5 IU', 55, 15],
    ['Brufen', 'Ibuprofen', 'Tablet', '400 mg', 350, 50],
    ['Risek', 'Omeprazole', 'Capsule', '20 mg', 260, 40],
    ['ORS', 'Oral rehydration salts', 'Sachet', null, 12, 50],
  ] as const;
  const medIds = new Map<string, number>();
  for (const [name, generic, form, strength, stock, reorderLevel] of meds) {
    const m = await prisma.medicine.create({
      data: { name, generic, form, strength, stock, reorderLevel, unitPrice: between(5, 400).toFixed(0), lowStockNotifiedAt: stock <= reorderLevel ? addMin(now, -int(60, 2000)) : null },
    });
    medIds.set(name, m.id);
    await prisma.stockMovement.create({ data: { medicineId: m.id, change: stock + int(50, 400), reason: 'RESTOCK', byId: pharmacist.id, createdAt: addMin(now, -int(3, 20) * 1440) } });
  }

  // ── Health cards on some patients (Punjab CNICs start with 3) ──
  const carded = c.patients.filter((_, i) => i % 3 === 0).slice(0, 25);
  for (const p of carded) {
    const eligible = chance(0.85);
    await prisma.patient.update({
      where: { id: p.id },
      data: {
        healthCard: 'SEHAT_PUNJAB',
        healthCardNumber: `PB-${int(100000, 999999)}`,
        cnic: `35202-${int(1_000_000, 9_999_999)}-${int(1, 9)}`,
        eligibility: eligible ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
        eligibilityNote: eligible
          ? `Family covered under the Punjab Sehat card programme. Remaining coverage: Rs ${(int(40, 100) * 10_000).toLocaleString('en-PK')}. (simulated check)`
          : 'Yearly coverage for this family has been used up. (simulated check)',
        eligibilityCheckedAt: addMin(now, -int(60, 20_000)),
      },
    });
  }

  // ── Labs, referrals & prescriptions on today's Gynae clinic (Dr. Sana) ──
  const sanaTokens = await prisma.queueToken.findMany({ where: { sessionId: c.sanaSessionId }, include: { patient: true }, orderBy: { tokenNo: 'asc' } });
  const done = sanaTokens.filter((t) => t.status === 'DONE');
  const labPlan: Array<[string, 'ORDERED' | 'SAMPLE_COLLECTED' | 'REPORT_READY']> = [
    ['CBC (complete blood count)', 'SAMPLE_COLLECTED'],
    ['Obstetric ultrasound', 'ORDERED'],
    ['Urine R/E', 'REPORT_READY'],
  ];
  for (const [i, t] of done.slice(0, 3).entries()) {
    const [testName, status] = labPlan[i]!;
    const createdAt = t.consultEndedAt ?? addMin(now, -30);
    const ready = status === 'REPORT_READY';
    const token = ready ? `demo-report-${t.id}` : null;
    const o = await prisma.labOrder.create({
      data: {
        patientId: t.patientId, tokenId: t.id, orderedById: sana, assignedDoctorId: sana, testName, status, createdAt,
        sampleCollectedAt: status === 'ORDERED' ? null : addMin(createdAt, 10),
        resultText: ready ? 'Pus cells 2–3/HPF, RBCs nil, protein nil, sugar nil. No growth suggestive of infection.' : null,
        reportToken: token, reportReadyAt: ready ? addMin(createdAt, 35) : null, reportedById: ready ? lab.id : null,
      },
    });
    if (ready && t.patient.whatsappOptIn) {
      messages.push(message('RESULTS_READY', t.patient.phone, t.patient.fullName, { patientName: t.patient.fullName, testName, link: `http://localhost:5173/r/${token}` }, addMin(createdAt, 35), { type: 'LabOrder', id: o.id }, MessageStatus.READ));
    }
  }
  if (done[0]) {
    await prisma.referral.create({ data: { patientId: done[0].patientId, tokenId: done[0].id, fromDoctorId: sana, toDepartmentId: D.MED.id, reason: 'Raised blood pressure in pregnancy — physician opinion for antihypertensive choice.' } });
  }
  for (const t of done.slice(0, 2)) {
    const items = [
      { medicineId: medIds.get('Ferrous sulphate'), medicineName: 'Ferrous sulphate 200 mg', dose: '1 tablet twice a day after meals', quantity: 60, inStockAtPrescribing: true },
      { medicineId: medIds.get('Folic acid'), medicineName: 'Folic acid 5 mg', dose: '1 tablet daily', quantity: 30, inStockAtPrescribing: true },
      { medicineId: medIds.get('Calcium + D3'), medicineName: 'Calcium + D3 600 mg', dose: '1 tablet daily', quantity: 30, inStockAtPrescribing: false },
    ];
    const p = await prisma.prescription.create({ data: { patientId: t.patientId, tokenId: t.id, doctorId: sana, createdAt: t.consultEndedAt ?? now, items: { create: items } } });
    if (t.patient.whatsappOptIn) {
      messages.push(message('PRESCRIPTION', t.patient.phone, t.patient.fullName, { patientName: t.patient.fullName, doctorName: 'Dr. Sana Malik', available: 'Ferrous sulphate 200 mg, Folic acid 5 mg', unavailable: 'Calcium + D3 600 mg' }, addMin(t.consultEndedAt ?? now, 1), { type: 'Prescription', id: p.id }, MessageStatus.READ));
    }
  }
  // History: reviewed tests and referrals for the transparency report.
  const pastDone = await prisma.queueToken.findMany({ where: { status: 'DONE', session: { date: { lt: dateOnly.toDb(c.today) } } }, include: { session: true }, take: 400, orderBy: { id: 'desc' } });
  for (const t of pastDone) {
    if (!chance(0.35)) continue;
    const at = t.consultEndedAt ?? t.createdAt;
    await prisma.labOrder.create({
      data: {
        patientId: t.patientId, tokenId: t.id, orderedById: t.session.doctorId, assignedDoctorId: t.session.doctorId,
        testName: pick(['CBC (complete blood count)', 'Blood sugar (random)', 'Urine R/E', 'Obstetric ultrasound', 'LFTs', 'Hb', 'Chest X-ray']),
        status: 'REVIEWED', createdAt: at, sampleCollectedAt: addMin(at, 15), reportReadyAt: addMin(at, 120), reviewedAt: addMin(at, 300),
        resultText: 'Within normal limits.', reportToken: `hist-${t.id}`, reportedById: lab.id,
      },
    });
    if (chance(0.12)) await prisma.referral.create({ data: { patientId: t.patientId, tokenId: t.id, fromDoctorId: t.session.doctorId, toDepartmentId: pick([D.MED.id, D.PED.id, D.GYN.id]), reason: 'Specialist opinion', createdAt: at } });
  }

  // ── Admissions: billing, procedures, claim, visitor passes ──
  const admissions = await prisma.admission.findMany({ where: { status: 'ADMITTED' }, include: { patient: true }, orderBy: { admittedAt: 'asc' } });
  const [csec, normal, observation] = admissions;
  if (csec) {
    await prisma.admission.update({ where: { id: csec.id }, data: { packageId: pkgCsec.id } });
    await prisma.patient.update({ where: { id: csec.patientId }, data: { healthCard: 'SEHAT_PUNJAB', healthCardNumber: 'PB-482913', cnic: `35202-${int(1_000_000, 9_999_999)}-2`, eligibility: 'ELIGIBLE', eligibilityNote: 'Family covered under the Punjab Sehat card programme. Remaining coverage: Rs 820,000. (simulated check)', eligibilityCheckedAt: csec.admittedAt } });
    const proc = await prisma.procedure.create({ data: { admissionId: csec.id, type: 'C_SECTION', consultantId: sana, performedAt: addMin(csec.admittedAt, 90), attendanceLoggedAt: addMin(csec.admittedAt, 92), attendanceLoggedById: S.nurse } });
    const bill = await prisma.bill.create({ data: { admissionId: csec.id, viewToken: 'demo-bill-csection' } });
    await prisma.billItem.createMany({
      data: [
        { billId: bill.id, category: 'PACKAGE', description: 'C-section (caesarean) (package)', quantity: 1, unitPrice: 120000, addedById: S.reception },
        { billId: bill.id, category: 'MEDICINE', description: 'Inj. Ceftriaxone 1 g (outside package)', quantity: 2, unitPrice: 850, addedById: S.nurse },
        { billId: bill.id, category: 'TEST', description: 'CBC (complete blood count)', quantity: 1, unitPrice: 900, addedById: S.reception },
      ],
    });
    void proc;
    // Sehat card claim with deadlines (one due tomorrow — reminder already sent).
    const claim = await prisma.healthClaim.create({
      data: {
        admissionId: csec.id, patientId: csec.patientId, cardType: 'SEHAT_PUNJAB', claimNumber: 'SC-PB-2026-118204', status: 'DOCUMENTS_PENDING', amount: 120000, createdById: S.reception,
        checklist: { create: DEFAULT_CLAIM_CHECKLIST.map((label, i) => ({ label, sortOrder: i, doneAt: i < 3 ? addMin(csec.admittedAt, 30) : null })) },
      },
    });
    await prisma.claimDeadline.create({ data: { claimId: claim.id, title: 'Submit CNIC copy and Sehat card printout at the Sehat desk', dueAt: addMin(csec.admittedAt, 1440), completedAt: addMin(csec.admittedAt, 600) } });
    await prisma.claimDeadline.create({ data: { claimId: claim.id, title: 'Submit discharge papers at the Sehat desk', dueAt: addMin(now, 20 * 60), remindedAt: addMin(now, -4 * 60) } });
    messages.push(message('CLAIM_DEADLINE', csec.attendantPhone, csec.attendantName, { name: csec.attendantName, patientName: csec.patient.fullName, task: 'Submit discharge papers at the Sehat desk', dueDate: formatLocalDate(addMin(now, 20 * 60)) }, addMin(now, -4 * 60), { type: 'HealthClaim', id: claim.id }, MessageStatus.READ));

    // Visitor passes + gate history (one approved exception, one waiting for approval).
    const pass1 = await prisma.visitorPass.create({ data: { code: 'GYN4KM2Q', admissionId: csec.id, visitorName: csec.attendantName, visitorPhone: csec.attendantPhone, relation: 'Husband', validUntil: addMin(now, 5 * 1440), issuedById: S.nurse, createdAt: csec.admittedAt } });
    const pass2 = await prisma.visitorPass.create({ data: { code: 'GYN7HT9X', admissionId: csec.id, visitorName: `${pick(FEMALE)} ${csec.patient.fullName.split(' ')[1]}`, visitorPhone: `+92333${int(1_000_000, 9_999_999)}`, relation: 'Mother', validUntil: addMin(now, 5 * 1440), issuedById: S.nurse, createdAt: csec.admittedAt } });
    messages.push(message('VISITOR_PASS', pass1.visitorPhone, pass1.visitorName, { visitorName: pass1.visitorName, patientName: csec.patient.fullName, validUntil: formatLocalDate(pass1.validUntil), link: 'http://localhost:5173/p/GYN4KM2Q' }, csec.admittedAt, { type: 'VisitorPass', id: pass1.id }, MessageStatus.READ));
    await prisma.gateEvent.createMany({
      data: [
        { passId: pass1.id, admissionId: csec.id, direction: 'IN', result: 'ALLOWED', rule: 'within-visiting-hours', guardId: guard.id, createdAt: addMin(now, -300) },
        { passId: pass2.id, admissionId: csec.id, direction: 'IN', result: 'EXCEPTION_APPROVED', rule: 'outside-visiting-hours', reason: 'Mother arrived from Sargodha by night coach — Sister Rubina Khan: approved for 30 minutes', guardId: guard.id, approverId: S.nurse, decidedAt: addMin(now, -1220), createdAt: addMin(now, -1225) },
        { passId: pass2.id, admissionId: csec.id, direction: 'OUT', result: 'ALLOWED', rule: 'exit', guardId: guard.id, createdAt: addMin(now, -1190) },
      ],
    });
  }
  if (normal) {
    await prisma.admission.update({ where: { id: normal.id }, data: { packageId: pkgNormal.id } });
    // Consultant attendance NOT logged — the consultant fee cannot be billed until it is.
    await prisma.procedure.create({ data: { admissionId: normal.id, type: 'NORMAL_DELIVERY', consultantId: amina, performedAt: addMin(now, -600), description: 'Delivered by the duty registrar' } });
    const bill = await prisma.bill.create({ data: { admissionId: normal.id, viewToken: 'demo-bill-normal' } });
    await prisma.billItem.create({ data: { billId: bill.id, category: 'PACKAGE', description: 'Normal delivery (package)', quantity: 1, unitPrice: 45000, addedById: S.reception } });
    const pass = await prisma.visitorPass.create({ data: { code: 'GYN2PW8M', admissionId: normal.id, visitorName: normal.attendantName, visitorPhone: normal.attendantPhone, relation: normal.attendantRelation, validUntil: addMin(now, 3 * 1440), issuedById: S.nurse } });
    // A guard asked for an exception that is still waiting for a named staff member.
    await prisma.gateEvent.create({ data: { passId: pass.id, admissionId: normal.id, direction: 'IN', result: 'PENDING_APPROVAL', rule: 'max-visitors', reason: 'Brings food for the patient, will leave in 10 minutes', guardId: guard.id, createdAt: addMin(now, -6) } });
  }
  void observation;

  // ── Feedback history (ratings, review invites, flagged low ratings) ──
  const settled = await prisma.queueToken.findMany({ where: { status: 'DONE', patient: { whatsappOptIn: true } }, include: { session: true, patient: true }, orderBy: { id: 'desc' }, take: 260 });
  let flaggedLeft = 3;
  for (const t of settled) {
    if (!chance(0.45)) continue;
    const at = addMin(t.consultEndedAt ?? t.createdAt, 60);
    if (at > now) continue;
    const rating = t.session.doctorId === doctorId('dr.kamran') ? pick([1, 2, 3, 3, 4, 4, 5]) : pick([3, 4, 4, 5, 5, 5, 2]);
    const flagged = rating <= 2;
    const unhandled = flagged && flaggedLeft-- > 0;
    const comment = flagged ? pick(['Waited more than two hours, nobody told us the doctor was late.', 'Doctor did not listen and was in a hurry.', 'Reception was rude about the fee.']) : null;
    await prisma.feedback.create({
      data: {
        tokenId: t.id, patientId: t.patientId, doctorId: t.session.doctorId, rating, comment, requestedAt: at, respondedAt: addMin(at, int(2, 90)),
        reviewInvitedAt: rating >= 4 ? addMin(at, 5) : null, flaggedAt: flagged ? addMin(at, 5) : null,
        handledAt: flagged && !unhandled ? addMin(at, 600) : null, handledById: flagged && !unhandled ? S.manager : null,
        handlingNote: flagged && !unhandled ? 'Called the patient and apologised; issue raised with the department head.' : null,
      },
    });
  }

  // ── Fault tickets (time to fix tracked; overdue ones on the dashboard) ──
  const faultPlan: Array<[keyof typeof c.qrs, Prisma.FaultTicketCreateInput['category'], string]> = [
    ['gynWash', 'WATER', 'No water in the taps since morning'],
    ['gynWait', 'FAN_AC', 'Two ceiling fans not working'],
    ['labour', 'ELECTRICAL', 'Tube light flickering near bed L-2'],
    ['gynWash', 'CLEANLINESS', 'Floor is dirty, bin overflowing'],
    ['pedWait', 'FURNITURE', 'Broken bench in the waiting area'],
    ['medWait', 'PLUMBING', 'Water cooler leaking'],
  ];
  let faultSeq = 0;
  const year = now.getUTCFullYear();
  for (let i = 0; i < 26; i++) {
    const [loc, category, description] = faultPlan[i % faultPlan.length]!;
    const createdAt = addMin(now, -between(i < 22 ? 2 * 1440 : 0.2 * 60, i < 22 ? 40 * 1440 : 30 * 60));
    const fixed = i < 22;
    const hoursToFix = between(1, 40);
    faultSeq++;
    await prisma.faultTicket.create({
      data: {
        ticketNo: `FLT-${String(year).slice(2)}-${String(faultSeq).padStart(5, '0')}`,
        qrLocationId: c.qrs[loc]!.id,
        category,
        description,
        status: fixed ? 'FIXED' : i === 25 ? 'IN_PROGRESS' : 'OPEN',
        dueAt: addMin(createdAt, 24 * 60),
        createdAt,
        startedAt: fixed || i === 25 ? addMin(createdAt, 30) : null,
        fixedAt: fixed ? addMin(createdAt, hoursToFix * 60) : null,
        fixNote: fixed ? 'Fixed and checked.' : null,
        assigneeId: fixed || i === 25 ? maint.id : null,
        escalatedAt: fixed && hoursToFix > 24 ? addMin(createdAt, 24 * 60) : null,
      },
    });
  }
  // One overdue, escalated fault.
  faultSeq++;
  await prisma.faultTicket.create({
    data: { ticketNo: `FLT-${String(year).slice(2)}-${String(faultSeq).padStart(5, '0')}`, qrLocationId: c.qrs.labour!.id, category: 'WATER', description: 'Geyser not working — no hot water in labour ward', dueAt: addMin(now, -5 * 60), createdAt: addMin(now, -29 * 60), escalatedAt: addMin(now, -5 * 60) },
  });
  await prisma.counter.create({ data: { key: `fault-${year}`, value: faultSeq } });

  await prisma.notification.createMany({
    data: [
      { userId: pharmacist.id, title: 'Out of stock: Rocephin', body: '0 left (reorder level 20). Doctors will see it as unavailable when prescribing.', link: '/pharmacy/stock', createdAt: addMin(now, -400) },
      { userId: S.nurse, title: 'Gate exception needs approval', body: 'Visitor for patient — Maximum visitors inside. Reason: brings food for the patient', link: '/gate/approvals', createdAt: addMin(now, -6) },
      { userId: maint.id, title: 'Overdue fault: geyser in labour ward', body: 'Not fixed in time — escalated to management.', link: '/maintenance', createdAt: addMin(now, -300) },
    ],
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
