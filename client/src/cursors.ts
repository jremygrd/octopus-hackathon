// Curseurs natifs : le point actif reste au bout de la flèche ou au centre du viseur.
function icon(art: string, hotspot = '2 2', fallback = 'pointer') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"
    viewBox="0 0 32 32" stroke="#081b2c" stroke-width="2" stroke-linejoin="round"
    stroke-linecap="round">${art}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot}, ${fallback}`
}

const arrow = `<path fill="#f1ffff" d="M2 2 17 10 10 12 6 19Z"/>
  <path fill="#47e9e4" stroke="none" d="M4.6 5.3 13 10 8.8 11 6.4 15Z"/>`
const sight = 'M16 3V10M16 22V29M3 16H10M22 16H29'
const cursors = {
  default: '',
  pan: 'grabbing',
  drag: 'crosshair',
  select: icon(
    arrow +
      `<path fill="#70fff0"
    d="M13 21V14H20V17H16V21ZM29 22V29H22V26H26V22Z"/>
    <path fill="#fff" d="m21 18 3 3-3 3-3-3Z"/>`,
  ),
  mine: icon(
    arrow +
      `<path fill="#ffa62b" d="M11 27 25 13 28 16 14 30Z"/>
    <path fill="#ffda66" d="M13 13Q28 11 30 29L22 20Z"/>
    <path stroke="#fff4b5" stroke-width="1.5" d="m19 15 5 2"/>`,
  ),
  build: icon(
    arrow +
      `<path fill="#54ffab" d="M11 27 22 16 25 19 14 30Z"/>
    <path fill="#96ffce" d="M14 15 19 11 24 13 30 19 25 24 19 18 18 15Z"/>
    <path stroke="#fff" d="m24 15 3 3"/>`,
  ),
  attack: icon(
    `<g fill="none" stroke-width="5">
    <circle cx="16" cy="16" r="10"/><path d="${sight}"/></g>
    <circle cx="16" cy="16" r="10" stroke="#ff503c" fill="none" stroke-width="2.5"/>
    <path stroke="#fff4dd" d="${sight}"/><circle fill="#ff5742" cx="16" cy="16" r="2.5"/>`,
    '16 16',
    'crosshair',
  ),
  blocked: icon(
    arrow +
      `<circle cx="21" cy="21" r="9" fill="#ff5742"/>
    <path stroke="#fff" stroke-width="3" d="M17 17 25 25M25 17 17 25"/>`,
    '2 2',
    'not-allowed',
  ),
  move: icon(
    arrow +
      `<path fill="#73f5ff" d="m12 19 9-5 9 5v4l-9-5-9 5Zm0 7 9-5 9 5v4l-9-5-9 5Z"/>`,
  ),
  rally: icon(
    arrow +
      `<path stroke-width="4" d="M15 14V30"/>
    <path stroke="#fff" stroke-width="1.5" d="M15 14V30"/>
    <path fill="#ffd46a" d="M16 13 30 17 16 22Z"/>`,
  ),
}

export type GameCursor = keyof typeof cursors

export function setCursor(canvas: HTMLCanvasElement, name: GameCursor) {
  if (canvas.dataset.cursor === name) return
  canvas.dataset.cursor = name
  canvas.style.cursor = cursors[name]
}
