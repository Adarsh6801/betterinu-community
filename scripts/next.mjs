// Runs Next.js. Avast Antivirus on Windows re-signs secure connections with its own
// certificate, which Node.js does not know, so connections to Supabase fail.
// When Avast is installed, its certificate is added to the trusted ones.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";

const certificate = "C:\\ProgramData\\Avast Software\\Avast\\wscert.pem";
const env = { ...process.env };
if (process.platform === "win32" && !env.NODE_EXTRA_CA_CERTS && existsSync(certificate)) env.NODE_EXTRA_CA_CERTS = certificate;

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, ...process.argv.slice(2)], { stdio: "inherit", env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
