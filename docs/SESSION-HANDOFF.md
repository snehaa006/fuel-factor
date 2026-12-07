# Context for a new session

Paste this as the first message in a fresh session.

---

I'm building **Fuel Factor**, a sports nutrition app for 14–16 year old footballers
in Jakarta. It's for Theo, a student in Ascend Now's entrepreneurship programme,
who pitches it at their **bullpen in the first or second week of December 2026**
(date still unconfirmed). I'm the developer.

Read these first — they hold the detail and I don't want it re-derived:

- `docs/PRODUCT-BRIEF.md` — the whole analysis: locked decisions, the state of
  their baseline data, the v1 feature set, the advice engine, the stack, the
  two-tier schema, and the open questions
- `docs/diagrams/*.puml` — five PlantUML activity diagrams of the app's flows
  (`plantuml -tpng *.puml` to render; it's installed)
- `supabase/README.md` — what's in the database and what's deliberately empty
- `mobile/` — the Expo app
- `docs/reference/call-2026-10-30.txt` — the 30 Oct call transcript, grep-able
  (`.docx` original beside it). Where the locked decisions come from

**The Week 1 deck is not in this repository.** It lives at
`~/Downloads/Fuel Factor — Week 1_ Carbohydrates.pdf` — three pages, read it with
`pdftotext -layout`. It is the source for the food database, every advice rule
sentence, the carbohydrate bands and the whole Learn section. If you need a
nutrition fact, it comes from there or it does not go in.

## The people

**Theo** — the student founder, plays football in Jakarta. **Sofia** — the
dietitian; the nutrition is hers. **Bhavesh** — business mentor; pushed the B2B
angle. **Marilena** — Ascend Now coordinator.

## The one rule that matters most

**Nutrition belongs to the programme. Everything else belongs to the app.**

Never invent anything on the nutrition side — not a target, a threshold, a serving
guideline, an advice sentence, a scale, or a database column. If the Week 1 deck,
the transcript or their tracker doesn't state it, the app records the value and
says nothing about it. That's why the serving counters have no targets, fluid has
no daily goal, the carb ring shows a band rather than a midpoint, and `dq_score`
sits empty.

The engagement side is mine and needs nobody's permission: streaks, leaderboard,
MVP, challenges, photos, motion, haptics, navigation. Don't flag these or ask —
just build them.

Showing the programme's own page is not the same as adopting it into the app's
logic. The Learn screen prints the deck's game-day band of 6–8 g/kg because that
is their page; `day_type` still holds Training and Rest only, and `targets.ts`
computes no game band. A test asserts both at once.

## How the schema is split

Research tables (`participants`, `daily_logs`, `recalls`, `assessments`, `weekly_logs`) mirror
their Google tracker **column for column** and are the only thing the CSV export
reads. Everything the app invents lives in app tables that are never exported.
There are tests that fail if a research table gains an app column.

## How we build

**Seed data and seed logic.** The app is built complete and working on seeded
content — nothing stubbed, no dead screens. When Sofia's real data and rules
arrive we replace the seeds; the app doesn't change shape. Build what we can with
what we have now and slot the rest in later.

Anything that will change later is **rows, not code**: the advice rules, the food
database, the lesson cards. Weeks 2–4 of the programme arrive as an INSERT.

**It's a native mobile app, not a website.** React Native via Expo, one codebase
for iOS and Android. Jakarta is Android-dominant.

## What's built

**Step 1** — Expo SDK 58, Expo Router, TypeScript. `design-system/tokens.json`
compiles to a typed theme via `mobile/scripts/generate-theme.mjs`, so a colour
change is `npm run theme`, never a hand edit. PiePie (local .ttf) and Josefin Sans
load behind a held splash. `PushButton` with its solid under-edge, 80ms drop,
spring release and haptics.

**Step 2** — Supabase project `fuel-factor` (`nprvrlpkdrgckzceyryc`),
`ap-southeast-1` Singapore. **16 tables, RLS on every one** (17 once step 14's
migrations are applied — `recall_nutrition` joins them), security advisors
clean apart from two deliberate RPCs (`claim_participant`, `team_roster`). 15
foods seeded from the deck: 7 with its carbohydrate figures, the rest null, zero
protein and fat anywhere because the deck gives neither.

**Step 3** — Today screen. Streak chip, Training/Rest switch, the fuel ring
drawn as a *band* (5–7 g/kg training, 3–4 g/kg rest, never a midpoint), the
six-slot meal timeline, advice cards and the DQ slot showing "Not scored yet".
Seeds 0003–0005 added the three footballers, their nine baseline urine readings,
two Cooper runs, the team, and a demo day for Theo.

**Step 3.5** — Auth and the consent gate. A device signs in anonymously, enters
a team code, and claims one athlete; `claim_participant` takes consent as an
argument and refuses without it, so the gate is enforced in the database and not
only in the UI. `consent_ack_at` is app tier — deliberately NOT
`participants.consent_signed`, which means the paper form.

**Step 4** — Food logger. Tap a meal slot (or Log a meal) → search the food
database in Indonesian or English → portion → how many → the carbohydrate for
that choice. Writing an item ticks the slot on `daily_logs`, because the CSV
export reads the tick; removing the last item unticks it. A food the deck gives
no figure for says so and is still logged.

**Step 5** — Evening check-in. Every DAILY LOG column the athlete fills: four
serving counters with no target beside them, fluid in mL, the 1–8 hydration
reading, the five 1–10 self-ratings, and notes. Blank stays null, never zero.
`dq_score` is never written.

**Step 6** — Streak and advice cards. A seven-day strip under the chip, so a gap
two days back is visible rather than hidden inside a count, plus "best so far"
when the best run beats the current one. Today is marked by a larger dot and a
darker initial, never an outline (see the gotchas). The hydration rule came off
the bench once step 5 started writing `urine_colour`, and Today carries up to two
cards, tinted by domain — categorical, never severity.

**Step 6b** — Training session time. `training_sessions` is a tier-2 table keyed
on the daily log, holding a start and an end as local wall clocks, with a
quarter-hour stepper on Today. With it `pre_training_meal` fires in the two hours
before the session and `refuel_window_open` thirty minutes after it ends.
**All five seeded advice rules now fire.** The windows are the deck's; the app
supplies only the clock.

**Step 7** — Learn. Four weeks, with week 1 built card for card from the deck:
intro, the four headline figures, myth vs fact, the five-step glycogen chain, the
depletion timeline with its citation, pre/during/post timing, the four target
bands, the Jakarta food table and the references. Weeks 2–4 are locked, and a
locked week shows its number and nothing else — no invented theme. Lessons are
rows in `lesson_cards` / `lesson_points`; locked is *derived* from a week having
no cards, so seeding week 2 unlocks it with no flag to remember. The food table
reads `food_items` rather than carrying a second copy of those figures.

**Step 7b** — The weekly challenge photo. `expo-image-picker` for camera or
library, `expo-image-manipulator` to cap the long edge at 1280 and re-encode
before upload, into a **private** `challenge-photos` bucket. The row stores a
path, never a URL; drawing the image asks for a signed URL that expires in five
minutes. Adding a photo marks the day done; removing it leaves the day done.

**Step 8** — Team and leaderboard. The squad ranked on days logged over the last
seven, the week's MVP, and a dot per athlete for whether they logged today, which
is the nudge-your-mate half of what Theo asked for. It is a `security definer`
RPC rather than a query, because RLS lets an athlete read their own `daily_logs`
and nobody else's — correct, and it makes a client-side board impossible. **The
function returns a code, a first name, a day count and two booleans and nothing
else**, so there is no column a body metric could travel in; six tests fail if
that list grows. Equal day counts share a position and a shared week names both.
The screen says out loud, at the bottom, that nobody is ranked on their weight
or their size.

**Step 8b** — Badges and player of the month, which step 8 should have carried
and did not. The badge ladder is seven rows in `badges`; awards are *derived on
read* like the streak, so there is no awards table to drift and no midnight job.
Every criterion is behavioural — days logged, best streak, challenges done — and
the enum is the whole list, because a badge for eating well would need a
definition of eating well. Player of the month is `team_leaderboard` over thirty
days: the window was already an argument.

**Step 9** — Progress. Baseline against now on hydration, fluid, breakfast and
morning energy, plus the Cooper run. Three of the four have **no baseline in this
database** — the three-day recall holds them as free text that has not been
exported, and fluid has never been collected at all — so the screen says which
and why. It passes no judgement: both figures and the signed arithmetic between
them, no colour, no arrow, no "improved", because nobody has said which direction
is better. The one piece of meaning on the screen is the tracker's own printed
wording for a urine level.

**Step 10** — Coach dashboard. Roster, who logged today, breakfast days, days
inside the deck's band, and the brief's two flags. It is a route in this same
codebase and runs on web with `npm run web`, which is where a coach opens it.
`teams.coach_code` is a **second** code: handing the squad their join code must
not hand them the team's logs. `claim_coach` refuses a device already holding an
athlete and never writes `participant_profiles`, so a coach has no
`current_participant_id()` — which is what keeps the leaderboard and badges silent
for them rather than wrong. Both flags quote the programme's own threshold.

**Step 11** — The palette, re-derived. Theo's call on 31 October: the app uses
the boards' colours and no others. Every token is now sampled from
`design-system/brand/brand-board.jpg` and `mascot-board.jpg`. Three findings came
out of it: **`langit` `#0a2639` did not exist** — the five-colour set had no name
for the navy the icon sits on, and it is now the dark theme's surface, so the
splash continues straight into the app instead of cutting from navy to brown.
**`daun` and `air` were invented** and are board colours now, from the mascot
sheet's nutrient planets. **`ink-muted` can no longer alias `gula`**: the board's
mid-brown reaches 3.8:1 on the board's cream, under the 4.5:1 the system
promises, so it stays a graphic colour. All thirteen contrast pairs pass in both
themes; the worst is 5.5:1.

**Step 12** — The mascot. Theo's astronaut, seven poses plus the balloon bunch,
cut from the mascot sheet and animated with Reanimated. Six motions:

| Motion | What it does | Where |
|---|---|---|
| `idle` | One slow bob, forever | A day part-logged, a ladder part-earned |
| `enter` | Drops in and lands, stretching | Learn, Welcome, Progress |
| `celebrate` | Crouch, launch, land, wiggle, burst, one haptic | A day fully logged, every badge earned |
| `nudge` | One hop every 4.2s | Nothing logged yet, no badges yet |
| `shake` | Wobble, four cycles | Something refused |
| `none` | Still | Reduced motion, and tests |

The movement is **squash and stretch**, not a sprite slid up the screen: the
character compresses before it leaves the ground and stretches on the way up,
which is what makes a jump read as weight. The frame scales from its bottom
edge, so the feet stay put while the body squashes.

`SparkleBurst` throws eight marks outward on a celebration — amber and orange
ticks, which is what the boards already draw around the astronaut, so the
flourish is the board's own punctuation rather than borrowed confetti. One
shared value drives all eight; a burst costs no render.

**Every motion has a still version** and the whole thing falls back to it under
reduced motion. The haptic deliberately still fires: reduced motion is about
what moves on screen, and somebody who turned it on still deserves to be told
they finished the day.

`cancelAnimation` runs on unmount. `idle` and `nudge` repeat forever, and
without it they keep ticking after the screen is gone — which showed up as a
jest worker that would not exit.

**The mascot never says anything about food.** Every line it can utter lives in
`mobile/src/lib/mascot-copy.ts` and is about logging, streaks, badges or
challenges. The programme's sentences stay in `NudgeCard`, which carries a rule
code and a source and can be reviewed. A cartoon astronaut is the most persuasive
voice on the screen and the least qualified one, and a test holds its whole
vocabulary to that. The balloons are labelled B, C, Mg and Ca; **the app tracks
none of those** and the Week 1 deck gives no micronutrient figures at all, so they
appear once, as brand art, with no number near them.

**Step 13** — Builds. The app is an EAS project under `snehaa006`, with
`android.package` and `ios.bundleIdentifier` both `dev.snehaa006.fuelfactor` —
Android installs and updates against that string, so it must not move.
`eas.json` has three profiles: `share` (an APK anybody can install, demo data,
anonymised names), `live` (the same APK against Supabase, blocked at the gate
until sign-ins are on) and `production`. **`docs/RUNNING-IT.md` is the page to
hand someone.**

**The demo's three athletes are real minors.** `EXPO_PUBLIC_ANON_DEMO=1` swaps
their names for stand-ins and changes nothing else; the `share` profile sets it.
The stand-ins sort the same way the real names do, because the coach's roster is
alphabetical and the fixture is written in that order — a test holds the two in
step, and the whole suite passes with the flag on and off.

The app also exports as a single-page web build (`web.output: "single"`), which
is what the coach dashboard is eventually for. It runs, and it is **not deployed
anywhere**.

**Step 14** — Coach accounts, team onboarding and the recall form. The three
gaps that made the app un-startable by anybody who was not already in the
tracker.

**A coach signs in with an email and a password; the athletes still do not.**
That asymmetry is the old argument read in both directions: a squad of 14 to 16
year olds should not carry a credential each, and the adult who owns the squad's
data should not be identified by a device. An anonymous session is one app
install's storage, so a coach who reinstalled would lose the team they created
with nothing to prove it was theirs. `create_team` refuses an anonymous session
outright, checking the `is_anonymous` claim Supabase signs into the token.
Email and password is also the one provider switched **on** for this project, so
the whole coach half can be exercised live today while the athlete half still
cannot.

**A coach creates a team and gets a link.** Both codes are generated in the
database, never chosen — a coach picking a join code picks a guessable one, and
a guessable join code is a stranger reading a roster of named minors through
`team_roster`. The alphabet drops 0/O and 1/I/L, because these get typed off a
WhatsApp message and read out across a pitch. The invite is
`fuelfactor://join/<code>` **and the code in words beside it**: a custom scheme
only opens if the app is installed, there is no https fallback because the web
build is deployed nowhere, and without the code in the text a phone without the
app gets a dead message. `inviteMessage` is pure and a test holds it to saying
nothing about food, weight or nutrition — it is the least controllable text the
app produces, because it gets forwarded around a group chat.

**A coach code an athlete could read was not a second code at all.** `coach_code`
arrived in step 10 and the read policy on `teams` was never revisited: that
policy lets any team member select the row, and an athlete is a team member.
`claim_coach` refuses a device already holding an athlete, so they could not
promote the phone in their hand — they could read the code and type it into a
second install, and have the whole squad's logs. A coach reads their own
through `my_team()`, which is security definer.

It took two migrations: the first attempt revoked a column grant that was
never what let them read it. See `## How the coach code was actually closed`.

**Joining by link writes a research table, which nothing had done before.**
`participants` mirrors the PARTICIPANTS sheet and the CSV export reads it. The
joiner fills the sheet's own questions and no others, which is what Sofia
described: *"if a participant gets into the app, he'll have to fill in his
height, weight, and certain parameters."* Three things are handled deliberately:
the **ID is generated**, never typed, because a joiner typing `T-01` would be
typing Theo's real row; **Age** is the sheet's `age_band` text, so it is a band
picker rather than an integer; and **Consent Signed?** is asked as *reporting*
whether the paper form was signed, never as the checkbox being the consent —
`consent_ack_at` stays separate and still holds the app's own gate. Every
measurement is optional and a blank stays null, because a 14 year old guessing
at their calf circumference is worse data than no figure. The bounds in
`join_team` only catch a units mistake (a height of 1760 is a typo); nothing
grades a value inside them.

**The claim path is untouched.** A team whose roster already holds unclaimed
athletes still offers them, so the three seeded footballers are claimed with
their tracker-measured heights and weights intact and are never overwritten by a
self-report. `/welcome` is the manual-code route and `/join/[code]` the link
route, and each offers the other.

**The sidebar.** Today used to carry six stacked ghost buttons under the day's
content, which is where navigation goes when a screen has nowhere to put it.
Profile, Food recall, Learn, Team, Progress and Coach live in a slide-over panel
now, and Today keeps only the two actions that are about today. Hand-built
rather than `@react-navigation/drawer`: a drawer navigator means replacing the
root Stack that every screen and every screen test is written against, for an
edge-swipe nobody needs on a six-item menu. It animates from the left, has a
still version under reduced motion, and is unmounted when closed so nothing
behind it can be reached by the accessibility cursor.

**The recall form, which did not exist — rows were typed into the database by
hand.** `recalls` had been read-only to everybody since the first RLS migration
on the grounds that the research team fills them. That was true of the baseline
and is not what the programme wants next: *"post one month, the app can prompt
the participant to try to fulfill the data again or food recalls."* An athlete
may now write their own recall rows and only their own. **A coach still cannot**,
for the same reason they cannot write a `daily_log` — a coach who can write a
recall can put words in an athlete's mouth inside the study's own record.

The form carries every RECALL column **except `est_calories`**. The sheet holds
hand-typed estimates there and replacing them with computed figures is the whole
point: *"the calories is estimated and calculated based on our composition data
that we have ... This will be backend. This is not manual calculation."*

**Two rounds of three days, both the programme's design.** Three at baseline
before the programme starts — *"we took a three-day recall already ... so we've
done our baseline"* — and three more four weeks later, *"because nutrition to
have an effect, it isn't one or two weeks."* The sheet numbers recall days
continuously, so the rounds are `day_number` 1–3 and 4–6; every screen counts
from 1 inside its round via `positionInRound`, because a card reading "Day 4 of
3" is nonsense to the 14 year old holding it. Which recall is due is **derived
on read** from the day numbers that exist and `teams.programme_starts_on`, like
the streak and the badges — there is no "recall due" flag to drift and no
midnight job. The coach sets the start date and the app never guesses it.
*"One weekend and two working days, recall is ideal"* is printed as guidance and
never enforced, because refusing a third weekday loses real data to a preference.

**The macro computation is a seam, not a stub that pretends.**
`compute_recall_nutrition` is the backend Sofia asked for, and it computes
nothing yet on purpose: turning a recall's free text into grams needs the
Jakarta composition tables, and what this database holds is the deck's fifteen
foods — carbohydrate for seven of them and **no protein or fat for any food at
all**. An average protein derived from that would be invented. So the row is
written with its method and its reason and the screen says "Not computed yet",
exactly as Today says "Not scored yet" for the DQ score. The figures live in
`recall_nutrition`, which is app tier and keyed on the recall, so the export
cannot pick a computed number up and present it as a collected one. When the
tables arrive, the body of that one function changes and nothing else does.

**Step 15** — The programme has a start date, and the app waits for it. Plus
the workbook's two scales, and a way to fill all three recall days at once.

**Day one stopped being optional.** `teams.programme_starts_on` was nullable in
every sense: the column allowed null, `create_team` took `default null`,
`set_programme_start(null)` cleared it, and the coach's screen labelled the
field OPTIONAL. The app used it for exactly one thing — counting four weeks to
the follow-up recall — and opened everything else the moment an athlete joined
a squad, whenever that happened to be. That is not a tidier version of the same
study. *"In every research, we have a baseline, and then we have an
intervention, and then we see the post effects."* A baseline recall filled on
the fourth day of logging is not a baseline, and logged days that fall before
the intervention started are days the before-and-after cannot account for.

So the date is asked for once, when the team is created, and afterwards it can
only be **moved**. `20261102000001` makes `create_team` raise without it and
`set_programme_start` raise on a null — clearing it would lock a squad
mid-programme straight back out of logging with no screen able to undo it. The
column stays nullable on purpose: rows created before this exist, the seeded
Jakarta U16 among them, and a NOT NULL would have to invent a date for each of
them. Seed 0004 now sets `current_date - 30` for that squad, which is
placeholder data in an app-tier table that the export never reads.

**Before day one the athlete's whole app is the baseline recall.**
`programme.ts` derives `before` / `open` / `no-date` from the team's date and
today's — nothing stored, like the recall window, the streak and the badges.
`ProgrammeGate` wraps Today, the logger and the evening check-in, so the rule
is written once and a new screen joins it by being wrapped; `/` sends an
athlete who is waiting to `/before-you-start` instead of to their day. That
screen is a countdown, the three baseline days and nothing else — no ring, no
streak, no lessons, no leaderboard — and the sidebar lists Profile, the recall
and Sign out. A team with no date reads the same way, and says only that the
coach has not set the first day.

The recall itself is **not** behind the gate: the three baseline days are the
one thing that has to happen before day one. What did change is that the
follow-up round on `/recall` is now locked until it is the round being asked
for. It used to be locked only while `waiting`, and `waiting` is reached only
once the baseline is complete — so an athlete who had not filled their baseline
was offered all six days and could answer the post-intervention round before
the intervention.

**All three days in one sitting.** `/recall/all` is the same instrument asked a
second way, for an athlete who sits down on a Sunday with three days to
remember rather than filling one each evening. Three tabs, one form, and the
round comes from the window rather than from a route parameter — a parameter
would let a link ask for the follow-up in week one. It is still **three rows
and three saves**: a day is written as it is finished, because three upserts
have no transaction across them and holding all three until the end means a
blip after twenty minutes' typing costs all of it. The questions live in
`RecallFields`, shared with the day-at-a-time screen, so the two cannot drift
into collecting slightly different things.

**The workbook's scales, on a link beside the control.** `RatingScale` showed
1 to 10 and no adjective, and `URINE_WORDING` had four of eight levels, both
with the same comment: the anchor text is not in this repository and inventing
it would be inventing the instrument. The sheet's own RATING SCALE (1-10) and
URINE COLOUR SCALE (1-8) blocks are now in hand, so `RATING_BANDS` and
`URINE_SCALE` are transcriptions of them — the bands are the sheet's uneven
1-3 / 4-6 / 7-8 / 9-10, and all eight hydration levels carry their colour name
and their sentence. Two of the four levels that were already here were
approximations the sheet corrects: level 3 read "Fine" and is *"Acceptable —
keep drinking"*; level 5 read "Drink more today", which is level 4's wording,
and is *"Mildly dehydrated — act now"* — the threshold `coach.ts` flags on, and
the sheet agrees with it.

They open from a *"What do the numbers mean?"* link, the way a clothing shop
puts its size guide beside the dropdown: the table is one tap away and the form
is still underneath when it closes. One link per section, because the sheet
states a single 1-10 scale and every rating is read off it. **The eight swatch
colours are still not here** — a colour name is the sheet's own text, an
approximated hex is not, and matching against a wrong swatch produces a wrong
reading rather than a vague one.

**Step 16** — The week 1 challenge read off the log, and a time machine for
testing a month in one sitting.

**The challenge is checked, not only ticked.** The deck's challenge is *"Add
One Carb to Every Meal ... One addition per meal, three meals a day, every day
this week."* `carb-challenge.ts` (now `meal-challenge.ts`) reads week 1's daily logs and, for each of the
seven days, asks whether breakfast, lunch and dinner each had a carbohydrate in
them. A day is won with all three; the week is won with seven. The card shows
seven columns of B/L/D pips, a tick or a cross per finished day, the streak,
and says plainly once a day has been missed. It sits on Today while week 1 is
running and on Learn → Week 1 for good, above the old "Mark the challenge
done" tap, which still records what the athlete *says*. Derived on read like
the streak — no completion is written, so `challenges_done` on the badge
ladder still counts only the tap.

**The time machine.** `clock.ts` holds a simulated date and `todayIso()` asks
it first, so every screen that already went through `todayIso()` — which was
all of them — follows it: the logger and the check-in write to that day,
Today draws it, the streak counts back from it, the programme gate opens or
shuts on it, the leaderboard ranks the week before it, and **the recall asks
for whichever round is due on it** — the baseline before day one, nothing in
weeks 1–4, the follow-up from day 29. Only the date is simulated; the time of
day stays real so the session-timing rules still have a clock. A pill floats
at the bottom of every screen: ‹ and › step a day, the date opens a month
calendar, and it turns `cabai` while travelling. The date survives a reload.
The root `Stack` is keyed on it, so a jump remounts every screen and each
loads its day from scratch, exactly as opening the app on that day would.

It is on wherever `__DEV__` is (every `expo start`, `npm run web:live`
included) or `EXPO_PUBLIC_TIME_MACHINE=1` is set, and **off in every EAS
build profile**: a real athlete on a simulated date would log their breakfast
into the wrong day of a research table. **Test with a test athlete, never a
roster name** — the rows it writes are real `daily_logs` rows and the export
will read them.

**Travelling backwards had to stop reading the future.** Four reads had a
lower bound and no upper one, harmless while today was always the latest day
there could be: Today's streak dates (newest 120 — a month logged ahead would
have pushed the past out of the limit), the badge stats, the coach dashboard
and Progress. All four now stop at today. **Progress also withholds the post
fitness-test figure until the follow-up opens** (`asOfDate`), because the
ASSESSMENTS row carries pre and post with no date on either, and a post value
on day 3 is a result from the future. It says *"re-tested after week 4, from
<date>"* instead.

