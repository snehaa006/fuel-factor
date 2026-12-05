# Database

Supabase project `fuel-factor` (`nprvrlpkdrgckzceyryc`), region `ap-southeast-1`
Singapore — about 30 ms from Jakarta.

## The two tiers

**Research tables mirror the programme's Google tracker column for column.**
`participants`, `daily_logs`, `recalls`, `assessments`, `weekly_logs`. The CSV
export reads only these five, and nothing the app invents is ever added to them.
`weekly_logs` (27 November) is the WEEKLY LOG tab -- the Sunday check-in Theo
collected on WhatsApp, now answered in the app -- one row per athlete per week. A new field goes
into their workbook first and here second.

**App tables carry what the product needs and the study does not record.**
`teams`, `team_members`, `participant_profiles`, `food_items`, `food_portions`,
`log_items`, `training_sessions`, `weekly_challenges`, `challenge_completions`,
`advice_rules`, `lesson_cards`, `lesson_points`, `badges`, `recall_nutrition`,
`checkin_questions` (each week's behaviour question for the check-in).
None of it is exported, and the whole tier could be dropped without touching a
research column.

`recall_nutrition` is the newest case and the same argument as
`training_sessions`. The dietitian asked for calories, carbohydrate, protein and
fat to be computed from a recall's free text — *"This will be backend. This is
not manual calculation"* — and the RECALL sheet has one column for it,
`est_calories`, which holds hand-typed estimates. Computed figures land in a
table of their own keyed on the recall, so the export cannot pick one up and
present it as something the study collected. **It is written by
`compute_recall_nutrition` and by nothing else**: there is no insert or update
policy, so a phone cannot put a carbohydrate figure in by hand.

`training_sessions` is the clearest case of why the split exists. Two advice
rules are written against a training session — "2 to 3 hours before", "refuel
within 30 minutes" — so the app has to know when the session was. The tracker
has no column for it, so it is a table of its own rather than two more columns
on `daily_logs`, and the export never sees it.

## What is deliberately empty

| Column | Why |
|---|---|
| `daily_logs.dq_score` | The sheet names the column and states no formula. A diet quality score is nutrition, so the app does not invent one. |
| `food_portions.protein_g`, `fat_g` | The Week 1 deck gives neither for any food. Fill from TKPI, never from an estimate. |
| `food_portions.kcal`/`carbs_g` on 7 of 15 foods | The deck lists them with guidance but no figures. |
| `advice_rules.reviewed_by` | Null means a seed rule. The dietitian's name here is what clears a rule for the real programme. |
| `day_type` has no `game` | Their Day Type column only ever holds `training` or `rest`. The deck gives a game-day carb band, and the Learn page shows it because that page is their material — but showing the deck is not adding a value to their schema. |
| `challenge_completions.photo_path` | Null until the athlete adds a photo. It holds a storage path, never a URL — a URL in the database would outlive the policy meant to guard it. |
| Lessons for weeks 2 to 4 | Only week 1 has been written. A week with no `lesson_cards` rows shows locked, so seeding a week is all it takes to unlock it. |
| `recall_nutrition.kcal`, `carbs_g`, `protein_g`, `fat_g` | `compute_recall_nutrition` computes nothing yet and says so in `method` and `note`. Turning a recall's free text into grams needs the Jakarta composition tables; this database has carbohydrate for seven foods and no protein or fat for any. A zero would assert an athlete ate none. |
| `recalls.est_calories` | Still the sheet's hand-typed estimate. The app never writes it: replacing it with a computed figure is a decision about a column the export reads, not a side effect of the stub. |
| `teams.programme_starts_on` | Required of every team created since `20261102000001`, and only movable after that — `create_team` refuses a null and `set_programme_start` refuses to clear one. The column stays nullable because teams predating that migration exist and the app will not invent a date for them; it reads a null as "not set yet" and holds those athletes to their baseline recall. Everything is counted from this date: the follow-up recall four weeks later, and the day logging opens at all. |

## The two codes, and why one of them is revoked

`teams.join_code` is handed out; `teams.coach_code` makes another coach. The
read policy on `teams` lets any member select the row, and an athlete is a
member — so `select coach_code from teams` answered for them. `claim_coach`
refuses a device already holding an athlete, so they could not promote the phone
in their hand; they could read the code and use it on a second install.

Closing it took two goes, and the first one is worth knowing about.
`20261101000001` wrote `revoke select (coach_code) on public.teams from
authenticated`, which removes a *column-level* grant — and Supabase grants
`select` on every public table to `anon` and `authenticated` at **table
level**, which covers every column. The statement succeeded and changed
nothing.

`20261101000004` does it the other way round and is what actually works:

```sql
revoke select on public.teams from authenticated, anon;
grant select (id, name, join_code, created_at, created_by, programme_starts_on)
  on public.teams to authenticated;
```

Now `select coach_code from teams` and `select *` are both refused for
`authenticated`, `anon` holds nothing on the table at all, and the six columns
the app actually reads are unchanged. A coach reads their own code through
`my_team()`, which is security definer and answers only a coach.

If you ever touch grants on `teams`, re-run:

```sql
select has_column_privilege('authenticated','public.teams','coach_code','SELECT');  -- must be false
```

Both codes are generated by `private.new_code`, never chosen. A coach picking a
join code picks a guessable one, and a guessable join code is a stranger reading
a roster of named minors through `team_roster`. The alphabet omits 0/O and
1/I/L, because these get typed off a WhatsApp message and read out across a
pitch.

## Writing a participant row from the app

`join_team` is the only route by which a `participants` row is created from a
phone, and `participants` gains no insert policy — the same shape
`claim_participant` has. It takes the PARTICIPANTS sheet's own columns and no
others, generates the `participant_code` rather than accepting one (a joiner
typing `T-01` would be typing Theo's real row), and refuses without the app's
consent argument.

`consent_signed` and `consent_ack_at` stay separate records. The first is the
programme's parental form signed on paper, which the joiner is *reporting* on;
the second is the app's own gate. Writing one from the other would put an app
event into the study's record dressed as a collected fact.

## The challenge photo

`challenge-photos` is a **private** bucket: 5 MB, image MIME types only,
nothing served from a public URL. The app holds an object path and asks for a
signed URL that expires in five minutes.

The path is `<participant_id>/<challenge_id>/<date>.<ext>`, so the first
folder is the owner and the policy checks it against the caller's own
participant — not against anything the client claimed.

**A coach can read the completion row and not the image.** A tick on a log is
what the coach dashboard is for; a photo of a 14-year-old is not, nobody
asked for it, and it cannot be un-shared afterwards. Four tests assert this,
including that no storage policy mentions a coach.

## The leaderboard

`team_leaderboard(p_today, p_days)` is the squad's standings. It exists as a
function rather than a query because row level security lets an athlete read
their own `daily_logs` and nobody else's -- which is correct, and makes a
leaderboard impossible to assemble on the client.

**It ranks on logging consistency and on nothing else.** The athletes are 14 to
16 years old, so a board sorted by weight, waist or calf circumference is a
safeguarding failure; the return type is where that is enforced, because it
carries a participant code, a first name, a day count and two booleans and has
no column a measurement could travel in. Six tests in
`mobile/src/lib/__tests__/schema.test.ts` fail if that list grows.

Diet quality is the brief's other permitted axis and is deliberately absent:
`dq_score` has no formula, and ranking minors on a scale the app invented would
be worse than ranking them on nothing. When the dietitian supplies one it is a
second column here and a second sort key.

`p_today` is the caller's date, not `current_date`, because the app's day is a
Jakarta wall clock and the server's is UTC -- at one in the morning in Jakarta
those are different days and the athlete who just logged would not be lit. A
caller who passes a date of their own moves the window for everybody in it
equally, so there is nothing to win by it.

It takes no join code, unlike `team_roster`: it answers only about the team the
caller's own claimed athlete belongs to, so a device cannot ask about a squad
it has not joined. A device that has claimed nobody gets no rows.

A coach has no `participant_profiles` row, so they get no rows either. The
coach's view of the squad is the dashboard, which is still to be built.

## Badges

`badges` holds the definitions; nothing holds the awards. A badge is earned
when the athlete's own rows satisfy its criterion, worked out on read exactly
as the streak is, so there is no awards table to drift out of step with the
logs and no job that has to run at midnight.

**Every criterion is behavioural** -- `days_logged`, `streak`,
`challenges_done` -- and the enum is the whole list. That is not only because
the athletes are minors: a badge for eating well would need a definition of
eating well, and the programme has not written one. A badge for logging ten
days needs nothing from anybody.

The names and thresholds are Theo's. Changing one is an UPDATE.

## Coach access

The policies have said "a coach sees their team's rows" since the first
migration, but until `20261031000011` nothing could make a coach:
`claim_participant` only ever writes role `athlete`.

`teams.coach_code` is a second code, deliberately not `join_code`. Handing the
squad their join code must not hand them the whole team's logs, so an athlete
who knows `FUEL01` learns nothing about the coach's reach — though for a while
they could simply *read* the column, which is what the revoke above fixes.

`claim_coach(coach_code)` adds the membership row and returns the team name. It
refuses a device that already holds an athlete, rather than releasing the
athlete: a shared phone must not quietly gain a coach's reach. It never touches
`participant_profiles`, so a coach has no `current_participant_id()` -- which is
what keeps the leaderboard and the badges silent for them rather than wrong.

`create_team(name, starts_on)` is the other way in, and the one a coach who owns
a squad uses. It **refuses an anonymous session**, checking the `is_anonymous`
claim Supabase signs into the token: a team owned by an anonymous device is lost
the moment the app is reinstalled, with nothing to prove it was theirs. So a
coach has an email and a password and the athletes do not — which is also why
the coach half of the app can be exercised live while anonymous sign-ins stay
off. Like `claim_coach` it refuses a device already signed in as an athlete,
because holding a participant row and a coach membership at once gives every
"which athlete is this" question two right answers.

`create_team` and `claim_coach` remain the only two ways a coach row is ever
written: the insert policy on `team_members` only ever allowed role `athlete`,
so nobody can PATCH themselves into a coaching role.

The dashboard itself needs no function. Everything it reads -- the team's
participants, their daily logs, their log items -- a coach may already read
under the existing policies. **Challenge photos are the one exception and stay
that way**: the storage policies grant a coach nothing, and the tests assert no
policy mentions one.

## Row level security

Every table has RLS on. An athlete sees their own rows; a coach sees their
team's; a coach can read but never write an athlete's log. Reference data — the
food database, the challenges, the advice rules — is readable by any signed-in
user and writable by none, because it changes through migrations and the
dietitian's review, not from a phone.

The three helper functions live in the `private` schema rather than `public`, so
PostgREST gives them no RPC endpoint. Supabase's security advisor flags them
otherwise.

## Applying

Migrations in `migrations/` ran in filename order. Seeds in `seed/` are data, not
schema, and ran after them.

## What is seeded

| Seed | Holds |
|---|---|
| `0001_week1_foods.sql` | 15 foods from the Week 1 deck |
| `0002_week1_programme.sql` | Week 1's challenge and 5 advice rules |
| `0006_week1_lessons.sql` | Week 1's lesson cards, built from the deck |
| `0007_badges.sql` | The badge ladder. Names and thresholds are Theo's to change |
| `0009_tkpi_foods.sql` | The Indonesian food composition table: 1,346 foods, per-100 g figures, five gram portions each. Keyed on `tkpi_id`, re-runnable |
| `0010_week2_programme.sql` | Week 2's challenge and its 4 protein advice rules |
| `0011_week2_foods.sql` | The Week 2 deck's protein table: 6 foods with protein figures, plus tahu and susu with none |
| `0012_week2_lessons.sql` | Week 2's lesson cards. Seeding these is what unlocks week 2 on Learn |
| `0013_week3_lessons.sql` | Week 3, "Recovery: Sleep + Hydration", from the Week 3 PDF and its WhatsApp message |
| `0014_week4_lessons.sql` | Week 4, "Integration & Game Day", from the ten Week 4 slides and its message — **not** from the week 4 PDF, which is a practitioner reference naming individual athletes |
| `0015_week3_week4_advice.sql` | 3 advice rules, every message copied from 0013 and 0014: the week 3 pre-sleep snack and the deck's "3–4: drink more today", and the week 4 top-up snack the hour before a session. Unreviewed, like every rule |
| `0016_checkin_questions.sql` | Each week's behaviour question for the Sunday check-in. Week 2 verbatim from the week 3 message, week 3 from its challenge slide; weeks 1 and 4 worded from the answers the tracker holds for them (`source = 'tracker-answers'`). None reviewed |
| `0017_demo_squad_weekly_logs.sql` | The WEEKLY LOG tab's 12 rows for the demo squad's Jeongho, Theo and Jacob, verbatim from the tracker (26 November) |
| `0026_food_composition.sql` | TKPI 2017, the Ministry of Health's composition table: 1,146 foods' 22 figures per 100 g, codes and macros for the 1,015 app foods that match, 183 foods added, and magnesium, vitamin D and EPA+DHA from USDA FoodData Central for 53 foods. Generated by `data/tools/build_composition.py`; `data/README.md` says where every figure came from. About 250 KB. Re-runnable. **Not yet on the live project** |
| `0025_add_framed_advice.sql` | The clinical safeguards' "add more of X, never you ate too little": rewrites `no_carbs_in_slot`, `urine_five_or_worse` and `no_protein_breakfast` (English and Bahasa) to lead with what to add. `0002`, `0010` and `0018` carry the same wording for a fresh project. Still unreviewed. **On the live project** (5 December) |
| `0024_meal_templates.sql` | The programme's general meal templates (not personalised, per Sofia): game day, around training, a day of protein, before bed; 15 steps, English and Bahasa. **On the live project** (2 December) |
| `0023_quiz_badges.sql` | Four mini quiz badges: Quick Learner, Four Quizzes, Full Marks, Top of the Class. **On the live project** (28 November) |
| `0022_weekly_quiz.sql` | The mini quiz: one question per day's fun fact, 28 in all, three options each, English and Bahasa; every right answer is its fact's own. **On the live project** (28 November) |
| `0021_daily_facts_friendly.sql` | The 28 fun facts rewritten to read at a glance: a title, the fact with its key words in `**bold**`, and a "try this" tip, in English and Bahasa. Every figure is the lesson's. **On the live project** (28 November) |
| `0020_daily_facts_pictures.sql` | A picture (emoji), a headline and a mascot pose for each of the 28 facts; every headline figure is one its fact states. **On the live project** (28 November) |
| `0019_daily_facts.sql` | The fact of the day: 7 per week, one per day, in each week's lesson order, in the lesson's own figures (checked by `daily-facts-seed.test.ts`), with Bahasa. Unreviewed. **On the live project** (28 November) |
| `0018_advice_bahasa.sql` | Bahasa Indonesia for the 12 advice cards (`message_id`), the app's translation, unreviewed. **On the live project** (27 November) |

**Applied 5 December 2026:** migrations `20261204000001_guardian_consent`
and `20261204000002_team_fuel`, in that order, and seed `0025`, through the
Supabase connector, followed the same day by the OTA update that asks for the
consent. Checked afterwards: 29 migrations; row level security on
`guardian_consents` with its one read policy and the trigger on
`participant_profiles`; `anon` refused by `team_fuel`, `record_guardian_consent`
and the consents table; the three advice sentences reworded. The security
advisor reports only the deliberate security-definer RPC lint (now 13
functions) and leaked-password protection. Data untouched: 12 participants,
6 of them linked to accounts, 0 consents.

Since then **an app without the consent screen can no longer link a new
athlete**: the database refuses `claim_participant` and `join_team` without
a parent or guardian's consent on record. Athletes already linked are not
affected by that, but the current app asks their parent to sign the next
time they open it.

**Migration `20261205000001_food_composition` and seed `0026` are on the
live project** (5 December, step 34 in `docs/SESSION-HANDOFF.md`). The seed
is about 250 KB, too much for one call through the connector, so its 1,146
TKPI rows were staged in a real table (`private.seed_tkpi_2017`) a part at a
time, each part checked against the file, and the rest of the seed then ran
from there as one transaction, which dropped the staging table. Checked
afterwards against a local Postgres loaded with every migration and seed:
1,529 TKPI foods, 1,198 with a code, 183 added, 7,668 portions and 1,203
nutrient rows, and the same checksums for the foods, portions and nutrients.
(Sort with `collate "C"` when comparing: the live database sorts text by
`en_US.UTF-8`, a fresh local one by its own locale, and the checksums of a
sorted list differ by that alone.)

**Migration `20261206000001_training_calendar` is on the live project** (5
December, step 35), applied before the update that adds the Schedule screen.
Checked afterwards: row level security is on with its three policies, anon
can neither read the table nor call its two helpers, and the security
advisor raises nothing new.

**Every other migration and seed here is on the live project.** The
check-in's and the reflection's -- `20261127000001_weekly_logs`,
`20261127000002_checkin_questions`, `20261127000003_programme_reflections`
and seeds `0016`, `0017` -- and the fact of the day's
`20261128000001_daily_facts` `20261128000002_daily_facts_pictures` `20261128000003_daily_facts_friendly`, `20261128000004_weekly_quiz` and `20261128000005_quiz_badges` with seeds `0019`-`0023` were applied 28 November, and `20261202000001_meal_templates` with seed `0024` on 2 December; `0018` loaded 27
November. The rest was checked 18 November; `0015` loaded 25
November: 27 migrations; all four weeks, the
12 advice rules, the badges and the composition table. Nothing else is in it but what people have entered in the app, and one
test squad (below).

**Seeds hold the programme's content and nothing else** — foods, lessons,
advice rules, challenges and the badge ladder. No team and no athlete is
seeded.

**Team Jakarta buddies (`4YPUJR`) is gone** (deleted 25 November 2026). It was
never a real squad: its coach and its one athlete were the developer's own
test accounts, and it held one logged day and one recall. A backup of the rows
was kept outside the repository before they were deleted. The team called
**FF** (`DAPXNX`) was made by someone else and was left as it is.

## The demo squad for the pitch: Jakarta Youth Football

Made 25 November 2026 for the 12 December pitch. Day one **28 October 2026** (so the follow-up recall opened on 25 November, the
same day the tracker's own follow-up rows start). One coach and three athletes,
all accounts the developer holds. The logins, the join code and the coach
code are deliberately not written here: this repository is public, and a
coach code opens every athlete's logs. They are on the coach's *Team and
codes* screen.

| Athlete | Code | From the research tracker |
|---|---|---|
| Theo | `TEST-DEMO-T01` | T-01: roster row, 3 baseline recall days + follow-up day 4 (25 Nov), 4 weekly check-ins, pre assessments, Cooper pre/post |
| Jeongho | `TEST-DEMO-J01` | J-01: roster row, 3 baseline recall days + follow-up day 4 (25 Nov), 4 weekly check-ins, pre assessments |
| Jacob | `TEST-DEMO-JA01` | JA-01: roster row, 3 baseline recall days + follow-up days 4 and 5 (25 and 26 Nov), 4 weekly check-ins, pre assessments, Cooper pre/post |

The follow-up recall rows were loaded 27 November from the tracker's RECALL
tabs, where the follow-up restarts its numbering at 1 with a date; here they
are days 4 and 5, the app's follow-up days. The tab's empty placeholder rows
(dated, nothing else) are not loaded. Its "Match" day type, used only on an
empty 28 November row, is not a value the schema has.

**What is the tracker's, verbatim:** names, sport, measurements, consent
(the tracker now reads "Yes" for all five athletes), the recall text, sleep,
supplements, urine and calories, and every assessment figure. Two readings
were needed: a breakfast recorded as "None" is stored empty, because Progress
counts any breakfast text as a breakfast eaten; and Jacob's breakfast frequency
cell, which Excel turned into 3 March, is stored as 3 (of 3 days).

**What is constructed:** the daily logs. The programme collected weekly
check-ins, not daily food logs, and the gap charts need days. The days are
built to what the WEEKLY LOG reports (rebuilt 25 November so every week
agrees with it):

* **A log every day of the four weeks**, **28 October – 24 November only**,
  with breakfast every day -- the tracker has every athlete every week and
  "Everyday" breakfast throughout. Nothing is logged after 24 November, the
  last programme day, on purpose: nothing exists for a day that has not
  happened. The gap charts read the 14 days up to *today*, so for the pitch
  the time machine is set to 24 November first (see `docs/RUNNING-IT.md`).
* **Week 1:** a carbohydrate source at breakfast, lunch and dinner.
  **Week 2:** a protein source at every meal, as all three answered.
  **Week 3:** urine colour every day and milk or a banana before sleep on most
  training nights. **Week 4:** breakfast and urine colour every day, so the
  morning protocol is met, and a top-up snack before matches. Each week's
  challenge on Today therefore reads 7/7 in weeks 1, 2 and 4 and 6-7/7 in
  week 3.
* Each athlete's meals are his own three recalled days, mapped to Indonesian
  food-table (TKPI) entries that carry both a carbohydrate and a protein figure
  and whose first word the app counts as a source (so `Makaroni`, not
  `Spaghetti`; `Daging Sapi`, not `Rendang`).
* Training energy, urine colour and fluid are each week's tracker averages,
  and each week's check-in answer is a note on its last day.

The baseline recalls carry food-table items too, so their nutrition is
computed by `compute_recall_nutrition`; it lands close to the tracker's own
3-day averages (Theo about 93 g carbohydrate and 140 g protein, against 87 g
and 134 g).

The result tells the tracker's story: Theo's carbohydrate climbs every week
(about 170 g a day in week 1 to 245 g in week 4, from a baseline of 87 g) and
reaches his band on rest days, but stays below it on training days, so his
coach sees the under-fuelling flag. Jeongho and Jacob reach their band by
week 4.
The participant codes start `TEST-`, so an export drops them like the other
test squads.

## The test squads

There are two more teams in the live project that nobody joined. Neither is seeded
from this folder: both were written straight into the project and no file here
will recreate them. Both are named to sort last and every participant carries
a `TEST-` code, so `participant_code like 'TEST-%'` drops them from an export.

### 1. ZZ Test Squad (demo data) — `TEST01`

Coach code `TESTCOACH1`, one athlete called **Demo Athlete** with a month of
logs behind him — 27 daily logs, 216 items,
both three-day recall rounds and a Week 0 / Week 4 assessment set.

Invented data, on purpose: it exists so the gap charts and the before/after
screens can be *shown* rather than described. The month climbs from 183 g of
carbohydrate on a week-1 training day against a 310-434 g band to 382 g by
week 4, every item a real portion from the composition table, so no day is
left unjudged.

### 2. ZZ Tracker Baseline (test)

Its join and coach codes are deliberately not written here (removed
25 November 2026). This squad holds five real athletes' baseline data under
their own names, the repository is public, a coach code opens every
athlete's logs, and a join code lets anybody signed in claim an unclaimed
athlete and read his record. Both codes are still in this file's git history,
so they should be changed in the database, not just dropped from here.

The research tracker's five baseline athletes, loaded
from `Fuel Factor - Research Tracker.xlsx` on 18 November 2026: the roster's
measurements, all fifteen three-day recall rows with their meals, supplements
and urine readings verbatim, and the ASSESSMENTS tab's pre values.

**The athletes are under their own names in the database**, confirmed on
18 November 2026 after the question was put -- a join code is shareable and a
named 14 year old's eating and hydration behind one is not something to decide
unasked. `participant_code` keeps the tracker's ID (`TEST-J-01` and so on), so
a row still matches back to the sheet.

The names are deliberately **not written down here**. This repository is
public; the database is not, and row level security answers who may read a
participant row. Nothing about running the project needs the names, so the
tracker IDs are what this file uses.

**`consent_signed` still reads false for four of them**, because that column
mirrors the tracker's own Consent Signed? column and the sheet has it blank
for everyone but Theo. The consent position was confirmed in conversation;
the record has not caught up. The sheet is the source of truth for that
column, so it is the sheet that wants updating -- not this table.

Two things were deliberately not loaded, rather than guessed at:

* **Every Post column is empty.** The follow-up assessment is scheduled for
  30 November - 2 December and has not happened, so only `pre_value` is set
  and the app says "re-tested in week 4", which is the truth.
* **`Breakfast Frequency` reads 46084** for three athletes, which is an Excel
  date serial and not a count of days out of three. Left out; worth a look in
  the sheet.

`Average Fluid Intake` is "Not recorded" for all five, which is the gap the
brief already names.

### Opening either one

The athletes are unclaimed on purpose. Open the app, sign up with any address,
enter the join code, pick an athlete, and the data is there.

The seeded demo squad is gone, from this folder and from the live project
(3 November). It was `0003_baseline_roster` (three footballers, nine baseline
recall rows, two Cooper runs), `0004_team` (Jakarta U16, join code FUEL01),
`0005_demo_today` (a part-finished day nobody ate) and `0008_coach_code`. The
baseline figures it held are still in the programme's Google tracker; they
were never this database's to keep, and an athlete's own baseline is the
three-day recall they fill in the app.

## Onboarding: how a device becomes an athlete

No per-athlete passwords. The squad is 14 to 16 years old, so identity is a
team code plus the athlete you pick, which is the brief's own fallback.

1. The app signs in **anonymously**. The session exists only so row level
   security has a user to answer about; no credential is ever collected.
2. `team_roster(join_code)` returns who is in that team and who is still free.
   It is `security definer` because a device that has claimed nobody can see no
   participant row at all. It returns a code and a first name and nothing else.
3. `claim_participant(join_code, participant_code, consent_ack)` links the user
   to one athlete. **Consent is an argument, not a later update**, so there is
   no ordering in which a device is linked to an athlete before the screen was
   accepted — decision 8 of the brief is enforced here, not only in the UI.

It refuses: no session, consent not given, unknown team code, unknown athlete,
and an athlete already held by another device. Re-claiming the athlete this
device already holds is a no-op, so a retry after a dropped connection does not
read as theft. Claiming a second athlete releases the first.

`participant_profiles.user_id` has no insert or update policy, so claiming goes
through that function and nowhere else — nobody can point a profile at
themselves with a direct PATCH.

### A parent or guardian's consent (UU PDP 2022)

Added 4 December 2026, migration `20261204000001_guardian_consent`. Every
athlete in the pilot is under 18, and Indonesia's Personal Data Protection
Law (UU No. 27 Tahun 2022) treats health data -- food, hydration, energy,
body measurements -- and children's data as specific personal data, which a
parent or guardian consents to. The athlete-ticked box was not that.

- **`guardian_consents`** (app tier, never exported): one row per consent a
  parent or guardian gives on the athlete's phone -- their name, relationship
  (mother, father, legal guardian), a phone number or email, the name typed
  again as a signature (a check constraint holds it to the name), the notice
  shown word for word with its version and language, the four statements
  ticked, and when. Withdrawal is `withdrawn_at`, never a delete; signing
  again sets `superseded_at` on the old row. One live row per account.
- **Written only through two functions.** `record_guardian_consent(...)`
  refuses no session, a coach account, any of the four statements missing
  (`is_guardian`, `collection`, `cross_border`, `education`), a signature
  that is not the guardian's name, or an empty notice.
  `withdraw_guardian_consent()` stamps the live row. No insert, update or
  delete policy exists; anon has nothing.
- **Enforced at linking.** A trigger on `participant_profiles` refuses to set
  `user_id` from a signed-in session unless that account has a live consent,
  so `claim_participant` and `join_team` -- the only two ways a phone becomes
  an athlete -- both need it, without either being rewritten. The SQL editor
  (no `auth.uid()`) is not checked: linking by hand there is the research
  team's, under the paper form.
- **Withdrawal takes the coach's access away everywhere.**
  `private.coaches_participant` now answers no for an athlete whose consent
  is withdrawn with nothing signed since, and every coach read policy and the
  export go through it. The coach can still read the consent rows, so the
  dashboard names who withdrew rather than letting them vanish. The athlete's
  own access is untouched.
- **Not enforced in the database yet:** an athlete with no live consent --
  linked before this under the paper form, or whose parent withdrew -- can
  still write rows. The app stops both at the consent screen; the database
  does not. Those linked under the paper form show on the coach's dashboard
  as "not signed in the app yet". Blocking their writes is one more condition
  on the write policies, held back so nobody's logging stops before a parent
  has had the chance to sign.

**Where the data is.** The Supabase project is in **Singapore** (AWS
`ap-southeast-1`): database, auth and the private `challenge-photos` bucket.
That is outside Indonesia, so the notice says so and asks for it as its own
statement (`cross_border`). The web app's static files are on Vercel; no
analytics or other processor receives athlete data.

### The rocket race: team_fuel

Added 4 December 2026, migration `20261204000002_team_fuel`, for Theo's
rocket race. One security definer function, in the mould of
`team_leaderboard`: for each athlete on the caller's own squad, a first name
and three counts -- weeks with a check-in in `weekly_logs`, weeks whose
challenge is in `challenge_completions` on or before `p_today`, and whether a
row is in `programme_reflections`. Never an answer, a food or a measurement:
the function reads that the rows exist and nothing in them. Athletes whose
guardian consent is withdrawn are left out (the leaderboard does not yet do
the same). `anon` cannot call it. App tier; nothing is added to the
research tables or the export. The app reads it with
`fetchTeamFuel` in `mobile/src/lib/fuel.ts`, and hides the race if the
function is missing, so the OTA update can go out before or after it.
**On the live project** since 5 December.

### The food composition: food_nutrients

Added 5 December 2026, migration `20261205000001_food_composition`, from the
programme's clinical guidelines and its database brief. `food_items.tkpi_code`
is TKPI 2017's own code. `food_nutrients` holds one row per food: its
composition per 100 g edible portion, TKPI 2017 first and the named USDA
record for magnesium, vitamin D and EPA+DHA; null is no figure, never zero;
`withheld` names a published value set aside as impossible. Reference data,
like the foods: every signed-in user reads it, nobody writes it from a phone.
`compute_recall_nutrition` keeps its macros exactly as they were and also
writes `recall_nutrition.micronutrients`, 13 nutrients each as `{total,
counted, missing}`, so a total over part of a day says how partial it is.
App tier; nothing reaches the research tables or the export. Sources, method
and every judgement: `data/README.md`.

### The training calendar: calendar_events

Added 5 December 2026, migration `20261206000001_training_calendar`, for
Theo and Sofia's "calendars for each training session and match day with
times". A row is a squad event (`team_id`; the team's coach writes it, its
athletes read it) or one athlete's own (`participant_id`; theirs alone, not
their coach's), never both. Kind `training` or `match`, `event_date`,
`starts_at` and an optional `ends_at` as a local wall clock, an optional
`title`, and a `series_id` shared by a weekly repeat. Two new RLS helpers,
`private.coaches_team(uuid)` and `private.current_team_id()`. App tier:
nothing reaches the research tables or the export. Meal reminders built from
it are scheduled on the phone; nothing about them is stored here.

### consent_ack_at is not consent_signed

`participant_profiles.consent_ack_at` records that the in-app screen was
accepted. `participants.consent_signed` mirrors their sheet, where it means a
parental consent form was signed on paper. A checkbox is not that form, and the
app never writes one into the other.

### Four security advisor warnings are expected

`team_roster`, `claim_participant`, `team_leaderboard` and `claim_coach` are
flagged as `authenticated_security_definer_function_executable`. That is the
point of them: unlike the RLS helpers in `private`, these four are meant to be
called by a signed-in user. Do not "fix" them by revoking execute.

## Still needed before any of it runs

**Anonymous sign-ins are disabled on the project.** Turn them on in the
Supabase dashboard under Authentication → Sign In / Providers. Only the project
owner can. Until then the gate says so on screen rather than failing silently.

There is no demo mode (removed 3 November): every build reads this project.
