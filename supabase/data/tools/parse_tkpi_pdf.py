"""Read the TKPI 2017 book into one row per food, per 100 g edible portion (BDD).

    python3 parse_tkpi_pdf.py TKPI-2017.pdf tkpi-2017.json

The book is the Ministry of Health's own PDF (Kemenkes RI, *Tabel Komposisi Pangan
Indonesia 2017*, ISBN 978-602-416-407-2), linked from repository.kemkes.go.id/book/777.
Needs pdfplumber.

Why positions and not text: a narrow cell can wrap ("16" over "4" is 164 mg of
vitamin C), a missing value is sometimes "-" and sometimes an empty cell, and long
names wrap above and below their row. So each page's units row fixes the column
centres, every value goes to the nearest column, every fragment to the food row
whose code is nearest vertically, and a cell's fragments are joined top to bottom.

The table pages give the 22 values; the index pages (section 5) give an English
name for most raw foods.
"""
import json
import re
import sys

import pdfplumber

COLS = ['water_g', 'energy_kcal', 'protein_g', 'fat_g', 'carbs_g', 'fibre_g', 'ash_g',
        'calcium_mg', 'phosphorus_mg', 'iron_mg', 'sodium_mg', 'potassium_mg', 'copper_mg',
        'zinc_mg', 'retinol_mcg', 'beta_carotene_mcg', 'carotenoids_mcg', 'thiamin_mg',
        'riboflavin_mg', 'niacin_mg', 'vitamin_c_mg', 'edible_pct']
UNITS = {'(g)', '(Kal)', '(mg)', '(mcg)'}
CODE = re.compile(r'^[A-Z][RP]\d{3}$')
NUM = re.compile(r'^-?\d+(?:[.,]\d+)?$')
FRAG = re.compile(r'^[\d.,]+$')
# The study the book cites for a food ("KZGMI-2001"), sometimes printed left of its column.
SOURCE = re.compile(r'^(DABM|DKBM|KZG\w*|KGZ\w*|BKP|FCTEA|OKN)(-.*)?$|^(1964|1990|l990|2001|1993|1972|1992|60/64)$')


def centre(w):
    return (w['x0'] + w['x1']) / 2


def middle(w):
    return (w['top'] + w['bottom']) / 2


def table_pages(pdf):
    foods, last_bdd = [], None
    for pno, page in enumerate(pdf.pages, start=1):
        words = page.extract_words(x_tolerance=1.5)
        units = [w for w in words if w['text'] in UNITS]
        if len(units) < 21:
            continue
        lines = {}
        for w in units:
            lines.setdefault(round(w['top']), []).append(w)
        row = sorted(max(lines.values(), key=len), key=lambda w: w['x0'])
        if len(row) != 21:
            raise SystemExit('page %d: units row has %d labels' % (pno, len(row)))
        centres = [centre(w) for w in row]
        header_bottom = max(w['bottom'] for w in row)
        # BDD (%) is printed vertically; its column is the numbers right of vitamin C.
        right = sorted(centre(w) for w in words
                       if w['top'] > header_bottom and NUM.match(w['text']) and centre(w) > centres[-1] + 12)
        if right:
            last_bdd = right[len(right) // 2]
        centres.append(last_bdd)
        first_value_left = row[0]['x0'] - 6
        source_left = next(w['x0'] for w in words if w['text'] == 'SUMBER') - 4

        body = [w for w in words if w['top'] > header_bottom + 1]
        anchors = sorted((w for w in body if CODE.match(w['text']) and w['x0'] < 60), key=middle)
        recs = [{'code': a['text'], 'y': middle(a), 'name': [], 'source': [], 'cells': {}, 'page': pno}
                for a in anchors]
        for w in body:
            if not recs or (CODE.match(w['text']) and w['x0'] < 60):
                continue
            y = middle(w)
            rec = min(recs, key=lambda r: abs(r['y'] - y))
            if abs(rec['y'] - y) > 14:
                continue  # page furniture: running titles, page numbers
            if w['x1'] < first_value_left:
                side = 'source' if w['x0'] >= source_left or SOURCE.match(w['text']) else 'name'
                rec[side].append((y, w['x0'], w['text']))
                continue
            if not (FRAG.match(w['text']) or w['text'] == '-'):
                raise SystemExit('page %d, %s: unexpected %r' % (pno, rec['code'], w['text']))
            i = min(range(22), key=lambda k: abs(centres[k] - centre(w)))
            if abs(centres[i] - centre(w)) > 18:
                raise SystemExit('page %d, %s: %r between columns' % (pno, rec['code'], w['text']))
            rec['cells'].setdefault(COLS[i], []).append((y, w['text']))

        for r in recs:
            values = {}
            for c in COLS:
                text = ''.join(t for _, t in sorted(r['cells'].get(c, [])))
                if text in ('', '-'):
                    values[c] = None
                elif NUM.match(text):
                    values[c] = float(text.replace(',', '.'))
                else:
                    raise SystemExit('%s %s: %r' % (r['code'], c, text))
            reading = lambda s: (round(s[0] / 4), s[1])  # noqa: E731 -- line, then left to right
            foods.append({
                'code': r['code'],
                'name': ' '.join(t for *_, t in sorted(r['name'], key=reading)),
                'reference': ''.join(t for *_, t in sorted(r['source'], key=reading))
                .replace('l990', '1990').replace('KGZMI', 'KZGMI'),
                'page': r['page'],
                **values,
            })
    return foods


def english_names(pdf_path):
    """Section 5's index: code, name, species, genus, family, English name."""
    import subprocess
    text = subprocess.run(['pdftotext', '-layout', '-f', '70', '-l', '135', pdf_path, '-'],
                          capture_output=True, text=True, check=True).stdout
    names = {}
    for line in text.split('\n'):
        m = re.match(r'^\s*([A-Z][RP]\d{3})\s{2,}(.*)$', line)
        if not m:
            continue
        parts = re.split(r'\s{2,}', m.group(2).strip())
        # Only a clean five-column row: a wrapped Latin name shifts the columns and
        # the last field is then a family, not an English name.
        if len(parts) == 5 and not parts[-1].endswith('ae') and not re.match(r'^[A-Z]{3}\d', parts[-1]):
            names[m.group(1)] = parts[-1]
    return names


def main():
    pdf_path, out = sys.argv[1], sys.argv[2]
    with pdfplumber.open(pdf_path) as pdf:
        foods = table_pages(pdf)
    en = english_names(pdf_path)
    for f in foods:
        f['name_en'] = en.get(f['code'])
    codes = [f['code'] for f in foods]
    if len(codes) != len(set(codes)):
        raise SystemExit('duplicate codes')
    json.dump(foods, open(out, 'w'), ensure_ascii=False, indent=0)
    print('%d foods, %d with an English name' % (len(foods), sum(1 for f in foods if f['name_en'])))


if __name__ == '__main__':
    main()
