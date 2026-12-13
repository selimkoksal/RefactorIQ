/** Route paths in one place, so links and redirects never hard-code URLs. */
export const paths = {
  login: '/login',
  register: '/register',
  dashboard: '/',
  analyzer: '/analyzer',
  analysis: (id: number | string) => `/analyzer/${id}`,
  preview: (id: number | string) => `/analyzer/${id}/preview`,
  history: '/history',
  rules: '/rules',
  adminLogs: '/admin/logs',
} as const;
