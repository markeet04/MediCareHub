import { Role } from '@hp/shared';

/** Where each role lands after signing in. */
export const HOME_BY_ROLE: Record<Role, string> = {
  ADMIN: '/dashboard',
  MANAGER: '/dashboard',
  RECEPTIONIST: '/opd',
  NURSE: '/opd',
  DOCTOR: '/my-clinic',
  LAB_TECH: '/lab',
  PHARMACIST: '/pharmacy',
};

const { ADMIN, MANAGER, RECEPTIONIST, NURSE, DOCTOR, LAB_TECH, PHARMACIST } = Role;

/** Role groups mirrored from the API's @Roles() decorators (the API remains the authority). */
export const CAN = {
  issueTokens: [RECEPTIONIST, NURSE, ADMIN],
  checkIn: [RECEPTIONIST, NURSE, ADMIN],
  markArrived: [DOCTOR, NURSE, RECEPTIONIST, ADMIN],
  runQueue: [DOCTOR, NURSE, ADMIN],
  noShow: [DOCTOR, NURSE, RECEPTIONIST, ADMIN],
  cancelToken: [RECEPTIONIST, NURSE, ADMIN],
  collectFee: [RECEPTIONIST, ADMIN],
  reschedule: [RECEPTIONIST, NURSE, DOCTOR, ADMIN],
  managePatients: [ADMIN, RECEPTIONIST, NURSE],
  admit: [RECEPTIONIST, NURSE, ADMIN],
  attendantUpdates: [NURSE, DOCTOR, ADMIN],
  discharge: [NURSE, RECEPTIONIST, ADMIN],
  logComplaint: [ADMIN, MANAGER, RECEPTIONIST, NURSE],
  prescribe: [DOCTOR],
  orderTests: [DOCTOR],
  labWork: [LAB_TECH, ADMIN],
  dispense: [PHARMACIST, ADMIN],
  manageStock: [PHARMACIST, ADMIN],
  billing: [RECEPTIONIST, NURSE, ADMIN],
  procedures: [NURSE, DOCTOR, ADMIN],
  issuePasses: [NURSE, RECEPTIONIST, ADMIN],
  approveGate: [NURSE, MANAGER, ADMIN],
  scanGate: [RECEPTIONIST, ADMIN],
  claims: [RECEPTIONIST, NURSE, ADMIN, MANAGER],
  fixFaults: [ADMIN],
  setOnDuty: [ADMIN, MANAGER, NURSE],
  management: [ADMIN, MANAGER],
  admin: [ADMIN],
} satisfies Record<string, Role[]>;

export const can = (role: Role, action: keyof typeof CAN) => (CAN[action] as Role[]).includes(role);
