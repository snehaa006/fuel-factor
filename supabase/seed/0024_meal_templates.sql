-- Seed: the programme's meal templates (see 20261202000001_meal_templates.sql).
--
-- General, not personalised, as Sofia asked. Every English line is the
-- programme's own: the game-day plan is the week 4 slide, "around training"
-- the week 1 slide, "before bed" the week 3 slide, all word for word as the
-- lesson seeds hold them (0014, 0006, 0013; checked by
-- meal-templates.test.ts); "a day of protein" is the "Optimal Distribution
-- (120g/day example)" in "Fuel Factor - Week 4 - Intensive Guide.pdf",
-- section 3. The Bahasa is the app's, unreviewed. Safe to run twice.

insert into public.meal_templates (code, position, title, title_id, intro, intro_id, source) values
  ('game_day', 1, 'Game day', 'Hari pertandingan', 'Even if it''s just a training session, treat it like a game.', 'Walau hanya sesi latihan, perlakukan seperti pertandingan.', 'week-4-slides'),
  ('around_training', 2, 'Around training', 'Di sekitar latihan', 'When to eat carbs around training.', 'Kapan makan karbohidrat di sekitar latihan.', 'week-1-slides'),
  ('protein_day', 3, 'A day of protein', 'Protein sepanjang hari', 'An example of about 120 g of protein spread across the day, rather than one or two big meals.', 'Contoh sekitar 120 g protein yang dibagi sepanjang hari, bukan dalam satu atau dua kali makan besar.', 'week-4-guide'),
  ('before_bed', 4, 'Before bed', 'Sebelum tidur', 'On training nights, about 30 minutes before sleep.', 'Di malam hari latihan, sekitar 30 menit sebelum tidur.', 'week-3-slides')
on conflict (code) do nothing;