**The demo's programme start is pinned to the real date**, not the
simulated one. It used to be "30 days before today", which moved with the
machine and kept the demo on day 31 wherever it went. Travel back 30 days in
`npm run web:demo` to stand on day one.

**Step 17** — Week 2: protein and micronutrients, from Sofia's WEEK 2 Drive
folder (the PDF deck and seven slides, 2 November).

**It arrived as rows, as the design always said it would.** Seeds
`0010`–`0012` (renumbered from 0009–0011 to follow `0009_tkpi_foods`) hold the week 2 challenge, four advice rules, the deck's
protein table and twelve lesson cards. No migration: every card is a kind the
screen already draws. Seeding them is what unlocks week 2 on Learn.
**They are on the live project** (applied 3 November, after a dry run
against a local Postgres 16).

**Protein has figures now, so the app counts it.** The week 2 table gives
protein for six foods (telur, tempe, ayam dada, ikan kembung, Greek yogurt,
canned tuna); tahu and susu are named in its challenge with no figure and are
logged as protein sources without one. `LoggedItem` carries `protein_g` and
whether its food is a deck carb source or a deck protein source;
`toLoggedItem` decides that from the food's `source` and `category`, in one
place for Today and the challenges. The logger shows whichever figure the
programme has given — carbs, protein, both, or that it has neither.

**From week 2, Today shows protein against the deck's band.** 1.6–2.2 g/kg
a day — 109–150 g for Theo's 68 kg — as a bar with the band drawn as a band,
under the carb ring. One band for every day, because the deck gives no
training/rest split. The deck states it "for teen male athletes", and that is
exactly who the app is for: **teen boys who play football, and nobody else,
for now** (confirmed 3 November). It passes no verdict, and says when items with no figure
make the total a floor.

**Four protein rules, from week 2 only.** Breakfast logged with no protein;
lunch or dinner logged with no protein; post-training logged with no protein;
and dinner over 35 g — the top of the deck's "25–35g per meal" sweet spot,
past which it says surplus is burned as fuel. That last one is the first rule
that reads a computed figure rather than a plain event. None fires in week 1:
an athlete is not graded on a lesson they have not had. `evaluate` takes the
programme week; Today gets it from the challenge hook.

**The challenge tracker is general now** (`meal-challenge.ts`, renamed from
`carb-challenge.ts`): a spec per week. Week 2's is the deck's own wording —
protein at **3 or more** of breakfast, lunch, post-training and dinner, the
four meals its challenge slide lays out. Today shows whichever week is
running; Learn shows each week's.

