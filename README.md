# Ops Desk

Un point de départ pour construire l’outil interne de votre équipe avec un agent de développement. Vous pouvez déjà suivre un client, retrouver les participants à une réunion, attribuer une tâche et voir son avancement en direct.

**[Premières modifications](docs/premieres-modifications.md)** · **[Architecture](docs/architecture.md)** · **[API et agents](docs/agents.md)** · **[Sécurité](SECURITY.md)**

## Créer votre propre application

1. Sur GitHub, cliquez sur **Use this template → Create a new repository**. Choisissez un nom et la visibilité **Private** pour votre entreprise. Votre copie a [son propre historique](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template).
2. Ouvrez votre copie sur votre ordinateur dans votre éditeur ou votre outil de développement assisté.
3. Donnez ce message à votre agent.

> Lis AGENTS.md et le README. Je veux tester l’application sur mon ordinateur. Vérifie les prérequis, installe les dépendances et démarre la copie locale. Préserve les données et réglages existants. Donne-moi l’adresse et la commande pour créer mon premier compte dans un terminal privé. Ne crée aucun jeton. Une fois l’application lancée, demande-moi quel processus de mon entreprise je veux simplifier en premier. Ne publie rien.

Le développement local ne demande aucune clé d’API. Le [skill Ops Desk](skills/ops-desk/SKILL.md) sert ensuite à un agent qui travaille **sur les données de l’équipe**. L’agent qui développe l’application suit [AGENTS.md](AGENTS.md).

> **Avant de saisir des données réelles** — Une installation correspond à une équipe de confiance. Tous les membres voient les fiches, les notes et les enregistrements. Lisez les [limites d’accès et les précautions de mise en ligne](SECURITY.md).

## Démarrer avec une base vide

Installez Node 24 à partir de la version indiquée dans [`.nvmrc`](.nvmrc), pnpm 10.28.1 et Docker avec Compose. Démarrez Docker. À la racine du projet, lancez ces commandes.

```sh
pnpm install --frozen-lockfile
pnpm local
```

