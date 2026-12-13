# urca-moodle-mcp

Connecte ton assistant IA (Claude, Codex…) au Moodle de l'Université de Reims Champagne-Ardenne, [cours.univ-reims.fr](https://cours.univ-reims.fr). Tu peux ensuite lui demander :

- « Qu'est-ce que je dois rendre cette semaine, et je commence par quoi ? »
- « Explique-moi ce qui est demandé pour le TP2. »
- « Télécharge les sujets de TP de Systèmes d'exploitation. »
- « Interroge-moi sur le dernier chapitre. »

Le serveur tourne sur ton ordinateur et fonctionne en **lecture seule** : il ne peut ni déposer un devoir, ni poster un message, ni répondre à un test.

> Projet étudiant indépendant, non affilié à l'URCA. Vérifie que la charte informatique de l'université et les règles de tes cours autorisent ton usage.

## Installation

Il te faut un compte URCA, [Node.js](https://nodejs.org) 20 ou plus récent et [Git](https://git-scm.com).

### 1. Récupérer le projet

Ouvre un terminal dans un dossier que tu ne déplaceras pas, puis :

```sh
git clone https://github.com/Lappom/urca-moodle-mcp.git
cd urca-moodle-mcp
npm ci
npm run build
```

### 2. Enregistrer ton compte

```sh
npm run setup
```

Saisis l'identifiant et le mot de passe que tu utilises sur la page de connexion de l'université. **Rien ne s'affiche pendant que tu tapes le mot de passe, c'est normal.**

Le programme teste la connexion, puis enregistre tes identifiants dans le coffre de ton système. Tu dois voir « Connexion réussie ».

> Ne donne jamais ton mot de passe à l'assistant dans une conversation : cette commande est le seul endroit où le saisir.

### 3. Brancher ton assistant

Remplace `/chemin/vers` par l'emplacement réel du projet. Sous Windows, écris-le avec des `/`, par exemple `C:/Users/toi/urca-moodle-mcp/dist/index.js`.

**Claude Code**

```sh
claude mcp add -s user urca-moodle -- node "/chemin/vers/urca-moodle-mcp/dist/index.js"
```

**Claude Desktop** : Paramètres → Développeur → Modifier la configuration, puis ajoute dans le fichier :

```json
{
  "mcpServers": {
    "urca-moodle": {
      "command": "node",
      "args": ["/chemin/vers/urca-moodle-mcp/dist/index.js"]
    }
  }
}
```

Si `mcpServers` existe déjà, ajoute seulement le bloc `urca-moodle` à l'intérieur.

**Codex**

```sh
codex mcp add urca-moodle -- node "/chemin/vers/urca-moodle-mcp/dist/index.js"
```

**Autre client MCP** : serveur local (stdio), commande `node`, avec le chemin de `dist/index.js` en argument.

### 4. Vérifier

Redémarre ton assistant, ouvre une nouvelle conversation et demande : « Liste mes cours sur Moodle ».

## Ajouter les skills (facultatif)

Le MCP donne l'accès à Moodle. Les skills expliquent à l'assistant comment bien s'en servir.

| Skill | Rôle |
|---|---|
| `urca-semaine` | Fait le point sur les échéances et propose un planning |
| `urca-devoir` | Retrouve le sujet et les consignes, guide le travail, vérifie avant dépôt |
| `urca-revision` | Fait des fiches ou t'interroge à partir des supports du cours |

**Claude Code**, depuis le dossier du projet :

```sh
# macOS, Linux ou Git Bash
mkdir -p ~/.claude/skills && cp -r skills/* ~/.claude/skills/
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse -Force skills\* "$HOME\.claude\skills\"
```

**Claude Desktop** : télécharge les fichiers `.skill` de la [dernière version](https://github.com/Lappom/urca-moodle-mcp/releases/latest), puis importe-les dans les réglages des skills.

## Outils disponibles

| Outil | Rôle |
|---|---|
| `list_courses` | Cours suivis et progression |
| `get_course` | Sections, consignes et activités d'un cours |
| `find_activity` | Recherche par nom dans tous les cours |
| `list_deadlines` | Échéances, y compris les devoirs sans date dans Moodle |
| `get_grades` | Notes, globales ou par cours |
| `list_notifications` | Dernières notifications |
| `read_page` | Lit une page (devoir, forum, dossier…) |
| `download_file` | Télécharge un fichier dans `Téléchargements/URCA` |

Pour changer de dossier de téléchargement, définis la variable d'environnement `URCA_MOODLE_DIR`.

## En cas de problème

| Problème | Solution |
|---|---|
| « Aucun identifiant enregistré » | Lance `npm run setup` |
| « Le CAS a refusé l'identifiant ou le mot de passe » | Relance `npm run setup`, puis redémarre l'assistant |
| « Le CAS demande une étape supplémentaire » | Connecte-toi une fois dans ton navigateur. La double authentification n'est pas prise en charge |
| L'assistant ne voit pas le serveur | Vérifie le chemin de `dist/index.js` et redémarre complètement l'application |
| Doute sur la connexion | Lance `npm run check` |
| Erreur de coffre sous Linux | Installe et déverrouille un service compatible Secret Service, comme GNOME Keyring |

**Mettre à jour** : `git pull`, `npm ci`, `npm run build`, puis redémarre l'assistant. Recopie aussi les skills si tu les utilises.

**Désinstaller** : `npm run logout` efface tes identifiants. Retire ensuite le serveur de ton assistant et supprime le dossier.

## Sécurité et vie privée

- **Mot de passe** : il est gardé dans le Gestionnaire d'identifiants (Windows), le Trousseau (macOS) ou Secret Service (Linux), jamais dans un fichier du projet. Il n'est envoyé qu'au serveur de connexion de l'université.
- **Réseau** : le serveur ne contacte que `cours.univ-reims.fr` et `cas.univ-reims.fr`. Il n'y a aucune statistique d'usage.
- **Assistant IA** : ce que l'assistant consulte (cours, notes, notifications) est transmis au fournisseur de l'IA que tu utilises.
- **Lecture seule** : les liens qui déclenchent une action et les tentatives de test sont refusés. Comme dans un navigateur, Moodle enregistre les pages consultées.
- **Compte protégé** : si le mot de passe est refusé, le serveur ne réessaie pas, pour éviter un blocage.

## Comment ça marche

L'API mobile de Moodle est désactivée sur ce site. Le serveur se connecte donc par le CAS, garde la session en mémoire, puis utilise les fonctions internes du site ou lit ses pages. Une mise à jour de Moodle peut casser un outil : dans ce cas, [ouvre un ticket](https://github.com/Lappom/urca-moodle-mcp/issues), sans y mettre d'informations personnelles.

`npm test` lance les tests, sans connexion à Moodle.

## Licence

[MIT](LICENSE)
