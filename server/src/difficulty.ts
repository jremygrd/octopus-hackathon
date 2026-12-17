// Délais en secondes. Les trois profils paient les mêmes coûts que les joueurs.
export const difficulties = [
  {
    name: 'Facile',
    first: 180,
    period: 75,
    wave: 2,
    workers: 3,
    recruit: 30,
    limits: { army: 2, firstTank: 300, tanks: 1 },
  },
  { name: 'Normal', first: 100, period: 35, wave: 4, workers: 3, recruit: 7 },
  { name: 'Difficile', first: 60, period: 20, wave: 6, workers: 4, recruit: 3 },
] as const
