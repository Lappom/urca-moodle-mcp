import { createInterface } from "node:readline";

const PASSWORD_PROMPT = "Mot de passe : ";

/** Demande l'identifiant puis le mot de passe, affiché sous forme d'étoiles. */
export async function askCredentials(
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
  terminal: boolean = Boolean(process.stdin.isTTY),
): Promise<{ username: string; password: string }> {
  const rl = createInterface({ input, output, terminal });
  const inner = rl as unknown as { _writeToOutput: (text: string) => void };
  const write = inner._writeToOutput.bind(rl);
  let masked = false;
  inner._writeToOutput = (text) => {
    if (!masked || /^[\r\n]+$/.test(text)) write(text);
    // readline efface et réécrit la ligne entière : l'invite doit donc passer par lui, sinon elle disparaît.
    else if (text.startsWith(PASSWORD_PROMPT)) write(PASSWORD_PROMPT + "*".repeat(text.length - PASSWORD_PROMPT.length));
    else write("*".repeat(text.length));
  };
  const question = (text: string) => new Promise<string>((resolve) => rl.question(text, resolve));
  try {
    const username = (await question("Identifiant URCA : ")).trim();
    masked = true;
    const password = await question(PASSWORD_PROMPT);
    return { username, password };
  } finally {
    rl.close();
  }
}
