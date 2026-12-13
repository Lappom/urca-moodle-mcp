import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { MoodleClient } from "../dist/moodle.js";
import { Submissions } from "../dist/submission.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** Faux Moodle : `live` est le rendu en ligne, `draft` la zone de brouillon. */
function fakeMoodle({ live = [], types = [], maxfiles = 20, statement = false, loseUpload = false, ignoreSave = false } = {}) {
  const state = { live: [...live], draft: [], saves: 0, uploads: 0 };
  const page = (body) => new Response(`<html><head><title>Cours: TP | URCA</title></head><body class="x">"sesskey":"k1"<div role="main">${body}</div></body></html>`, { headers: { "content-type": "text/html" } });
  const entry = (f) => ({ filename: f.name, filepath: "/", size: String(f.size) });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://cours.univ-reims.fr");
    const body = init.body;
    if (url.pathname === "/login/index.php") return new Response(null, { status: 303, headers: { location: "/my/" } });
    if (url.pathname === "/my/") return page("");
    if (url.pathname.endsWith("repository_ajax.php")) {
      state.uploads++;
      const file = body.get("repo_upload_file");
      if (!loseUpload) state.draft.push({ name: file.name, size: file.size });
      return Response.json({ url: "x", id: 1, file: file.name });
    }
    if (url.pathname.endsWith("draftfiles_ajax.php")) {
      if (url.searchParams.get("action") === "delete") {
        state.draft = state.draft.filter((f) => f.name !== body.get("filename"));
        return Response.json({ filepath: "/" });
      }
      return Response.json({ list: state.draft.map(entry) });
    }
    if (init.method === "POST") {
      assert.equal(body.get("action"), "savesubmission");
      if (statement) assert.equal(body.get("submissionstatement"), "1");
      state.saves++;
      if (!ignoreSave) state.live = [...state.draft];
      return new Response(null, { status: 303, headers: { location: "/mod/assign/view.php?id=7" } });
    }
    if (url.searchParams.get("action") === "editsubmission") {
      state.draft = [...state.live];
      const manager = { itemid: 5, list: state.live.map(entry), maxbytes: 1000, maxfiles, client_id: "c", accepted_types: types, context: { id: 9 }, areamaxbytes: -1, author: "A } \" B" };
      return page(`<form method="post"><input type="hidden" name="action" value="savesubmission"><input type="hidden" name="id" value="7"><input type="hidden" name="sesskey" value="k1"><input type="hidden" name="files_filemanager" value="5">
        ${statement ? '<div class="fitem"><input type="checkbox" name="submissionstatement" value="1"> Ce travail est le mien</div>' : ""}</form>
        <script>M.form_filemanager.init(Y, ${JSON.stringify(manager)});x={"5":{"id":"5","name":"Déposer","type":"upload"}}</script>`);
    }
    return page(`<div class="submissionstatustable"><table><tr><th>Statut</th><td>${state.live.length ? "Remis pour évaluation" : "Aucun devoir"}</td></tr></table>${state.live.map((f) => `<a href="https://cours.univ-reims.fr/pluginfile.php/1/assignsubmission_file/submission_files/2/${encodeURIComponent(f.name)}?forcedownload=1">${f.name}</a>`).join("")}</div>`);
  };
  return state;
}

const subject = () => new Submissions(new MoodleClient(async () => ({ username: "u", password: "p" })));
const codeIn = (text) => /confirmation : (\d{6})/.exec(text)[1];
async function file(name, content = "contenu") {
  const path = join(await mkdtemp(join(tmpdir(), "urca-")), name);
  await writeFile(path, content);
  return path;
}

test("prepare n'envoie rien, submit dépose puis confirme, le code ne sert qu'une fois", async () => {
  const moodle = fakeMoodle({ live: [{ name: "ancien.txt", size: 3 }] });
  const s = subject();
  const summary = await s.prepare(7, [await file("Séance 1 é.ipynb")], "add");
  assert.match(summary, /RIEN N'A ENCORE ÉTÉ ENVOYÉ[\s\S]*ancien\.txt[\s\S]*conservés/);
  assert.deepEqual([moodle.uploads, moodle.saves], [0, 0]);
  const code = codeIn(summary);
  assert.match(await s.submit(code, false), /Dépôt confirmé/);
  assert.deepEqual(moodle.live.map((f) => f.name), ["ancien.txt", "Séance 1 é.ipynb"]);
  await assert.rejects(s.submit(code, false), /déjà utilisé/);
  assert.equal(moodle.saves, 1);
});

test("replace annonce la suppression et remplace", async () => {
  const moodle = fakeMoodle({ live: [{ name: "a.pdf", size: 3 }], types: [".pdf"], maxfiles: "1" });
  const s = subject();
  const path = await file("a.pdf");
  await assert.rejects(s.prepare(7, [path], "add"), /déjà déposé/);
  const summary = await s.prepare(7, [path], "replace");
  assert.match(summary, /SUPPRIMÉS/);
  await s.submit(codeIn(summary), false);
  assert.deepEqual(moodle.live, [{ name: "a.pdf", size: 7 }]);
});

test("refuse les fichiers non conformes avant tout envoi", async () => {
  fakeMoodle({ types: [".pdf"], maxfiles: 1 });
  const s = subject();
  await assert.rejects(s.prepare(7, [await file("a.zip")], "add"), /Formats acceptés : \.pdf/);
  await assert.rejects(s.prepare(7, [await file("a.pdf", "x".repeat(1001))], "add"), /taille maximale/);
  await assert.rejects(s.prepare(7, [await file("a.pdf"), await file("b.pdf")], "add"), /1 fichier/);
  await assert.rejects(s.prepare(7, [await file("vide.pdf", "")], "add"), /vide/);
  await assert.rejects(s.prepare(7, ["relatif.pdf"], "add"), /chemin complet/);
});

test("n'enregistre rien si un fichier ou le dépôt a changé, ou si l'envoi est incomplet", async () => {
  let moodle = fakeMoodle();
  const s = subject();
  const path = await file("a.txt");
  let code = codeIn(await s.prepare(7, [path], "add"));
  await writeFile(path, "modifié");
  await assert.rejects(s.submit(code, false), /a changé/);
  code = codeIn(await s.prepare(7, [path], "add"));
  moodle.live.push({ name: "autre.txt", size: 1 });
  await assert.rejects(s.submit(code, false), /a changé sur Moodle/);
  assert.equal(moodle.saves, 0);
  moodle = fakeMoodle({ loseUpload: true });
  code = codeIn(await s.prepare(7, [path], "add"));
  await assert.rejects(s.submit(code, false), /ne correspondent pas/);
  assert.equal(moodle.saves, 0);
});

test("ne confirme pas un dépôt absent de la page relue", async () => {
  fakeMoodle({ ignoreSave: true });
  const s = subject();
  await assert.rejects(s.submit(codeIn(await s.prepare(7, [await file("a.txt")], "add")), false), /NON confirmé/);
});

test("exige l'acceptation de la déclaration", async () => {
  const moodle = fakeMoodle({ statement: true });
  const s = subject();
  const code = codeIn(await s.prepare(7, [await file("a.txt")], "add"));
  await assert.rejects(s.submit(code, false), /Ce travail est le mien/);
  assert.equal(moodle.saves, 0);
  assert.match(await s.submit(code, true), /Dépôt confirmé/);
});
