import { createSeedClient } from "./seed/client";
import { clearDemoData } from "./seed/demo-clear";
import { seedAll } from "./seed/pipeline";

/**
 * Loads the demo fixtures into a database that also holds real data.
 *
 * `npm run db:seed` starts by deleting every row, which is right for a local
 * database and wrong for the deployed demo: that one carries real social
 * sign-ins, the staff account `admin:create` made, and real payment invoices.
 * This entry point seeds exactly the same marketplace but removes only the rows
 * a previous demo seed created, so a reseed before a demo cannot cost anyone
 * their account.
 *
 * It is re-runnable: run it again and the previous demo data is replaced.
 */
const db = createSeedClient();

async function main() {
  const before = {
    users: await db.user.count(),
    equipment: await db.equipment.count(),
    bookings: await db.booking.count(),
  };
  console.log("Before:", before);

  console.log("Clearing data from any previous demo seed…");
  const cleared = await clearDemoData(db);
  console.log("Cleared:", cleared);

  const counts = await seedAll(db);

  // The ledger's one invariant is that every transaction's entries sum to zero,
  // which makes the escrow balance the cheapest honest check that the seed left
  // the books consistent — it should hold only money for work in flight.
  const escrow = await db.account.findFirstOrThrow({ where: { kind: "ESCROW" } });
  const held = await db.ledgerEntry.aggregate({
    where: { accountId: escrow.id },
    _sum: { amount: true },
  });

  console.log("Done:", { ...counts, escrowHeld: held._sum.amount ?? 0 });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
