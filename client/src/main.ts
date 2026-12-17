// Glue: server rows → scene, mouse input → reducer calls.
import type { Identity } from 'spacetimedb';
import { applyTranslations, createLanguagePicker, onLocaleChange, t, type MessageKey } from './i18n';
import { connect } from './net';
import { IsoScene } from './scene';
import type { DbConnection } from './module_bindings';
import type { Unit } from './module_bindings/types';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const statusEl = document.querySelector<HTMLParagraphElement>('#status')!;
const playersEl = document.querySelector<HTMLParagraphElement>('#players')!;
document.querySelector('#hud')!.append(createLanguagePicker());
applyTranslations();
const scene = new IsoScene(canvas);
const selected = new Set<bigint>();

let conn: DbConnection | null = null;
let me: Identity | null = null;
let status: { key: MessageKey; params?: Record<string, string> } = { key: 'status.connecting' };

function renderStatus(): void {
  statusEl.textContent = t(status.key, status.params);
}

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
  playersEl.textContent = t('hud.playersOnline', { n: online.length });
}

connect({
  onStatus: (key, params) => {
    status = { key, params };
    renderStatus();
  },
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
    c.db.player.onInsert(() => refreshPlayers(c));
    c.db.player.onUpdate(() => refreshPlayers(c));
    refreshPlayers(c);
  },
});

onLocaleChange(() => {
  renderStatus();
  if (conn) refreshPlayers(conn);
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
