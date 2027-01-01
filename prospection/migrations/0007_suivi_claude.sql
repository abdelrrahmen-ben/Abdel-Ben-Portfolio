-- Relance personnalisée écrite par Claude, à relire avant envoi. Elle ne sert plus dès qu'un message est parti après elle.
ALTER TABLE prospects ADD COLUMN message_prepare TEXT NOT NULL DEFAULT '';
ALTER TABLE prospects ADD COLUMN prepare_le TEXT;
ALTER TABLE lots ADD COLUMN relancer TEXT NOT NULL DEFAULT ''; -- JSON : les prospects dont ce lancement doit écrire la relance
