import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const pathFor = (path) => fileURLToPath(new URL(path, import.meta.url));
const supabase = pathFor("../node_modules/supabase/dist/supabase.js");
const next = pathFor("../node_modules/next/dist/bin/next");
const services = "realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor";
const production = process.argv.includes("--production");
const network = "selah-loopback";
const binding = "com.docker.network.bridge.host_binding_ipv4";

function run(script, args, options = {}) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, stdio: "inherit", ...options });
  if (result.error) throw result.error;
  return result;
}

function ensureNetwork() {
  const existing = spawnSync("docker", ["network", "inspect", network], { cwd: root, encoding: "utf8" });
  if (existing.error) throw new Error("Docker is required. Start Docker Desktop and try again.");
  if (existing.status === 0) {
    const [details] = JSON.parse(existing.stdout);
    if (details.Options?.[binding] !== "127.0.0.1") throw new Error("The Selah Docker network must bind to 127.0.0.1.");
    return;
  }
  const created = spawnSync("docker", ["network", "create", "--driver", "bridge", "--opt", binding + "=127.0.0.1", network], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
  if (created.status !== 0) throw new Error("Could not create the local Docker network. Check that Docker Desktop is running.");
}

try {
  ensureNetwork();
  const migrations = pathFor("../supabase/migrations/");
  mkdirSync(migrations, { recursive: true });
  copyFileSync(pathFor("../supabase_setup.sql"), pathFor("../supabase/migrations/20261128000000_selah.sql"));

  const start = run(supabase, ["start", "--network-id", network, "--exclude", services], { stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" });
  if (start.status !== 0) throw new Error("Supabase failed to start. Check that Docker Desktop is running.");
  if (run(supabase, ["migration", "up", "--local"]).status !== 0) {
    throw new Error("Could not apply the local Selah database migrations.");
  }
  const status = run(supabase, ["status", "--output", "env"], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  if (status.status !== 0) throw new Error("Could not read the local Supabase connection.");
  const config = Object.fromEntries([...status.stdout.matchAll(/^([A-Z_]+)="?([^"\r\n]+)"?$/gm)].map(([, name, value]) => [name, value]));
  const url = config.API_URL;
  const key = config.PUBLISHABLE_KEY || config.ANON_KEY;
  if (!url || !key || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Local Supabase did not return a loopback API URL and public key.");
  }
  const catalogue = await fetch(new URL("/rest/v1/mission_trips?select=id&limit=1", url), {
    headers: { apikey: key },
    signal: AbortSignal.timeout(12000)
  });
  if (!catalogue.ok) throw new Error("Supabase started, but the Selah catalogue schema is unavailable.");
  console.log("Selah is connected to local Supabase.");
  const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key };
  if (production && run(next, ["build", "--webpack"], { env }).status !== 0) {
    throw new Error("Selah's production build failed.");
  }
  const command = production ? ["start"] : ["dev", "--webpack"];
  const server = run(next, [...command, "--hostname", "127.0.0.1", "--port", "3000"], { env });
  process.exitCode = server.status ?? (server.signal === "SIGINT" ? 0 : 1);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
