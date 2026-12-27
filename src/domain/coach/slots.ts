import type { CoachMuscle, Gear, Zone } from './types';

/**
 * The movements a training day is made of, and which exercises can fill each one, best first.
 * Every id is from assets/exercises.json (a test checks). The reasons are in DECISIONS.md.
 */
export type Candidate = {
  id: string;
  /** What it puts load on: left out when the person wants to spare it. */
  loads: Zone[];
  /** Where it makes no sense although the equipment allows it: no bench or bar at home, or too easy for a gym. */
  notFor: Gear[];
  /** Its own rep range, when the weight cannot be chosen and the usual one does not fit. */
  reps?: [min: number, max: number];
};

export type Slot = {
  muscle: CoachMuscle;
  /** Muscles that work too: each set counts as half a set for them. */
  helps: CoachMuscle[];
  compound: boolean;
  why: string;
  candidates: Candidate[];
};

export type SlotKey =
  | 'squat' | 'lunge' | 'legExtension' | 'hinge' | 'legCurl' | 'hipThrust'
  | 'horizontalPush' | 'inclinePush' | 'fly' | 'verticalPush' | 'lateralRaise' | 'rearDelt'
  | 'horizontalPull' | 'verticalPull' | 'bicepsCurl' | 'tricepsExtension' | 'calfRaise' | 'abs';

const c = (id: string, loads: Zone[] = [], notFor: Gear[] = [], reps?: [number, number]): Candidate => ({ id, loads, notFor, reps });

/** Needs a bench or a bar, which people with dumbbells at home may not have. */
const NOT_HOME: Gear[] = ['dumbbells'];
/** Only when there is nothing heavier. */
const ONLY_BODYWEIGHT: Gear[] = ['gym', 'dumbbells'];
const NOT_GYM: Gear[] = ['gym'];

