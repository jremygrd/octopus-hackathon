/** The three teams (1v1v1). Pure data: colours live in src/palette.ts. */
export const TEAMS = {
  tadmor: { name: "Tadmor", hq: "refinery", unit: "tadmor_snot" },
  chernob: { name: "Chernob", hq: "nuclear_plant", unit: "chernob_mutant" },
  okpus: { name: "Okpus", hq: "wind_turbine", unit: "okpus_octo" },
} as const;

export type TeamId = keyof typeof TEAMS;
export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];
