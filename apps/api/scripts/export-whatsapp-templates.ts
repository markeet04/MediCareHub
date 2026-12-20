/**
 * Writes docs/whatsapp-templates.md: every outbound template in the exact form
 * WhatsApp Manager asks for (name, category, language, body with {{1}}..{{n}},
 * sample values), and flags bodies Meta would reject.
 *
 *   npx tsx scripts/export-whatsapp-templates.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { MESSAGE_TEMPLATES } from '@hp/shared';

const SAMPLES: Record<string, string> = {
  patientName: 'Ayesha Khan',
  doctorName: 'Dr. Sana Malik',
  tokenNo: '12',
  date: 'Mon 19 Oct',
  time: '9:00 am',
  location: 'Block B, Basement, OPD Room 4',
  eta: '35 min',
  delayMinutes: '60',
  ahead: '2',
  attendantName: 'Tariq Butt',
  message: 'Your patient is out of theatre and stable.',
  place: 'Gynae basement entrance',
  ticketNo: 'CMP-26-00012',
  slaHours: '48',
  resolution: 'The washroom has been cleaned and restocked.',
  testName: 'CBC',
  link: 'https://hospital.example/r/abc123',
  newDoctorName: 'Dr. Amina Qureshi',
  visitorName: 'Waqas Malik',
  ward: 'Gynae Ward',
  validUntil: '25 Oct, 8:00 pm',
  hospitalName: 'Demo Teaching Hospital',
  reviewUrl: 'https://g.page/r/example/review',
  title: 'Submit discharge summary',
  dueAt: '20 Oct, 5:00 pm',
  packageName: 'Normal delivery package',
  price: '45,000',
  total: '82,500',
  items: 'Panadol 500 mg × 10; Augmentin 625 mg × 14',
  outside: 'Rocephin 1 g (not available at the hospital pharmacy)',
  category: 'Water',
  helpline: '042-111-000-111',
  update: 'Baby girl delivered, 3.1 kg. Mother and baby are stable.',
  hours: '24',
  fromDoctor: 'Dr. Sana Malik',
  toDoctor: 'Dr. Amina Qureshi',
  name: 'Ayesha Khan',
  task: 'Submit the discharge summary',
  dueDate: '20 Oct, 5:00 pm',
  available: 'Panadol 500 mg × 10',
  unavailable: 'Rocephin 1 g × 2',
};

const issues: string[] = [];
const sections: string[] = [];

for (const def of Object.values(MESSAGE_TEMPLATES)) {
  if (def.freeForm) continue; // session replies need no approval
  const index = new Map(def.params.map((p, i) => [p, i + 1]));
  const body = def.body.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const n = index.get(name);
    if (!n) issues.push(`${def.metaName}: {{${name}}} is not in params`);
    return `{{${n ?? '?'}}}`;
  });

  const problems: string[] = [];
  if (/^\s*\{\{\d+\}\}/.test(body)) problems.push('starts with a variable');
  if (/\{\{\d+\}\}[\s.!]*$/.test(body)) problems.push('ends with a variable');
  if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(body)) problems.push('two variables side by side');
  if (body.length > 1024) problems.push('longer than 1024 characters');
  problems.forEach((p) => issues.push(`${def.metaName}: ${p}`));

  sections.push(
    [
      `## ${def.metaName}`,
      '',
      `- **Category:** Utility · **Language:** English (${def.language})`,
      '',
      '**Body** (paste as is):',
      '',
      '```',
      body,
      '```',
      '',
      '**Sample values:**',
      '',
      ...def.params.map((p, i) => `${i + 1}. ${SAMPLES[p] ?? `(sample ${p})`}`),
      problems.length ? `\n> ⚠️ Meta may reject this: ${problems.join(', ')}.` : '',
    ].join('\n'),
  );
}

const out = resolve(__dirname, '../../../docs/whatsapp-templates.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  [
    '# WhatsApp templates to submit',
    '',
    'Generated from `packages/shared/src/templates.ts` — do not edit by hand; rerun `npx tsx scripts/export-whatsapp-templates.ts` in `apps/api`.',
    '',
    'In WhatsApp Manager → **Message templates → Create template**: choose **Utility**, enter the **name** exactly as below, language **English**, paste the **body**, then fill the sample values in order. No header, footer or buttons.',
    '',
    '',
  ].join('\n') + sections.join('\n\n') + '\n',
);
console.log(`Wrote ${out} (${sections.length} templates)`);
console.log(issues.length ? `\nIssues:\n${issues.join('\n')}` : 'No rule problems found.');
