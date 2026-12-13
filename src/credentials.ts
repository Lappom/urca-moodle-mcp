import { AsyncEntry } from "@napi-rs/keyring";

// Coffre du système : Gestionnaire d'identifiants (Windows), Trousseau (macOS), Secret Service (Linux).
const entry = new AsyncEntry("urca-moodle-mcp", "cas");

export interface Credentials {
  username: string;
  password: string;
}

export async function loadCredentials(): Promise<Credentials> {
  const raw = await entry.getPassword();
  if (!raw) {
    throw new Error("Aucun identifiant enregistré. Lance `npm run setup` dans le dossier urca-moodle-mcp.");
  }
  return JSON.parse(raw) as Credentials;
}

export async function saveCredentials(credentials: Credentials): Promise<void> {
  await entry.setPassword(JSON.stringify(credentials));
}

export async function deleteCredentials(): Promise<void> {
  await entry.deletePassword();
}
