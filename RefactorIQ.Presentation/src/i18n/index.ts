import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_UI_LANGUAGE, isUiLanguage, UI_LANGUAGE_STORAGE_KEY, type UiLanguage } from './languages';

import enAdmin from './locales/en/admin.json';
import enAnalyzer from './locales/en/analyzer.json';
import enAuth from './locales/en/auth.json';
import enCatalog from './locales/en/catalog.json';
import enCommon from './locales/en/common.json';
import enDashboard from './locales/en/dashboard.json';
import enEnums from './locales/en/enums.json';
import enErrors from './locales/en/errors.json';
import enHistory from './locales/en/history.json';
import enReasons from './locales/en/reasons.json';
import enRules from './locales/en/rules.json';

import trAdmin from './locales/tr/admin.json';
import trAnalyzer from './locales/tr/analyzer.json';
import trAuth from './locales/tr/auth.json';
import trCatalog from './locales/tr/catalog.json';
import trCommon from './locales/tr/common.json';
import trDashboard from './locales/tr/dashboard.json';
import trEnums from './locales/tr/enums.json';
import trErrors from './locales/tr/errors.json';
import trHistory from './locales/tr/history.json';
import trReasons from './locales/tr/reasons.json';
import trRules from './locales/tr/rules.json';

/*
 * One namespace per JSON file. Everything is bundled (no HTTP backend, no CDN), so the first
 * render already has its texts. A new namespace needs: the two JSON files, the two imports
 * above and one entry in `resources` + NAMESPACES.
 */
export const NAMESPACES = [
  'common',
  'errors',
  'reasons',
  'rules',
  'enums',
  'auth',
  'dashboard',
  'analyzer',
  'history',
  'catalog',
  'admin',
] as const;

export type Namespace = (typeof NAMESPACES)[number];

const resources = {
  en: {
    common: enCommon,
    errors: enErrors,
    reasons: enReasons,
    rules: enRules,
    enums: enEnums,
    auth: enAuth,
    dashboard: enDashboard,
    analyzer: enAnalyzer,
    history: enHistory,
    catalog: enCatalog,
    admin: enAdmin,
  },
  tr: {
    common: trCommon,
    errors: trErrors,
    reasons: trReasons,
    rules: trRules,
    enums: trEnums,
    auth: trAuth,
    dashboard: trDashboard,
    analyzer: trAnalyzer,
    history: trHistory,
    catalog: trCatalog,
    admin: trAdmin,
  },
} satisfies Record<UiLanguage, Record<Namespace, object>>;

function readStoredLanguage(): UiLanguage {
  try {
    const stored = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    return isUiLanguage(stored) ? stored : DEFAULT_UI_LANGUAGE;
  } catch {
    return DEFAULT_UI_LANGUAGE;
  }
}

function applyLanguage(language: string): void {
  document.documentElement.lang = language;
  try {
    localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage unavailable: the choice simply lasts for this page load.
  }
}

i18n.on('languageChanged', applyLanguage);

void i18n.use(initReactI18next).init({
  resources,
  lng: readStoredLanguage(),
  fallbackLng: DEFAULT_UI_LANGUAGE,
  supportedLngs: ['en', 'tr'],
  ns: [...NAMESPACES],
  defaultNS: 'common',
  // Resources are in memory, so initialise synchronously: no flash of untranslated keys.
  initAsync: false,
  // React already escapes rendered text.
  interpolation: { escapeValue: false },
  returnNull: false,
  // Keep an unfilled {{placeholder}} visible so useLabels can detect it and fall back to the backend text.
  missingInterpolationHandler: (_text: string, match: RegExpExecArray) => match[0],
  react: { useSuspense: false },
});

applyLanguage(i18n.language);

/** The interface language currently in use. */
export function currentUiLanguage(): UiLanguage {
  return isUiLanguage(i18n.language) ? i18n.language : DEFAULT_UI_LANGUAGE;
}

/** Switches the interface language; the choice is persisted and <html lang> is updated. */
export async function changeUiLanguage(language: UiLanguage): Promise<void> {
  await i18n.changeLanguage(language);
}

export default i18n;
