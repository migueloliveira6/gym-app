import { exerciseInfo } from '../exerciseInfo';
import { SLOTS, WEEKS, type Candidate, type SlotKey } from './slots';
import type { CoachInputs, CoachMuscle, Experience, Gear, Goal, PlanExercise, TrainingPlan, Zone } from './types';

/**
 * The training half of the coach: fixed rules, no chance. The rules are explained in Portuguese in
 * docs/treinador.md; the numbers to tune are the constants below and the lists in slots.ts.
 */

/** Working sets a week for each muscle: [other goals, to gain muscle]. A set that only helps counts as half. */
const WEEKLY_SETS: Record<Experience, [number, number]> = { beginner: [10, 10], intermediate: [12, 14], advanced: [16, 18] };
const PRIORITY_SETS: Record<Experience, number> = { beginner: 2, intermediate: 3, advanced: 4 };
/** These get half: no compound exercise needs them to be strong. */
const SMALL: CoachMuscle[] = ['calves', 'abdominals'];

/** A day of a split needs exercises for at least this many slots, or the week is all full body. */
const MIN_SLOTS = 3;
const USUAL_SETS = 4;
const MAX_SETS = 5;

type Scheme = { reps: [min: number, max: number]; rest: number };
const EASY: { compound: Scheme; isolation: Scheme } = { compound: { reps: [8, 12], rest: 90 }, isolation: { reps: [12, 15], rest: 60 } };
const SCHEMES: Record<Goal, { compound: Scheme; isolation: Scheme }> = {
  strength: { compound: { reps: [3, 6], rest: 180 }, isolation: { reps: [8, 12], rest: 90 } },
  muscle: { compound: { reps: [6, 10], rest: 120 }, isolation: { reps: [10, 12], rest: 90 } },
  fat_loss: EASY,
  maintain: EASY,
};
/** A compound exercise with only the body: the weight cannot go up, so the reps do. */
const BODYWEIGHT_REPS: [number, number] = [8, 15];

const WARM_UP_SECONDS = 5 * 60;
const SET_SECONDS = 40;
const RESERVE_REPS = 2;
const PLATE_KG = 2.5;

const EQUIPMENT: Record<Gear, string[]> = {
  gym: ['barbell', 'dumbbell', 'cable', 'machine', 'e-z curl bar', 'body only'],
  dumbbells: ['dumbbell', 'body only'],
  bodyweight: ['body only'],
};

export const MUSCLE_NAMES: Record<CoachMuscle, string> = {
  chest: 'peito',
  back: 'costas',
  shoulders: 'ombros',
  quadriceps: 'quadríceps',
  hamstrings: 'isquiotibiais',
  glutes: 'glúteos',
  biceps: 'bíceps',
  triceps: 'tríceps',
  calves: 'gémeos',
  abdominals: 'abdominais',
};
/** The ones that others help come after them, because their sets depend on it. */
const MUSCLES = Object.keys(MUSCLE_NAMES) as CoachMuscle[];
const MUSCLE_ORDER: CoachMuscle[] = ['chest', 'back', 'quadriceps', 'hamstrings', 'shoulders', 'glutes', 'biceps', 'triceps', 'calves', 'abdominals'];

const SPARES: Record<Zone, string> = { shoulders: 'os ombros', lower_back: 'a lombar', knees: 'os joelhos', wrists: 'os pulsos' };

const equipmentOf = (id: string) => exerciseInfo(id)?.equipment ?? '';
const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);

/** How long a day takes: warm-up, then every set with its rest. */
export function sessionMinutes(exercises: Pick<PlanExercise, 'targetSets' | 'restSeconds'>[]): number {
  return Math.ceil((WARM_UP_SECONDS + sum(exercises.map((e) => e.targetSets * (SET_SECONDS + e.restSeconds)))) / 60);
}

/** The weight that allows `reps` with 2 more left in the tank (Epley, backwards), to the nearest 2.5 kg. */
export function startingWeight(e1rm: number, reps: number): number {
  return Math.max(PLATE_KG, Math.round(e1rm / (1 + (reps + RESERVE_REPS) / 30) / PLATE_KG) * PLATE_KG);
}

/** One slot of one day, with the sets it was given. */
type Place = { day: number; slot: SlotKey; sets: number };

