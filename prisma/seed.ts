import { createSeedClient } from "./seed/client";
import { seedAll } from "./seed/pipeline";

const db = createSeedClient();

/**
 * Wipes every table. Order matters — children before parents — because the seed
 * is meant to be re-runnable at any time, including right before a demo.
 *
 * This deletes real accounts along with demo ones, so it is only for a database
 * that holds nothing but demo data. Against a deployment with real sign-ups,
 * use `npm run db:seed:demo`, which adds the same data and removes only what a
 * previous demo seed left behind.
 */
async function reset() {
  await db.$transaction([
    db.ledgerEntry.deleteMany(),
    db.ledgerTransaction.deleteMany(),
    db.storeOrderItem.deleteMany(),
    db.storeOrder.deleteMany(),
    db.serviceRequest.deleteMany(),
    db.part.deleteMany(),
    db.certificate.deleteMany(),
    db.quizAttempt.deleteMany(),
    db.lessonCompletion.deleteMany(),
    db.enrollment.deleteMany(),
    db.quizQuestion.deleteMany(),
    db.lesson.deleteMany(),
    db.course.deleteMany(),
    db.review.deleteMany(),
    db.notification.deleteMany(),
    db.booking.deleteMany(),
    db.match.deleteMany(),
    db.order.deleteMany(),
    db.availabilityBlock.deleteMany(),
    db.equipment.deleteMany(),
    db.account.deleteMany(),
    db.operatorProfile.deleteMany(),
    db.ownerProfile.deleteMany(),
    db.companyProfile.deleteMany(),
    db.auditLog.deleteMany(),
    db.loginAttempt.deleteMany(),
    db.user.deleteMany(),
    db.platformSettings.deleteMany(),
  ]);
}

async function main() {
  console.log("Resetting database…");
  await reset();

  const counts = await seedAll(db);
  console.log("Done:", counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
