# Écran Dépôt

Tableau de bord en lecture seule pour le grand écran tactile à l'entrée du dépôt.
Il lit Odoo (Odoo Online / SaaS) via l'API JSON-RPC et affiche :

- **Vue A — Semaine en cours** : le planning de pose de la semaine (interventions
  Field Service), une ligne par équipe du moment, barres colorées par famille de
  produits, absences hachurées, jauge « pose / capacité » de la semaine.
- **Vue B — Charge à venir** : ce qui est signé et à poser sur les prochaines
  semaines (commandes clients confirmées dont le projet n'est pas à l'étape
  « Terminé ») : tuiles par famille, graphique empilé par semaine avec la
  **capacité de montage** en pointillé et le marquage `▲ +x j` des semaines en
  surcharge, période calme annotée, prochains gros chantiers.
- **Vue C — Combinée** : les deux sur un seul écran.

L'écran est tactile : navigation en bas à droite, retour automatique à la vue
par défaut après inactivité, rotation automatique optionnelle.

## Démarrage rapide

```bash
npm install
npm run demo        # mode démo, sans Odoo → http://localhost:8080
npm test            # tests unitaires (calendrier, mapping)
```

Pour brancher Odoo :

```bash
cp .env.example .env    # puis remplir ODOO_URL, ODOO_DB, ODOO_LOGIN, ODOO_API_KEY
npm start
```

Ou avec Docker :

```bash
docker compose up -d --build
```

## Connexion Odoo

1. Créer dans Odoo un **utilisateur dédié en lecture seule** (les droits
   « lecture » suffisent sur : Projet/Interventions, Ventes, Employés/Congés).
2. Générer une **clé API** pour cet utilisateur : Préférences → Sécurité du
   compte → Clés API.
3. Renseigner `.env`. La clé ne quitte jamais le serveur : le navigateur de
   l'écran ne parle qu'au backend, qui interroge Odoo toutes les
   `REFRESH_MINUTES` minutes et sert un instantané (`/api/dashboard`).

Le serveur détecte la version d'Odoo et les champs disponibles
(`planned_date_end` vs `date_deadline`, etc.) au démarrage. En cas de panne
réseau, il ressert les dernières données valides avec un bandeau
d'avertissement.

## Ce que lit l'application dans Odoo

| Donnée | Modèle | Règle |
|---|---|---|
| Planning de la semaine | `project.task` (Field Service) | tâches avec date planifiée dans la semaine ; une ligne d'écran par groupe d'assignés (les équipes ne sont pas figées) |
| Chantiers à venir | `sale.order` + `sale.order.line` | commandes confirmées dont aucun projet lié n'est à une étape « Terminé » ; quantités restantes par ligne |
| Famille d'un article | `product.product` → catégorie | mapping configurable, voir ci-dessous |
| Semaine de pose d'une commande | tâches liées, sinon `commitment_date` | sans date → comptée « à planifier » (note sous le graphique) |
| Absences | `hr.leave` (validées) | barres hachurées dans le planning + déduites de la capacité |

## Configuration

- **`config/familles.json`** — le mapping produit → famille (catégories
  d'articles puis mots-clés du libellé), les couleurs, et les **jours de pose
  par unité** qui alimentent la courbe de charge. Ajuster librement : le
  frontend suit ce fichier (ordre = ordre des couleurs et des tuiles).
  Contient aussi les mots-clés SAV et la liste des étapes de projet
  considérées comme terminées.
- **`config/capacite.json`** — la **capacité de montage** en jours-équipe par
  semaine (`joursParSemaine`), les exceptions par semaine
  (`overrides: { "2026-W52": 10 }`) et la déduction automatique des congés.
- **`config/ecran.json`** — vue par défaut, délai de retour automatique,
  rotation automatique (`rotationSeconds`, 0 = désactivée), horizon en
  semaines.

## Cagnotte d'équipe

Intéressement collectif : une marge complémentaire sur les ventes alimente un
pot commun, les coûts d'erreurs évitables (retours chantier, temps perdu,
achats/frais refaits) le réduisent, et le solde est partagé entre tout le
monde en fin d'année. Aucune punition individuelle : le pot est collectif, et
l'écran affiche les imputations **par cause, jamais par personne**.

La vue « Cagnotte » s'ouvre par le bouton tactile (elle ne fait pas partie de
la rotation automatique, les visiteurs de passage ne la voient donc pas) :
solde, alimentation et erreurs du mois par mois, solde cumulé avec projection
de fin d'année, part estimée par personne, dernières imputations.

### Mise en place côté Odoo (sans module custom)

1. Activer la **comptabilité analytique** (Paramètres → Comptabilité).
2. Créer un projet **« Retours & erreurs internes »** — son compte analytique
   est créé automatiquement et sert de réceptacle unique aux débits :
   - les **heures** des retours chantier s'y pointent (feuilles de temps sur
     une tâche de ce projet) ;
   - les **achats, frais et factures fournisseurs refaits** reçoivent ce
     compte dans leur distribution analytique ;
   - un **forfait** décidé en réunion se saisit comme ligne analytique
     manuelle négative.
3. Nommer chaque ligne **par la cause** (« Retour chantier — erreur de
   mesure »), jamais par le collaborateur : c'est ce libellé qui s'affiche.
4. Bonus : une ligne analytique **positive** sur ce compte crédite la cagnotte
   (idée adoptée, geste remarquable).

Les crédits sont calculés automatiquement : `tauxPourcentCA` % de chaque
facture client validée (avoirs déduits). Réglages dans
**`config/cagnotte.json`** : taux, objectif annuel, nombre de personnes pour
la part estimée, nom du compte analytique, `afficherMontants` (false = l'écran
ne montre que des % de l'objectif, aucun CHF), `active` (false = la vue
disparaît).

> À faire valider par votre fiduciaire : la cagnotte doit rester une
> gratification qui s'ajoute au salaire (art. 322d CO), jamais une retenue —
> le règlement écrit et sa formulation comptent.

La charte d'une page à discuter et co-signer avec l'équipe (espaces à
compléter en réunion, imprimable en A4) : **`docs/charte-cagnotte.html`**.

## Le mini-PC de l'écran

Lancer un navigateur en mode kiosque sur l'URL du serveur, par exemple :

```bash
chromium --kiosk --noerrdialogs --disable-session-crashed-bubble \
         --autoplay-policy=no-user-gesture-required http://localhost:8080
```

(Le serveur peut tourner sur le mini-PC lui-même ou sur une autre machine du
réseau.) Prévoir la mise en veille écran désactivée et le lancement
automatique au démarrage.

## Notes

- Sans variables Odoo (`ODOO_URL` absent) ou avec `DEMO_MODE=1`, l'application
  tourne avec des données de démonstration — pratique pour valider l'affichage.
- `public/index.html` embarque une copie de ces données de démo
  (`server/demo.js`) : garder les deux synchronisées.
