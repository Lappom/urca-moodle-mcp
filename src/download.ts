import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, join, basename } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import * as cheerio from "cheerio";
import { readableUrl, safeFileName } from "./guards.js";
import type { MoodleClient } from "./moodle.js";

const MAX_BYTES = 500 * 1024 * 1024;

export const downloadDir = () => process.env.URCA_MOODLE_DIR || join(homedir(), "Downloads", "URCA");

export async function download(client: MoodleClient, link: string, folder?: string) {
  let page = await client.raw(readableUrl(link));

  // Certaines ressources s'affichent dans une page intermédiaire qui contient le vrai lien.
  if (page.response.headers.get("content-type")?.includes("text/html") && !page.url.pathname.includes("/pluginfile.php")) {
    const $ = cheerio.load(await page.response.text());
    const main = $("[role=main]");
    const file = main.find("a[href*='/pluginfile.php'], iframe[src*='/pluginfile.php'], object[data*='/pluginfile.php']").first();
    const target = file.attr("href") ?? file.attr("src") ?? file.attr("data");
    if (!target || /\/mod\/(folder|assign|forum)\//.test(page.url.pathname)) {
      throw new Error("Cette page n'est pas un fichier. Ouvre-la avec read_page, puis télécharge un des liens pluginfile.php.");
    }
    page = await client.raw(readableUrl(new URL(target, page.url).href));
  }

  const { response, url } = page;
  if (!response.body) throw new Error("Fichier vide.");
  const dir = folder ? join(downloadDir(), safeFileName(folder)) : downloadDir();
  await mkdir(dir, { recursive: true });
  const name = safeFileName(decodeURIComponent(url.pathname.split("/").at(-1) ?? ""));

  let bytes = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      bytes += chunk.length;
      done(bytes > MAX_BYTES ? new Error("Fichier trop volumineux (plus de 500 Mo).") : null, chunk);
    },
  });
  const path = await uniqueFile(dir, name, async (stream) => {
    await pipeline(Readable.fromWeb(response.body as never), limit, stream);
  });
  return { path, bytes, type: response.headers.get("content-type") ?? "inconnu" };
}

/** N'écrase jamais un fichier existant : ajoute « (1) », « (2) »… */
async function uniqueFile(dir: string, name: string, write: (s: ReturnType<typeof createWriteStream>) => Promise<void>): Promise<string> {
  const ext = extname(name);
  for (let i = 0; i < 1000; i++) {
    const path = join(dir, i ? `${basename(name, ext)} (${i})${ext}` : name);
    const stream = createWriteStream(path, { flags: "wx" });
    const opened = await new Promise<boolean>((resolve, reject) => {
      stream.once("open", () => resolve(true));
      stream.once("error", (e: NodeJS.ErrnoException) => (e.code === "EEXIST" ? resolve(false) : reject(e)));
    });
    if (!opened) continue;
    try {
      await write(stream);
      return path;
    } catch (error) {
      await rm(path, { force: true });
      throw error;
    }
  }
  throw new Error("Trop de fichiers portent déjà ce nom.");
}
