import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getStorage, connectStorageEmulator } from 'firebase/storage'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'

const firebaseConfig = {
  apiKey: "AIzaSyAjA5cg_Us4Pc3HjMkd46oCS0f-wEC2iNk",
  authDomain: "freshtokri-a1178.firebaseapp.com",
  projectId: "freshtokri-a1178",
  storageBucket: "freshtokri-a1178.firebasestorage.app",
  messagingSenderId: "896647002684",
  appId: "1:896647002684:web:34803711e836771dbe6139",
  measurementId: "G-ZZFQ7SRPLM"
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
export const functions = getFunctions(app)

// Connect to emulators in development if enabled
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') {
  connectAuthEmulator(auth, 'http://localhost:9099')
  connectFirestoreEmulator(db, 'localhost', 8080)
  connectStorageEmulator(storage, 'localhost', 9199)
  connectFunctionsEmulator(functions, 'localhost', 5001)
}

export default app
