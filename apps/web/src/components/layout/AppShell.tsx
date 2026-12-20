import { useEffect, useLayoutEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useUser } from '@/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { ContactSupportDialog } from './ContactSupportDialog';
import { HeaderControls } from './HeaderControls';
import { useNav } from './useNav';
import { PageSearch } from './PageSearch';
import { PORTALS } from './portal';

/**
 * Port of the Blazor role layouts (AdminLayout, DoctorLayout, …): white top
 * navbar with the brand and page search, a sidebar in the portal colour with
 * pill links and the "Need Help?" card, and the light content area.
 */
export function AppShell() {
  const user = useUser();
  const portal = PORTALS[user.role];
  const nav = useNav();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  // The portal colour drives the sidebar and every "primary" accent, like --bs-primary in each layout.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--portal', portal.color);
    return () => {
      document.documentElement.style.removeProperty('--portal');
    };
  }, [portal.color]);

  return (
    <div className="flex h-dvh flex-col">
      <nav className="navbar navbar-expand navbar-light sticky top-0 z-[1030] min-h-[62px] border-b border-[#eef0f2] bg-white">
        <div className="container-fluid flex items-center justify-between">
          <button className="btn btn-light me-2 rounded-full md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
            <i className="bi bi-list" />
          </button>
          <span className="navbar-brand flex items-center font-bold" style={{ color: portal.color }}>
            <i className={cn('bi me-2 text-2xl', portal.brandIcon)} />
            <span>MediCare-Hub</span>
          </span>
          <PageSearch className="hidden w-[400px] md:block" />
          {/* Bell and user menu live in the top bar, so they are in the same place on every page. */}
          <HeaderControls />
        </div>
      </nav>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={cn(
            'mch-sidebar flex w-[260px] shrink-0 flex-col text-white shadow',
            'max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-[1031] max-md:transition-transform',
            open ? 'max-md:translate-x-0' : 'max-md:-translate-x-full',
          )}
          style={{ backgroundColor: portal.color }}
        >
          <div className="flex items-center justify-between border-b border-white/20 p-3">
            <div className="flex items-center">
              <i className={cn('bi me-3 text-2xl text-white', portal.icon)} />
              <h6 className="mb-0 text-white">{portal.title}</h6>
            </div>
            <button className="btn text-white md:hidden" aria-label="Close menu" onClick={() => setOpen(false)}>
              <i className="bi bi-x-lg" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            <ul className="nav flex flex-col">
              {nav.flatMap((section) =>
                section.items.map((item) => (
                  <li key={item.to} className="nav-item mb-2">
                    <NavLink
                      to={item.to}
                      end={item.to === '/pharmacy' || item.to === '/gate'}
                      className={({ isActive }) =>
                        cn('nav-link sidebar-link flex items-center rounded-full px-3 py-2', isActive ? 'active bg-white font-medium' : 'text-white')
                      }
                      style={({ isActive }) => (isActive ? { color: portal.color } : undefined)}
                    >
                      <i className={cn('bi me-3', item.icon)} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                )),
              )}
            </ul>
            <HelpCard color={portal.color} solid={portal.color === '#20c997'} />
          </div>
        </aside>
        {open && <div className="fixed inset-0 z-[1029] bg-black/50 md:hidden" onClick={() => setOpen(false)} />}

        <main className="flex min-w-0 flex-1 flex-col overflow-auto bg-[#f8f9fa]">
          <div className="container-fluid flex-1 p-6">
            <Outlet />
          </div>
          <footer className="border-t bg-white py-3 text-center text-sm text-ink-muted">
            © {new Date().getFullYear()} MediCare-Hub | {portal.card.title} Portal
          </footer>
        </main>
      </div>
    </div>
  );
}

/** Blazor's help card: light tint of the portal colour (white on the teal doctor/lab sidebars). */
function HelpCard({ color, solid }: { color: string; solid: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6 p-3">
      <div className="card rounded-2xl border-0 p-3" style={{ backgroundColor: solid ? '#fff' : `color-mix(in srgb, ${color} 22%, white)`, color }}>
        <div className="mb-3 text-center">
          <i className="bi bi-headset text-5xl" />
        </div>
        <h6 className="mb-2 text-center">Need Help?</h6>
        <p className="mb-3 text-center text-sm">Contact our support team</p>
        <button className="btn w-full rounded-full bg-white shadow-sm" style={{ color }} onClick={() => setOpen(true)}>
          Contact Support
        </button>
      </div>
      <ContactSupportDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
