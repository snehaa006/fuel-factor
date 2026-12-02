import { useEffect, useState } from 'react';

import { asError, messageOf } from './errors';
import { supabase } from './supabase';

/**
 * The programme's meal templates: general, the same for every athlete.
 *
 * Sofia, 28 November: "including it would be ideal. The week four has meal
 * templates included. It isn't personalised. As that isn't scalable without
 * a dietitian / nutritionist." So nothing here is worked out for one athlete:
 * the game-day plan, the timing around training, an example day of protein
 * and the pre-sleep options, in the programme's own words (seed 0024).
 */

export type MealStep = {
  position: number;
  timeLabel: string | null;
  timeLabelId: string | null;
  heading: string | null;
  headingId: string | null;
  detail: string;
  detailId: string | null;
};

export type MealTemplate = {
  code: string;
  title: string;
  titleId: string | null;
  intro: string | null;
  introId: string | null;
  source: string;
  steps: MealStep[];
};

export async function fetchMealTemplates(): Promise<MealTemplate[]> {
  const [templates, steps] = await Promise.all([
    supabase.from('meal_templates').select('code, position, title, title_id, intro, intro_id, source').order('position'),
    supabase
      .from('meal_template_steps')
      .select('template_code, position, time_label, time_label_id, heading, heading_id, detail, detail_id')
      .order('position'),
  ]);
  if (templates.error) throw asError(templates.error);
  if (steps.error) throw asError(steps.error);
  return (templates.data ?? []).map((t) => ({
    code: t.code,
    title: t.title,
    titleId: t.title_id,
    intro: t.intro,
    introId: t.intro_id,
    source: t.source,
    steps: (steps.data ?? [])
      .filter((s) => s.template_code === t.code)
      .map((s) => ({
        position: s.position,
        timeLabel: s.time_label,
        timeLabelId: s.time_label_id,
        heading: s.heading,
        headingId: s.heading_id,
        detail: s.detail,
        detailId: s.detail_id,
      })),
  }));
}

export type MealTemplatesState =
  | { status: 'loading' }
  | { status: 'ready'; templates: MealTemplate[] }
  | { status: 'error'; message: string };

export function useMealTemplates(): MealTemplatesState {
  const [state, setState] = useState<MealTemplatesState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    fetchMealTemplates()
      .then((templates) => active && setState({ status: 'ready', templates }))
      .catch((e) => active && setState({ status: 'error', message: messageOf(e) }));
    return () => {
      active = false;
    };
  }, []);
  return state;
}
