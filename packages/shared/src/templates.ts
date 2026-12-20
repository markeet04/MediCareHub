/**
 * Outbound WhatsApp message templates. Every business-initiated WhatsApp message
 * must use a template pre-approved by Meta, so this list is also the submission list.
 * The `metaName` is what gets registered in WhatsApp Manager; `params` are the
 * ordered {{1}}, {{2}}... body variables.
 */
export const MessageTemplateKey = {
  TOKEN_ISSUED: 'TOKEN_ISSUED',
  DOCTOR_LATE: 'DOCTOR_LATE',
  DOCTOR_ARRIVED: 'DOCTOR_ARRIVED',
  LONG_DELAY: 'LONG_DELAY',
  NEAR_TURN: 'NEAR_TURN',
  YOUR_TURN: 'YOUR_TURN',
  ATTENDANT_UPDATE: 'ATTENDANT_UPDATE',
  CALL_ATTENDANT: 'CALL_ATTENDANT',
  COMPLAINT_RECEIVED: 'COMPLAINT_RECEIVED',
  COMPLAINT_RESOLVED: 'COMPLAINT_RESOLVED',
  RESULTS_READY: 'RESULTS_READY',
  RESULTS_REASSIGNED: 'RESULTS_REASSIGNED',
  VISITOR_PASS: 'VISITOR_PASS',
  FEEDBACK_REQUEST: 'FEEDBACK_REQUEST',
  REVIEW_INVITE: 'REVIEW_INVITE',
  CLAIM_DEADLINE: 'CLAIM_DEADLINE',
  PACKAGE_INFO: 'PACKAGE_INFO',
  BILL_READY: 'BILL_READY',
  PRESCRIPTION: 'PRESCRIPTION',
  FAULT_RECEIVED: 'FAULT_RECEIVED',
  FAULT_FIXED: 'FAULT_FIXED',
  /** Free-form reply inside the 24-hour customer-service window (self-service menu). No Meta approval needed. */
  SESSION_REPLY: 'SESSION_REPLY',
} as const;
export type MessageTemplateKey = (typeof MessageTemplateKey)[keyof typeof MessageTemplateKey];

export interface MessageTemplateDefinition {
  key: MessageTemplateKey;
  metaName: string;
  language: string;
  /** Ordered parameter names, mapped to {{1}}..{{n}}. */
  params: readonly string[];
  /** Body with {{name}} placeholders, used for rendering and for the Meta submission text. */
  body: string;
  /** Sent as a plain text message (only allowed within 24 h of the patient's last message). */
  freeForm?: boolean;
}

const t = (
  key: MessageTemplateKey,
  metaName: string,
  params: readonly string[],
  body: string,
): MessageTemplateDefinition => ({ key, metaName, language: 'en', params, body });

