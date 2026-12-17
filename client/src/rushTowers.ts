import {
  activated,
  charge,
  c,
  type Race,
  type Relay,
} from '../../server/src/rush'
import { t } from './i18n/index.ts'
import { perk } from './rushColors'

export const towerPaths = [
  'M13 1L3 14h7l-1 9L21 9h-8z',
  'M12 22L2 12C-4 3 7-2 12 5C17-2 28 3 22 12Z',
  'M2 19V9l2.5-5L7 9v10zm7.5 0V6L12 1l2.5 5v13zm7.5 0V9l2.5-5L22 9v10zM2 20h5v2H2zm7.5 0h5v2h-5zm7.5 0h5v2h-5z',
]
export const towerName = (kind: number) =>
  kind === 1 ? t('rush.repair') : perk(kind)
export function towerStatus(m: Race, r: Relay) {
  const amount = charge(m, r)
  const max = r.kind === 1 ? c.maxCoreHp - c.coreHp : c.towerCapacity
  const fraction =
    Math.max(0, amount - (r.drain || 0) / (c.hz * c.drainSeconds)) / max
  const value =
    r.kind === 1 ? m.cores[r.side].hp + '/' + c.maxCoreHp : amount + '/' + max
  const badge = activated(r)
    ? '✓'
    : (r.delivered ?? r.energy) + '/' + c.relayCost
  const effect =
    r.kind === 1
      ? t('rush.relayEffect1')
      : !amount
        ? '0%'
        : (r.kind === 0 ? '+' : '−') +
          Math.round(
            (100 *
              (r.kind === 0 ? c.teamSpeed - 1 : 1 - c.teamReload) *
              amount) /
              max,
          ) +
          '%'
  return { fraction, value, badge, effect }
}
