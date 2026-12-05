-- App tier: what is in a food beyond its macros, and what a recall day adds up to.
--
-- Until now a food carried four figures -- calories, carbohydrate, protein, fat --
-- from an older digitisation of the Indonesian composition table. The programme's
-- guidelines ("Fuel Factor -- Clinical Guidelines Repository", December 2026) and
-- its database brief ask for more: calcium, iron, zinc, vitamin C, the B vitamins,
-- sodium and potassium from TKPI 2017, the Ministry of Health's own table, and from
-- USDA FoodData Central what TKPI does not carry -- magnesium, vitamin D and the
-- marine omega-3s EPA and DHA.
--
-- This migration is the shape; supabase/seed/0026_food_composition.sql is the data,
-- and supabase/data/README.md says where every figure came from.
--
-- 1. FOOD_ITEMS.TKPI_CODE
--
-- TKPI 2017's own code for the food ("DR008" is Bayam, segar). `tkpi_id` was the
-- row id of the older table seed 0009 was loaded from, not an official code. Not
-- unique: that older table listed some foods twice ("Beras Ketan Putih" and "Beras
-- Ketan Putih tumbuk" are one food with one figure), and both rows are the food.

alter table public.food_items add column if not exists tkpi_code text;
create index if not exists food_items_tkpi_code on public.food_items (tkpi_code);

comment on column public.food_items.tkpi_code is
  'TKPI 2017 code (Kemenkes RI, Tabel Komposisi Pangan Indonesia 2017), e.g. DR008. Null for a food TKPI 2017 does not list.';
comment on column public.food_items.tkpi_id is
  'Non-null for every composition-table food: the row id in the older table seed 0009 loaded, or 100000 + the food''s position in the TKPI 2017 book for a food that table lacked. Null for the decks'' own foods.';

-- 2. FOOD_NUTRIENTS
--
-- One row per food: its composition per 100 g of the edible portion (the book's
-- "BDD"), so a portion's figure is the value times its grams over 100. A null is
-- "no figure", never zero -- the same rule food_portions follows.
--
-- Where each figure comes from, by column:
--
--   * water_g .. edible_pct: TKPI 2017 when source = 'tkpi-2017', as published,
--     except a value no food can have (copper entered in micrograms, a thiamin of
--     200 mg), which is withheld -- stored as null and named in `withheld`.
--   * magnesium_mg, vitamin_d_mcg, epa_dha_mg: never in TKPI. From the USDA
--     record named in usda_fdc_id, lent to this food because the species or food
--     matches (supabase/data/usda-fdc-mapping.csv says why, food by food).
--   * Everything, when source = 'usda-fdc': a programme deck food TKPI does not
--     list (Greek yoghurt, canned tuna, chicken breast).

create table if not exists public.food_nutrients (
  food_id            uuid primary key references public.food_items (id) on delete cascade,
  source             text not null check (source in ('tkpi-2017', 'usda-fdc')),
  tkpi_code          text,
  -- The study the book cites for the food, e.g. KZGMI-2001.
  tkpi_reference     text,
  water_g            numeric(6, 1),
  energy_kcal        numeric(6, 1),
  protein_g          numeric(6, 1),
  fat_g              numeric(6, 1),
  carbs_g            numeric(6, 1),
  fibre_g            numeric(6, 1),
  ash_g              numeric(6, 1),
  calcium_mg         numeric(8, 1),
  phosphorus_mg      numeric(8, 1),
  iron_mg            numeric(7, 2),
  sodium_mg          numeric(8, 1),
  potassium_mg       numeric(8, 1),
  copper_mg          numeric(7, 2),
  zinc_mg            numeric(7, 2),
  retinol_mcg        numeric(8, 1),
  beta_carotene_mcg  numeric(8, 1),
  carotenoids_mcg    numeric(8, 1),
  thiamin_mg         numeric(6, 2),
  riboflavin_mg      numeric(6, 2),
  niacin_mg          numeric(6, 2),
  vitamin_c_mg       numeric(7, 1),
  edible_pct         numeric(5, 1),
  magnesium_mg       numeric(7, 1),
  vitamin_d_mcg      numeric(6, 2),
  epa_dha_mg         numeric(8, 1),
  usda_fdc_id        integer,
  usda_description   text,
  withheld           text[] not null default '{}',
  constraint food_nutrients_has_its_source check (
    (source = 'tkpi-2017' and tkpi_code is not null)
    or (source = 'usda-fdc' and usda_fdc_id is not null)
  )
);

comment on table public.food_nutrients is
  'A food''s composition per 100 g edible portion. TKPI 2017 first; magnesium, vitamin D and EPA+DHA from the named USDA FoodData Central record. Null is no figure, never zero. See supabase/data/README.md.';
comment on column public.food_nutrients.withheld is
  'Columns TKPI 2017 publishes with a value no food can have; stored as null rather than added into a day.';
comment on column public.food_nutrients.epa_dha_mg is
  'EPA + DHA (the marine omega-3s), mg per 100 g, from usda_fdc_id. Null when USDA gives no figure for both.';

create index if not exists food_nutrients_tkpi_code on public.food_nutrients (tkpi_code);

alter table public.food_nutrients enable row level security;

-- Reference data, like the foods themselves: every signed-in user reads it, no
-- phone writes it.
drop policy if exists "read food nutrients" on public.food_nutrients;
create policy "read food nutrients" on public.food_nutrients
  for select to authenticated using (true);

-- 3. WHAT A RECALL DAY ADDS UP TO
--
-- recall_nutrition keeps its four macros, computed as before (the note now says
-- "1 of the foods picked has", not "have"). Alongside them, the
-- micronutrients, each as
--
--   { "total": 9.4, "counted": 5, "missing": 2 }
--
-- -- the sum over the foods that have a figure, and how many of the day's foods
-- do and do not. Not the macros' all-or-nothing rule: TKPI has no zinc figure for
-- a third of its foods and no vitamin D for any, so that rule would leave nearly
-- every day blank. A total over part of the day is a floor, and "missing" says how
-- partial it is, so nobody reads 4 mg of iron from three of seven foods as a day's
-- iron. Null when no food was picked.

alter table public.recall_nutrition add column if not exists micronutrients jsonb;

comment on column public.recall_nutrition.micronutrients is
  'Per nutrient: {"total", "counted", "missing"} -- the sum over the day''s foods that have a figure (null if none do), and how many do and do not. A floor when missing > 0.';

create or replace function public.compute_recall_nutrition(p_recall_id uuid)
returns public.recall_nutrition
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     public.recall_nutrition;
  v_items   integer;
  v_kcal    numeric;
  v_carbs   numeric;
  v_protein numeric;
  v_fat     numeric;
  v_gaps    integer;
  v_micro   jsonb;
begin
  if not exists (
    select 1 from public.recalls r
    where r.id = p_recall_id and private.can_see_participant(r.participant_id)
  ) then
    raise exception 'no recall with that id' using errcode = '22023';
  end if;

  select
    count(*),
    case when bool_or(fp.kcal is null)      then null else round(sum(fp.kcal * ri.quantity), 1) end,
    case when bool_or(fp.carbs_g is null)   then null else round(sum(fp.carbs_g * ri.quantity), 1) end,
    case when bool_or(fp.protein_g is null) then null else round(sum(fp.protein_g * ri.quantity), 1) end,
    case when bool_or(fp.fat_g is null)     then null else round(sum(fp.fat_g * ri.quantity), 1) end,
    count(*) filter (
      where fp.kcal is null or fp.carbs_g is null or fp.protein_g is null or fp.fat_g is null
    )
  into v_items, v_kcal, v_carbs, v_protein, v_fat, v_gaps
  from public.recall_items ri
  join public.food_portions fp on fp.id = ri.food_portion_id
  where ri.recall_id = p_recall_id;

  if v_items = 0 then
    insert into public.recall_nutrition (recall_id, method, kcal, carbs_g, protein_g, fat_g, note, micronutrients)
    values (
      p_recall_id, 'not_computed', null, null, null, null,
      'No foods were picked from the food database for this day. Add them under each meal to calculate it.',
      null
    )
    on conflict (recall_id) do update
      set method = excluded.method, kcal = null, carbs_g = null, protein_g = null, fat_g = null,
          note = excluded.note, micronutrients = null, computed_at = now()
    returning * into v_row;
    return v_row;
  end if;

  -- Each picked food's figure for each micronutrient: per 100 g, times the
  -- portion's grams, times how many portions. No composition row, no grams on
  -- the portion, or no figure in the row all leave it null, and so "missing".
  select jsonb_object_agg(per_nutrient.nutrient, per_nutrient.figures)
    into v_micro
    from (
      select k.nutrient,
             jsonb_build_object(
               'total',   case when count(each.amount) = 0 then null else round(sum(each.amount), 1) end,
               'counted', count(each.amount),
               'missing', count(*) - count(each.amount)
             ) as figures
        from unnest(array[
               'fibre_g', 'calcium_mg', 'iron_mg', 'zinc_mg', 'magnesium_mg', 'vitamin_d_mcg',
               'vitamin_c_mg', 'epa_dha_mg', 'sodium_mg', 'potassium_mg', 'thiamin_mg',
               'riboflavin_mg', 'niacin_mg'
             ]) as k(nutrient)
        cross join lateral (
          select (to_jsonb(fn) ->> k.nutrient)::numeric * fp.grams / 100.0 * ri.quantity as amount
            from public.recall_items ri
            join public.food_portions fp on fp.id = ri.food_portion_id
            left join public.food_nutrients fn on fn.food_id = fp.food_id
           where ri.recall_id = p_recall_id
        ) as each
       group by k.nutrient
    ) as per_nutrient;

  insert into public.recall_nutrition (recall_id, method, kcal, carbs_g, protein_g, fat_g, note, micronutrients)
  values (
    p_recall_id, 'food_database', v_kcal, v_carbs, v_protein, v_fat,
    case
      when v_gaps = 1
        then '1 of the foods picked has no figure for some of these, so those totals are left blank.'
      when v_gaps > 1
        then v_gaps || ' of the foods picked have no figure for some of these, so those totals are left blank.'
      else null
    end,
    v_micro
  )
  on conflict (recall_id) do update
    set method = excluded.method, kcal = excluded.kcal, carbs_g = excluded.carbs_g,
        protein_g = excluded.protein_g, fat_g = excluded.fat_g,
        note = excluded.note, micronutrients = excluded.micronutrients, computed_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.compute_recall_nutrition(uuid) from public, anon;
grant execute on function public.compute_recall_nutrition(uuid) to authenticated;