**Each nudge card names its week.** It used to say "Week 1 material" on every
card whatever its source; it reads the rule's `source` now.

**Step 18** — No seeded squad. Real data only (3 November).

**The live project holds one team: Team Jakarta buddies** (join code
`4YPUJR`, programme from 6 November), made by its coach in the app, with one
athlete who joined by link. The seeded Jakarta U16 squad was deleted from the
live database in one transaction: the team, its three unclaimed athletes
(J-01, T-01, JA-01) and, by cascade, their one demo day with two meals, nine
baseline recall rows and two Cooper runs. Nothing touched the real team: its
coach, its athlete and his one recall are as they were. The baseline figures
are still in the programme's Google tracker.

**The seed files that made that squad are gone too** — `0003_baseline_roster`,
`0004_team`, `0005_demo_today`, `0008_coach_code` — so a fresh project
cannot grow it back. What remains in `supabase/seed/` is the programme's
content alone: foods, lessons, advice rules, challenges and badges.

Earlier steps below still mention the seeded squad, seed 0003's baseline and
FUEL01, as history. **`npm run web:demo` still draws a demo squad** from
`mobile/src/lib/__fixtures__/today.ts`; that is the offline preview and the
test fixture, it never reaches the database.

**Week 1 is taken from week 1's material only.** Its challenge stays the
Week 1 PDF's "Add one carb to every meal", which is what `weekly_challenges`
holds and what the tracker checks. Week 2's deck is not read as evidence
about week 1.

**Step 19** — Merged with `main` after PR #6 (3 November): the Indonesian
food database (TKPI, seed `0009_tkpi_foods`), Week 0 / Week 4 assessments
and match days, built in another session. Seven files conflicted; every
conflict was both sides adding something and both were kept. Four things
needed more than that:

**What counts as a source.** With TKPI, nearly every food has some protein
and some carbohydrate -- nasi has 3 g protein per 100 g -- so the challenges
and protein rules stopped asking "is the figure above zero" and ask "is this
a source" (`nutrients.ts`): a deck's own foods are its sources, and a TKPI
food is one when the **first word** of its name is a source the decks name
(telur, tempe, ayam, ikan, nasi, roti, pisang ...). The head word keeps out
"Daun Ubi Jalar", "Jantung Pisang", "Kepala Susu (Krim)" and "Kacang Telur";
it misses dishes like "Gulai ikan". The word lists are Sofia's to review.

**The testing switches are off.** `OPEN_BOTH_FOR_TESTING` (assessments) and
`FOLLOW_UP_OPEN_FOR_TESTING` (recall) opened Week 4 and the follow-up from
day one. The time machine replaces them: Week 4 opens on day 22 and the
follow-up recall on day 29 because the date has got there, as they will for
a real squad. Progress now withholds the post figures until day 22 too, to
agree with the assessments.

**Seeds renumbered.** Main's `0009_tkpi_foods` took 0009, so week 2's seeds
are `0010`–`0012` and run after the food database.

**The logger's "no figure" line** only shows when a portion has no figure at
all; week 2's protein foods carry protein and no carbohydrate, and are not
unknown.

**The live project matches this repository** (3 November): all 18
migrations; seeds for weeks 1 and 2, the badges and the composition table
(15 + 8 deck foods, 1,346 TKPI foods, 9 advice rules, 22 lesson cards); one
team, Team Jakarta buddies, and nothing seeded in it.

**Step 20** — **No demo mode. This is the real app** (3 November).

The Expo link had been published as a demo bundle -- sample data, stand-in
names -- copying how earlier steps shipped it, and the person running this app
opened it expecting the real one. So demo mode is gone, not switched off:

- Every hook's `USE_FIXTURE` branch is deleted (14 hooks and the join screen).
  The app reads the live database and nothing else; no app module imports
  `__fixtures__/today.ts`, which is now test data only, with stand-in names.
- `EXPO_PUBLIC_DEMO_DATA` and `EXPO_PUBLIC_ANON_DEMO` are read nowhere.
  `eas.json`'s `share` profile no longer sets them, `npm run web:demo` and its
  launch entry are gone.
- Both Expo channels, `preview` (the Expo Go link) and `share` (the APK
  handed out), were republished from `main` as the real app.
- The time machine is development-only and is in no published bundle.

`docs/RUNNING-IT.md` was rewritten around this. Earlier steps below still
describe demo mode, the fixture's day one and `web:demo`, as history.

**Step 21** — The employer's feedback list, finished (24 November). The list
was handed over a second time because the first pass (commit `06f07f9`) left
some of it undone. Each item was re-checked against the code, the live
Supabase project and the bundle Expo Go actually serves. What changed:

- **Join screen: no consent checkbox at all.** The first pass only skipped the
  repeated gate when arriving from `/welcome`; the questionnaire still asked
  the paper-form consent question, and a cold invite link still showed the
  whole gate. Now consent is taken once, on `/welcome`. A cold invite link is
  redirected there with its code, and ticking consent looks the team up
  straight away. `consent_signed` (the paper form) is no longer asked of the
  athlete; it defaults to false and is the research team's to record.
- **Copy-to-clipboard for athletes too.** `TeamCodeCard` (code, Copy, Share)
  is on the athlete's Profile and Team screens, the coach's Profile and the
  coach dashboard. The athlete side had loaded the code and never shown it.
- **The dev menu.** It was being seen in Expo Go, whose menu no app code can
  disable. The fix is a release build people can open from a link: the web
  app is now built and served from the same Vercel project and host as the
  Expo Go route (`scripts/build-web.mjs`, `vercel.json`). Browsers get the
  app; Expo Go's header still gets its manifest. Invites are now an https link
  to it. RUNNING-IT.md says how it is served and how to check both audiences.
- **Coach fuel gaps.** `/coach/athlete/[id]`, from "See fuel gaps" on each
  dashboard card, draws the same charts as the athlete's `/gaps` through one
  shared `GapReport`. `fetchGaps` takes an optional participant id; RLS
  (`can_see_participant`) already limits a coach to their own squad.
- **Programme / program.** Nothing said "program" — not the source, the seeds,
  git history or the live Expo Go bundle. `spelling.test.ts` now fails on any
  "program" in the app or its seeded content, so it stays that way.
- Dates the app *shows* read as "Tuesday 10 November 2026" rather than ISO
  (profile, coach team, gap window, baseline days); entry was already a
  calendar everywhere.
- Already done and verified live: the email redirect (Supabase sends every
  verify link to the Vercel page, not localhost), the calendars, the code
  capitalisation and the "Before you start" sentence. Tests now pin the last
  two on screen.

**Step 22** — Advice cards for weeks 3 and 4 (25 November). Three rules in
`supabase/seed/0015_week3_week4_advice.sql`, gated in `advice.ts` the way
protein is (`RECOVERY_WEEK = 3`, `GAME_DAY_WEEK = 4` in `targets.ts`). Every
message is copied from the week 3 and 4 seeds, and a schema test fails if a
sentence is not found in its own week's deck.

| Rule | From | Fires when |
|---|---|---|
| `no_presleep_snack_training_night` | Week 3: "On training nights, have warm milk or a banana 30 minutes before sleep." | A training or match day, dinner logged, and no evening-snack food whose first word is susu, pisang, milk or banana |
| `urine_three_or_four` | Week 3: "3–4: drink more today." | Urine colour 3 or 4. Five and above stays `urine_five_or_worse`, so one reading never fires both |
| `top_up_snack_hour_before` | Week 4 slides, the "1 HR BEFORE" row: "Top-up snack + 500mL fluid. Pisang (banana) or roti + selai kacang (bread + peanut butter)." | A training or match day with a session time, the pre-training slot still empty, in the last hour before it starts |

In the last hour before a session, from week 4, the top-up card **replaces**
`pre_training_meal` rather than sitting beside it: "a proper meal 2 to 3 hours
before" is by then a moment that has gone, the same reason that card already
stops at the start. If the week 4 row is missing, the week 1 card still shows.

Re-used rather than duplicated: "breakfast before training" is
`no_breakfast_training_day`; "recovery within 30 minutes" is
`refuel_window_open` and `post_training_no_protein`. Nothing checks water on
waking, which the check-in does not record. Two sentences are trimmed: the
snack loses its "Second: " list marker, and the top-up joins the slide row's
two cells with a full stop. Both, the three severities (1 each) and the 3–4
band are Sofia's to confirm — the workbook's own scale reads 3 as
"Acceptable — keep drinking", which the week 3 deck groups with 4 as
"drink more today".

`isPreSleepFood` moved to `nutrients.ts` so the engine can use the week 3
challenge's own test without importing the Supabase client.

**1242 tests pass.**

**Step 23** — A language switch and a theme switch (26 November). Both are
Theo's asks from the 25 November call: "could you possibly add like a light or
dark mode ... depending on their preferences", and "is there like a feature
that makes you be able to change the language when you're logging in or
signing up?" Sofia: "that would be awesome to make it customized."

*Where they are.* English / Bahasa Indonesia as a two-letter pill at the top
of the sign-in, the coach sign-in, the consent gate and the join
questionnaire, so the language is chosen before anything is read. Both
switches (language, and System / Light / Dark) at the foot of the menu, which
every athlete and coach screen has, and again on Profile under *Settings*.

*How.* `lib/preferences.ts` holds both, in the shape `clock.ts` already uses:
module state, `useSyncExternalStore`, AsyncStorage behind it, read back in the
same wait as the time machine so the app never opens in the wrong colours or
language and flips. They are device settings, not account settings: they have
to work on the sign-in screen, before there is an account. `useTheme()` reads
the preference, so all 61 files that call it follow without being touched;
the status bar follows the app's theme, and `Appearance.setColorScheme`
passes the choice to the OS so the keyboard and system dialogs match. The
language defaults to the phone's (Indonesian if the phone is set to `id` or
the old Android `in`, otherwise English).

The words are in `mobile/src/i18n/en.ts` (the source) and `id.ts`, which is
typed against it: a key missing from the Indonesian fails the typecheck.
Screens read them with `useStrings()` and hand the dictionary to any helper
that builds text (`dayCue(…, t)`, `macroLine(m, t)`, `shortDate(iso, t)`), never
letting a helper look the language up itself -- see *Things that will bite*.
Dates come from the dictionary too ("Sel, 10 Nov"), not `Intl`.

**No new dependency.** The brief's stack table names `expo-localization` +
`i18next`. Neither went in: `expo-localization` is a native module, the
phones take this app as an OTA update to an APK built without it, and with
the runtime version tied to the SDK the update would be delivered and crash.
`Intl` reads the phone's language in Hermes and the browser, and a typed
object does what `i18next` would here with a compile-time check it lacks.

**What is not translated, on purpose: the programme's own sentences.** The
Learn cards, the weekly challenge titles, the advice sentences, the urine
scale's wording and the 1–10 scale anchors are the decks' and the workbook's
words, and they stay as written in both languages; the scale guide says so in
Bahasa. A translation of a dietitian's sentence is a sentence she has not
reviewed. The schema has carried `advice_rules.message_id` since step 2 for
exactly this, and a card now shows it when the row has one -- every row is
null today, so advice cards read in English inside Bahasa chrome. Badges are
the app's own words, so they are translated by `code`, with the row as the
English and the fallback.

Server messages (Supabase Auth's "Invalid login credentials", the database's
own `raise exception` text) are looked up by their exact wording in
`id.ts → errors` and shown translated on the sign-in, join and save screens;
one the dictionary does not know is shown as it came.

Two things changed in English along the way: the challenge card's "Starts"
line reads "Starts Mon 9 Nov" instead of `Starts 2026-11-09`, and "Last done"
on a Learn week prints a date rather than the ISO string.

Tests: the preference store (device language, persistence, bad stored values,
the OS hand-off), the dictionaries held to each other (every key, same shape,
no blank, no `undefined` in an interpolation, every badge and assessment code
covered, and the exact list of keys whose Indonesian is the same word as the
English, so a copied-not-translated line fails), the switches re-rendering a
screen, the sign-in in Bahasa including a translated refusal, the advice card
using `message_id` and never inventing one, and the mascot's vocabulary rule
run again over its Indonesian lines. Checked by eye in the web build in both
languages and both themes, at 360 px: no clipping or overflow anywhere.

**1296 tests pass.**

**Step 24** — Learn run week by week (27 November). The rest of the 25
November call's Learn feedback, all of it the app's side:

| Asked | By | Built |
|---|---|---|
| "Can the learning section be in tandem with the week that the athlete is on?" | Sofia, 13:18 | Learn leads with the current programme week, marked *This week*. Earlier weeks stay open and show how their check went; later weeks are locked and say the day they open, and a direct link to one says the same instead of showing it early. No programme to follow (a coach, no first day) means every written week is open; after the programme ends, all four are. |
| "If it's protein, it's the protein week" -- advice "in real time for that week" | Sofia, 16:00 | The advice cards put this week's material first, then severity. The week is read off each rule's own `source` (`week-2-deck`), so the app ranks no domain itself. |
| "Is it quite long ... if you keep on scrolling?" / "not too overwhelming" | Theo, 19:53 and 20:02 | A week is one card at a time: progress bar, "3 of 10", Back and Next, ending on the week's check. *Show the whole lesson* puts the old column back. The challenge stays under the card, because ticking it is daily. |
| A quiz "before they move on to the next week ... to ensure that they actually learn" | Theo, 20:02; Sneha, 20:43 | **Replaced in step 25.** Step 24 built a quiz from the decks; Sofia had already answered Theo on the call with the WEEKLY LOG's questions, so step 25 put the Sunday check-in in its place. |
| "A toggle ... did you know, or fact for the day" | Sofia, 20:59; Theo, 21:31 | *Did you know?* on Today, folded until tapped: one of the week's statistic cards a day, in turn, the same for the whole squad, with its week and card and a link to the lesson. After the programme, all four weeks' facts take turns. |

