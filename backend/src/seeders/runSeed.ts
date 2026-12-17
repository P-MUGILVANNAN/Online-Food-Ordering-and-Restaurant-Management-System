import { connectDatabase, disconnectDatabase } from '../config/db';
import { seedDatabase } from './seedData';

async function main() {
  try {
    await connectDatabase();
    const result = await seedDatabase();
    console.log(result.message);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  } finally {
    await disconnectDatabase();
  }
}

main();
