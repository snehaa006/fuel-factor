-- Seed: advice that says what to add, never what was missing.
--
-- The clinical safeguards (4 December 2026): "Language should always be 'add
-- more of X' -- never 'you ate too little'." Three seeded sentences described
-- a shortfall to the athlete -- "Starting your day at 0g protein means an
-- entire repair window is missed", and two that named the food or the risk
-- without the action. Each now leads with what to add, and keeps the deck's
-- own figure or examples after it. Seeds 0002, 0010 and 0018 carry the same
-- wording for a fresh project; this is the change for one already seeded.
--
-- `reviewed_by` is left as it is: these are still the app's wording until the
-- dietitian signs them off. Safe to run twice.

update public.advice_rules set message_en = v.message_en, message_id = v.message_id
from (values
  ('no_carbs_in_slot',
   'Add a carb to this meal. Nasi, ubi jalar or roti all count.',
   'Tambahkan karbohidrat ke makan ini. Nasi, ubi jalar, atau roti semuanya termasuk.'),
  ('urine_five_or_worse',
   'Add more water now. Losing 2% of your body weight to dehydration cuts sprint speed by about 10%.',
   'Tambah minum air sekarang. Kehilangan 2% berat badan karena dehidrasi menurunkan kecepatan sprint sekitar 10%.'),
  ('no_protein_breakfast',
   'Add a protein source to breakfast, like telur or tempe, so your first repair window opens before training even begins.',
   'Tambahkan sumber protein ke sarapan, seperti telur atau tempe, agar waktu pemulihan pertamamu terbuka bahkan sebelum latihan dimulai.')
) as v(code, message_en, message_id)
where public.advice_rules.code = v.code;
