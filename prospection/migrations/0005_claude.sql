-- Vérification par Claude : les finalistes attendent ici, hors des prospects, jusqu'à son oui ou son non.
CREATE TABLE lots (id TEXT PRIMARY KEY, cle TEXT NOT NULL, chercher INTEGER NOT NULL DEFAULT 0, ville TEXT NOT NULL DEFAULT '', lien TEXT NOT NULL DEFAULT '', cree_le TEXT NOT NULL, fini_le TEXT);
CREATE TABLE candidats (
  siret TEXT PRIMARY KEY,
  entreprise TEXT NOT NULL,
  fiche TEXT NOT NULL DEFAULT '',   -- JSON, effacé dès que Claude a répondu
  lot TEXT NOT NULL DEFAULT '',
  verdict TEXT NOT NULL DEFAULT '', -- vide, oui, non
  raison TEXT NOT NULL DEFAULT '',
  le TEXT NOT NULL
);
CREATE INDEX candidats_lot ON candidats (lot);
