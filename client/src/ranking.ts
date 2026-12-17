import type { PilotScore } from './module_bindings/types'

function compare(a: PilotScore, b: PilotScore) {
  return b.wins - a.wins || (a.wins ? a.played - b.played : 0)
}

export function ranking(scores: PilotScore[]) {
  let rank = 0
  return scores
    .sort((a, b) => compare(a, b) || a.id - b.id)
    .map((score, i) => {
      if (!i || compare(score, scores[i - 1])) rank = i + 1
      return { ...score, rank }
    })
}
