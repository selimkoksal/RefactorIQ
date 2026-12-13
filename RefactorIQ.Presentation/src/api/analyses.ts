import { http, type DownloadedFile } from './http';
import type {
  AnalysisDetailDto,
  AnalysisQuery,
  AnalysisSummaryDto,
  CodeSmellDto,
  CodeVersion,
  CreateAnalysisRequest,
  PagedResult,
  RefactorRequest,
  RefactoringPreviewDto,
  RefactoringResultDto,
  SmellFilter,
} from './types';

const base = '/api/analyses';

/** Also succeeds (201) for sources with syntax errors: status 'InvalidSource', diagnostics filled, no smells. */
export function createAnalysis(request: CreateAnalysisRequest, signal?: AbortSignal): Promise<AnalysisDetailDto> {
  return http.post<AnalysisDetailDto>(base, request, { signal });
}

export function listAnalyses(query: AnalysisQuery = {}, signal?: AbortSignal): Promise<PagedResult<AnalysisSummaryDto>> {
  return http.get<PagedResult<AnalysisSummaryDto>>(base, {
    query: { page: query.page, pageSize: query.pageSize, search: query.search },
    signal,
  });
}

export function getAnalysis(id: number, signal?: AbortSignal): Promise<AnalysisDetailDto> {
  return http.get<AnalysisDetailDto>(`${base}/${id}`, { signal });
}

export function getSmells(id: number, filter: SmellFilter = {}, signal?: AbortSignal): Promise<CodeSmellDto[]> {
  return http.get<CodeSmellDto[]>(`${base}/${id}/smells`, {
    query: { severity: filter.severity, ruleId: filter.ruleId, autoFixable: filter.autoFixable },
    signal,
  });
}

/** `version` is the analysis version the user is looking at; a stale value fails with 409. */
export function deleteAnalysis(id: number, version: number, signal?: AbortSignal): Promise<void> {
  return http.delete(`${base}/${id}`, { query: { version }, signal });
}

export function previewRefactoring(id: number, request: RefactorRequest, signal?: AbortSignal): Promise<RefactoringPreviewDto> {
  return http.post<RefactoringPreviewDto>(`${base}/${id}/refactor/preview`, request, { signal });
}

/** Send the previewHash of the preview the user confirmed; 409 if the analysis changed since. */
export function applyRefactoring(id: number, request: RefactorRequest, signal?: AbortSignal): Promise<RefactoringResultDto> {
  return http.post<RefactoringResultDto>(`${base}/${id}/refactor/apply`, request, { signal });
}

export function undoRefactoring(id: number, expectedVersion: number, signal?: AbortSignal): Promise<RefactoringResultDto> {
  return http.post<RefactoringResultDto>(`${base}/${id}/refactor/undo`, { expectedVersion }, { signal });
}

export function downloadAnalysis(id: number, version: CodeVersion, signal?: AbortSignal): Promise<DownloadedFile> {
  return http.download(`${base}/${id}/download`, { query: { version }, signal });
}
