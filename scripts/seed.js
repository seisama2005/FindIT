import 'dotenv/config';
import bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { getDatabase } from '../server/config/firebase.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error('Set ADMIN_EMAIL to a valid administrator email address in .env.');
}
if (!initialPassword || initialPassword.length < 16) {
  throw new Error('Set ADMIN_INITIAL_PASSWORD to a private password of at least 16 characters in .env.');
}

const db = getDatabase();
const now = new Date().toISOString();
const samples = [
  {
    name: 'Blue wireless headphones',
    category: 'Electronics',
    description: 'Blue over-ear wireless headphones in a dark protective case.',
    date: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    location: 'Learning Resource Center',
    type: 'found',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
    status: 'active'
  },
  {
    name: 'Black umbrella',
    category: 'Personal Belongings',
    description: 'Compact black umbrella left near the main library entrance.',
    date: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
    location: 'Main Library',
    type: 'lost',
    imageUrl: 'https://images.unsplash.com/photo-1534274988757-a28bf1a57c17?auto=format&fit=crop&w=900&q=80',
    status: 'active'
  },
  {
    name: 'Green pencil case',
    category: 'School Supplies',
    description: 'Small green canvas pencil case with assorted pens inside.',
    date: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10),
    location: 'Computer Laboratory',
    type: 'found',
    imageUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=900&q=80',
    status: 'active'
  }
];

const matchingAdmins = await db.collection('users').where('email', '==', email).limit(2).get();
if (matchingAdmins.size > 1) throw new Error('Multiple accounts use ADMIN_EMAIL; resolve them before seeding.');
let adminId;
if (!matchingAdmins.empty) {
  if (matchingAdmins.docs[0].data().role !== 'admin') {
    throw new Error('ADMIN_EMAIL already belongs to a non-administrator account.');
  }
  adminId = matchingAdmins.docs[0].id;
} else {
  adminId = createHash('sha256').update(email).digest('hex');
  const adminRef = db.collection('users').doc(adminId);
  const passwordHash = await bcrypt.hash(initialPassword, 12);
  await db.runTransaction(async (transaction) => {
    const existingAdmin = await transaction.get(adminRef);
    if (existingAdmin.exists) {
      if (existingAdmin.data().role !== 'admin') {
        throw new Error('ADMIN_EMAIL already belongs to a non-administrator account.');
      }
      return;
    }
    transaction.set(adminRef, {
      name: 'FindIT Administrator',
      email,
      passwordHash,
      role: 'admin',
      active: true,
      createdAt: now
    });
  });
}

const existingSamples = await db.collection('items').where('seeded', '==', true).limit(1).get();
if (existingSamples.empty) {
  const batch = db.batch();
  for (const sample of samples) {
    const ref = db.collection('items').doc();
    batch.set(ref, {
      ...sample,
      ownerId: adminId,
      seeded: true,
      createdAt: now,
      updatedAt: now,
      reference: `FIT-${ref.id.toUpperCase()}`
    });
  }
  await batch.commit();
}

console.info('Seed complete. Administrator account is ready; credentials were not printed.');
