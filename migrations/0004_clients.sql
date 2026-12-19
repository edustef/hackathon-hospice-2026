-- Fictional demo directory. Visits reference the stable ID.
CREATE TABLE clients (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  locality TEXT NOT NULL,
  county TEXT NOT NULL,
  address TEXT NOT NULL
);
INSERT INTO clients (id, name, locality, county, address) VALUES
  ('C001', 'David Popescu', 'Sânmartin', 'Bihor', 'Strada Exemplu 12'),
  ('C002', 'Mara Popescu', 'Oradea', 'Bihor', 'Strada Exemplu 24'),
  ('C003', 'Daria Mureșan', 'Borș', 'Bihor', 'Strada Exemplu 5'),
  ('C004', 'Pacient X', 'Sânmartin', 'Bihor', 'Strada Exemplu 8');
