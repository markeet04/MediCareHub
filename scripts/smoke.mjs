#!/usr/bin/env node
/**
 * End-to-end API check of every role's main workflow, against freshly seeded
 * demo data (`npm run db:seed`). It changes data, so point it at a test
 * database rather than one someone is demoing from.
 *
 *   node scripts/smoke.mjs                      # API at http://localhost:3000/api
 *   API_URL=http://localhost:3001/api node scripts/smoke.mjs
 */
const API = process.env.API_URL ?? 'http://localhost:3000/api';
if (!process.env.DEMO_PASSWORD) process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
const PW = process.env.DEMO_PASSWORD;
if (!PW) throw new Error('Set DEMO_PASSWORD in apps/api/.env first.');
let failures = 0;
let passes = 0;

const check = (ok, name, detail = '') => {
  ok ? passes++ : failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const section = (title) => console.log(`\n── ${title} ──`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, token, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}
async function login(username, role) {
  const r = await call('POST', '/auth/login', null, { username, password: PW, role });
  return r.status === 200 ? r.json.accessToken : null;
}

// ───────────────────────── sign-in ─────────────────────────
section('Sign-in (one card per role)');
const tokens = {};
for (const [user, role] of [
  ['admin', 'ADMIN'],
  ['manager', 'MANAGER'],
  ['reception', 'RECEPTIONIST'],
  ['nurse', 'NURSE'],
  ['dr.sana', 'DOCTOR'],
  ['dr.amina', 'DOCTOR'],
  ['lab', 'LAB_TECH'],
  ['pharmacy', 'PHARMACIST'],
]) {
  tokens[user] = await login(user, role);
  check(!!tokens[user], `${user} signs in on the ${role} card`);
}
const wrong = await call('POST', '/auth/login', null, { username: 'reception', password: PW, role: 'DOCTOR' });
check(wrong.status === 401 && /not a Doctor account/.test(wrong.json?.message ?? ''), 'reception account refused on the Doctor card', wrong.json?.message);
check((await call('POST', '/auth/login', null, { username: 'dr.sana', password: 'wrong-password' })).status === 401, 'wrong password refused');
const { admin, manager, reception, nurse, lab, pharmacy } = tokens;
const sana = tokens['dr.sana'];
const amina = tokens['dr.amina'];

// ───────────────────────── reception ─────────────────────────
section('Reception: patients, tokens, fees');
const phone = `0300${String(Date.now()).slice(-7)}`;
const patient = await call('POST', '/patients', reception, { fullName: 'Smoke Test Patient', phone, whatsappOptIn: true, gender: 'FEMALE', bloodGroup: 'B+', address: 'House 1, Lahore' });
check(patient.status === 201 && patient.json.bloodGroup === 'B+', 'register patient with blood group and address');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const sessions = await call('GET', `/sessions?date=${today}`, reception);
check(sessions.status === 200 && sessions.json.length >= 3, "today's clinics listed", `${sessions.json?.length} clinics`);
const sanaSession = sessions.json.find((s) => s.doctor.fullName.includes('Sana'));
const token = await call('POST', '/tokens', reception, { sessionId: sanaSession.id, patientId: patient.json.id, channel: 'WALK_IN', reason: 'Smoke test' });
check(token.status === 201 && token.json.tokenNo > 0, 'walk-in token issued', `#${token.json?.tokenNo}`);
check(token.json.status === 'WAITING', 'walk-in is checked in straight away (the patient is at the desk)');
const dup = await call('POST', '/tokens', reception, { sessionId: sanaSession.id, patientId: patient.json.id, channel: 'PHONE' });
check(dup.status === 409, 'double booking in the same clinic refused', dup.json?.message);
const caller = await call('POST', '/patients', reception, { fullName: 'Smoke Phone Caller', phone: `0302${String(Date.now()).slice(-7)}`, whatsappOptIn: false });
const phoneBooking = await call('POST', '/tokens', reception, { sessionId: sanaSession.id, patientId: caller.json.id, channel: 'PHONE', reason: 'Booked by phone' });
check(phoneBooking.json?.status === 'BOOKED', 'phone booking waits for the patient to arrive');
check((await call('POST', `/tokens/${phoneBooking.json.id}/check-in`, reception)).json?.status === 'WAITING', 'patient checked in on arrival');
check((await call('POST', `/tokens/${phoneBooking.json.id}/cancel`, reception)).json?.status === 'CANCELLED', 'booking cancelled');
const fee = await call('POST', `/tokens/${token.json.id}/collect-fee`, reception, {});
check(fee.status === 200 && fee.json.feeCollectedAt, 'consultation fee collected', `Rs ${fee.json?.feeAmount}`);
check((await call('POST', '/tokens', amina, { sessionId: sanaSession.id, patientId: patient.json.id, channel: 'RECEPTION' })).status === 403, "a doctor cannot book into another doctor's clinic");

// ───────────────────────── doctor: queue & clinical ─────────────────────────
section('Doctor: queue and consultation');
const mine = await call('GET', '/sessions/mine', sana);
check(mine.status === 200 && mine.json.some((s) => s.status === 'ACTIVE'), "Dr. Sana's clinic is running");
// Finish whoever is with the doctor, then call patients until ours comes up.
let detail = (await call('GET', `/sessions/${sanaSession.id}`, sana)).json;
for (const t of detail.tokens.filter((t) => t.status === 'IN_CONSULT')) await call('POST', `/tokens/${t.id}/complete`, sana);
let ours = null;
for (let i = 0; i < 30 && !ours; i++) {
  const next = await call('POST', `/sessions/${sanaSession.id}/call-next`, sana);
  if (next.status !== 200) break;
  if (next.json.id === token.json.id) ours = next.json;
  else {
    await call('POST', `/tokens/${next.json.id}/start`, sana);
    await call('POST', `/tokens/${next.json.id}/complete`, sana);
  }
}
check(!!ours, 'call next reaches our patient');
check((await call('POST', `/tokens/${token.json.id}/start`, sana)).json?.status === 'IN_CONSULT', 'consultation started');
const test = await call('POST', '/lab-orders', sana, { patientId: patient.json.id, tokenId: token.json.id, testName: 'CBC (complete blood count)' });
check(test.status === 201, 'test ordered');
const meds = await call('GET', '/medicines?search=panadol', sana);
const panadol = meds.json?.[0];
const rx = await call('POST', '/prescriptions', sana, {
  patientId: patient.json.id,
  tokenId: token.json.id,
  items: [
    { medicineId: panadol?.id, medicineName: panadol?.name ?? 'Panadol', dose: '1 tablet three times a day', quantity: 6 },
    { medicineName: 'Imported syrup', dose: '5 ml at night', quantity: 1 },
  ],
});
check(rx.status === 201 && rx.json.items.some((i) => !i.inStockAtPrescribing), 'prescription with an out-of-pharmacy item');
const rocephin = (await call('GET', '/medicines?search=rocephin', sana)).json?.[0];
const alts = rocephin ? await call('GET', `/medicines/${rocephin.id}/alternatives`, sana) : { json: [] };
check(rocephin?.stock === 0 && alts.json.length > 0, 'out-of-stock medicine offers an in-stock alternative', alts.json[0]?.name);
check((await call('POST', '/referrals', sana, { patientId: patient.json.id, tokenId: token.json.id, externalFacility: 'Children’s Hospital', reason: 'Specialist opinion' })).status === 201, 'referral recorded');
check((await call('GET', `/sessions/upcoming?doctorId=${mine.json[0].doctor.id}`, sana)).status === 200, 'follow-up dates from the schedule');
check((await call('POST', `/tokens/${token.json.id}/complete`, sana)).json?.status === 'DONE', 'consultation finished');

section('Doctor: clinical record (carried over from Blazor)');
const myPatients = await call('GET', '/my-patients', sana);
check(myPatients.json?.some((p) => p.id === patient.json.id), 'patient appears in My Patients');
const entry = await call('POST', `/patients/${patient.json.id}/encounters`, sana, {
  symptoms: 'Fever for 2 days',
  notes: 'Paracetamol, review in 3 days',
  weightKg: 60,
  heightCm: 158,
  bloodPressure: '130/85',
  pulseBpm: 92,
  temperatureC: 38.2,
  respiratoryRate: 20,
  ethnicity: 'Pakistani',
  smokingStatus: 'Non-smoker',
  waistCm: 84,
});
check(entry.status === 201 && entry.json.bmi === 24, 'history entry saved, BMI computed', `BMI ${entry.json?.bmi}`);
check((await call('PATCH', `/encounters/${entry.json.id}`, amina, { notes: 'x' })).status === 403, 'another doctor cannot edit the entry');
const risk = await call('GET', `/patients/${patient.json.id}/risk-assessment`, sana);
check(risk.status === 200 && risk.json?.cardiovascular && risk.json?.diabetes && risk.json?.pneumonia, 'AI risk assessment', risk.json ? `CVD ${risk.json.cardiovascular.riskPct}%, FINDRISC ${risk.json.diabetes.points}, CURB-65 ${risk.json.pneumonia.score}` : '');
const note = await call('POST', '/doctor-notes', sana, { patientId: patient.json.id, tokenId: token.json.id, text: 'Advised fluids and rest.' });
check(note.status === 201 && note.json.visit, 'doctor note linked to the visit');
check((await call('POST', '/doctor-notes', nurse, { patientId: patient.json.id, text: 'nope' })).status === 403, 'nurse cannot write doctor notes');
check((await call('GET', `/patients/${patient.json.id}/encounters`, nurse)).status === 200, 'nurse can read the medical history');

// ───────────────────────── lab ─────────────────────────
section('Lab: claim, sample, result');
const available = await call('GET', '/lab-orders?open=true&unclaimed=true&pageSize=100', lab);
check(available.json.items.every((o) => ['ORDERED', 'SAMPLE_COLLECTED'].includes(o.status)), '"Available tests" holds only work still to do');
check(available.json.items.some((o) => o.id === test.json.id), 'new order is available to the lab');
check((await call('POST', `/lab-orders/${test.json.id}/claim`, lab)).json?.claimedBy, 'lab technician takes the test');
check((await call('POST', `/lab-orders/${test.json.id}/claim`, admin)).status === 409, 'a taken test cannot be taken again');
check((await call('POST', `/lab-orders/${test.json.id}/collect-sample`, lab)).json?.status === 'SAMPLE_COLLECTED', 'sample collected');
const form = new FormData();
form.set('resultText', 'Hb 11.8 g/dL, WBC normal');
const result = await call('POST', `/lab-orders/${test.json.id}/result`, lab, form);
check(result.status === 200 && result.json.status === 'REPORT_READY' && result.json.patientLink, 'result uploaded, patient link created');
const publicReport = await call('GET', `/public/reports/${result.json.patientLink.split('/').pop()}`);
check(publicReport.status === 200 && publicReport.json.resultText, 'patient report link opens without login');
const waiting = await call('GET', '/lab-orders?mine=true&status=REPORT_READY', sana);
check(waiting.json.items.some((o) => o.id === test.json.id), "report on the doctor's Lab Orders");
check((await call('POST', `/lab-orders/${test.json.id}/review`, sana)).json?.status === 'REVIEWED', 'doctor marks it reviewed');

// ───────────────────────── pharmacy ─────────────────────────
section('Pharmacy: dispense and stock');
const issued = await call('GET', '/prescriptions?status=ISSUED&pageSize=50', pharmacy);
const ourRx = issued.json.items.find((p) => p.id === rx.json.id);
check(!!ourRx, 'new prescription waiting at the pharmacy');
const stockBefore = (await call('GET', '/medicines?search=panadol', pharmacy)).json[0].stock;
const stockItem = ourRx.items.find((i) => i.medicineId);
const dispensed = await call('POST', `/prescriptions/${ourRx.id}/dispense`, pharmacy, { items: [{ itemId: stockItem.id, quantity: stockItem.quantity }] });
check(dispensed.status === 200 && dispensed.json.status === 'DISPENSED', 'dispensed (the "buy outside" item does not block it)');
const stockAfter = (await call('GET', '/medicines?search=panadol', pharmacy)).json[0].stock;
check(stockAfter === stockBefore - stockItem.quantity, 'stock reduced', `${stockBefore} → ${stockAfter}`);
check((await call('POST', `/medicines/${panadol.id}/stock`, pharmacy, { change: 50, note: 'Smoke restock' })).json?.stock === stockAfter + 50, 'restocked');

// ───────────────────────── nurse: admissions, visitors ─────────────────────────
section('Nurse: admissions, attendant updates, visitors');
const admissions = await call('GET', '/admissions?status=ADMITTED', nurse);
const adm = (Array.isArray(admissions.json) ? admissions.json : admissions.json.items)[0];
check(!!adm, 'admitted patients listed');
const upd = await call('POST', `/admissions/${adm.id}/updates`, nurse, { type: 'CALL_ATTENDANT', place: 'Gynae basement entrance' });
check(upd.status === 201 || upd.status === 200, '"Call attendant" sent to the family');
const pass = await call('POST', `/admissions/${adm.id}/passes`, nurse, { visitorName: 'Smoke Visitor', visitorPhone: '03001112233', relation: 'Brother' });
check(pass.status === 201 && pass.json.code, 'visitor pass issued', pass.json?.code);
check((await call('GET', `/public/passes/${pass.json.code}`)).status === 200, 'visitor pass page opens without login');
const scan = await call('POST', '/gate/scan', reception, { code: pass.json.code, direction: 'IN' });
check(scan.status === 201 || scan.status === 200, 'reception scans the pass at the gate', `${scan.json?.result}: ${scan.json?.ruleText}`);
const pendingGate = await call('GET', '/gate/events?pending=true', nurse);
if (pendingGate.json.items.length) {
  const decided = await call('POST', `/gate/events/${pendingGate.json.items[0].id}/decide`, nurse, { approve: true, note: 'Smoke test' });
  check(decided.json?.result === 'EXCEPTION_APPROVED', 'nurse approves a gate exception by name');
}
check((await call('POST', '/gate/scan', sana, { code: pass.json.code, direction: 'IN' })).status === 403, 'doctors cannot use the gate scanner');

// ───────────────────────── complaints & faults ─────────────────────────
section('Complaints and faults (public QR forms)');
const complaint = await call('POST', '/public/complaints', null, { qrCode: 'gyn-opd-waiting', description: 'Waited two hours without any update from the desk.', phone: '03004445566' });
check(complaint.status === 201 && complaint.json.ticketNo, 'complaint from the QR form gets a ticket', complaint.json?.ticketNo);
const fault = await call('POST', '/public/faults', null, { qrCode: 'gyn-basement-washroom', category: 'WATER', phone: '03004445567' });
check(fault.status === 201 && fault.json.ticketNo, 'fault from the washroom QR gets a ticket', fault.json?.ticketNo);
const openFaults = await call('GET', '/faults?open=true', admin);
const ourFault = openFaults.json.items.find((f) => f.ticketNo === fault.json.ticketNo);
await call('POST', `/faults/${ourFault.id}/start`, admin);
check((await call('POST', `/faults/${ourFault.id}/fix`, admin, { note: 'Valve replaced' })).json?.status === 'FIXED', 'admin fixes the fault');

// ───────────────────────── management ─────────────────────────
section('Management: dashboard, reports, WhatsApp');
const overview = await call('GET', `/dashboard/overview?from=${today}&to=${today}`, manager);
check(overview.status === 200 && overview.json.today && overview.json.labs, 'dashboard overview');
for (const type of ['USER_STATISTICS', 'PATIENT_STATISTICS', 'APPOINTMENTS', 'LAB_ORDERS']) {
  const r = await call('POST', '/reports', manager, { type, startDate: '2025-01-01', endDate: today });
  const file = r.status === 201 ? await fetch(`${API}/reports/${r.json.id}/file`, { headers: { authorization: `Bearer ${manager}` } }) : null;
  const head = file ? Buffer.from(await file.arrayBuffer()).subarray(0, 4).toString() : '';
  check(head === '%PDF', `${type} PDF report`);
}
check((await call('GET', '/reports', sana)).status === 403, 'doctors cannot see reports');
const chatPhone = `0301${String(Date.now()).slice(-7)}`;
await call('POST', '/chat/simulate-inbound', manager, { phone: chatPhone, text: 'Hi' });
let menuReply = null;
for (let i = 0; i < 20 && !menuReply; i++) {
  await sleep(500);
  const convs = await call('GET', '/chat/conversations', manager);
  const c = convs.json.find((x) => x.phone.endsWith(chatPhone.slice(1)));
  if (c) menuReply = (await call('GET', `/chat/${encodeURIComponent(c.phone)}`, manager)).json.find((m) => m.direction === 'OUT');
}
check(!!menuReply && /Reply with a number/.test(menuReply.body), 'WhatsApp assistant answers "Hi" with the menu');
check((await call('GET', '/feedback/summary', manager)).status === 200, 'ratings summary');

// ───────────────────────── admin ─────────────────────────
section('Administrator');
check((await call('GET', '/users', admin)).json?.length >= 8, 'staff accounts listed');
check((await call('GET', '/users', manager)).status === 200, 'management can see the staff list (to assign work)');
check((await call('POST', '/users', manager, { username: 'nope', fullName: 'Nope', role: 'NURSE' })).status === 403, 'only the administrator creates accounts');
check((await call('GET', '/settings', admin)).status === 200, 'policies readable');
check((await call('GET', '/audit', admin)).status === 200, 'activity log readable');

// ───────────────────────── public screens ─────────────────────────
section('Public screens (no login)');
check((await call('GET', '/public/tv/1?key=demo-gyn-display-key-0001')).status === 200, 'waiting-room TV board');
check((await call('GET', '/public/tv/1?key=wrong')).status !== 200, 'TV board rejects a wrong key');
check((await call('GET', '/public/bills/demo-bill-csection')).status === 200, 'itemised bill page');
check((await call('GET', '/public/qr/gyn-opd-waiting')).status === 200, 'QR location lookup');

console.log(`\n${passes} passed, ${failures} failed`);
process.exitCode = failures ? 1 : 0;
