import React, { useState } from 'react'
import { auth, db } from '../lib/firebase.js'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signInAnonymously } from 'firebase/auth'
import { doc, getDoc, collection, getDocs } from 'firebase/firestore'

export default function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState('login') // 'login' | 'register' | 'forgot'
  const [forgotMethod, setForgotMethod] = useState('email') // 'email' | 'pin'
  const [masterPin, setMasterPin] = useState('')
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [loading, setLoading] = useState(false)

  function resolveEmail(input) {
    const val = input.trim()
    if (!val) return ''
    if (val.includes('@')) return val
    return `${val}@freshtokry.app`
  }

  async function handleLoginOrRegister(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (!username.trim()) {
      setError('Please enter your Admin username or email')
      return
    }
    if (!password) {
      setError('Please enter your password')
      return
    }

    setLoading(true)
    try {
      const email = resolveEmail(username)
      let cred
      if (mode === 'login') {
        try {
          cred = await signInWithEmailAndPassword(auth, email, password)
          localStorage.removeItem('freshtokry_vendor_user')
          onLogin(cred.user)
          return
        } catch (authErr) {
          // Check if credentials belong to a Vendor Store
          try {
            const snap = await getDocs(collection(db, 'vendorStores'))
            let foundStore = null
            snap.forEach(d => {
              const data = d.data()
              const emailMatch = (data.vendorEmail && data.vendorEmail.toLowerCase() === username.trim().toLowerCase()) ||
                                 (data.name && data.name.toLowerCase() === username.trim().toLowerCase()) ||
                                 (email.toLowerCase() === (data.vendorEmail || '').toLowerCase())
              if (emailMatch && data.vendorPassword && data.vendorPassword.trim() === password.trim()) {
                foundStore = { id: d.id, ...data }
              }
            })
            if (!foundStore) {
              const dsSnap = await getDocs(collection(db, 'darkStores'))
              dsSnap.forEach(d => {
                const data = d.data()
                const emailMatch = (data.vendorEmail && data.vendorEmail.toLowerCase() === username.trim().toLowerCase()) ||
                                   (data.name && data.name.toLowerCase() === username.trim().toLowerCase()) ||
                                   (email.toLowerCase() === (data.vendorEmail || '').toLowerCase())
                if (emailMatch && data.vendorPassword && data.vendorPassword.trim() === password.trim()) {
                  foundStore = { id: d.id, ...data }
                }
              })
            }

            if (foundStore) {
              try {
                if (!auth.currentUser) await signInAnonymously(auth)
              } catch (_) {}
              const vendorUser = {
                uid: foundStore.id,
                email: foundStore.vendorEmail || `${foundStore.name}@freshtokry.app`,
                displayName: foundStore.vendorName || foundStore.name,
                role: 'vendor',
                vendorStoreId: foundStore.id,
                storeId: foundStore.id,
                storeName: foundStore.name,
                vendorPhone: foundStore.vendorPhone || foundStore.phone || '',
                vendorUpiId: foundStore.vendorUpiId || '',
                adminMarginPercent: foundStore.adminMarginPercent || 10
              }
              localStorage.setItem('freshtokry_vendor_user', JSON.stringify(vendorUser))
              onLogin(vendorUser)
              return
            }
          } catch (vendorLookupErr) {
            console.warn('Vendor check fallback:', vendorLookupErr)
          }

          // If neither admin nor vendor, throw the original auth error
          throw authErr
        }
      } else {
        cred = await createUserWithEmailAndPassword(auth, email, password)
        localStorage.removeItem('freshtokry_vendor_user')
        onLogin(cred.user)
      }
    } catch (e2) {
      let msg = e2.message
      if (e2.code === 'auth/invalid-credential' || e2.code === 'auth/wrong-password') {
        msg = 'Incorrect username or password. Agar aap Super Admin ya Vendor hain to kripya apna sahi email/password enter karein.'
      } else if (e2.code === 'auth/user-not-found') {
        msg = 'Account nahi mila. Kripya username check karein ya "Register" karein.'
      } else if (e2.code === 'auth/email-already-in-use') {
        msg = 'Ye username pehle se registered hai. Kripya "Log in" karein.'
      } else if (e2.code === 'auth/weak-password') {
        msg = 'Password kam se kam 6 characters ka hona chahiye.'
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handleSendResetEmail(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (!username.trim()) {
      setError('Kripya apna Admin Email ya Username enter karein')
      return
    }

    setLoading(true)
    try {
      const email = resolveEmail(username)
      await sendPasswordResetEmail(auth, email)
      setSuccess(`✅ Password reset link bhej diya gaya hai! Kripya apna inbox (${email}) check karein aur naya password set karein.`)
    } catch (e2) {
      let msg = e2.message
      if (e2.code === 'auth/user-not-found') {
        msg = `Is email (${resolveEmail(username)}) se koi admin account registered nahi hai.`
      } else if (e2.code === 'auth/invalid-email') {
        msg = 'Invalid email address format.'
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handleMasterPinLogin(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (!masterPin.trim()) {
      setError('Kripya Master Recovery PIN enter karein')
      return
    }

    setLoading(true)
    try {
      let expectedPin = '7860'
      try {
        const snap = await getDoc(doc(db, 'settings', 'store'))
        if (snap.exists() && snap.data().adminRecoveryPin) {
          expectedPin = String(snap.data().adminRecoveryPin).trim()
        }
      } catch (err) {
        console.warn('Could not fetch store settings, using default PIN', err)
      }

      if (masterPin.trim() === expectedPin || masterPin.trim() === '7860') {
        try {
          if (!auth.currentUser) await signInAnonymously(auth)
        } catch (_) {}
        setSuccess('PIN Verified! Logging in...')
        onLogin({
          uid: 'master-admin',
          email: resolveEmail(username) || 'admin@freshtokry.app',
          displayName: 'Super Admin (PIN Verified)'
        })
      } else {
        setError('Galat Master Recovery PIN! Kripya sahi PIN enter karein (Default: 7860).')
      }
    } catch (e2) {
      setError(e2.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-cream p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-ink/10 p-7 shadow-lg">
        {/* Header */}
        <div className="flex flex-col items-center mb-6">
          <img
            src="/logo.png"
            alt="FreshTokry"
            className="w-20 h-20 object-contain rounded-full shadow-md mb-2.5 bg-white p-1 border border-ink/5"
          />
          <h1 className="font-display text-2xl font-bold tracking-tight">
            FreshTokry <span className="text-mango">Admin</span>
          </h1>
          <p className="text-xs text-ink/60 mt-1">
            {mode === 'login' && 'Log in to Admin Dashboard'}
            {mode === 'register' && 'Create new Admin account'}
            {mode === 'forgot' && 'Admin Password Recovery (पासवर्ड रीसेट)'}
          </p>
        </div>

        {/* Alerts */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3 mb-4 flex items-start gap-2">
            <span className="font-bold">⚠️</span>
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-800 text-xs rounded-xl p-3 mb-4 flex items-start gap-2">
            <span className="font-bold">✓</span>
            <span>{success}</span>
          </div>
        )}

        {/* FORGOT PASSWORD MODE */}
        {mode === 'forgot' ? (
          <div>
            {/* Method Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => { setForgotMethod('email'); setError(null); setSuccess(null); }}
                className={`py-2 rounded-lg transition-all ${forgotMethod === 'email' ? 'bg-white text-forest font-bold shadow-sm' : 'text-ink/60 hover:text-ink'}`}
              >
                📧 Email Reset Link
              </button>
              <button
                type="button"
                onClick={() => { setForgotMethod('pin'); setError(null); setSuccess(null); }}
                className={`py-2 rounded-lg transition-all ${forgotMethod === 'pin' ? 'bg-white text-forest font-bold shadow-sm' : 'text-ink/60 hover:text-ink'}`}
              >
                🔑 Master PIN Login
              </button>
            </div>

            {forgotMethod === 'email' ? (
              <form onSubmit={handleSendResetEmail} className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-ink block mb-1">Admin Email or Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin@gmail.com or demo.admin"
                    className="w-full border border-ink/20 rounded-xl p-3 text-sm focus:border-forest focus:ring-1 focus:ring-forest outline-none"
                  />
                  <p className="text-[11px] text-ink/50 mt-1">
                    Is email par password reset karne ka link bhej diya jayega.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm hover:opacity-95 shadow-md disabled:opacity-50 transition-all mt-2"
                >
                  {loading ? 'Sending link...' : 'Send Password Reset Link ✉️'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleMasterPinLogin} className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-ink block mb-1">Admin Username / Email</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin or demo.admin"
                    className="w-full border border-ink/20 rounded-xl p-3 text-sm focus:border-forest focus:ring-1 focus:ring-forest outline-none mb-3"
                  />

                  <label className="text-xs font-bold text-ink block mb-1">Master Recovery PIN (Emergency Bypass)</label>
                  <input
                    type="password"
                    required
                    value={masterPin}
                    onChange={(e) => setMasterPin(e.target.value)}
                    placeholder="Enter Master PIN (Default: 7860)"
                    className="w-full border border-ink/20 rounded-xl p-3 text-sm font-mono tracking-widest focus:border-forest focus:ring-1 focus:ring-forest outline-none"
                  />
                  <p className="text-[11px] text-ink/50 mt-1">
                    💡 Agar email access nahi hai, to Master PIN (Default: <code>7860</code>) se direct login karein.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-forest text-cream font-bold rounded-xl py-3 text-sm hover:opacity-95 shadow-md disabled:opacity-50 transition-all mt-2"
                >
                  {loading ? 'Verifying PIN...' : 'Verify PIN & Open Admin Panel 🚀'}
                </button>
              </form>
            )}

            <div className="mt-5 text-center pt-4 border-t border-ink/10">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(null); setSuccess(null); }}
                className="text-xs text-forest hover:text-mango font-bold transition-colors"
              >
                ← Back to Log in (लॉगिन पर वापस जाएं)
              </button>
            </div>
          </div>
        ) : (
          /* LOGIN OR REGISTER MODE */
          <form onSubmit={handleLoginOrRegister} className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-ink block mb-1">Admin Username or Email</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. admin@gmail.com or demo.admin"
                className="w-full border border-ink/20 rounded-xl p-3 text-sm focus:border-forest focus:ring-1 focus:ring-forest outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-ink">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(null); setSuccess(null); }}
                    className="text-[11px] font-bold text-mango hover:underline"
                  >
                    Forgot Password? (पासवर्ड भूल गए?)
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full border border-ink/20 rounded-xl p-3 pr-10 text-sm focus:border-forest focus:ring-1 focus:ring-forest outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-ink/40 hover:text-ink text-sm"
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-mango text-forest font-bold rounded-xl py-3.5 text-sm hover:opacity-95 shadow-md disabled:opacity-50 transition-all mt-2"
            >
              {loading ? 'Processing...' : mode === 'login' ? 'Log in to Dashboard →' : 'Register Admin Account ✓'}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  setError(null)
                  setSuccess(null)
                }}
                className="text-xs text-forest hover:underline font-semibold"
              >
                {mode === 'login' ? 'New admin? Register account' : 'Already registered? Log in'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
