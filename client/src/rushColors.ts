import { t, type MessageKey } from './i18n/index.ts'

export const paint = [0x58ddff, 0xff399b]
export const tint = paint.map((n) => '#' + n.toString(16))
/** Noms des équipes du Siège, dans la langue courante. */
export const sides = () => [t('rush.side0'), t('rush.side1')]
/** Nom d'un bonus ou d'un relais (index de perks dans server/src/rush.ts), vide sans bonus (-1). */
export const perk = (kind: number) =>
  kind >= 0 && kind <= 3 ? t(('rush.perk' + kind) as MessageKey) : ''