**Nothing in the fact is written by the app.** It is one of the week's own
`stats` rows (`lib/weekly.ts`), figure and caption as the deck prints them.

Tests: `weekly.test.ts` (the week arithmetic, access, facts, when the
check-in is offered), three new advice-ordering tests, and
`learn-weekly.test.tsx` for the list, the locked week, the one-card lesson,
the prompt and the fact card. Looked at in the web build in both languages:
the lesson stepper, the prompt and the fact card. Without a demo login the lesson rows were supplied to the browser
by intercepting the two `lesson_cards` / `weekly_challenges` requests with
the fixture rows; the gated list (*This week*, *Opens Wed 11 Nov*) needs a
signed-in athlete and is held by the tests instead.

**1349 tests pass.**

**Step 25** — The Sunday check-in, from the WEEKLY LOG (27 November). Sneha
shared the research tracker and the programme's Drive folder. The tracker's
WEEKLY LOG tab is the Sunday check-in Theo collected on WhatsApp -- "One row
per athlete per week -- no daily logging required" -- and on the 25 November
call Sofia had answered Theo's quiz idea with it: "you can use those questions
for capturing if the athlete has really understood what has been taught."
So step 24's deck-built quiz and its on-phone scores are gone, and the week's
check is now this.

*The questions.* Five, the tab's own columns. The four fixed ones are worded
as Theo sent them in the week 3 message (Drive, `WEEK 3/Week 3s message`):
average training energy (1–10), average urine colour (1–8), average water per
day, breakfast last week (every day / most days / some days / skipped). The
fifth is the tab's *Week Behaviour Check* and changes each week; it is a row in
`checkin_questions` (seed `0016`). Week 2's is verbatim from the same message
("Did you add a protein source to 3+ meals last week?", four answers); week
3's is the sleep hours the week 3 challenge slide asks to "report Sunday".
**Weeks 1 and 4 have no wording anywhere in the folder** -- the tab has the
answers ("Less cramps", "Better") but not the questions -- so both are drafts
marked `source = 'draft'`, and the screen says "Draft question — awaiting the
dietitian's review" beside them.

*Where it goes.* `weekly_logs`, a fifth research table, column for column
with the tab (`20261127000001_weekly_logs.sql`): week, theme, athlete, the
three averages, breakfast compliance, week behaviour check, answer, notes, one
row per athlete per week. An athlete inserts and updates their own; a coach
reads and writes nothing. A second visit edits the row. The question rows are
app tier (`20261127000002_checkin_questions.sql`), readable, not writable
from a phone. Seed `0017` loads the tab's twelve rows for the demo squad's
three athletes, verbatim, so the pitch shows real check-ins.

*The screen* (`/learn/check/[week]`, `lib/weekly-log.ts`). The averages start
from the athlete's own daily logs for that programme week when there are any,
and say so; breakfast is never pre-picked, but the log's count is shown
beside it. All five are needed to send; notes are optional. Offered on Today
from a week's sixth day until it is in (it never blocks the next week), and
from each week on Learn once it is open, marked *Checked in ✓* when done.
The lesson's last card now goes back to Learn.

**Applied to the live project on 28 November** (see step 26). Before that,
the lookup of which weeks are in failed, and a failed lookup offers nothing:
no prompt on Today and no link on Learn, rather than a prompt that opens onto
an error. That guard stays, for any project the tables are missing from.

Tests: `weekly-log.test.ts` (the logs' averages, the starting answers, what
is required, the row in the tab's columns), `weekly-log-schema.test.ts` (the
table's columns in the tab's order, nothing app-side in the research
migration, the write policies, the four questions and which are drafts, the
demo rows against the tab), and the check-in in `learn-weekly.test.tsx`
(the five questions, the draft note, nothing sent half-answered, the saved
row, the log prefill, a choice question, editing a week already in, a week
not reached). Looked at in the web build in English/light and Bahasa/dark,
with the question row supplied by intercepting its request.

**Step 26** — Everything else from the 25 November call that needed no new
source (27 November). Sneha, the day before the demo: do what Sofia and Theo
asked rather than wait for sign-off; leave the AI advice layer until the
guideline sources arrive.

*Weeks 1 and 4's check-in questions* are worded from the answers the tracker
already holds for them ("Less cramps", "More energy and better sleep after
rice at night"; "Better", "Bit better") -- `source = 'tracker-answers'` in
seed `0016`. Week 1 asks "Did you notice any difference after adding carbs
this week?"; week 4 offers Better / A bit better / The same / Worse.

*The end-of-programme reflection* (`/reflection`, `lib/reflection.ts`,
migration `20261127000003_programme_reflections`). Sofia's three questions in
her order -- how was the programme (1-10), did you like it (Yes / Somewhat /
No), what was your best takeaway -- and an optional fourth for the feedback
Theo named. Opens with week 4's check-in (its sixth day) and stays open;
offered on Today until it is in; one row per athlete, edited on a second
visit. App tier: the tracker has no tab for it.

*The coach's research export* (`/coach/export`, `lib/export.ts`), in the
coach's menu. One CSV per tracker tab -- participants, daily log, weekly log,
recalls, assessments -- plus the reflections, each with its table's columns in
the table's order and the tracker's participant code and name in place of
the internal id. Row level security decides whose rows: a coach gets their
squad. A file download on web; the share sheet on a phone (no native module,
so it is OTA-safe). Cells are RFC 4180-quoted, a typed formula is kept as
text, and the file carries a byte-order mark so Excel reads the dashes and
the Bahasa. Checked against the live project: the four original tables
answer with every column listed.

*Bahasa for the programme's content.* The twelve advice cards' `message_id`
is filled (seed `0018`, loaded on the live project over REST). The lesson
cards, their points, the themes and the challenges are translated in the app
(`i18n/content-id.ts`, 289 entries keyed by the exact English, applied by
`i18n/content.ts` at display only -- the check-in still saves the English
theme). Citations, food and product names are left as written. None of it is
reviewed by Sofia or a native speaker; `content-id.test.tsx` fails the moment
a key stops matching a seed.

**On the live project since 28 November:** migrations `20261127000001`,
`0002`, `0003` and seeds `0016`, `0017`, applied through the Supabase
connector once it reached this project (the combined file had first been
dry-run on PGlite on top of all 18 earlier migrations). 21 migrations live,
the same 21 as the repository.

**Step 27** — The programme behaves like the programme (28 November).
Sneha: after 24 November the athletes are not logging meals any more, so the
app must not ask them to; and the fact of the day should be a fact, not a
pointer to the lesson.

*Three phases, each as it is in real life* (`programmeOver`, `loggingAsOf`
in `lib/programme.ts`). Before day one: the baseline recall only (unchanged).
Days 1-28: the daily app. **From day 29** (25 November for the demo squad):
Today drops meals, the evening check-in, the streak, the fuel ring, the
challenge, the advice and the fact of the day, says the four weeks ended on
the 24th, and lists only what is left -- the follow-up food recall (or that
it is all in), week 4's check-in if missing, the reflection -- with a link to
Progress. The meal logger and the evening check-in close (`ProgrammeGate
daily` sends them to Today). Fuel gaps, the coach dashboard and the team
boards end their "last N days" on day 28 instead of sliding into days nobody
logs, and the coach is told the programme has ended rather than "0 of 3
logged today".

*The fact of the day, rebuilt* (`daily_facts`, migration `20261128000001`,
seed `0019`, `lib/daily-facts.ts`). Seven short facts per week, one per day,
in the order the week's lesson runs, so day 7 finishes the lesson: the week
taught a part a day. Each is the lesson's own claim in its own figures,
shortened; `daily-facts-seed.test.ts` fails on a figure the week's lesson
does not print, on a card from another week, or on the wrong order. The card
shows the fact straight away (Sofia's toggle folds it), *Day 3 of 7 · Week
1*, a dot per part covered, and the card it comes from; the "Read the
lesson" link is gone. Bahasa sits in `fact_id`. Applied to the live project
28 November. Unreviewed.

**Step 28** — Today made friendlier and shorter (28 November), from a
design critique of the screen (about 2,900px of scroll, 12 stacked blocks,
the meals near the bottom, the weekly check-in invisible unless due).

* **The fun fact lives behind a 💡** in the top-right corner, which glows and
  pulses until today's fact is opened. It opens a card: the mascot in a pose
  picked for that fact, the fact's own picture (an emoji) and its one number
  drawn big, the fact, and a dot per part of the week's lesson. Pictures,
  headlines and poses are columns on `daily_facts` (migration
  `20261128000002`, seed `0020`); every figure in a headline is one its fact
  states, in both languages, and the test checks it. The fact is on the card,
  never in the mascot's speech.
* **One cheerful card at the top**: the astronaut, the day's line, the week's
  streak dots and the streak chip -- what were three separate blocks.
* **The weekly check-in is always on Today**: a card when it is due, and
  otherwise one line -- "Week 4 check-in opens Mon 23 Nov", or "Week 3
  check-in done · See answers" (`checkInStatus` in `lib/weekly.ts`).
* **Meals moved up** to straight after the fuel ring; *Log a meal* and
  *Check-in* sit side by side; the **advice is one card you flip through**
  (`NudgeStack`); prompts that are not due take no space.
* Today is now a loader (`TodayScreen`) and a view (`TodayView`), so it can be
  drawn from fixed data in a test or a design preview.

**Step 29** — The fun facts, rewritten to be read at a glance (28 November).
Sneha: "it just looks like text ... highlight things, like Duolingo". Each of
the 28 now has a short catchy title ("The golden 30 minutes"), the fact in a
sentence or two with its key words marked `**like this**`, and a green "Try
this" action -- English and Bahasa (migration `20261128000003`, seed `0021`).
The card draws a chunky 7-step bar (*Day 6/7*), the picture band with the
mascot and the number in a pill, the bold title, the fact with the marked
words bold and highlighted (`components/rich-text.tsx`), the tip box and the
button. The seed test still fails on any figure the week's lesson does not
print -- now across title, fact and tip -- and on an unclosed highlight or a
fact too long to read in a few seconds. The app's wording; unreviewed.

**Step 30** — Quieter facts, the mini quiz, and its rewards (28 November).

* *Quieter.* Sneha: "it is looking very AI generated, make it subtle." The
  copy lost its em dashes and exclamations and keeps one bold point per fact;
  no emoji on the card or the buttons; a drawn bulb with a small dot.
* *The printed card.* From Sneha's references: the fact is a cream card with
  a dark outline on a teal one (`components/stack-card.tsx`), a drawn bulb,
  "DID YOU KNOW?" in the display face, the title, the fact, "Try this", the
  mascot at the foot beside the day, a black close and a "Got it" pill.
* *The mini quiz* (`/learn/quiz/[week]`, `lib/quiz.ts`, migration
  `20261128000004`, seed `0022`). Theo's "quiz before they move on to the
  next week"; step 25 had replaced the first quiz with Sofia's WEEKLY LOG
  questions, which stay as the check-in. Now one question per day's fact,
  three options, so a score says which days did not stick. Opens on the
  week's seventh day; offered on Today as a small teal card until taken,
  then one line with the score and a retake. Each answer says at once if it
  was right and which day's fact it was; the end shows the score, a star per
  right answer, and the days to look at again. The latest attempt per week
  is in `quiz_results`, which the coach reads and exports. Every right
  answer's figures are its fact's own (checked).
* *Rewards.* Four badges on the existing ladder (migration `20261128000005`
  adds two criteria, seed `0023`): Quick Learner (1 quiz), Four Quizzes,
  Full Marks (7/7), Top of the Class (7/7 on all four). The result screen
  shows a gold "NEW BADGE" card for each one that attempt earned.

All on the live project.

**Step 31** — Meal templates (2 December). Sofia, asked whether the app
should carry diet plans (28 November): "Yes, including it would be ideal.
The week four has meal templates included. It isn't personalised. As that
isn't scalable without a dietitian/nutritionist." So `/meals` (in the menu,
and a card at the top of Learn) carries the programme's general templates,
the same for everyone, in its own words: the **game-day plan** (week 4
slide, all five steps), **around training** (week 1 slide), **a day of
protein** (the ~120 g example day from the week 4 guide, section 3) and
**before bed** (week 3 slide), under the rule the first two weeks taught --
a carb and a protein at every meal. Migration `20261202000001`, seed `0024`;
`meal-templates-seed.test.ts` holds every slide-sourced line word for word
to the lesson seeds. Bahasa is the app's, unreviewed. Sofia's message
mentions a separate "game day guide" sent to the group, which is not in the
Drive folder: if it has more templates, they are rows to add.

Also fixed: `coach-team.test.tsx` picked the calendar's direction by
comparing month names as text, which broke once today was in December.

**Step 32** — Parental consent and the clinical safeguards (4 December), asked
for "before we go wider". **Live since 5 December**: migration
`20261204000001` and seed `0025` applied, then the OTA update (see
`supabase/README.md` and `docs/RUNNING-IT.md`).

*Consent, for UU PDP 2022.* Every pilot athlete is under 18 and what they
log is health data, so a parent or guardian consents, in the app, not the
athlete. On `/welcome` the athlete's old tick-box is gone: the phone is
handed over ("Hand the phone to your parent or guardian"), the parent reads
a notice -- what Fuel Factor is and is not, what is collected, why, who sees
it, **where it is stored (Supabase, Singapore, outside Indonesia)**, **how long
it is kept** and their rights -- then gives their name, relationship and a
phone number or email, ticks four statements (guardian of a child under 18;
collection including health data; storage outside Indonesia; education not
clinical) and types their name again to sign. The exact notice is stored
with the consent (`NOTICE_VERSION` in `lib/guardian-consent.ts`; bump it
when the words change). The database refuses to link any account to an
athlete without it (a trigger, so `claim_participant` and `join_team` both
need it). Athletes already linked meet the same form at `/guardian-consent`
(`GuardianGate` at `/`, `GuardianWatch` in the root layout for deep links;
it fails closed). Profile shows the consent and withdraws it in two taps;
withdrawing hides the athlete from their coach everywhere, in row level
security, and the dashboard lists them as withdrawn by name and date. The
coach sees each parent's name and contact, or "not signed in the app yet".

*Clinical safeguards.* (1) Add, never short: three seeded advice sentences
described a shortfall ("Starting your day at 0g protein means an entire
repair window is missed") and now lead with what to add; the athlete's gap
charts say "adding about 40 g more carbohydrate would reach the programme's
band" and key those days "Room to add more" in blue, not red. The coach's
wording is unchanged. (2) Under ~1,200 kcal logged on a finished day with
breakfast, lunch and dinner logged and every food carrying a kcal figure is
a coach-only flag, LOW LOGGED INTAKE. (3) Energy (morning or training) at
1-3 on three check-ins in a row is a coach flag, LOW ENERGY · CONSULT A
DIETITIAN. Both sit under a "Needs attention" box that says athletes never
see flags. (4) "Fuel Factor is a nutrition education tool, not a clinical
service" (`EducationNote`) on Today, Meals, Learn, each week, the quiz, the
fact of the day and the gap charts. (5) "Speak to a doctor before starting
any supplement" (`SupplementNote`) under the recall's supplements field and
under any lesson card, fact or quiz question that names a supplement or a
dose (`lib/safeguards.ts`; week 4's vitamin D card, its fact and its quiz
question). All in both languages; `clinical-safeguards.test.ts` holds the
two sentences word for word.

Data location, answered: Supabase project in Singapore (AWS
`ap-southeast-1`) for the database, auth and the photo bucket; Vercel for the
web app's static files; no analytics.

**1581 tests pass.**

**Step 33** — The rocket race (4 December), Theo: "Can you please add a
rocket animation. Every time you complete a week or reflection or goal you
add fuel to the rocket, making it blast higher. That can be the way of
seeing who is the best." **Live since 5 December**: migration
`20261204000002` (`team_fuel`) applied after `20261204000001`, then both
phone channels published (update groups in `docs/RUNNING-IT.md`), and the
code pushed to `main` as `3044025` (EAS records it as `c32f9ea`, the same
tree before it was re-authored), so the web app on Vercel has it too.

*Fuel.* One load per week checked in (up to 4), per week's challenge marked
done at least once (up to 4, the Challenger badges' rule) and for the
reflection (1): nine loads is orbit. Five stages: on the launch pad (0),
lift-off (1-2), through the clouds (3-5), in space (6-8), in orbit (9).
`lib/fuel.ts`. Teammates' counts come from `team_fuel`, a security definer
function in the leaderboard's mould: a first name and three counts, scoped to
the caller's squad, without athletes whose guardian consent is withdrawn,
no anon. A teammate's check-in answers and reflection stay unreadable; the
function only says that one exists. The guardian notice's "Who can see it"
now says teammates see how much of the programme each has finished
(`NOTICE_VERSION` unchanged: never deployed).

*The race* is at the top of Team: "Who is flying highest?", the highest
rocket named (shared when tied, nobody on zero), then every athlete's rocket
side by side in rank order, each climbing to its height when the screen
opens, one after another, trailing exhaust. Lanes are labelled 1st, 2nd...
with shared positions for equal fuel, the athlete's own marked "You". Under
it: where the athlete's rocket is, what fuelled it, and how to add fuel.
Wider squads scroll sideways.

*The launch.* After a week's check-in, a challenge ticked (or a photo, which
marks it done) or the reflection is saved, the phone reads the tank again
and, if it went up, launches: engines light on the pad and the stack shakes
while the clouds puff out and the fuel gauge fills its new segment, then it
blasts off to its new height while the stars rush past, and "+1 FUEL" with
the reason and the stage. "See the rocket race" goes to Team. An edited
check-in or a second tick in a week adds nothing and launches nothing.
Failures are silent; the save never depends on the rocket. Reduced motion
gets the end state, still.

*The art* is drawn in SVG after the brand board -- the orange tank, cream
boosters, the orbiter with its teal nose and wing edges, navy outlines,
layered orange and yellow exhaust clouds, four-point stars and the nutrient
roundels -- so the flames, clouds and rocket move separately
(`components/rocket-art.tsx`, `rocket.tsx`, `rocket-sky.tsx`,
`rocket-race.tsx`, `rocket-launch.tsx`). It is an illustration in the logo's
style, not the logo: no wordmark, no lockup composed.

**Step 34** — The food composition table, with micronutrients (5 December).
Sneha passed on the programme's "Clinical Guidelines Repository" and its
database brief: TKPI 2017 to "replace or augment" the old table "for better
micronutrient coverage on Indonesian foods", USDA FoodData Central as the
fallback "for omega-3, Vitamin D, and calcium", OpenFoodFacts for barcodes
later. **Live since 5 December: the migration and seed are on the live
project and both phone channels carry the app side (update groups
`09dc69f7` and `01e3e32e`, from `4cb6e2e`, which is `820f665` on `main`).
On `main` and in the web app since the same day.**

*The data.* The official TKPI 2017 PDF from the Kemenkes repository, parsed
by position into all 1,146 foods and their 22 figures
(`supabase/data/tkpi-2017.csv`). panganku.org was tried first and dropped:
it truncates figures and shows a missing one as 0. 1,015 of the app's 1,346
composition foods matched a TKPI code (823 by name, 192 by near name with all
four macros within 11%) and take its figures; 331 matched nothing and keep
their macros with no micronutrients; 183 TKPI foods the app lacked are added.
27 published values no food can have (copper in µg, a thiamin of 200 mg) are
withheld. USDA lends magnesium, vitamin D and EPA+DHA to 53 fish, seafood,
egg, dairy, liver and soy foods, each mapping explained in
`usda-fdc-mapping.csv`; kembung comes to 1,441 mg EPA+DHA per 100 g against
the guidelines' "~1,500". Five deck foods take micronutrients where the
protein agrees with the deck's. Everything decided is in
`supabase/data/README.md`; `tools/` rebuilds it.

*The schema.* Migration `20261205000001_food_composition`: `food_items.tkpi_code`,
a `food_nutrients` table (one row per food, per 100 g, null is no figure,
read by any signed-in user, written by none), and `compute_recall_nutrition`
now also writes `recall_nutrition.micronutrients`: 13 nutrients, each a total
over the foods that have a figure plus how many do and do not. Macros are
computed exactly as before. Seed `0026` (about 250 KB) loads the data.
Checked on a local Postgres with every migration: counts, re-run changes
nothing, the decks' 23 foods still the short list, a recall day adds up by
hand, RLS refuses writes, another athlete is refused, anon reads nothing.

*The screen.* After a recall day is saved, under the four macros: "Vitamins
and minerals", each figure, "2 of 3 foods" where some foods had none, and one
line saying such a total is a floor. No target, no "low". English and
Bahasa.

**Step 35** — The training calendar, with meal reminders (5 December).
Theo, after talking it over with Sofia: "add calendars for each training
session and match day with times, so we can remind or support them with the
meal suggestions according to their performance times." Sneha chose phone
notifications (which need a new APK) and a calendar the coach sets for the
squad, with athletes adding their own. **Live since 5 December: the
migration is on the live project, both phone channels carry it (update
groups `09dc69f7` and `01e3e32e`, from `4cb6e2e`, which is `820f665` on
`main`), and a new APK with `expo-notifications` is built, the one to hand
out now (its link is in `docs/RUNNING-IT.md`). On `main` and in the web app
since the same day.**

*The schema.* Migration `20261206000001_training_calendar`: one table,
`calendar_events`. A row is a squad event (`team_id`: the team's coach
writes it, its athletes read it) or an athlete's own (`participant_id`: that
athlete alone reads and writes it; **not their coach**). Kind is training or
match; a date, a start and an optional end as a local wall clock, like
`training_sessions`; an optional name; a `series_id` shared by "every week
for N weeks". RLS: a coach cannot touch another team's, an athlete cannot
write the squad's or a teammate's or move their own onto the squad, anon
gets nothing. App tier: it writes no research table and is not exported.
Checked on a local Postgres with every migration (31).

*The plan on the clock* (`lib/meal-timing.ts`). A session takes the "Around
training" template and a match the "Game day" one (seed `0024`, the Meals
screen), every word theirs. The app adds only the arithmetic the labels
spell out: "1–2 HRS BEFORE" a 16:00 session is 14:00–15:00, "WITHIN 30 MIN"
of a 17:30 end is 17:30–18:00, "1 HR BEFORE" a 09:00 match is 08:00. Each
clock is tied to its label's words: reword a label and that step keeps its
place but loses its time. No end time means recovery has no time, not a
guessed one.

