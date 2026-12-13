import * as cheerio from "cheerio";
import { loadCredentials, type Credentials } from "./credentials.js";
import { CAS_ORIGIN, HttpClient, MOODLE_ORIGIN, type Page } from "./http.js";

const LOGIN_URL = `${MOODLE_ORIGIN}/login/index.php?authCAS=CAS`;

export class AuthError extends Error {}

export class MoodleClient {
  #http = new HttpClient();
  #sesskey = "";
  #login: Promise<void> | undefined;
  /** Un refus du CAS est définitif pour ce processus : réessayer risquerait de bloquer le compte. */
  #rejected: AuthError | undefined;
  #credentials: () => Promise<Credentials>;

  constructor(credentials: () => Promise<Credentials> = loadCredentials) {
    this.#credentials = credentials;
  }

  /** Connexion partagée : des appels simultanés n'en déclenchent qu'une. */
  async ensureLogin(): Promise<void> {
    if (this.#rejected) throw this.#rejected;
    if (this.#sesskey) return;
    this.#login ??= this.#doLogin().finally(() => (this.#login = undefined));
    await this.#login;
  }

  async #doLogin(): Promise<void> {
    const { username, password } = await this.#credentials();
    this.#http.clear();
    let page = await this.#http.request(LOGIN_URL);
    let html = await page.response.text();

    if (page.url.origin === CAS_ORIGIN) {
      const $ = cheerio.load(html);
      const form = $("form#fm1");
      const body = new URLSearchParams();
      form.find("input[type=hidden][name]").each((_, el) => {
        body.set($(el).attr("name")!, $(el).attr("value") ?? "");
      });
      if (!body.has("execution")) throw new Error("Formulaire CAS introuvable : la page de connexion a changé.");
      body.set("username", username);
      body.set("password", password);
      page = await this.#http.request(new URL(form.attr("action") ?? "login", page.url), { method: "POST", body });
      html = await page.response.text();

      if (page.url.origin === CAS_ORIGIN) {
        if (page.response.status === 401) {
          this.#rejected = new AuthError("Le CAS a refusé l'identifiant ou le mot de passe. Relance `npm run setup`, puis redémarre le serveur MCP.");
          throw this.#rejected;
        }
        const title = cheerio.load(html)("h1, h2, title").first().text().trim();
        this.#rejected = new AuthError(`Le CAS demande une étape supplémentaire (double authentification, mot de passe expiré…) : « ${title} ». Connecte-toi une fois dans ton navigateur.`);
        throw this.#rejected;
      }
    }
    const sesskey = readSesskey(html);
    if (!sesskey || isLoggedOut(page, html)) throw new Error(`Connexion CAS réussie mais Moodle n'a pas ouvert de session (${page.url.pathname}, HTTP ${page.response.status}).`);
    this.#sesskey = sesskey;
  }

  /** Exécute une requête connectée ; si la session a expiré, se reconnecte une seule fois. */
  async #withSession<T>(run: () => Promise<T | typeof EXPIRED>): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.ensureLogin();
      const used = this.#sesskey;
      const result = await run();
      if (result !== EXPIRED) return result as T;
      if (this.#sesskey === used) this.#sesskey = "";
    }
    throw new Error("La session Moodle expire aussitôt après la connexion.");
  }

