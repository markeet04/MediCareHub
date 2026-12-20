import { toast } from 'sonner';
import { ROLE_LABELS } from '@hp/shared';
import { useAuth, useUser } from '@/auth/AuthProvider';
import { PORTALS } from '@/components/layout/portal';
import { Button, Card, CardBody, CardHeader, Field, InlineError, Input, KeyValue, PageHeader } from '@/components/ui';
import { usePasswordChange } from './usePasswordChange';

/** The Profile page each Blazor portal had: who you are, change password, sign out. */
export function ProfilePage() {
  const user = useUser();
  const { logout } = useAuth();
  const { form, submit, error } = usePasswordChange(() => toast.success('Password changed'));
  const errors = form.formState.errors;
  const portal = PORTALS[user.role];

  return (
    <>
      <PageHeader title="My Profile" description="Your account details and password" />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardBody className="p-6 text-center">
            <div className="mx-auto mb-3 flex size-24 items-center justify-center rounded-full text-white" style={{ backgroundColor: portal.color }}>
              <i className="bi bi-person text-5xl" />
            </div>
            <h5 className="mb-1 font-bold">{user.fullName}</h5>
            <span className="badge rounded-full text-white" style={{ backgroundColor: portal.color }}>
              {ROLE_LABELS[user.role]}
            </span>
            <dl className="mt-6 grid gap-4 text-start">
              <KeyValue label="Username">{user.username}</KeyValue>
              <KeyValue label="Portal">{portal.title}</KeyValue>
            </dl>
            <Button variant="danger" block className="mt-6" icon={<i className="bi bi-box-arrow-right" />} onClick={() => void logout()}>
              Logout
            </Button>
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title="Change Password" />
          <CardBody>
            <form onSubmit={submit} className="grid gap-4 md:max-w-md" noValidate>
              {error && <InlineError>{error}</InlineError>}
              <Field label="Current password" error={errors.currentPassword?.message}>
                {(p) => <Input {...p} {...form.register('currentPassword')} type="password" autoComplete="current-password" />}
              </Field>
              <Field label="New password" error={errors.newPassword?.message} hint="At least 10 characters, with letters and numbers.">
                {(p) => <Input {...p} {...form.register('newPassword')} type="password" autoComplete="new-password" />}
              </Field>
              <Field label="Confirm new password" error={errors.confirm?.message}>
                {(p) => <Input {...p} {...form.register('confirm')} type="password" autoComplete="new-password" />}
              </Field>
              <div>
                <Button type="submit" loading={form.formState.isSubmitting}>
                  Update Password
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
