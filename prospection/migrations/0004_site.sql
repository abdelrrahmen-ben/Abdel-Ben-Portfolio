ALTER TABLE prospects ADD COLUMN site TEXT NOT NULL DEFAULT ''; -- son site actuel, à améliorer ; vide s'il n'en a pas
DELETE FROM reglages WHERE cle = 'modele'; -- l'ancien message enregistré laisse la place au nouveau
