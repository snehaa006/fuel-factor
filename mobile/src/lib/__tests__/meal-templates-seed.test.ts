import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../../..');
const raw = (p: string) => readFileSync(resolve(root, p), 'utf8');
const unquote = (s: string) => s.replace(/''/g, "'");

const migration = raw('supabase/migrations/20261202000001_meal_templates.sql');
const seed = raw('supabase/seed/0024_meal_templates.sql');
const lessons: Record<string, string> = {
  'week-1-slides': unquote(raw('supabase/seed/0006_week1_lessons.sql')),
  'week-3-slides': unquote(raw('supabase/seed/0013_week3_lessons.sql')),
  'week-4-slides': unquote(raw('supabase/seed/0014_week4_lessons.sql')),
};

const text = "'((?:[^']|'')*)'";
const maybe = `(?:${text}|NULL)`;
const templates = [
  ...seed.matchAll(new RegExp(`\\('([a-z_]+)', (\\d), ${text}, ${text}, ${text}, ${text}, '([a-z0-9-]+)'\\)`, 'g')),
].map((m) => ({ code: m[1], title: unquote(m[3]), titleId: unquote(m[4]), source: m[7] }));
const steps = [
  ...seed.matchAll(
    new RegExp(`\\('([a-z_]+)', (\\d),\\s*${maybe}, ${maybe},\\s*${maybe}, ${maybe},\\s*${text},\\s*${text}\\)`, 'g')
  ),
].map((m) => ({
  code: m[1],
  position: Number(m[2]),
  timeLabel: m[3] === undefined ? null : unquote(m[3]),
  heading: m[5] === undefined ? null : unquote(m[5]),
  detail: unquote(m[7]),
  detailId: unquote(m[8]),
}));

describe('the meal templates', () => {
  it('are the four general templates, in order, none of them for one athlete', () => {
    expect(templates.map((t) => t.code)).toEqual(['game_day', 'around_training', 'protein_day', 'before_bed']);
    expect(code(migration)).not.toMatch(/participant/);
  });

  it('carry the programme’s own words wherever they come from the slides', () => {
    const changed = steps.flatMap((s) => {
      const source = templates.find((t) => t.code === s.code)!.source;
      const lesson = lessons[source];
      if (!lesson) return []; // the week 4 guide is not in the repository
      return [s.timeLabel, s.heading, s.detail]
        .filter((part): part is string => part !== null && !lesson.includes(part))
        .map((part) => `${s.code}/${s.position}: ${part.slice(0, 40)}`);
    });
    expect(changed).toEqual([]);
  });

  it('give the game-day plan all five of the slide’s steps', () => {
    expect(steps.filter((s) => s.code === 'game_day').map((s) => s.timeLabel)).toEqual([
      'NIGHT BEFORE', 'MORNING', '1 HR BEFORE', 'DURING', 'WITHIN 30 MIN',
    ]);
  });

  it('say every step in Bahasa too', () => {
    expect(steps).toHaveLength(15);
    for (const s of steps) {
      expect(s.detailId.trim()).not.toBe('');
      expect(s.detailId).not.toBe(s.detail);
    }
    for (const t of templates) expect(t.titleId).not.toBe(t.title);
  });

  it('are content anyone signed in can read and no phone can write', () => {
    expect(migration).toMatch(/enable row level security/);
    expect(code(migration)).not.toMatch(/for (insert|update|delete|all)/);
  });
});

function code(sql: string) {
  return sql.replace(/--.*$/gm, '');
}
