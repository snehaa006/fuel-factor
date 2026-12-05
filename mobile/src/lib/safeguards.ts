import type { LessonCard } from './learn';

/**
 * The clinical safeguards, asked for on 4 December 2026 before the pilot goes
 * wider. Two of them are lines of text, and live here so every screen draws
 * the same rule:
 *
 *   * every advice screen carries "Fuel Factor is a nutrition education tool,
 *     not a clinical service" (`EducationNote`);
 *   * every supplement entry carries "Speak to a doctor before starting any
 *     supplement" (`SupplementNote`).
 *
 * The other three are elsewhere: advice that says what to add rather than
 * what was missing (seed 0025, `gapHeadline`'s athlete wording), and the two
 * coach-only flags, under 1,200 kcal and three low-energy days in a row
 * (`lib/coach.ts`).
 */

/**
 * A supplement, named or dosed, in either language.
 *
 * "Supplement" and "suplemen" catch the deck's "only supplement what food
 * cannot fix" and the quiz's "which supplement…"; a dose in IU or "D3" catches
 * the week 4 card that recommends 1,000–2,000 IU of vitamin D3 without the
 * word. Deliberately generous: a disclaimer under a sentence that did not need
 * it costs a line, and a supplement recommendation without one is what the
 * safeguard is for.
 */
const SUPPLEMENT = /supplement|suplemen|\bD3\b|\d\s?IU\b/i;

export function mentionsSupplement(...texts: (string | null | undefined)[]): boolean {
  return texts.some((text) => typeof text === 'string' && SUPPLEMENT.test(text));
}

/** Whether a lesson card, anywhere in it, talks about a supplement. */
export function cardMentionsSupplement(card: LessonCard): boolean {
  return mentionsSupplement(
    card.heading,
    card.body,
    ...card.points.flatMap((p) => [p.label, p.value, p.detail])
  );
}
