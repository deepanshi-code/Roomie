// For demo hosting where the disk is wiped on every restart (e.g. Render's free tier): fill the
// database with the demo data only when it has no users. A database that already has data is never
// touched, so this is safe to keep in the start command after moving to a persistent disk.
import { db } from './db.js';

const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
if (n === 0) {
  console.log('Empty database: adding the demo data.');
  await import('./seed.js');
} else {
  console.log(`Database already has ${n} users; demo data not added.`);
}
