import { COURSES } from "./academy";
import { EXTRA_OPERATORS, EXTRA_OWNERS } from "./fleet-extra";
import { MORE_OPERATORS } from "./operators-extra";
import { PARTS } from "./parts";
import { PENDING_USERS } from "./pending";
import { ADMINS, COMPANIES, OPERATORS, OWNERS } from "./people";
import type { SeedClient } from "./client";

/**
 * Every phone number the demo fixtures hand out. It is the only handle the demo
 * data has: nothing in the schema marks a row as seeded, and a phone number is
 * what the fixtures assign and the app treats as unique.
 */
export const DEMO_PHONES: readonly string[] = [
  ...OWNERS.map((o) => o.phone),
  ...EXTRA_OWNERS.map((o) => o.phone),
  ...OPERATORS.map((o) => o.phone),
  ...EXTRA_OPERATORS.map((o) => o.phone),
  ...MORE_OPERATORS.map((o) => o.phone),
  ...COMPANIES.map((c) => c.phone),
  ...ADMINS.map((a) => a.phone),
  ...PENDING_USERS.map((p) => p.phone),
];

export type ClearableAccount = {
  phone: string | null;
  email: string | null;
  passwordHash: string | null;
  oauthCount: number;
};

/**
 * Whether an account is demo data this seed may delete.
 *
 * Holding a fixture phone number is not enough on its own. A real person who
 * signed in with Google, or a staff account `admin:create` gave a password to,
 * must survive a demo reseed even in the unlikely event that it shares a number
 * with a fixture — deleting it would take a live account and its history with
 * it, which is not something a seed should ever be able to do.
 */
export function isDemoAccount(
  account: ClearableAccount,
  demoPhones: readonly string[] = DEMO_PHONES,
): boolean {
  if (!account.phone) return false;
  if (!demoPhones.includes(account.phone)) return false;
  return (
    account.email === null && account.passwordHash === null && account.oauthCount === 0
  );
}

/**
 * Removes the rows a previous demo seed created, and nothing else.
 *
 * This is the additive counterpart to the wipe in `prisma/seed.ts`: it runs
 * against a database that also holds real sign-ups, a staff account and real
 * invoices, so it deletes by identity rather than by table. Users go first and
 * the schema's cascades carry away their equipment, orders, bookings, ledger
 * entries, reviews, notifications and store history; the shared catalogue —
 * courses and parts, which belong to no user — is removed by hand.
 */
export async function clearDemoData(db: SeedClient) {
  const candidates = await db.user.findMany({
    where: { phone: { in: [...DEMO_PHONES] } },
    select: {
      id: true,
      phone: true,
      email: true,
      passwordHash: true,
      _count: { select: { oauthAccounts: true } },
    },
  });

  const demo = candidates.filter((user) =>
    isDemoAccount({
      phone: user.phone,
      email: user.email,
      passwordHash: user.passwordHash,
      oauthCount: user._count.oauthAccounts,
    }),
  );

  const protectedPhones = candidates
    .filter((user) => !demo.some((d) => d.id === user.id))
    .map((user) => user.phone);

  if (protectedPhones.length > 0) {
    throw new Error(
      `These fixture phone numbers belong to real accounts (a social sign-in, ` +
        `an email, or a staff password): ${protectedPhones.join(", ")}. The demo ` +
        `seed will not delete them, and cannot reuse the numbers either. Change ` +
        `the fixture numbers in prisma/seed/ before seeding.`,
    );
  }

  const users = await db.user.deleteMany({
    where: { id: { in: demo.map((u) => u.id) } },
  });

  // The catalogue belongs to the platform rather than to any user, so no cascade
  // reaches it. Both are keyed by a fixture-owned natural key, which is what
  // keeps this from touching anything added outside the seed.
  const courses = await db.course.deleteMany({
    where: { slug: { in: COURSES.map((c) => c.slug) } },
  });
  const parts = await db.part.deleteMany({
    where: { sku: { in: PARTS.map((p) => p.sku) } },
  });

  // A transaction is cascaded away with its booking or store order, which takes
  // its entries with it. Anything left holding no entries was half-removed by a
  // wallet deletion, and an empty transaction would break the ledger's
  // sums-to-zero invariant for every report that walks it.
  const orphans = await db.ledgerTransaction.deleteMany({
    where: { entries: { none: {} } },
  });

  return {
    users: users.count,
    courses: courses.count,
    parts: parts.count,
    orphanTransactions: orphans.count,
  };
}
