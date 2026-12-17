// Délais en secondes. Les trois profils paient les mêmes coûts que les joueurs.
export const difficulties = [
  { name: 'Facile', first: 90, period: 30, wave: 3, workers: 3, recruit: 8 },
  { name: 'Normal', first: 60, period: 20, wave: 5, workers: 3, recruit: 1 },
  { name: 'Difficile', first: 40, period: 12, wave: 8, workers: 5, recruit: 1 },
] as const
