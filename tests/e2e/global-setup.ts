import { execFileSync } from "node:child_process";
import { ADMIN, WEB_URL } from "./helpers";

// The API has no "make admin" endpoint on purpose; tests promote a normal
// account straight in the dev database container.
const DB_CONTAINER = process.env.E2E_DB_CONTAINER ?? "kata-dev-postgres-1";

export default async function globalSetup() {
  const res = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: WEB_URL },
    body: JSON.stringify({ name: "E2E Admin", email: ADMIN.email, password: ADMIN.password }),
  });
  if (res.status !== 201 && res.status !== 409) throw new Error(`admin register failed: ${res.status} ${await res.text()}`);
  execFileSync("docker", [
    "exec", DB_CONTAINER, "psql", "-U", "postgres", "-d", "tickets", "-qtc",
    `UPDATE users SET role = 'ADMIN' WHERE email = '${ADMIN.email.replace(/'/g, "''")}'`,
  ]);
}
