import { http } from './http';
import type { AuthResponse, LoginRequest, RegisterRequest, UserDto } from './types';

export function register(request: RegisterRequest, signal?: AbortSignal): Promise<AuthResponse> {
  return http.post<AuthResponse>('/api/auth/register', request, { signal });
}

export function login(request: LoginRequest, signal?: AbortSignal): Promise<AuthResponse> {
  return http.post<AuthResponse>('/api/auth/login', request, { signal });
}

export function getCurrentUser(signal?: AbortSignal): Promise<UserDto> {
  return http.get<UserDto>('/api/auth/me', { signal });
}