Au premier lancement, `pnpm local` crée un fichier `.env` privé, un mot de passe aléatoire et un volume PostgreSQL dédié. La commande démarre la base, applique les migrations et lance l’application. L’adresse habituelle est [127.0.0.1:3030](http://127.0.0.1:3030). Si le port est occupé, utilisez l’adresse affichée. Les lancements suivants réutilisent la même configuration.

**Premier compte** — Dans un second terminal privé, à la racine du même projet, remplacez l’adresse d’exemple par la vôtre.

```sh
pnpm invite moi@example.org --admin
```

Ouvrez le lien à usage unique affiché dans votre terminal. Choisissez votre nom et une phrase de passe d’au moins 15 caractères, puis connectez-vous. Le lien expire après 48 heures. Gardez-le hors des conversations et des captures. Aucun e-mail n’est envoyé automatiquement.

**Revenir demain** — Arrêtez le serveur avec `Ctrl+C`. Pour arrêter la base en conservant son volume, utilisez `docker compose stop`. Relancez le tout avec `pnpm local`. Conservez votre `.env` privé avec votre sauvegarde.

<details>
<summary>J’ai déjà une base PostgreSQL ou un fichier .env</summary>

Avec PostgreSQL 15 ou ultérieur, réservez une base au développement. Partez de [`.env.example`](.env.example) si vous n’avez aucun `.env`. Indiquez la bonne `DATABASE_URL` et l’origine exacte `APP_ORIGIN`, sans barre finale. `PORT` doit correspondre. Les identifiants d’exemple servent au développement local.

Vérifiez la cible avant `pnpm db:migrate`, puis exécutez `pnpm dev`. La commande d’invitation reste la même. `pnpm local` est réservée au serveur de développement fourni par Compose.

</details>

## Essayer les fonctionnalités

| Votre objectif | Où commencer |
| --- | --- |
| Suivre un prospect | Dans **Contacts → Organisations**, créez une entreprise et ajoutez des personnes. **Ajouter aux clients** conserve les liens et l’historique. Une personne peut aussi rester indépendante. |
| Partager le suivi | Dans **Tâches**, attribuez une action à un membre, ajoutez une échéance et un client. Le filtre **Tous les statuts** permet de rouvrir une tâche terminée. |
| Garder une trace d’une réunion | Depuis une fiche, cliquez sur **Nouveau meeting**. Ajoutez un compte rendu Markdown, une transcription, des fichiers audio ou vidéo et des commentaires. Une réunion interne peut rester sans client. |
| Essayer le temps réel | Ouvrez les tâches dans deux fenêtres. Créez une tâche dans la première et terminez-la dans la seconde. Les listes se mettent à jour sans rechargement. Une modification concurrente préserve le brouillon. |
| Inviter un collègue | Cliquez sur votre nom puis **Équipe**. Un administrateur peut créer un lien personnel. Pour un collègue à distance, votre instance doit être accessible à son navigateur. |
| Donner une mission à un agent | Dans **Votre nom → Agents**, téléchargez le skill et créez un jeton dédié. **Autoriser l’écriture** est coché par défaut. Décochez cette option pour une consultation. Suivez le [guide d’installation](docs/agents.md). |

`Ctrl/Cmd + K` ouvre la recherche globale. `/` cherche dans la page, `N` crée une fiche, `Ctrl/Cmd + Entrée` valide le formulaire actif. Tapez `@` pour lier une fiche dans un texte. Les préférences sont dans **Votre nom → Compte**.

## Adapter le modèle à votre activité

Commencez par un besoin concret, par exemple « Chaque lundi, je veux voir les clients à rappeler et la date du dernier échange ». Le [guide des premières modifications](docs/premieres-modifications.md) propose des demandes à copier, des critères de vérification et un exemple de projet plus ambitieux.

L’application utilise Nuxt 4, Vue, Nuxt UI, Nitro, TypeScript, Zod et PostgreSQL. Il n’y a aucun compte préinstallé. L’interface et les agents appellent les mêmes routes [`/api/v1`](docs/openapi.json). Le [guide d’architecture](docs/architecture.md) suit une écriture du formulaire à la base et explique comment ajouter un champ. Le serveur distribue le skill lors du build. Les [copies installées vérifient les mises à jour](docs/agents.md#distribuer-une-évolution) lors de leur utilisation.

## Vérifier les changements

```sh
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

`pnpm check` vérifie le contrat OpenAPI, les types et les tests unitaires. Les tests de bout en bout utilisent Chromium, `unzip` et un PostgreSQL **local** autorisant la création de bases. `pnpm local` prépare cette configuration. Une autre instance locale peut être indiquée via `TEST_DATABASE_URL`.

La suite crée une base temporaire, vérifie la migration de données fictives, teste les parcours de deux utilisateurs et d’agents, les médias et la mise à jour du skill. Elle supprime uniquement sa base de test. [GitHub Actions](.github/workflows/check.yml) reprend ces contrôles à chaque envoi de code et pull request.

## En cas de blocage

| Symptôme | Premier contrôle |
| --- | --- |
| Docker ne répond pas | Démarrez Docker et vérifiez `docker compose version`. En cas d’épuisement des réseaux, consultez le [dépannage local](docs/premieres-modifications.md#dépannage-local). |
| Lien expiré ou origine refusée | Rouvrez l’adresse exacte indiquée par le terminal. Évitez d’alterner entre `localhost` et `127.0.0.1`. Recréez une invitation non utilisée avec la commande initiale. |
| Un port enregistré est occupé | Identifiez le programme qui l’utilise. Le [guide local](docs/premieres-modifications.md#dépannage-local) explique quels réglages garder cohérents. |
| Le temps réel ne marche plus après déploiement | Vérifiez le flux `/api/v1/events`, le proxy et la connexion PostgreSQL dédiée à `LISTEN`. Consultez la [checklist de déploiement](SECURITY.md#mettre-en-ligne). |

## Licence

Le projet est distribué sous [licence MIT](LICENSE). Conservez la notice et le texte de la licence dans les copies du logiciel.
