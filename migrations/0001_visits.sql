CREATE TABLE workspace (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision TEXT NOT NULL
);
INSERT INTO workspace (id, revision) VALUES (1, 'empty');

CREATE TABLE visits (
  id TEXT PRIMARY KEY NOT NULL,
  position INTEGER NOT NULL,
  record TEXT NOT NULL CHECK (json_valid(record) AND json_extract(record, '$.id') = id)
);
