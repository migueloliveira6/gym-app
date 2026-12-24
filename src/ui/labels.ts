import { RANKED_NAMES, type RankedKey } from '@/domain/standards';

/** Portuguese labels for the muscle groups used by the bundled exercise database. */
export const MUSCLE_LABELS: Record<string, string> = {
  abdominals: 'Abdominais',
  abductors: 'Abdutores',
  adductors: 'Adutores',
  biceps: 'Bíceps',
  calves: 'Gémeos',
  chest: 'Peito',
  forearms: 'Antebraços',
  glutes: 'Glúteos',
  hamstrings: 'Isquiotibiais',
  lats: 'Dorsais',
  'lower back': 'Lombar',
  'middle back': 'Costas',
  neck: 'Pescoço',
  quadriceps: 'Quadríceps',
  shoulders: 'Ombros',
  traps: 'Trapézio',
  triceps: 'Tríceps',
};

/** Portuguese labels for the equipment values used by the bundled exercise database. */
export const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'Barra',
  dumbbell: 'Halteres',
  'e-z curl bar': 'Barra EZ',
  cable: 'Cabo',
  machine: 'Máquina',
  kettlebells: 'Kettlebell',
  bands: 'Elásticos',
  'body only': 'Peso corporal',
  'medicine ball': 'Bola medicinal',
  'exercise ball': 'Bola de exercício',
  'foam roll': 'Rolo de espuma',
  other: 'Outro',
};

export const RANKED_LABELS: Record<RankedKey, string> = RANKED_NAMES;

export const muscleLabel = (key: string) => MUSCLE_LABELS[key] ?? key;
export const equipmentLabel = (key: string) => EQUIPMENT_LABELS[key] ?? key;

/** [key, label] pairs sorted by the Portuguese label, for pickers and filters. */
export const sortedOptions = (labels: Record<string, string>) =>
  Object.entries(labels).sort(([, a], [, b]) => a.localeCompare(b, 'pt'));

/** Filter chips for the exercise lists (Exercícios tab and the routine's exercise picker). */
export const MUSCLE_OPTIONS = sortedOptions(MUSCLE_LABELS);
export const EQUIPMENT_OPTIONS = sortedOptions(EQUIPMENT_LABELS);

/** "1 série", "3 séries"; `none` replaces a zero ("Nenhum treino"). */
export function count(n: number, one: string, many: string, none?: string): string {
  if (n === 0 && none) return `${none} ${one}`;
  return `${n} ${n === 1 ? one : many}`;
}
