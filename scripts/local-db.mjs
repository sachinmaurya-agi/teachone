// Starts a real PostgreSQL server for local development / tests without
// installing Postgres or Docker. Data is kept in ./.local-db (git-ignored).
//   npm run db:local          -> runs until Ctrl+C
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(".local-db");
const port = Number(process.env.LOCAL_DB_PORT ?? 5433);
const databases = ["teachone", "teachone_test", "teachone_e2e"];

const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  onLog: () => {},
});

if (!fs.existsSync(path.join(dir, "PG_VERSION"))) {
  console.log("Initialising local PostgreSQL cluster in .local-db …");
  await pg.initialise();
}
await pg.start();
for (const name of databases) {
  try {
    await pg.createDatabase(name);
    console.log(`Created database ${name}`);
  } catch {
    /* already exists */
  }
}
console.log(`Local PostgreSQL ready on postgresql://postgres:postgres@localhost:${port}/teachone`);

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30);
