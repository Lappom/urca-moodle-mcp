import { createHash, randomInt } from "node:crypto";
import { createReadStream, openAsBlob } from "node:fs";
import { stat } from "node:fs/promises";
import { basename, extname, isAbsolute } from "node:path";
import type { CheerioAPI } from "cheerio";
import { toMarkdown } from "./markdown.js";
import type { MoodleClient } from "./moodle.js";

const CODE_TTL_MS = 15 * 60_000;
const UPLOAD_TIMEOUT_MS = 15 * 60_000;

export type Mode = "add" | "replace";
interface RemoteFile { filename: string; filepath: string; size: string | number }
interface LocalFile { path: string; name: string; size: number; hash: string }
interface FileManager {
  itemid: number; list: RemoteFile[]; maxbytes: number; maxfiles: string | number; client_id: string;
  accepted_types: string[] | string; context: { id: number }; areamaxbytes: number; author: string;
}
interface Form { fields: URLSearchParams; manager: FileManager; uploadRepo: string; statement: string; notice: string }
interface Pending { id: number; title: string; mode: Mode; files: LocalFile[]; existing: string; statement: string; expires: number }

/**
 * Dépôt en deux temps : `prepare` contrôle tout sans rien envoyer et remet un code ;
 * `submit` n'envoie que ce qui a été présenté sous ce code.
 */
export class Submissions {
  #pending = new Map<string, Pending>();
  #client: MoodleClient;

  constructor(client: MoodleClient) {
    this.#client = client;
  }

