import postgres from "postgres";

type Database = ReturnType<typeof postgres>;

declare global {
  // Reuse one small connection pool across warm serverless invocations.
  var wallpaperStoreDb: Database | undefined;
}

export function getDb(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  if (!globalThis.wallpaperStoreDb) {
    globalThis.wallpaperStoreDb = postgres(url, {
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
  }
  return globalThis.wallpaperStoreDb;
}
