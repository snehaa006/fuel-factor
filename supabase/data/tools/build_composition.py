"""Build the food composition data and its seed from TKPI 2017 and USDA SR Legacy.

    python3 build_composition.py tkpi-2017.json SR_LEGACY_CSV_DIR REPO_ROOT

Inputs
  tkpi-2017.json            parse_tkpi_pdf.py's reading of the TKPI 2017 book
  SR_LEGACY_CSV_DIR         USDA FoodData Central, SR Legacy (April 2018), CSV download
  supabase/seed/0009_tkpi_foods.sql   the app's 1,346 composition-table foods
  supabase/data/usda-fdc-mapping.csv  which USDA record lends what TKPI lacks, and why
  supabase/data/deck-foods.csv        which composition the deck foods take, and why

Outputs
  supabase/data/tkpi-2017.csv         the book, one row per food, as published
  supabase/seed/0026_food_composition.sql

Everything decided here is in the inputs or below, in words, so the dietitian can
check it: how an app food is matched to a TKPI code, which published values are
withheld as impossible, and which USDA record lends a figure to which food.
"""
import collections
import csv
import json
import os
import re
import sys
import unicodedata

TKPI_COLS = ['water_g', 'energy_kcal', 'protein_g', 'fat_g', 'carbs_g', 'fibre_g', 'ash_g',
             'calcium_mg', 'phosphorus_mg', 'iron_mg', 'sodium_mg', 'potassium_mg', 'copper_mg',
             'zinc_mg', 'retinol_mcg', 'beta_carotene_mcg', 'carotenoids_mcg', 'thiamin_mg',
             'riboflavin_mg', 'niacin_mg', 'vitamin_c_mg', 'edible_pct']
USDA_COLS = ['magnesium_mg', 'vitamin_d_mcg', 'epa_dha_mg']

# USDA SR Legacy nutrient ids, for a whole panel (a deck food TKPI does not have).
SR = {'water_g': 1051, 'energy_kcal': 1008, 'protein_g': 1003, 'fat_g': 1004, 'carbs_g': 1005,
      'fibre_g': 1079, 'ash_g': 1007, 'calcium_mg': 1087, 'phosphorus_mg': 1091, 'iron_mg': 1089,
      'sodium_mg': 1093, 'potassium_mg': 1092, 'copper_mg': 1098, 'zinc_mg': 1095,
      'retinol_mcg': 1105, 'beta_carotene_mcg': 1107, 'thiamin_mg': 1165, 'riboflavin_mg': 1166,
      'niacin_mg': 1167, 'vitamin_c_mg': 1162, 'magnesium_mg': 1090, 'vitamin_d_mcg': 1114}
EPA, DHA = 1278, 1272

# A published value above these, per 100 g edible portion, is physically impossible
# (or, for copper, entered in micrograms): it is withheld -- stored as null and named
# in `withheld` -- rather than added into anybody's day. Each limit is above the
# highest value of any common food (beef liver for copper, oysters aside for zinc).
LIMITS = {'ash_g': 60, 'potassium_mg': 6000, 'copper_mg': 15, 'zinc_mg': 20,
          'thiamin_mg': 10, 'riboflavin_mg': 10, 'niacin_mg': 60}

# New TKPI 2017 foods are numbered past the old table's ids, in book order, so
# `tkpi_id` stays non-null for every composition-table food (the picker's short
# list is the foods with none).
NEW_ID_BASE = 100000
PORTION_GRAMS = [50, 100, 150, 200, 250]


def norm(s):
    s = unicodedata.normalize('NFKD', s).lower()
    return ' '.join(re.sub(r'[^a-z0-9]+', ' ', s).split())


def app_foods(seed_path):
    seed = open(seed_path, encoding='utf-8').read()
    rows = re.findall(r"\((\d+),'((?:[^']|'')*)',([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)", seed)
    return [dict(id=int(a), name=b.replace("''", "'"), kcal=float(c), protein=float(d),
                 fat=float(e), carbs=float(f)) for a, b, c, d, e, f in rows]


