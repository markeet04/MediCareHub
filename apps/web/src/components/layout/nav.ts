import { Role } from '@hp/shared';

export interface NavItem {
  to: string;
  label: string;
  /** Bootstrap Icons class, as in the Blazor sidebars. */
  icon: string;
  roles: Role[];
  /** Different wording for some roles (e.g. a doctor's "Lab Orders"). */
  labelFor?: Partial<Record<Role, string>>;
  /** Doctors only see this when they head a department. */
  doctorsWhoHead?: boolean;
}

/** Facts about the signed-in user that decide what the menu shows. */
export interface NavContext {
  role: Role;
  isDepartmentHead: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

const ALL = Object.values(Role);
const { ADMIN, MANAGER, RECEPTIONIST, NURSE, DOCTOR, LAB_TECH, PHARMACIST } = Role;
const CLINICAL = [ADMIN, MANAGER, RECEPTIONIST, NURSE, DOCTOR];

export const NAV: NavSection[] = [
  {
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: 'bi-grid-1x2', roles: [ADMIN, MANAGER] },
      { to: '/my-clinic', label: 'My Clinic', icon: 'bi-grid-1x2', roles: [DOCTOR] },
      { to: '/my-patients', label: 'Patients', icon: 'bi-people', roles: [DOCTOR] },
      { to: '/notes', label: 'Treatment Plans', icon: 'bi-clipboard2-pulse', roles: [DOCTOR] },
      { to: '/ai-predictions', label: 'AI Predictions', icon: 'bi-robot', roles: [DOCTOR] },
      { to: '/results', label: 'Pending Results', icon: 'bi-hourglass-split', roles: [DOCTOR, NURSE, MANAGER], labelFor: { DOCTOR: 'Lab Orders' } },
      { to: '/opd', label: 'OPD Today', icon: 'bi-list-ol', roles: [RECEPTIONIST, NURSE, ADMIN, MANAGER] },
      { to: '/admissions', label: 'Admissions', icon: 'bi-hospital', roles: CLINICAL },
      { to: '/patients', label: 'Patients', icon: 'bi-people', roles: [RECEPTIONIST, NURSE, ADMIN] },
      { to: '/claims', label: 'Sehat Card Claims', icon: 'bi-card-checklist', roles: [RECEPTIONIST, NURSE, ADMIN, MANAGER] },
      { to: '/lab', label: 'Lab Worklist', icon: 'bi-clipboard2-pulse', roles: [LAB_TECH, ADMIN] },
      { to: '/pharmacy', label: 'Prescriptions', icon: 'bi-prescription2', roles: [PHARMACIST, ADMIN] },
      { to: '/pharmacy/stock', label: 'Stock', icon: 'bi-box-seam', roles: [PHARMACIST, ADMIN, MANAGER] },
      { to: '/gate', label: 'Gate Scanner', icon: 'bi-qr-code-scan', roles: [RECEPTIONIST, ADMIN] },
      { to: '/gate/approvals', label: 'Gate Approvals', icon: 'bi-door-open', roles: [NURSE, MANAGER, ADMIN] },
      { to: '/maintenance', label: 'Faults', icon: 'bi-tools', roles: [ADMIN, MANAGER, NURSE] },
      // Complaints are assigned to department heads, so other doctors have nothing to act on.
      { to: '/complaints', label: 'Complaints', icon: 'bi-chat-left-text', roles: CLINICAL, doctorsWhoHead: true },
      // For the people who answer callers and run the hospital.
      { to: '/directory', label: 'Service Directory', icon: 'bi-geo-alt', roles: [ADMIN, MANAGER, RECEPTIONIST, NURSE] },
    ],
  },
  {
    title: 'Patient experience',
    items: [
      { to: '/feedback', label: 'Ratings & Reviews', icon: 'bi-star', roles: [ADMIN, MANAGER] },
      { to: '/demo-phone', label: 'WhatsApp (Demo Phone)', icon: 'bi-whatsapp', roles: [ADMIN, MANAGER] },
      { to: '/messages', label: 'Message Log', icon: 'bi-chat-dots', roles: [ADMIN, MANAGER] },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/admin/users', label: 'Manage Users', icon: 'bi-people', roles: [ADMIN] },
      { to: '/admin/departments', label: 'Departments & TVs', icon: 'bi-building', roles: [ADMIN] },
      { to: '/admin/reports', label: 'Reports', icon: 'bi-file-earmark-bar-graph', roles: [ADMIN, MANAGER] },
      { to: '/admin/schedules', label: 'Clinic Schedules', icon: 'bi-calendar-week', roles: [ADMIN, MANAGER] },
      { to: '/admin/directory', label: 'Services & Info', icon: 'bi-journal-text', roles: [ADMIN, MANAGER] },
      { to: '/admin/packages', label: 'Packages & Prices', icon: 'bi-box2-heart', roles: [ADMIN, MANAGER] },
      { to: '/admin/qr', label: 'QR Codes', icon: 'bi-qr-code', roles: [ADMIN, MANAGER] },
      { to: '/admin/settings', label: 'Policies', icon: 'bi-sliders', roles: [ADMIN, MANAGER] },
      { to: '/admin/audit', label: 'Activity Logs', icon: 'bi-activity', roles: [ADMIN, MANAGER] },
    ],
  },
  {
    items: [{ to: '/profile', label: 'Profile', icon: 'bi-person-circle', roles: ALL }],
  },
];

const visible = (i: NavItem, ctx: NavContext) => i.roles.includes(ctx.role) && !(i.doctorsWhoHead && ctx.role === DOCTOR && !ctx.isDepartmentHead);

export const navFor = (ctx: NavContext): NavSection[] =>
  NAV.map((s) => ({
    ...s,
    items: s.items.filter((i) => visible(i, ctx)).map((i) => ({ ...i, label: i.labelFor?.[ctx.role] ?? i.label })),
  })).filter((s) => s.items.length > 0);
