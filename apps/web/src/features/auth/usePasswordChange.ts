import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage } from '@/lib/api-client';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(10, 'At least 10 characters')
      .regex(/[A-Za-z]/, 'Include a letter')
      .regex(/\d/, 'Include a number'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
export type PasswordFormValues = z.infer<typeof schema>;

/** Form state + submit for changing the signed-in user's password (first login and Profile). */
export function usePasswordChange(onDone: () => void) {
  const { changePassword } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PasswordFormValues>({ resolver: zodResolver(schema) });

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(null);
    try {
      await changePassword({ currentPassword, newPassword });
      form.reset();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  return { form, submit, error };
}
