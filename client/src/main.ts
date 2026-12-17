// Glue: server rows → scene, mouse input → reducer calls.
import type { Identity } from 'spacetimedb';
import { connect } from './net';
import { IsoScene } from './scene';
import type { DbConnection } from './module_bindings';
import type { Base, Unit } from './module_bindings/types';
import factions from '../../content/factions.json';

type FactionId = keyof typeof factions.factions;
const FACTION_BLURB: Record<FactionId, string> = {
  total: 'Riche : plus de kWh au départ · Pollution : la base perd 1 PV/min',
  edf: 'Nombreux : 2 péons au départ · Validation administrative : base plus longue à construire',
  octopus: "Pouvoir de l'amitié : 2 dégâts au lieu de 1 · Intermittence : produit moins la nuit",
};

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const statusEl = document.querySelector<HTMLParagraphElement>('#status')!;
const playersEl = document.querySelector<HTMLParagraphElement>('#players')!;
const economyEl = document.querySelector<HTMLParagraphElement>('#economy')!;
const baseEl = document.querySelector<HTMLParagraphElement>('#base-status')!;
const picker = document.querySelector<HTMLDivElement>('#faction-picker')!;
const pickerButtons = document.querySelector<HTMLDivElement>('#faction-buttons')!;
let focusedOnBase = false;
const scene = new IsoScene(canvas);
const selected = new Set<bigint>();

let conn: DbConnection | null = null;
let me: Identity | null = null;

function colorOf(c: DbConnection, owner: Identity): number {
  return c.db.player.identity.find(owner)?.color ?? 0xcccccc;
}

function show(c: DbConnection, u: Unit): void {
  scene.upsertUnit({
    id: u.id,
    kind: u.kind,
    color: colorOf(c, u.owner),
    mine: me !== null && u.owner.isEqual(me),
    x: u.x,
    y: u.y,
  });
}

function refreshPlayers(c: DbConnection): void {
  const online = [...c.db.player.iter()].filter(p => p.online);
  playersEl.textContent = `${online.length} joueur(s) en ligne`;
  const mine = me ? c.db.player.identity.find(me) : undefined;
  economyEl.textContent = mine?.faction ? `${factions.factions[mine.faction as FactionId].name} · ${Math.floor(mine.kwh)} kWh` : '';
  refreshPicker(c);
}

function showBase(c: DbConnection, b: Base): void {
  scene.upsertBase({ id: b.id, faction: b.faction, x: b.x, y: b.y, color: colorOf(c, b.owner), built: b.buildRemaining <= 0 });
  if (!me || !b.owner.isEqual(me)) return;
  baseEl.textContent =
    b.buildRemaining > 0
      ? `Prise en construction : ${Math.ceil(b.buildRemaining)} s`
      : `Prise : ${Math.ceil(b.hp)} / ${b.maxHp} PV`;
  if (!focusedOnBase) {
    scene.focus(b.x, b.y);
    focusedOnBase = true;
  }
}

/** Faction picker: shown until the player has a base; taken factions are disabled. */
function refreshPicker(c: DbConnection): void {
  const inMatch = me !== null && [...c.db.base.iter()].some(b => b.owner.isEqual(me!));
  picker.hidden = inMatch;
  if (inMatch) return;
  const taken = new Set([...c.db.base.iter()].map(b => b.faction));
  pickerButtons.replaceChildren(
    ...(Object.keys(factions.factions) as FactionId[]).map(id => {
      const def = factions.factions[id];
      const btn = document.createElement('button');
      btn.style.setProperty('--c', `#${def.color.toString(16).padStart(6, '0')}`);
      btn.disabled = taken.has(id);
      btn.innerHTML = `<b>${def.name}</b><small>${FACTION_BLURB[id]}</small>`;
      btn.addEventListener('click', () => c.reducers.chooseFaction({ faction: id }));
      return btn;
    })
  );
}

connect({
  onStatus: text => (statusEl.textContent = text),
  onReady: (c, identity) => {
    conn = c;
    me = identity;
    for (const u of c.db.unit.iter()) show(c, u);
    c.db.unit.onInsert((_ctx, u) => show(c, u));
    c.db.unit.onUpdate((_ctx, _old, u) => show(c, u));
    c.db.unit.onDelete((_ctx, u) => {
      selected.delete(u.id);
      scene.removeUnit(u.id);
    });
    for (const b of c.db.base.iter()) showBase(c, b);
    c.db.base.onInsert((_ctx, b) => {
      showBase(c, b);
      refreshPicker(c);
    });
    c.db.base.onUpdate((_ctx, _old, b) => showBase(c, b));
    c.db.base.onDelete((_ctx, b) => {
      scene.removeBase(b.id);
      refreshPicker(c);
    });
    c.db.player.onInsert(() => refreshPlayers(c));
    c.db.player.onUpdate((_ctx, _old, p) => {
      refreshPlayers(c);
      // Colour comes from the player row (set when the faction is chosen): repaint their units and base.
      for (const u of c.db.unit.owner.filter(p.identity)) show(c, u);
      for (const b of c.db.base.iter()) if (b.owner.isEqual(p.identity)) showBase(c, b);
    });
    refreshPlayers(c);
  },
});

// --- Input: left drag = box select own units, left click = select one, right click = move ---
const box = document.createElement('div');
box.id = 'selection';
document.body.append(box);
let dragStart: { x: number; y: number } | null = null;

function myUnits(): Unit[] {
  if (!conn || !me) return [];
  return [...conn.db.unit.owner.filter(me)];
}

canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('pointerdown', e => {
  if (e.button === 0) {
    dragStart = { x: e.clientX, y: e.clientY };
    return;
  }
  if (e.button !== 2 || !conn || selected.size === 0) return;
  const target = scene.pickGround(e.clientX, e.clientY);
  if (!target) return;
  const ids = [...selected];
  ids.forEach((unitId, i) => {
    // Spread selected units in a small grid around the clicked point.
    const ox = (i % 3) - 1;
    const oy = Math.floor(i / 3) - 1;
    conn!.reducers.moveUnit({ unitId, x: target.x + ox * 0.8, y: target.y + oy * 0.8 });
  });
});

window.addEventListener('pointermove', e => {
  if (!dragStart) return;
  Object.assign(box.style, {
    display: 'block',
    left: `${Math.min(dragStart.x, e.clientX)}px`,
    top: `${Math.min(dragStart.y, e.clientY)}px`,
    width: `${Math.abs(e.clientX - dragStart.x)}px`,
    height: `${Math.abs(e.clientY - dragStart.y)}px`,
  });
});

window.addEventListener('pointerup', e => {
  if (!dragStart || e.button !== 0) return;
  const x0 = Math.min(dragStart.x, e.clientX);
  const x1 = Math.max(dragStart.x, e.clientX);
  const y0 = Math.min(dragStart.y, e.clientY);
  const y1 = Math.max(dragStart.y, e.clientY);
  const isClick = x1 - x0 < 5 && y1 - y0 < 5;
  selected.clear();
  for (const u of myUnits()) {
    const p = scene.toScreen(u.x, u.y);
    const hit = isClick ? Math.hypot(p.x - e.clientX, p.y - e.clientY) < 24 : p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    if (hit) selected.add(u.id);
    if (hit && isClick) break;
  }
  scene.setSelected(selected);
  dragStart = null;
  box.style.display = 'none';
});

let last = performance.now();
function frame(now: number): void {
  scene.render((now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
