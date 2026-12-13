import i18n from '../i18n';

/*
 * Locale-aware formatting with Intl, using the current interface language.
 * Call these while rendering a component that uses useTranslation(), so the text
 * is re-formatted when the user switches language.
 */

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

function formatter(kind: 'date' | 'dateTime'): Intl.DateTimeFormat {
  const key = `${i18n.language}:${kind}`;
  let format = dateTimeFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(
      i18n.language,
      kind === 'date' ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' },
    );
    dateTimeFormats.set(key, format);
  }
  return format;
}

/** The API sends UTC; a value without a zone designator is still treated as UTC. */
function parseUtc(value: string): Date {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(hasZone ? value : `${value}Z`);
}

function formatWith(kind: 'date' | 'dateTime', value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const date = parseUtc(value);
  return Number.isNaN(date.getTime()) ? value : formatter(kind).format(date);
}

/** ISO UTC string → local date and time in the interface language, e.g. "13 Dec 2026, 14:05". */
export function formatDateTime(value: string | null | undefined): string {
  return formatWith('dateTime', value);
}

/** ISO UTC string → local date in the interface language, e.g. "13 Dec 2026". */
export function formatDate(value: string | null | undefined): string {
  return formatWith('date', value);
}

/** Number with the grouping and decimal separators of the interface language. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(i18n.language, options).format(value);
}
