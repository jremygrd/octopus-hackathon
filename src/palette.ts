/** Shared colour palette — keep every asset/UI colour here so the look stays coherent (ADR 0002). */
export const PALETTE = {
  background: 0xf2eedd,
  sand: [0xe2b878, 0xd9ab68, 0xe9c58a, 0xcf9f5c] as const,
  strata: [0xd9ab68, 0xb98450, 0x8a5e3b] as const,
  grid: 0x7a5a2c,
  highlight: 0xffffff,
  factions: {
    octopus: 0xec2e99,
    kraken: 0x6a3fc4,
  },
} as const;

export type FactionId = keyof typeof PALETTE.factions;