/** Gives each muscle its weekly sets, over as many days as it can. */
function shareSets(places: Place[], { goal, experience, priorities }: CoachInputs) {
  const target = WEEKLY_SETS[experience][goal === 'muscle' ? 1 : 0];
  for (const muscle of MUSCLE_ORDER) {
    const helped = sum(places.filter((p) => SLOTS[p.slot].helps.includes(muscle)).map((p) => p.sets)) / 2;
    let sets = Math.floor(target / (SMALL.includes(muscle) ? 2 : 1) - helped);
    if (sets < 2) sets = 0; // the help is enough
    if (priorities.includes(muscle)) sets += PRIORITY_SETS[experience];

    // The first exercise of each day, then the second of each day, and so on.
    const mine = places.filter((p) => SLOTS[p.slot].muscle === muscle);
    const turn = (p: Place) => mine.filter((other) => other.day === p.day).indexOf(p);
    mine.sort((a, b) => turn(a) - turn(b) || a.day - b.day);
    const days = new Set(mine.map((p) => p.day)).size;
    let exercises = Math.max(Math.ceil(sets / USUAL_SETS), Math.min(days, Math.floor(sets / 2)));
    // The same number on each day, when that leaves at least 3 sets in each exercise.
    const even = Math.ceil(exercises / days) * days;
    if (sets / even >= 3) exercises = even;
    const used = mine.slice(0, exercises);
    for (; sets > 0 && used.some((p) => p.sets < MAX_SETS); sets--) used.reduce((least, p) => (p.sets < least.sets ? p : least)).sets++;
  }
}

/** Takes sets, and then whole exercises, from a day until it fits. The least important lose first. */
function fitDay(day: Place[], { goal, minutes, priorities }: CoachInputs) {
  const isolation = (p: Place) => !SLOTS[p.slot].compound;
  const priority = (p: Place) => priorities.includes(SLOTS[p.slot].muscle);
  const leastFirst = [
    ...day.filter((p) => !priority(p) && isolation(p)).reverse(),
    ...day.filter((p) => !priority(p) && !isolation(p)).reverse(),
    ...day.filter(priority).reverse(),
  ];
  const tooLong = () => {
    const sets = day.map((p) => ({ targetSets: p.sets, restSeconds: SCHEMES[goal][isolation(p) ? 'isolation' : 'compound'].rest }));
    return sessionMinutes(sets) > minutes;
  };
  const trimTo = (min: number) => leastFirst.forEach((p) => { while (p.sets > min && tooLong()) p.sets--; });
  const drop = (places: Place[]) => places.forEach((p) => { if (tooLong()) p.sets = 0; });

  trimTo(3);
  drop(leastFirst.filter((p) => isolation(p) && !priority(p)));
  trimTo(2);
  drop(leastFirst);
}

/**
 * The week for these answers. `strength` is the current e1RM of the exercises where it is known;
 * `variant` moves every slot that many candidates ahead; `unavailable` are the archived exercises.
 */
