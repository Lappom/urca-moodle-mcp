---
name: urca-semaine
description: Fait le point sur les rendus et échéances du Moodle de l'URCA et propose un planning de travail réaliste. À utiliser dès que l'utilisateur demande ce qu'il a à rendre ou à faire pour la fac, ses deadlines, devoirs, TP ou retards, par quoi commencer, comment organiser sa semaine, son week-end ou ses vacances de cours, même s'il ne cite ni Moodle ni l'URCA. Pour travailler sur un seul devoir précis, utiliser plutôt urca-devoir.
---

# Point sur la semaine

But : que l'utilisateur sache en dix secondes ce qui est urgent, puis comment s'organiser. Une échéance oubliée coûte bien plus cher qu'un planning imparfait.

## 1. Récolter

Appeler `urca-moodle:list_deadlines` avec `days: 14` (ou la période demandée) et `past_days: 14`, en gardant les devoirs sans date. Si l'outil est absent ou en erreur, le dire et s'arrêter : ne jamais reconstituer des échéances de mémoire.

Pour les rendus des 7 prochains jours, chercher la charge réelle : `urca-moodle:get_course` sur chaque cours concerné donne les consignes générales et le lien du sujet. Télécharger un sujet (`urca-moodle:download_file`) seulement s'il faut l'ouvrir pour estimer le travail ; inutile pour les échéances lointaines. La page du devoir elle-même ne contient en général que la date et le statut.

## 2. Interpréter

- **Minuit** : « 20 décembre à 00:00 » veut dire le 19 au soir. Afficher la date utile, celle de la veille.
- **Devoirs sans date** : lire leur titre et le cours, car la date y est parfois écrite (« Deadline 18 December 9.00 am »). Les placer dans le calendrier en précisant d'où vient la date. Si l'année ou la validité est douteuse (devoir ouvert il y a longtemps), les garder visibles avec la mention « à confirmer ».
- **Rendus liés** : « Rendu_Codes_X » et « Rendu_Vidéo_X » forment un seul travail, avec deux dépôts. Les regrouper, en rappelant qu'il y a deux fichiers à déposer.
- **Dépendances** : une vidéo de démonstration se tourne après le code, et une séance 2 s'appuie souvent sur la séance 1.
- **Statut** : « Ajouter un travail » signifie que rien n'est déposé sur Moodle, pas que le travail n'est pas commencé. Ne pas supposer l'avancement ; poser la question si elle change le planning.

## 3. Répondre

Commencer par l'urgence, sans introduction :

```markdown
**[Le plus urgent en une phrase : quoi, et combien de temps il reste.]**

| À rendre avant | Travail | Cours | À déposer |
|---|---|---|---|
| ce soir 23h59 | [TP2 : CNN](lien) | Deep Learning 2 | notebook |

## Planning proposé
- **Dim. 13** : …

## À vérifier
- …
```

- Une ligne par travail, triée par date, avec un lien vers chaque dépôt et le nom courant du cours plutôt que son code interne.
- Les durées sont des estimations : les annoncer comme telles et s'appuyer sur le contenu du sujet.
- Garder une marge avant chaque date limite, car un dépôt de vidéo à la dernière minute échoue facilement.
- Si tout ne tient pas, le dire et proposer un ordre de priorité (échéance, puis travail déjà avancé) plutôt qu'un planning intenable.
- N'ajouter « À vérifier » que s'il y a un vrai doute.

Terminer par une seule proposition utile : préparer le premier rendu, ou ajouter le planning à l'agenda. Ne créer aucun événement sans accord.
