# Ce qu'il reste à faire (par vous)

Tout ce qui pouvait être fait sans vous est fait. Il ne reste que des actions dans **vos comptes**
(Cloudflare, votre boîte mail) ou des **décisions**. On les fera ensemble, une étape à la fois :
dites « on commence la liste » à Claude. Claude vérifie chaque étape en ligne avant de passer à la suivante.

## A. Recevoir les demandes et les emails (le plus urgent)

Aujourd'hui, **contact@abdelben.fr ne reçoit rien** et **le formulaire n'envoie rien**.

- [ ] **1. Email Routing** (Cloudflare) : faire suivre contact@abdelben.fr vers votre boîte personnelle. Environ 5 min.
- [ ] **2. Email Sending** (Cloudflare) : autoriser abdelben.fr à envoyer les demandes du formulaire. Environ 2 min, puis jusqu'à 15 min d'attente.
- [ ] **3. Mise en ligne du programme du formulaire** (Terminal) : vous vous connectez à Cloudflare et vous tapez votre adresse quand c'est demandé. Claude lance les commandes. Environ 5 min.
- [ ] **4. Dire à Claude le fournisseur de votre boîte** (Gmail, Outlook…), sans l'adresse : pour compléter la page de confidentialité.

Ensuite, Claude branche le formulaire, fait un vrai test d'envoi et complète la page de confidentialité.
Le détail des clics est dans `worker-devis/LISEZ-MOI.md`.

## B. Décisions à prendre

- [ ] **5. Statistiques de visites** (facultatif) : activer ou non Cloudflare Web Analytics. C'est gratuit et ne demande pas de bandeau de cookies. L'activation se fait dans votre compte, puis Claude adapte le site et la page de confidentialité.
- [ ] **6. Pages légales des démos** : elles contiennent encore des « [À COMPLÉTER] » (assureur, médiateur, moyens de paiement…), car ce sont des entreprises fictives. À décider : les laisser ainsi ou les remplacer par une mention claire « entreprise fictive ».

## C. À faire relire

- [ ] **7. Faire relire les CGV, les mentions légales et la page de confidentialité** par un professionnel du droit, avant de signer votre premier client.