  /** Récupère une page HTML de Moodle. */
  async html(path: string | URL): Promise<{ url: URL; $: cheerio.CheerioAPI }> {
    return this.#withSession(async () => {
      const page = await this.#http.request(moodleUrl(path));
      const type = page.response.headers.get("content-type") ?? "";
      if (!type.includes("html")) {
        await page.response.body?.cancel();
        throw new Error(`Ce lien mène à un fichier (${type}), pas à une page : utilise l'outil de téléchargement.`);
      }
      const html = await page.response.text();
      if (isLoggedOut(page, html)) return EXPIRED;
      const $ = cheerio.load(html);
      if (!page.response.ok) {
        const message = $(".errormessage, .alert-danger").first().text().trim();
        throw new Error(`Moodle a répondu HTTP ${page.response.status}${message ? ` : ${message}` : ""}`);
      }
      return { url: page.url, $ };
    });
  }

  /** Requête brute (téléchargement de fichiers). */
  async raw(path: string | URL): Promise<Page> {
    return this.#withSession(async () => {
      const page = await this.#http.request(moodleUrl(path));
      if (page.url.pathname.startsWith("/login/") || page.url.origin === CAS_ORIGIN) {
        await page.response.body?.cancel();
        return EXPIRED;
      }
      if (!page.response.ok) {
        await page.response.body?.cancel();
        throw new Error(`Moodle a répondu HTTP ${page.response.status}.`);
      }
      return page;
    });
  }

  /** Envoie un formulaire. Jamais rejoué automatiquement : un envoi ne doit pas partir deux fois. */
  async post(path: string, body: URLSearchParams): Promise<{ url: URL; $: cheerio.CheerioAPI }> {
    const page = await this.#http.request(moodleUrl(path), { method: "POST", body });
    const html = await page.response.text();
    if (isLoggedOut(page, html)) throw new Error("la session Moodle a expiré pendant l'envoi");
    if (!page.response.ok) throw new Error(`HTTP ${page.response.status}`);
    return { url: page.url, $: cheerio.load(html) };
  }

  async postJson<T>(path: string, body: URLSearchParams | FormData, timeoutMs = 60_000): Promise<T> {
    const { response } = await this.#http.request(moodleUrl(path), { method: "POST", body, signal: AbortSignal.timeout(timeoutMs) });
    const text = await response.text();
    try {
      const data = JSON.parse(text) as T;
      if (data && typeof data === "object") return data;
    } catch {
      // Réponse HTML : traitée comme une erreur ci-dessous.
    }
    throw new Error(`Réponse inattendue de Moodle (HTTP ${response.status}). Le rendu en ligne n'a pas été modifié.`);
  }

  /** Appelle une fonction AJAX interne de Moodle (celles qu'utilise le site lui-même). */
  async ajax<T>(methodname: string, args: Record<string, unknown>): Promise<T> {
    return this.#withSession(async () => {
      const { response } = await this.#http.request(
        `${MOODLE_ORIGIN}/lib/ajax/service.php?sesskey=${this.#sesskey}&info=${methodname}`,
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify([{ index: 0, methodname, args }]) },
      );
      const payload = (await response.json()) as AjaxReply[] | AjaxReply;
      const reply = Array.isArray(payload) ? payload[0] : payload;
      if (!reply || reply.error) {
        const code = reply?.exception?.errorcode ?? reply?.errorcode ?? "";
        if (["servicerequireslogin", "invalidsesskey", "requireloginerror"].includes(code)) return EXPIRED;
        throw new Error(`Moodle (${methodname}) : ${reply?.exception?.message ?? reply?.error ?? "réponse vide"}`);
      }
      return reply.data as T;
    });
  }
}

const EXPIRED = Symbol("expired");

interface AjaxReply {
  error: boolean | string;
  errorcode?: string;
  data?: unknown;
  exception?: { message?: string; errorcode?: string };
}

export function moodleUrl(path: string | URL): URL {
  const url = new URL(path, MOODLE_ORIGIN);
  if (url.origin !== MOODLE_ORIGIN) throw new Error(`Seules les adresses ${MOODLE_ORIGIN} sont acceptées.`);
  return url;
}

export function readSesskey(html: string): string | undefined {
  return /"sesskey":"([^"]+)"/.exec(html)?.[1];
}

function isLoggedOut(page: Page, html: string): boolean {
  return page.url.origin === CAS_ORIGIN || page.url.pathname.startsWith("/login/index.php") || /<body[^>]*\bnotloggedin\b/.test(html);
}
