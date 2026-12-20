import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/auth/AuthProvider';
import { ApiError } from '@/lib/api-client';
import { RealtimeProvider } from '@/realtime/RealtimeProvider';
import { router } from './router';
import './styles/index.css';
import './styles/bootstrap.scss';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Don't hammer the API on client errors (401/403/404/422…); retry transient ones.
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status < 500),
    },
  },
});


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RealtimeProvider>
            <RouterProvider router={router} />
            <Toaster position="top-right" richColors closeButton theme="light" />
          </RealtimeProvider>
        </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
