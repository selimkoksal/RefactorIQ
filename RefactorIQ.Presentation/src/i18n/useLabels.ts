import type { i18n as I18n, TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ClientErrorCodes, isApiError } from '../api/http';
import type { CodeSmellDto } from '../api/types';

/*
 * The backend is language-neutral: it sends rule ids, error codes, reason codes and enum names
 * together with English text. These helpers translate them by key and fall back to the backend
 * text when a key is missing, so a new backend rule or code still shows something sensible.
 */

export type RuleTextField = 'name' | 'description' | 'rationale' | 'suggestion' | 'detection' | 'message';

export type EnumGroup =
  | 'severity'
  | 'category'
  | 'analysisStatus'
  | 'sourceStatus'
  | 'smellStatus'
  | 'suggestionKind'
  | 'refactoringStatus'
  | 'validationStatus'
  | 'fixStatus'
  | 'diagnosticLevel'
  | 'auditAction'
  | 'role'
  /** Programming-language ids ("csharp") as they appear in analysis summaries. */
  | 'language';

export interface Labels {
  /** Translated message for anything caught from an API call (`errors:<code>` → backend detail → generic). */
  errorMessage(error: unknown): string;
  /** `reasons:<ReasonCode>`; falls back to `fallback`, then to the code itself. */
  reason(code: string | null | undefined, fallback?: string): string;
  /** `rules:<RuleId>.<field>`; falls back to the backend text passed as `fallback`. */
  ruleText(ruleId: string, field: RuleTextField, fallback: string): string;
  /**
   * `rules:<RuleId>.safety.<index>` for RuleDto.safetyConditions[index]. The translation is used only
   * while the English text at that index is the sentence the backend sent; otherwise the backend text is shown.
   */
  ruleSafetyCondition(ruleId: string, index: number, fallback: string): string;
  /** `rules:parameters.<name>` for a key of RuleDto.parameters; falls back to the raw name. */
  ruleParameter(name: string): string;
  /** Finding message: `rules:<RuleId>.message` interpolated with messageArgs; falls back to smell.description. */
  smellMessage(smell: Pick<CodeSmellDto, 'ruleId' | 'description' | 'messageArgs'>): string;
  /** `enums:<group>.<value>`; falls back to the raw value. */
  enumLabel(group: EnumGroup, value: string | null | undefined): string;
}

/** The language of the backend texts; the English locale files mirror them. */
const SOURCE_LANGUAGE = 'en';

/** Codes arrive from the network; only plain dotted identifiers are ever used as translation keys. */
const SAFE_KEY = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;

function createLabels(t: TFunction, i18n: I18n): Labels {
  function lookup(namespace: string, key: string, values?: Record<string, string>): string | undefined {
    const fullKey = `${namespace}:${key}`;
    if (!SAFE_KEY.test(key) || !i18n.exists(fullKey)) {
      return undefined;
    }
    // `replace` keeps backend argument names (count, context, ...) away from i18next's own options.
    const text: unknown = values ? t(fullKey, { replace: values }) : t(fullKey);
    if (typeof text !== 'string' || text === fullKey) {
      return undefined;
    }
    // An argument the backend did not send leaves its {{placeholder}} behind: treat as untranslatable.
    return values && text.includes('{{') ? undefined : text;
  }

  return {
    errorMessage(error) {
      if (!isApiError(error)) {
        return t(`errors:${ClientErrorCodes.unknown}`);
      }
      return lookup('errors', error.code) ?? (error.detail || error.title || t(`errors:${ClientErrorCodes.unknown}`));
    },

    reason(code, fallback) {
      if (!code) {
        return fallback ?? '';
      }
      return lookup('reasons', code) ?? fallback ?? code;
    },

    ruleText(ruleId, field, fallback) {
      return lookup('rules', `${ruleId}.${field}`) ?? fallback;
    },

    ruleSafetyCondition(ruleId, index, fallback) {
      const key = `${ruleId}.safety.${index}`;
      // The list is matched by position. If the backend reworded, added or reordered a condition,
      // a translation of the old sentence would state something the backend did not say.
      const isSameSentence = SAFE_KEY.test(key) && i18n.getResource(SOURCE_LANGUAGE, 'rules', key) === fallback;
      return isSameSentence ? (lookup('rules', key) ?? fallback) : fallback;
    },

    ruleParameter(name) {
      return lookup('rules', `parameters.${name}`) ?? name;
    },

    smellMessage(smell) {
      return lookup('rules', `${smell.ruleId}.message`, smell.messageArgs) ?? smell.description;
    },

    enumLabel(group, value) {
      if (!value) {
        return '';
      }
      return lookup('enums', `${group}.${value}`) ?? value;
    },
  };
}

/** Translation helpers bound to the current interface language; re-created when the language changes. */
export function useLabels(): Labels {
  const { t, i18n } = useTranslation();
  return useMemo(() => createLabels(t, i18n), [t, i18n]);
}
