# Food composition data

Where every figure in `food_nutrients` (migration `20261205000001_food_composition`,
seed `0026_food_composition.sql`) comes from, what was decided along the way, and
how to build it again. Written for the dietitian to check: each judgement call is
listed here or in a CSV, in words.

| File | What it is |
|---|---|
| `tkpi-2017.csv` | The TKPI 2017 book, one row per food (1,146), per 100 g edible portion, as published. `withheld` names the columns set aside as impossible (below) |
| `usda-fdc-mapping.csv` | 53 TKPI foods that borrow magnesium, vitamin D and EPA+DHA from a USDA record, each with the reason it is the right record |
| `deck-foods.csv` | Which composition each programme deck food takes, and the protein check that allowed it |
| `tools/parse_tkpi_pdf.py` | Reads the book's PDF into JSON |
| `tools/build_composition.py` | Matches, checks, and writes `tkpi-2017.csv` and seed `0026` |

## Sources

**1. TKPI 2017, the main source.** Kementerian Kesehatan RI, *Tabel Komposisi
Pangan Indonesia 2017*, ISBN 978-602-416-407-2. The Ministry of Health's
repository lists it at <https://repository.kemkes.go.id/book/777>, which links
the PDF. 135 pages, 1,146 foods, 22 figures each per 100 g of the edible portion
(BDD): water, energy, protein, fat, carbohydrate, fibre, ash, calcium,
phosphorus, iron, sodium, potassium, copper, zinc, retinol, beta-carotene, total
carotene, thiamin, riboflavin, niacin, vitamin C, and the edible percentage.
Codes are a group letter, `R` (raw) or `P` (processed), and three digits:
`DR008` is Bayam, segar. TKPI has no magnesium, vitamin D or omega-3 column.

**2. USDA FoodData Central, SR Legacy (April 2018), the fallback.** Public
domain (CC0). Download page: <https://fdc.nal.usda.gov/download-datasets>, file
`FoodData_Central_sr_legacy_food_csv_2018-04.zip`. Used only for what TKPI does
not carry -- magnesium (nutrient 1090), vitamin D (1114, µg) and EPA + DHA
(1278 + 1272, g, stored in mg) -- and for three deck foods TKPI does not list.

**Not used: panganku.org.** It is TKPI online, and was tried first. Its food
pages truncate figures to whole numbers, show a missing figure as 0, and
disagreed with the book on values checked against it, so the book's PDF was
parsed instead.

**Not yet: OpenFoodFacts.** The brief puts barcode and packaged-food lookup in
a later phase. Scanning needs a camera module, which means a new native build,
not an OTA update.

## Method

**Reading the book.** The tables are read by position, not as text: a narrow
cell can wrap ("16" over "4" is 164 mg of vitamin C), a missing value is
sometimes "-" and sometimes blank, and long names wrap around their row. Each
page's units row fixes the column centres; every number goes to the nearest
column and the nearest food code. Two misprints are corrected on the way in:
`l990` (letter l) to `1990`, and `KGZMI` to `KZGMI`. English names come from the
book's index pages where it gives one (466 foods).

**A missing figure is null, never zero.** "-" and blank cells are stored as
null. But the book also **prints 0 where a figure was plainly not analysed** --
Beras giling var pelita (`AR002`) has potassium, copper, zinc, riboflavin and
niacin all `0.0`. Those are kept as published, so a day's total counts them as
zero. This is one more reason every micronutrient total is a floor.

**Withheld: 27 values no food can have.** Stored as null and named in
`food_nutrients.withheld`, so nothing impossible is added into a day. The
limits per 100 g: ash 60 g, potassium 6,000 mg, copper 15 mg, zinc 20 mg,
thiamin 10 mg, riboflavin 10 mg, niacin 60 mg.

- Copper (19), almost all clearly entered in µg rather than mg: Apel malang
  `ER003` 110.2, Apel `ER004` 124.2, Arbai `ER005` 63.5, Buah nona `ER015`
  325.7, Duwet `ER024` 191.3, Jeruk bali `ER035` 171.3, Jeruk garut-keprok
  `ER037` 169.3, Jeruk manis `ER039` 160.0, Jeruk ragi `ER041` 155.0, Kawista
  `ER042` 308.4, Nangka masak pohon `ER071` 246.6, Pisang mas `ER087` 195.8,
  Kacang tanah sangan `CR031` 520.4, Kacang kedelai goreng `CP006` 26.3, Tepung
  kacang kedelai `CP086` 4,303.45, Tekokak kering `DR153` 1,044.2, Terung
  panjang kukus `DP019` 67.1, Ikan teri `GR068` 305.2, Ikan sale lais `GP032`
  17.6.
