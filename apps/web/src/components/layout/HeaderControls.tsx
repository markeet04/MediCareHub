import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ROLE_LABELS } from '@hp/shared';
import { useMarkNotifications, useNotifications } from '@/api/admin';
import { useAuth, useUser } from '@/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/format';

/** Bell + user dropdown, as at the top of every Blazor dashboard. */
export function HeaderControls() {
  return (
    <div className="flex items-center gap-3">
      <NotificationBell />
      <UserMenu />
    </div>
  );
}

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);
  return ref;
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const { data } = useNotifications(true);
  const mark = useMarkNotifications();
  const navigate = useNavigate();
  const unread = data?.unread ?? 0;

  return (
    <div ref={ref} className="relative">
      <button
        className="btn btn-light relative rounded-full border-0 p-2 shadow-sm"
        aria-label={`Notifications (${unread} unread)`}
        onClick={() => setOpen((o) => !o)}
      >
        <i className="bi bi-bell text-xl" />
        {unread > 0 && (
          <span className="badge absolute left-full top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-danger text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-[1050] mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-white shadow-lg">
          <div className="flex items-center justify-between border-b p-3">
            <h6 className="mb-0 font-bold">Notifications</h6>
            {unread > 0 && (
              <button className="btn btn-sm btn-outline-primary rounded-full px-3" onClick={() => mark.mutate(undefined)}>
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[300px] overflow-auto">
            {data?.items.length ? (
              data.items.map((n) => (
                <button
                  key={n.id}
                  className={cn('flex w-full items-start border-b p-3 text-left hover:bg-[#f8f9fa]', !n.readAt && 'bg-[#f8f9fa]')}
                  onClick={() => {
                    if (!n.readAt) mark.mutate(n.id);
                    setOpen(false);
                    if (n.link) navigate(n.link);
                  }}
                >
                  <div className="me-3 shrink-0 rounded-full p-2" style={{ backgroundColor: 'color-mix(in srgb, var(--portal) 12%, transparent)' }}>
                    <i className="bi bi-info-circle text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h6 className="mb-1 font-semibold">{n.title}</h6>
                    <p className="mb-1 line-clamp-2 text-sm text-ink-muted">{n.body}</p>
                    <small className="text-ink-muted">{timeAgo(n.createdAt)}</small>
                  </div>
                  {!n.readAt && <span className="ms-2 mt-2 size-2 shrink-0 rounded-full bg-primary" />}
                </button>
              ))
            ) : (
              <div className="p-6 text-center text-ink-muted">
                <i className="bi bi-bell-slash mb-3 block text-4xl" />
                No notifications
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const user = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));

  return (
    <div ref={ref} className="relative">
      <button className="btn flex items-center border-0 bg-transparent p-0" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="me-2 flex size-10 items-center justify-center rounded-full bg-primary text-white">
          <i className="bi bi-person text-xl" />
        </span>
        <span className="hidden text-start md:block">
          <span className="block font-semibold">{user.fullName}</span>
          <small className="text-ink-muted">{ROLE_LABELS[user.role]}</small>
        </span>
        <i className="bi bi-chevron-down ms-2" />
      </button>
      {open && (
        <div className="absolute right-0 z-[1050] mt-2 w-64 rounded-xl border bg-white shadow-lg">
          <div className="flex items-center border-b p-3">
            <span className="me-3 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white">
              <i className="bi bi-person" />
            </span>
            <div className="min-w-0">
              <div className="truncate font-semibold">{user.fullName}</div>
              <small className="text-ink-muted">{user.username}</small>
            </div>
          </div>
          <div className="py-2">
            <button
              className="btn btn-light flex w-full items-center rounded-none border-0 p-3"
              onClick={() => {
                setOpen(false);
                navigate('/profile');
              }}
            >
              <i className="bi bi-person me-3" />
              <span>Profile</span>
            </button>
            <hr className="my-2" />
            <button className="btn btn-light flex w-full items-center rounded-none border-0 p-3 text-danger" onClick={() => void logout()}>
              <i className="bi bi-box-arrow-right me-3" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
