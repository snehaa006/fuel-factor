import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Constants } from '@/lib/database.types';
import { DEMO_LESSON_CARDS, DEMO_LESSON_CARDS_WEEK2, DEMO_RULES } from '@/lib/__fixtures__/today';

const root = resolve(__dirname, '../../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const researchSql = read('supabase/migrations/20261031000001_research_tables.sql');

/** The column names declared for one table in the research migration. */
function columnsOf(table: string): string[] {
  const start = researchSql.indexOf(`create table public.${table} (`);
  const body = researchSql.slice(start, researchSql.indexOf('\n);', start));
  return body
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /^[a-z_]+\s/.test(line))
    .map((line) => line.split(/\s/)[0])
    .filter((name) => !['unique', 'check', 'primary', 'foreign', 'constraint'].includes(name));
}

describe('research tier mirrors the tracker', () => {
  it('daily_logs carries the DAILY LOG sheet columns, in sheet order', () => {
    // Columns 1-22 of the sheet. id and the timestamps are bookkeeping.
    expect(columnsOf('daily_logs').filter((c) => !['id', 'created_at', 'updated_at'].includes(c)))
      .toEqual([
        'participant_id', 'log_date', 'day_type',
        'breakfast', 'pre_training', 'lunch', 'post_training', 'dinner', 'evening_snack',
        'fruit_servings', 'veg_servings', 'protein_sources', 'carb_portions',
        'fluid_ml', 'urine_colour',
        'energy_am', 'energy_training', 'recovery', 'mood', 'concentration',
        'dq_score', 'notes',
      ]);
  });

  it('recalls carries the RECALL sheet columns', () => {
    expect(columnsOf('recalls').filter((c) => !['id', 'created_at', 'updated_at'].includes(c)))
      .toEqual([
        'participant_id', 'day_number', 'recall_date', 'day_type', 'sleep_hours',
        'breakfast', 'lunch', 'dinner', 'activities', 'supplements', 'notes',
        'fluid_ml', 'est_calories', 'energy', 'recovery', 'urine_colour',
      ]);
  });

  it('participants carries the PARTICIPANTS sheet columns', () => {
    expect(columnsOf('participants').filter((c) => !['id', 'created_at', 'updated_at'].includes(c)))
      .toEqual([
        'participant_code', 'name', 'sport', 'age_band', 'height_cm', 'weight_kg',
        'waist_cm', 'muac_cm', 'calf_cm', 'consent_signed', 'parent_contact', 'notes',
      ]);
  });

  it('keeps app-only concepts out of the research tier', () => {
    // teams, streaks, challenges and photos belong to the app tier, so nothing
    // they introduce can reach the CSV export.
    const offenders = ['team', 'streak', 'challenge', 'photo_', 'position', 'badge']
      .filter((word) => researchSql.toLowerCase().includes(word));
    expect(offenders).toEqual([]);
  });

  it('day_type holds the three values their sheet uses', () => {
    // The tracker's Day Type column: Training, Match, Rest.
    expect(Constants.public.Enums.day_type).toEqual(['training', 'match', 'rest']);
  });

  it('meal_slot matches the six slots the sheet uses, in order', () => {
    expect(Constants.public.Enums.meal_slot).toEqual([
      'breakfast', 'pre_training', 'lunch', 'post_training', 'dinner', 'evening_snack',
    ]);
  });
});

