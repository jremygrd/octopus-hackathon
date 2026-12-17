// Faction definitions and match setup rules. Pure: no SpacetimeDB imports (ADR 0004).
import factions from '../../../content/factions.json';

export type FactionId = keyof typeof factions.factions;
export type FactionDef = (typeof factions.factions)[FactionId];

export const FACTION_IDS = Object.keys(factions.factions) as FactionId[];
export const MATCH = factions.match;
export const BASE = factions.base;

export function isFactionId(value: string): value is FactionId {
  return (FACTION_IDS as string[]).includes(value);
}

export function factionDef(id: FactionId): FactionDef {
  return factions.factions[id];
}

export interface Point {
  x: number;
  y: number;
}

/** Spawn slot positions: evenly spaced on a circle around the map centre (slot 0 at the bottom). */
export function spawnPoint(slot: number, mapSize: number, radius = MATCH.spawnRadius, slots = MATCH.slots): Point {
  const a = Math.PI / 2 + (slot * 2 * Math.PI) / slots;
  const c = mapSize / 2;
  return { x: c + Math.cos(a) * radius, y: c + Math.sin(a) * radius };
}

/** First free slot, or null when the match is full. */
export function pickSlot(taken: readonly number[], slots = MATCH.slots): number | null {
  for (let s = 0; s < slots; s++) if (!taken.includes(s)) return s;
  return null;
}

/** Peon start positions: in front of the base (towards the centre), spread sideways. */
export function peonPositions(base: Point, count: number, mapSize: number, distance = MATCH.peonSpawnDistance): Point[] {
  const c = mapSize / 2;
  const dx = c - base.x;
  const dy = c - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const fx = dx / len;
  const fy = dy / len;
  return Array.from({ length: count }, (_, i) => {
    const side = (i - (count - 1) / 2) * 1.2;
    return { x: base.x + fx * distance - fy * side, y: base.y + fy * distance + fx * side };
  });
}