*The screens.* Schedule in both menus (`/schedule`, `/coach/schedule`): four
weeks of events by day, Squad or Yours on each, the plan under each one, add
(training or match, day, times on the quarter hour, an optional name, repeat
1–12 weeks) and remove (one, or this and the weeks after). On Today,
"Today's plan": today's sessions and the night before tomorrow's match, with
each step's one line. Nothing on a day with neither. English and Bahasa.

*The reminders* (`lib/reminders.ts`). Local notifications from
`expo-notifications`: scheduled on the phone from the calendar it already
read. No server sends them and no push token exists. Off until the athlete
turns them on on the Schedule screen; the phone asks its permission then. A
reminder at each timed step that is not during play (before training, when
it ends, an hour before a match, when it ends) and at 18:00 the evening
before a match. Two weeks ahead, at most 48. Opening Today or the Schedule
re-syncs them, so a session the coach moves is moved on the phone. Turning
them off or signing out removes every one. **The APK already handed out
cannot show them**: the module is native, so the code checks for it first
and says "Reminders need the newest Fuel Factor app" instead of failing; the
calendar and plan work there and in the browser. Needs a new APK
(`eas build --profile share --platform android`).

**Step 36** — Show the password while typing it (7 December). Sneha, from
the APK, with "Invalid login credentials" on screen: "Password screen, add
view option". An eye in the password field of both sign-ins, the athlete's
and the coach's (`components/credential-fields.tsx`, the one place both
draw it). Tap it and the password shows, still editable; the eye is struck
through and reads "Hide password" ("Sembunyikan kata sandi"); tap again to
hide it. It starts hidden every time the screen opens and nothing is saved.
Drawn with `react-native-svg` like the app's other icons, so it needs no new
APK: it reaches the phones as an ordinary update. **Live the same day:** on
`main` as `dd11450`, in the web app, and on both phone channels (update
groups `046b659b` and `19055e61`).

**1727 tests pass.**

`cd mobile && npm run check` runs theme generation, typecheck,
lint and tests. Run it before saying anything is done.

To look at the app: `cd mobile && npx expo start --ios`, or `npm run web:live`
for the browser on port 8096. Both use the live database, so sign in as a
test athlete.

### Where things are

