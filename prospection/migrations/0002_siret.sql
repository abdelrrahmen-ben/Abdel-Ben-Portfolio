-- Numéro de l'établissement au registre officiel : évite d'ajouter deux fois la même entreprise.
ALTER TABLE prospects ADD COLUMN siret TEXT NOT NULL DEFAULT '';
CREATE INDEX prospects_siret ON prospects (siret);
