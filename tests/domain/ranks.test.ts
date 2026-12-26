import { kgForScore, levelOf, liftScore, MAX_STEP, nextThresholdKg, overallScore, scoreFor, scoreOfStep, STEP_NAMES, stepOf } from '@/domain/ranks';
import { STANDARDS, type RankedKey, type Sex } from '@/domain/standards';

describe('liftScore (bench, male, bodyweight 80)', () => {
  test.each([
    [100, 3], // ratio 1.25 = gold threshold
    [80, 2.5], // ratio 1.0, halfway between silver (0.75) and gold (1.25)
    [20, 0.5], // ratio 0.25, half of bronze (0.5)
    [200, 5], // ratio 2.5, above diamond (2.0)
  ])('e1RM %p gives score %p', (e1rm, score) => {
    expect(liftScore('bench', 'male', e1rm, 80)).toBeCloseTo(score, 10);
  });

  test('no e1RM strength gives score 0', () => {
    expect(liftScore('bench', 'male', 0, 80)).toBe(0);
  });

  test('uses the female table for sex female', () => {
    // female bench gold threshold is 0.75 x bodyweight
    expect(liftScore('bench', 'female', 60, 80)).toBeCloseTo(3, 10);
  });

  test.each([0, -70, Number.NaN])('bodyweight %p throws RangeError', (bw) => {
    expect(() => liftScore('bench', 'male', 100, bw)).toThrow(RangeError);
  });
});

describe('levelOf', () => {
  test('2.5 is Prata, halfway to the next level', () => {
    expect(levelOf(2.5)).toEqual({ level: 2, name: 'Prata', progress: 0.5 });
  });

  test('0.5 is Sem rank, halfway to Bronze', () => {
    expect(levelOf(0.5)).toEqual({ level: 0, name: 'Sem rank', progress: 0.5 });
  });

  test('5 is Diamante with full progress', () => {
    expect(levelOf(5)).toEqual({ level: 5, name: 'Diamante', progress: 1 });
  });

  test('each whole score names its level', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => levelOf(s).name)).toEqual([
      'Sem rank',
      'Bronze',
      'Prata',
      'Ouro',
      'Platina',
      'Diamante',
    ]);
  });
});

describe('stepOf: three divisions in each level', () => {
  test.each([
    [0, 0, 'Sem rank', 0],
    [0.5, 0, 'Sem rank', 0.5],
    [1, 1, 'Bronze I', 0],
    [1.5, 2, 'Bronze II', 0.5],
    [2.5, 5, 'Prata II', 0.5],
    [4.99, 12, 'Platina III', 0.97],
    [5, 13, 'Diamante', 1],
  ])('score %p is step %p, %s', (score, step, name, progress) => {
    const result = stepOf(score);
    expect(result).toMatchObject({ step, name, level: levelOf(score).level });
    expect(result.progress).toBeCloseTo(progress, 5);
  });

  test('every step starts at its own score', () => {
    expect(STEP_NAMES).toHaveLength(MAX_STEP + 1);
    STEP_NAMES.forEach((name, step) => expect(stepOf(scoreOfStep(step))).toMatchObject({ step, name }));
  });
});

describe('kgForScore', () => {
  test('bench, male, 80 kg: Prata III starts at 86.7 kg', () => {
    // two thirds of the way from 0.75 to 1.25: 1.08333 × 80 = 86.67
    expect(kgForScore(STANDARDS.male.bench, scoreOfStep(6), 80)).toBe(86.7);
  });

  test('lifting the kilos shown always reaches the step, and 0.1 kg less never does', () => {
    const wrong: string[] = [];
    for (const table of Object.values(STANDARDS)) {
      for (const [key, row] of Object.entries(table)) {
        for (let bodyweight = 50; bodyweight <= 120; bodyweight += 0.7) {
          for (let step = 1; step <= MAX_STEP; step++) {
            const kg = kgForScore(row, scoreOfStep(step), bodyweight);
            const reached = stepOf(scoreFor(row, kg, bodyweight)).step;
            const before = stepOf(scoreFor(row, Math.round((kg - 0.1) * 10) / 10, bodyweight)).step;
            if (reached < step || before >= step) wrong.push(`${key} ${bodyweight} ${STEP_NAMES[step]}: ${kg}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('overallScore', () => {
  test('is the mean of the scores', () => {
    expect(overallScore([3, 2])).toBe(2.5);
  });

  test('is 0 with no scores', () => {
    expect(overallScore([])).toBe(0);
  });
});

describe('nextThresholdKg (bench, male, bodyweight 80)', () => {
  test('from silver, the gold line is 100 kg', () => {
    expect(nextThresholdKg('bench', 'male', 80, 80)).toBe(100);
  });

  test('from no rank, the bronze line is 40 kg', () => {
    expect(nextThresholdKg('bench', 'male', 20, 80)).toBe(40);
  });

  test('at the top level there is no next line', () => {
    expect(nextThresholdKg('bench', 'male', 200, 80)).toBeNull();
  });

  test('rounds up to 0.1 kg so reaching it really levels up', () => {
    // ohp male bronze is 0.35 x 82.5 = 28.875 kg
    const kg = nextThresholdKg('ohp', 'male', 10, 82.5);
    expect(kg).toBe(28.9);
    expect(levelOf(liftScore('ohp', 'male', kg as number, 82.5)).level).toBe(1);
  });

  test('ignores floating-point noise when rounding up', () => {
    // 0.35 x 80 is 28.000000000000004 in floating point
    expect(nextThresholdKg('ohp', 'male', 10, 80)).toBe(28);
  });
});

describe('STANDARDS', () => {
  const rows = (Object.keys(STANDARDS) as Sex[]).flatMap((sex) =>
    (Object.keys(STANDARDS[sex]) as RankedKey[]).map((key) => [sex, key, STANDARDS[sex][key]] as const),
  );

  test('has the five lifts for both tables', () => {
    expect(rows).toHaveLength(10);
  });

  test.each(rows)('%s %s is strictly increasing', (_sex, _key, row) => {
    for (let i = 1; i < row.length; i++) expect(row[i]).toBeGreaterThan(row[i - 1]);
  });
});
