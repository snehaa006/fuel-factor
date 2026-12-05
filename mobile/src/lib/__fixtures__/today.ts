import { summariseDay, todayIso, type LoggedItem, type TodayData } from '../today';
import type { TrainingSession } from '../session';
import type { LessonCard, Week } from '../learn';
import type { AdviceRule } from '../advice';
import type { FoodWithPortions } from '../food';
import type { Leaderboard } from '../team';
import type { EarnedBadge } from '../badges';
import type { Progress } from '../progress';
import type { CoachView } from '../coach';
import type { CoachTeam } from '../coach-auth';
import type { AthleteProfile } from '../profile';
import type { RecallDay } from '../recall';
import type { RecallNutrition } from '../recall-nutrition';
import type { ChallengeItem, ChallengeLog } from '../meal-challenge';

/**
 * TEST FIXTURES ONLY. Nothing in the app imports this file: there is no demo
 * mode, and every screen reads the live database (3 November 2026).
 *
 * The three athletes are stand-ins. The squad these figures were first
 * transcribed from is real, named 14 to 16 year olds, and their names have no
 * business in test data. The stand-ins sort alphabetically in the order the
 * fixture is written, because the coach's roster is alphabetical.
 */
export const DEMO_NAMES = {
  /** The athlete this device holds. Sorts last. */
  me: 'Candra',
  /** The squad's most consistent logger. Sorts second. */
  first: 'Bima',
  /** Sorts first. */
  third: 'Arya',
} as const;

/**
 * Theo's day, as the seeds in supabase/seed/0005_demo_today.sql describe it.
 *
 * One source for the component tests and for the offline development flag, so
 * the screen cannot be tested against something the database would never
 * return. The carbohydrate figures are the Week 1 deck's own: oats 80 g dry at
 * 54 g, nasi putih 200 g cooked at 57 g.
 */
export const DEMO_ITEMS: LoggedItem[] = [
  { slot: 'breakfast', quantity: 1, carbs_g: 54, name: 'Oat', carbSource: true },
  { slot: 'lunch', quantity: 1, carbs_g: 57, name: 'Nasi putih', carbSource: true },
];

export const DEMO_RULES: AdviceRule[] = [
  {
    code: 'no_breakfast_training_day',
    domain: 'carbohydrate',
    message_en:
      'Eat breakfast every training day, even a pisang or roti with telur. No training on empty.',
    severity: 2,
    reviewed_by: null,
    source: 'week-1-deck',
  },
  {
    code: 'no_carbs_in_slot',
    domain: 'carbohydrate',
    message_en: 'Add a carb to this meal. Nasi, ubi jalar or roti all count.',
    severity: 1,
    reviewed_by: null,
    source: 'week-1-deck',
  },
  {
    code: 'urine_five_or_worse',
    domain: 'hydration',
    message_en:
      'Add more water now. Losing 2% of your body weight to dehydration cuts sprint speed by about 10%.',
    severity: 2,
    reviewed_by: null,
    source: 'week-1-deck',
  },
  {
    code: 'refuel_window_open',
    domain: 'timing',
    message_en:
      'Refuel within 30 minutes. Aim for roughly 3 parts carbohydrate to 1 part protein.',
    severity: 2,
    reviewed_by: null,
    source: 'week-1-deck',
  },
  {
    code: 'pre_training_meal',
    domain: 'timing',
    message_en:
      'Eat a proper meal 2 to 3 hours before training. Rice, pasta, nasi campur, anything carb-heavy.',
    severity: 1,
    reviewed_by: null,
    source: 'week-1-deck',
  },
  // Week 2's, mirroring supabase/seed/0010_week2_programme.sql.
  {
    code: 'no_protein_breakfast',
    domain: 'protein',
    message_en:
      'Add a protein source to breakfast, like telur or tempe, so your first repair window opens before training even begins.',
    severity: 2,
    reviewed_by: null,
    source: 'week-2-deck',
  },
  {
    code: 'no_protein_in_meal',
    domain: 'protein',
    message_en:
      'Don\'t change what you\'re already eating — just add. Lunch has rice and veg? Add tempe or a boiled egg.',
    severity: 1,
    reviewed_by: null,
    source: 'week-2-deck',
  },
  {
    code: 'protein_piled_at_dinner',
    domain: 'protein',
    message_en:
      'The body can only use 25–35g per meal for muscle protein synthesis. The goal is better-timed protein across the day, not a bigger dinner.',
    severity: 1,
    reviewed_by: null,
    source: 'week-2-deck',
  },
  {
    code: 'post_training_no_protein',
    domain: 'timing',
    message_en:
      'Post-training in a hurry? 2 telur rebus + 1 pisang. Takes 30 seconds. That\'s your recovery window covered.',
    severity: 2,
    reviewed_by: null,
    source: 'week-2-deck',
  },
  // Weeks 3 and 4, mirroring supabase/seed/0015_week3_week4_advice.sql.
  {
    code: 'no_presleep_snack_training_night',
    domain: 'timing',
    message_en: 'On training nights, have warm milk or a banana 30 minutes before sleep.',
    severity: 1,
    reviewed_by: null,
    source: 'week-3-deck',
  },
  {
    code: 'urine_three_or_four',
    domain: 'hydration',
    message_en: '3–4: drink more today.',
    severity: 1,
    reviewed_by: null,
    source: 'week-3-deck',
  },
  {
    code: 'top_up_snack_hour_before',
    domain: 'timing',
    message_en:
      'Top-up snack + 500mL fluid. Pisang (banana) or roti + selai kacang (bread + peanut butter).',
    severity: 1,
    reviewed_by: null,
    source: 'week-4-slides',
  },
];