  async prepare(id: number, paths: string[], mode: Mode): Promise<string> {
    const page = await this.#client.html(`/mod/assign/view.php?id=${id}`);
    const title = page.$("title").text().replace(/ \| URCA$/, "").trim();
    const form = await readForm(this.#client, id);
    const files = await Promise.all(paths.map(inspect));
    const existing = form.manager.list;
    check(files, existing, form.manager, mode);

    const code = String(randomInt(100_000, 1_000_000));
    this.#pending.set(code, { id, title, mode, files, existing: fingerprint(existing), statement: form.statement, expires: Date.now() + CODE_TTL_MS });

    const main = page.$("[role=main]").first();
    const parts = [
      "RIEN N'A ENCORE ÉTÉ ENVOYÉ. Présente ce récapitulatif à l'utilisateur et attends son accord explicite avant d'appeler submit_assignment.",
      `# ${title}\n${page.url.href}`,
      toMarkdown(page.$, page.$("[data-region=activity-information], .activity-dates").first() as never, page.url),
      toMarkdown(page.$, main.find(".submissionstatustable").first() as never, page.url),
      `## Fichiers à envoyer\n${files.map((f) => `- ${f.name} · ${human(f.size)} · ${f.path}`).join("\n")}`,
      existing.length
        ? `## Déjà déposés\n${existing.map((f) => `- ${f.filename}`).join("\n")}\n${mode === "replace" ? "⚠️ Ils seront SUPPRIMÉS et remplacés." : "Ils seront conservés."}`
        : "",
      form.notice ? `## Avertissement du site\n${form.notice}` : "",
      form.statement ? `## Déclaration exigée\n« ${form.statement} »\nL'utilisateur doit l'accepter lui-même (accept_statement).` : "",
      `Code de confirmation : ${code} (valable 15 minutes, un seul usage)`,
    ];
    return parts.filter(Boolean).join("\n\n");
  }

  async submit(code: string, acceptStatement: boolean): Promise<string> {
    const pending = this.#pending.get(code);
    if (!pending || pending.expires < Date.now()) {
      this.#pending.delete(code);
      throw new Error("Code inconnu, déjà utilisé ou expiré. Rien n'a été envoyé : relance prepare_submission.");
    }
    if (pending.statement && !acceptStatement) {
      throw new Error(`Rien n'a été envoyé. L'utilisateur doit d'abord accepter : « ${pending.statement} »`);
    }
    this.#pending.delete(code);

    const current = await Promise.all(pending.files.map((f) => inspect(f.path)));
    if (current.some((f, i) => f.hash !== pending.files[i]!.hash)) {
      throw new Error("Un fichier a changé depuis le récapitulatif. Rien n'a été envoyé : relance prepare_submission.");
    }
    const form = await readForm(this.#client, pending.id);
    if (fingerprint(form.manager.list) !== pending.existing || form.statement !== pending.statement) {
      throw new Error("Le dépôt a changé sur Moodle depuis le récapitulatif. Rien n'a été envoyé : relance prepare_submission.");
    }

    // Jusqu'ici tout se passe dans une zone de brouillon privée : une erreur laisse le rendu intact.
    await fillDraft(this.#client, form, current, pending.mode);

    if (form.statement) form.fields.set("submissionstatement", "1");
    form.fields.set("submitbutton", "Enregistrer");
    const link = `/mod/assign/view.php?id=${pending.id}`;
    const url = `https://cours.univ-reims.fr${link}`;
    let refusal = "";
    try {
      const { $ } = await this.#client.post("/mod/assign/view.php", form.fields);
      refusal = $("[role=main]").find(".invalid-feedback, .alert-danger, .errormessage").text().replace(/\s+/g, " ").trim();
    } catch (error) {
      throw new Error(`État incertain : l'enregistrement a été demandé mais la réponse est illisible (${error instanceof Error ? error.message : error}). Vérifie ${url} avant toute nouvelle tentative.`);
    }

    // La preuve du dépôt est la page relue, pas la réponse au formulaire.
    const { $, url: pageUrl } = await this.#client.html(link);
    const table = $(".submissionstatustable").first();
    const online = submittedNames($);
    const missing = current.filter((f) => !online.includes(f.name.normalize("NFC")));
    const status = toMarkdown($, table as never, pageUrl);
    if (missing.length) {
      throw new Error(`Dépôt NON confirmé : ${missing.map((f) => f.name).join(", ")} n'apparaît pas sur Moodle.${refusal ? ` Message du site : ${refusal}` : ""}\nVérifie ${url}\n\n${status}`);
    }
    const draft = $("form input[name=action][value=submit]").length > 0 || /Brouillon/i.test(table.text());
    return [
      draft
        ? `⚠️ Fichiers enregistrés en BROUILLON seulement. Ce devoir exige une validation finale, souvent irréversible, à faire par l'utilisateur dans son navigateur : ${url}`
        : `Dépôt confirmé sur Moodle : ${url}`,
      status,
    ].join("\n\n");
  }
}

export async function readForm(client: MoodleClient, id: number): Promise<Form> {
  const { $ } = await client.html(`/mod/assign/view.php?id=${id}&action=editsubmission`);
  const form = $("form").filter((_, f) => $(f).find("input[name=action][value=savesubmission]").length > 0).first();
  if (!form.length) {
    const reason = $("[role=main]").find(".alert, .errormessage, .submissionstatustable").first().text().replace(/\s+/g, " ").trim().slice(0, 400);
    throw new Error(`Ce devoir n'accepte pas de dépôt actuellement.${reason ? ` ${reason}` : ""}`);
  }
  const html = $.html();
  const manager = parseManager(html);
  const itemid = form.find("input[name=files_filemanager]").attr("value");
  if (!manager || String(manager.itemid) !== itemid) throw new Error("Ce devoir n'accepte pas de fichier, ou son formulaire a changé.");
  const uploadRepo = /"id":"?(\d+)"?,"name":"[^"]*","type":"upload"/.exec(html)?.[1];
  if (!uploadRepo) throw new Error("L'envoi de fichiers n'est pas disponible sur ce formulaire.");

  const fields = new URLSearchParams();
  form.find("input[name], textarea[name], select[name]").each((_, el) => {
    const field = $(el);
    const name = field.attr("name")!;
    const type = field.attr("type");
    if (type === "submit" || type === "button" || type === "file" || name === "submissionstatement") return;
    if ((type === "checkbox" || type === "radio") && field.attr("checked") === undefined) return;
    const value = field.val();
    for (const v of Array.isArray(value) ? value : [value ?? ""]) fields.append(name, v);
  });

  const box = form.find("input[type=checkbox][name=submissionstatement]");
  const statement = box.length ? (box.closest(".fitem, .form-group, .form-check").text().replace(/\s+/g, " ").trim() || "Déclaration sur l'honneur") : "";
  const notice = /L.ensemble des fichiers envoyés seront soumis[^<\n]*/.exec($("[role=main]").text())?.[0].trim() ?? "";
  return { fields, manager, uploadRepo, statement, notice };
}

/** Remplit la zone de brouillon et vérifie qu'elle contient exactement ce qui est attendu. */
export async function fillDraft(client: MoodleClient, form: Form, files: LocalFile[], mode: Mode): Promise<void> {
  const { manager } = form;
  const base = { sesskey: form.fields.get("sesskey") ?? "", itemid: String(manager.itemid), client_id: manager.client_id };
  if (mode === "replace") {
    for (const old of manager.list) {
      await client.postJson("/repository/draftfiles_ajax.php?action=delete", new URLSearchParams({ ...base, filepath: old.filepath, filename: old.filename }));
    }
  }
  for (const file of files) {
    const body = new FormData();
    const values = {
      ...base, repo_id: form.uploadRepo, env: "filemanager", savepath: "/", title: file.name, author: manager.author,
      license: "unknown", ctx_id: String(manager.context.id), maxbytes: String(manager.maxbytes), areamaxbytes: String(manager.areamaxbytes),
    };
    for (const [key, value] of Object.entries(values)) body.set(key, value);
    const types = acceptedTypes(manager);
    for (const type of types.length ? types : ["*"]) body.append("accepted_types[]", type);
    body.set("repo_upload_file", await openAsBlob(file.path), file.name);
    const reply = await client.postJson<{ error?: string; event?: string }>("/repository/repository_ajax.php?action=upload", body, UPLOAD_TIMEOUT_MS);
    if (reply.error || reply.event) throw new Error(`Envoi de ${file.name} refusé : ${reply.error ?? "un fichier du même nom existe déjà"}. Le rendu en ligne n'a pas été modifié.`);
  }
  const { list } = await client.postJson<{ list: RemoteFile[] }>("/repository/draftfiles_ajax.php?action=list", new URLSearchParams({ ...base, filepath: "/" }));
  const expected = [
    ...(mode === "add" ? manager.list.map((f) => [f.filename, Number(f.size)] as const) : []),
    ...files.map((f) => [f.name, f.size] as const),
  ];
  const same = list.length === expected.length && expected.every(([name, size]) => list.some((f) => f.filename.normalize("NFC") === name.normalize("NFC") && Number(f.size) === size));
  if (!same) throw new Error(`Les fichiers reçus par Moodle ne correspondent pas (${list.map((f) => f.filename).join(", ") || "aucun"}). Le rendu en ligne n'a pas été modifié.`);
}

export async function inspect(path: string): Promise<LocalFile> {
  if (!isAbsolute(path)) throw new Error(`Donne le chemin complet du fichier : ${path}`);
  const info = await stat(path).catch(() => undefined);
  if (!info?.isFile()) throw new Error(`Fichier introuvable (un dossier doit d'abord être compressé en ZIP) : ${path}`);
  if (!info.size) throw new Error(`Fichier vide : ${path}`);
  const name = basename(path);
  if (name.startsWith(".")) throw new Error(`Fichier caché refusé : ${name}`);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return { path, name, size: info.size, hash: hash.digest("hex") };
}

function check(files: LocalFile[], existing: RemoteFile[], manager: FileManager, mode: Mode): void {
  const names = files.map((f) => f.name.toLowerCase());
  if (new Set(names).size !== names.length) throw new Error("Deux fichiers portent le même nom.");
  const kept = mode === "add" ? existing : [];
  const clash = kept.find((f) => names.includes(f.filename.toLowerCase()));
  if (clash) throw new Error(`${clash.filename} est déjà déposé. Utilise mode "replace" pour remplacer tout le dépôt, ou renomme le fichier.`);
  const max = Number(manager.maxfiles);
  if (max > 0 && kept.length + files.length > max) throw new Error(`Ce devoir accepte ${max} fichier(s) au maximum (${kept.length} déjà déposé(s), ${files.length} à envoyer).`);
  const types = acceptedTypes(manager);
  for (const file of files) {
    if (manager.maxbytes > 0 && file.size > manager.maxbytes) throw new Error(`${file.name} dépasse la taille maximale (${human(file.size)} pour ${human(manager.maxbytes)}).`);
    if (types.length && !types.includes(extname(file.name).toLowerCase())) throw new Error(`${file.name} : format refusé. Formats acceptés : ${types.join(", ")}.`);
  }
}

function acceptedTypes(manager: FileManager): string[] {
  const types = Array.isArray(manager.accepted_types) ? manager.accepted_types : [manager.accepted_types];
  return types.filter((t) => t && t !== "*").map((t) => t.toLowerCase());
}

/** Extrait l'objet JSON passé à `form_filemanager.init(Y, {...})`. */
function parseManager(html: string): FileManager | undefined {
  const marker = html.indexOf("form_filemanager.init(Y, {");
  if (marker < 0) return undefined;
  const start = html.indexOf("{", marker);
  let depth = 0;
  let quoted = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(html.slice(start, i + 1)) as FileManager;
  }
  return undefined;
}

function submittedNames($: CheerioAPI): string[] {
  return $(".submissionstatustable a[href*='assignsubmission_file']").toArray().map((a) => {
    const path = new URL($(a).attr("href")!, "https://cours.univ-reims.fr").pathname;
    return decodeURIComponent(path.split("/").at(-1) ?? "").normalize("NFC");
  });
}

const fingerprint = (files: RemoteFile[]) => JSON.stringify(files.map((f) => [f.filepath, f.filename, Number(f.size)]).sort());
const human = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`);
