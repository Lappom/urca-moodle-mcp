import { moodleUrl } from "./moodle.js";

/**
 * La lecture ne doit rien modifier. Dans Moodle, les actions déclenchées par une simple URL
 * portent un jeton `sesskey` ; les pages de tentative de test peuvent lancer un chronomètre.
 */
export function readableUrl(input: string): URL {
  const url = moodleUrl(input.trim());
  const path = decodeURIComponent(url.pathname).replace(/\/{2,}/g, "/");
  if (url.searchParams.has("sesskey")) throw new Error("Lien refusé : il déclenche une action. Pour déposer un devoir, utilise prepare_submission.");
  if (path.startsWith("/login/")) throw new Error("Lien refusé : page de connexion.");
  if (/^\/mod\/quiz\/(startattempt|attempt|processattempt|summary)\.php/.test(path)) {
    throw new Error("Lien refusé : les tentatives de test se font dans le navigateur.");
  }
  return url;
}

/** Nom de fichier sûr, sans chemin ni nom réservé Windows. */
export function safeFileName(name: string): string {
  const clean = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/^\.+/, "").replace(/[. ]+$/, "").slice(-150).trim();
  if (!clean) return "fichier";
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean;
}
