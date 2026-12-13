import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { askCredentials } from "../dist/prompt.js";

test("affiche l'invite du mot de passe et masque la saisie", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (chunk) => { shown += chunk; });
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
  const result = askCredentials(input, output, true);
  input.write("etudiant\r");
  await tick();
  for (const key of ["s", "e", "x", "\x7f", "cret", "\r"]) { input.write(key); await tick(); }
  assert.deepEqual(await result, { username: "etudiant", password: "secret" });
  const afterPrompt = shown.slice(shown.lastIndexOf("\x1b[0J", shown.indexOf("Mot de passe : ")));
  assert.match(afterPrompt, /Mot de passe : /);
  assert.ok(shown.trimEnd().lastIndexOf("Mot de passe : ") > shown.lastIndexOf("\x1b[0J"), "l'invite ne doit pas être effacée");
  assert.match(shown, /\*\*/);
  assert.doesNotMatch(shown, /cret|sex/);
});