- Zinc (3): Kacang merah kering `CR024` 42.0, Kacang kedelai goreng `CP006`
  60.0, Gula aren `MP005` 26.4.
- Potassium: Kacang kedelai goreng `CP006` 11,890. Ash: Tempe bongkrek `CP070`
  146.3 g (more than the 100 g it is measured in). Thiamin: Cengkeh `NR016` 200.
  Riboflavin: Kacang tanah sangan `CR031` 29.47. Niacin: Durian `ER023` 136.5.

**Matching the app's 1,346 foods to TKPI codes.** The app's composition foods
(seed `0009`) came from an older digitisation of the table with its own row
ids and no official codes. An app food takes a TKPI code when:

1. its name, normalised (case, spaces, punctuation), is a TKPI name -- 823
   foods; or
2. its words are the TKPI food's words, or one word more or fewer ("segar" and
   "mentah" aside), **and** all four macros agree within 11% -- 192 foods.

1,015 matched. 51 TKPI codes are shared by two app foods, because the older
table listed some foods twice ("Beras Ketan Putih" and "Beras Ketan Putih
tumbuk" are one food with one figure); both rows take the code. **331 app
foods matched nothing** and keep their macros with no micronutrients.
**183 TKPI 2017 foods the app lacked are added**, with the same five portions
(50-250 g) as the rest, `tkpi_id` 100000 + their position in the book, and pork
marked by name (none of the 183 is pork).

**Every matched food's portions take TKPI 2017's macros.** For 801 of the 823
exact-name matches the old and new macros agree within 11%. Where the book has
no figure the portion keeps its old one. These 23 change by more than 11%, so
**past days that logged them will total differently** (kcal, protein, fat,
carbohydrate per 100 g, before → after):

| Food | Code | Before | After |
|---|---|---|---|
| Bayam segar | DR008 | 36, 3.5, 0.5, 6.5 | 16, 0.9, 0.4, 2.9 |
| Bika Ambon | AP035 | 225.7, 3.0, 0.3, 52.9 | 199, 2.1, 1.5, 44.4 |
| Coklat Manis batang | MP001 | 472, 2.0, 29.8, 62.7 | 527, 2.0, 29.8, 62.7 |
| Coklat Pahit batang | MP002 | 504, 5.5, 52.9, 29.2 | 615, 5.5, 42.6, 29.2 |
| Coklat Susu batang | MP003 | 381, 9.0, 35.0, 53.6 | 565, 9.0, 35.0, 53.6 |
| Cuka | NP004 | 12, 0.1, 0.1, 5.0 | 21, 0.1, 0.1, 5.0 |
| Ikan Gabus segar | GR025 | 74, 25.2, 1.7, 0.0 | 80, 16.2, 0.5, 2.6 |
| Kacang Tanah Rebus | CP013 | 385, 14.0, 31.0, 13.0 | 220, 10.6, 18.0, 8.0 |
| Kecap | NP005 | 46, 5.7, 1.3, 9.0 | 71, 5.7, 1.3, 9.0 |
| Kool Merah kool putih | DR114 | 24, 1.4, 0.2, 5.3 | 29, 1.4, 0.2, 5.3 |
| Melase | MP013 | 276, 0.0, 0.1, 71.0 | 276, *no figure* (keeps 0.0), 0.1, 71.0 |
| Minyak Wijen | KR013 | 902, 0.0, 100.0, 0.0 | 881, 0.2, 99.7, 0.0 |
| Onde-onde | AP094 | 288.6, 8.3, 8.9, 44.3 | 336, 4.0, 9.8, 57.9 |
| Petis Ikan | NP006 | 161, 20.0, 0.2, 24.0 | 165, 20.0, 0.2, 20.8 |
| Pisang gapi segar | ER077 | 127, 2.1, 0.3, 31.1 | 131, 1.6, 0.1, 31.1 |
| Pisang goroho segar | ER078 | 115, 1.9, 0.2, 27.9 | 119, 1.5, 0.2, 27.9 |
| Pisang hijau segar | ER079 | 117, 2.0, 0.3, 28.9 | 121, 1.0, 0.1, 28.9 |
| Saos Tomat | NP009 | 98, 2.0, 0.4, 24.5 | 110, 2.0, 0.4, 24.5 |
| Semur Jengkol | DP057 | 192.5, 4.5, 6.0, 30.3 | 212, 6.0, 10.0, 29.1 |
| Tepung Gaplek | BP066 | 363, 1.1, 0.5, 88.2 | 345, 2.4, 0.4, 83.1 |
| Tepung Terigu | AP025 | 365, 8.9, 1.3, 77.3 | 333, 9.0, 1.0, 77.2 |
| Terasi Merah | NP013 | 174, 30.0, 3.5, 3.5 | 174, 30.0, 3.5, 5.6 |
| Wortel Segar | DR166 | 42, 1.2, 0.6, 9.3 | 36, 1.0, 0.6, 7.9 |

**USDA lends what TKPI lacks, for 53 foods.** Fish, seafood, eggs, dairy,
liver, tempe and tahu: the foods where magnesium, vitamin D and the omega-3s
matter and a USDA record is the same species or the same food.
`usda-fdc-mapping.csv` gives each record and why. The judgement calls:

- **No USDA record for Indian mackerel** (kembung, *Rastrelliger*). It takes
  Pacific and jack mackerel (`173672`), the same family. Its EPA+DHA, 1,441 mg
  per 100 g, sits with the guidelines' "~1,500 mg". Layang and selar (scads,
  jacks) take the same record, which includes jacks.
