# urca-moodle-mcp

Serveur [MCP](https://modelcontextprotocol.io) local qui permet à un assistant IA de consulter le Moodle de l'Université de Reims Champagne-Ardenne (`cours.univ-reims.fr`) avec ton compte. **Lecture seule.** Projet personnel, non affilié à l'université.

## Outils

| Outil | Rôle |
|---|---|
| `list_courses` | Cours suivis et progression |
| `get_course` | Sections, consignes et activités d'un cours |
| `find_activity` | Recherche par nom dans tous les cours |
| `list_deadlines` | Échéances, minuit expliqué, devoirs sans date compris |
| `get_grades` | Notes, globales ou par cours |
| `list_notifications` | Dernières notifications |
| `read_page` | Lit une page (devoir, forum, dossier…) en Markdown |
| `download_file` | Télécharge un fichier de cours |

## Installation

Node.js 20 ou plus récent.

```sh
npm ci
npm run build
npm run setup   # demande l'identifiant et le mot de passe, teste, puis enregistre
```

Claude Code :

```sh
claude mcp add -s user urca-moodle -- node /chemin/absolu/urca-moodle-mcp/dist/index.js
```

Autres clients : commande `node`, argument `/chemin/absolu/urca-moodle-mcp/dist/index.js`.

Les fichiers vont dans `~/Downloads/URCA` ; la variable `URCA_MOODLE_DIR` permet de changer de dossier.

## Skills

Le MCP donne l'accès à Moodle ; les skills (dossier `skills/`) expliquent comment bien s'en servir.

| Skill | Rôle |
|---|---|
| `urca-semaine` | Échéances, pièges de dates et planning |
| `urca-devoir` | Retrouve le sujet et les consignes, guide le travail, vérifie avant dépôt |
| `urca-revision` | Fiches, entraînement et interrogation à partir des supports du cours |

Claude Code : copier ou lier chaque dossier dans `~/.claude/skills/`. Chaque skill a un cas de test dans `evals/`.

## Fonctionnement et sécurité

- L'API mobile de Moodle est désactivée sur ce site. Le serveur se connecte donc par le CAS, garde la session en mémoire et utilise les fonctions AJAX internes du site, ou lit les pages HTML.
- Les identifiants sont dans le coffre du système (Gestionnaire d'identifiants sous Windows), jamais dans un fichier du projet. `npm run logout` les supprime.
- Les requêtes ne partent que vers `cours.univ-reims.fr` et `cas.univ-reims.fr`.
- Les liens d'action (`sesskey`) et les tentatives de test sont refusés.
- Si le CAS refuse le mot de passe, le serveur ne réessaie pas, pour ne pas bloquer le compte.
- Les contenus consultés sont transmis à l'assistant IA utilisé.

## Commandes

`npm run check` teste la connexion, `npm test` lance les tests hors ligne.
