-- Demo role groups and administrative prompts. A star means any team member.
CREATE TABLE procedure_guides (
  code TEXT PRIMARY KEY NOT NULL REFERENCES procedures(code),
  roles TEXT NOT NULL,
  question TEXT NOT NULL,
  followup TEXT NOT NULL
);
INSERT INTO procedure_guides (code, roles, question, followup) VALUES
('HC40','Medic','Cine a coordonat consultația?', 'Ce revenire ați stabilit cu echipa?'),
('HC41','*','Cu cine ați discutat din echipă?', 'Cum veți transmite următoarea actualizare?'),
('HC42','*','Ce roluri au contribuit la plan?', 'Când va revizui echipa planul?'),
('HC43','*','Cine a coordonat evaluarea cu scale?', 'Când este programată reevaluarea?'),
('HC44','*','Cine a participat la evaluarea autonomiei?', 'Ce sprijin organizatoric a rămas de stabilit?'),
('HC45','Medic','Ce document administrativ a fost pregătit?', 'Cine se ocupă de transmiterea lui?'),
('HC46','Medic|Asistent medical','Cine a coordonat monitorizarea tratamentului?', 'Cum ați organizat următoarea verificare?'),
('HC47','Medic|Asistent medical','Ce membri ai echipei au participat la manevră?', 'Ce materiale trebuie reaprovizionate?'),
('HC48','Medic|Asistent medical','Cine a preluat probele?', 'Cum ați organizat transportul lor?'),
('HC49','*','Ce materiale de îndrumare ați oferit familiei?', 'Cine va reveni pentru clarificări?'),
('HC50','*','Ce resurse pentru autoîngrijire ați lăsat?', 'Cum ați organizat următoarea discuție?'),
('HC51','Medic|Asistent medical|Psiholog','Cum ați organizat sprijinul echipei?', 'Cine asigură următorul contact?'),
('HC52','Medic|Asistent medical','Cine a coordonat îngrijirile locale?', 'Ce consumabile trebuie pregătite pentru revenire?'),
('HC53','Medic|Asistent medical','Cine a participat la montarea dispozitivului?', 'Cine va organiza următoarea vizită?'),
('HC54','Medic|Fizioterapeut','Cine a coordonat mobilizarea?', 'Ce echipament trebuie pregătit pentru revenire?'),
('HC55','*','Cine a prezentat metodele de sprijin?', 'Ce resurse ați lăsat pentru acasă?'),
('HC56','Psiholog','Cine a coordonat evaluarea psihologică?', 'Când este planificată următoarea întâlnire?'),
('HC57','Psiholog','Cum a fost organizată ședința de consiliere?', 'Ce întâlnire ați convenit în continuare?'),
('HC58','Psiholog','Cum a fost organizată ședința individuală?', 'Când este programată următoarea ședință?'),
('HC59','Fizioterapeut','Cine a coordonat planul de kinetoterapie?', 'Când va fi revizuit planul?'),
('HC60','Fizioterapeut','Ce materiale ați pregătit pentru ședința pediatrică?', 'Cum ați organizat următoarea întâlnire?'),
('HC61','Fizioterapeut','Cine a coordonat ședința de kinetoterapie respiratorie?', 'Ce materiale trebuie pregătite pentru revenire?'),
('HC62','Fizioterapeut','Cum ați organizat ședința de prevenție?', 'Ce resurse educative ați lăsat?'),
('HC63','Fizioterapeut','Cine a aplicat benzile?', 'Ce materiale trebuie reaprovizionate?'),
('HC64','Fizioterapeut','Cine a condus ședința de kinetoterapie?', 'Cum ați coordonat revenirea cu echipa?');