- **No raw sardine in USDA.** Sarden, lemuru and tembang (*Sardinella*) take
  Atlantic herring (`175116`), the same family; canned sardines take USDA's
  canned-in-oil sardine, because TKPI's 27 g fat means oil-packed.
- **Tongkol** (*Euthynnus*/*Auxis*) takes skipjack (`175156`), the nearest
  lean tuna; cakalang is skipjack.
- **Milk and milk powder take the unfortified USDA record**, so vitamin D is not
  overstated. Many Indonesian milk powders are fortified; a fortified brand
  would need its label, which is what OpenFoodFacts is for.
- Where USDA itself has no figure (milkfish vitamin D and EPA+DHA, evaporated
  milk vitamin D), the food has none.

**The deck foods.** The programme decks' own foods keep their own portions and
macros; only micronutrients are added, and only where the composition's
protein agrees with the deck's within 11% (`deck-foods.csv`):

| Deck food | Composition | Protein per 100 g, source vs deck |
|---|---|---|
| Ikan kembung | TKPI `GR050` + USDA `173672` | 21.3 vs 22 |
| Tempe | TKPI `CP077` + USDA `174272` | 20.8 vs 19 |
| Ayam dada | USDA `171077` (TKPI has no breast) | 22.5 vs 24 |
| Greek yogurt | USDA `171304` | 9.0 vs 10 |
| Canned tuna | USDA `171986` (light, in water) | 25.5 vs 25.9 |

The Week 1 deck's carbohydrate foods are **not** linked: the deck's portions
do not agree with TKPI's (Nasi putih is 260 kcal per 200 g in the deck, 130
per 100 g; TKPI's nasi is 180 per 100 g), and the deck is the programme's
word. Linking them is the dietitian's call.

## What a recall day adds up

`compute_recall_nutrition` keeps its four macros exactly as before (all or
nothing: one food without a figure leaves the total blank). Alongside them it
writes 13 micronutrients to `recall_nutrition.micronutrients`, each as
`{"total", "counted", "missing"}`: the sum over the day's foods that have a
figure, and how many do and do not. A food with no composition row (a deck
food not linked, an unmatched app food) counts as missing. When `missing` is
above zero the total is a floor, and the screen says "2 of 3 foods" beside it.

The athlete's recall screen shows the figures and nothing else: no target, no
"low", no colour for good or bad.

## Rebuilding

```bash
pip install pdfplumber
```

Download the TKPI 2017 PDF from the Kemenkes repository link above, and the
SR Legacy CSV zip from the FDC download page, then unzip it.

```bash
python3 supabase/data/tools/parse_tkpi_pdf.py TKPI-2017.pdf tkpi-2017.json
```

```bash
python3 supabase/data/tools/build_composition.py tkpi-2017.json FoodData_Central_sr_legacy_food_csv_2018-04 .
```

The build stops if a mapping's TKPI name or USDA description does not match
its source exactly, or a deck food's protein disagrees by more than 11%. It
prints a report: the matches, the withheld values, the revised macros and the
USDA figures lent. Re-running it on the same inputs gives the same files.

`mobile/src/lib/__tests__/schema.test.ts` checks the committed files: 1,146
unique codes, nothing above the limits, every mapping's name matching the
book, every deck link's protein within 11%, and the deck portions untouched.

## For the dietitian to check

- The 53 USDA mappings, above all the species substitutions (kembung, sardine,
  tongkol).
- The 27 withheld values: whether any should be kept, or corrected (copper
  divided by 1,000).
- The book's printed zeros for unanalysed figures.
- Whether the Week 1 deck's carbohydrate foods should take TKPI figures.
- Whether athletes should see these figures at all, or only the coach.