| Path | What |
|---|---|
| `mobile/src/app/index.tsx` | The front door. The only screen that decides who sees what |
| `mobile/src/app/today.tsx` | Today. Behind the programme gate |
| `mobile/src/app/before-you-start.tsx` | The athlete's whole app before day one: the countdown and the three baseline days |
| `mobile/src/app/welcome.tsx` | Consent gate, team code, claim an athlete. Takes `?code=` from a link |
| `mobile/src/app/join/[code].tsx` | The PARTICIPANTS questionnaire. No consent here: a cold invite link is sent through `/welcome` first |
| `mobile/src/app/coach/athlete/[id].tsx` | One athlete's fuel gaps, for their coach |
| `mobile/src/components/gap-report.tsx` | The gap charts and legend, shared by athlete and coach |
| `mobile/src/components/team-code-card.tsx` | The join code with Copy and Share, wherever a code is shown |
| `mobile/scripts/build-web.mjs` | Lays the web build beside the Expo Go update on Vercel |
| `mobile/src/app/profile.tsx` | Athlete or coach. Measurements shown, never editable |
| `mobile/src/app/recall/index.tsx` | The two rounds and which days are in |
| `mobile/src/app/recall/[day].tsx` | One recall day. Every RECALL column but `est_calories` |
| `mobile/src/app/recall/all.tsx` | All three days of a round, in one sitting. Still three saves |
| `mobile/src/app/coach/account.tsx` | Coach sign-up and sign-in. Email and password |
| `mobile/src/app/coach/team.tsx` | Create a team, the invite link, the programme start date |
| `mobile/src/app/log/[slot].tsx` | Food logger |
| `mobile/src/app/check-in.tsx` | Evening check-in |
| `mobile/src/app/team.tsx` | The leaderboard, the MVPs and the badges |
| `mobile/src/app/progress.tsx` | Baseline against now |
| `mobile/src/app/coach/index.tsx` | The coach dashboard. Web via `npm run web` |
| `mobile/src/app/learn/index.tsx` | The week list |
| `mobile/src/app/learn/[week].tsx` | One week's cards |
| `mobile/src/lib/targets.ts` | The carbohydrate bands. The deck's numbers, nothing else |
| `mobile/src/lib/today.ts` | Day summary, slot roll-up, day type |
| `mobile/src/lib/logger.ts` | Food search, portions, writes and slot ticks |
| `mobile/src/lib/check-in.ts` | The DAILY LOG fields, limits, and the workbook's two scales |
| `mobile/src/lib/advice.ts` | Rule evaluation. Pure — `now` is passed in, never read |
| `mobile/src/lib/streak.ts` | Streak length, the seven-day strip, best run |
| `mobile/src/lib/session.ts` | Training session times, as minutes since midnight |
| `mobile/src/lib/team.ts` | Ranking, the MVP, the board query. Pure — `today` is passed in |
| `mobile/src/lib/badges.ts` | The ladder. Awards derived on read, never stored |
| `mobile/src/lib/progress.ts` | Baseline vs now. Verdict-free by design |
| `mobile/src/lib/coach.ts` | The squad roll-up and the two flags |
| `mobile/src/lib/learn.ts` | The four weeks, the cards, challenge completion |
| `mobile/src/lib/photos.ts` | Challenge photo paths, upload, signed URLs |
| `mobile/src/lib/auth.ts` | The team roster and claiming a name on it |
| `mobile/src/lib/account.ts` | Athlete accounts, sign out, and who is signed in as what |
| `mobile/src/lib/supabase-config.ts` | The committed Supabase defaults, so no bundle ships without them |
| `mobile/src/lib/coach-auth.ts` | The coach's account and the team they own |
| `mobile/src/lib/join.ts` | The PARTICIPANTS questionnaire, its validation and `join_team` |
| `mobile/src/lib/invite.ts` | The invite link and its message. Pure |
| `mobile/src/lib/consent.ts` | The gate's words, in one place, because two screens take consent |
| `mobile/src/lib/guardian-consent.ts` | The parent or guardian's consent: the form's rules, the stored notice, status, withdrawal |
| `mobile/src/components/guardian-consent-form.tsx` | Hand-over, notice and signing. Shared by `/welcome` and `/guardian-consent` |
| `mobile/src/components/guardian-gate.tsx` | Nothing for an athlete without a live consent. Fails closed |
| `mobile/src/components/guardian-consent-panel.tsx` | The consent on Profile, and withdrawing it |
| `mobile/src/lib/safeguards.ts` | The clinical safeguards that are lines of text; what counts as a supplement |
| `mobile/src/components/safeguard-notes.tsx` | `EducationNote` and `SupplementNote` |
| `mobile/src/lib/recall.ts` | The RECALL fields, limits, parsing and writes |
| `mobile/src/lib/recall-window.ts` | Which recall is due. Pure — every input is passed in |
| `mobile/src/lib/programme.ts` | Whether the four weeks have started. Pure — the date and today are passed in |
| `mobile/src/lib/clock.ts` | The time machine's simulated date. `todayIso()` reads it. No Supabase import, on purpose |
| `mobile/src/components/time-machine.tsx` | The floating pill and the month calendar |
| `mobile/src/lib/meal-challenge.ts` | Each week's challenge checked against the log, one spec per week. Pure apart from one fetch |
| `mobile/src/components/meal-challenge-card.tsx` | Seven columns of meal pips and the status line |
| `mobile/src/lib/nutrients.ts` | Whether an item counts as a carb or a protein. Import-free, because the advice engine uses it |
| `mobile/src/components/protein-bar.tsx` | Today's protein against the week 2 band |
| `mobile/src/lib/recall-nutrition.ts` | The client half of the backend macro seam, and the day's micronutrients |
| `supabase/data/` | TKPI 2017 as a CSV, the USDA mappings, the deck links, and the tools that build seed `0026`. Its README says where every figure came from |
| `mobile/src/lib/profile.ts` | Athlete and coach profiles |
| `mobile/src/lib/errors.ts` | `messageOf` / `asError` — read before touching error handling |
| `mobile/src/lib/__fixtures__/today.ts` | The demo day, demo foods and the week 1 cards |
| `mobile/src/components/sidebar.tsx` | The slide-over panel and its button |
| `mobile/src/components/app-sidebar.tsx` | The app's one menu, so no two screens differ |
| `mobile/src/components/recall-prompt.tsx` | The card on Today that asks for a recall day |
| `mobile/src/components/recall-fields.tsx` | The RECALL questions, shared by the one-day and three-day screens |
| `mobile/src/components/programme-gate.tsx` | Nothing behind it renders until day one |
| `mobile/src/components/scale-guide.tsx` | The workbook's two scales, on a link beside the control |
| `mobile/src/components/check-box.tsx` | Shared by both consent gates |
| `mobile/src/components/mascot.tsx` | The astronaut. Poses, motions, reduced-motion fallback |
| `mobile/src/lib/mascot-copy.ts` | Every line the mascot can say. Read the note at the top |
| `mobile/src/components/` | `mascot-banner`, `lesson-card`, `challenge-photo`, `session-times`, `streak-strip`, `leaderboard-row`, `badge-grid`, `metric-compare`, `nudge-card`, `fuel-ring`, `meal-timeline` |

## Where the code is right now

Branch **`sneha`** = `origin/sneha`, everything pushed, nothing uncommitted.

PRs #1 and #2 are merged, so `main` carries everything through step 7.

**`sneha` is eleven commits ahead of `main`**, covering steps 7b to 13 — the
challenge photo, the leaderboard, badges, Progress, the coach dashboard, the
icon, the boards' palette, the mascot and its animations, and the build setup.

**[PR #3](https://github.com/snehaa006/fuel-factor/pull/3) is open** for all of
it and has not been merged. The repository has no CI, so it has no checks to
wait on; `npm run check` is the gate and it is run by hand.

## The build, and how anybody runs it

**`docs/RUNNING-IT.md` is the page to hand someone.** In short: the project is
an EAS project under `snehaa006`, and

```bash
cd mobile && npx eas build --platform android --profile share
```

produces an **APK that installs from a link** — no store, no account, no cable,
no Expo Go. That is the one that matters; Jakarta is Android-dominant.

**iPhone is a real gap.** Apple does not allow installing from a link, so an
iOS build needs a paid Apple Developer account and TestFlight. Until then iOS
is the simulator or Expo Go.

`android.package` and `ios.bundleIdentifier` are both
`dev.snehaa006.fuelfactor`. Android installs and updates against that string,
so changing it later makes a different app rather than an update.

## How the coach code was actually closed

**Status: closed, and verified against the live database.**

`20261101000001` contained `revoke select (coach_code) on public.teams from
authenticated`. That statement succeeded and **did nothing**. It removes a
*column-level* grant, and Supabase grants `select` on every table in `public`
to `anon` and `authenticated` at **table level** — a table-level grant covers
every column, including ones never granted individually.

`20261101000004_coach_code_really_revoked.sql` does it the other way round:

```sql
revoke select on public.teams from authenticated, anon;
grant select (id, name, join_code, created_at, created_by, programme_starts_on)
  on public.teams to authenticated;
```

Verified as the `authenticated` role on the live project:

| Check | Result |
|---|---|
| `select coach_code from teams` | refused — permission denied for table teams |
| `select * from teams` | refused — the wildcard expands to include it |
| `has_column_privilege(authenticated, coach_code, SELECT)` | `false` |
| `has_column_privilege(anon, coach_code, SELECT)` | `false` |
| `has_table_privilege(anon, teams, SELECT)` | `false` |
| `select name` (team.ts, coach.ts) | ok |
| `select name, join_code, programme_starts_on` (profile.ts) | ok |
| `my_team()`, `team_by_code()`, `team_roster()` | ok — security definer, unaffected |
| `service_role` | untouched |

**The lesson is not about this column.** The test that was meant to guard it
asserted that the migration's *text* contained the revoke. The text was
correct. A string in a file is not a privilege, and only asking the live
database caught it. `schema-onboarding.test.ts` now asserts the table-level
revoke and the exact granted column list, which is the thing that has an
effect — but the real check is the `has_column_privilege` query above, and it
is worth re-running after anything that touches grants on `teams`.

## The one thing blocking live data

**It blocks neither half any more.** Both sides sign in with an email and a
password, which is a provider this project already has switched on, so
`/sign-in`, `/welcome`, `claim_participant`, `/coach/account`, `/coach/team`,
`create_team`, `my_team` and `set_programme_start` can all be exercised
against the real database today.

**Anonymous sign-ins are still disabled on the project, and nothing needs
them now.** Switching them on is no longer on anybody's list; the athlete
path that depended on them is gone (see *Authentication* below).

The things below are unverified rather than wrong: they were written while
there was no way to hold a session, so nothing that needs RLS or storage had
been exercised on a device. That is now a matter of making an account and
looking, not of a setting. `EXPO_PUBLIC_DEMO_DATA=1` draws Today and Learn
from a fixture meanwhile.

## Decisions I made that are really Sofia's or Theo's

**Week 1 has two different challenges in Sofia's own material.** The PDF deck
says *"Add One Carb to Every Meal"*, and that is what `weekly_challenges` holds
and what step 16 checks. The seven WhatsApp slides and the team message in the
same Drive folder say *"Eat breakfast. Every. Single. Day."* and ask for a
photo of it. The carb challenge contains the breakfast one — a won day needs a
carb at breakfast — but they are not the same challenge. Ask Sofia which one
week 1 is. **Settled 3 November: week 1 comes from week 1's material only**, and
the PDF's carb challenge is the one the app uses. Nothing in week 2 is read as
evidence about week 1.

**The week 2 deck names four athletes, and Learn names none.** One athlete's
calories on a training day ("−66%"), one's protein flagged "critically low"
with a paragraph built around him, and two who "eat near-zero vegetables".
The Learn screen is the whole squad's, and a named 14–16 year old's diet does
not belong on it, so those sentences were left out and a test fails if any
roster name reaches a week 2 seed. The group figures beside them were kept.
If Sofia wants individual flags in the app, they belong on that athlete's own
screen, not in a lesson.

**Two of the week 2 deck's own numbers disagree.** Greek yogurt is 200 g =
20 g in the table and 17 g in a sentence; telur is 3 eggs = 18 g in the table,
and a slide says "2 telur rebus + 1 pisang = 18g protein". The table's figures
are seeded. And the logger's quantities are 0.5–3 portions, so one egg (a
third of the deck's "3 eggs") cannot be logged exactly — ask Sofia for a
per-egg figure.

**Week 2's challenge counts post-training, week 1's does not.** That is the
decks' own difference: week 2's slide lists Breakfast, Lunch, Post-training
snack and Dinner and asks for 3 or more; week 1 says three meals a day.

**"Three meals a day" is read as breakfast, lunch and dinner.** Pre-training,
post-training and the evening snack never count for or against a day; a rest
day has no post-training meal to miss. An athlete who eats their lunch in the
pre-training slot loses the day. Ask Sofia whether pre-training should stand
in for lunch on a training day.

**What counts as "a carb" is the deck's own table.** A portion with a
carbohydrate figure above zero counts; where the deck gives no figure, a food
it lists under *"Best Carbohydrate Sources in Jakarta"* counts, because it put
it there — which includes teh botol, keripik and kue from its "okay, but not
the priority" column. A free-text item the database cannot match counts for
nothing. Ask Sofia whether the "not the priority" foods should win a day.


Each of these was the honest call with what we have. None should stay mine.

**The joiner's own height and weight now drive the carbohydrate band.** Sofia
said participants fill these in and the questionnaire asks for them, so for
anybody who joins by link the band on Today is computed from a self-report
rather than a measurement. For the three seeded footballers nothing changed —
they claim a roster row and keep the tracker's figures. Ask Sofia whether a
self-reported weight is good enough to compute a band from, or whether the band
should stay blank until a coach has measured somebody.

**`consent_signed` is now answered by a 14 year old about their own parent.**
It is asked as a report about the paper form, never as the form, and the app's
own gate stays in `consent_ack_at`. It is still a self-report landing in a
column the study reads. Ask Sofia whether she wants it there at all, or whether
only the research team should ever set it.

**An athlete can now write a research table.** `recalls` was read-only to
everybody on the grounds that the research team fills them; the four-week
prompt is Sofia's own instruction and an athlete who is prompted has to be able
to answer. A coach still cannot write one. Worth confirming she is happy that
athlete-entered recall rows and research-team-entered ones sit in the same table
with nothing distinguishing them — a `source` column would fix it and would be a
column on a research table, which is hers to approve.

**The app does not replace `est_calories` with a computed figure.** The column's
own comment says re-running a recall through the food database is meant to
replace those hand-typed estimates, and `compute_recall_nutrition` deliberately
does not write it — writing an app-computed number into a column the CSV export
reads is the tier boundary, and it should be a decision rather than a side
effect of a stub. Ask before wiring it.

**The age bands are mine.** The sheet's `age_band` column is free text and the
only value in it is `14-16`. The questionnaire offers `13 or under`, `14-16`,
`17-18` and `19 or over` so somebody outside the study arm can answer honestly.
Nothing depends on the value.

**Sleep hours and supplements are not on the check-in.** They are RECALL columns,
not DAILY LOG ones, and recalls are filled by the research team. Putting them on
the daily log means adding columns to a research table. Ask Sofia where they belong.

**The hydration scale has numbers, not swatches.** The eight chart colours are not
in this repository, and an approximated swatch does not make a reading vaguer — it
makes it wrong. This is the measurement Theo's three days at 6 rest on. The athlete
matches the workbook's printed chart and taps the number; the tracker's own wording
shows for levels 3–6 and the rest show none.

**The Progress screen passes no judgement on a change.** It shows the baseline,
the current figure and the arithmetic between them, with no colour, no arrow and
no word like "improved". Which direction is better is a nutrition call, and the
programme has given a direction for none of these four measures. Ask Sofia
whether the app may say that a urine reading moving from 6 to 3 is an
improvement — it plainly is, and it is still not mine to assert.

**The coach's two flags fire on the programme's thresholds**, not on mine:
three recorded days below the deck's own band, and a urine reading of 5 or worse,
which is what the seeded `urine_five_or_worse` rule already uses. What *is* mine
is counting consecutive days in **recorded** days rather than calendar days — a
day with nothing logged is evidence of not logging, not of under-fuelling, and
conflating them would put a clinical-sounding flag on a child who went on
holiday.

**A day holding a food with no carbohydrate figure is left unjudged.** Seven of
the fifteen seeded foods have no number, and treating unknown as zero would
manufacture an under-fuelling flag out of a gap in the food database.

**The leaderboard ranks on logging consistency alone.** The brief allows two axes
— logging consistency *and* diet quality — and only one of them exists. `dq_score`
has no formula, so the second axis would have to be invented, and inventing a
nutrition scale to sort 14-year-olds against each other is the worst place to do
it. The board ranks on days logged and says so on screen. When Sofia supplies the
DQ formula, ask her whether it should become a second sort key or stay off the
board entirely.

**Ties share a position and a shared MVP names everyone on the top count.** The
alternative is a tiebreak, and the only figures available to break a tie with are
the body metrics the whole feature exists to keep out of a ranking.

**The refuel rule fires on any day a session was recorded, including a Rest day**,
because the rule is about having trained rather than about the Day Type column.
That reading is mine.

**A coach can read a challenge completion but not the photo.** A tick on a log is
what the coach dashboard is for; a photo of a 14-year-old is not, nobody asked for
it, and it cannot be un-shared afterwards. Granting it later is one policy. Four
tests assert the current state, including that the bucket is private and that no
storage policy mentions a coach.

**The Bahasa Indonesia is mine and no native speaker has read it.** Every
line is in `mobile/src/i18n/id.ts`. Athletes are *kamu*, the coach is *Anda*;
"streak" and "recall" stay English, as the squad's apps and Indonesian
dietitians say them. The consent screen's three sentences are what a 14 year
old agrees to, so they are the first thing for Theo (or anyone in Jakarta) to
read. Ask Theo to go through the file before the bullpen.

**The programme's sentences have no Bahasa yet, and that is Sofia's call.**
The Learn cards, the four challenge titles, the advice sentences, the urine
scale wording and the food guidance labels ("Eat daily") stay English when
the app speaks Bahasa. Two ways forward, both rows and not code: Sofia (or
Theo, with her review) writes the Bahasa, or I draft it into the seeds with
the same "Awaiting dietitian review" mark the English rules carry. For advice
the column exists (`message_id`); lessons and challenges would need one each.

**The week's answer goes in *Week Behaviour Check*, and *Answer* stays empty.**
The tab's headers suggest the question in one and the answer in the other,
but every row the tracker holds puts the athlete's answer under *Week
Behaviour Check* and leaves *Answer* blank. `weekly_logs` follows the rows,
so the app's data and Theo's line up in the export. Swapping is one line in
`toRow` if Sofia meant the headers.

**Weeks 1 and 4's behaviour questions are drafts.** Week 1: "Did you notice
any difference after adding carbs this week?" (free text). Week 4: "How did
you feel this week compared with week 1?" (better / a bit better / the same /
worse). Both are inferred from the answers in the tab, not from anything
Sofia wrote. Replacing either is an UPDATE of its `checkin_questions` row.

