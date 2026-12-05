import { asError } from './errors';
import { supabase } from './supabase';
import type { Enums, Json, Tables } from './database.types';

/**
 * What the food database made of a recall day.
 *
 * The client half of the backend seam the dietitian asked for: "the calories is
 * estimated and calculated based on our composition data that we have ... This
 * will be backend. This is not manual calculation. It has to be through the
 * app, the average protein, fat."
 *
 * The figures come from `compute_recall_nutrition`, which adds up the foods
 * picked under each meal from TKPI 2017 (and, for magnesium, vitamin D and the
 * marine omega-3s TKPI does not carry, the USDA record named in
 * supabase/data/usda-fdc-mapping.csv). A food with no figure leaves the macro
 * blank, and leaves a micronutrient total a floor that says how many foods it
 * counts. This file never works a figure out for itself.
 */

export type MacroField = 'kcal' | 'carbs_g' | 'protein_g' | 'fat_g';

export type RecallNutrition = {
  method: Enums<'nutrition_method'>;
  kcal: number | null;
  carbs_g: number | null;
  protein_g: number | null;
  fat_g: number | null;
  /** Why a figure is missing, in the database's own words. */
  note: string | null;
  /**
   * The day's vitamins and minerals, in MICRONUTRIENTS order. Empty when
   * nothing was picked from the food database, or the row predates them.
   */
  micronutrients: Micronutrient[];
};

export type MicronutrientField =
  | 'calcium_mg'
  | 'iron_mg'
  | 'zinc_mg'
  | 'magnesium_mg'
  | 'vitamin_d_mcg'
  | 'epa_dha_mg'
  | 'vitamin_c_mg'
  | 'thiamin_mg'
  | 'riboflavin_mg'
  | 'niacin_mg'
  | 'fibre_g'
  | 'sodium_mg'
  | 'potassium_mg';

/**
 * One micronutrient over a day.
 *
 * `total` sums only the foods that have a figure for it, so while `missing` is
 * above zero it is a floor, not the day's intake: TKPI has no zinc figure for a
 * third of its foods and no vitamin D for any.
 */
export type Micronutrient = {
  field: MicronutrientField;
  label: string;
  unit: string;
  total: number | null;
  /** The day's foods that have a figure for it. */
  counted: number;
  /** The day's foods that do not. */
  missing: number;
};

/**
 * The micronutrients the programme's guidelines name for young athletes --
 * calcium, iron, zinc, vitamin D, magnesium, the omega-3s, vitamin C and the B
 * vitamins -- then fibre, sodium and potassium. The order they read on screen.
 */
export const MICRONUTRIENTS: { field: MicronutrientField; label: string; unit: string }[] = [
  { field: 'calcium_mg', label: 'Calcium', unit: 'mg' },
  { field: 'iron_mg', label: 'Iron', unit: 'mg' },
  { field: 'zinc_mg', label: 'Zinc', unit: 'mg' },
  { field: 'vitamin_d_mcg', label: 'Vitamin D', unit: 'µg' },
  { field: 'magnesium_mg', label: 'Magnesium', unit: 'mg' },
  { field: 'epa_dha_mg', label: 'Omega-3 (EPA + DHA)', unit: 'mg' },
  { field: 'vitamin_c_mg', label: 'Vitamin C', unit: 'mg' },
  { field: 'thiamin_mg', label: 'Vitamin B1 (thiamin)', unit: 'mg' },
  { field: 'riboflavin_mg', label: 'Vitamin B2 (riboflavin)', unit: 'mg' },
  { field: 'niacin_mg', label: 'Vitamin B3 (niacin)', unit: 'mg' },
  { field: 'fibre_g', label: 'Fibre', unit: 'g' },
  { field: 'sodium_mg', label: 'Sodium', unit: 'mg' },
  { field: 'potassium_mg', label: 'Potassium', unit: 'mg' },
];

/** The four figures the dietitian named, in the order she named them. */
export const MACROS: { field: MacroField; label: string; unit: string }[] = [
  { field: 'kcal', label: 'Calories', unit: 'kcal' },
  { field: 'carbs_g', label: 'Carbohydrate', unit: 'g' },
  { field: 'protein_g', label: 'Protein', unit: 'g' },
  { field: 'fat_g', label: 'Fat', unit: 'g' },
];

/** Whether anything at all has been worked out for this day. */
export function isComputed(nutrition: RecallNutrition | null): boolean {
  if (nutrition === null) return false;
  return (
    nutrition.method === 'food_database' &&
    MACROS.some(({ field }) => nutrition[field] !== null)
  );
}

/**
 * One figure, as it reads on screen.
 *
 * A missing figure says so in words. It is never a dash, a zero or a guess:
 * zero carbohydrate and unknown carbohydrate are different facts, and the
 * whole food database already carries that distinction in its nulls.
 */
export function macroText(value: number | null, unit: string): string {
  return value === null ? 'Not computed yet' : `${value} ${unit}`;
}

function isRecord(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: Json | undefined): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

/**
 * The database's per-nutrient figures, in display order.
 *
 * Read defensively: a row computed before the column existed has none, and a
 * nutrient the database does not send is left out rather than shown as zero.
 */
export function micronutrientsOf(value: Json | null | undefined): Micronutrient[] {
  if (!isRecord(value ?? undefined)) return [];
  const byField = value as { [key: string]: Json | undefined };

  const list: Micronutrient[] = [];
  for (const { field, label, unit } of MICRONUTRIENTS) {
    const figure = byField[field];
    if (!isRecord(figure)) continue;
    const total = typeof figure.total === 'number' && Number.isFinite(figure.total) ? figure.total : null;
    list.push({ field, label, unit, total, counted: count(figure.counted), missing: count(figure.missing) });
  }
  return list;
}

/** Whether the day has a figure for any micronutrient at all. */
export function hasMicronutrients(nutrition: RecallNutrition | null): boolean {
  return nutrition !== null && nutrition.micronutrients.some((m) => m.total !== null);
}

function toNutrition(row: Tables<'recall_nutrition'>): RecallNutrition {
  return {
    method: row.method,
    kcal: row.kcal,
    carbs_g: row.carbs_g,
    protein_g: row.protein_g,
    fat_g: row.fat_g,
    note: row.note,
    micronutrients: micronutrientsOf(row.micronutrients),
  };
}

/**
 * Put a recall day through the food database.
 *
 * Called after a recall is saved. It is the backend's answer that lands on the
 * screen, never a figure this app worked out for itself.
 */
export async function computeNutrition(recallId: string): Promise<RecallNutrition> {
  const { data, error } = await supabase.rpc('compute_recall_nutrition', {
    p_recall_id: recallId,
  });
  if (error) throw asError(error);
  return toNutrition(data as Tables<'recall_nutrition'>);
}

/** What has already been worked out for these recall days, keyed on recall id. */
export async function fetchNutrition(
  recallIds: string[]
): Promise<Record<string, RecallNutrition>> {
  if (recallIds.length === 0) return {};

  const { data, error } = await supabase
    .from('recall_nutrition')
    .select('*')
    .in('recall_id', recallIds);

  if (error) throw asError(error);

  const byId: Record<string, RecallNutrition> = {};
  for (const row of data ?? []) {
    byId[row.recall_id] = toNutrition(row);
  }
  return byId;
}
