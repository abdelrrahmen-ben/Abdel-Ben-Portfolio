#!/bin/sh
# Refait public/noms-fr.txt : les adresses en .fr actives avec un mot du métier.
# Usage : sh outils/noms-fr.sh 202611   (année et mois ; source : Afnic, données ouvertes, licence ouverte)
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d); trap 'rm -r "$tmp"' EXIT
curl -fL -o "$tmp/a.zip" "https://www.afnic.fr/wp-media/ftp/documentsOpenData/$1_OPENDATA_A-NomsDeDomaineEnPointFr.zip"
unzip -p "$tmp/a.zip" '*.csv' | tr -d '\r' | LC_ALL=C awk -F';' 'NR>1 && $12=="" && $10==0 && $1 ~ /plomb|chauf|sanit|therm|depann|clim|chaud/ {print $1}' \
  | sed 's/\.fr$//' | grep -v '\.' > "$tmp/noms"
[ "$(wc -l < "$tmp/noms")" -gt 30000 ] || { echo "Liste trop courte, l'ancienne est gardée." >&2; exit 1; }
mv "$tmp/noms" public/noms-fr.txt
wc -l public/noms-fr.txt
