#!/usr/bin/env node
import { createInterface } from "node:readline";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { deleteCredentials, saveCredentials } from "./credentials.js";
import { MoodleClient } from "./moodle.js";
import { createServer } from "./server.js";

async function ask(): Promise<{ username: string; password: string }> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  let hidden = false;
  // Masque la frappe du mot de passe.
  const inner = rl as unknown as { _writeToOutput: (s: string) => void };
  const write = inner._writeToOutput?.bind(rl);
  if (write) inner._writeToOutput = (s) => { if (!hidden) write(s); };
  const question = (text: string) => new Promise<string>((resolve) => rl.question(text, resolve));
  const username = (await question("Identifiant URCA : ")).trim();
  process.stdout.write("Mot de passe (masqué) : ");
  hidden = true;
  const password = await question("");
  rl.close();
  process.stdout.write("\n");
  return { username, password };
}

async function main(command: string | undefined): Promise<void> {
  switch (command) {
    case undefined: {
      await createServer().connect(new StdioServerTransport());
      return;
    }
    case "setup": {
      const credentials = await ask();
      await new MoodleClient(async () => credentials).ensureLogin();
      await saveCredentials(credentials);
      console.log("Connexion réussie, identifiants enregistrés dans le coffre du système.");
      return;
    }
    case "check":
      await new MoodleClient().ensureLogin();
      console.log("Connexion réussie.");
      return;
    case "logout":
      await deleteCredentials();
      console.log("Identifiants supprimés.");
      return;
    default:
      throw new Error(`Commande inconnue : ${command} (setup, check, logout)`);
  }
}

main(process.argv[2]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
