import fs from "fs";
import path from "path";
import crypto from "crypto";
import { DB, emptyDB } from "./types";

/** Repository seam: local JSON store (tested default). Swap this module for a
 *  Supabase-backed repository to use the SQL migrations in supabase/. */
export function dataDir(): string {
  return process.env.NEXSTEP_DATA_DIR || path.join(process.cwd(), ".data");
}
function dbPath(): string { return path.join(dataDir(), "db.json"); }
export function uploadsDir(): string { return path.join(dataDir(), "uploads"); }

let cache: DB | null = null;
let queue: Promise<void> = Promise.resolve();

export function loadDB(): DB {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(dbPath(), "utf8");
    cache = { ...emptyDB(), ...(JSON.parse(raw) as DB) };
  } catch {
    cache = emptyDB();
  }
  return cache;
}
/** Test helper: point the store at a fresh temp dir. */
export function resetStoreForTests(dir: string): void {
  process.env.NEXSTEP_DATA_DIR = dir;
  cache = null;
  queue = Promise.resolve();
}
export async function saveDB(): Promise<void> {
  const db = loadDB();
  queue = queue.then(async () => {
    await fs.promises.mkdir(dataDir(), { recursive: true });
    const tmp = dbPath() + ".tmp";
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 1), "utf8");
    await fs.promises.rename(tmp, dbPath());
  });
  return queue;
}
export const id = (): string => crypto.randomUUID();
export const now = (): string => new Date().toISOString();
export const shortCode = (): string => crypto.randomBytes(6).toString("hex").toUpperCase();
