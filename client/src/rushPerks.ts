import * as T from 'three'

export const perkColors = ['#96ff72', '#8abaff', '#ff92ef', '#ff944e']

// Shared templates. Clones reuse geometry and materials across pickups and pilots.
export function perkModels() {
  const effects = perkColors.map(() => new T.Group())
  const pickups = perkColors.map((color, i) => {
    const group = new T.Group()
    const disc = new T.Mesh(
      new T.CylinderGeometry(6.4, 6.4, 1.7, 12),
      new T.MeshStandardMaterial({ color: 0x14283f }),
    )
    disc.rotation.x = Math.PI / 2
    group.add(disc)
    const light = new T.MeshBasicMaterial({ color })
    const rim = new T.Mesh(new T.TorusGeometry(6, 0.55, 6, 24), light)
    rim.position.z = 0.8
    group.add(rim)
    function icon(points: number[][], x = 0, y = 0) {
      const shape = new T.Shape(points.map(([u, v]) => new T.Vector2(u, v)))
      const geo = new T.ExtrudeGeometry(shape, {
        depth: 1,
        bevelThickness: 0.18,
        bevelSize: 0.18,
        bevelSegments: 1,
      })
      const glyph = new T.Mesh(geo, [
        light,
        new T.MeshStandardMaterial({ color }),
      ])
      glyph.position.set(x, y, 1)
      group.add(glyph)
    }
    if (i === 0) {
      for (const y of [-2, 1.5])
        icon(
          [
            [-3, -1],
            [0, 1],
            [3, -1],
            [3, 0.6],
            [0, 2.6],
            [-3, 0.6],
          ],
          0,
          y,
        )
      for (const x of [-4, 4]) {
        const jet = new T.Mesh(new T.ConeGeometry(1.25, 9, 7), light)
        jet.rotation.x = -Math.PI / 2
        jet.position.set(x, 4, -10)
        effects[i].add(jet)
      }
    } else if (i === 1) {
      icon([
        [-3.4, 3],
        [0, 4],
        [3.4, 3],
        [3, 0],
        [2, -2.5],
        [0, -4],
        [-2, -2.5],
        [-3, 0],
      ])
      const dome = new T.Mesh(
        new T.IcosahedronGeometry(10, 1),
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
      )
      dome.position.y = 3
      effects[i].add(dome)
      const halo = new T.Mesh(new T.TorusGeometry(10, 0.3, 5, 32), light)
      halo.rotation.x = Math.PI / 2
      halo.position.y = 3
      effects[i].add(halo)
    } else if (i === 3) {
      const sight = new T.Group()
      const circle = new T.Mesh(new T.TorusGeometry(3, 0.45, 6, 24), light)
      sight.add(circle)
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2
        const mark = new T.Mesh(new T.BoxGeometry(2.5, 0.7, 0.7), light)
        mark.rotation.z = a
        mark.position.set(3.35 * Math.cos(a), 3.35 * Math.sin(a), 0)
        sight.add(mark)
      }
      sight.position.z = 1.5
      group.add(sight)
      const scope = sight.clone()
      scope.position.set(0, 7, 12)
      scope.rotation.x = -Math.PI / 2
      effects[i].add(scope)
    } else {
      for (const x of [-2.7, 0, 2.7])
        icon(
          [
            [-0.8, -2.6],
            [0.8, -2.6],
            [0.8, 1.4],
            [0, 3],
            [-0.8, 1.4],
          ],
          x,
          x ? -0.6 : 1,
        )
      for (const z of [4, 6, 8]) {
        const coil = new T.Mesh(new T.TorusGeometry(1.35, 0.42, 6, 16), light)
        coil.position.set(0, 6.9, z)
        effects[i].add(coil)
      }
    }
    group.rotation.x = -Math.atan2(4, 3)
    return group
  })
  return { effects, pickups }
}
