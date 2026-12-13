const USER_AGENT = "Mozilla/5.0 (compatible; urca-moodle-mcp)";
const TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 15;

/** Seuls ces hôtes reçoivent des requêtes (et donc des cookies ou le mot de passe). */
export const MOODLE_ORIGIN = "https://cours.univ-reims.fr";
export const CAS_ORIGIN = "https://cas.univ-reims.fr";
const ALLOWED_ORIGINS = new Set([MOODLE_ORIGIN, CAS_ORIGIN]);

export interface Page {
  url: URL;
  response: Response;
}

/** Client HTTP avec cookies en mémoire, cloisonnés par hôte, et redirections suivies à la main. */
export class HttpClient {
  #cookies = new Map<string, Map<string, string>>();

  clear(): void {
    this.#cookies.clear();
  }

  async request(target: string | URL, init: RequestInit = {}): Promise<Page> {
    let url = new URL(target);
    let options = init;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!ALLOWED_ORIGINS.has(url.origin)) {
        throw new Error(`Lien externe non suivi : ${url.href}`);
      }
      const headers = new Headers(options.headers);
      headers.set("user-agent", USER_AGENT);
      const cookies = this.#cookies.get(url.host);
      if (cookies?.size) headers.set("cookie", [...cookies].map(([k, v]) => `${k}=${v}`).join("; "));

      const response = await fetch(url, {
        ...options,
        headers,
        redirect: "manual",
        signal: options.signal ?? AbortSignal.timeout(TIMEOUT_MS),
      });
      this.#store(url.host, response);

      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) return { url, response };
      await response.body?.cancel();
      url = new URL(location, url);
      // Comme un navigateur : après une redirection, un POST devient un GET sans corps.
      if (response.status !== 307 && response.status !== 308) options = {};
    }
    throw new Error("Trop de redirections.");
  }

  #store(host: string, response: Response): void {
    const jar = this.#cookies.get(host) ?? new Map<string, string>();
    this.#cookies.set(host, jar);
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(";", 1)[0] ?? "";
      const eq = pair.indexOf("=");
      if (eq < 1) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const expired = /;\s*max-age=0\b/i.test(line) || /;\s*expires=[^;]*\b1970\b/i.test(line);
      if (expired || value === "" || value === "deleted") jar.delete(name);
      else jar.set(name, value);
    }
  }
}
