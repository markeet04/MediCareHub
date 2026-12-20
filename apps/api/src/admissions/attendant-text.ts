import { BadRequestException } from '@nestjs/common';
import { AttendantUpdateType } from '@prisma/client';

export interface AttendantTextInput {
  type: AttendantUpdateType;
  patientName: string;
  ward: string;
  detail?: string;
  place?: string;
}

const required = (value: string | undefined, what: string): string => {
  if (!value) throw new BadRequestException(`${what} is required for this update`);
  return value;
};

const withDetail = (base: string, detail?: string) => (detail ? `${base} ${detail}` : base);

/** The human sentence for each one-tap status, used in the WhatsApp message and the staff timeline. */
export function attendantUpdateText(i: AttendantTextInput): string {
  switch (i.type) {
    case AttendantUpdateType.IN_THEATRE:
      return withDetail(`${i.patientName} has been taken to the operation theatre.`, i.detail);
    case AttendantUpdateType.OUT_OF_THEATRE:
      return withDetail(`${i.patientName} is out of theatre and has been moved to recovery.`, i.detail);
    case AttendantUpdateType.DELIVERED:
      return i.detail ? `Delivered. ${i.detail}` : 'Delivered — mother and baby are stable.';
    case AttendantUpdateType.MEDICINE_NEEDED:
      return `Please buy the following and bring it to ${i.ward}: ${required(i.detail, 'The medicine name')}`;
    case AttendantUpdateType.READY_FOR_DISCHARGE:
      return `${i.patientName} will be ready for discharge at ${required(i.detail, 'The discharge time')}. Please come to ${i.ward} to complete the formalities.`;
    case AttendantUpdateType.CALL_ATTENDANT:
      return `You are requested at ${required(i.place, 'The meeting place')}.`;
    case AttendantUpdateType.CUSTOM:
      return required(i.detail, 'The message');
  }
}
