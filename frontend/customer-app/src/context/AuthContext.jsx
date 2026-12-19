import React, { createContext, useContext, useState, useEffect } from 'react'
import { auth } from '../lib/firebase.js'
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updateProfile, sendEmailVerification } from 'firebase/auth'
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../lib/firebase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)
      if (firebaseUser) {
        // Save user profile to Firestore so admin can see them
        const userRef = doc(db, 'users', firebaseUser.uid)
        
        // Fetch existing first to not overwrite phone if it's already there
        const userDoc = await getDoc(userRef)
        const existingData = userDoc.exists() ? userDoc.data() : {}
        
        await setDoc(userRef, {
          email: firebaseUser.email,
          phone: existingData.phone || firebaseUser.phoneNumber || null,
          name: existingData.name || firebaseUser.displayName,
          lastLogin: serverTimestamp()
        }, { merge: true })

        const updatedDoc = await getDoc(userRef)
        setUserProfile(updatedDoc.exists() ? updatedDoc.data() : null)
      } else {
        setUserProfile(null)
      }
      setLoading(false)
    })
    return unsub
  }, [])

  async function loginWithEmail(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password)
    return cred.user
  }

  async function registerWithEmail(name, email, password, phone, address) {
    const cleanEmail = (email || '').trim().toLowerCase()
    let credUser = null

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
      credUser = cred.user
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
        // When admin deletes the user from Admin Dashboard, the Firestore document is deleted,
        // but Firebase Auth still holds the user account.
        // If they enter their credentials, we re-authenticate and re-create their profile seamlessly.
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password)
          credUser = cred.user
        } catch (signInErr) {
          throw new Error("Yeh email pehle se registered hai! Agar yeh aapka account hai toh kripya 'Log in' karein ya 'Forgot Password' use karein.")
        }
      } else {
        throw err
      }
    }

    if (credUser) {
      try {
        await updateProfile(credUser, { displayName: `${name}|customer` })
      } catch (e) {}

      const initialAddresses = address && address.trim()
        ? [{ id: Date.now().toString(), text: address.trim() }]
        : []

      // Save phone number and delivery address explicitly during registration
      await setDoc(doc(db, 'users', credUser.uid), {
        email: cleanEmail,
        name: name || credUser.displayName || 'Customer',
        phone: phone || credUser.phoneNumber || '',
        lastLogin: serverTimestamp(),
        savedAddresses: initialAddresses
      }, { merge: true })

      try {
        await sendEmailVerification(credUser)
      } catch (e) {
        console.warn('Verification email failed to send:', e)
      }
      return credUser
    }
  }

  async function loginWithPhoneOtp(phone, name = '') {
    const digits = String(phone || '').replace(/[^0-9]/g, '').slice(-10)
    if (digits.length < 10) {
      throw new Error('Invalid 10-digit phone number.')
    }
    const otpEmail = `phone_${digits}@otp.freshtokry.com`
    const otpPass = `FT_OTP_#${digits}_2026!`
    let credUser = null

    try {
      const cred = await signInWithEmailAndPassword(auth, otpEmail, otpPass)
      credUser = cred.user
    } catch (err) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        const cred = await createUserWithEmailAndPassword(auth, otpEmail, otpPass)
        credUser = cred.user
        try {
          await updateProfile(credUser, { displayName: `${name || 'FreshTokry Customer'}|customer` })
        } catch (_) {}
      } else {
        throw err
      }
    }

    if (credUser) {
      const userRef = doc(db, 'users', credUser.uid)
      const existing = await getDoc(userRef)
      const existingData = existing.exists() ? existing.data() : {}
      await setDoc(userRef, {
        phone: digits,
        name: existingData.name || name || 'FreshTokry Customer',
        email: existingData.email || otpEmail,
        authMethod: 'sms-otp',
        lastLogin: serverTimestamp()
      }, { merge: true })
      return credUser
    }
  }

  async function loginWithEmailOtp(email) {
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Invalid email address.')
    }
    const safeKey = cleanEmail.replace(/[^a-z0-9]/g, '_')
    const authEmail = `emailotp_${safeKey}@otp.freshtokry.com`
    const authPass = `FT_EMAIL_OTP_#${safeKey}_2026!`
    let credUser = null

    try {
      const cred = await signInWithEmailAndPassword(auth, authEmail, authPass)
      credUser = cred.user
    } catch (err) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        const cred = await createUserWithEmailAndPassword(auth, authEmail, authPass)
        credUser = cred.user
        try {
          await updateProfile(credUser, { displayName: `${cleanEmail.split('@')[0]}|customer` })
        } catch (_) {}
      } else {
        throw err
      }
    }

    if (credUser) {
      const userRef = doc(db, 'users', credUser.uid)
      const existing = await getDoc(userRef)
      const existingData = existing.exists() ? existing.data() : {}
      await setDoc(userRef, {
        email: cleanEmail,
        name: existingData.name || cleanEmail.split('@')[0],
        authMethod: 'email-otp',
        lastLogin: serverTimestamp()
      }, { merge: true })
      return credUser
    }
  }

  async function logout() {
    await signOut(auth)
  }

  return (
    <AuthContext.Provider value={{ user, userProfile, loading, loginWithEmail, registerWithEmail, loginWithPhoneOtp, loginWithEmailOtp, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
