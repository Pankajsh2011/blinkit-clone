import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, collection, addDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAjA5cg_Us4Pc3HjMkd46oCS0f-wEC2iNk",
  projectId: "FreshTokry-a1178"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function run() {
  try {
    await signInWithEmailAndPassword(auth, 'temp.seeder@freshtokry.com', 'seeder123');
    console.log('Logged in existing seeder');
  } catch(e) {
    console.log('Creating seeder account...');
    await createUserWithEmailAndPassword(auth, 'temp.seeder@freshtokry.com', 'seeder123');
    console.log('Created and logged in');
  }

  const names = [
    'Vegetables & Fruits', 'Dairy & Breakfast', 'Munchies', 'Cold Drinks & Juices',
    'Instant & Frozen Food', 'Tea, Coffee & Health Drinks', 'Bakery & Biscuits',
    'Sweet Tooth', 'Atta, Rice & Dal', 'Dry Fruits, Masala & Oil', 'Sauces & Spreads',
    'Chicken, Meat & Fish', 'Organic & Healthy Living', 'Baby Care', 'Pharma & Wellness',
    'Cleaning Essentials', 'Home & Office', 'Ice Creams & Much More', 'Personal Care', 'Pet Care'
  ];

  for(let i=0; i<names.length; i++) {
    await addDoc(collection(db, 'categories'), {
      name: names[i],
      displayOrder: i + 1,
      isActive: true,
      iconUrl: null
    });
    console.log('Added', names[i]);
  }
  process.exit(0);
}

run().catch(console.error);
