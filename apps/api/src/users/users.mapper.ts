import { Prisma } from '@prisma/client';
import type { UserView } from '@hp/shared';

export const userInclude = {
  department: { select: { id: true, name: true } },
  doctorProfile: true,
} satisfies Prisma.UserInclude;

export type UserWithRelations = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export const secondsToMinutes = (seconds: number | null | undefined): number | null =>
  seconds == null ? null : Math.round((seconds / 60) * 10) / 10;

export function toUserView(u: UserWithRelations): UserView {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    department: u.department,
    doctorProfile: u.doctorProfile
      ? {
          specialty: u.doctorProfile.specialty,
          qualifications: u.doctorProfile.qualifications,
          consultationFee: u.doctorProfile.consultationFee?.toNumber() ?? null,
          avgConsultMinutes: secondsToMinutes(u.doctorProfile.avgConsultSeconds),
        }
      : null,
    createdAt: u.createdAt.toISOString(),
  };
}