export const SLOTS: Record<SlotKey, Slot> = {
  squat: {
    muscle: 'quadriceps',
    helps: ['glutes'],
    compound: true,
    why: 'Agachamento: o movimento de base para os quadríceps e os glúteos.',
    candidates: [
      c('Barbell_Squat', ['knees', 'lower_back']),
      c('Leg_Press', ['knees']),
      c('Hack_Squat', ['knees']),
      c('Front_Barbell_Squat', ['knees', 'lower_back', 'wrists']),
      c('Dumbbell_Squat', ['knees']),
      c('Plie_Dumbbell_Squat', ['knees'], NOT_GYM),
      c('Bodyweight_Squat', ['knees'], ONLY_BODYWEIGHT, [15, 25]),
      c('Bodyweight_Walking_Lunge', ['knees'], ONLY_BODYWEIGHT),
    ],
  },
  lunge: {
    muscle: 'quadriceps',
    helps: ['glutes'],
    compound: true,
    why: 'Uma perna de cada vez: corrige diferenças entre os dois lados.',
    candidates: [
      c('Dumbbell_Lunges', ['knees']),
      c('Split_Squat_with_Dumbbells', ['knees']),
      c('Dumbbell_Rear_Lunge', ['knees']),
      c('Barbell_Walking_Lunge', ['knees', 'lower_back']),
      c('Bodyweight_Walking_Lunge', ['knees'], ONLY_BODYWEIGHT),
      c('Freehand_Jump_Squat', ['knees'], ONLY_BODYWEIGHT),
    ],
  },
  legExtension: {
    muscle: 'quadriceps',
    helps: [],
    compound: false,
    why: 'Isola os quadríceps sem cansar o resto do corpo.',
    candidates: [c('Leg_Extensions', ['knees']), c('Single-Leg_Leg_Extension', ['knees'])],
  },
  hinge: {
    muscle: 'hamstrings',
    helps: ['glutes'],
    compound: true,
    why: 'Dobradiça de anca: o movimento de base para a parte de trás das coxas.',
    candidates: [
      c('Romanian_Deadlift', ['lower_back']),
      c('Barbell_Deadlift', ['lower_back']),
      c('Stiff-Legged_Barbell_Deadlift', ['lower_back']),
      c('Stiff-Legged_Dumbbell_Deadlift', ['lower_back']),
      c('Single_Leg_Glute_Bridge', [], NOT_GYM),
    ],
  },
  legCurl: {
    muscle: 'hamstrings',
    helps: [],
    compound: false,
    why: 'Dobrar o joelho é a parte dos isquiotibiais que a dobradiça de anca não trabalha.',
    candidates: [
      c('Lying_Leg_Curls'),
      c('Seated_Leg_Curl'),
      c('Standing_Leg_Curl'),
      c('Floor_Glute-Ham_Raise', ['knees'], NOT_GYM, [4, 8]),
    ],
  },
  hipThrust: {
    muscle: 'glutes',
    helps: [],
    compound: true,
    why: 'O que mais trabalha os glúteos com pouca carga nas costas.',
    candidates: [
      c('Barbell_Hip_Thrust'),
      c('Barbell_Glute_Bridge'),
      c('Pull_Through', ['lower_back']),
      c('Butt_Lift_Bridge', [], NOT_GYM, [12, 20]),
      c('Single_Leg_Glute_Bridge', [], NOT_GYM),
    ],
  },
  horizontalPush: {
    muscle: 'chest',
    helps: ['triceps', 'shoulders'],
    compound: true,
    why: 'Empurrar na horizontal: o movimento de base para o peito.',
    candidates: [
      c('Barbell_Bench_Press_-_Medium_Grip', ['shoulders', 'wrists']),
      c('Dumbbell_Bench_Press', ['shoulders'], NOT_HOME),
      c('Leverage_Chest_Press'),
      c('Dumbbell_Bench_Press_with_Neutral_Grip', [], NOT_HOME),
      c('Dumbbell_Floor_Press', [], NOT_GYM),
      c('Pushups', ['wrists'], NOT_GYM),
      c('Push-Up_Wide', ['shoulders', 'wrists'], NOT_GYM),
    ],
  },
  inclinePush: {
    muscle: 'chest',
    helps: ['triceps', 'shoulders'],
    compound: true,
    why: 'Empurrar inclinado: a parte de cima do peito.',
    candidates: [
      c('Incline_Dumbbell_Press', ['shoulders'], NOT_HOME),
      c('Barbell_Incline_Bench_Press_-_Medium_Grip', ['shoulders', 'wrists']),
      c('Leverage_Incline_Chest_Press', ['shoulders']),
      c('Incline_Dumbbell_Bench_With_Palms_Facing_In', [], NOT_HOME),
      c('Push-Ups_With_Feet_Elevated', ['shoulders', 'wrists'], NOT_GYM),
      c('Decline_Push-Up', ['shoulders', 'wrists'], NOT_GYM),
    ],
  },
  fly: {
    muscle: 'chest',
    helps: [],
    compound: false,
    why: 'Isola o peito quando os tríceps já estão cansados.',
    candidates: [
      c('Cable_Crossover', ['shoulders']),
      c('Butterfly', ['shoulders']),
      c('Dumbbell_Flyes', ['shoulders'], NOT_HOME),
    ],
  },
  verticalPush: {
    muscle: 'shoulders',
    helps: ['triceps'],
    compound: true,
    why: 'Empurrar por cima da cabeça: o movimento de base para os ombros.',
    candidates: [
      c('Standing_Military_Press', ['shoulders', 'lower_back', 'wrists']),
      c('Seated_Dumbbell_Press', ['shoulders'], NOT_HOME),
      c('Machine_Shoulder_Military_Press', ['shoulders']),
      c('Standing_Dumbbell_Press', ['shoulders', 'lower_back']),
      c('Arnold_Dumbbell_Press', ['shoulders']),
    ],
  },
  lateralRaise: {
    muscle: 'shoulders',
    helps: [],
    compound: false,
    why: 'A parte lateral do ombro, que os exercícios de empurrar quase não trabalham.',
    candidates: [
      c('Side_Lateral_Raise', ['shoulders']),
      c('Cable_Seated_Lateral_Raise', ['shoulders']),
      c('Seated_Side_Lateral_Raise', ['shoulders']),
    ],
  },
  rearDelt: {
    muscle: 'shoulders',
    helps: [],
    compound: false,
    why: 'A parte de trás do ombro: equilibra o que se empurra com o que se puxa.',
    candidates: [c('Face_Pull'), c('Reverse_Machine_Flyes'), c('Seated_Bent-Over_Rear_Delt_Raise')],
  },
  horizontalPull: {
    muscle: 'back',
    helps: ['biceps'],
    compound: true,
    why: 'Puxar na horizontal: o movimento de base para o meio das costas.',
    candidates: [
      c('Bent_Over_Barbell_Row', ['lower_back']),
      c('Seated_Cable_Rows'),
      c('One-Arm_Dumbbell_Row'),
      c('Lying_T-Bar_Row'),
      c('Bent_Over_Two-Dumbbell_Row', ['lower_back']),
    ],
  },
  verticalPull: {
    muscle: 'back',
    helps: ['biceps'],
    compound: true,
    why: 'Puxar de cima para baixo: a largura das costas.',
    candidates: [
      c('Wide-Grip_Lat_Pulldown', ['shoulders']),
      c('V-Bar_Pulldown'),
      c('Pullups', ['shoulders'], NOT_HOME, [4, 8]),
      c('Chin-Up', ['wrists'], NOT_HOME, [4, 8]),
      c('Close-Grip_Front_Lat_Pulldown'),
    ],
  },
  bicepsCurl: {
    muscle: 'biceps',
    helps: [],
    compound: false,
    why: 'Trabalho direto para os bíceps, além do que já fazem quando puxas.',
    candidates: [
      c('EZ-Bar_Curl', ['wrists']),
      c('Dumbbell_Bicep_Curl'),
      c('Hammer_Curls'),
      c('Cable_Hammer_Curls_-_Rope_Attachment'),
      c('Barbell_Curl', ['wrists']),
    ],
  },
  tricepsExtension: {
    muscle: 'triceps',
    helps: [],
    compound: false,
    why: 'Trabalho direto para os tríceps, além do que já fazem quando empurras.',
    candidates: [
      c('Triceps_Pushdown'),
      c('Cable_Rope_Overhead_Triceps_Extension', ['shoulders']),
      c('EZ-Bar_Skullcrusher', ['wrists']),
      c('Lying_Dumbbell_Tricep_Extension'),
      c('Standing_Dumbbell_Triceps_Extension', ['shoulders']),
      c('Push-Ups_-_Close_Triceps_Position', ['wrists'], ONLY_BODYWEIGHT),
      c('Bench_Dips', ['shoulders', 'wrists'], ONLY_BODYWEIGHT),
    ],
  },
  calfRaise: {
    muscle: 'calves',
    helps: [],
    compound: false,
    why: 'Os gémeos quase não trabalham nos outros exercícios de pernas.',
    candidates: [
      c('Standing_Calf_Raises'),
      c('Seated_Calf_Raise'),
      c('Calf_Press_On_The_Leg_Press_Machine'),
      c('Standing_Dumbbell_Calf_Raise'),
    ],
  },
  abs: {
    muscle: 'abdominals',
    helps: [],
    compound: false,
    why: 'Um tronco forte segura melhor o peso nos agachamentos e nas remadas.',
    candidates: [
      c('Cable_Crunch', ['lower_back']),
      c('Reverse_Crunch'),
      c('Hanging_Leg_Raise', ['shoulders'], NOT_HOME),
      c('Crunches'),
      c('Dead_Bug'),
    ],
  },
};

