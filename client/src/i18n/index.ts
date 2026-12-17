// UI translations. Pick the player's language (saved choice, else browser, else French),
// translate with t(key, params), and re-render on change via onLocaleChange.
// Static HTML text uses data-i18n="key" attributes, refreshed by applyTranslations().
import { fr, type MessageKey, type Messages } from './fr';
import { de, en, es, it, ja } from './locales';

export type { MessageKey };

export const LOCALES = {
  fr: { label: 'Français', messages: fr as Messages },
  en: { label: 'English', messages: en },
  es: { label: 'Español', messages: es },
  de: { label: 'Deutsch', messages: de },
  it: { label: 'Italiano', messages: it },
  ja: { label: '日本語', messages: ja },
} as const;

export type Locale = keyof typeof LOCALES;

const STORAGE_KEY = 'surge-locale';
const DEFAULT_LOCALE: Locale = 'fr';
const listeners = new Set<(locale: Locale) => void>();

function isLocale(value: string | null | undefined): value is Locale {
  return !!value && Object.hasOwn(LOCALES, value);
}

function detectLocale(): Locale {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (isLocale(saved)) return saved;
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

let current: Locale = detectLocale();

export function getLocale(): Locale {
  return current;
}

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const template = LOCALES[current].messages[key] ?? fr[key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Fill every element carrying data-i18n="key" under root with its translation. */
export function applyTranslations(root: ParentNode = document): void {
  document.documentElement.lang = current;
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as MessageKey);
  }
}

export function setLocale(locale: Locale): void {
  if (locale === current) return;
  current = locale;
  localStorage.setItem(STORAGE_KEY, locale);
  applyTranslations();
  for (const listener of listeners) listener(locale);
}

export function onLocaleChange(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A <select> listing every locale, bound to setLocale. */
export function createLanguagePicker(): HTMLSelectElement {
  const select = document.createElement('select');
  select.className = 'language-picker';
  for (const [code, { label }] of Object.entries(LOCALES)) {
    select.add(new Option(label, code, false, code === current));
  }
  const syncLabel = () => select.setAttribute('aria-label', t('hud.language'));
  syncLabel();
  select.addEventListener('change', () => {
    if (isLocale(select.value)) setLocale(select.value);
  });
  onLocaleChange(locale => {
    select.value = locale;
    syncLabel();
  });
  return select;
}
