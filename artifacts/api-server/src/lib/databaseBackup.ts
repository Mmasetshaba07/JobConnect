import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";

export function databaseBackupFilename() {
  return `jobconnect-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`;
}

export async function createDatabaseBackup(filename: string) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("Database backup is not available.");
  const directory = await mkdtemp(join(tmpdir(), "jobconnect-backup-"));
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const output = join(directory, safeFilename);
  const dump = spawn("pg_dump", ["--no-owner", "--no-privileges", "--format=custom", databaseUrl], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  dump.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
  const exited = new Promise<void>((resolve, reject) => {
    dump.once("error", () => reject(new Error("Could not start the database backup.")));
    dump.once("close", code => code === 0 ? resolve() : reject(new Error(stderr || "Database backup failed.")));
  });
  try {
    await Promise.all([pipeline(dump.stdout, createWriteStream(output)), exited]);
    return {
      createReadStream() {
        const stream = createReadStream(output);
        stream.once("close", () => { void rm(directory, { recursive: true, force: true }); });
        return stream;
      },
    };
  } catch {
    await rm(directory, { recursive: true, force: true });
    throw new Error("Database backup failed. Check that pg_dump is installed and the local database is available.");
  }
}