**Water is asked in mL only.** Theo's message says "(glasses or mL)"; the tab
stores mL/day, and converting glasses needs a glass size nobody has stated.
The screen keeps the app's existing "A large bottle is about 1500 mL" hint.

**The averages start from the daily log.** Where the athlete logged the week
day by day, energy, urine colour and water start at that week's averages and
the screen says so. Breakfast is never pre-picked -- where "most days" ends and
"some days" begins is the athlete's to say -- but the log's count sits beside
it.

**Earlier weeks stay readable.** Sneha on the call: "if the current week is
week two, it should show the insights on week two only." Read as what
leads, not what is allowed: week 2 opens first and is marked, but week 1
stays there to look something up. Locking past weeks is one line in
`weekAccess` if that is what was meant.

**The check does not hold the next week back.** Theo asked for it "before
they move on to the next week". It is offered from the week's sixth day and
stays on Today until done, but week 3 opens on its day regardless: the
programme's calendar is the coach's, and a 15 year old who skips a quiz
should not fall a week behind the squad.

**The app opens in the phone's language.** An Indonesian phone opens in
Bahasa on first launch; everything else in English. Either is one tap to
change, on the first screen, and the choice is remembered on the phone.

**The guardian consent notice is unreviewed legal text** (step 32). Neither
language has been read by a lawyer, and the Bahasa not by a native speaker.
It names no data controller: requests go "to the coach, to pass to the
programme team". Who the controller is, and a contact for it, is for
whoever runs the programme to say. It may also want a data protection
impact assessment, given health data about children.

**"Up to 12 months after the programme ends" is a placeholder.** The
notice had to say how long data is kept and nobody has said. It is the
programme's call; changing it means a new `NOTICE_VERSION`, and parents who
signed the old one sign again.

**Consent is asked for every athlete, 17-year-olds included.** The pilot is
under 18 throughout, and the app does not try to decide who is old enough
to consent for themselves.

**The app cannot check that it was really a parent.** It records the name,
relationship and contact they gave so the coach can confirm it with them;
it does not verify identity.

**The paper form is still the research record.** `participants.consent_signed`
is untouched and nothing exported carries the in-app consent.

**The demo squad's accounts will meet the consent screen.** They are the
developer's, holding three real athletes' tracker data. A developer signing
as their "parent" would be a false consent record, so either the athletes'
real parents sign, or the pitch uses a squad whose data is not real people's.

**Under ~1,200 kcal is judged only on complete days.** A day counts once it
is over, breakfast, lunch and dinner are logged and every food has a kcal
figure. A half-logged day is a gap in the log, not in the athlete, and
flagging it would be a false alarm about a child. The figure came with the
request; whether it should vary by age or weight is Sofia's.

**"Low energy" is 1-3 on the 1-10 scale**, morning or training energy,
on three check-ins in a row (a day with no rating neither breaks nor counts
toward the run), anywhere in the dashboard's 14 days. The workbook's own
band calls 1-3 "Exhausted / No focus / Barely functional".

**The flags are on the dashboard only.** No push notification or email
reaches the coach. A coach who does not open the dashboard does not see them.

**Three advice sentences were reworded by the app, not the dietitian**
(seed `0025`): "Add a carb to this meal", "Add more water now", "Add a
protein source to breakfast". Each keeps the deck's own figure or examples.
They are unreviewed like every rule. "Fuel gaps", the athlete screen's name,
is a deficit word too; renaming it was left alone.

**The leaderboard still shows a withdrawn athlete's first name and days
logged** to their squad: `team_leaderboard` is security definer and does not
check consent. One condition if that is wanted. The rocket race
(`team_fuel`) does leave them out, so for now the two boards disagree about
a withdrawn athlete.

**What fuels the rocket is the app's reading of Theo's "a week or
reflection or goal"**: a week is its Sunday check-in, a goal is the week's
challenge (once per week however many days are ticked), the reflection is
one load. Quizzes do not count, and logging food does not: the days-logged
board already ranks that. Adding the quizzes is four more loads and one
more count in `team_fuel`.

**A launch lifts off from the pad every time** and climbs to the rocket's
new height, rather than rising from where it was: a rise of one ninth was
too small to read as a launch. The gauge beside it shows the fuel before.

**Athletes see their recall day's micronutrients** (step 34), as plain
figures. The guidelines give AKG 2019 floors, but the app sets no
micronutrient target and shows none: whether athletes should see these at
all, or only the coach, is Sofia's call.

**The guidelines' app-logic rules are not built** (step 34): energy at
42/48/55 kcal/kg, the carbohydrate flag under 4 g/kg on training days and
6 g/kg on match days, three meals of 15 g protein, the 60-minute
post-training window, the urine actions. They differ from what the decks
and the current rules say, and nothing changes until Sofia says which
stands.

**The USDA species substitutions are mine** (step 34): kembung takes
Pacific and jack mackerel, sardines take Atlantic herring, tongkol takes
skipjack, milk takes the unfortified record. Each is in
`supabase/data/usda-fdc-mapping.csv` with its reason, for Sofia to check.

**The calendar's reminder times outside the templates are mine** (step
35): the night-before reminder goes off at 18:00, because "carb-load dinner"
names a meal and not an hour; the "MORNING" step (breakfast on waking) gets
no reminder, because waking has no clock in the calendar; nothing goes off
during a session or a match. For Theo and Sofia to change.

**A coach does not see an athlete's own calendar events** (step 35). The
squad's are the coach's; the gym session or school PE an athlete adds is
their own diary. Say if Theo wants the coach to see them.

**The calendar does not fill in the tracker** (step 35). Today's day type
and session times stay the athlete's own answer: the calendar writes no
research data. Pre-filling Today's session card from the calendar would be
an easy next step, but it changes what the research records, so it waits
for Sofia.

## What is built but not verified end to end

**The challenge photo upload.** Picker, downscale, preview, replace and remove were
all exercised on the simulator, but in demo mode with a local preview. What *was*
checked against the live project: the bucket is private, 5 MB, image MIME types
only, and all four policies are deployed, scoped to the athlete's own folder and
granted to `authenticated` only — `storage.objects` has no other policy, so anon
has no access at all. Watch the first real upload.

**Anything behind the consent gate on a real device**, for the same reason. That
now covers a good deal more than it did: `team_leaderboard` under a real
`auth.uid()`, `claim_coach` and every query the coach dashboard makes, and the
badge and progress reads. All of them have only ever drawn from the fixture.

**The coach dashboard is the widest of those gaps.** Its flag logic is tested
hard and pure, but the queries feeding it have never run against the database.

**Step 14 is published to the `preview` channel**, update group `c544368d`,
1 Nov 2026 — so the iOS Expo Go link in `docs/RUNNING-IT.md` serves it. It is
a demo bundle with anonymised names, because that link gets forwarded by
message. A `git push` does not move it; only `eas update` does.

**All four of step 14's migrations are applied.** The live project has 15
migrations and its data is untouched: 3 participants, 1 team, 9 recalls, 0
`recall_nutrition` rows. Security advisors report only the deliberate
security-definer RPC lint, which has been there since step 8.

**What was exercised against the live database**, with no rows written:

| Checked | Result |
|---|---|
| All six new functions exist, `security definer`, `authenticated` may call, `anon` may not | pass |
| `create_team` with no session | `not signed in` |
| `create_team` with an anonymous token | `creating a team needs an account with an email, not an anonymous session` |
| `join_team` without consent | `consent is required before joining a team` |
| `compute_recall_nutrition` with an unknown id | `no recall with that id` |
| `set_programme_start` as a non-coach | `only a coach can set the programme start` |
| `private.new_code`, 400 draws | all 6 chars, all from the unambiguous alphabet, 400 distinct |
| `private.next_participant_code` | `Theo`→`T-02`, `Jeongho`→`J-02`, `Budi`→`B-01`, `'123'`→`X-01` |
| `team_by_code('fuel01')` | `Jakarta U16`; unknown code returns 0 rows |
| `recalls` policies | insert/update own + the existing read; **no coach write** |
| `recall_nutrition` | RLS on, `SELECT` policy only |
| `participants` insert policies | still 0 — `join_team` is the only route |

**Still unexercised: every happy path that needs a real `auth.users` row.**
`create_team`, `join_team` and `compute_recall_nutrition` all insert against a
foreign key into `auth.users`, so none of them has actually created anything.
Sign up a coach in the app and make a team — that is the first real test, and
email sign-in is already on, so nothing blocks it.

`database.types.ts` was checked against a fresh generation and agrees on every
table, column, function and enum. It is maintained by hand (the generator drops
the comments that record decisions), so merge rather than overwrite:

```bash
cd mobile && npx supabase gen types typescript --project-id nprvrlpkdrgckzceyryc > /tmp/types.ts
```

**The invite link has never been opened on a phone.** `fuelfactor://join/<code>`
is built and tested as a string; whether Android hands it to the app from a
WhatsApp message is not something a web preview can answer. The message carries
the code in words precisely because that path is the one that will fail.

**The APK itself.** It built on EAS and nobody has installed it. Watch the first
install: an APK outside the Play Store makes Android ask permission once, which
is normal and worth saying to whoever you hand it to.

**How the animations feel.** Screenshots cannot show timing. The poses, the
burst and the copy are all verified; the *cadence* — how a jump lands, whether a
hop every 4.2 seconds reads as a nudge or as a twitch — is not, and wants a
human looking at it.

## Two places the fixture carries a second copy

Both exist only because the app cannot be looked at on a device without a session.

**The week strip's lit days.** A day lights because a `daily_logs` row exists, and
`daily_logs` is a research table the export reads — seeding six dated rows nobody
filled would be fabricating collected data. Against the real database the strip
shows one lit day. The honest fix is Theo logging through November.

**The leaderboard's day counts**, in `DEMO_LEADERBOARD`. Same reason as the strip:
a day counts because a `daily_logs` row exists, and seeding dated rows nobody
filled would be fabricating collected data. Theo's six is pinned to the strip's
own six by a test, so the two screens cannot contradict each other in the demo.
Against the real database the board shows the three athletes with the days they
have actually logged, which today is one between them.

**The week 1 lesson text**, in `mobile/src/lib/__fixtures__/today.ts`. A test
asserts the card kinds and their order match `supabase/seed/0006_week1_lessons.sql`,
so it cannot drift unnoticed — but if you edit the deck's wording, edit both.

## Things that will bite, and did

**A stale Metro bundle will tell you your new screen crashed a component you
never touched.** Today came up white on web with a `react-native-svg` stack
inside `FuelRing`, which is untouched and has no dependency changes. Stashing
the one changed file and reloading showed Today rendering perfectly at HEAD,
which looked like proof the new code broke it — and reloading the new code then
showed it rendering perfectly too. It was a stale bundle the whole time. **Both
of the conclusions a single reload supports can be wrong**; reload twice before
believing either.

