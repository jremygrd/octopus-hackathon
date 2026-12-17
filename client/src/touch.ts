// Écran tactile sans souris : les consignes parlent de toucher plutôt que de clic droit.
export const touch =
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

export const tap = <T>(mouse: T, finger: T): T => (touch ? finger : mouse)