insert into public.meal_template_steps (template_code, position, time_label, time_label_id, heading, heading_id, detail, detail_id) values
  ('game_day', 1,
   'NIGHT BEFORE', 'MALAM SEBELUMNYA',
   'Carb-load dinner + 8–9 hrs sleep', 'Makan malam tinggi karbohidrat + tidur 8–9 jam',
   'Bigger rice portion. Nasi (rice) + ayam (chicken) + sayur (veg). No new foods.',
   'Porsi nasi lebih besar. Nasi + ayam + sayur. Jangan coba makanan baru.'),
  ('game_day', 2,
   'MORNING', 'PAGI HARI',
   'Breakfast + 500mL water on waking', 'Sarapan + 500 mL air saat bangun',
   'Nasi (rice) or noodles + telur (eggs). Familiar food. No heavy fat.',
   'Nasi atau mi + telur. Makanan yang biasa. Hindari yang berat dan berlemak.'),
  ('game_day', 3,
   '1 HR BEFORE', '1 JAM SEBELUMNYA',
   'Top-up snack + 500mL fluid', 'Camilan tambahan + 500 mL cairan',
   'Pisang (banana) or roti + selai kacang (bread + peanut butter). Pocari or kelapa muda (coconut water).',
   'Pisang atau roti + selai kacang. Pocari atau kelapa muda.'),
  ('game_day', 4,
   'DURING', 'SELAMA BERTANDING',
   'Sip every 15–20 min', 'Minum sedikit setiap 15–20 menit',
   'Don''t wait for thirst. Small consistent sips beats big gulps at the end.',
   'Jangan tunggu haus. Teguk kecil yang rutin lebih baik dari tegukan besar di akhir.'),
  ('game_day', 5,
   'WITHIN 30 MIN', 'DALAM 30 MENIT',
   'Recovery — carbs + protein', 'Pemulihan — karbohidrat + protein',
   'Jus semangka (watermelon juice) + telur rebus (boiled egg). Full meal within 2 hours.',
   'Jus semangka + telur rebus. Makan lengkap dalam 2 jam.'),
  ('around_training', 1,
   'PRE-TRAINING (1–2 HRS BEFORE)', 'SEBELUM LATIHAN (1–2 JAM SEBELUMNYA)',
   NULL, NULL,
   'Goal: Top up glycogen stores before you deplete them.

Best options: 1–2 pisang · roti gandum + selai kacang · ubi jalar rebus · oat dengan susu

Avoid: Heavy or fatty food (slows digestion, causes stomach issues)',
   'Tujuan: Isi penuh cadangan glikogen sebelum terkuras.

Pilihan terbaik: 1–2 pisang · roti gandum + selai kacang · ubi jalar rebus · oat dengan susu

Hindari: Makanan berat atau berlemak (memperlambat pencernaan, bikin perut tidak nyaman)'),
  ('around_training', 2,
   'DURING TRAINING (>60 MIN SESSIONS)', 'SAAT LATIHAN (SESI >60 MENIT)',
   NULL, NULL,
   'Goal: Maintain blood glucose and delay fatigue.

Best options: 1 pisang at half-time · small sip of Pocari or air kelapa muda · orange/jeruk slices

If under 60 min: Water only — no food needed during session',
   'Tujuan: Menjaga gula darah dan menunda kelelahan.

Pilihan terbaik: 1 pisang saat jeda · seteguk kecil Pocari atau air kelapa muda · irisan jeruk

Jika kurang dari 60 menit: Cukup air — tidak perlu makan selama sesi'),
  ('around_training', 3,
   'POST-TRAINING (WITHIN 30 MIN)', 'SETELAH LATIHAN (DALAM 30 MENIT)',
   NULL, NULL,
   'Goal: Replenish glycogen + start muscle repair. This is the most important window.

Best options: 1–2 pisang + glass susu · nasi + ayam · roti + telur · jus semangka + telur rebus

Target ratio: 3:1 carbs to protein',
   'Tujuan: Mengisi ulang glikogen + memulai perbaikan otot. Ini waktu yang paling penting.

Pilihan terbaik: 1–2 pisang + segelas susu · nasi + ayam · roti + telur · jus semangka + telur rebus

Rasio target: 3:1 karbohidrat banding protein'),
  ('protein_day', 1,
   'BREAKFAST', 'SARAPAN',
   '25–30g', '25–30 g',
   '3 eggs + susu = ~24g',
   '3 telur + susu = ~24 g'),
  ('protein_day', 2,
   'LUNCH', 'MAKAN SIANG',
   '30–35g', '30–35 g',
   '100g chicken + tempe = ~30g',
   '100 g ayam + tempe = ~30 g'),
  ('protein_day', 3,
   'DINNER', 'MAKAN MALAM',
   '35–40g', '35–40 g',
   '150g fish/beef = ~35g',
   '150 g ikan/daging sapi = ~35 g'),
  ('protein_day', 4,
   'PRE-SLEEP', 'SEBELUM TIDUR',
   '20–25g', '20–25 g',
   'Casein from susu hangat (warm milk)',
   'Kasein dari susu hangat'),
  ('before_bed', 1,
   NULL, NULL,
   'Warm Milk + Honey', 'Susu Hangat + Madu',
   'Tryptophan + casein (slow overnight protein) + simple carbs to drive tryptophan into the brain. Best pre-sleep option on training nights.',
   'Triptofan + kasein (protein lambat semalaman) + karbohidrat sederhana untuk mendorong triptofan ke otak. Pilihan terbaik sebelum tidur di malam hari latihan.'),
  ('before_bed', 2,
   NULL, NULL,
   'Banana', 'Pisang',
   'Tryptophan + magnesium (muscle relaxation) + B6 (needed to convert tryptophan to serotonin). Cheap, portable, available everywhere.',
   'Triptofan + magnesium (relaksasi otot) + B6 (dibutuhkan untuk mengubah triptofan menjadi serotonin). Murah, mudah dibawa, ada di mana-mana.'),
  ('before_bed', 3,
   NULL, NULL,
   'Oats + Milk', 'Oat + Susu',
   'Melatonin precursors in oats + tryptophan in milk. If dinner was early, a small bowl 1 hour before bed provides overnight protein and sleep support.',
   'Prekursor melatonin dalam oat + triptofan dalam susu. Kalau makan malam lebih awal, semangkuk kecil 1 jam sebelum tidur memberi protein semalaman dan membantu tidur.')
on conflict (template_code, position) do nothing;
