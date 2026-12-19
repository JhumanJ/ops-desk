# Utiliser l’API

Le script ajoute `/api/v1`. L’installation conserve l’adresse du serveur dans `origin.txt`. Tester d’abord `GET /agent` et vérifier le propriétaire. Un 401 indique un accès absent, expiré ou révoqué. Sur 403, respecter les portées du jeton. Pour créer un jeton, l’utilisateur clique sur son nom et ouvre l’onglet **Agents** des **Réglages du compte**. Passer le secret au processus via `OPS_DESK_TOKEN`. Une installation requiert Node 24 et unzip pour recevoir les mises à jour.

## Rechercher

```sh
api="$HOME/.agents/skills/ops-desk/scripts/api.mjs"
node "$api" GET '/clients?q=Studio%20Exemple'
node "$api" GET '/contacts?q=contact%40example.org'
node "$api" GET "/tasks?client_id=$client&limit=50&offset=0"
node "$api" GET "/tasks/$task/activity"
```

Les variables `client` et `task` désignent les UUID trouvés. `status=pending` regroupe `open` et `in_progress`. Sans filtre de statut, les éléments archivés ou terminés sont inclus. Avec `contact_id` ou `assignee_id`, utiliser respectivement une fiche contact ou un membre.

## Écrire après vérification

Exemples pour une création demandée et une clôture confirmée. Remplacer la version par celle de la dernière lecture.

```sh
printf '%s' '{"title":"Préparer la présentation","status":"open"}' | node "$api" POST /tasks --json -
node "$api" GET "/tasks/$task"
printf '%s' '{"version":1,"status":"done"}' | node "$api" PATCH "/tasks/$task" --json -
node "$api" GET "/tasks/$task/activity"
```

Les personnes, organisations et clients se créent avec `name`. Une personne accepte `organization_id` ou, pour une organisation cliente, `client_id`. Sur une tâche, utiliser `client_id` et `contact_id`. Une tâche peut nommer un interlocuteur d’une autre entreprise. Ne rattacher que les fiches pertinentes. Pour retirer une date ou une relation, passer `null`. Pour archiver un client ou un contact, utiliser `status: archived`. Un 422 signifie que les champs ou les liens sont à corriger.

## Annuaire

Chercher une organisation parmi tous les résultats de `GET /organizations?q=…`. Le filtre `is_client=false` limite la liste aux organisations hors portefeuille. Regrouper les e-mails et les téléphones dans `email`, `secondary_emails`, `phone` et `secondary_phones`. Les listes secondaires sont des tableaux de chaînes. Rechercher aussi sur ces valeurs pour éviter les doublons. Les notes acceptent le Markdown.

## Meetings, mentions et relecture

`GET /meetings/options` donne les UUID possibles. Les filtres `from` et `to` sont inclusifs (AAAA-MM-JJ). Les types sont `meeting`, `call`, `update` et `other`. Utiliser `occurred_on` et `start_time` (HH:MM à Paris) seulement quand ils sont connus. Filtrer avec `organization_id`, `client_id`, `contact_id`, `participant_id` ou `task_id`. Vérifier la date et les rattachements avant d’écrire. Les organisations clientes et non clientes se lient par `organization_ids`. Au changement d’entreprise, les réunions passées conservent leur rattachement.

Exemples pour une opération autorisée. Remplacer les variables par les identifiants vérifiés et utiliser un fichier local privé pour les données sensibles.

```sh
node "$api" GET "/contacts?organization_id=$org"
node "$api" GET /members
node "$api" GET "/meetings?organization_id=$org&from=2027-01-01&to=2027-01-31"
node "$api" POST /meetings/attachments --file entretien.wav
node "$api" POST /meetings/attachments --file entretien.srt
printf '{"title":"Entretien","notes":"## Décision\\nRelire le devis","contact_ids":["%s"],"participant_ids":["%s"],"task_ids":["%s"],"attachment_ids":["%s","%s"]}' "$person" "$member" "$task" "$audio" "$srt" | node "$api" POST /meetings --json -
node "$api" GET "/meetings/$meeting"
node "$api" GET "/inline/attachments/$audio?mode=metadata"
node "$api" GET "/inline/attachments/$audio" > copie-entretien.wav
node "$api" GET "/meetings/$meeting/comments"
printf '{"body":"À relire avec [@Contact](/contacts/%s)."}' "$person" | node "$api" POST "/meetings/$meeting/comments" --json -
```

Chaque envoi de fichier (100 Mio maximum) renvoie un `id`, à rattacher au meeting ou au commentaire via `attachment_ids` avec le même jeton. Télécharger seulement les pièces utiles. `?mode=media` permet de lire des plages HTTP audio et vidéo. Pour une transcription jointe, préférer SRT ou WebVTT, ou un fichier TXT ou JSON à segments dont le nom contient « transcript ». Utiliser le même nom de base que le média correspondant. Dans l’interface, ouvrir la transcription, choisir le bon enregistrement, rechercher un passage, puis utiliser le repère s’il existe. Vérifier le texte original en cas de doute. Ne pas déduire une présence d’une personne seulement citée.

`PATCH /meetings/{id}` demande la version et les changements. Chaque tableau envoyé remplace son ensemble. Conserver les identifiants à garder, notamment ceux des pièces qui seront supprimées si on les omet d’un tableau envoyé. Un champ absent reste intact. Pour les mentions, reprendre le libellé et le chemin réel de la fiche dans `[@Nom](/contacts/UUID)`.

Pour répondre à un commentaire, envoyer `body` et `parent_id` du commentaire racine. Seul l’auteur peut modifier son commentaire via `PATCH /meetings/{id}/comments/{commentId}` avec `version` et `body`. Une suppression demandée utilise `DELETE` sur la fiche du meeting ou du commentaire avec `--json` et sa version courante. Elle est définitive, pièces comprises. Un commentaire avec réponses ne peut pas être supprimé directement.

## Mises à jour

La copie installée avec `origin.txt` vérifie le ZIP de son origine lors du premier appel, puis au premier appel après quinze minutes. Un jeton de lecture suffit. `node scripts/api.mjs update` force la vérification. Pour désactiver la vérification automatique, fixer `OPS_DESK_AUTO_UPDATE=0`. Une mise à jour modifie aussi les scripts exécutables. N’installer que depuis une instance de confiance. Relire le skill quand il change. Le prochain appel utilisera la nouvelle version.
