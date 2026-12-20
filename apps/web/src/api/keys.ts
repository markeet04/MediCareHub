/**
 * Query-key factory. Top-level segments match the realtime events that
 * invalidate them (see realtime/RealtimeProvider.tsx).
 */
export const keys = {
  me: ['me'] as const,
  sessions: {
    all: ['sessions'] as const,
    list: (p: object) => ['sessions', 'list', p] as const,
    mine: (date?: string) => ['sessions', 'mine', date ?? 'today'] as const,
    detail: (id: number) => ['sessions', 'detail', id] as const,
  },
  patients: {
    all: ['patients'] as const,
    search: (p: object) => ['patients', 'search', p] as const,
  },
  admissions: {
    all: ['admissions'] as const,
    list: (p: object) => ['admissions', 'list', p] as const,
    detail: (id: number) => ['admissions', 'detail', id] as const,
  },
  complaints: {
    all: ['complaints'] as const,
    list: (p: object) => ['complaints', 'list', p] as const,
    detail: (id: number) => ['complaints', 'detail', id] as const,
  },
  qrLocations: ['qr-locations'] as const,
  departments: { all: ['departments'] as const, admin: ['departments', 'admin'] as const },
  doctors: (departmentId?: number) => ['doctors', departmentId ?? 'all'] as const,
  schedules: (p: object) => ['schedules', p] as const,
  users: (p: object) => ['users', p] as const,
  settings: ['settings'] as const,
  notifications: ['notifications'] as const,
  messages: {
    all: ['messages'] as const,
    list: (p: object) => ['messages', 'list', p] as const,
    conversations: ['messages', 'conversations'] as const,
    conversation: (phone: string) => ['messages', 'conversation', phone] as const,
    templates: ['messages', 'templates'] as const,
  },
  audit: (p: object) => ['audit', p] as const,
  dashboard: {
    all: ['dashboard'] as const,
    overview: (p: object) => ['dashboard', 'overview', p] as const,
    punctuality: (p: object) => ['dashboard', 'punctuality', p] as const,
    waitTimes: (p: object) => ['dashboard', 'wait-times', p] as const,
    complaints: (p: object) => ['dashboard', 'complaints', p] as const,
  },
  tv: (departmentId: number) => ['tv', departmentId] as const,
  labs: { all: ['labs'] as const, list: (p: object) => ['labs', 'list', p] as const },
  clinical: (patientId: number) => ['labs', 'clinical', patientId] as const,
  pharmacy: {
    all: ['pharmacy'] as const,
    medicines: (p: object) => ['pharmacy', 'medicines', p] as const,
    alternatives: (id: number) => ['pharmacy', 'alternatives', id] as const,
    prescriptions: (p: object) => ['pharmacy', 'prescriptions', p] as const,
  },
  billing: {
    all: ['billing'] as const,
    finance: (admissionId: number) => ['billing', 'finance', admissionId] as const,
    packages: (all: boolean) => ['billing', 'packages', all] as const,
  },
  gate: {
    all: ['gate'] as const,
    events: (p: object) => ['gate', 'events', p] as const,
    passes: (admissionId: number) => ['gate', 'passes', admissionId] as const,
  },
  claims: { all: ['claims'] as const, list: (p: object) => ['claims', 'list', p] as const, forAdmission: (id: number) => ['claims', 'admission', id] as const },
  faults: { all: ['faults'] as const, list: (p: object) => ['faults', 'list', p] as const },
  directory: { services: (p: object) => ['directory', 'services', p] as const, topics: (all: boolean) => ['directory', 'topics', all] as const },
  feedback: { all: ['feedback'] as const, list: (p: object) => ['feedback', 'list', p] as const, summary: (p: object) => ['feedback', 'summary', p] as const },
  chat: { all: ['chat'] as const, conversations: ['chat', 'conversations'] as const, thread: (phone: string) => ['chat', 'thread', phone] as const },
  clinicalActivity: (p: object) => ['dashboard', 'clinical-activity', p] as const,
  upcoming: (doctorId: number) => ['sessions', 'upcoming', doctorId] as const,
  record: {
    all: ['record'] as const,
    myPatients: (p: object) => ['record', 'my-patients', p] as const,
    encounters: (patientId: number) => ['record', 'encounters', patientId] as const,
    notes: (p: object) => ['record', 'notes', p] as const,
    visits: (patientId: number) => ['record', 'visits', patientId] as const,
    risk: (patientId: number) => ['record', 'risk', patientId] as const,
  },
  reports: ['reports'] as const,
};
