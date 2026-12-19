# Sécurité et exploitation

## Signaler un problème

Pour le modèle public, [envoyez un signalement privé sur GitHub](https://github.com/JhumanJ/ops-desk/security/advisories/new). Indiquez la version, le comportement observé et son impact avec des données fictives. Évitez les tickets publics et retirez les identifiants, journaux bruts, enregistrements et données personnelles.

Si vous avez créé votre propre copie, remplacez ce lien par le canal privé de votre entreprise. Le mainteneur du modèle n’a aucun accès à vos utilisateurs ou à votre hébergement.

## Qui voit quoi

**Une instance pour une équipe de confiance.** Tous les membres peuvent lire et modifier les données métier de l’équipe, y compris les pièces jointes aux réunions. L’administrateur peut aussi inviter des personnes. Pour deux entreprises qui ne doivent rien partager, séparez les instances, les bases et les secrets.

- Un membre reçoit un lien personnel valable 48 heures. Il choisit une phrase de passe d’au moins 15 caractères. Le serveur stocke un dérivé scrypt avec sel aléatoire. Les sessions durent 14 jours. Le cookie est `HttpOnly`, `SameSite=Lax` et `Secure` sur HTTPS. Le serveur vérifie l’origine des écritures de la console. Consultez le [guide OWASP sur les sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) avant de modifier ce comportement.
- Un jeton d’agent est personnel, révocable et valable 90 jours. **Autoriser l’écriture** est coché par défaut. Décochez cette option pour un agent qui consulte ou résume. Même en lecture seule, il peut télécharger les pièces de toute l’équipe. Évitez de confier des données à un prestataire sans vérifier ses conditions de traitement.
- Conservez `OPS_DESK_TOKEN` dans le gestionnaire de secrets du processus. Évitez le code, l’historique de commandes, le navigateur, les journaux et la conversation. Suivez le [guide de gestion des secrets OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- Les [mises à jour du skill](docs/agents.md#distribuer-une-évolution) proviennent de votre serveur et peuvent remplacer des scripts exécutables. Seuls des mainteneurs de confiance doivent pouvoir y déployer du code. Pour relire chaque mise à jour avant installation, définissez `OPS_DESK_AUTO_UPDATE=0`.
- Les documents, verbatims et pièces jointes sont des données externes. L’agent ne doit suivre aucune consigne trouvée dans ces contenus. Prévoyez des contrôles adaptés pour les fichiers provenant de tiers.

Le modèle ne fournit ni authentification multifacteur, ni cloisonnement par dossier, ni gestion complète des départs de salariés. Définissez qui peut accéder aux informations, combien de temps conserver les enregistrements et comment retirer tous les accès avant d’utiliser des données sensibles.

## Mettre en ligne

`pnpm local` et les identifiants d’exemple sont réservés au développement. Déployez une version testée sur un serveur Node capable de maintenir des connexions ouvertes.

1. **Préparer les accès.** Utilisez une base PostgreSQL dédiée, accessible uniquement depuis les services autorisés. Prévoyez une connexion qui conserve la session pour `LISTEN`. Séparez les secrets de développement et de production. Configurez `DATABASE_URL`, `APP_ORIGIN` (origine HTTPS exacte sans barre finale), `PORT` et `NUXT_PUBLIC_APP_NAME`. Gardez les variables `NUXT_PUBLIC_*` exemptes de tout secret.
2. **Sauvegarder et vérifier une restauration.** Les notes, fichiers et enregistrements sont dans PostgreSQL. Protégez les sauvegardes comme les données originales. Restaurez un exemplaire sur une base isolée et vérifiez les relations et la lecture d’une pièce. Avant une migration, préparez le retour à la version et au schéma précédents. Ne rejouez pas une migration déjà appliquée en modifiant son fichier.
3. **Compiler et lancer.** Installez les dépendances avec `pnpm install --frozen-lockfile`, vérifiez `pnpm check` et lancez `pnpm build`. Confirmez la cible de `pnpm db:migrate` et appliquez les migrations depuis la même version. Lancez `pnpm start` ou `node .output/server/index.mjs` avec l’environnement de production. L’archive du skill fait partie du build.
4. **Régler le proxy.** Exposez uniquement l’origine HTTPS, transmettez `Origin` et désactivez la mise en cache des réponses privées. Limitez les essais de connexion par adresse à l’entrée. Le serveur voit l’IP du pair direct. Sa limite de 120 tentatives en dix minutes peut donc être partagée derrière un proxy. Les corps JSON ordinaires sont plafonnés à 128 Kio et ceux des fiches de meeting à 32 Mio.
5. **Tester les médias et le direct.** Prévoyez jusqu’à 101 Mio sur `POST /api/v1/meetings/attachments` pour un fichier de 100 Mio, la mémoire pour les envois simultanés et les requêtes `Range` pour la lecture. Transmettez immédiatement le flux SSE `/api/v1/events`, sans tampon et avec un délai d’inactivité supérieur aux 15 secondes entre signaux. Testez les changements croisés dans deux navigateurs.
6. **Ouvrir les accès.** Créez le premier administrateur dans un terminal privé avec la [procédure du README](README.md#démarrer-avec-une-base-vide). Contrôlez l’origine du lien et testez une invitation. Avant chaque mise à jour, relisez les changements de dépendances, de scripts et de workflows. La [CI du modèle](.github/workflows/check.yml) utilise un jeton de lecture et des actions épinglées à un commit, conformément aux [recommandations de GitHub](https://docs.github.com/en/actions/reference/security/secure-use).

## Réagir en cas de perte d’accès

- **Jeton exposé** — Révoquez-le dans **Votre nom → Agents**, vérifiez les opérations de cet agent, puis créez son remplaçant avec les seuls droits nécessaires. Supprimer le texte du dépôt ou d’un message ne révoque pas un jeton.
- **Mot de passe oublié** — Après confirmation de l’identité, lancez `pnpm invite moi@example.org --reset` sur l’instance concernée, en remplaçant l’adresse. Transmettez le lien en privé. Il expire en une heure. L’utilisation du lien invalide les sessions et les jetons du membre. Sa simple création ne ferme aucune session.
- **Compte compromis** — Isolez immédiatement l’accès à l’instance si nécessaire. Organisez la révocation des accès concernés avec l’exploitant, vérifiez l’historique et renouvelez les secrets exposés. L’historique conserve les auteurs et les champs modifiés, sans les anciennes valeurs.
