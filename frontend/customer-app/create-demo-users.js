
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { getFirestore, doc, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyAjA5cg_Us4Pc3HjMkd46oCS0f-wEC2iNk',
  authDomain: 'FreshTokry-a1178.firebaseapp.com',
  projectId: 'FreshTokry-a1178',
  storageBucket: 'FreshTokry-a1178.firebasestorage.app',
  messagingSenderId: '542617657999',
  appId: '1:542617657999:web:968f9a94421b444b025c27'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function createUsers() {
  try {
    // Admin User (Phone login uses email format phone@freshtokry.app)
    try {
      const adminCred = await createUserWithEmailAndPassword(auth, 'demo.admin@freshtokry.app', 'password123');
      console.log('Admin user created:', adminCred.user.uid);
    } catch(e) { console.log('Admin error:', e.message); }

    // Customer User
    try {
      const custCred = await createUserWithEmailAndPassword(auth, 'demo.customer@freshtokry.com', 'password123');
      await updateProfile(custCred.user, { displayName: 'Demo Customer|customer' });
      
      // Set wallet balance for demo customer
      await setDoc(doc(db, 'wallets', custCred.user.uid), {
        balance: 5000,
        codCollected: 0
      });
      console.log('Customer user created:', custCred.user.uid);
    } catch(e) { console.log('Customer error:', e.message); }

  } catch(e) {
    console.error(e);
  }
  process.exit();
}

createUsers();

