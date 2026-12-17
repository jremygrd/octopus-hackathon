// The base ("prise"): construction then upkeep. Pure: no SpacetimeDB imports (ADR 0004).
import { factionDef, BASE, type FactionId } from './factions';

export interface BaseState {
  hp: number;
  maxHp: number;
  /** Seconds of construction left; 0 = built and active. */
  buildRemaining: number;
}

export function newBase(faction: FactionId): BaseState {
  return { hp: BASE.hp, maxHp: BASE.hp, buildRemaining: factionDef(faction).baseBuildSeconds };
}

export function isBuilt(b: BaseState): boolean {
  return b.buildRemaining <= 0;
}

/** Advances a base by dt seconds: construction countdown (EDF is slower), then Total's pollution. */
export function stepBase(b: BaseState, faction: FactionId, dt: number): BaseState {
  if (!isBuilt(b)) return { ...b, buildRemaining: Math.max(0, b.buildRemaining - dt) };
  const pollution = (factionDef(faction).pollutionHpPerMinute / 60) * dt;
  return pollution > 0 ? { ...b, hp: Math.max(0, b.hp - pollution) } : b;
}
