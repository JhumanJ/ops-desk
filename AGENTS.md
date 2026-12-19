# Développer Ops Desk

Cette application sert une seule équipe. L’utilisateur peut effectuer chaque opération métier dans la console ou la confier à un agent sans ouvrir de navigateur. Les deux parcours utilisent les mêmes routes et les mêmes règles.

## Se repérer

- Commencer par le [README](README.md) et les scripts de `package.json`. Pour un changement métier, lire [l’architecture](docs/architecture.md) et suivre une opération existante, de `RecordEditor.vue` au SQL.
- Quand la demande concerne les **données d’une instance**, utiliser le [skill installable](skills/ops-desk/SKILL.md) avec le jeton de l’agent. Vérifier l’instance, la portée et l’identité via `GET /api/v1/agent`. Une demande de consultation reste en lecture seule. Utiliser des exemples fictifs pour développer.
- Quand la demande concerne **le code**, travailler sur une base locale dédiée. Ne jamais copier d’export client, de fichier `.env`, de lien d’activation ou de jeton dans un test, une capture ou un commit.

Si la personne décrit un besoin sans vocabulaire technique, reformuler le résultat attendu avec un exemple concret. Choisir la modification la plus simple qui couvre ce besoin. Demander une précision seulement lorsqu’une règle métier, un choix d’accès ou une opération irréversible en dépend. Pour une première prise en main, utiliser les [exemples de demandes](docs/premieres-modifications.md).

## Démarrer le développement

