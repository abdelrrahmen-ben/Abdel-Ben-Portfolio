CREATE TABLE prospects (
  id TEXT PRIMARY KEY,
  entreprise TEXT NOT NULL,
  nom_norme TEXT NOT NULL,          -- nom sans accents ni forme juridique, pour les doublons
  prenom TEXT NOT NULL DEFAULT '',
  nom TEXT NOT NULL DEFAULT '',
  activite TEXT NOT NULL DEFAULT 'Plombier',
  ville TEXT NOT NULL,
  ville_norme TEXT NOT NULL,
  adresse TEXT NOT NULL DEFAULT '',
  cp TEXT NOT NULL DEFAULT '',
  telephone TEXT NOT NULL DEFAULT '', -- format international, ex. +33612345678
  email TEXT NOT NULL DEFAULT '',
  lien_google TEXT NOT NULL DEFAULT '',
  google_place_id TEXT NOT NULL DEFAULT '',
  services TEXT NOT NULL DEFAULT '',  -- identifiants séparés par des virgules ; vide = tous
  infos TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  site_verifie INTEGER NOT NULL DEFAULT 0, -- 0 : absence de site à vérifier, 1 : confirmée
  statut TEXT NOT NULL DEFAULT 'nouveau',
  demo_code TEXT NOT NULL UNIQUE,
  demo_active INTEGER NOT NULL DEFAULT 1,
  suivi_refuse INTEGER NOT NULL DEFAULT 0,
  message_envoye_le TEXT,
  cree_le TEXT NOT NULL,
  modifie_le TEXT NOT NULL
);
CREATE INDEX prospects_telephone ON prospects (telephone);
CREATE INDEX prospects_nom ON prospects (nom_norme, ville_norme);

CREATE TABLE evenements (
  id INTEGER PRIMARY KEY,
  prospect_id TEXT NOT NULL REFERENCES prospects (id) ON DELETE CASCADE,
  type TEXT NOT NULL,               -- ouverture, visite, message
  detail TEXT NOT NULL DEFAULT '',
  le TEXT NOT NULL
);
CREATE INDEX evenements_prospect ON evenements (prospect_id, type, le);

-- Personnes à ne plus contacter : seulement des empreintes, gardées même si la fiche est supprimée.
CREATE TABLE oppositions (empreinte TEXT PRIMARY KEY, le TEXT NOT NULL);

CREATE TABLE reglages (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
