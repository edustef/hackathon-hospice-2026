-- Short display names for the demo. No clinical notes or billing rules.
CREATE TABLE procedures (
  code TEXT PRIMARY KEY NOT NULL CHECK (code GLOB 'HC[4-6][0-9]' AND code <= 'HC64'),
  label TEXT NOT NULL
);

INSERT INTO procedures (code, label) VALUES
  ('HC40', 'Consultație'),
  ('HC41', 'Comunicare'),
  ('HC42', 'Plan interdisciplinar de îngrijire'),
  ('HC43', 'Evaluare cu scale specifice'),
  ('HC44', 'Evaluarea autonomiei'),
  ('HC45', 'Activități de suport medical'),
  ('HC46', 'Tratament și monitorizare'),
  ('HC47', 'Manevre diagnostice și terapeutice'),
  ('HC48', 'Recoltare de probe'),
  ('HC49', 'Monitorizare și îndrumarea familiei'),
  ('HC50', 'Educație pentru autoîngrijire'),
  ('HC51', 'Îngrijire terminală'),
  ('HC52', 'Monitorizare și îngrijiri locale'),
  ('HC53', 'Montare dispozitiv subcutanat'),
  ('HC54', 'Mobilizare și autonomie'),
  ('HC55', 'Tratament nefarmacologic'),
  ('HC56', 'Evaluare psihologică'),
  ('HC57', 'Consiliere psihologică'),
  ('HC58', 'Psihoterapie individuală'),
  ('HC59', 'Plan de kinetoterapie'),
  ('HC60', 'Kinetoterapie pediatrică'),
  ('HC61', 'Kinetoterapie respiratorie'),
  ('HC62', 'Kinetoterapie profilactică'),
  ('HC63', 'Aplicare benzi kinesiologice'),
  ('HC64', 'Kinetoterapie în afecțiuni oncologice');
