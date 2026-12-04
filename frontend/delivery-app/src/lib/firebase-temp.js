import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: "AIzaSyAjA5cg_Us4Pc3HjMkd46oCS0f-wEC2iNk",
  authDomain: "FreshTokry-a1178.firebaseapp.com",
  projectId: "FreshTokry-a1178",
  storageBucket: "FreshTokry-a1178.firebasestorage.app",
  messagingSenderId: "896647002684",
  appId: "1:896647002684:web:34803711e836771dbe6139",
  measurementId: "G-ZZFQ7SRPLM"
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const functions = getFunctions(app)
export const storage = getStorage(app)

if (false && false === 'true') {
  connectAuthEmulator(auth, 'http://localhost:9099')
  connectFirestoreEmulator(db, 'localhost', 8080)
  connectFunctionsEmulator(functions, 'localhost', 5001)
}

export default app
