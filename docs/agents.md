# Brancher un agent

Le compte humain détermine à qui attribuer les actions. Chaque agent reçoit un jeton distinct. La console et le client en ligne de commande appellent le même service métier.

## Installation

1. Cliquer sur son nom, puis ouvrir l’onglet **Agents** des **Réglages du compte**. Télécharger le ZIP et copier les instructions pour l’agent. Elles vérifient son empreinte et installent `~/.agents/skills/ops-desk`. Utiliser un shell POSIX, Node 24 et `unzip`. Le fichier `origin.txt` de la copie installée contient l’adresse de cette instance.
2. Créer un jeton nommé. **Autoriser l’écriture** est coché par défaut. Pour donner un accès en lecture seule, décocher cette case avant la création. Le jeton apparaît une seule fois. Le transmettre au processus par le gestionnaire de secrets sous `OPS_DESK_TOKEN`. Ne pas le coller dans le chat, une ligne de commande, le dépôt ou le fichier d’origine.
3. Tester l’accès depuis le processus de l’agent.

```sh
api="$HOME/.agents/skills/ops-desk/scripts/api.mjs"
node "$api" GET /agent
node "$api" GET '/tasks?status=pending&limit=5'
```

Depuis le dépôt, le même script fonctionne avec `OPS_DESK_URL` défini sur votre origine. La mise à jour automatique nécessite une copie installée avec `origin.txt`. L’adresse de cette copie reste liée à une seule instance. Un agent distant doit pouvoir atteindre l’instance. L’adresse locale de votre poste désigne son propre environnement quand l’agent tourne ailleurs.

## Accès accordés

| Opération sous `/api/v1` | Portée nécessaire |
| --- | --- |
| `GET /agent`, `/members`, `/openapi.json`, `/agent/skill.zip` et `/events` | `read` |
| `GET /{collection}`, `/{collection}/{id}` et `/{collection}/{id}/activity` | `read` |
| `POST /{collection}` et `PATCH /{collection}/{id}` | `write` |
| `GET /search`, `/meetings/options`, `/meetings/{id}/comments`, `/inline/attachments/{id}` (original, `mode=metadata` ou `mode=media`) | `read` |
| `POST /organizations/{id}/client`, `/meetings/attachments`, `/meetings/{id}/comments` | `write` |
| `PATCH` ou `DELETE /meetings/{id}/comments/{commentId}` par l’auteur, `DELETE /meetings/{id}` | `write` |

Les collections disponibles sont `clients`, `contacts`, `organizations`, `tasks` et `meetings`. Un jeton d’écriture inclut la lecture. Le contrat exposé filtre les opérations selon les portées. Le serveur contrôle les appels même si le client connaît déjà l’URL. Un jeton expire après 90 jours et se révoque dans **Agents**.

Le compte personnel reste distinct. La connexion, l’activation et la déconnexion utilisent la session humaine ou le lien reçu. L’invitation d’un membre dans l’onglet **Équipe** est réservée à l’administrateur. La création et la révocation de ses propres jetons dans **Agents** exigent une session personnelle. Un agent ne peut ni déléguer ses droits ni inviter de nouveaux membres.

## Préparer et relire un meeting

Vérifier la date, l’organisation et les personnes réellement présentes en croisant la liste des membres, l’annuaire et les propos attribués. Signaler les identités ambiguës et réutiliser les UUID confirmés. Un client correspond à une organisation du portefeuille et garde le même identifiant lors de son ajout. Le lien d’un ancien meeting avec cette organisation reste valable après un changement d’employeur.

Le [guide du skill](../skills/ops-desk/references/operations.md#meetings-mentions-et-relecture) décrit les filtres, les envois multipart, les commentaires et la relecture. Le compte rendu accepte du Markdown, la transcription conserve les mots et les temps de la source. Une pièce est privée avant son rattachement au meeting ou au commentaire par le même acteur. Une fois rattachée, tous les membres et les agents en lecture de cette instance peuvent la consulter. Les fichiers non rattachés depuis 24 heures sont nettoyés au prochain dépôt. Vérifier les pièces avant de retirer un lien ou de supprimer un meeting.

## Modifier une fiche sans perdre une mise à jour

Relire la fiche, repérer `version`, puis n’envoyer que les champs modifiés avec cette version. Après un conflit 409, comparer la fiche actuelle au résultat attendu. Vérifier l’historique avant de répéter une création ou une modification dont le résultat est incertain. Le [guide opérationnel du skill](../skills/ops-desk/references/operations.md) donne les commandes.

Pour une intégration persistante, ouvrir `GET /api/v1/events` avec l’en-tête `Authorization: Bearer …` dans un client SSE. Sur `reset`, relire les projections suivies. Sur `invalidate`, examiner `resource`, `current` et `previous`. Ce flux transporte des identifiants. Il ne remplace pas l’historique et ne rejoue pas chaque modification après une coupure.

## Distribuer une évolution

Le build embarque les quatre fichiers déclarés dans `nuxt.config.ts` et attribue au ZIP une empreinte SHA-256. Après une évolution du skill, reconstruire et déployer la même version que l’API. Pour ajouter un fichier, adapter aussi la liste autorisée dans `scripts/update.mjs` du skill et le test de mise à jour. Une modification du format du ZIP peut nécessiter une nouvelle installation manuelle.

En développement, relancer `pnpm dev` après avoir édité les sources du skill. Le ZIP et son empreinte sont calculés au démarrage. Sur une instance hébergée, le serveur distribue la version du dernier build déployé.

La copie installée vérifie le ZIP au premier appel de `scripts/api.mjs`, puis au premier appel après quinze minutes. Il n’y a aucune tâche de fond. Un jeton de lecture suffit. `node "$api" update` force la vérification, même pendant ces quinze minutes. Pour désactiver les vérifications automatiques, configurer `OPS_DESK_AUTO_UPDATE=0`.

Le client vérifie l’origine, l’empreinte, la liste des fichiers et la syntaxe des scripts avant remplacement. Les scripts sont exécutables et l’instance qui fournit le ZIP doit être de confiance. Après remplacement, relire `SKILL.md` et les références concernées. Le prochain appel utilisera les nouveaux scripts. Un agent qui a déjà chargé les anciennes instructions en mémoire doit les relire. En cas d’échec de la mise à jour, la commande signale le problème et tente la requête métier avec la copie existante.

## Choix d’accès du template

Les mots de passe utilisent scrypt avec un sel aléatoire par compte, selon l’un des [profils de stockage documentés par OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Les liens d’activation et de récupération sont à usage unique et expirent, suivant les [principes de récupération de compte OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#url-tokens). Toute personne qui possède un lien encore valide peut l’utiliser. Réserver sa transmission au destinataire prévu. Les jetons et identifiants secrets de session sont aléatoires et seule leur empreinte est conservée en base.
