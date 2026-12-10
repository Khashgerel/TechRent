import "dotenv/config";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { withConnectionRetry } from "../../lib/db-retry";
import { PrismaClient } from "../../lib/generated/prisma/client";

/**
 * The seed writes thousands of rows in a row, which is exactly when a pooled
 * connection is most likely to be dropped underneath it. It uses the same retry
 * policy as the app so a seed run is dependable — it runs before every demo.
 */
function seedPool() {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
  });

  pool.on("error", () => {});

  const query = pool.query.bind(pool);
  pool.query = ((...args: unknown[]) =>
    withConnectionRetry(() =>
      (query as (...a: unknown[]) => Promise<unknown>)(...args),
    )) as typeof pool.query;

  return pool;
}

export function createSeedClient() {
  return new PrismaClient({ adapter: new PrismaPg(seedPool()) });
}

export type SeedClient = ReturnType<typeof createSeedClient>;
