import source from '../../assets/exercises.json';

/** What the bundled database says about an exercise and the app does not keep in SQLite. */
export type ExerciseInfo = {
  /** Muscles that help, besides the main one. */
  secondaryMuscles: string[];
  equipment: string | null;
  mechanic: 'compound' | 'isolation' | null;
  category: string;
};

const byId = new Map(source.map((e) => [e.id, e]));

/** Null for the exercises the person created. */
export function exerciseInfo(id: string): ExerciseInfo | null {
  const found = byId.get(id);
  if (!found) return null;
  return { secondaryMuscles: found.secondaryMuscles, equipment: found.equipment, mechanic: found.mechanic as ExerciseInfo['mechanic'], category: found.category };
}