export function buildTraining(
  inputs: CoachInputs,
  strength: Record<string, number> = {},
  { variant = 0, unavailable = [] }: { variant?: number; unavailable?: string[] } = {},
): Omit<TrainingPlan, 'since' | 'routineIds'> {
  const { goal, gear, avoid, priorities, minutes } = inputs;
  const possible = (slot: SlotKey) =>
    SLOTS[slot].candidates.filter((c) => EQUIPMENT[gear].includes(equipmentOf(c.id)) && !c.notFor.includes(gear) && !unavailable.includes(c.id));
  const spares = (c: Candidate) => !c.loads.some((zone) => avoid.includes(zone));

  const split = WEEKS[inputs.days];
  const enough = split.every(([, slots]) => slots.filter((slot) => possible(slot).some(spares)).length >= MIN_SLOTS);
  const week = enough ? split : split.map((_, day) => WEEKS[2][day % 2]);
  const places = week.flatMap(([, slots], day) =>
    // Isolation slots a second time, at the end: a muscle may need two of them in a day. The glutes have only one slot, too.
    [...slots, ...slots.filter((s) => !SLOTS[s].compound || s === 'hipThrust')]
      .filter((slot, i, all) => possible(slot).filter(spares).length > all.slice(0, i).filter((s) => s === slot).length)
      .map((slot): Place => ({ day, slot, sets: 0 })),
  );
  shareSets(places, inputs);

  const missing = MUSCLES.filter((muscle) => !places.some((p) => SLOTS[p.slot].muscle === muscle));
  const usedBefore = places.filter((p) => p.sets > 0);
  const setsBefore = sum(places.map((p) => p.sets));
  week.forEach((_, day) => fitDay(places.filter((p) => p.day === day), inputs));
  const used = places.filter((p) => p.sets > 0);
  const lost = MUSCLES.filter((m) => usedBefore.some((p) => SLOTS[p.slot].muscle === m) && !used.some((p) => SLOTS[p.slot].muscle === m));

  function chooseDay(day: number): PlanExercise[] {
    const chosen: PlanExercise[] = [];
    const ofDay = used.filter((p) => p.day === day);
    const inOrder = [...ofDay.filter((p) => SLOTS[p.slot].compound), ...ofDay.filter((p) => !SLOTS[p.slot].compound)];
    for (const { slot: key, sets } of inOrder) {
      const slot = SLOTS[key];
      const all = possible(key);
      const allowed = all.filter(spares);
      // Every other day with the same slot takes the next candidate, for variety.
      const daysBefore = new Set(used.filter((p) => p.slot === key && p.day < day).map((p) => p.day)).size;
      const start = (daysBefore % 2) + variant;
      const turns = allowed.map((_, i) => allowed[(start + i) % allowed.length]);
      const candidate = turns.find((c) => !chosen.some((e) => e.exerciseId === c.id));
      if (!candidate) continue;

      const scheme = SCHEMES[goal][slot.compound ? 'compound' : 'isolation'];
      const onlyBody = equipmentOf(candidate.id) === 'body only';
      const [repsMin, targetReps] = candidate.reps ?? (onlyBody && slot.compound ? BODYWEIGHT_REPS : scheme.reps);
      const e1rm = onlyBody ? undefined : strength[candidate.id];

      const nth = chosen.filter((e) => e.muscle === slot.muscle).length + 1;
      const isPriority = priorities.includes(slot.muscle);
      let why = slot.why;
      if (nth > 1) why = `${nth}.º exercício de ${MUSCLE_NAMES[slot.muscle]}${isPriority ? ', uma das tuas prioridades' : ', para chegar às séries da semana'}. ${slot.why}`;
      else if (isPriority) why = `${slot.why} Leva mais séries porque é uma das tuas prioridades.`;
      const skipped = all.slice(0, all.indexOf(candidate)).find((c) => !spares(c));
      const zone = skipped && avoid.find((z) => skipped.loads.includes(z));
      if (zone) why += ` Poupa ${SPARES[zone]}.`;

      chosen.push({
        exerciseId: candidate.id,
        targetSets: sets,
        targetReps,
        restSeconds: scheme.rest,
        repsMin,
        muscle: slot.muscle,
        compound: slot.compound,
        weightKg: e1rm ? startingWeight(e1rm, targetReps) : null,
        why,
      });
    }
    return chosen;
  }

  const names = (muscles: CoachMuscle[]) => muscles.map((m) => MUSCLE_NAMES[m]).join(', ');
  const cut = setsBefore - sum(used.map((p) => p.sets));
  const notes: string[] = [];
  if (!enough) notes.push('Com este equipamento e as zonas a evitar não há exercícios que cheguem para dividir os músculos, por isso todos os dias são de corpo inteiro.');
  if (cut > 0) {
    const without = lost.length ? ` Ficaram sem exercício próprio: ${names(lost)}.` : '';
    notes.push(`Para caber em ${minutes} minutos, cortei ${cut} séries por semana.${without} Com mais minutos ou mais dias, voltam.`);
  }
  if (missing.length) notes.push(`Sem exercícios para ${names(missing)}: nenhum serve com o teu equipamento e as zonas a evitar.`);
  if (gear === 'bodyweight') notes.push('Para as elevações precisas de uma barra fixa.');

  return { days: week.map(([name], day) => ({ name: `Dia ${'ABCDEF'[day]} · ${name}`, exercises: chooseDay(day) })), notes, variant };
}
