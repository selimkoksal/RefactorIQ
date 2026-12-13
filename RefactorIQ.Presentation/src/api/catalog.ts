import { http } from './http';
import type { CodeSampleDto, LanguageDto, RuleDto } from './types';

export function getLanguages(signal?: AbortSignal): Promise<LanguageDto[]> {
  return http.get<LanguageDto[]>('/api/languages', { signal });
}

export function getSamples(languageId: string, signal?: AbortSignal): Promise<CodeSampleDto[]> {
  return http.get<CodeSampleDto[]>(`/api/languages/${encodeURIComponent(languageId)}/samples`, { signal });
}

export function getRules(language: string, signal?: AbortSignal): Promise<RuleDto[]> {
  return http.get<RuleDto[]>('/api/rules', { query: { language }, signal });
}
