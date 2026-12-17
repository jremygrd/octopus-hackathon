import { pilot, mascot } from './rushPilot'
import * as T from 'three'
import { group, model } from './models'

export type Portrait = (team: number, kind: string, paint?: number) => string

// Une passe hors écran par modèle et par faction, sans second contexte WebGL.
export function portraits(renderer: T.WebGLRenderer): Portrait {
  const cache = new Map<string, string>()
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 250)
  const keyLight = new T.DirectionalLight(0xffefd7, 2.4)
  keyLight.position.set(-5, 9, 6)
  const rim = new T.DirectionalLight(0xbdeeff, 3.8)
  rim.position.set(6, 5, -4)
  scene.add(keyLight, rim, new T.HemisphereLight(0xe4f6ff, 0xd1a6a4, 1.8))
  const size = 192
  const target = new T.WebGLRenderTarget(size, size, { samples: 4 })
  target.texture.colorSpace = T.SRGBColorSpace
  const pixels = new Uint8Array(size * size * 4)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(size, size)
  return (team, kind, paint) => {
    const key = kind === 'mine' ? kind : team + '/' + kind + '/' + paint
    const saved = cache.get(key)
    if (saved) return saved
    const body = group(scene)
    if (kind === 'mascot' && paint !== undefined) mascot(body, team, paint)
    else if (kind === 'pilot' && paint !== undefined) pilot(body, team, paint)
    else model(body, team, kind)
    camera.position.set(
      -48,
      kind === 'pilot' ? 22 : kind === 'worker' ? 74 : 48,
      72,
    )
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    body.updateWorldMatrix(true, true)
    // Cadrer les sommets dans le plan de la caméra, y compris les pales.
    const box = new T.Box3(),
      v = new T.Vector3(),
      transform = new T.Matrix4()
    body.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      transform.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
      const points = o.geometry.attributes.position
      for (let j = 0; j < points.count; j++)
        box.expandByPoint(
          v.fromBufferAttribute(points, j).applyMatrix4(transform),
        )
    })
    const center = box.getCenter(v)
    const radius =
      0.535 * Math.max(box.max.x - box.min.x, box.max.y - box.min.y)
    camera.left = center.x - radius
    camera.right = center.x + radius
    camera.bottom = center.y - radius
    camera.top = center.y + radius
    camera.updateProjectionMatrix()
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels)
    } finally {
      renderer.setRenderTarget(previous)
      scene.remove(body)
      body.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose()
      })
    }
    for (let y = 0; y < size; y++) {
      const row = (size - 1 - y) * size * 4
      image.data.set(pixels.subarray(row, row + size * 4), y * size * 4)
    }
    ctx.putImageData(image, 0, 0)
    const url = canvas.toDataURL()
    cache.set(key, url)
    return url
  }
}
export function display(img: HTMLImageElement, url: string) {
  if (img.getAttribute('src') !== url) img.src = url
}