/**
 * An afternoon session, which is when a Jakarta school side trains.
 *
 * Fixed rather than derived from the current time: a session that always sat
 * two hours ahead of whenever you looked would make the timing cards appear
 * on cue and tell you nothing about whether the windows are right. These fire
 * when the clock actually reaches them, as they will for an athlete.
 */
const DEMO_SESSION: TrainingSession = { startsAt: 16 * 60 + 30, endsAt: 18 * 60 };

/** A date `back` days before `today`, as YYYY-MM-DD. */
function daysBefore(today: string, back: number): string {
  return new Date(Date.parse(`${today}T00:00:00Z`) - back * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Days Theo was active, for the streak strip.
 *
 * FIXTURE ONLY, and deliberately not mirrored into supabase/seed. A day is on
 * the strip because a `daily_logs` row exists for it, and `daily_logs` is a
 * research table the CSV export reads -- so seeding six dated rows nobody
 * filled would be fabricating collected data, not demo content. This array
 * lives behind EXPO_PUBLIC_DEMO_DATA and never reaches the database.
 *
 * Against the real project the strip shows the days Theo has actually logged,
 * which on a fresh database is one.
 */
function demoActiveDates(today: string): string[] {
  // A three-day run up to today, a missed day, then a four-day run before it:
  // enough shape to show a gap, and a best that beats the current streak.
  return [0, 1, 2, 4, 5, 6, 7].map((back) => daysBefore(today, back));
}

/** Theo: 68 kg, the one weight both tabs of the tracker agree on. */
export function demoToday(today: string): TodayData {
  return {
    participantId: 'demo-theo',
    dailyLogId: 'demo-log',
    participantName: DEMO_NAMES.me,
    weightKg: 68,
    summary: summariseDay(
      {
        day_type: 'training',
        dq_score: null,
        // Theo's own baseline reading, which sat at 6 for three straight days
        // -- "dehydrated, drink immediately" in the workbook's own wording.
        // It is here so the hydration card demonstrates; the figure is his, not
        // one the app made up.
        urine_colour: 6,
        breakfast: true,
        pre_training: false,
        lunch: true,
        post_training: false,
        dinner: false,
        evening_snack: false,
      },
      DEMO_ITEMS,
      68,
      DEMO_SESSION
    ),
    activeDates: demoActiveDates(today),
  };
}

/**
 * A slice of the food database, matching supabase/seed/0001_week1_foods.sql
 * row for row — including the two with no carbohydrate figure, because the
 * logger has to look right when the programme has given no number.
 */
const CREATED = '2026-10-31T00:00:00Z';

function demoFood(
  id: string,
  name_id: string,
  name_en: string,
  category: string,
  guidance: 'eat_daily' | 'not_the_priority',
  label: string,
  kcal: number | null,
  carbs_g: number | null,
  guidance_note: string | null = null
): FoodWithPortions {
  return {
    id, name_id, name_en, category, guidance, guidance_note,
    is_pork: false, source: 'week-1-deck', tkpi_id: null, tkpi_code: null, created_at: CREATED,
    food_portions: [
      {
        id: `${id}-p`, food_id: id, label, grams: null, kcal, carbs_g,
        protein_g: null, fat_g: null, source_note: null, is_default: true,
        created_at: CREATED,
      },
    ],
  };
}

/** A food from the Week 2 deck's protein table, as seed 0011 holds it. */
function demoProtein(
  id: string,
  name_id: string,
  name_en: string,
  label: string,
  protein_g: number | null,
  guidance_note: string | null
): FoodWithPortions {
  const food = demoFood(id, name_id, name_en, 'protein', 'eat_daily', label, null, null, guidance_note);
  return {
    ...food,
    source: 'week-2-deck',
    food_portions: food.food_portions.map((p) => ({ ...p, protein_g })),
  };
}

/**
 * A food from the composition table: per-100 g figures, five gram portions,
 * no deck guidance. Mirrors what seed 0009 loads.
 */
function demoTkpiFood(
  tkpiId: number,
  name_id: string,
  per100: { kcal: number; protein: number; fat: number; carbs: number }
): FoodWithPortions {
  const id = `t${tkpiId}`;
  return {
    id, name_id, name_en: null, category: null, guidance: null, guidance_note: null,
    is_pork: false, source: 'tkpi', tkpi_id: tkpiId, tkpi_code: null, created_at: CREATED,
    food_portions: [50, 100, 150, 200, 250].map((grams) => ({
      id: `${id}-${grams}`, food_id: id, label: `${grams} g`, grams,
      kcal: Math.round(per100.kcal * grams) / 100,
      carbs_g: Math.round(per100.carbs * grams) / 100,
      protein_g: Math.round(per100.protein * grams) / 100,
      fat_g: Math.round(per100.fat * grams) / 100,
      source_note: 'Indonesian food composition table, per 100 g, scaled',
      is_default: grams === 100, created_at: CREATED,
    })),
  };
}

export const DEMO_FOODS: FoodWithPortions[] = [
  demoFood('f1', 'Nasi putih', 'White rice', 'carbohydrate', 'eat_daily', '200g cooked', 260, 57),
  demoFood('f2', 'Nasi merah', 'Brown rice', 'carbohydrate', 'eat_daily', '200g cooked', 220, 46, 'More fibre'),
  demoFood('f3', 'Ubi jalar', 'Sweet potato', 'carbohydrate', 'eat_daily', '200g', 172, 40),
  demoFood('f4', 'Pisang', 'Banana', 'fruit', 'eat_daily', '1 medium', 105, 27, 'Potassium'),
  demoFood('f5', 'Oat', 'Oats', 'carbohydrate', 'eat_daily', '80g dry', 300, 54, 'Slow-release'),
  demoFood('f6', 'Pepaya / mangga', 'Papaya / mango', 'fruit', 'eat_daily', '150g', null, null, 'Quick carbs and vitamins'),
  demoFood('f7', 'Mie instan', 'Instant noodles', 'carbohydrate', 'not_the_priority', '1 portion', null, null, 'Carbs yes, but high sodium and low nutrition'),
  demoProtein('p1', 'Telur', 'Eggs', '3 eggs', 18, 'Leucine threshold reached. Cheapest complete protein'),
  demoProtein('p2', 'Tempe', 'Tempeh', '100g', 19, 'Best local plant protein + iron'),
  demoProtein('p3', 'Ayam dada', 'Chicken breast', '100g', 24, 'Complete amino acids'),
  demoProtein('p4', 'Tahu', 'Tofu', '1 portion', null, null),
  demoTkpiFood(921, 'Nasi', { kcal: 180, protein: 3, fat: 0.3, carbs: 39.8 }),
  demoTkpiFood(1215, 'Telur Ayam', { kcal: 162, protein: 12.8, fat: 11.5, carbs: 0.7 }),
  demoTkpiFood(1234, 'Tempe Goreng', { kcal: 328, protein: 18.4, fat: 23.2, carbs: 12.8 }),
];

/**
 * Week 1 of the programme, mirroring supabase/seed/0006_week1_lessons.sql.
 *
 * The text is the deck's, exactly as the seed has it, so the Learn screen can
 * be developed and tested without a session — the project still has anonymous
 * sign-ins switched off. A test asserts this stays in step with the seed file,
 * because a fixture that drifts from the database is worse than none.
 */
export const DEMO_WEEKS: Week[] = [
  {
    weekNumber: 1,
    theme: 'Carbohydrates',
    challenge: 'Add one carb to every meal',
    challengeId: 'demo-ch1',
    unlocked: true,
  },
  {
    weekNumber: 2,
    theme: 'Protein + Micronutrients',
    challenge: 'Add one protein source to every meal',
    challengeId: 'demo-ch2',
    unlocked: true,
  },
  { weekNumber: 3, theme: null, challenge: null, challengeId: null, unlocked: false },
  { weekNumber: 4, theme: null, challenge: null, challengeId: null, unlocked: false },
];

function lesson(
  id: string,
  kind: LessonCard['kind'],
  heading: string | null,
  body: string | null,
  points: [string | null, string | null, string | null][] = [],
  sourceNote: string | null = null
): LessonCard {
  return {
    id,
    kind,
    heading,
    body,
    sourceNote,
    points: points.map(([label, value, detail], i) => ({
      id: `${id}-${i}`,
      label,
      value,
      detail,
    })),
  };
}

export const DEMO_LESSON_CARDS: LessonCard[] = [
  lesson('l1', 'intro', 'Carbohydrates: Your Training Fuel',
    'Team sports are glycolytic. That means carbohydrates — not protein, not fat — are the primary fuel for sprints, tackles, jumps, and decisions. This week we cover why, how much, and where to find them in Jakarta.'),

  lesson('l2', 'stats', 'Why it matters', null, [
    ['Of energy during team sports comes from carbohydrates', '60–70%', null],
    ['Body weight loss from dehydration = 10% drop in sprint speed', '2%', null],
    ['Per kg body weight needed on training days (ISSN guidelines)', '5–7g', null],
    ['Full game depletes glycogen by 80–90% without fuelling', '90 min', null],
  ]),

  lesson('l3', 'myth_fact', 'The Biggest Myth in Teen Nutrition', null, [
    ['THE MYTH', null, '"Carbs make you fat. Athletes should eat mostly protein." This comes from adult weight-loss culture — it is not relevant for a growing athlete burning 1,500–2,000 kcal in training per day.'],
    ['THE FACT', null, "Carbohydrates are stored as glycogen in your muscles and liver. Glycogen is the fuel that powers every sprint, jump, and change of direction in training. Without it, you slow down — not because you're unfit, but because you're unfuelled."],
  ]),

  lesson('l4', 'process', 'What Carbohydrates Actually Do', null, [
    ['You Eat Carbs', null, 'Nasi, pisang, roti, ubi, oat'],
    ['Digested to Glucose', null, 'Broken down in the small intestine'],
    ['Stored as Glycogen', null, '~400g in muscles, ~100g in liver'],
    ['Released During Training', null, 'Powers sprints, tackles, jumps'],
    ['Must Be Replaced', null, 'Post-training nutrition refills the tank'],
  ]),

  lesson('l5', 'timeline', 'What Happens to Glycogen During a Full Game', null, [
    ['Kick-off (0 min)', '100%', null],
    ['Half-time (45 min)', '~60%', null],
    ['75 minutes', '~30%', null],
    ['Full time (90 min)', '~12%', null],
  ], 'Bangsbo et al. (1994), Maughan & Leiper (1994). This is why second-half performance drops — especially for athletes who start the game underfuelled.'),

  lesson('l6', 'timing', 'When to Eat Carbs Around Training', null, [
    ['PRE-TRAINING (1–2 HRS BEFORE)', null, 'Goal: Top up glycogen stores before you deplete them.\n\nBest options: 1–2 pisang · roti gandum + selai kacang · ubi jalar rebus · oat dengan susu\n\nAvoid: Heavy or fatty food (slows digestion, causes stomach issues)'],
    ['DURING TRAINING (>60 MIN SESSIONS)', null, 'Goal: Maintain blood glucose and delay fatigue.\n\nBest options: 1 pisang at half-time · small sip of Pocari or air kelapa muda · orange/jeruk slices\n\nIf under 60 min: Water only — no food needed during session'],
    ['POST-TRAINING (WITHIN 30 MIN)', null, 'Goal: Replenish glycogen + start muscle repair. This is the most important window.\n\nBest options: 1–2 pisang + glass susu · nasi + ayam · roti + telur · jus semangka + telur rebus\n\nTarget ratio: 3:1 carbs to protein'],
  ]),

  lesson('l7', 'targets', 'Your Carbohydrate Targets', 'for 60–70 kg athlete', [
    ['TRAINING DAY', '350–490g', '5–7g per kg body weight · Most of this should come from nasi, ubi, pisang, roti'],
    ['REST DAY', '210–280g', '3–4g per kg body weight · Slightly reduced — muscle demand is lower'],
    ['GAME DAY', '420–560g', '6–8g per kg · High output day · Start loading the night before'],
    ['CURRENT AVERAGE (LAB RATS)', '87–156g', 'This is 20–40% of target — the biggest performance gap we are addressing'],
  ]),

  lesson('l8', 'foods', 'Best Carbohydrate Sources in Jakarta', null),

  lesson('l9', 'challenge', 'Add One Carb to Every Meal',
    "Don't change what you're eating — just add. If you're having chicken and salad for lunch, add a bowl of nasi. If you're skipping breakfast, have a pisang. If your pre-training meal has no carbs, add ubi jalar rebus or 2 slices roti. One addition per meal, three meals a day, every day this week. That's it. Track whether your energy in the second half of training feels different by Thursday."),

  lesson('l10', 'references', 'References', null, [
    [null, null, 'Burke LM et al. (2011). Carbohydrates for training and competition. Journal of Sports Sciences, 29(S1), S17–S27.'],
    [null, null, 'Bangsbo J et al. (1994). Activity profile of competition soccer. Canadian Journal of Sport Sciences.'],
    [null, null, 'ISSN Position Stand: Nutrient Timing (Kerksick et al., 2017).'],
    [null, null, 'Thomas DT, Erdman KA, Burke LM (2016). Academy of Nutrition and Dietetics position paper on nutrition and athletic performance. Journal of the Academy of Nutrition and Dietetics, 116(3), 501–528.'],
  ]),
];

/**
 * Week 2, mirroring supabase/seed/0012_week2_lessons.sql card for card. A
 * test holds the kinds and their order to the seed's, as it does for week 1.
 */
export const DEMO_LESSON_CARDS_WEEK2: LessonCard[] = [
  lesson('w2-1', 'intro', 'Build. Repair. Repeat.',
    'You trained hard last week. Protein is what rebuilds what training breaks down. This week: learn how to actually use it.'),

  lesson('w2-2', 'stats', 'Why it matters', null, [
    ['Per kg bodyweight needed daily for teen male athletes', '1.6–2.2g', null],
    ['Per meal to trigger muscle protein synthesis — the sweet spot', '25–35g', null],
    ['Post-training window — muscles absorb protein fastest here', '30 min', null],
    ['This group\'s actual calorie intake vs what training demands', '50–65%', null],
  ]),

  lesson('w2-3', 'stats', 'Before Protein — The Calorie Gap',
    'This is the group average: 50–65% of calorie needs met on training days. Protein distribution matters — but not if total intake is this low. Adding protein at breakfast doesn\'t just fix the macro split — it closes part of this gap.', [
      ['kcal the body needed to support training, repair, and growth', '~3,000', null],
      ['Avg protein at dinner (most of the group)', '~90g', null],
      ['Protein at breakfast (most days)', '0g', null],
    ]),

  lesson('w2-4', 'myth_fact', 'The Biggest Myth in Protein', null, [
    ['THE MYTH', null, '"Eat as much protein as possible — more protein equals more muscle." This leads to piling 150g chicken at dinner, skipping breakfast entirely, and thinking the job is done.'],
    ['THE FACT', null, 'The body can only use 25–35g per meal for muscle protein synthesis. Above that, surplus amino acids are burned as fuel — not stored as muscle. The goal is better-timed protein across the day, not a bigger dinner.'],
  ]),

  lesson('w2-5', 'process', 'What Protein Actually Does',
    'The repair cycle runs 4 times a day - at every meal. Miss a meal = miss a repair window. Dinner only = 1 out of 4 windows used.', [
      ['You Train', null, 'Micro-tears form in muscle fibres — the stimulus for growth'],
      ['Amino Acids Arrive', null, 'From digested protein within 30–90 min'],
      ['Leucine Triggers mTOR', null, '2.5g leucine switches on the repair signal'],
      ['MPS Begins', null, 'New protein strands built — stronger than before'],
      ['Recovery Complete', null, 'Only if protein + carbs + sleep all present'],
    ]),

  lesson('w2-6', 'timing', 'The Problem Isn\'t How Much — It\'s When', null, [
    ['CURRENT PATTERN (MOST OF THIS GROUP)', null, 'Breakfast 0–10g\nLunch 20–30g\nDinner 60–90g ← everything here\nPost-Training 0g'],
    ['OPTIMAL PATTERN', null, 'Breakfast 25–35g ← morning MPS\nLunch 25–35g\nDinner 25–35g\nPost-Training 20–25g ← recovery window'],
  ], 'Areta et al. (2013). Spreading protein across 4 meals produces 25% more muscle protein synthesis than eating the same total in 1–2 sittings — even with identical gram counts. The body cannot store amino acids for later use.'),

  lesson('w2-7', 'targets', 'Protein Targets', 'for 60–70 kg athlete', [
    ['DAILY TARGET', '96–154g', '1.6–2.2g per kg · spread across 4 meals'],
    ['PER MEAL SWEET SPOT', '25–35g', 'Above 35g per meal adds no extra MPS benefit'],
    ['POST-TRAINING', '20–25g', 'Within 30 min · pair with 3:1 carbs'],
    ['CURRENT GROUP RANGE', '64–134g', null],
  ]),

  lesson('w2-8', 'timing', 'Micronutrients — What Makes Protein Actually Work',
    'Protein is the raw material. Micronutrients are the tools that convert it into muscle. Three are critically low in this group — and all three come from the same foods that fix the protein gap.', [
      ['IRON — OXYGEN DELIVERY', null, 'Makes haemoglobin. Without it, oxygen delivery to working muscles drops — you fatigue earlier in the second half regardless of fitness. Low iron reduces VO₂max by 15–20%.\n\nFix: tempe, bayam, kangkung, ikan teri — pair with jeruk for 2× absorption'],
      ['ZINC — THE MPS SWITCH', null, 'Cofactor for ribosomal protein assembly and testosterone synthesis. Without zinc, the mTOR pathway that protein triggers cannot complete the repair cycle. Teen boys lose zinc fastest during intense training.\n\nFix: daging sapi, tempe, kacang mete, telur'],
      ['OMEGA-3 — RECOVERY SIGNAL', null, 'Reduces exercise-induced inflammation and improves the muscle\'s anabolic sensitivity to protein — the same protein dose produces more MPS when omega-3 status is adequate. Also improves decision-making during games.\n\nFix: ikan kembung, salmon, sarden — 2–3× per week'],
      ['THE FOOD HACK', null, 'Tempe, ikan kembung, and telur give you protein AND iron AND zinc AND omega-3. You don\'t need to think about micronutrients separately. Add those three foods and you cover the most critical gaps.'],
    ]),

  lesson('w2-9', 'foods', 'Best Protein Sources in Jakarta', null),

  lesson('w2-10', 'timing', 'Smart Combos — Complete Profile',
    'Post-training in a hurry? 2 telur rebus + 1 pisang = 18g protein + 27g carbs. Costs Rp 6,000. Takes 30 seconds. That\'s your recovery window covered.', [
      ['Tempe + nasi', null, 'Complete amino acid profile'],
      ['Tahu + kacang tanah', null, 'Leucine + lysine pair'],
      ['Roti gandum + 2 telur', null, 'Best breakfast combination'],
      ['Greek yogurt + pisang', null, 'Post-training: protein + fast carbs'],
      ['Gado-gado (tempe+telur+kacang)', null, 'One of Indonesia\'s most complete meals'],
    ]),

  lesson('w2-11', 'challenge', 'Add One Protein Source to Every Meal',
    'Don\'t change what you\'re already eating — just add. Lunch has rice and veg? Add tempe or a boiled egg. Dinner already has chicken? Keep it and add tahu. Post-training is nothing? Add a glass of susu or 2 telur rebus. One protein add per meal, every day, three meals minimum. At the end of each day, ask yourself: did I hit protein at 3 or more meals today? Track it and report Sunday.'),

  lesson('w2-12', 'references', 'References', null, [
    [null, null, 'Areta JL et al. (2013). Timing and distribution of protein ingestion during prolonged recovery from resistance exercise. Journal of Physiology, 591(9).'],
    [null, null, 'Moore DR et al. (2009). Ingested protein dose response of muscle and albumin protein synthesis after resistance exercise. AJCN, 89(1).'],
    [null, null, 'Norton LE & Layman DK (2006). Leucine regulates translation initiation of protein synthesis in skeletal muscle. Journal of Nutrition.'],
    [null, null, 'Thomas DT et al. (2016). Position of the Academy of Nutrition and Dietetics on nutrition and athletic performance. JADA, 116(3).'],
  ]),
];

/** Each written week's cards, for the Learn screen in demo mode. */
export const DEMO_LESSON_CARDS_BY_WEEK: Record<number, LessonCard[]> = {
  1: DEMO_LESSON_CARDS,
  2: DEMO_LESSON_CARDS_WEEK2,
};

/**
 * The team leaderboard, for the development flag.
 *
 * FIXTURE ONLY, and for the same reason the week strip's lit days are: a day
 * counts because a `daily_logs` row exists, and seeding dated rows nobody
 * filled would be fabricating collected data in a research table. Against the
 * real project the board shows the three athletes with the days they have
 * actually logged, which today is one between them.
 *
 * Theo's six matches `demoActiveDates` -- six of its seven days fall inside a
 * seven-day window -- so the board and his own streak strip cannot disagree.
 * He is deliberately not the MVP: a board where the demo athlete always wins
 * shows nothing about how it reads when somebody is ahead of you, which is the
 * half of the mechanic that makes an athlete log tomorrow.
 *
 * The positions and the MVP are written out rather than computed by calling
 * `rank` here. Importing team.ts would make this module run one of its
 * functions at module-init time, across a module that reaches supabase.ts --
 * the exact shape that once bundled cleanly and crashed on boot. A test
 * asserts this matches what `rank` and `mvp` actually return, so it cannot
 * drift unnoticed.
 */
export const DEMO_LEADERBOARD: Leaderboard = {
  teamName: 'Jakarta U16',
  joinCode: 'K7XRMP',
  rows: [
    { participantCode: 'J-01', name: DEMO_NAMES.first, daysLogged: 7, loggedToday: true, isMe: false, position: 1 },
    { participantCode: 'T-01', name: DEMO_NAMES.me, daysLogged: 6, loggedToday: true, isMe: true, position: 2 },
    { participantCode: 'JA-01', name: DEMO_NAMES.third, daysLogged: 4, loggedToday: false, isMe: false, position: 3 },
  ],
  mvp: [DEMO_NAMES.first],
  windowDays: 7,
};

/**
 * The month's MVP, for the development flag.
 *
 * Jeongho again: a fixture where the week and the month disagree would be
 * showing off the mechanic rather than showing what the squad's data says,
 * and the squad has one athlete who logs more than the others.
 */
export const DEMO_MONTH_MVP: string[] = [DEMO_NAMES.first];

/**
 * Theo's figures, as the rest of this fixture describes them.
 *
 * Every one is read off something already here rather than chosen: seven
 * dates in `demoActiveDates`, whose longest consecutive run is four, and no
 * challenge completion, because `fixtureWeek` hands the Learn screen a null
 * `completedOn`. A badge count that disagreed with the Learn screen would be
 * the demo contradicting itself on two taps.
 */
export const DEMO_STATS = { daysLogged: 7, bestStreak: 4, challengesDone: 0, quizzesDone: 0, perfectQuizzes: 0 };

/**
 * Theo's badges, matching supabase/seed/0007_badges.sql row for row.
 *
 * Earned follows from DEMO_STATS and nothing else, so one badge is lit and
 * the rest read as targets -- which is what a squad sees in week one. Written
 * out rather than computed with `award` here, for the same reason the board's
 * positions are: a test checks them instead.
 */
export const DEMO_BADGES: EarnedBadge[] = [
  { id: 'b1', code: 'first_log', name: 'First Touch', description: 'Log anything, once.',
    criterion: 'days_logged', threshold: 1, position: 1, progress: 7, earned: true },
  { id: 'b2', code: 'ten_days', name: 'Ten Days', description: 'Log on ten different days.',
    criterion: 'days_logged', threshold: 10, position: 2, progress: 7, earned: false },
  { id: 'b3', code: 'thirty_days', name: 'Full Month', description: 'Log on thirty different days.',
    criterion: 'days_logged', threshold: 30, position: 3, progress: 7, earned: false },
  { id: 'b4', code: 'week_streak', name: 'Seven Straight', description: 'Log seven days in a row.',
    criterion: 'streak', threshold: 7, position: 4, progress: 4, earned: false },
  { id: 'b5', code: 'fortnight', name: 'Fourteen Straight', description: 'Log fourteen days in a row.',
    criterion: 'streak', threshold: 14, position: 5, progress: 4, earned: false },
  { id: 'b6', code: 'first_challenge', name: 'Challenger', description: 'Finish one weekly challenge.',
    criterion: 'challenges_done', threshold: 1, position: 6, progress: 0, earned: false },
  { id: 'b7', code: 'all_challenges', name: 'Four for Four', description: 'Finish a challenge in all four weeks.',
    criterion: 'challenges_done', threshold: 4, position: 7, progress: 0, earned: false },
];

/**
 * Theo's progress, for the development flag.
 *
 * Built from the seeds rather than invented, which is why three of the four
 * measures have no baseline: `0003_baseline_roster.sql` seeds urine colour for
 * all nine recall-days and leaves fluid, energy and the meal text null,
 * because the tracker's free text is not in this repository. Theo's three days
 * at 6 are his own reading.
 *
 * It is a thin screen on purpose. The gaps are the programme's findings, and a
 * fixture that filled them in would be the one place in this app where
 * invented nutrition data reached a demo.
 */
export const DEMO_PROGRESS: Progress = {
  metrics: [
    {
      key: 'urine', label: 'Hydration', unit: 'on the 1–8 scale',
      baseline: { value: 6, days: 3 },
      current: { value: 5.2, days: 5 },
      note: 'Drink more today',
      missingNote: 'No urine readings recorded yet.',
    },
    {
      key: 'fluid', label: 'Fluid', unit: 'mL a day',
      baseline: { value: null, days: 0 },
      current: { value: 1850, days: 4 },
      note: null,
      missingNote: 'Fluid has never been collected by the programme.',
    },
    {
      key: 'breakfast', label: 'Breakfast', unit: '% of days',
      baseline: { value: null, days: 0 },
      current: { value: 80, days: 5 },
      note: null,
      missingNote:
        'The three-day recall holds this as free text, which has not been exported yet.',
    },
    {
      key: 'energy', label: 'Morning energy', unit: 'out of 10',
      baseline: { value: null, days: 0 },
      current: { value: 6.4, days: 5 },
      note: null,
      missingNote:
        'The three-day recall holds this as free text, which has not been exported yet.',
    },
  ],
  assessments: [
    // Theo's own Cooper run. post_value is null for everyone: the re-test is
    // the 30 Nov to 2 Dec recall and has not happened.
    { measure: 'Cooper 12-min run', unit: 'm', pre: 2680, post: null },
  ],
};

/**
 * The coach's view of the squad, for the development flag.
 *
 * The three real athletes, alphabetical as the dashboard keeps them. The
 * figures are shaped to show each state the screen can be in -- a flagged
 * athlete, a clean one, and one whose weight is unconfirmed so no day of his
 * can be measured against the band at all. That last case is not invented:
 * two of the three have heights and weights that disagree between the
 * tracker's tabs, which is in the roster seed's own notes.
 *
 * Theo's hydration flag is his real baseline finding -- three days at 6, which
 * the workbook calls drink immediately.
 */
export const DEMO_COACH_VIEW: CoachView = {
  teamName: 'Jakarta U16',
  joinCode: 'K7XRMP',
  windowDays: 14,
  loggedToday: 2,
  athletes: [
    {
      participantId: 'p-jacob', name: DEMO_NAMES.third, weightKg: 67,
      days: [], loggedToday: false, daysLogged: 9, breakfastDays: 7,
      insideBand: 4, daysWithBand: 6, flags: [],
    },
    {
      participantId: 'p-jeongho', name: DEMO_NAMES.first, weightKg: null,
      days: [], loggedToday: true, daysLogged: 12, breakfastDays: 11,
      insideBand: 0, daysWithBand: 0, flags: [],
    },
    {
      participantId: 'p-theo', name: DEMO_NAMES.me, weightKg: 68,
      days: [], loggedToday: true, daysLogged: 11, breakfastDays: 6,
      insideBand: 2, daysWithBand: 8,
      flags: [
        {
          code: 'under_fuelling',
          detail: "3 recorded days running below the programme's band.",
        },
        {
          code: 'dehydrated',
          detail: "Last urine reading was 6. The tracker's scale calls 5 or worse act now.",
        },
      ],
    },
  ],
};

/**
 * The programme's start date, for the demo only.
 *
 * Thirty days back, so the four-week follow-up recall is open and the prompt
 * on Today can be looked at. **The database holds no start date for any team**
 * — it is the coach's to set and nobody has — so this is a fixture choosing
 * one rather than a second copy of a stored value, in the same spirit as
 * DEMO_LEADERBOARD's day counts.
 */
export function demoProgrammeStart(): string {
  // Thirty days before the REAL today, not the time machine's: a start date
  // that moved with the machine would keep the demo on day 31 wherever it was
  // sent, and week 1 could never be reached. Anchored, travelling back thirty
  // days lands on day one.
  const real = todayIso(new Date());
  return new Date(Date.parse(`${real}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Theo's baseline recall, as seed 0003 actually holds it.
 *
 * Three days, and `hasMeals` false on every one of them. That is not a gap in
 * the fixture: the tracker holds those meals as free text per athlete per day,
 * that text is not in this repository, and writing plausible meals for three
 * named minors into a research table would put invented food in the study's
 * own record. The three days carry a urine reading and nothing else.
 *
 * Which is also why the follow-up round is the one the demo shows as due:
 * the baseline rows exist, so the app has no business asking for them again.
 */
export const DEMO_RECALL_DAYS: RecallDay[] = [
  { id: 'r-theo-1', dayNumber: 1, recallDate: null, hasMeals: false },
  { id: 'r-theo-2', dayNumber: 2, recallDate: null, hasMeals: false },
  { id: 'r-theo-3', dayNumber: 3, recallDate: null, hasMeals: false },
];

/**
 * What the food database has made of those days: nothing, and it says why.
 *
 * The composition tables are not loaded, so every macro is null and the note
 * is the database's own sentence. A zero here would assert that Theo ate no
 * carbohydrate on a day nobody has transcribed yet.
 */
export const DEMO_RECALL_NUTRITION: RecallNutrition = {
  method: 'not_computed',
  kcal: null,
  carbs_g: null,
  protein_g: null,
  fat_g: null,
  note: "The programme's food composition tables are not loaded yet, so no figure has been calculated for this day.",
  micronutrients: [],
};

/** Theo's profile, from seed 0003. Waist and MUAC were never measured. */
export const DEMO_PROFILE: AthleteProfile = {
  kind: 'athlete',
  participantId: 'p-theo',
  participantCode: 'T-01',
  name: DEMO_NAMES.me,
  teamName: 'Jakarta U16',
  joinCode: 'FUEL01',
  sport: 'Football',
  ageBand: '14-16',
  heightCm: 174,
  weightKg: 68,
  waistCm: null,
  muacCm: null,
  calfCm: 36,
  // The paper form. The tracker does not record that it was collected, so the
  // app does not assert it was.
  consentSigned: false,
  consentAckAt: null,
  programmeStartsOn: null,
};

/** The demo team, as a coach sees it. Both codes are seed 0004's and 0008's. */
export const DEMO_COACH_TEAM: CoachTeam = {
  id: 't-jakarta',
  name: 'Jakarta U16',
  joinCode: 'FUEL01',
  coachCode: 'COACH01',
  programmeStartsOn: null,
  athletes: 3,
};

/**
 * The week 1 and week 2 challenges, for the demo only.
 *
 * FIXTURE ONLY, for the same reason as the streak strip's days: these are
 * dated meals nobody logged, and writing them to `daily_logs` would be
 * fabricating collected data. Each week has five days won and two not, in
 * different places, so a done day, a missed one and a restarted streak all
 * show.
 */
export function demoChallengeLogs(programmeStartsOn: string, week: number): ChallengeLog[] {
  const carb = (slot: ChallengeItem['slot']): ChallengeItem => ({
    slot, carbs_g: 57, protein_g: null, carbSource: true,
  });
  const noCarb = (slot: ChallengeItem['slot']): ChallengeItem => ({
    slot, carbs_g: 0, protein_g: null,
  });
  const protein = (slot: ChallengeItem['slot']): ChallengeItem => ({
    slot, carbs_g: null, protein_g: 19, proteinSource: true,
  });

  const full = [carb('breakfast'), carb('lunch'), carb('dinner')];
  const week1: ChallengeItem[][] = [
    full,
    full,
    [carb('breakfast'), carb('lunch'), noCarb('dinner')],
    full,
    full,
    [carb('breakfast'), carb('dinner')],
    full,
  ];
  // Protein at three of the four meals wins a day; breakfast is the one
  // most often missing, which is the deck's own finding about this group.
  const three = [carb('breakfast'), protein('lunch'), protein('post_training'), protein('dinner')];
  const four = [protein('breakfast'), protein('lunch'), protein('post_training'), protein('dinner')];
  const week2: ChallengeItem[][] = [
    three,
    four,
    [carb('breakfast'), protein('lunch'), carb('post_training'), protein('dinner')],
    three,
    four,
    three,
    [carb('breakfast'), carb('lunch'), protein('dinner')],
  ];

  const days = week === 1 ? week1 : week === 2 ? week2 : [];
  const first = Date.parse(`${programmeStartsOn}T00:00:00Z`) + (week - 1) * 7 * 86_400_000;
  return days.map((items, i) => ({
    date: new Date(first + i * 86_400_000).toISOString().slice(0, 10),
    items,
  }));
}

/**
 * The ASSESSMENTS tab's Week 0 column, as the workbook holds it, keyed by the
 * coach fixture's participant ids. Week 4 is empty everywhere: the follow-up
 * has not been measured.
 */
export const DEMO_ASSESSMENTS: Record<string, import('../assessments').PairValues> = {
  'p-jeongho': {
    height: { pre: 175, post: null },
    weight: { pre: 71, post: null },
    calf: { pre: 38, post: null },
    kcal: { pre: 1571, post: null },
    carbs: { pre: 167, post: null },
    protein: { pre: 102, post: null },
    fat: { pre: 48, post: null },
    fv: { pre: 0.3, post: null },
  },
  'p-theo': {
    height: { pre: 174, post: null },
    weight: { pre: 68, post: null },
    calf: { pre: 36, post: null },
    cooper: { pre: 2680, post: null },
    kcal: { pre: 1472, post: null },
    carbs: { pre: 87, post: null },
    protein: { pre: 134, post: null },
    fat: { pre: 68, post: null },
    fv: { pre: 1.2, post: null },
  },
  'p-jacob': {
    height: { pre: 177, post: null },
    weight: { pre: 66, post: null },
    calf: { pre: 35, post: null },
    cooper: { pre: 2800, post: null },
    kcal: { pre: 1882, post: null },
    carbs: { pre: 153, post: null },
    protein: { pre: 120, post: null },
    fat: { pre: 84, post: null },
    fv: { pre: 0.3, post: null },
  },
};

/**
 * Theo's three baseline recall days, as the assessments read them: the RECALL
 * tab's breakfast column ("None" twice, then a yogurt) and urine 6/6/6. No
 * food was picked from the database, so no calories are worked out.
 */
export const DEMO_RECALL_FIGURES: Record<string, import('../assessments').RecallDayFigures[]> = {
  'p-theo': [1, 2, 3].map((dayNumber) => ({
    dayNumber,
    breakfast: dayNumber === 3 ? 'Greek yogurt with chia seeds, honey, fruits' : 'None',
    breakfastPicked: false,
    fluid_ml: null,
    energy: null,
    recovery: null,
    urine_colour: 6,
    kcal: null,
    carbs_g: null,
    protein_g: null,
    fat_g: null,
  })),
};
