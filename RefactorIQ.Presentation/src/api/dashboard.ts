import { http } from './http';
import type { DashboardDto } from './types';

export function getDashboard(signal?: AbortSignal): Promise<DashboardDto> {
  return http.get<DashboardDto>('/api/dashboard', { signal });
}
