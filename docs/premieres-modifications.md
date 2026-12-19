# Faire évoluer votre application avec un agent

Partez d’une tâche que vous avez faite cette semaine. Expliquez qui la fait, à quel moment, quelle information manque et comment vous reconnaîtrez le bon résultat. Utilisez des exemples fictifs. L’agent trouve les conventions du projet dans [AGENTS.md](../AGENTS.md).

## 1. Prendre en main votre copie

Le nom visible se règle avec `NUXT_PUBLIC_APP_NAME` dans votre configuration privée. L’icône du navigateur se trouve dans [public/icon.svg](../public/icon.svg). Vous pouvez d’abord demander un changement facile à vérifier.

> Je veux appeler mon outil « Atelier ». Explique-moi comment changer uniquement le nom affiché. Préserve mon fichier de configuration et ne montre aucune valeur privée. Vérifie le titre de l’onglet et le nom dans la barre latérale. Garde le nom technique du skill pour que les installations existantes fonctionnent encore.

Relancez le serveur après un changement de configuration. Ne changez ni l’adresse du serveur, ni les identifiants de base de données pour renommer l’application.

## 2. Ajouter un champ utile

> Je veux classer mes clients par secteur d’activité et filtrer la liste. Par exemple, « Atelier Boréal » est dans le secteur « Industrie ». Le champ reste facultatif, y compris pour les clients existants. Je dois pouvoir le vider. Mon agent doit pouvoir faire la même chose par l’API. Lis AGENTS.md, applique le changement sur ma copie de développement, mets à jour le skill et teste avec des données fictives. Donne-moi ensuite les trois étapes pour vérifier le résultat moi-même.

Vérifiez le résultat avec un client sans secteur et un client du secteur « Industrie ». Ouvrez la liste filtrée dans une deuxième fenêtre. Effacez le secteur depuis la première. Le client disparaît de la liste filtrée et reste dans la liste complète. Le [guide d’architecture](architecture.md) explique ce changement fichier par fichier.

## 3. Introduire un processus métier

> Le lundi, je veux savoir quels devis relancer. Aujourd’hui un devis peut être en préparation, envoyé, accepté ou refusé. Il appartient à un client et possède une échéance. Avant de coder, demande-moi ce qui fait qu’un devis est en retard. Propose une première version avec une liste et des filtres. Garde l’envoi d’e-mails et la facturation hors de cette étape. Prévois que deux collègues puissent travailler en même temps et qu’un agent puisse lister les relances en lecture seule.

Testez un devis avec échéance passée, un autre qui arrive à échéance demain et un devis déjà accepté. Comparez les résultats avec les règles choisies. Les modules de devis et de facturation sont des exemples d’extension.

## À chaque livraison

- Demandez à l’agent une démonstration du parcours, une vérification des droits et le résultat des [tests](../README.md#vérifier-les-changements).
- Faites relire les changements qui touchent aux accès, aux sauvegardes et aux suppressions. Conservez une version qui fonctionne dans votre propre dépôt.
- Une fois prêt à partager, suivez le [guide de mise en ligne](../SECURITY.md#mettre-en-ligne). Copier ce modèle ne publie aucune instance. Les futures modifications du dépôt d’origine ne s’installent pas automatiquement dans votre code. Le [skill installé](agents.md#distribuer-une-évolution) se met à jour depuis votre propre serveur.

## Dépannage local

- **Outils manquants** — Vérifiez `node -v`, `pnpm -v` et `docker compose version`. La [version Node du projet](../.nvmrc) et `pnpm@10.28.1` correspondent à celles de la CI. Pour installer pnpm avec Node déjà présent, utilisez `npm install -g pnpm@10.28.1`.
- **Port occupé après un premier démarrage** — Arrêtez votre serveur et sa base avec `Ctrl+C` puis `docker compose stop`. Choisissez un port libre et changez ensemble `PORT` et `APP_ORIGIN`. Pour la base locale, gardez le même port dans `DESK_DB_PORT`, `DATABASE_URL` et `TEST_DATABASE_URL`. Conservez le mot de passe et `COMPOSE_PROJECT_NAME`, qui identifie votre volume. Relancez `pnpm local`. Les liens d’invitation contiennent l’adresse du serveur.
- **Docker affiche “all predefined address pools have been fully subnetted”** — Les réseaux réservés à Docker sont épuisés. Vérifiez vos projets avec `docker network ls` et libérez uniquement les réseaux inutilisés que vous reconnaissez, ou utilisez votre propre PostgreSQL comme décrit dans le [README](../README.md#démarrer-avec-une-base-vide). Sur un poste de développement isolé, le réglage temporaire ci-dessous utilise le pont par défaut. [Ce réseau est partagé avec d’autres conteneurs](https://docs.docker.com/engine/network/drivers/bridge/). Réservez cette solution aux conteneurs de confiance et au mot de passe généré par `pnpm local`.

Pour ce dernier cas uniquement, créez un fichier local `compose.override.yml` à côté de [compose.yml](../compose.yml) et relancez `pnpm local`. Ce fichier est ignoré par Git.

```yaml
services:
  database:
    network_mode: bridge
```

Évitez de supprimer le volume de la base pour résoudre une erreur de lancement. Si le besoin change ou qu’une mise à jour échoue, commencez par conserver vos données et le message d’erreur expurgé de toute valeur privée.
