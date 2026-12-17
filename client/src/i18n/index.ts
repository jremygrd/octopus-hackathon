// Traductions de l'interface. Langue = choix enregistré, sinon celle du navigateur, sinon le français.
// Le code appelle t('clé', { param }) ; le HTML porte data-i18n="clé" (texte) et
// data-i18n-<attribut>="clé" (title, aria-label, placeholder…), rafraîchis par applyTranslations().
import { de } from './de.ts'
import { en } from './en.ts'
import { es } from './es.ts'
import { fr, type MessageKey, type Messages } from './fr.ts'
import { it } from './it.ts'
import { ja } from './ja.ts'

export type { MessageKey }

export const locales = {
  fr: { label: 'Français', messages: fr as Messages },
  en: { label: 'English', messages: en },
  es: { label: 'Español', messages: es },
  de: { label: 'Deutsch', messages: de },
  it: { label: 'Italiano', messages: it },
  ja: { label: '日本語', messages: ja },
} as const

export type Locale = keyof typeof locales

const storageKey = 'surge-locale'
const listeners = new Set<(locale: Locale) => void>()

function isLocale(value: string | null | undefined): value is Locale {
  return !!value && Object.hasOwn(locales, value)
}

function detect(): Locale {
  // Hors navigateur (tests Node) : français, comme les textes du serveur.
  if (typeof document === 'undefined') return 'fr'
  const saved = localStorage.getItem(storageKey)
  if (isLocale(saved)) return saved
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return 'fr'
}

let current: Locale = detect()

export const locale = () => current

export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
): string {
  // Une clé inconnue (calculée) s'affiche telle quelle au lieu de planter le rendu.
  const template = locales[current].messages[key] ?? fr[key] ?? key
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/** Nombre formaté dans la langue courante. */
export function number(n: number, digits = 0) {
  return n.toLocaleString(current, { maximumFractionDigits: digits })
}

/** « a, b et c » dans la langue courante. */
export function list(items: string[]) {
  return new Intl.ListFormat(current, { type: 'conjunction' }).format(items)
}

type FactionField = 'product' | 'plant' | 'role' | 'drone' | 'defense' | 'vehicle'
/** Nom traduit d'une ressource, d'un bâtiment ou d'un équipement propre à une faction (0, 1, 2). */
export function faction(team: number, field: FactionField) {
  return t(('faction.' + team + '.' + field) as MessageKey)
}

const serverKeys = (Object.keys(fr) as MessageKey[]).filter((k) =>
  k.startsWith('server.'),
)
/** Traduit un message du module SpacetimeDB (toujours en français), tel quel s'il est inconnu. */
export function fromServer(message: string) {
  // Le texte le plus long l'emporte : « Salon complet » est contenu dans un autre message.
  const key = serverKeys
    .filter((k) => message.includes(fr[k]))
    .sort((a, b) => fr[b].length - fr[a].length)[0]
  return key ? t(key) : message
}

const attributePrefix = 'data-i18n-'
/** Remplit les éléments marqués data-i18n et data-i18n-<attribut> sous root. */
export function applyTranslations(root: ParentNode = document) {
  document.documentElement.lang = current
  document.title = t('page.title')
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name === 'data-i18n')
        el.textContent = t(attr.value as MessageKey)
      else if (attr.name.startsWith(attributePrefix))
        el.setAttribute(
          attr.name.slice(attributePrefix.length),
          t(attr.value as MessageKey),
        )
    }
  }
}

export function setLocale(next: Locale) {
  if (next === current) return
  current = next
  localStorage.setItem(storageKey, next)
  applyTranslations()
  for (const listener of listeners) listener(next)
}

export function onLocaleChange(listener: (locale: Locale) => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Liste déroulante des langues, liée à setLocale. */
export function languagePicker() {
  const select = document.createElement('select')
  select.id = 'language'
  select.setAttribute('data-i18n-aria-label', 'page.language')
  select.setAttribute('data-i18n-title', 'page.language')
  for (const [code, { label }] of Object.entries(locales))
    select.add(new Option(label, code, false, code === current))
  select.onchange = () => {
    if (isLocale(select.value)) setLocale(select.value)
  }
  onLocaleChange((next) => (select.value = next))
  return select
}
