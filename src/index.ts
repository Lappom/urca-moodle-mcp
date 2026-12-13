#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { deleteCredentials, saveCredentials } from "./credentials.js";
import { MoodleClient } from "./moodle.js";
import { askCredentials } from "./prompt.js";
import { createServer } from "./server.js";

async function main(command: string | undefined): Promise<void> {
  switch (command) {
    case undefined: {
      await createServer().connect(new StdioServerTransport());
      return;
    }
    case "setup": {
      const credentials = await askCredentials();
      console.log("Test de la connexion…");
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