/** The slots of each kind of day, the most important first. A plan uses as many as its sets and minutes need. */
const FULL_A: SlotKey[] = ['squat', 'horizontalPush', 'horizontalPull', 'hinge', 'verticalPush', 'inclinePush', 'verticalPull', 'lunge', 'hipThrust', 'legCurl', 'fly', 'lateralRaise', 'rearDelt', 'tricepsExtension', 'bicepsCurl', 'abs', 'calfRaise', 'legExtension'];
const FULL_B: SlotKey[] = ['hinge', 'inclinePush', 'verticalPull', 'squat', 'verticalPush', 'horizontalPush', 'horizontalPull', 'lunge', 'hipThrust', 'legCurl', 'fly', 'lateralRaise', 'rearDelt', 'bicepsCurl', 'tricepsExtension', 'calfRaise', 'abs', 'legExtension'];
const UPPER_A: SlotKey[] = ['horizontalPush', 'horizontalPull', 'verticalPush', 'verticalPull', 'inclinePush', 'lateralRaise', 'rearDelt', 'fly', 'tricepsExtension', 'bicepsCurl'];
const UPPER_B: SlotKey[] = ['inclinePush', 'verticalPull', 'horizontalPull', 'horizontalPush', 'lateralRaise', 'verticalPush', 'rearDelt', 'fly', 'bicepsCurl', 'tricepsExtension'];
const LOWER_A: SlotKey[] = ['squat', 'hinge', 'lunge', 'hipThrust', 'legCurl', 'legExtension', 'calfRaise', 'abs'];
const LOWER_B: SlotKey[] = ['hinge', 'squat', 'hipThrust', 'lunge', 'legCurl', 'legExtension', 'calfRaise', 'abs'];
const PUSH_A: SlotKey[] = ['horizontalPush', 'verticalPush', 'inclinePush', 'lateralRaise', 'fly', 'tricepsExtension'];
const PUSH_B: SlotKey[] = ['inclinePush', 'horizontalPush', 'lateralRaise', 'verticalPush', 'fly', 'tricepsExtension'];
const PULL_A: SlotKey[] = ['horizontalPull', 'verticalPull', 'rearDelt', 'bicepsCurl'];
const PULL_B: SlotKey[] = ['verticalPull', 'horizontalPull', 'rearDelt', 'bicepsCurl'];

type WeekDay = [name: string, slots: SlotKey[]];

/** The week for each number of training days. Every main muscle comes up at least twice. */
export const WEEKS: Record<number, WeekDay[]> = {
  2: [['Corpo inteiro', FULL_A], ['Corpo inteiro', FULL_B]],
  3: [['Corpo inteiro', FULL_A], ['Corpo inteiro', FULL_B], ['Corpo inteiro', FULL_A]],
  4: [['Superior', UPPER_A], ['Inferior', LOWER_A], ['Superior', UPPER_B], ['Inferior', LOWER_B]],
  5: [['Superior', UPPER_A], ['Inferior', LOWER_A], ['Empurrar', PUSH_B], ['Puxar', PULL_B], ['Pernas', LOWER_B]],
  6: [['Empurrar', PUSH_A], ['Puxar', PULL_A], ['Pernas', LOWER_A], ['Empurrar', PUSH_B], ['Puxar', PULL_B], ['Pernas', LOWER_B]],
};
