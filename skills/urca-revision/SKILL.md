---
name: urca-revision
description: Transforme les supports de cours du Moodle de l'URCA en fiche de révision, questions d'entraînement ou quiz interactif, en restant fidèle aux documents de l'enseignant. À utiliser dès que l'utilisateur veut réviser, préparer un examen, partiel, oral ou TOEIC, faire une fiche, résumer ou comprendre un cours ou un chapitre de la fac, ou être interrogé dessus, même sans citer Moodle.
---

# Réviser un cours

But : faire retenir ce que l'enseignant attend. Une fiche générale sur le sujet ne suffit pas : notations, périmètre et exemples doivent venir du cours.

## 1. Réunir les supports

1. Trouver le cours avec `urca-moodle:list_courses`, puis son plan avec `urca-moodle:get_course`. Relever les textes de section et toute information sur l'examen (modalités, grille, annales, annonces).
2. Retenir les supports utiles au chapitre demandé : cours, sujets de TP et corrections. Pour un dossier, lister son contenu avec `urca-moodle:read_page`.
3. Télécharger avec `urca-moodle:download_file`, en donnant le nom du cours dans `folder`, puis lire. Réutiliser les fichiers déjà présents plutôt que de les télécharger à nouveau, car l'outil crée une copie numérotée.

Si le cours compte beaucoup de documents et que la demande est vague, annoncer le périmètre choisi et commencer par lui au lieu de tout télécharger.

Beaucoup de cours ne contiennent que des sujets de TP, le cours magistral étant donné ailleurs. Dans ce cas, le dire, réviser à partir des TP, et demander à l'utilisateur ses notes ou diapositives. Signaler aussi les fichiers illisibles : un trou annoncé vaut mieux qu'une fiche faussement complète.

## 2. Choisir la forme

Suivre la demande. Si elle est ouverte (« aide-moi à réviser »), donner une fiche courte puis proposer de passer aux questions, car se tester fait mieux retenir que relire.

**Fiche** : une à deux pages par chapitre.

```markdown
# [Chapitre] · [cours]
## L'essentiel
[3 à 5 idées]
## Définitions et formules
[notation du cours, sens de chaque symbole] (document, p. X)
## Méthodes
[étapes pour chaque type d'exercice vu en TD ou TP]
## Pièges
## Teste-toi
[5 questions, réponses à la fin]
```

**Entraînement** : des questions du type de celles des TP et annales, de difficulté croissante, avec corrigé détaillé séparé des énoncés.

**Interrogation** : une seule question à la fois, puis attendre la réponse. Dire ce qui est juste, corriger l'erreur précise, et revenir plus tard sur les points ratés. Donner la réponse dans le même message que la question supprime tout l'intérêt de l'exercice.

## 3. Rester fidèle

- Citer le document et la page pour les définitions, formules et méthodes.
- Marquer « hors cours » tout complément ajouté pour éclairer.
- Si un support semble contenir une erreur, la signaler avec sa justification au lieu de la corriger en silence.
- Regarder les pages du PDF qui contiennent formules ou schémas : l'extraction en texte les déforme.

Enregistrer une longue fiche dans un fichier, à côté des supports, et donner son chemin. Ne pas aider à répondre à une évaluation notée en cours ; les tests Moodle se font par l'utilisateur dans son navigateur.
