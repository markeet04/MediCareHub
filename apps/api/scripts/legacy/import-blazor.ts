/**
 * Imports the legacy Blazor HMS data (exported by export-blazor.ps1) into this
 * platform's PostgreSQL database. Re-runnable: every row is upserted on its
 * legacy id, so running it twice changes nothing.
 *
 *   npx tsx scripts/legacy/import-blazor.ts [--data scripts/legacy/data] [--files "<BlazorApp1>/wwwroot"]
 *
 * Mapping:
 *   Admin / Doctor / Receptionist / LabTechnician users → staff accounts (old passwords keep working;
 *     the SHA-256 hash is upgraded to argon2id at first sign-in)
 *   Patient users        → patient records (no login — patients use WhatsApp); no WhatsApp consent recorded
 *   Appointments         → past clinic sessions + tokens, per doctor and day
 *   PatientHistory       → medical-history entries (encounters)
 *   DoctorNotes          → doctor notes
 *   LabOrders            → lab orders, with report files copied into private storage
 *   Reports              → report history, with the PDFs copied
 *   ActivityLogs         → audit log;  Notifications → staff notifications
 */
import { PrismaClient, PasswordAlgo, PatientSource, Prisma, ReportType, Role, SessionStatus, TokenStatus, LabOrderStatus, BookingChannel, Gender } from '@prisma/client';
import { BLOOD_GROUPS, normalizeCnic, normalizePhone } from '@hp/shared';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { localDateTimeToUtc } from '../../src/common/time';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
};
const DATA = resolve(arg('data', join(__dirname, 'data')));
const FILES = resolve(arg('files', join(__dirname, '../../../../../wwwroot')));
const STORAGE = resolve(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'));

const prisma = new PrismaClient();
const load = <T>(table: string): T[] => JSON.parse(readFileSync(join(DATA, `${table}.json`), 'utf8')) as T[];

// ───────── legacy row shapes ─────────
interface LUser { UserId: number; UserName: string; PasswordHash: string; CNIC: string; PhoneNumber: string | null; FullName: string; CreatedAt: string }
interface LRole { RoleId: number; RoleName: string }
interface LUserRole { UserId: number; RoleId: number }
interface LDoctor { DoctorId: number; Specialty: string | null; Qualifications: string | null; ConsultationFee: number | null }
interface LPatient { PatientId: number; DateOfBirth: string | null; Gender: string | null; Address: string | null; BloodGroup: string | null }
interface LAppointment { AppointmentId: number; PatientId: number; DoctorId: number; ReceptionistId: number | null; ScheduledDateTime: string; Status: string; CreatedAt: string; ConsultationFee: number | null }
interface LHistory { HistoryId: number; PatientId: number; DoctorId: number; EncounterDate: string; [k: string]: unknown }
interface LNote { NoteId: number; AppointmentId: number | null; DoctorId: number; PatientId: number; NoteText: string; CreatedAt: string }
interface LLab { LabOrderId: number; AppointmentId: number | null; DoctorId: number; PatientId: number; LabTechId: number | null; OrderDate: string; Status: string; Results: string | null; ReportFilePath: string | null; CompletedAt: string | null; TestType: string | null; Instructions: string | null }
interface LReport { ReportId: number; AdminId: number; ReportType: string | null; FilePath: string | null; CreatedAt: string }
interface LLog { LogId: number; AdminId: number; Action: string; Details: string | null; CreatedAt: string }
interface LNotification { NotificationId: number; UserId: number; Title: string | null; Message: string | null; IsRead: boolean; CreatedAt: string }

/** Legacy datetimes are naive hospital-local times (Asia/Karachi). */
function localToUtc(naive: string): Date {
  const [date, time = '00:00'] = naive.split('T') as [string, string?];
  const [h, m] = time.split(':').map(Number) as [number, number];
  return localDateTimeToUtc(date, h * 60 + m);
}
/** CreatedAt columns were written with SYSUTCDATETIME(). */
const utc = (naive: string) => new Date(naive.endsWith('Z') ? naive : `${naive}Z`);

const ROLE_MAP: Record<string, Role | 'PATIENT'> = { Admin: Role.ADMIN, Doctor: Role.DOCTOR, Receptionist: Role.RECEPTIONIST, LabTechnician: Role.LAB_TECH, 'Lab Technician': Role.LAB_TECH, Patient: 'PATIENT' };
const DEPARTMENT_FOR: Record<string, { name: string; code: string }> = {
  Cardiology: { name: 'Cardiology', code: 'CARD' },
  Surgeon: { name: 'Surgery', code: 'SURG' },
  Surgery: { name: 'Surgery', code: 'SURG' },
};
const SMOKING_MAP: Record<string, string> = { former: 'Ex-smoker', never: 'Non-smoker', current: 'Moderate smoker' };
const counts: Record<string, number> = {};
const bump = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);

