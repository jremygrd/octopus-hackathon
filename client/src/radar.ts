import * as T from 'three'
import { setCursor, type GameCursor } from './cursors'
import {
  extent,
  mapScale,
  inside,
  type Point,
} from '../../server/src/navigation'
import { sight, visible } from '../../server/src/vision'
import { type Match, mobile, names } from '../../server/src/game'

const span = 2 * extent
export function radar(
  center: (p: Point) => void,
  move: (p: Point, tolerance: number) => void,
  hover: (p: Point, tolerance: number) => GameCursor,
) {
  const canvas = document.getElementById('minimap') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const mask = document.createElement('canvas')
  mask.width = mask.height = span
  const fog = mask.getContext('2d')!
  const texture = new T.CanvasTexture(mask)
  texture.flipY = false
  const surface = new T.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.84,
  })
  // Le même masque, en coordonnées du monde, couvre le relief et la mini-carte.
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.visibility = { value: texture }
    shader.vertexShader =
      'varying vec2 sector;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsector=position.xz/' + span + '.0+0.5;',
      )
    shader.fragmentShader =
      'varying vec2 sector; uniform sampler2D visibility;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     float explored=texture2D(visibility,sector).r;
     vec3 shadow=vec3(0.016,0.038,0.07)+outgoingLight*vec3(0.036,0.088,0.19);
     outgoingLight=mix(shadow,outgoingLight,explored);
     #include <opaque_fragment>`,
      )
  }
  const point = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    return {
      x: span * ((e.clientX - box.left) / box.width - 0.5),
      y: span * ((e.clientY - box.top) / box.height - 0.5),
    }
  }
  const tolerance = () => Math.max(17, (7 * span) / canvas.clientWidth)
  let cursor: { point: Point; tolerance: number } | undefined
  const order = (p: Point) => {
    if (inside(p, 0)) move(p, tolerance())
  }
  // Au doigt, l'appui long remplace le clic droit : il envoie la sélection.
  let hold = 0,
    held: Point | undefined
  const release = () => {
    clearTimeout(hold)
    held = undefined
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    const p = point(e)
    if (e.button === 0) {
      canvas.setPointerCapture(e.pointerId)
      center(p)
      if (e.pointerType === 'touch') {
        release()
        held = p
        hold = window.setTimeout(() => {
          if (!held) return
          navigator.vibrate?.(12)
          order(held)
        }, 450)
      }
    } else if (e.button === 2) order(p)
  }
  canvas.onpointerleave = () => {
    cursor = undefined
    setCursor(canvas, 'default')
  }
  canvas.onpointermove = (e) => {
    const p = point(e)
    if (e.pointerType !== 'touch') cursor = { point: p, tolerance: tolerance() }
    if (!canvas.hasPointerCapture(e.pointerId)) return
    if (held && Math.hypot(p.x - held.x, p.y - held.y) > span * 0.03) release()
    center(p)
  }
  canvas.onpointerup = canvas.onpointercancel = release
  const back = document.createElement('canvas')
  back.width = back.height = span
  const map = back.getContext('2d')!
  function refresh(m: Match, local: number) {
    fog.fillStyle = 'black'
    fog.fillRect(0, 0, span, span)
    for (const e of m.entities) {
      if (e.team !== local || !sight(e)) continue
      const x = e.x + extent,
        y = e.y + extent,
        r = sight(e)
      const grad = fog.createRadialGradient(x, y, r - 12, x, y, r + 6)
      grad.addColorStop(0, 'white')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      fog.fillStyle = grad
      fog.fillRect(x - r - 6, y - r - 6, r * 2 + 12, r * 2 + 12)
    }
    texture.needsUpdate = true
    map.clearRect(0, 0, span, span)
    map.save()
    map.translate(extent, extent)
    map.beginPath()
    for (const [x, y] of [
      [0, -128],
      [81, -81],
      [125, 0],
      [81, 81],
      [0, 128],
      [-81, 81],
      [-125, 0],
      [-81, -81],
    ])
      map.lineTo(x * mapScale, y * mapScale)
    map.closePath()
    map.fillStyle = '#45596a'
    map.fill()
    map.clip()
    map.globalCompositeOperation = 'screen'
    map.globalAlpha = 0.6
    map.drawImage(mask, -extent, -extent)
    map.globalCompositeOperation = 'source-over'
    map.globalAlpha = 1
    for (const w of m.board.rocks) {
      map.fillStyle = '#182e3d88'
      map.beginPath()
      map.arc(w.x, w.y, w.r, 0, Math.PI * 2)
      map.fill()
    }
    for (const p of m.board.nodes.slice(3)) {
      if (!visible(m.entities, local, p)) continue
      map.save()
      map.translate(p.x, p.y)
      map.rotate(Math.PI / 4)
      map.fillStyle = '#ffcb54'
      map.fillRect(-6, -6, 12, 12)
      map.restore()
    }
    for (const e of m.entities) {
      const d = e.kind === 'hq' ? 11 : mobile(e) ? 5 : 8
      map.fillStyle = '#132738'
      map.fillRect(e.x - d - 2, e.y - d - 2, 2 * d + 4, 2 * d + 4)
      map.fillStyle = ['#3998ff', '#ff623d', '#ff4299'][e.team]
      map.fillRect(e.x - d, e.y - d, d * 2, d * 2)
    }
    // Seules les coordonnées initiales sont publiques, jamais les PV dans la brume.
    m.board.nodes.slice(0, 3).forEach((base, i) => {
      if (i === local || !m.players[i].alive) return
      const seen = m.entities.some((e) => e.kind === 'hq' && e.team === i)
      map.save()
      map.translate(base.x, base.y)
      map.lineWidth = 4
      map.strokeStyle = ['#7dd4ff', '#ff9970', '#ff89cc'][i]
      if (!seen) map.setLineDash([8, 5])
      map.beginPath()
      map.arc(0, 0, 20, 0, 2 * Math.PI)
      map.stroke()
      map.setLineDash([])
      map.font = 'bold 28px sans-serif'
      map.textAlign = 'center'
      map.lineWidth = 7
      map.strokeStyle = '#0a1a29'
      map.fillStyle = '#fff0c1'
      const label = names[i].toUpperCase()
      const y = base.y < 0 ? 50 : -29
      map.strokeText(label, 0, y)
      map.fillText(label, 0, y)
      map.restore()
    })
    map.restore()
    last = ''
  }
  let last = ''
  function draw(p: Point, w: number, h: number) {
    if (cursor)
      setCursor(
        canvas,
        inside(cursor.point, 0)
          ? hover(cursor.point, cursor.tolerance)
          : 'default',
      )
    const key = [p.x, p.y, w, h].join()
    if (key === last) return
    last = key
    ctx.clearRect(0, 0, span, span)
    ctx.drawImage(back, 0, 0)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#fff3db'
    ctx.strokeRect(extent + p.x - w / 2, extent + p.y - h / 2, w, h)
  }
  return { surface, refresh, draw }
}
