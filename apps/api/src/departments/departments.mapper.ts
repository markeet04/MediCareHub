import { Prisma } from '@prisma/client';
import type { DepartmentAdminView, DepartmentView } from '@hp/shared';
import { minutesToHhmm } from '../common/time';

export const departmentInclude = {
  head: { select: { id: true, fullName: true } },
  onDutyDoctor: { select: { id: true, fullName: true } },
} satisfies Prisma.DepartmentInclude;

export type DepartmentWithHead = Prisma.DepartmentGetPayload<{ include: typeof departmentInclude }>;

type LocationParts = Pick<Prisma.DepartmentGetPayload<object>, 'block' | 'floor' | 'room' | 'directions'>;

/** "Block B, Basement, Room 4 — next to the pharmacy". `roomOverride` comes from the doctor's schedule. */
export function locationText(d: LocationParts, roomOverride?: string | null): string {
  const place = [d.block, d.floor, roomOverride ?? d.room].filter(Boolean).join(', ');
  if (place && d.directions) return `${place} — ${d.directions}`;
  return place || d.directions || '';
}

/** "2:00 pm – 6:00 pm" or null when visiting is unrestricted. */
export function visitingHoursText(d: Pick<Prisma.DepartmentGetPayload<object>, 'visitingStartMinute' | 'visitingEndMinute'>): string | null {
  if (d.visitingStartMinute == null || d.visitingEndMinute == null) return null;
  const fmt = (m: number) => {
    const h = Math.floor(m / 60);
    const mm = String(m % 60).padStart(2, '0');
    return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`;
  };
  return `${fmt(d.visitingStartMinute)} – ${fmt(d.visitingEndMinute)}`;
}

export function toDepartmentView(d: DepartmentWithHead): DepartmentView {
  return {
    id: d.id,
    name: d.name,
    code: d.code,
    block: d.block,
    floor: d.floor,
    room: d.room,
    directions: d.directions,
    locationText: locationText(d),
    head: d.head,
    onDutyDoctor: d.onDutyDoctor,
    visitingStart: d.visitingStartMinute == null ? null : minutesToHhmm(d.visitingStartMinute),
    visitingEnd: d.visitingEndMinute == null ? null : minutesToHhmm(d.visitingEndMinute),
    maxVisitorsPerPatient: d.maxVisitorsPerPatient,
    isActive: d.isActive,
  };
}

export const toDepartmentAdminView = (d: DepartmentWithHead): DepartmentAdminView => ({
  ...toDepartmentView(d),
  displayKey: d.displayKey,
});