def macros_agree(app, tkpi):
    """All four macros within 11% (or 0.11 g/kcal of a value under 1)."""
    for t, a in [('energy_kcal', 'kcal'), ('protein_g', 'protein'), ('fat_g', 'fat'), ('carbs_g', 'carbs')]:
        if tkpi[t] is None or abs(tkpi[t] - app[a]) > 0.11 * max(1.0, app[a]):
            return False
    return True


def match(app, tkpi):
    """App food id -> (TKPI code, how).

    1. The same name, case, punctuation and spacing aside: the same food.
    2. Otherwise the same words in another order, or one descriptive word more or
       less ("segar" and "mentah" aside) -- and only when all four macros also agree,
       so a near name can never hand one food's micronutrients to another.
    """
    by_name = collections.defaultdict(list)
    for r in tkpi:
        by_name[norm(r['name'])].append(r)
    found = {}
    for a in app:
        same = by_name.get(norm(a['name']), [])
        if len(same) == 1:
            found[a['id']] = (same[0]['code'], 'same name')
    stop = {'segar', 'mentah'}
    for a in app:
        if a['id'] in found:
            continue
        wa = set(norm(a['name']).split()) - stop
        near = []
        for r in tkpi:
            wr = set(norm(r['name']).split()) - stop
            if not wa or not wr:
                continue
            close = wa == wr or ((wa < wr or wr < wa) and len(wa ^ wr) == 1)
            if close and macros_agree(a, r):
                near.append(r)
        if len(near) == 1:
            found[a['id']] = (near[0]['code'], 'near name, macros agree')
    return found