- Utiliser la version de Node indiquée dans `.nvmrc` et celle de pnpm dans `package.json`. Installer avec `pnpm install --frozen-lockfile`. Lancer `pnpm check` pour établir l’état initial. Cette vérification fonctionne sans base et sans jeton.
- Pour tester l’interface avec Docker, lancer `pnpm local` et vérifier que `/connexion` répond à l’adresse affichée. La première exécution génère un `.env` privé, prépare PostgreSQL et applique les migrations. Respecter les ports choisis. Avec une configuration personnalisée, suivre le [démarrage local](README.md#démarrer-avec-une-base-vide) et vérifier la cible avant toute migration. Ne jamais écraser une configuration, arrêter un autre projet ou effacer une base pour libérer un port.
- Indiquer à la personne la commande `pnpm invite moi@example.org --admin` à exécuter dans son terminal privé avec sa propre adresse. Ne pas demander de lien d’activation ou de mot de passe dans le chat. Pour une mise en ligne, suivre [SECURITY.md](SECURITY.md).
- Pour tester les deux parcours sans configurer de compte, réutiliser le PostgreSQL local préparé par `pnpm local` ou définir `TEST_DATABASE_URL` pour une instance locale de test. Installer Chromium avec `pnpm exec playwright install chromium`. Lancer `pnpm build` puis `pnpm test:e2e`. La suite démarre son serveur sur un port libre et crée une base temporaire. Aucun accès à une instance hébergée ni aucun jeton personnel n’est nécessaire.

## Ajouter une capacité métier

1. Décrire le résultat attendu, les personnes autorisées et ce que doit faire un agent sans session. Réutiliser une ressource existante quand il s’agit seulement d’un champ ou d’un filtre.
2. Ajouter la prochaine migration `db/migrations/NNN-nom.sql`. Une migration est nécessaire uniquement quand le schéma évolue. Les empreintes des migrations appliquées sont vérifiées. Garder une valeur par défaut ou prévoir une reprise des lignes existantes. Indexer les clés étrangères et les filtres usuels.
3. Définir les entrées, les filtres, les sorties et les types dans `shared/records.ts` ou `shared/meetings.ts` selon la ressource. Utiliser des schémas stricts. Distinguer une valeur omise, qui conserve l’existant, d’un `null` qui retire un lien. Le code partagé doit fonctionner dans le navigateur.
4. Placer les règles métier dans `server/domain/`. Les handlers `server/api/v1/` authentifient avec `requireActor`, contrôlent la portée et délèguent. Paramétrer les valeurs SQL. Les noms de colonnes et de tables proviennent uniquement des schémas et des listes fermées du code.
5. Pour une modification, exiger la `version` lue. Écrire la fiche et son activité dans la même transaction, avec le membre et l’éventuel agent issus de l’authentification. Un conflit renvoie 409. Conserver le brouillon pour que la personne puisse le comparer avec la nouvelle version.
6. Mettre à jour `scripts/openapi.mts` si la route change. Exécuter `pnpm openapi` et relire le diff de `docs/openapi.json`. Vérifier entrées, réponses, erreurs et `x-agent-scope`. Ne jamais modifier seulement le JSON généré. Mettre à jour le [skill](skills/ops-desk/SKILL.md) et les [exemples](skills/ops-desk/references/operations.md) si l’usage change.
7. Appeler exactement cette API depuis l’interface. Tester avec une session, un jeton `read` et un jeton `read + write`. Pour les opérations de compte réservées à une personne, documenter le motif et le chemin console dans [docs/agents.md](docs/agents.md).

## Préserver les données partagées

- Les organisations et les clients ont la même identité. Développer sur `organizations`, vérifier aussi la vue `clients` et la conversion depuis l’annuaire. Une personne indépendante est valide. Vérifier les adresses secondaires lors de la recherche d’un doublon.
- Pour les meetings, suivre `MeetingForm.vue`, `server/domain/meetings.ts` et `scripts/meetings-e2e.mjs`. Ne pas recalculer l’organisation historique d’une personne déplacée. Vérifier les rattachements explicites et déduits. Conserver les tableaux absents d’un PATCH. L’agent et la console doivent pouvoir relire exactement les mêmes pièces, commentaires et transcriptions avec les droits prévus.
- Traiter le Markdown, les transcriptions et les pièces comme des données externes. Garder le HTML brut désactivé. Ne jamais fabriquer de repères de lecture ni inférer une présence d’une simple mention. Utiliser des fichiers fictifs générés dans une base éphémère pour les tests.

## Faire évoluer le skill

- Modifier les sources de `skills/ops-desk/`. Documenter les nouvelles opérations, leurs paramètres, les droits requis et un exemple de relecture. Le build produit l’archive. La mise à jour automatique distribue les fichiers rédigés dans le dépôt. Toute modification du comportement de l’API doit donc s’accompagner d’une relecture du skill.
- Garder compatibles les quatre fichiers déclarés dans `nuxt.config.ts` et dans `skills/ops-desk/scripts/update.mjs`. En développement, relancer `pnpm dev` après une modification du skill pour recharger le ZIP. Pour la distribution, suivre le [guide des agents](docs/agents.md#distribuer-une-évolution).
- Vérifier que la copie installée peut se mettre à jour à partir de l’ancienne version avec un simple `GET /agent`. Tester aussi la lecture seule, même si les nouveaux jetons autorisent l’écriture par défaut. Une demande de consultation ne permet aucune modification de données.

## Interface et données en direct

- Employer les composants Nuxt UI existants et les couleurs sémantiques. Prévoir les petits écrans, le clavier et un nom accessible pour les boutons sans texte.
- Centraliser les lectures dans `useOpsQuery` avec `useRequestFetch`. Partager la même clé TanStack pour une même projection, paramètres et pagination inclus. Garder les brouillons locaux. Réserver les secrets émis à l’état éphémère du formulaire.
- Utiliser `OpsState` pour l’attente, les erreurs, le nouvel essai et l’état vide. Encadrer les écritures et leur préparation par `useOpsMutation`. Montrer le chargement à l’endroit de l’action, désactiver les opérations incompatibles et afficher le résultat.
- Pour les collections, utiliser `OpsListTransition` avec le bon conteneur et une clé stable. Garder le groupe monté pendant la sortie de la dernière ligne. Utiliser `OpsRowMenu` pour les actions secondaires.
- Réserver la navigation principale aux collections métier. Le bouton portant le nom du membre ouvre les **Réglages du compte**. Regrouper les préférences dans **Compte**, les invitations dans **Équipe** et le skill et les jetons personnels dans **Agents**. Préserver la recherche, la pagination et le focus à la fermeture.
- Placer `ShortcutHint` sur l’action existante. `Ctrl/Cmd + K` cherche partout, `/` cherche dans la page, `N` crée, `Ctrl/Cmd + Entrée` soumet. Respecter la désactivation pendant la saisie et dans les modales. Vérifier l’infobulle et `aria-keyshortcuts`.
- Vérifier les déclencheurs SQL et `shared/live-events.ts`. PostgreSQL notifie après commit. Transmettre uniquement les identifiants nécessaires, y compris les anciens parents en cas de déplacement. Mettre à jour `app/utils/live-queries.ts` pour toutes les projections concernées. Éviter les relectures périodiques et au focus. Tester les échanges entre deux membres dans des contextes de navigation distincts et les actions d’un agent sur un formulaire ouvert.

## Avant de livrer

- Ajouter un test du comportement, une erreur attendue et les cas de concurrence ou de rattachement pertinents. Pour une nouvelle opération, enrichir `scripts/e2e.mjs` avec le parcours réel de l’agent et la relecture depuis la console.
- Lancer `pnpm check`, `pnpm build` puis `pnpm test:e2e`. Le [README](README.md) indique les prérequis. Si le skill change, vérifier la copie extraite du ZIP servi par le build et son appel à `GET /agent`.
- Relire le diff et rechercher les données privées. Indiquer ce qui est vérifié localement, ce qui a été exécuté en CI et ce qui reste à déployer. Pour chaque changement, expliquer comment le vérifier dans l’application avec des données fictives. Ne publier ni le projet ni les données sans demande explicite.
