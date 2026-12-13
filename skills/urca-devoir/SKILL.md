---
name: urca-devoir
description: Prépare un devoir, TP, projet, dossier ou exposé du Moodle de l'URCA, en retrouvant le sujet et les consignes de rendu dispersés dans le cours, puis en accompagnant le travail jusqu'à la vérification avant dépôt. À utiliser dès que l'utilisateur veut comprendre, commencer, avancer, relire ou vérifier un rendu de cours précis (« aide-moi pour le TP2 », « c'est quoi la consigne », « est-ce que mon notebook est bon à rendre »), même sans citer Moodle.
---

# Préparer un devoir

But : que le rendu corresponde exactement à ce qui est demandé et que l'utilisateur sache l'expliquer. La plupart des points perdus bêtement viennent d'une consigne jamais lue, car elle n'est pas sur la page du devoir.

## 1. Trouver toutes les consignes

1. Identifier le devoir avec `urca-moodle:list_deadlines` ou `urca-moodle:find_activity` (`type: "assign"`). Si plusieurs correspondent (« TP2 » existe dans plusieurs cours), prendre celui dont l'échéance approche en l'annonçant, ou demander si le doute persiste.
2. Lire la page du devoir avec `urca-moodle:read_page` : date, statut, éventuels fichiers joints.
3. Ouvrir le cours avec `urca-moodle:get_course` et y relever :
   - le **sujet**, souvent dans une autre section, sous un nom proche (« Rendu_Codes_séance1 » → « Sujet_séance_1 ») ;
   - les **consignes générales** dans les textes de section (« Format des rendus »…), valables pour tous les rendus du cours ;
   - la **grille de notation**, le cadrage, les données et les règles sur l'IA, s'il y en a.
4. Télécharger le sujet et les documents utiles avec `urca-moodle:download_file`, en donnant le nom du cours dans `folder`, puis les lire en entier. Les formules, schémas et tableaux passent mal en texte brut : regarder les pages du PDF quand elles en contiennent.
5. Si le sujet manque, regarder le forum d'annonces, puis demander à l'utilisateur. Ne pas inventer une consigne plausible.

Vérifier que le sujet correspond bien au devoir (cours, numéro, thème). Les cours sont réutilisés d'une année à l'autre et un vieux fichier peut rester en ligne.

## 2. Présenter la feuille de route

```markdown
**[Devoir] · [cours] · à rendre avant [date utile]**

[Ce qu'il faut produire, en deux phrases.]

## À déposer
- [ ] [fichier, format, lieu de dépôt]

## Étapes
1. [Partie du sujet] : [résultat attendu] (p. X)

## Contraintes faciles à oublier
- [exigence] (source : sujet p. X / section « … »)
```

Citer la source de chaque exigence permet de la vérifier, et distingue ce que demande l'enseignant de ce qui est un conseil. Une échéance à 00:00 signifie la veille au soir.

## 3. Accompagner le travail

Partir de ce que l'utilisateur a déjà fait ; s'il a des fichiers, les lire avant de proposer quoi que ce soit.

Par défaut, aider comme un bon tuteur : expliquer la notion, proposer une structure, débloquer une étape, trouver un bug, relire. Le travail est noté et l'utilisateur devra souvent le défendre à l'oral ou en vidéo, donc un rendu qu'il ne comprend pas le dessert.

Les règles du cours passent avant cette habitude. Si une charte IA existe, l'appliquer et en signaler l'essentiel en une phrase : celle du cours d'anglais, par exemple, interdit de rendre un texte généré comme le sien et demande de mentionner l'usage de l'IA. Sans règle trouvée, aider normalement et préciser qu'aucune n'a été trouvée. Ne jamais inventer un résultat d'expérience, une mesure ou une source : ils doivent venir d'une exécution ou d'un document réel.

## 4. Vérifier avant dépôt

Reprendre la liste « À déposer » et les contraintes une par une sur les fichiers réels : présent, absent, ou impossible à vérifier. Pour un notebook, contrôler qu'il s'exécute de haut en bas sur un noyau neuf et que les observations demandées sont écrites. Contrôler aussi le format, le nom et la taille des fichiers.

Présenter d'abord ce qui bloque, ensuite ce qui peut être amélioré. Le MCP est en lecture seule : donner le lien de dépôt, et rappeler de vérifier que le statut passe bien à « Remis pour évaluation ». Relire ensuite la page avec `urca-moodle:read_page` si l'utilisateur le demande.
