import type { Role } from '@hp/shared';

export interface Portal {
  /** Sidebar heading, as in the Blazor layouts ("Administration", "Doctor Panel"…). */
  title: string;
  /** Bootstrap Icons class for the sidebar heading. */
  icon: string;
  /** Bootstrap Icons class for the brand in the top bar. */
  brandIcon: string;
  /** Sidebar / accent colour (the layout's --bs-primary or --bs-teal). */
  color: string;
  /** Login card. */
  card: { title: string; description: string };
}

/**
 * Each role works in its own portal, as in the original MediCare-Hub. Admin,
 * Doctor, Reception and Lab keep the Blazor layouts' exact colours and titles;
 * Management, Nurse and Pharmacist are new and get colours of their own.
 */
export const PORTALS: Record<Role, Portal> = {
  ADMIN: {
    title: 'Administration',
    icon: 'bi-speedometer2',
    brandIcon: 'bi-hospital',
    color: '#3f6ad8',
    card: { title: 'Administrator', description: 'Staff accounts, departments, schedules and policies' },
  },
  MANAGER: {
    title: 'Management',
    icon: 'bi-graph-up-arrow',
    brandIcon: 'bi-hospital',
    color: '#6f42c1',
    card: { title: 'Management', description: 'Dashboard, delays, complaints and ratings' },
  },
  RECEPTIONIST: {
    title: 'Reception Portal',
    icon: 'bi-reception-4',
    brandIcon: 'bi-hospital',
    color: '#3a87ad',
    card: { title: 'Reception', description: 'Tokens, walk-ins, patients and the gate' },
  },
  NURSE: {
    title: 'Nurse Station',
    icon: 'bi-heart-pulse',
    brandIcon: 'bi-hospital',
    color: '#d63384',
    card: { title: 'Nurse', description: 'Queue, admissions, attendant updates and visitors' },
  },
  DOCTOR: {
    title: 'Doctor Panel',
    icon: 'bi-activity',
    brandIcon: 'bi-hospital',
    color: '#20c997',
    card: { title: 'Doctor', description: 'Your clinic, tests, prescriptions and results' },
  },
  LAB_TECH: {
    title: 'Lab Operations',
    icon: 'bi-clipboard-data',
    brandIcon: 'bi-hospital',
    color: '#20c997',
    card: { title: 'Lab Technician', description: 'Samples and test results' },
  },
  PHARMACIST: {
    title: 'Pharmacy',
    icon: 'bi-capsule',
    brandIcon: 'bi-hospital',
    color: '#fd7e14',
    card: { title: 'Pharmacist', description: 'Prescriptions, dispensing and stock' },
  },
};


export interface LoginGroup {
  id: 'clinical' | 'services' | 'admin';
  title: string;
  description: string;
  icon: string;
  roles: Role[];
}

/** First step of sign-in: pick an area, then the role within it (keeps each step short). */
export const LOGIN_GROUPS: LoginGroup[] = [
  { id: 'clinical', title: 'Clinical Care', description: 'Doctors and nurses', icon: 'bi-heart-pulse', roles: ['DOCTOR', 'NURSE'] },
  { id: 'services', title: 'Front Desk & Services', description: 'Reception, laboratory and pharmacy', icon: 'bi-building', roles: ['RECEPTIONIST', 'LAB_TECH', 'PHARMACIST'] },
  { id: 'admin', title: 'Administration', description: 'Hospital administrators and management', icon: 'bi-speedometer2', roles: ['ADMIN', 'MANAGER'] },
];
