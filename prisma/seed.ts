/**
 * Loads the reference data a new TeachOne deployment needs (subject
 * categories, subjects and badges). Safe to run more than once: it only adds
 * what is missing and never deletes anything.
 *
 *   npm run db:seed
 *
 * Create the first administrator afterwards with `npm run admin:create`.
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { seedReferenceData } from "./reference-data";

async function main() {
  const { subjectsAdded, badgesAdded } = await seedReferenceData(db);
  console.log(`Reference data ready (${subjectsAdded} subjects and ${badgesAdded} badges added).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
