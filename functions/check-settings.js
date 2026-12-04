const admin = require('firebase-admin');
process.env.FIRESTORE_EMULATOR_HOST = ''; // ensure live
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: 'freshtokri-a1178'
  });
}
const db = admin.firestore();

async function run() {
  const storeSnap = await db.doc('settings/store').get();
  console.log('--- SETTINGS / STORE ---');
  console.log(JSON.stringify(storeSnap.data(), null, 2));
}

run().catch(console.error);