export const MESSAGE_TEMPLATES: Record<MessageTemplateKey, MessageTemplateDefinition> = {
  TOKEN_ISSUED: t(
    'TOKEN_ISSUED',
    'opd_token_issued',
    ['patientName', 'tokenNo', 'doctorName', 'date', 'time', 'location', 'eta'],
    'Assalam-o-Alaikum {{patientName}}. Your token is #{{tokenNo}} with {{doctorName}} on {{date}} (clinic starts {{time}}). Location: {{location}}. Estimated wait: {{eta}}. We will message you when the doctor arrives and when your turn is near.',
  ),
  DOCTOR_LATE: t(
    'DOCTOR_LATE',
    'opd_doctor_late',
    ['patientName', 'doctorName'],
    'Dear {{patientName}}, {{doctorName}} is running late today. If you have not left home yet, please wait — we will message you as soon as the doctor arrives.',
  ),
  DOCTOR_ARRIVED: t(
    'DOCTOR_ARRIVED',
    'opd_doctor_arrived',
    ['patientName', 'doctorName', 'tokenNo', 'eta'],
    'Dear {{patientName}}, {{doctorName}} has arrived. You are token #{{tokenNo}}, estimated wait {{eta}}. Please be at the clinic in time.',
  ),
  LONG_DELAY: t(
    'LONG_DELAY',
    'opd_long_delay',
    ['patientName', 'doctorName', 'helpline'],
    'Dear {{patientName}}, we apologise: {{doctorName}} is delayed by more than 2 hours. You may reschedule free of charge — reply to this message or call {{helpline}}. We are sorry for the inconvenience.',
  ),
  NEAR_TURN: t(
    'NEAR_TURN',
    'opd_near_turn',
    ['patientName', 'tokenNo', 'ahead', 'location'],
    'Dear {{patientName}}, token #{{tokenNo}}: your turn is near ({{ahead}} patient(s) ahead of you). Please come to {{location}} now.',
  ),
  YOUR_TURN: t(
    'YOUR_TURN',
    'opd_your_turn',
    ['patientName', 'tokenNo', 'location'],
    'Token #{{tokenNo}} — {{patientName}}, it is your turn. Please go to {{location}} now.',
  ),
  ATTENDANT_UPDATE: t(
    'ATTENDANT_UPDATE',
    'ipd_attendant_update',
    ['attendantName', 'patientName', 'update'],
    'Dear {{attendantName}}, update about {{patientName}}: {{update}} — Ward staff',
  ),
  CALL_ATTENDANT: t(
    'CALL_ATTENDANT',
    'ipd_call_attendant',
    ['attendantName', 'patientName', 'place'],
    'Dear {{attendantName}}, you are requested for {{patientName}}. Please come to {{place}} as soon as possible.',
  ),
  COMPLAINT_RECEIVED: t(
    'COMPLAINT_RECEIVED',
    'complaint_received',
    ['ticketNo', 'hours'],
    'Thank you for your feedback. Your complaint number is {{ticketNo}}. It has been assigned to the responsible department and will be reviewed within {{hours}} hours.',
  ),
  COMPLAINT_RESOLVED: t(
    'COMPLAINT_RESOLVED',
    'complaint_resolved',
    ['ticketNo', 'resolution'],
    'Your complaint {{ticketNo}} has been closed. Outcome: {{resolution}} Thank you for telling us.',
  ),
  RESULTS_READY: t(
    'RESULTS_READY',
    'lab_results_ready',
    ['patientName', 'testName', 'link'],
    'Dear {{patientName}}, your {{testName}} report is ready. You can view it here: {{link}} — your doctor has also been informed.',
  ),
  RESULTS_REASSIGNED: t(
    'RESULTS_REASSIGNED',
    'lab_results_reassigned',
    ['patientName', 'fromDoctor', 'toDoctor', 'location'],
    'Dear {{patientName}}, {{fromDoctor}} has left for the day. {{toDoctor}} will now review your test results and see you. Please wait at {{location}} until you are called.',
  ),
  VISITOR_PASS: t(
    'VISITOR_PASS',
    'ipd_visitor_pass',
    ['visitorName', 'patientName', 'validUntil', 'link'],
    'Dear {{visitorName}}, your visitor pass for {{patientName}} is ready (valid until {{validUntil}}). Show this QR code at the gate: {{link}} The pass is for you only.',
  ),
  FEEDBACK_REQUEST: t(
    'FEEDBACK_REQUEST',
    'opd_feedback_request',
    ['patientName', 'doctorName'],
    'Dear {{patientName}}, thank you for visiting {{doctorName}} today. How was your visit? Please reply with a number from 1 (very poor) to 5 (excellent).',
  ),
  REVIEW_INVITE: t(
    'REVIEW_INVITE',
    'opd_review_invite',
    ['patientName', 'link'],
    'Thank you, {{patientName}}! We are glad your visit went well. Could you spare a minute to share it on Google? {{link}} Thank you!',
  ),
  CLAIM_DEADLINE: t(
    'CLAIM_DEADLINE',
    'sehat_claim_deadline',
    ['name', 'patientName', 'task', 'dueDate'],
    'Dear {{name}}, reminder for the Sehat card claim of {{patientName}}: {{task}} by {{dueDate}}. Missing this deadline can cause the claim to be rejected.',
  ),
  PACKAGE_INFO: t(
    'PACKAGE_INFO',
    'ipd_package_info',
    ['patientName', 'packageName', 'price', 'link'],
    'Dear {{patientName}}, the {{packageName}} package costs Rs {{price}}. What is included and excluded: {{link}} Reply here if you have questions.',
  ),
  BILL_READY: t(
    'BILL_READY',
    'ipd_bill_ready',
    ['patientName', 'total', 'link'],
    'Dear {{patientName}}, your itemised hospital bill is ready. Total: Rs {{total}}. See every item here: {{link}} Please contact the billing counter with any questions.',
  ),
  PRESCRIPTION: t(
    'PRESCRIPTION',
    'opd_prescription_stock',
    ['patientName', 'doctorName', 'available', 'unavailable'],
    'Dear {{patientName}}, your prescription from {{doctorName}}. Available at the hospital pharmacy: {{available}}. Not in stock, please buy outside: {{unavailable}}. Take this message to the pharmacy counter.',
  ),
  FAULT_RECEIVED: t(
    'FAULT_RECEIVED',
    'fault_received',
    ['ticketNo', 'hours'],
    'Thank you for reporting this. Your maintenance ticket is {{ticketNo}}; our team aims to fix it within {{hours}} hours.',
  ),
  FAULT_FIXED: t('FAULT_FIXED', 'fault_fixed', ['ticketNo'], 'Maintenance ticket {{ticketNo}} has been fixed. Thank you for helping us keep the hospital in order.'),
  SESSION_REPLY: { key: 'SESSION_REPLY', metaName: '', language: 'en', params: ['text'], body: '{{text}}', freeForm: true },
};

/** Renders a template body with named variables (used by the simulator and audit log). */
export function renderTemplate(def: MessageTemplateDefinition, vars: Record<string, string>): string {
  return def.body.replace(/\{\{(\w+)\}\}/g, (_, name: string) => vars[name] ?? '');
}