describe('nutrition values are never invented', () => {
  const foodSeed = read('supabase/seed/0001_week1_foods.sql');

  it('sets no protein or fat anywhere, because the deck gives neither', () => {
    expect(foodSeed).not.toMatch(/protein_g\s*,/);
    expect(foodSeed).not.toMatch(/fat_g\s*,/);
  });

  /** The carbohydrate field of one food's portion row in the seed. */
  function seededCarbs(name: string): string {
    const portions = foodSeed.slice(foodSeed.indexOf('join (values'));
    const line = portions.split('\n').find((l) => l.trimStart().startsWith(`('${name}',`));
    if (!line) throw new Error(`no portion row seeded for ${name}`);
    // ('name', 'label', grams, kcal, carbs, note
    return line.trim().replace(/^\(/, '').split(',')[4].trim();
  }

  it('gives carbohydrate to the seven foods the deck puts a number against', () => {
    for (const name of ['Nasi putih', 'Nasi merah', 'Ubi jalar', 'Pisang', 'Oat', 'Roti gandum', 'Singkong rebus']) {
      expect(`${name}: ${seededCarbs(name)}`).toMatch(/: [\d.]+$/);
    }
  });

  it('leaves carbohydrate null wherever the deck gives no figure', () => {
    // Pepaya / mangga is listed with a 70-100 kcal range and no carb figure, and
    // the seven lower-priority foods carry guidance but no numbers at all.
    for (const name of ['Pepaya / mangga', 'Mie instan', 'Roti putih', 'Teh botol / Pocari',
                        'Keripik', 'Bubur', 'Nasi goreng', 'Kue']) {
      expect(`${name}: ${seededCarbs(name)}`).toBe(`${name}: null`);
    }
  });

  it('records the deck’s two registers and no third', () => {
    const registers = [...foodSeed.matchAll(/'(eat_daily|not_the_priority)'/g)].map((m) => m[1]);
    expect(new Set(registers)).toEqual(new Set(['eat_daily', 'not_the_priority']));
    expect(registers.filter((r) => r === 'eat_daily')).toHaveLength(8);
  });

  it('ships no advice rule as reviewed', () => {
    // reviewed_by stays null until the dietitian signs a rule off, so it must
    // not appear in the insert's column list.
    const programmeSeed = read('supabase/seed/0002_week1_programme.sql');
    const columns = /insert into public\.advice_rules \(([^)]*)\)/.exec(programmeSeed)?.[1] ?? '';
    expect(columns).not.toContain('reviewed_by');
  });

  it('seeds only week 1, because weeks 2 to 4 have not been written', () => {
    const programmeSeed = read('supabase/seed/0002_week1_programme.sql');
    const weeks = [...programmeSeed.matchAll(/values \((\d), '/g)].map((m) => m[1]);
    expect(weeks).toEqual(['1']);
  });
});

describe('the challenge photo stays private', () => {
  const photoSql = read('supabase/migrations/20261031000008_challenge_photos.sql');

  it('creates the bucket private', () => {
    // These are photos of 14 to 16 year olds. A public bucket would make
    // every one of them readable by URL to anyone who guessed the path.
    const row = /insert into storage\.buckets[\s\S]*?;/.exec(photoSql)?.[0] ?? '';
    expect(row).toMatch(/\bfalse\b/);
    expect(row).not.toMatch(/\btrue\b/);
  });

  it('limits what can be uploaded to images', () => {
    expect(photoSql).toContain("'image/jpeg'");
    expect(photoSql).not.toMatch(/application\//);
  });

  it('scopes every policy to the athlete’s own folder', () => {
    const policies = [...photoSql.matchAll(/create policy "([^"]+)"[\s\S]*?;/g)];
    expect(policies.length).toBeGreaterThanOrEqual(4);
    for (const [body, name] of policies) {
      expect(`${name}: scoped`).toBe(
        body.includes('current_participant_id') ? `${name}: scoped` : `${name}: UNSCOPED`
      );
      expect(body).toContain("bucket_id = 'challenge-photos'");
    }
  });

  it('grants a coach no access to the images', () => {
    // A coach can read the completion tick, which is a log entry. The
    // picture is not one, nobody asked for it, and a photo of a minor cannot
    // be un-shared once it has been.
    expect(photoSql).not.toContain('coaches_participant');
    expect(photoSql).not.toContain('can_see_participant');
  });
});

describe('the leaderboard ranks nobody on their body', () => {
  const boardSql = read('supabase/migrations/20261031000009_team_leaderboard.sql');

  /**
   * The migration with its comment lines dropped.
   *
   * The comments explain at length which columns are deliberately absent and
   * why, so a check for an absent column has to read the SQL rather than the
   * prose about it.
   */
  const boardCode = boardSql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  /** The columns the function declares it returns. */
  function returnedColumns(): string[] {
    const body = /returns table \(([\s\S]*?)\n\)/.exec(boardSql)?.[1] ?? '';
    return body
      .split('\n')
      .map((line) => line.trim().split(/\s/)[0])
      .filter((name) => /^[a-z_]+$/.test(name));
  }

  it('returns a name, a day count and two booleans, and nothing else', () => {
    // The return type is where the brief's rule is enforced. A body metric
    // cannot be ranked on if it never leaves the database, and widening this
    // list is the only way it could.
    expect(returnedColumns()).toEqual([
      'participant_code',
      'name',
      'days_logged',
      'logged_today',
      'is_me',
    ]);
  });

  it('never reads a measurement of an athlete', () => {
    // These are 14 to 16 year olds. A board sorted by weight or waist is a
    // safeguarding failure and would sink the pitch with any school.
    for (const column of ['weight_kg', 'height_cm', 'waist_cm', 'muac_cm', 'calf_cm']) {
      expect(`${column}: absent`).toBe(
        boardCode.includes(column) ? `${column}: PRESENT` : `${column}: absent`
      );
    }
  });

  it('ranks on nothing the programme has not defined', () => {
    // dq_score is the brief's other permitted axis and has no formula yet.
    // Ranking minors against each other on a scale the app invented would be
    // worse than ranking them on nothing.
    expect(boardCode).not.toContain('dq_score');
  });

  it('is scoped to the caller’s own team', () => {
    // Security definer bypasses row level security, so the scoping is this
    // function's own job. It answers about the caller's participant row and
    // the team that row belongs to, never about a team the client named.
    expect(boardCode).toContain('private.current_participant_id()');
    expect(boardCode).toMatch(/my_team/);
    // No join code argument: a device cannot ask for a squad it has not
    // claimed into, the way team_roster deliberately can.
    expect(boardCode).not.toContain('p_join_code');
  });

  it('gives anon no access to it', () => {
    expect(boardSql).toMatch(/revoke all on function public\.team_leaderboard[^\n]*from public, anon/);
    expect(boardSql).toMatch(/grant execute on function public\.team_leaderboard[^\n]*to authenticated/);
  });

  it('adds nothing to the research tier', () => {
    // The leaderboard is app tier. It reads daily_logs and writes nothing,
    // and introduces no column the CSV export could pick up.
    expect(boardCode).not.toMatch(/alter table public\.(participants|daily_logs|recalls|assessments)/);
    expect(boardCode).not.toMatch(/\binsert into\b|\bupdate\b|\bdelete from\b/i);
  });
});

describe('the Learn section carries the deck and nothing else', () => {
  const lessonSeed = read('supabase/seed/0006_week1_lessons.sql');

  it('seeds lesson cards for week 1 only', () => {
    // Weeks 2 to 4 are locked because they have no rows. A row here for week
    // 2 would unlock a week nobody has written.
    const weeks = [...lessonSeed.matchAll(/values \((\d), \d+, '/g)].map((m) => m[1]);
    expect(weeks.length).toBeGreaterThan(0);
    expect(new Set(weeks)).toEqual(new Set(['1']));
  });

  it('attributes every card to the deck', () => {
    const cards = [...lessonSeed.matchAll(/insert into public\.lesson_cards \(([^)]*)\)/g)];
    expect(cards.length).toBeGreaterThan(0);
    for (const [, columns] of cards) {
      expect(columns).toContain('source');
    }
    // 'week-1-deck' is the only provenance any card claims.
    const sources = [...lessonSeed.matchAll(/'(week-1-deck|tkpi|sofia)'/g)].map((m) => m[1]);
    expect(new Set(sources)).toEqual(new Set(['week-1-deck']));
  });

  it('copies the deck’s own carbohydrate bands, including the game day it gives', () => {
    // The deck prints a game-day band, so the Learn page shows it, and match
    // is now a Day Type of its own.
    expect(lessonSeed).toContain('5–7g per kg body weight');
    expect(lessonSeed).toContain('3–4g per kg body weight');
    expect(lessonSeed).toContain('6–8g per kg');
    expect(Constants.public.Enums.day_type).toEqual(['training', 'match', 'rest']);
  });

  it('keeps the demo fixture in step with the seed', () => {
    // The Learn screen is developed against DEMO_LESSON_CARDS because the
    // project still has anonymous sign-ins off. A fixture that has drifted
    // from the database is worse than no fixture, so the kinds and their
    // order have to match the seed's.
    const seeded = [...lessonSeed.matchAll(/values \(1, \d+, '([a-z_]+)'/g)].map((m) => m[1]);
    expect(DEMO_LESSON_CARDS.map((c) => c.kind)).toEqual(seeded);
  });

  it('keeps the food table out of the lesson rows', () => {
    // The deck's Jakarta food table is the food database. Copying its figures
    // here would make a second place for a carbohydrate number to be wrong.
    expect(lessonSeed).not.toMatch(/carbs_g/);
    expect(lessonSeed).toContain("'foods'");
  });
});

describe('week 2 carries its deck and nothing else', () => {
  const programme = read('supabase/seed/0010_week2_programme.sql');
  const foods = read('supabase/seed/0011_week2_foods.sql');
  const lessons = read('supabase/seed/0012_week2_lessons.sql');
  /** The SQL with its comments taken out, so only what is inserted is checked. */
  const body = (sql: string) => sql.replace(/^\s*--.*$/gm, '');

  it('seeds the week 2 challenge and nothing for weeks 3 or 4', () => {
    expect(programme).toContain(
      "values (2, 'Protein + Micronutrients', 'Add one protein source to every meal')"
    );
    const weeks = [...lessons.matchAll(/values \((\d), \d+, '/g)].map((m) => m[1]);
    expect(new Set(weeks)).toEqual(new Set(['2']));
  });

  it('attributes every card, food and rule to the week 2 deck', () => {
    for (const sql of [programme, foods, lessons]) {
      const sources = [...body(sql).matchAll(/'(week-\d-deck|tkpi|sofia)'/g)].map((m) => m[1]);
      expect(new Set(sources)).toEqual(new Set(['week-2-deck']));
    }
  });

  it('names no athlete, although the deck does', () => {
    // The deck names four of the squad, with one's calories and another's
    // protein. Learn is the whole team's, so none of it is copied across.
    for (const sql of [programme, foods, lessons].map(body)) {
      expect(sql).not.toMatch(/Theo|Nathan|Jeongho|Jacob|Joel|Budi/);
    }
    for (const card of DEMO_LESSON_CARDS_WEEK2) {
      expect(JSON.stringify(card)).not.toMatch(/Theo|Nathan|Jeongho|Jacob/);
    }
  });

  it('ships no week 2 rule as reviewed', () => {
    const columns = /insert into public\.advice_rules \(([^)]*)\)/.exec(programme)?.[1] ?? '';
    expect(columns).not.toContain('reviewed_by');
  });

  it('keeps the demo rules in step with the seeded sentences', () => {
    for (const code of ['no_protein_breakfast', 'no_protein_in_meal', 'protein_piled_at_dinner', 'post_training_no_protein']) {
      const rule = DEMO_RULES.find((r) => r.code === code);
      expect(rule).toBeDefined();
      expect(programme.replace(/''/g, "'")).toContain(rule!.message_en);
    }
  });

  it('gives week 2 foods protein and nothing else, because that is all the deck gives', () => {
    const columns = /insert into public\.food_portions \(([^)]*)\)/.exec(foods)?.[1] ?? '';
    expect(columns).toContain('protein_g');
    expect(body(foods)).toMatch(/select f\.id, p\.label, p\.grams, null, null, p\.protein_g/);
  });

  it('keeps the demo fixture in step with the seed', () => {
    const seeded = [...lessons.matchAll(/values \(2, \d+, '([a-z_]+)'/g)].map((m) => m[1]);
    expect(DEMO_LESSON_CARDS_WEEK2.map((c) => c.kind)).toEqual(seeded);
  });

  it('draws every card with a kind the screen already knows', () => {
    const allowed = /kind\s+text not null check \(kind in \(([^)]*)\)/s.exec(
      read('supabase/migrations/20261031000007_lesson_cards.sql')
    )?.[1];
    const seeded = [...lessons.matchAll(/values \(2, \d+, '([a-z_]+)'/g)].map((m) => m[1]);
    for (const kind of seeded) expect(allowed).toContain(`'${kind}'`);
  });
});

describe('the week 3 and 4 advice carries the decks’ words and nothing else', () => {
  const advice = read('supabase/seed/0015_week3_week4_advice.sql');
  const decks: Record<string, string> = {
    'week-3-deck': read('supabase/seed/0013_week3_lessons.sql').replace(/''/g, "'"),
    'week-4-slides': read('supabase/seed/0014_week4_lessons.sql').replace(/''/g, "'"),
  };
  const str = "'((?:[^']|'')*)'";
  const rows = [
    ...advice.matchAll(new RegExp(`\\('([a-z_]+)', '([a-z]+)',\\s*${str},\\s*${str},\\s*'([a-z0-9-]+)', (\\d)\\)`, 'g')),
  ].map((m) => ({
    code: m[1],
    domain: m[2],
    trigger: m[3].replace(/''/g, "'"),
    message: m[4].replace(/''/g, "'"),
    source: m[5],
    severity: Number(m[6]),
  }));

  it('seeds the three rules', () => {
    expect(rows.map((r) => r.code)).toEqual([
      'no_presleep_snack_training_night',
      'urine_three_or_four',
      'top_up_snack_hour_before',
    ]);
  });

  it('copies every sentence from its own week’s seeded deck', () => {
    // A sentence may lose a list marker and gain a capital letter; it may not
    // gain a word. Each one is found in the deck its source names.
    for (const rule of rows) {
      const deck = decks[rule.source];
      expect(deck).toBeDefined();
      for (const sentence of rule.message.split(/(?<=\.)\s+/)) {
        const piece = sentence.replace(/\.$/, '');
        const lowered = piece[0].toLowerCase() + piece.slice(1);
        expect(`${rule.code}: ${deck.includes(piece) || deck.includes(lowered)}`).toBe(`${rule.code}: true`);
      }
    }
  });

  it('ships no rule as reviewed', () => {
    const columns = /insert into public\.advice_rules \(([^)]*)\)/.exec(advice)?.[1] ?? '';
    expect(columns).not.toContain('reviewed_by');
  });

  it('claims to check nothing the log does not record', () => {
    // Water on waking is part of week 4's protocol and the check-in keeps a
    // day's total, not when it was drunk.
    for (const rule of rows) expect(rule.trigger).not.toMatch(/wak/i);
  });

  it('keeps the demo rules in step with the seed', () => {
    for (const rule of rows) {
      const demo = DEMO_RULES.find((r) => r.code === rule.code);
      expect(demo).toMatchObject({
        domain: rule.domain,
        message_en: rule.message,
        source: rule.source,
        severity: rule.severity,
        reviewed_by: null,
      });
    }
  });

  it('names no athlete', () => {
    expect(advice).not.toMatch(/Theo|Nathan|Jeongho|Jacob|Joel|Budi/);
  });
});

describe('the rocket race counts what was finished, never food or bodies', () => {
  const fuelSql = read('supabase/migrations/20261204000002_team_fuel.sql');
  const fuelCode = fuelSql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  function returnedColumns(): string[] {
    const body = /returns table \(([\s\S]*?)\n\)/.exec(fuelSql)?.[1] ?? '';
    return body
      .split('\n')
      .map((line) => line.trim().split(/\s/)[0])
      .filter((name) => /^[a-z_]+$/.test(name));
  }

  it('returns a first name and three counts, and nothing else', () => {
    expect(returnedColumns()).toEqual(['participant_code', 'name', 'weeks', 'goals', 'reflected', 'is_me']);
  });

  it('reads only the three things that fuel a rocket', () => {
    const tables = [...fuelCode.matchAll(/from public\.([a-z_]+)/g)].map((m) => m[1]);
    expect([...new Set(tables)].sort()).toEqual([
      'challenge_completions',
      'participant_profiles',
      'programme_reflections',
      'weekly_logs',
    ]);
    for (const column of ['weight_kg', 'height_cm', 'waist_cm', 'muac_cm', 'calf_cm', 'kcal', 'log_items']) {
      expect(`${column}: absent`).toBe(fuelCode.includes(column) ? `${column}: PRESENT` : `${column}: absent`);
    }
  });

  it('counts no answer an athlete wrote, only that it is in', () => {
    // The check-in and reflection answers are research data a teammate must
    // never see; the race needs to know they exist and nothing more.
    expect(fuelCode).toMatch(/count\(distinct wl\.week\)/);
    expect(fuelCode).toMatch(/exists \(select 1 from public\.programme_reflections/);
    expect(fuelCode).not.toMatch(/wl\.(?!week\b|participant_id\b)[a-z_]+/);
    expect(fuelCode).not.toMatch(/pr\.(?!participant_id\b)[a-z_]+/);
  });

  it('is scoped to the caller’s own team and leaves out withdrawn consent', () => {
    expect(fuelCode).toContain('private.current_participant_id()');
    expect(fuelCode).toMatch(/my_team/);
    expect(fuelCode).toContain('not private.consent_withdrawn(p.id)');
    expect(fuelCode).not.toContain('p_join_code');
  });

  it('counts a challenge only on or before the caller’s today', () => {
    expect(fuelCode).toMatch(/cc\.completed_on <= coalesce\(p_today, current_date\)/);
  });

  it('gives anon no access to it', () => {
    expect(fuelSql).toMatch(/revoke all on function public\.team_fuel\(date\) from public, anon/);
    expect(fuelSql).toMatch(/grant execute on function public\.team_fuel\(date\) to authenticated/);
    expect(fuelCode).toMatch(/security definer\s+set search_path = ''/);
  });

  it('writes nothing', () => {
    expect(fuelCode).not.toMatch(/\binsert into\b|\bupdate\b|\bdelete from\b|\balter table\b/i);
  });
});

describe('the food composition is TKPI 2017 and named USDA records, and invents nothing', () => {
  const compositionSql = read('supabase/migrations/20261205000001_food_composition.sql');
  const compositionCode = compositionSql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  const seed = read('supabase/seed/0026_food_composition.sql');

  /** A CSV file as rows keyed on its header: quoted fields, doubled quotes. */
  function csv(path: string): Record<string, string>[] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    const text = read(path);
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
    if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
    const [header, ...body] = rows;
    return body.map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])));
  }

  const tkpi = csv('supabase/data/tkpi-2017.csv');
  const byCode = new Map(tkpi.map((food) => [food.code, food]));

  it('carries every food in the book, once each, under its own code', () => {
    // TKPI 2017 lists 1,146 foods: a group letter, R (raw) or P (processed),
    // and three digits.
    expect(tkpi).toHaveLength(1146);
    expect(byCode.size).toBe(1146);
    for (const food of tkpi) expect(food.code).toMatch(/^[A-Q][RP]\d{3}$/);
    expect(byCode.get('DR008')?.name).toBe('Bayam, segar');
    expect(byCode.get('DR008')?.iron_mg).toBe('3.5');
  });

  it('withholds a value no food can have rather than adding it into a day', () => {
    // Copper entered in micrograms (100-300 "mg" in fruit), a thiamin of 200 mg.
    const limits: Record<string, number> = {
      ash_g: 60, potassium_mg: 6000, copper_mg: 15, zinc_mg: 20,
      thiamin_mg: 10, riboflavin_mg: 10, niacin_mg: 60,
    };
    for (const food of tkpi) {
      for (const [column, limit] of Object.entries(limits)) {
        const value = food[column] === '' ? null : Number(food[column]);
        expect(`${food.code} ${column}: ${value !== null && value > limit ? value : 'ok'}`).toBe(
          `${food.code} ${column}: ok`
        );
      }
      for (const column of food.withheld.split(' ').filter(Boolean)) {
        expect(`${food.code} ${column}: ${food[column]}`).toBe(`${food.code} ${column}: `);
      }
    }
    expect(byCode.get('NR016')?.withheld).toBe('thiamin_mg');
  });

  it('lends a USDA figure only where the food is named, matched and explained', () => {
    const mapping = csv('supabase/data/usda-fdc-mapping.csv');
    expect(mapping.length).toBeGreaterThan(40);
    for (const lent of mapping) {
      expect(`${lent.tkpi_code}: ${byCode.get(lent.tkpi_code)?.name}`).toBe(`${lent.tkpi_code}: ${lent.tkpi_name}`);
      expect(lent.fdc_id).toMatch(/^\d+$/);
      expect(lent.usda_description.length).toBeGreaterThan(0);
      expect(lent.rationale.length).toBeGreaterThan(0);
    }
  });

  it('gives a deck food a composition only where its protein agrees with the deck', () => {
    for (const deck of csv('supabase/data/deck-foods.csv')) {
      expect(deck.rationale.length).toBeGreaterThan(0);
      if (deck.tkpi_code === '') continue;
      const book = Number(byCode.get(deck.tkpi_code)?.protein_g);
      const deckProtein = Number(deck.deck_protein_per_100g);
      expect(Math.abs(book - deckProtein) / deckProtein).toBeLessThanOrEqual(0.11);
    }
  });

  it('leaves the decks’ own portions as the decks wrote them', () => {
    // A deck food's macros are the deck's; only its micronutrients come from
    // the composition table.
    const portionUpdates = seed.split(/;\s*\n/).filter((s) => /update public\.food_portions/.test(s));
    expect(portionUpdates).toHaveLength(1);
    expect(portionUpdates[0]).toMatch(/fi\.source = 'tkpi'/);
    expect(seed).not.toMatch(/update public\.food_items[\s\S]*?source like 'week/);
  });

  it('keeps a missing macro missing, and a missing micronutrient out of its total', () => {
    expect(compositionCode).toMatch(/when bool_or\(fp\.kcal is null\)\s+then null/);
    expect(compositionCode).toMatch(/'counted', count\(each\.amount\)/);
    expect(compositionCode).toMatch(/'missing', count\(\*\) - count\(each\.amount\)/);
    expect(compositionCode).toMatch(/when count\(each\.amount\) = 0 then null/);
    expect(compositionCode).not.toMatch(/coalesce\([^)]*amount/);
  });

  it('is read by signed-in users and written by nobody on a phone', () => {
    expect(compositionCode).toMatch(/alter table public\.food_nutrients enable row level security/);
    const policies = [...compositionCode.matchAll(/create policy "[^"]+" on public\.food_nutrients\s+for (\w+) to (\w+)/g)];
    expect(policies.map((p) => `${p[1]} ${p[2]}`)).toEqual(['select authenticated']);
  });

  it('computes only a day the caller may see, and gives anon nothing', () => {
    expect(compositionCode).toMatch(/security definer\s+set search_path = ''/);
    expect(compositionCode).toContain('private.can_see_participant(r.participant_id)');
    expect(compositionSql).toMatch(
      /revoke all on function public\.compute_recall_nutrition\(uuid\) from public, anon/
    );
  });
});

describe('the training calendar is the squad’s and the athlete’s own, and never research data', () => {
  const calendarSql = read('supabase/migrations/20261206000001_training_calendar.sql');
  const calendarCode = calendarSql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  const policies = [
    ...calendarCode.matchAll(
      /create policy "([^"]+)" on public\.calendar_events\s+for (\w+) to (\w+)\s+using \(([\s\S]*?)\)(?:\s+with check \(([\s\S]*?)\))?;/g
    ),
  ].map((m) => ({ name: m[1], command: m[2], role: m[3], using: m[4], check: m[5] ?? null }));

  it('has row level security on, and gives anon nothing', () => {
    expect(calendarCode).toMatch(/alter table public\.calendar_events enable row level security/);
    expect(calendarCode).toMatch(/revoke all on public\.calendar_events from anon/);
    for (const p of policies) expect(p.role).toBe('authenticated');
    for (const fn of ['coaches_team\\(uuid\\)', 'current_team_id\\(\\)']) {
      expect(calendarSql).toMatch(new RegExp(`revoke all on function private\\.${fn} from public, anon`));
    }
    expect(calendarCode.match(/security definer set search_path = ''/g)).toHaveLength(2);
  });

  it('belongs to a team or to one athlete, never both and never neither', () => {
    expect(calendarCode).toMatch(/check \(\(team_id is null\) <> \(participant_id is null\)\)/);
    expect(calendarCode).toMatch(/check \(ends_at is null or ends_at > starts_at\)/);
  });

  it('lets a coach read and write their own team’s, and never an athlete’s own', () => {
    const reading = policies.find((p) => p.command === 'select');
    expect(reading?.using).toMatch(/team_id = private\.current_team_id\(\) or private\.coaches_team\(team_id\)/);
    // The athlete's own events are matched on the caller being that athlete,
    // with nothing that would let their coach in.
    expect(reading?.using).toMatch(/participant_id is not null and participant_id = private\.current_participant_id\(\)\)/);
    expect(reading?.using).not.toMatch(/coaches_participant|can_see_participant/);

    const coach = policies.find((p) => p.name === 'coach writes squad events');
    expect(coach?.command).toBe('all');
    expect(coach?.check).toMatch(/team_id is not null and participant_id is null and private\.coaches_team\(team_id\)/);
  });

  it('lets an athlete write only their own, and not move a row onto the squad', () => {
    const athlete = policies.find((p) => p.name === 'athlete writes own events');
    expect(athlete?.command).toBe('all');
    expect(athlete?.check).toMatch(/team_id is null/);
    expect(athlete?.check).toMatch(/participant_id = private\.current_participant_id\(\)/);
    expect(policies).toHaveLength(3);
  });

  it('writes no research table and is not in the export', () => {
    expect(calendarCode).not.toMatch(
      /\b(daily_logs|training_sessions|log_items|weekly_logs|recalls|anthropometrics)\b/
    );
    expect(calendarCode).not.toMatch(/\binsert into\b|\bupdate public\.|\bdelete from\b/i);
    expect(calendarSql).toMatch(/Never exported/);
  });
});
