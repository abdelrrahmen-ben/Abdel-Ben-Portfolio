ALTER TABLE prospects ADD COLUMN relance_le TEXT;                       -- jour prévu, « 2026-12-29 », vide si aucune relance
ALTER TABLE prospects ADD COLUMN relances INTEGER NOT NULL DEFAULT 0;   -- relances déjà envoyées
ALTER TABLE prospects ADD COLUMN variante TEXT NOT NULL DEFAULT '';     -- premier message envoyé : A ou B
UPDATE prospects SET relance_le = date(message_envoye_le, '+4 days') WHERE statut IN ('message_envoye', 'demo_consultee', 'relance') AND message_envoye_le IS NOT NULL;
UPDATE prospects SET variante = 'A' WHERE message_envoye_le IS NOT NULL;
