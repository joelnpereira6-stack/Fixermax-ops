import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { ToastHost } from '@/ui/Toast';

export async function renderScreen(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ToastHost>{ui}</ToastHost></QueryClientProvider>);
}

export const fakeMe = {
  id: 'tech-1', username: 'rahul.tech', full_name: 'Rahul', phone: null, role: 'technician', sections: [],
  active: true, must_change_password: false, created_at: '2026-12-01T00:00:00Z',
} as const;
