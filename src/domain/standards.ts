export type Sex = 'male' | 'female';
export type RankedKey = 'bench' | 'squat' | 'deadlift' | 'ohp' | 'row';

/** Bodyweight multiples, one per level: [Bronze, Prata, Ouro, Platina, Diamante]. */
export type Thresholds = [number, number, number, number, number];

export const RANKED_KEYS: RankedKey[] = ['bench', 'squat', 'deadlift', 'ohp', 'row'];

/** How each ranked lift is called in the app. */
export const RANKED_NAMES: Record<RankedKey, string> = {
  bench: 'Supino',
  squat: 'Agachamento',
  deadlift: 'Peso morto',
  ohp: 'Press militar',
  row: 'Remada com barra',
};

/**
 * Bodyweight multiples applied to the best e1RM, one per level:
 * [Bronze, Prata, Ouro, Platina, Diamante].
 *
 * APPROXIMATE starting values, loosely based on the common strength tables.
 * Tune them here: this is the only place they live. Each row must be strictly increasing.
 */
export const STANDARDS: Record<Sex, Record<RankedKey, Thresholds>> = {
  male: {
    bench: [0.5, 0.75, 1.25, 1.75, 2.0],
    squat: [0.75, 1.25, 1.75, 2.5, 3.0],
    deadlift: [1.0, 1.5, 2.25, 3.0, 3.5],
    ohp: [0.35, 0.55, 0.8, 1.1, 1.4],
    row: [0.5, 0.75, 1.1, 1.5, 1.9],
  },
  female: {
    bench: [0.25, 0.5, 0.75, 1.0, 1.5],
    squat: [0.5, 0.75, 1.25, 1.75, 2.25],
    deadlift: [0.5, 1.0, 1.5, 2.0, 2.75],
    ohp: [0.2, 0.35, 0.5, 0.75, 1.0],
    row: [0.25, 0.5, 0.75, 1.0, 1.25],
  },
};