function copyFile(relative: string | null, folder: string, id: number): { key: string; name: string; mime: string } | null {
  if (!relative) return null;
  const src = join(FILES, relative.replace(/^[/\\]+/, ''));
  if (!existsSync(src)) return null;
  const ext = extname(src).slice(1).toLowerCase();
  const key = `${folder}/legacy-${id}.${ext}`;
  mkdirSync(join(STORAGE, folder), { recursive: true });
  copyFileSync(src, join(STORAGE, key));
  const mime = ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg';
  return { key, name: basename(src), mime };
}

async function main() {
  console.log(`Importing legacy Blazor data from ${DATA}\n  files from ${FILES}\n  storage   ${STORAGE}\n`);
  const users = load<LUser>('Users');
  const roles = new Map(load<LRole>('Roles').map((r) => [r.RoleId, r.RoleName]));
  const roleOf = new Map(load<LUserRole>('UserRoles').map((ur) => [ur.UserId, ROLE_MAP[roles.get(ur.RoleId) ?? ''] ?? null]));
  const doctors = new Map(load<LDoctor>('DoctorProfiles').map((d) => [d.DoctorId, d]));
  const patientProfiles = new Map(load<LPatient>('PatientProfiles').map((p) => [p.PatientId, p]));

  // ───────── staff ─────────
  const staffId = new Map<number, number>(); // legacy UserId → users.id
  for (const u of users) {
    const role = roleOf.get(u.UserId);
    if (!role || role === 'PATIENT') continue;
    let username = u.UserName.trim().toLowerCase();
    const clash = await prisma.user.findUnique({ where: { username } });
    if (clash && clash.legacyId !== u.UserId) username = `${username}-legacy`;

    let departmentId: number | null = null;
    const profile = role === Role.DOCTOR ? doctors.get(u.UserId) : undefined;
    if (role === Role.DOCTOR) {
      const d = DEPARTMENT_FOR[profile?.Specialty ?? ''] ?? { name: 'General OPD', code: 'GOPD' };
      const dept =
        (await prisma.department.findUnique({ where: { name: d.name } })) ??
        (await prisma.department.create({ data: { name: d.name, code: d.code, displayKey: randomBytes(18).toString('base64url') } }));
      departmentId = dept.id;
    }

    const data = {
      fullName: u.FullName.trim(),
      phone: normalizePhone(u.PhoneNumber ?? '') ?? null,
      role,
      passwordHash: u.PasswordHash,
      passwordAlgo: PasswordAlgo.SHA256_LEGACY,
      mustChangePassword: false,
      departmentId,
    };
    const row = await prisma.user.upsert({
      where: { legacyId: u.UserId },
      create: { ...data, username, legacyId: u.UserId, createdAt: utc(u.CreatedAt) },
      // Never overwrite a password the user has since changed (and upgraded) in the new system.
      update: { fullName: data.fullName, phone: data.phone, role, departmentId },
    });
    if (role === Role.DOCTOR) {
      const p = { specialty: profile?.Specialty ?? 'General', qualifications: profile?.Qualifications ?? null, consultationFee: profile?.ConsultationFee ?? null };
      await prisma.doctorProfile.upsert({ where: { userId: row.id }, create: { userId: row.id, ...p }, update: p });
    }
    staffId.set(u.UserId, row.id);
    bump(`staff (${role})`);
  }

  // ───────── patients ─────────
  const patientId = new Map<number, number>();
  for (const u of users) {
    if (roleOf.get(u.UserId) !== 'PATIENT') continue;
    const pp = patientProfiles.get(u.UserId);
    let cnic = normalizeCnic(u.CNIC ?? '');
    if (cnic) {
      const owner = await prisma.patient.findUnique({ where: { cnic } });
      if (owner && !(owner.source === PatientSource.LEGACY && owner.externalRef === String(u.UserId))) cnic = null; // already belongs to someone else
    }
    const gender = pp?.Gender?.toLowerCase() === 'male' ? Gender.MALE : pp?.Gender?.toLowerCase() === 'female' ? Gender.FEMALE : pp?.Gender ? Gender.OTHER : null;
    const data = {
      fullName: u.FullName.trim(),
      phone: normalizePhone(u.PhoneNumber ?? '') ?? (u.PhoneNumber?.replace(/\D/g, '') || 'not recorded'),
      cnic,
      gender,
      dateOfBirth: pp?.DateOfBirth ? new Date(`${pp.DateOfBirth.slice(0, 10)}T00:00:00Z`) : null,
      address: pp?.Address?.trim() || null,
      bloodGroup: (BLOOD_GROUPS as readonly string[]).includes(pp?.BloodGroup ?? '') ? pp!.BloodGroup : null,
    };
    const row = await prisma.patient.upsert({
      where: { source_externalRef: { source: PatientSource.LEGACY, externalRef: String(u.UserId) } },
      // No WhatsApp consent was ever recorded in the old system, so imported patients are not messaged.
      create: { ...data, source: PatientSource.LEGACY, externalRef: String(u.UserId), whatsappOptIn: false, createdAt: utc(u.CreatedAt) },
      update: data,
    });
    patientId.set(u.UserId, row.id);
    bump('patients');
  }

  // ───────── appointments → sessions + tokens ─────────
  const tokenId = new Map<number, number>();
  const appts = load<LAppointment>('Appointments').filter((a) => staffId.has(a.DoctorId) && patientId.has(a.PatientId));
  const byDay = new Map<string, LAppointment[]>();
  for (const a of appts) {
    const k = `${a.DoctorId}|${a.ScheduledDateTime.slice(0, 10)}`;
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }
  for (const [k, list] of byDay) {
    list.sort((a, b) => a.ScheduledDateTime.localeCompare(b.ScheduledDateTime) || a.AppointmentId - b.AppointmentId);
    const doctorId = staffId.get(Number(k.split('|')[0]))!;
    const doctor = await prisma.user.findUniqueOrThrow({ where: { id: doctorId } });
    const start = localToUtc(list[0]!.ScheduledDateTime);
    const end = new Date(localToUtc(list[list.length - 1]!.ScheduledDateTime).getTime() + 30 * 60_000);
    const session = await prisma.clinicSession.upsert({
      where: { doctorId_scheduledStart: { doctorId, scheduledStart: start } },
      create: {
        doctorId,
        departmentId: doctor.departmentId!,
        date: new Date(`${k.split('|')[1]}T00:00:00Z`),
        scheduledStart: start,
        scheduledEnd: end,
        status: SessionStatus.CLOSED,
        nextTokenNo: list.length + 1,
      },
      update: { scheduledEnd: end, nextTokenNo: list.length + 1 },
    });
    for (const [i, a] of list.entries()) {
      const done = a.Status.toLowerCase() === 'completed';
      const data = {
        sessionId: session.id,
        patientId: patientId.get(a.PatientId)!,
        tokenNo: i + 1,
        status: done ? TokenStatus.DONE : TokenStatus.CANCELLED,
        channel: BookingChannel.RECEPTION,
        issuedById: a.ReceptionistId ? (staffId.get(a.ReceptionistId) ?? null) : null,
        feeAmount: a.ConsultationFee,
      };
      const t = await prisma.queueToken.upsert({
        where: { legacyAppointmentId: a.AppointmentId },
        create: { ...data, legacyAppointmentId: a.AppointmentId, createdAt: utc(a.CreatedAt) },
        update: data,
      });
      tokenId.set(a.AppointmentId, t.id);
      bump('appointments');
    }
  }

  // ───────── medical history ─────────
  for (const h of load<LHistory>('PatientHistory')) {
    const pid = patientId.get(h.PatientId);
    const did = staffId.get(h.DoctorId);
    if (!pid || !did) continue;
    const n = (k: string) => (h[k] === null || h[k] === undefined ? null : Number(h[k]));
    const b = (k: string) => (h[k] === null || h[k] === undefined ? null : Boolean(h[k]));
    const s = (k: string) => (typeof h[k] === 'string' && (h[k] as string).trim() ? (h[k] as string).trim() : null);
    const smoking = s('SmokingStatus');
    const diabetes = s('DiabetesType');
    const data = {
      patientId: pid,
      doctorId: did,
      encounterAt: localToUtc(h.EncounterDate),
      symptoms: s('Symptoms'),
      notes: s('Notes'),
      weightKg: n('WeightKg'),
      heightCm: n('HeightCm'),
      bmi: n('BMI') === null ? null : Math.round(n('BMI')! * 10) / 10,
      pulseBpm: n('PulseBPM'),
      bloodPressure: s('BloodPressure'),
      temperatureC: n('TemperatureC'),
      respiratoryRate: n('RespiratoryRate'),
      oxygenSatPct: n('OxygenSatPct'),
      ethnicity: s('Ethnicity'),
      smokingStatus: smoking ? (SMOKING_MAP[smoking.toLowerCase()] ?? smoking) : null,
      totalCholesterol: n('TotalCholesterol'),
      hdlCholesterol: n('HDLCholesterol'),
      diabetesType: diabetes && diabetes.toLowerCase() !== 'none' ? diabetes : null,
      familyCvdHistory: b('FamilyCVDHistory'),
      onBpMedication: b('OnBPMedication'),
      onStatin: b('OnStatin'),
      waistCm: n('WaistCm'),
      physicalActivity: b('PhysicalActivity'),
      eatsVegetablesDaily: b('EatsVegetablesDaily'),
      highBloodGlucoseHx: b('HighBloodGlucoseHx'),
      familyDiabetesHistory: b('FamilyDiabetesHistory'),
      confusion: b('Confusion'),
      bloodUreaMmolPerL: n('BloodUreaMmolPerL'),
    };
    await prisma.encounter.upsert({ where: { legacyId: h.HistoryId }, create: { ...data, legacyId: h.HistoryId }, update: data });
    bump('history entries');
  }

  // ───────── doctor notes ─────────
  for (const note of load<LNote>('DoctorNotes')) {
    const pid = patientId.get(note.PatientId);
    const did = staffId.get(note.DoctorId);
    if (!pid || !did) continue;
    const data = { patientId: pid, doctorId: did, tokenId: note.AppointmentId ? (tokenId.get(note.AppointmentId) ?? null) : null, text: note.NoteText };
    await prisma.doctorNote.upsert({ where: { legacyId: note.NoteId }, create: { ...data, legacyId: note.NoteId, createdAt: utc(note.CreatedAt) }, update: data });
    bump('doctor notes');
  }

  // ───────── lab orders ─────────
  for (const o of load<LLab>('LabOrders')) {
    const pid = patientId.get(o.PatientId);
    const did = staffId.get(o.DoctorId);
    if (!pid || !did) continue;
    const tech = o.LabTechId ? (staffId.get(o.LabTechId) ?? null) : null;
    const completed = o.Status.toLowerCase() === 'completed';
    const file = copyFile(o.ReportFilePath, 'lab-reports', o.LabOrderId);
    const completedAt = o.CompletedAt ? localToUtc(o.CompletedAt) : null;
    const existing = await prisma.labOrder.findUnique({ where: { legacyId: o.LabOrderId }, select: { reportToken: true } });
    const data = {
      patientId: pid,
      tokenId: o.AppointmentId ? (tokenId.get(o.AppointmentId) ?? null) : null,
      orderedById: did,
      assignedDoctorId: did,
      testName: o.TestType?.trim() || 'Lab test',
      notes: o.Instructions,
      // The old system had no doctor review step: completed results are treated as already reviewed.
      status: completed ? LabOrderStatus.REVIEWED : LabOrderStatus.ORDERED,
      resultText: o.Results,
      reportFileKey: file?.key ?? null,
      reportFileName: file?.name ?? null,
      reportMime: file?.mime ?? null,
      reportToken: completed ? (existing?.reportToken ?? randomBytes(18).toString('base64url')) : null,
      reportReadyAt: completed ? completedAt : null,
      reviewedAt: completed ? completedAt : null,
      reportedById: completed ? tech : null,
      claimedById: tech,
      claimedAt: tech ? localToUtc(o.OrderDate) : null,
    };
    await prisma.labOrder.upsert({ where: { legacyId: o.LabOrderId }, create: { ...data, legacyId: o.LabOrderId, createdAt: localToUtc(o.OrderDate) }, update: data });
    bump('lab orders');
    if (o.ReportFilePath && !file) bump('lab report files missing');
  }

  // ───────── reports ─────────
  const TYPE: Record<string, ReportType> = {
    'user-statistics': ReportType.USER_STATISTICS,
    userstats: ReportType.USER_STATISTICS,
    'patient-statistics': ReportType.PATIENT_STATISTICS,
    appointments: ReportType.APPOINTMENTS,
    appointmentsummary: ReportType.APPOINTMENTS,
    'lab-orders': ReportType.LAB_ORDERS,
  };
  for (const r of load<LReport>('Reports')) {
    const type = TYPE[(r.ReportType ?? '').toLowerCase()];
    if (!type) continue;
    const file = copyFile(r.FilePath, 'reports', r.ReportId);
    const canonical = Object.entries(TYPE).find(([, v]) => v === type)![0] === (r.ReportType ?? '').toLowerCase();
    const data = { type, label: canonical ? null : r.ReportType, fileKey: file?.key ?? null, createdById: staffId.get(r.AdminId) ?? null };
    await prisma.report.upsert({ where: { legacyId: r.ReportId }, create: { ...data, legacyId: r.ReportId, createdAt: utc(r.CreatedAt) }, update: data });
    bump('reports');
    if (r.FilePath && !file) bump('report files missing');
  }

  // ───────── activity log & notifications ─────────
  for (const l of load<LLog>('ActivityLogs')) {
    const data = { actorId: staffId.get(l.AdminId) ?? null, action: `legacy.${l.Action.trim().toLowerCase().replace(/\s+/g, '_')}`, meta: { details: l.Details, source: 'Blazor HMS' } as Prisma.InputJsonValue };
    await prisma.auditLog.upsert({ where: { legacyId: l.LogId }, create: { ...data, legacyId: l.LogId, createdAt: utc(l.CreatedAt) }, update: data });
    bump('activity log');
  }
  for (const nt of load<LNotification>('Notifications')) {
    const uid = staffId.get(nt.UserId);
    if (!uid) continue; // patients have no login any more
    const created = utc(nt.CreatedAt);
    const data = { userId: uid, title: nt.Title?.trim() || 'Notification', body: nt.Message?.trim() || '', readAt: nt.IsRead ? created : null };
    await prisma.notification.upsert({ where: { legacyId: nt.NotificationId }, create: { ...data, legacyId: nt.NotificationId, createdAt: created }, update: data });
    bump('notifications');
  }

  console.log('Imported:');
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(28)} ${v}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
