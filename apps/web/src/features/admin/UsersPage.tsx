import { KeyRound, Pencil, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ROLE_LABELS, ROLES, normalizePhone, type Role, type UserView } from '@hp/shared';
import { useCreateUser, useDepartments, useResetPassword, useUpdateUser, useUsers } from '@/api/admin';
import { useUser } from '@/auth/AuthProvider';
import { Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Table, Td, Th, Toggle, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatPhone } from '@/lib/format';

export function UsersPage() {
  const me = useUser();
  const [role, setRole] = useState<Role | ''>('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const users = useUsers({ role: role || undefined, includeInactive });
  const [editing, setEditing] = useState<UserView | 'new' | null>(null);
  const [resetting, setResetting] = useState<UserView | null>(null);
  const [secret, setSecret] = useState<{ name: string; username: string; password: string } | null>(null);
  const reset = useResetPassword();

  return (
    <>
      <PageHeader
        title="Staff accounts"
        description="Every account gets a temporary password and must set its own on first sign-in."
        actions={
          <Button icon={<UserPlus className="size-4" />} onClick={() => setEditing('new')}>
            Add staff member
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <Select aria-label="Role" className="w-auto min-w-44" value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        <div className="w-64">
          <Toggle checked={includeInactive} onChange={setIncludeInactive} label="Show deactivated" />
        </div>
      </div>

      {users.isPending ? (
        <PageSpinner />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : users.data.length === 0 ? (
        <EmptyState title="No staff accounts" />
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Username</Th>
                <Th>Role</Th>
                <Th>Department</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <p className="font-medium">{u.fullName}</p>
                    {u.doctorProfile && <p className="text-xs text-ink-muted">{u.doctorProfile.specialty}</p>}
                  </Td>
                  <Td className="font-mono text-xs">{u.username}</Td>
                  <Td>{ROLE_LABELS[u.role]}</Td>
                  <Td>{u.department?.name ?? '—'}</Td>
                  <Td>
                    {!u.isActive ? <Badge>Deactivated</Badge> : u.mustChangePassword ? <Badge tone="warning">Awaiting first sign-in</Badge> : <Badge tone="success">Active</Badge>}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(u)}>
                      Edit
                    </Button>
                    {u.id !== me.id && (
                      <Button size="sm" variant="ghost" icon={<KeyRound className="size-3.5" />} onClick={() => setResetting(u)}>
                        Reset password
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <UserDialog
        user={editing}
        onClose={() => setEditing(null)}
        onCreated={(name, username, password) => {
          setEditing(null);
          setSecret({ name, username, password });
        }}
      />

      <ConfirmDialog
        open={!!resetting}
        onClose={() => setResetting(null)}
        title={`Reset password for ${resetting?.fullName}?`}
        confirmLabel="Reset password"
        tone="warning"
        loading={reset.isPending}
        onConfirm={() =>
          resetting &&
          reset.mutate(resetting.id, {
            onSuccess: (r) => {
              setSecret({ name: resetting.fullName, username: resetting.username, password: r.temporaryPassword });
              setResetting(null);
            },
            onError: (err) => toast.error(errorMessage(err)),
          })
        }
      >
        They will be signed out everywhere and must choose a new password at next sign-in.
      </ConfirmDialog>

      <Dialog open={!!secret} onClose={() => setSecret(null)} title="Temporary password" size="sm" footer={<Button onClick={() => setSecret(null)}>Done</Button>}>
        {secret && (
          <div className="space-y-3 text-sm">
            <p className="text-ink-muted">Give these to {secret.name} in person. The password is shown only once.</p>
            <div className="rounded-xl bg-surface-muted p-4 font-mono">
              <p>Username: {secret.username}</p>
              <p className="mt-1 text-lg font-semibold">Password: {secret.password}</p>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

interface UserDialogProps {
  user: UserView | 'new' | null;
  onClose: () => void;
  onCreated: (name: string, username: string, password: string) => void;
}

function UserDialog({ user, onClose, onCreated }: UserDialogProps) {
  const { data: departments } = useDepartments();
  const create = useCreateUser();
  const update = useUpdateUser();
  const isNew = user === 'new';
  const existing = user !== 'new' ? user : null;
  const [f, setF] = useState(blank());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setF(
      existing
        ? {
            username: existing.username,
            fullName: existing.fullName,
            phone: existing.phone ? formatPhone(existing.phone) : '',
            role: existing.role,
            departmentId: existing.department ? String(existing.department.id) : '',
            isActive: existing.isActive,
            specialty: existing.doctorProfile?.specialty ?? '',
            qualifications: existing.doctorProfile?.qualifications ?? '',
            fee: existing.doctorProfile?.consultationFee ? String(existing.doctorProfile.consultationFee) : '',
          }
        : blank(),
    );
  }, [user]);

  const phoneInvalid = !!f.phone && normalizePhone(f.phone) === null;
  const isDoctor = f.role === 'DOCTOR';
  const ready = f.fullName.trim().length >= 2 && (!isNew || /^[a-zA-Z0-9._-]{3,32}$/.test(f.username)) && !phoneInvalid && (!isDoctor || f.specialty.trim().length >= 2);

  const submit = async () => {
    setError(null);
    const doctorProfile = isDoctor
      ? { specialty: f.specialty.trim(), qualifications: f.qualifications.trim() || undefined, consultationFee: f.fee ? Number(f.fee) : undefined }
      : undefined;
    try {
      if (isNew) {
        const res = await create.mutateAsync({
          username: f.username.trim(),
          fullName: f.fullName.trim(),
          phone: f.phone || undefined,
          role: f.role,
          departmentId: f.departmentId ? Number(f.departmentId) : undefined,
          doctorProfile,
        });
        onCreated(res.user.fullName, res.user.username, res.temporaryPassword);
      } else if (existing) {
        await update.mutateAsync({
          id: existing.id,
          fullName: f.fullName.trim(),
          phone: f.phone || null,
          role: f.role,
          departmentId: f.departmentId ? Number(f.departmentId) : null,
          isActive: f.isActive,
          doctorProfile,
        });
        toast.success('Saved');
        onClose();
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open={user !== null}
      onClose={onClose}
      title={isNew ? 'Add staff member' : `Edit ${existing?.fullName ?? ''}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!ready} loading={create.isPending || update.isPending}>
            {isNew ? 'Create account' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required>
            {(p) => <Input {...p} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} placeholder="Dr. Sana Malik" />}
          </Field>
          <Field label="Username" required hint={isNew ? 'Letters, digits, dots, dashes' : 'Cannot be changed'}>
            {(p) => <Input {...p} value={f.username} disabled={!isNew} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} placeholder="dr.sana" />}
          </Field>
          <Field label="Role" required>
            {(p) => (
              <Select {...p} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Department">
            {(p) => (
              <Select {...p} value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>
                <option value="">None</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Mobile" error={phoneInvalid ? 'Enter a valid mobile number' : undefined}>
            {(p) => <Input {...p} value={f.phone} inputMode="tel" onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Optional" />}
          </Field>
        </div>
        {isDoctor && (
          <fieldset className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-3">
            <legend className="px-1 text-sm font-semibold">Doctor profile</legend>
            <Field label="Specialty" required>
              {(p) => <Input {...p} value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} placeholder="Gynaecology" />}
            </Field>
            <Field label="Qualifications">
              {(p) => <Input {...p} value={f.qualifications} onChange={(e) => setF({ ...f, qualifications: e.target.value })} placeholder="MBBS, FCPS" />}
            </Field>
            <Field label="Consultation fee (Rs)">
              {(p) => <Input {...p} value={f.fee} inputMode="numeric" onChange={(e) => setF({ ...f, fee: e.target.value.replace(/[^\d.]/g, '') })} />}
            </Field>
          </fieldset>
        )}
        {!isNew && <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Account active" description="Deactivating signs the person out everywhere." />}
      </div>
    </Dialog>
  );
}

function blank() {
  return { username: '', fullName: '', phone: '', role: 'RECEPTIONIST' as Role, departmentId: '', isActive: true, specialty: '', qualifications: '', fee: '' };
}
