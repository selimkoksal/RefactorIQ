import { http } from './http';
import type { AuditLogDto, AuditLogQuery, PagedResult } from './types';

/** Admin only — other roles receive 403 (auth.forbidden). */
export function getAuditLogs(query: AuditLogQuery = {}, signal?: AbortSignal): Promise<PagedResult<AuditLogDto>> {
  return http.get<PagedResult<AuditLogDto>>('/api/admin/logs', {
    query: { page: query.page, pageSize: query.pageSize, action: query.action, userName: query.userName },
    signal,
  });
}
