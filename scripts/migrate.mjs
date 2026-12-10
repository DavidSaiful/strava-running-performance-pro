// Applies db/schema.sql to DATABASE_URL. Usage: node --env-file=.env scripts/migrate.mjs
import { readFile } from "node:fs/promises";
import pg from "pg";
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
const ssl = process.env.PGSSLMODE === "require" ? { rejectUnauthorized: false } : undefined;
const client = new pg.Client({ connectionString: url, ssl });
const sql = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
await client.connect();
try { await client.query(sql); console.log("✔ schema applied"); }
finally { await client.end(); }
