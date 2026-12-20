import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import { Role } from '@hp/shared';
import { RequireAuth, RequireRole } from '@/auth/guards';
import { AppShell } from '@/components/layout/AppShell';
import { EmptyState, PageSpinner } from '@/components/ui';
import { LandingPage } from '@/features/auth/LandingPage';

const { ADMIN, MANAGER, RECEPTIONIST, NURSE, DOCTOR, LAB_TECH, PHARMACIST } = Role;

/** Route-level code splitting: each page is its own chunk, loaded on first visit. */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
});

export const router = createBrowserRouter([
  // ── public ──
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LandingPage start="roles" /> },
  { path: '/c/:code', ...page(() => import('@/features/complaints/PublicComplaintPage'), 'PublicComplaintPage') },
  { path: '/tv/:departmentId', ...page(() => import('@/features/tv/TvBoardPage'), 'TvBoardPage') },
  { path: '/r/:token', ...page(() => import('@/features/public/PublicReportPage'), 'PublicReportPage') },
  { path: '/b/:token', ...page(() => import('@/features/public/PublicBillPage'), 'PublicBillPage') },
  { path: '/pk/:id', ...page(() => import('@/features/public/PublicPackagePage'), 'PublicPackagePage') },
  { path: '/p/:code', ...page(() => import('@/features/public/PublicPassPage'), 'PublicPassPage') },

  // ── staff ──
  {
    element: <RequireAuth />,
    hydrateFallbackElement: <PageSpinner />,
    children: [
      { path: '/change-password', ...page(() => import('@/features/auth/ChangePasswordPage'), 'ChangePasswordPage') },
      {
        element: <AppShell />,
        children: [
          // everyone
          { path: '/opd/sessions/:id', ...page(() => import('@/features/opd/SessionPage'), 'SessionPage') },
          { path: '/admissions', ...page(() => import('@/features/admissions/AdmissionsPage'), 'AdmissionsPage') },
          { path: '/admissions/:id', ...page(() => import('@/features/admissions/AdmissionDetailPage'), 'AdmissionDetailPage') },
          { path: '/complaints', ...page(() => import('@/features/complaints/ComplaintsPage'), 'ComplaintsPage') },
          { path: '/complaints/:id', ...page(() => import('@/features/complaints/ComplaintDetailPage'), 'ComplaintDetailPage') },
          { path: '/profile', ...page(() => import('@/features/auth/ProfilePage'), 'ProfilePage') },

          {
            element: <RequireRole roles={[DOCTOR]} />,
            children: [
              { path: '/my-clinic', ...page(() => import('@/features/opd/MyClinicPage'), 'MyClinicPage') },
              { path: '/my-patients', ...page(() => import('@/features/record/MyPatientsPage'), 'MyPatientsPage') },
              { path: '/notes', ...page(() => import('@/features/record/DoctorNotesPage'), 'DoctorNotesPage') },
              { path: '/ai-predictions', ...page(() => import('@/features/record/AiPredictionsPage'), 'AiPredictionsPage') },
            ],
          },
          {
            element: <RequireRole roles={[DOCTOR, NURSE, MANAGER, ADMIN]} />,
            children: [{ path: '/results', ...page(() => import('@/features/labs/ResultsPage'), 'ResultsPage') }],
          },
          {
            element: <RequireRole roles={[NURSE, MANAGER, ADMIN]} />,
            children: [{ path: '/gate/approvals', ...page(() => import('@/features/gate/GateApprovalsPage'), 'GateApprovalsPage') }],
          },
          {
            element: <RequireRole roles={[RECEPTIONIST, NURSE, ADMIN, MANAGER]} />,
            children: [
              { path: '/directory', ...page(() => import('@/features/directory/DirectoryPage'), 'DirectoryPage') },
              { path: '/opd', ...page(() => import('@/features/opd/OpdBoardPage'), 'OpdBoardPage') },
              { path: '/claims', ...page(() => import('@/features/claims/ClaimsPage'), 'ClaimsPage') },
            ],
          },
          {
            element: <RequireRole roles={[LAB_TECH, ADMIN]} />,
            children: [{ path: '/lab', ...page(() => import('@/features/labs/LabWorklistPage'), 'LabWorklistPage') }],
          },
          {
            element: <RequireRole roles={[PHARMACIST, ADMIN]} />,
            children: [{ path: '/pharmacy', ...page(() => import('@/features/pharmacy/PrescriptionsPage'), 'PrescriptionsPage') }],
          },
          {
            element: <RequireRole roles={[PHARMACIST, ADMIN, MANAGER]} />,
            children: [{ path: '/pharmacy/stock', ...page(() => import('@/features/pharmacy/StockPage'), 'StockPage') }],
          },
          {
            element: <RequireRole roles={[RECEPTIONIST, ADMIN]} />,
            children: [{ path: '/gate', ...page(() => import('@/features/gate/GatePage'), 'GatePage') }],
          },
          {
            element: <RequireRole roles={[ADMIN, MANAGER, NURSE]} />,
            children: [{ path: '/maintenance', ...page(() => import('@/features/maintenance/MaintenancePage'), 'MaintenancePage') }],
          },
          {
            element: <RequireRole roles={[RECEPTIONIST, NURSE, ADMIN]} />,
            children: [{ path: '/patients', ...page(() => import('@/features/patients/PatientsPage'), 'PatientsPage') }],
          },
          {
            element: <RequireRole roles={[ADMIN, MANAGER]} />,
            children: [
              { path: '/dashboard', ...page(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage') },
              { path: '/feedback', ...page(() => import('@/features/feedback/FeedbackPage'), 'FeedbackPage') },
              { path: '/admin/reports', ...page(() => import('@/features/admin/ReportsPage'), 'ReportsPage') },
              { path: '/admin/directory', ...page(() => import('@/features/admin/DirectoryAdminPage'), 'DirectoryAdminPage') },
              { path: '/admin/packages', ...page(() => import('@/features/admin/PackagesAdminPage'), 'PackagesAdminPage') },
              { path: '/demo-phone', ...page(() => import('@/features/messaging/DemoPhonePage'), 'DemoPhonePage') },
              { path: '/messages', ...page(() => import('@/features/messaging/MessagesPage'), 'MessagesPage') },
              { path: '/admin/schedules', ...page(() => import('@/features/admin/SchedulesPage'), 'SchedulesPage') },
              { path: '/admin/qr', ...page(() => import('@/features/admin/QrCodesPage'), 'QrCodesPage') },
              { path: '/admin/settings', ...page(() => import('@/features/admin/SettingsPage'), 'SettingsPage') },
              { path: '/admin/audit', ...page(() => import('@/features/admin/AuditPage'), 'AuditPage') },
            ],
          },
          {
            element: <RequireRole roles={[ADMIN]} />,
            children: [
              { path: '/admin/users', ...page(() => import('@/features/admin/UsersPage'), 'UsersPage') },
              { path: '/admin/departments', ...page(() => import('@/features/admin/DepartmentsPage'), 'DepartmentsPage') },
            ],
          },

          { path: '*', element: <EmptyState title="Page not found" description="Check the address, or use the menu." /> },
        ],
      },
    ],
  },
]);
