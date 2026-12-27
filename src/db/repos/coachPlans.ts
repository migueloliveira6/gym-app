import type { CoachPlan } from '@/domain/coach/types';

import type { Db } from '../Db';

/** The plans of the Treinador, kept whole as JSON so that old ones read as they were made. */

type PlanRow = {
  id: string;
  created_at: string;
  inputs_json: string;
  plan_json: string;
  targets_json: string;
  engine_version: number;
};

const toPlan = (r: PlanRow): CoachPlan => ({
  id: r.id,
  createdAt: r.created_at,
  engineVersion: r.engine_version,
  inputs: JSON.parse(r.inputs_json),
  ...JSON.parse(r.plan_json), // training and nutrition
  targets: JSON.parse(r.targets_json),
});

/** Adds the plan, or replaces the one with the same id. */
export async function saveCoachPlan(db: Db, plan: CoachPlan): Promise<void> {
  const { id, createdAt, engineVersion, inputs, training, nutrition, targets } = plan;
  await db.run(
    `INSERT INTO coach_plans (id, created_at, inputs_json, plan_json, targets_json, engine_version) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET inputs_json = excluded.inputs_json, plan_json = excluded.plan_json,
       targets_json = excluded.targets_json, engine_version = excluded.engine_version`,
    [id, createdAt, JSON.stringify(inputs), JSON.stringify({ training, nutrition }), JSON.stringify(targets), engineVersion],
  );
}

/** Newest first. */
export async function listCoachPlans(db: Db): Promise<CoachPlan[]> {
  return (await db.all<PlanRow>('SELECT * FROM coach_plans ORDER BY created_at DESC')).map(toPlan);
}

/** The plan being followed: the newest one, or null. */
export async function latestCoachPlan(db: Db): Promise<CoachPlan | null> {
  const row = await db.get<PlanRow>('SELECT * FROM coach_plans ORDER BY created_at DESC LIMIT 1');
  return row ? toPlan(row) : null;
}

/** Deletes one plan (the caller confirms first). Its routines stay. */
export async function deleteCoachPlan(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM coach_plans WHERE id = ?', [id]);
}
