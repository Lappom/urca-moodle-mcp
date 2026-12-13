import assert from "node:assert/strict";
import { test } from "node:test";
import * as cheerio from "cheerio";
import { readableUrl, safeFileName } from "../dist/guards.js";
import { toMarkdown } from "../dist/markdown.js";
import { HttpClient } from "../dist/http.js";

test("refuse les hôtes externes et les liens d'action", async () => {
  for (const bad of [
    "https://evil.example/", "//evil.example/x", "http://cours.univ-reims.fr/", "/login/logout.php",
    "/course/togglecompletion.php?id=1&sesskey=abc", "/mod/quiz/attempt.php?attempt=1", "/mod/quiz/%61ttempt.php?attempt=1",
  ]) assert.throws(() => readableUrl(bad), undefined, bad);
  assert.equal(readableUrl("/mod/assign/view.php?id=1").href, "https://cours.univ-reims.fr/mod/assign/view.php?id=1");
  await assert.rejects(new HttpClient().request("https://evil.example/"), /externe/);
});

test("nettoie les noms de fichiers", () => {
  assert.equal(safeFileName("../../x"), "_.._x");
  assert.equal(safeFileName(".."), "fichier");
  assert.equal(safeFileName("CON.txt"), "_CON.txt");
  assert.equal(safeFileName("Cours 1: intro?.pdf"), "Cours 1_ intro_.pdf");
});

test("convertit le HTML en Markdown", () => {
  const $ = cheerio.load('<main><h2>Titre</h2><p>Un <b>mot</b> <a href="/a">lien</a> <a href="javascript:x()">js</a></p><table><tr><th>A</th><td>1</td></tr></table><script>x</script></main>');
  const md = toMarkdown($, $("main"), new URL("https://cours.univ-reims.fr/"));
  assert.match(md, /^## Titre\n\nUn \*\*mot\*\* \[lien\]\(https:\/\/cours\.univ-reims\.fr\/a\) js/);
  assert.match(md, /\| A \| 1 \|/);
  assert.doesNotMatch(md, /script|x$/);
});

test("signale les échéances à minuit comme la veille au soir", async () => {
  const { deadline } = await import("../dist/server.js");
  assert.match(deadline(Date.UTC(2026, 11, 19, 23, 0) / 1000), /20 décembre.*minuit.*samedi 19 décembre au soir/);
  assert.doesNotMatch(deadline(Date.UTC(2026, 11, 13, 22, 59) / 1000), /minuit/);
});