def sr_values(sr_dir, ids):
    wanted = set(SR.values()) | {EPA, DHA}
    out = collections.defaultdict(dict)
    with open(os.path.join(sr_dir, 'food_nutrient.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            fdc, nid = int(r['fdc_id']), int(r['nutrient_id'])
            if fdc in ids and nid in wanted:
                out[fdc][nid] = float(r['amount'])
    with open(os.path.join(sr_dir, 'food.csv'), encoding='utf-8') as f:
        names = {int(r['fdc_id']): r['description'] for r in csv.DictReader(f) if int(r['fdc_id']) in ids}
    return out, names


def epa_dha_mg(v):
    if EPA not in v or DHA not in v:
        return None
    return round((v[EPA] + v[DHA]) * 1000, 1)


def sql(v):
    if v is None:
        return 'null'
    if isinstance(v, str):
        return "'" + v.replace("'", "''") + "'"
    if isinstance(v, float):
        return ('%.4f' % v).rstrip('0').rstrip('.')
    return str(v)


def array(items):
    return "'{" + ','.join(items) + "}'::text[]" if items else "'{}'::text[]"


def main():
    tkpi_json, sr_dir, root = sys.argv[1], sys.argv[2], sys.argv[3]
    tkpi = json.load(open(tkpi_json))
    by_code = {r['code']: r for r in tkpi}

    # Withhold the impossible.
    withheld_log = []
    for r in tkpi:
        r['withheld'] = []
        for col, limit in LIMITS.items():
            if r[col] is not None and r[col] > limit:
                withheld_log.append((r['code'], r['name'], col, r[col]))
                r['withheld'].append(col)
                r[col] = None
    for i, r in enumerate(tkpi, start=1):
        r['position'] = i

    app = app_foods(os.path.join(root, 'supabase/seed/0009_tkpi_foods.sql'))
    matches = match(app, tkpi)
    used = {code for code, _ in matches.values()}
    new = [r for r in tkpi if r['code'] not in used]

    mapping = list(csv.DictReader(open(os.path.join(root, 'supabase/data/usda-fdc-mapping.csv'), encoding='utf-8')))
    deck = list(csv.DictReader(open(os.path.join(root, 'supabase/data/deck-foods.csv'), encoding='utf-8')))
    ids = {int(m['fdc_id']) for m in mapping} | {int(d['fdc_id']) for d in deck if d['fdc_id']}
    values, names = sr_values(sr_dir, ids)

    for m in mapping:
        fdc = int(m['fdc_id'])
        if by_code[m['tkpi_code']]['name'] != m['tkpi_name']:
            raise SystemExit('mapping names %s as %r; the book says %r'
                             % (m['tkpi_code'], m['tkpi_name'], by_code[m['tkpi_code']]['name']))
        if names.get(fdc) != m['usda_description']:
            raise SystemExit('fdc %d is %r, not %r' % (fdc, names.get(fdc), m['usda_description']))
    for d in deck:
        if d['tkpi_code']:
            got = by_code[d['tkpi_code']]['protein_g']
        else:
            got = values[int(d['fdc_id'])].get(SR['protein_g'])
        want = float(d['deck_protein_per_100g'])
        if abs(got - want) > 0.11 * want:
            raise SystemExit('%s: source protein %s disagrees with the deck\'s %s' % (d['deck_food'], got, want))

    # --- tkpi-2017.csv ---------------------------------------------------------
    with open(os.path.join(root, 'supabase/data/tkpi-2017.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['code', 'name', 'name_en', 'reference', 'book_page'] + TKPI_COLS + ['withheld'])
        for r in tkpi:
            w.writerow([r['code'], r['name'], r['name_en'] or '', r['reference'], r['page']]
                       + ['' if r[c] is None else r[c] for c in TKPI_COLS] + [' '.join(r['withheld'])])

    # --- the seed --------------------------------------------------------------
    out = []
    p = out.append
    p('-- Seed: the food composition table, with micronutrients.')
    p('--')
    p('-- GENERATED by supabase/data/tools/build_composition.py -- do not edit by hand.')
    p('-- Sources, method and every judgement are in supabase/data/README.md.')
    p('--')
    p('-- 1. TKPI 2017 (Kemenkes RI, Tabel Komposisi Pangan Indonesia 2017), all %d foods,' % len(tkpi))
    p('--    per 100 g edible portion, as published; %d impossible values withheld.' % len(withheld_log))
    p('-- 2. %d of the app\'s %d composition-table foods are TKPI 2017 foods and take its' % (len(matches), len(app)))
    p('--    code, figures and micronutrients; the other %d keep their macros and have no' % (len(app) - len(matches)))
    p('--    micronutrients. %d TKPI 2017 foods the app did not have are added.' % len(new))
    p('-- 3. Magnesium, vitamin D and EPA+DHA, which TKPI does not carry, from USDA')
    p('--    FoodData Central (SR Legacy) for %d foods, each mapping named and explained.' % len(mapping))
    p('-- 4. Five programme deck foods take a composition whose protein agrees with the deck.')
    p('--')
    p('-- Re-runnable: every write is keyed, so a second run changes nothing.')
    p('')
    p('drop table if exists pg_temp.tkpi_2017;')
    p('create temporary table tkpi_2017 (')
    p('  code text primary key, name text not null, name_en text, reference text, position integer not null,')
    p('  ' + ', '.join('%s numeric' % c for c in TKPI_COLS) + ',')
    p('  withheld text[] not null')
    p(');')
    p('insert into tkpi_2017 values')
    rows = []
    for r in tkpi:
        rows.append('(' + ', '.join([sql(r['code']), sql(r['name']), sql(r['name_en']), sql(r['reference']),
                                     str(r['position'])] + [sql(r[c]) for c in TKPI_COLS]
                                    + [array(r['withheld'])]) + ')')
    p(',\n'.join(rows) + ';')
    p('')
    p("-- The app's own composition-table foods (seed 0009, keyed on tkpi_id) that are")
    p('-- TKPI 2017 foods. "same name" or "near name, macros agree": see the README.')
    p('drop table if exists pg_temp.app_tkpi;')
    p('create temporary table app_tkpi (tkpi_id integer primary key, code text not null);')
    p('insert into app_tkpi values')
    p(',\n'.join('(%d, %s)' % (k, sql(v[0])) for k, v in sorted(matches.items())) + ';')
    p('')
    p('update public.food_items fi')
    p('   set tkpi_code = a.code,')
    p('       name_en = coalesce(fi.name_en, t.name_en)')
    p('  from app_tkpi a join tkpi_2017 t on t.code = a.code')
    p(" where fi.tkpi_id = a.tkpi_id and fi.source = 'tkpi'")
    p('   and fi.tkpi_code is distinct from a.code;')
    p('')
    p("-- TKPI 2017 foods the app did not have. Same shape as seed 0009's: source 'tkpi',")
    p('-- no guidance, pork marked by name, five portions from 50 g to 250 g.')
    p('insert into public.food_items (name_id, name_en, guidance, is_pork, source, tkpi_id, tkpi_code)')
    p("select t.name, t.name_en, null, t.name ilike '%babi%', 'tkpi', " + str(NEW_ID_BASE) + ' + t.position, t.code')
    p('  from tkpi_2017 t')
    p(' where not exists (select 1 from app_tkpi a where a.code = t.code)')
    p('on conflict (tkpi_id) do nothing;')
    p('')
    p('insert into public.food_portions (food_id, label, grams, source_note, is_default)')
    p("select fi.id, g.grams || ' g', g.grams, 'TKPI 2017 (Kemenkes), per 100 g, scaled', g.grams = 100")
    p('  from public.food_items fi')
    p('  join tkpi_2017 t on t.code = fi.tkpi_code')
    p(' cross join (values ' + ', '.join('(%d)' % g for g in PORTION_GRAMS) + ') as g(grams)')
    p(' where fi.tkpi_id > ' + str(NEW_ID_BASE))
    p('on conflict (food_id, label) do nothing;')
    p('')
    p("-- TKPI 2017's macros for every TKPI food's portions. Where the book has no figure")
    p('-- the portion keeps the one it had.')
    p('update public.food_portions fp')
    p('   set kcal      = coalesce(round(t.energy_kcal * fp.grams / 100.0, 1), fp.kcal),')
    p('       carbs_g   = coalesce(round(t.carbs_g     * fp.grams / 100.0, 1), fp.carbs_g),')
    p('       protein_g = coalesce(round(t.protein_g   * fp.grams / 100.0, 1), fp.protein_g),')
    p('       fat_g     = coalesce(round(t.fat_g       * fp.grams / 100.0, 1), fp.fat_g),')
    p("       source_note = 'TKPI 2017 (Kemenkes), per 100 g, scaled'")
    p('  from public.food_items fi join tkpi_2017 t on t.code = fi.tkpi_code')
    p(" where fp.food_id = fi.id and fi.source = 'tkpi' and fp.grams is not null;")
    p('')
    cols = ', '.join(TKPI_COLS)
    tcols = ', '.join('t.' + c for c in TKPI_COLS)
    sets = ', '.join('%s = excluded.%s' % (c, c) for c in TKPI_COLS)
    p('-- Every TKPI food\'s composition.')
    p('insert into public.food_nutrients (food_id, source, tkpi_code, tkpi_reference, ' + cols + ', withheld)')
    p("select fi.id, 'tkpi-2017', t.code, nullif(t.reference, ''), " + tcols + ', t.withheld')
    p('  from public.food_items fi join tkpi_2017 t on t.code = fi.tkpi_code')
    p('on conflict (food_id) do update set source = excluded.source, tkpi_code = excluded.tkpi_code,')
    p('  tkpi_reference = excluded.tkpi_reference, ' + sets + ', withheld = excluded.withheld;')
    p('')
    p('-- Deck foods that take a TKPI composition (supabase/data/deck-foods.csv). Their')
    p("-- portions keep the deck's own figures; only the micronutrients come from here.")
    for d in deck:
        if not d['tkpi_code']:
            continue
        p('insert into public.food_nutrients (food_id, source, tkpi_code, tkpi_reference, ' + cols + ', withheld)')
        p("select fi.id, 'tkpi-2017', t.code, nullif(t.reference, ''), " + tcols + ', t.withheld')
        p('  from public.food_items fi join tkpi_2017 t on t.code = %s' % sql(d['tkpi_code']))
        p(' where fi.name_id = %s and fi.source = %s' % (sql(d['deck_food']), sql(d['deck_source'])))
        p('on conflict (food_id) do update set source = excluded.source, tkpi_code = excluded.tkpi_code,')
        p('  tkpi_reference = excluded.tkpi_reference, ' + sets + ', withheld = excluded.withheld;')
    p('')
    p('-- Deck foods TKPI does not have: the whole composition from USDA.')
    whole_cols = [c for c in TKPI_COLS if c in SR] + USDA_COLS
    for d in deck:
        if d['tkpi_code']:
            continue
        fdc = int(d['fdc_id'])
        v = values[fdc]
        vals = [v.get(SR[c]) if c in SR else None for c in whole_cols[:-1]] + [epa_dha_mg(v)]
        p('insert into public.food_nutrients (food_id, source, usda_fdc_id, usda_description, '
          + ', '.join(whole_cols) + ')')
        p("select fi.id, 'usda-fdc', %d, %s, %s" % (fdc, sql(names[fdc]), ', '.join(sql(x) for x in vals)))
        p('  from public.food_items fi')
        p(' where fi.name_id = %s and fi.source = %s' % (sql(d['deck_food']), sql(d['deck_source'])))
        p('on conflict (food_id) do update set source = excluded.source, usda_fdc_id = excluded.usda_fdc_id,')
        p('  usda_description = excluded.usda_description, '
          + ', '.join('%s = excluded.%s' % (c, c) for c in whole_cols) + ';')
    p('')
    p('-- What TKPI does not carry -- magnesium, vitamin D, EPA+DHA -- lent by USDA where a')
    p('-- record fits (supabase/data/usda-fdc-mapping.csv). A figure USDA does not give')
    p('-- stays null.')
    p('drop table if exists pg_temp.usda_lent;')
    p('create temporary table usda_lent (tkpi_code text primary key, fdc_id integer not null,')
    p('  description text not null, magnesium_mg numeric, vitamin_d_mcg numeric, epa_dha_mg numeric);')
    p('insert into usda_lent values')
    lent = []
    for m in mapping:
        fdc = int(m['fdc_id'])
        v = values[fdc]
        lent.append('(%s, %d, %s, %s, %s, %s)' % (sql(m['tkpi_code']), fdc, sql(names[fdc]),
                                                  sql(v.get(SR['magnesium_mg'])), sql(v.get(SR['vitamin_d_mcg'])),
                                                  sql(epa_dha_mg(v))))
    p(',\n'.join(lent) + ';')
    p('')
    p('update public.food_nutrients fn')
    p('   set magnesium_mg = u.magnesium_mg, vitamin_d_mcg = u.vitamin_d_mcg, epa_dha_mg = u.epa_dha_mg,')
    p('       usda_fdc_id = u.fdc_id, usda_description = u.description')
    p('  from usda_lent u')
    p(" where fn.tkpi_code = u.tkpi_code and fn.source = 'tkpi-2017';")
    p('')
    open(os.path.join(root, 'supabase/seed/0026_food_composition.sql'), 'w', encoding='utf-8').write('\n'.join(out))

    # --- the report the README quotes -----------------------------------------
    how = collections.Counter(h for _, h in matches.values())
    print('TKPI 2017 foods:', len(tkpi))
    print('app foods:', len(app), 'matched:', len(matches), dict(how), 'unmatched:', len(app) - len(matches))
    print('TKPI codes shared by two app foods:', sum(1 for n in collections.Counter(c for c, _ in matches.values()).values() if n > 1))
    print('new TKPI foods added:', len(new))
    print('withheld:', len(withheld_log))
    for row in withheld_log:
        print('   ', row)
    revised = []
    app_by_id = {a['id']: a for a in app}
    for k, (code, how_) in matches.items():
        a, t = app_by_id[k], by_code[code]
        if not macros_agree(a, t):
            revised.append((a['name'], code, (a['kcal'], a['protein'], a['fat'], a['carbs']),
                            (t['energy_kcal'], t['protein_g'], t['fat_g'], t['carbs_g'])))
    print('foods whose macros TKPI 2017 revises by more than 11%:', len(revised))
    for row in revised:
        print('   ', row)
    print('USDA mappings:', len(mapping), 'deck foods:', len(deck))
    for m in mapping:
        v = values[int(m['fdc_id'])]
        print('   ', m['tkpi_code'], m['tkpi_name'][:28], '| Mg', v.get(SR['magnesium_mg']),
              'D', v.get(SR['vitamin_d_mcg']), 'EPA+DHA', epa_dha_mg(v))


if __name__ == '__main__':
    main()
