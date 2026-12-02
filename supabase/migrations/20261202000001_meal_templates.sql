-- App tier: the programme's meal templates.
--
-- Sofia, 28 November, asked whether the app should carry meal plans: "Yes,
-- including it would be ideal. The week four has meal templates included.
-- It isn't personalised. As that isn't scalable without a dietitian /
-- nutritionist." So these are her general templates, the same for every
-- athlete, in her own words from the programme material (seed 0024): the
-- week 4 game-day plan, the week 1 timing around training, the week 4
-- guide's example day of protein, and the week 3 pre-sleep options. Nothing
-- here is computed for one athlete.
--
-- Content, like daily_facts: readable by any signed-in account, written by
-- nobody from a phone, never exported.

create table public.meal_templates (
  code         text primary key,
  position     smallint not null,
  title        text not null,
  title_id     text,
  intro        text,
  intro_id     text,
  -- Where the words come from: 'week-4-slides', 'week-1-slides', 'week-4-guide', ...
  source       text not null,
  reviewed_by  text,
  created_at   timestamptz not null default now()
);

create table public.meal_template_steps (
  template_code  text not null references public.meal_templates (code) on delete cascade,
  position       smallint not null,
  -- When: "NIGHT BEFORE", "1 HR BEFORE". Empty where a template is a list of options.
  time_label     text,
  time_label_id  text,
  heading        text,
  heading_id     text,
  detail         text not null,
  detail_id      text,
  primary key (template_code, position)
);

comment on table public.meal_templates is
  'App tier, never exported. The programme''s general meal templates; not personalised.';

alter table public.meal_templates enable row level security;
alter table public.meal_template_steps enable row level security;

create policy "read meal templates" on public.meal_templates
  for select to authenticated using (true);
create policy "read meal template steps" on public.meal_template_steps
  for select to authenticated using (true);