**`expo start` moved to 8091 and then to 8095.** Ports 8081 and 8090 are still
held by the two `expo start --ios` servers the previous session could not kill.
`.claude/launch.json` and `npm run web:demo` pin 8095 to stay clear of them, and
the preview's own log is the only proof you are looking at your own bundle.

**`StyleSheet.absoluteFillObject` is gone in react-native 0.88.** Spell the four
edges out. `absoluteFill` still exists.

**A component test that does not `await render(...)` fails with "`render`
function has not been called".** Every test in this repo awaits it; a helper
that returns the promise unawaited breaks every assertion after it in a way
that looks like the component is broken.

**The research tier guards read comments as well as code.** The schema tests
strip `--` lines before asserting a column is absent, and the new migrations
explain themselves in `/** */` blocks, so a check for an absent `est_calories`
found the sentence saying it is deliberately absent. `schema-onboarding.test.ts`
strips both forms.

**supabase-js rejects with a plain object, not an Error.** `e instanceof Error` is
false for it and `String(e)` gives `[object Object]` — which is what reached the
screen before running the app caught it, because the tests had rejected with real
Errors and hidden it. Everything goes through `messageOf` / `asError`. If you write
a test that rejects, reject the way supabase-js actually does.

**A default parameter that calls an imported function is a runtime import, and it
crashed the app while every test passed.** `evaluate(summary, rules, now =
nowMinutes())` pulled a value out of `session.ts`, which imports `supabase.ts`;
under Metro it resolved to undefined and Today rendered blank with "Property
'nowMinutes' doesn't exist". 343 tests passed against a bundle that could not boot.
Keep the rule engine pure. **If a screen goes white, read the Metro log first.**

**A second Expo dev server from an older session will serve your app and you will
not notice.** Port 8081 had one running; every `expo start` took 8082 and logged no
bundle while 8081 served the simulator the whole time. Symptom: edits appear, but a
newly installed native module does not resolve. Check for an `iOS Bundled` line in
*your* log before believing what is on screen, and force-quit Expo Go from the app
switcher to make it reconnect. **Two such servers are running now and I could not
kill them — close those terminal windows.**

**Metro serves a stale bundle after a crash**, reporting an old source line from a
file that no longer contains it. Restart with `--clear`; don't doubt the edit.

**An async `onPress` swallows its own rejection.** The photo picker threw and the
button did nothing — no error, no log, no red box. Every async handler needs a
`.catch` that puts the message where the athlete can see it.

**Fast refresh does not re-run `useToday`.** Its effect keys on a reload nonce, so
editing a fixture changes nothing on screen. Relaunch the app or you will read a
stale render and believe it.

**Firing several events in one synchronous block breaks the *next* test.** It leaves
a state update in flight past the end of the test, and the next test renders an empty
tree with a baffling "Unable to find element". `await waitFor(...)` between them.
**`screen.unmount()` then a second `render` in one test does the same thing** — one
render per test; to compare two prop values, write two tests.

**Lint catches `setState` called synchronously in an effect**, and it is always
right. Three times now the fix was lazy initial state or derived state, which also
removed a render.

**A ring has to contrast with whatever is inside it, and the fill changes with the
theme.** The week strip first marked today with a `pisang-deep` outline: dark brown
on orange in light, a *light* orange on orange in dark, where it vanished. Caught by
looking at the simulator in dark mode, not by a test. Check both themes on anything
that draws a border.

**A jest mock factory can only reach variables named `mock*`.** Renaming them with a
blanket regex also renames the factory's keys, so the module exports the wrong names
and every call becomes "is not a function". Rename the variables, not the keys.

**`toHaveTextContent` matches exactly here**, not as a substring. Use a regex.

**A query will not find an element hidden from the accessibility tree.** The
mascot is `accessibilityElementsHidden` when it carries no words, which is
right, and `getByTestId` then skips it. Tests have to pass
`{ includeHiddenElements: true }` — which is itself the proof that it is hidden.

**`jest.restoreAllMocks()` does not clear a module mock's call history.**
`expo-haptics` is mocked for the whole suite in `jest.setup.js`, so one test's
celebration counted as the next test's until `jest.clearAllMocks()` went in
beside it. The symptom is a test that passes alone and fails in the suite.

**An infinite Reanimated repeat keeps ticking after its screen is gone.** The
mascot's `idle` and `nudge` loop forever, and jest reported *"a worker process
has failed to exit gracefully"* — consistently in the full suite, never in the
file alone. `cancelAnimation` on unmount fixed it and is the right thing for a
device regardless.

**A flat JPEG defeats `-trim`.** Cutting the icon and the mascots out of the
brand boards, ImageMagick's trim found nothing to remove, because JPEG ringing
around the artwork is not uniform enough to read as a border. Flood-filling
inward from the four corners is the reliable way, and it leaves cream *inside*
the artwork alone because that cream is not connected to the surround.

**Expo Go never shows your app icon**, or your splash, or your app name — they
are its own. Only a native build does, which is why the icon was verified by
generating the iOS project and reading the asset catalogue rather than by
looking at the simulator.

**Expo Router restores the last route on reload.** After deep-linking to
`/welcome` to look at it, every later reload came back to `/welcome`, and a deep
link to the root did not reset it. The back gesture did.

**`eas.json` rejects `//` keys**, so build profiles cannot carry comments. The
explanation lives in `docs/RUNNING-IT.md` instead.

**`git checkout -- <file>` restores from the index, not from HEAD.** Staged with
`git add -A` first, it is a no-op and the change you meant to drop gets
committed anyway.

**RN 0.88 has no `StyleSheet.absoluteFillObject`.** Write the four offsets.

**A computed key in a Supabase `.update()` widens to a string index** and loses the
column types. `logger.ts` spells the six slot ticks out as a `Record` over the enum
so a seventh slot breaks the build instead of writing to nothing.

**`sed -i '' 's/\b.../'` does not work on macOS** — BSD sed has no `\b`. Use perl.

**The Expo dev-menu button sits over the top-right of the screen** in the simulator
and will eat taps meant for a Cancel control. It is not in the app.

**Metro does not watch files under `CI=1`.** Started that way to keep it
non-interactive, the dev server serves the bundle from the moment it started
and ignores every edit after, with no warning. A screenshot of the new code
showed the old code. Start it without `CI` (stdin from `/dev/null` is enough).

**A helper that reads the language itself goes stale under the React
Compiler.** The compiler memoises a call on its arguments, so
`labelFor(slot)` that looked up the current language inside would keep
returning the English it computed first, after the switch. Every helper that
builds text takes the dictionary as an argument (`t`), which makes the
language part of what the compiler compares. A new helper should do the same.

## What's next

Every item in the brief's numbered v1 list (0 to 8) is built. **Two requirements
elsewhere in the brief are not**, and both are easy to miss for exactly that
reason — they are not in the numbered list. Sneha's call on 31 October: remember
them, build them later. Don't start either without asking.

**The CSV export exists as of step 26** (`/coach/export`): one file per
tracker tab, the research tables' own columns. What it does not do yet is
the COMPARISON tab's wide layout; the assessments file is the normalised
pre/post list, which a pivot table turns into it.

**Offline logging does not exist.** The stack table specifies `expo-sqlite` plus
background sync, with the reason attached: athletes log at the training ground on
patchy signal, and logging cannot require a connection. `expo-sqlite` is not a
dependency; every write needs a live connection or it errors.

Then, and none of it is code:

- **Exercise the whole thing on a device against the real database.** The
  leaderboard RPC, `claim_coach` and every coach query, the badge and progress
  reads, and the first real photo upload have all only ever drawn from the
  fixture. Anonymous sign-ins are no longer what stands in the way -- athletes
  have email accounts now, on the provider that is already on -- so this is
  down to making an account, claiming a name and looking at what comes back.
- Install the APK and look at it on a real Android phone, including how the
  animations actually feel.
- Replace the seeds as Sofia's and Theo's real content arrives. Every one of
  them is rows, so each is an INSERT or an UPDATE rather than a change here.
- An Apple Developer account, if the demo needs to run on an iPhone.
- The four logo lockups as files, which would replace an upscaled 335px crop
  with something sharp.

## Still waiting on Theo

**A notification icon** (step 35). Android draws the small icon in the
status bar as a white silhouette on transparent; the app has none of its
own, so the reminders show Android's default. The `android-icon-monochrome.png`
in `mobile/assets/images` is the Expo template's logo, not ours, so it was
not used. A 96 px white-on-transparent mark from the brand board goes in
`app.json`'s `expo-notifications` plugin as `icon`. The APK of 5 December was
built without one, as Sneha asked for the APK now; the icon is native, so it
needs one more APK build when it arrives (an OTA update cannot carry it).

**Both brand boards are now in the repository** and the app is built from them:
`design-system/brand/brand-board.jpg` and `mascot-board.jpg`. The icon, the
Android adaptive icon, the splash, the favicon, every colour token and all
eight mascot assets are cut or sampled from those two files.

What is still wanted is the four logo lockups **as their own files** — ideally
SVG, PNG at 3x otherwise.
The board itself is now in the repository at `design-system/brand/brand-board.jpg`
and **the app icon, the Android adaptive icon, the splash and the favicon are all
cut from it**, so this is no longer blocking: what is missing is resolution. The
icon is a 335 px tile upscaled to 1024, which is fine at the 60 to 180 px an icon
is drawn at and soft in an App Store listing. `design-system/brand/README.md` has
the exact crop and the one-line command to recut it.

**The board's navy is not in the colour tokens.** The icon tile's sky is
`#132936`, a sixth colour beside the five the design system knows, and it is
written into `app.json` as a literal rather than a token. Ask Theo whether the
navy is part of the brand — in which case it belongs in `tokens.json` — or
whether the icon should be recoloured onto `kecap`. An earlier README assumed
`kecap`; the board says navy.

The app was also still called **"mobile"** — the Expo template's name, and what
would have sat under the icon on Theo's home screen. It is `Fuel Factor` now,
with the slug and scheme to match.

The 15 recall-days' meal text, so they can be re-run through the food database.
The roster seed has everything else the tracker holds.

## Still waiting on Sofia

The food composition (step 34, `supabase/data/README.md`): the 53 USDA
mappings, the 27 withheld values, whether the Week 1 deck's carbohydrate
foods should take TKPI figures, whether athletes should see micronutrients,
and which of the guidelines' app-logic thresholds replace the current rules ·
her sign-off on the four check-in questions (weeks 1 and 4 are worded from
the tracker's answers, seed `0016`) · a review of the app's Bahasa for the
advice cards and lessons (`0018`, `i18n/content-id.ts`) · a look at the
end-of-programme reflection (built in step 26 from her three questions) ·
the guideline sources she offered to gather for any future AI advice layer.

The DQ Score /12 formula · **the eight urine swatch colours** · serving and fluid
targets · the anchor text for the five 1–10 scales (they ship with no adjectives) ·
weeks 3–4 themes, challenges and lesson content · a per-egg protein figure · whether `game` becomes a third
day type · whether sleep hours and supplements belong on the daily log · whether the
refuel rule should fire on a Rest day · whether a coach should see challenge photos ·
whether diet quality should become a second axis on the leaderboard once the DQ
formula exists.

## Authentication, as of 2 Nov 2026

Three things that were one problem.

**Athletes have accounts.** Email and password, same provider as the coach
side. The team code did not go away and was never the thing that was broken:
it still finds the squad and the right name on its roster, and
`claim_participant` is unchanged, because it only ever asked for `auth.uid()`
and never cared where the session came from. What went away is the anonymous
session underneath it, which lived in one app install -- a new phone could not
get the old athlete back, and `claim_participant` refused it with "already
claimed on another device", correctly, because that is what it looked like.
It also meant the athlete half only ever ran against the fixture, since
anonymous sign-ins are switched off on this project and only its owner can
change that.

**The two halves are separated at the root.** `/` is now a role router and
nothing else: `resolveAccount()` asks once, and signed-out goes to `/sign-in`,
a coach to `/coach`, an account with no athlete behind it to `/welcome`, and
an athlete to `/today`. The athlete's day used to live at `/` and render to
whoever opened the app -- including a coach, who got one of their own squad's
athletes, because `can_see_participant` is true for every athlete a coach
coaches and the screen took the first row it was handed. **Coach is checked
before athlete for exactly that reason**, and there is a test that says so.
The athlete's menu no longer offers "Coach"; the coach has their own menu, and
both now offer sign out, which nothing did before.

**The configuration is in the bundle.** `mobile/src/lib/supabase-config.ts`
holds the URL and the publishable key as committed defaults, with
`EXPO_PUBLIC_*` still winning wherever it is set. `eas.json` only covers
`eas build`, `.env` only covers one laptop, and `eas update` sees neither
unless both are exported first -- so the preview channel served a bundle that
opened on "Missing EXPO_PUBLIC_SUPABASE_URL" at the team-code gate. `app.json`
`extra` looks like the fix and is not: on a phone it travels in the update
manifest rather than in the JavaScript. Verified by exporting with
`EXPO_NO_DOTENV=1` and finding both values in the `.hbc`.

## How I work

- **Commit as me, with no Claude attribution or co-author trailers.**
- Tests properly done. Run them, and actually run the app to look at it — don't just
  assume it works. Several of the worst bugs here passed every test.
- Tell me plainly when something's wrong or you got it wrong. Don't pad.
- Flag the nutrition-side calls rather than making them quietly. Every entry in
  "Decisions I made that are really Sofia's or Theo's" was the right call and
  every one of them needed saying.
