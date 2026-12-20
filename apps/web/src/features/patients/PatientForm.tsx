import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { BLOOD_GROUPS, HEALTH_CARD_LABELS, HealthCardType, normalizeCnic, normalizePhone, type PatientView } from '@hp/shared';
import { useCreatePatient, useUpdatePatient } from '@/api/patients';
import { Button, Field, InlineError, Input, Select, Toggle } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter the patient’s name'),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, 'Enter a valid mobile number, e.g. 0300-1234567'),
  cnic: z
    .string()
    .trim()
    .refine((v) => !v || normalizeCnic(v) !== null, 'CNIC must have 13 digits'),
  gender: z.enum(['', 'FEMALE', 'MALE', 'OTHER']),
  dateOfBirth: z.string(),
  address: z.string().trim().max(300, 'Keep the address under 300 characters'),
  bloodGroup: z.string(),
  whatsappOptIn: z.boolean(),
  healthCard: z.enum(['NONE', 'SEHAT_PUNJAB', 'SEHAT_KPK']),
  healthCardNumber: z.string().trim(),
});
type FormValues = z.infer<typeof schema>;

interface Props {
  patient?: PatientView;
  /** Pre-fill from a search term (phone or name). */
  initialSearch?: string;
  onSaved: (patient: PatientView) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/** Register or edit a patient. Phone/CNIC are normalised by the API too. */
export function PatientForm({ patient, initialSearch, onSaved, onCancel, submitLabel }: Props) {
  const create = useCreatePatient();
  const update = useUpdatePatient();
  const [error, setError] = useState<string | null>(null);
  const searchIsPhone = initialSearch ? normalizePhone(initialSearch) !== null : false;

  const { register, handleSubmit, control, formState, watch } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: patient?.fullName ?? (initialSearch && !searchIsPhone ? initialSearch : ''),
      phone: patient?.phone ?? (searchIsPhone ? initialSearch : ''),
      cnic: patient?.cnic ?? '',
      gender: patient?.gender ?? 'FEMALE',
      dateOfBirth: patient?.dateOfBirth ?? '',
      address: patient?.address ?? '',
      bloodGroup: patient?.bloodGroup ?? '',
      whatsappOptIn: patient?.whatsappOptIn ?? true,
      healthCard: patient?.healthCard ?? 'NONE',
      healthCardNumber: patient?.healthCardNumber ?? '',
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    const body = {
      fullName: v.fullName,
      phone: v.phone,
      cnic: v.cnic || undefined,
      gender: v.gender || undefined,
      dateOfBirth: v.dateOfBirth || undefined,
      address: v.address || null,
      bloodGroup: v.bloodGroup || null,
      whatsappOptIn: v.whatsappOptIn,
      healthCard: v.healthCard,
      healthCardNumber: v.healthCard !== 'NONE' ? v.healthCardNumber || undefined : undefined,
    };
    try {
      const saved = patient ? await update.mutateAsync({ id: patient.id, ...body }) : await create.mutateAsync(body);
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  const e = formState.errors;
  const healthCard = watch('healthCard');
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <InlineError>{error}</InlineError>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={e.fullName?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...register('fullName')} autoFocus />}
        </Field>
        <Field label="Mobile (WhatsApp)" required error={e.phone?.message}>
          {(p) => <Input {...p} {...register('phone')} inputMode="tel" placeholder="0300-1234567" />}
        </Field>
        <Field label="CNIC" error={e.cnic?.message} hint="Optional — avoids duplicate records">
          {(p) => <Input {...p} {...register('cnic')} inputMode="numeric" placeholder="35202-1234567-1" />}
        </Field>
        <Field label="Gender">
          {(p) => (
            <Select {...p} {...register('gender')}>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
              <option value="">Prefer not to say</option>
            </Select>
          )}
        </Field>
        <Field label="Date of birth">{(p) => <Input {...p} {...register('dateOfBirth')} type="date" />}</Field>
        <Field label="Blood group">
          {(p) => (
            <Select {...p} {...register('bloodGroup')}>
              <option value="">Not known</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Address" error={e.address?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...register('address')} placeholder="House, street, area, city" />}
        </Field>
        <Field label="Health card" hint="Eligibility is checked automatically from the CNIC">
          {(p) => (
            <Select {...p} {...register('healthCard')}>
              {Object.values(HealthCardType).map((c) => (
                <option key={c} value={c}>
                  {HEALTH_CARD_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {healthCard !== 'NONE' && (
          <Field label="Card number" hint="Leave blank if it is the CNIC">
            {(p) => <Input {...p} {...register('healthCardNumber')} />}
          </Field>
        )}
      </div>
      <div className="rounded-xl border border-border bg-surface-muted p-3">
        <Controller
          control={control}
          name="whatsappOptIn"
          render={({ field }) => (
            <Toggle
              checked={field.value}
              onChange={field.onChange}
              label="Patient agrees to WhatsApp updates"
              description="Token number, doctor delays and when their turn is near. Ask the patient before switching this on."
            />
          )}
        />
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={formState.isSubmitting}>
          {submitLabel ?? (patient ? 'Save changes' : 'Register patient')}
        </Button>
      </div>
    </form>
  );
}
