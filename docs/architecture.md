# Structure et extensions

## Suivre une modification de tâche

La personne ouvre `app/pages/[collection]/[id].vue`. `useRecord` récupère la version courante. `RecordEditor.vue` initialise son brouillon une fois, extrait les champs modifiés et envoie un `PATCH /api/v1/tasks/{id}`. Un agent envoie le même JSON avec son propre jeton.

Le handler `server/api/v1/[...path].ts` contrôle l’identité et le verbe. `server/domain/records.ts` valide le corps, exécute un `UPDATE … WHERE id = … AND version = …` et enregistre les noms des champs touchés dans `activity`. L’API renvoie la fiche relue. L’historique identifie les acteurs et les champs. Il ne contient pas les anciennes valeurs.

Le déclencheur SQL diffuse les anciens et nouveaux identifiants après validation de la transaction. Un seul écouteur PostgreSQL par processus relaie ces événements sur `/api/v1/events`. Les onglets utilisent un SharedWorker si possible. `useOpsLive` regroupe les changements et `affectsQuery` sélectionne les clés touchées. La liste des tâches et les compteurs des deux clients se mettent donc à jour après un déplacement.

Lors d’une coupure, la reconnexion envoie `reset`. Les vues actives relisent l’état courant. Le flux ne contient ni texte ni fichier. Les brouillons restent locaux. Si deux personnes enregistrent la même version, la seconde reçoit un conflit et peut comparer son brouillon. Il n’y a pas de fusion automatique du texte.

## Répartition des responsabilités

| Emplacement | Responsabilité |
| --- | --- |
| `db/migrations/` | Contraintes, références, index, notifications |
| `shared/records.ts` et `shared/meetings.ts` | Champs, statuts, validateurs Zod, types et filtres |
| `server/domain/` | Logique applicative et transactions, sans dépendance au navigateur |
| `server/api/v1/` | Contrat HTTP partagé entre l’équipe et ses agents |
| `server/api/auth/` et `server/api/account/` | Sessions, invitations et jetons personnels |
| `app/components/` et `app/pages/` | Affichage, navigation, formulaires et accessibilité |
| `app/composables/` et `app/utils/` | Lectures, mutations, invalidations et présentation |
| `skills/ops-desk/` | Instructions et client autonome distribués aux agents |

## Annuaire, clients et meetings

`organizations` est la table de référence. `clients` est une vue modifiable de son sous-ensemble `is_client`. La migration 003 conserve les clés existantes et l’historique. Une promotion passe par `server/domain/records.ts`, avec contrôle de version. `contacts.organization_id` est facultatif. Pour les anciens consommateurs de l’API, `client_id` est renvoyé quand la personne est rattachée au portefeuille.

Les identifiants d’un contact et d’un client sur une tâche sont indépendants. Cela permet de suivre aussi un fournisseur externe. Une adresse e-mail de contact renseignée est unique, sans distinction de casse. Les noms peuvent se répéter. Les tâches terminées et les fiches archivées restent accessibles par leur URL.

`server/domain/meetings.ts` sépare les organisations explicitement choisies des liens déduits des personnes et des tâches. La table de liaison fige leur organisation au premier rattachement. La vue `meeting_all_organizations` agrège les deux sources sans doublon. Une modification omettant un tableau en conserve les liens, le tableau vide les retire tous. Relire la version et les associations avant d’envoyer une modification. Les listes filtrées de `RelatedMeetings` partagent le même chargement que la page principale. Les notifications rafraîchissent aussi les anciennes fiches liées.

Les pièces sont stockées dans `meeting_files`. Le serveur détermine le type à partir du contenu, contrôle l’accès au fichier et ne lit que les octets demandés pour une plage valide. Une pièce ne peut appartenir qu’à un meeting ou à un de ses commentaires. La suppression de son propriétaire supprime aussi le fichier. Les lecteurs de transcription dans `app/utils/` gardent le texte original et désactivent la synchronisation si les repères sont incohérents. Utiliser des médias synthétiques pour les tests.

## Exemple concret — ajouter le secteur d’activité

Supposons que l’équipe veuille filtrer ses clients par secteur. Un champ optionnel suffit pour commencer.

1. Créer `db/migrations/005-client-sector.sql`, ou le prochain numéro libre.

```sql
ALTER TABLE organizations ADD COLUMN sector text;
CREATE INDEX organizations_sector_idx ON organizations(sector);
CREATE OR REPLACE VIEW clients AS SELECT * FROM organizations WHERE is_client WITH LOCAL CHECK OPTION;
```

2. Dans `shared/records.ts`, ajouter `sector: z.string().trim().min(1).max(100).nullable()` au schéma `client`. Les schémas de création et de modification sont dérivés de ce schéma. Ajouter `sector: z.string().trim().min(1).max(100).optional()` à `filters.clients` pour la recherche exacte.
3. Dans les projections `clients` et `organizations` de `server/domain/records.ts`, ajouter `r.sector` aux colonnes retournées et, si souhaité, aux champs de recherche libre. La boucle des filtres d’égalité gère déjà les champs validés portant le nom d’une colonne. Pour un filtre calculé, écrire une condition dédiée avec paramètre lié.
4. Dans `app/components/RecordEditor.vue`, initialiser `draft.sector` depuis la fiche client, ajouter le champ dans le formulaire et transmettre `sector: draft.sector.trim() || null` dans la branche client de `payload()`. Afficher le secteur dans `app/pages/[collection]/[id].vue` et traduire son nom dans `fieldNames` pour l’historique.
5. Dans `app/pages/[collection]/index.vue`, afficher le filtre pour les clients et envoyer `sector` à `useRecords` uniquement quand le filtre est renseigné. Remettre la pagination à 1 au changement de filtre. Les événements `organizations` couvrent les deux projections. Vérifier que le client sort bien de la liste quand son secteur change.
6. Exécuter `pnpm db:migrate` et `pnpm openapi`. Ajouter un exemple `GET /clients?sector=Conseil` dans le skill. Couvrir création, lecture, filtrage, modification, effacement à `null` et refus d’écriture avec un jeton de lecture. Pour enchaîner des modifications dans `scripts/e2e.mjs`, reprendre à chaque étape la `version` renvoyée par la précédente. Vérifier qu’une ancienne version produit bien un conflit 409. Exécuter les vérifications du [README](../README.md).

## Quand créer un autre module

Un objet avec identité, cycle de vie et interactions propres mérite généralement une table et des routes. Pour un module de devis, conserver `client_id` comme référence, définir les états et les transitions côté serveur, puis exposer les opérations à l’agent. Une conversion de devis en facture peut nécessiter un handler explicite, une transaction dédiée et une garantie contre les répétitions. Éviter d’ajouter ces règles aux composants d’interface ou au client du skill. Le contrôleur générique actuel est réservé aux opérations simples.

Les projections qui agrègent plusieurs objets ont besoin d’une clé de requête propre. Déclarer les événements qui les invalident et tester un déplacement d’un parent à un autre. Ne jamais envoyer de corps de note ni de coordonnées dans un événement de rafraîchissement.
