-- « Répondre avec l'IA » : ce que la personne a écrit, ou la modification demandée, et le message rendu par Claude. Supprimé avec la fiche.
CREATE TABLE echanges (
  id INTEGER PRIMARY KEY,
  prospect_id TEXT NOT NULL REFERENCES prospects (id) ON DELETE CASCADE,
  cle TEXT NOT NULL,                -- empreinte de la clé donnée à Claude, vidée dès qu'il a répondu
  recu TEXT NOT NULL DEFAULT '',
  consigne TEXT NOT NULL DEFAULT '',
  brouillon TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  conseil TEXT NOT NULL DEFAULT '',
  le TEXT NOT NULL
);
CREATE INDEX echanges_prospect ON echanges (prospect_id, id);
