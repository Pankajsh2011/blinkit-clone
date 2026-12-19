import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { auth } from '../lib/firebase.js'
import { updateProfile } from 'firebase/auth'
import { sendSmsOtp, verifySmsOtp, sendEmailOtp, verifyEmailOtp } from '../lib/smsGateway.js'

export default function Login() {
  const [authTab, setAuthTab] = useState('otp') // 'otp' | 'email_otp'
  const [useEmailPassword, setUseEmailPassword] = useState(false)
  const [mode, setMode] = useState('login') // 'login' | 'register'

  const [otpPhone, setOtpPhone] = useState('')
  const [otpEmail, setOtpEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [devOtpHint, setDevOtpHint] = useState('')
  const [otpBusy, setOtpBusy] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')

  const [error, setError] = useState(null)
  const [msg, setMsg] = useState(null)
  const navigate = useNavigate()
  const { user, loginWithEmail, registerWithEmail, loginWithPhoneOtp, loginWithEmailOtp } = useAuth()

  useEffect(() => {
    if (user) {
      navigate('/')
    }
  }, [user, navigate])

  useEffect(() => {
    // Clear states on mode/tab change
    setError(null)
    setMsg(null)
    setOtpSent(false)
    setOtpCode('')
    setDevOtpHint('')
  }, [mode, authTab, useEmailPassword])

  async function handleSendPhoneOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setDevOtpHint('')
    setOtpBusy(true)
    try {
      const res = await sendSmsOtp(otpPhone, 'FreshTokry')
      setOtpSent(true)
      setMsg(`OTP ${res.phone} par bhej diya gaya hai!`)
      if (res.devOtp) setDevOtpHint(res.devOtp)
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyPhoneOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setOtpBusy(true)
    try {
      await verifySmsOtp(otpPhone, otpCode)
      await loginWithPhoneOtp(otpPhone)
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleSendEmailOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setDevOtpHint('')
    setOtpBusy(true)
    try {
      const res = await sendEmailOtp(otpEmail, 'FreshTokry')
      setOtpSent(true)
      setMsg(`OTP ${res.email || otpEmail.trim()} par bhej diya gaya hai!`)
      if (res.devOtp) setDevOtpHint(res.devOtp)
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyEmailOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setOtpBusy(true)
    try {
      await verifyEmailOtp(otpEmail, otpCode)
      await loginWithEmailOtp(otpEmail)
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleEmailSubmit(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    try {
      if (mode === 'login') {
        const loggedUser = await loginWithEmail(email, password)
        if (!loggedUser.emailVerified && loggedUser.email !== 'demo.customer@freshtokry.com') {
          throw new Error("Please verify your email first. Check your Gmail inbox for the verification link.")
        }
        navigate('/')
      } else {
        if (!phone || phone.trim().length < 10) {
          throw new Error("Please enter a valid 10-digit mobile number.")
        }
        if (!address || address.trim().length < 5) {
          throw new Error("Please enter your complete delivery address.")
        }
        const registered = await registerWithEmail(name, email, password, phone, address)
        if (registered?.emailVerified) {
          setMsg("Account registration / restoration successful! Aap abhi directly login kar sakte hain.")
        } else {
          setMsg("Registration successful! We have sent a verification link to your Gmail. Please click the link before logging in.")
        }
        setMode('login')
      }
    } catch (e2) {
      setError(e2.message)
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setError("Please enter your email address first to reset password.")
      return
    }
    try {
      const { sendPasswordResetEmail } = await import('firebase/auth')
      await sendPasswordResetEmail(auth, email)
      setMsg("Password reset link has been sent to your email!")
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="max-w-sm mx-auto bg-white rounded-xl2 border border-ink/10 p-6 shadow-sm mt-10">
      <div className="flex flex-col items-center mb-4">
        <img src="/logo.png" alt="FreshTokry" className="w-20 h-20 object-contain rounded-full shadow-md mb-2 bg-white p-0.5" />
        <h2 className="text-2xl font-bold text-ink">
          {authTab === 'otp' ? 'Mobile OTP Login' : (mode === 'login' ? 'Log in' : 'Create account')}
        </h2>
        <p className="text-xs text-ink/60 mt-0.5">Fresh Vegis &amp; Groceries in Minutes</p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-4">
        <button
          type="button"
          onClick={() => setAuthTab('otp')}
          className={`py-2 text-xs font-bold rounded-lg transition-all ${authTab === 'otp' ? 'bg-forest text-cream shadow-sm' : 'text-ink/70 hover:text-ink'}`}
        >
          📱 Mobile OTP
        </button>
        <button
          type="button"
          onClick={() => { setAuthTab('email_otp'); setUseEmailPassword(false); }}
          className={`py-2 text-xs font-bold rounded-lg transition-all ${authTab === 'email_otp' ? 'bg-forest text-cream shadow-sm' : 'text-ink/70 hover:text-ink'}`}
        >
          📧 Email OTP
        </button>
      </div>
      
      {msg && <p className="text-green-700 bg-green-50 p-2.5 rounded-lg text-xs font-semibold mb-4 border border-green-200">{msg}</p>}
      {devOtpHint && (
        <p className="text-amber-800 bg-amber-50 p-2.5 rounded-lg text-xs font-bold mb-4 border border-amber-200">
          Dev / Mock OTP: <span className="font-mono text-sm tracking-widest">{devOtpHint}</span>
        </p>
      )}
      {error && <p className="text-red-700 bg-red-50 p-2.5 rounded-lg text-xs font-semibold mb-4 border border-red-200">{error}</p>}

      {authTab === 'otp' ? (
        !otpSent ? (
          <form onSubmit={handleSendPhoneOtp}>
            <input
              type="tel"
              value={otpPhone}
              onChange={(e) => setOtpPhone(e.target.value)}
              placeholder="10-digit Mobile Number *"
              maxLength={13}
              className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-4 outline-none focus:border-forest"
              required
            />
            <button
              disabled={otpBusy}
              className="w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm hover:opacity-90 shadow-sm disabled:opacity-60"
            >
              {otpBusy ? 'Sending OTP...' : 'Send OTP 📱'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyPhoneOtp}>
            <p className="text-xs text-ink/70 mb-2">
              OTP sent to <strong>{otpPhone}</strong>{' '}
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtpCode(''); setDevOtpHint(''); }}
                className="text-forest font-bold underline ml-1"
              >
                Change
              </button>
            </p>
            <input
              type="text"
              inputMode="numeric"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              className="w-full border border-ink/20 rounded-lg p-3 text-center tracking-widest font-mono text-base mb-4 outline-none focus:border-forest"
              required
            />
            <button
              disabled={otpBusy}
              className="w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
            >
              {otpBusy ? 'Verifying...' : 'Verify & Log in ✓'}
            </button>
            <button
              type="button"
              onClick={handleSendPhoneOtp}
              disabled={otpBusy}
              className="w-full text-xs text-forest font-bold hover:underline py-2"
            >
              Resend OTP
            </button>
          </form>
        )
      ) : !useEmailPassword ? (
        !otpSent ? (
          <>
            <form onSubmit={handleSendEmailOtp}>
              <input
                type="email"
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                placeholder="Enter Your Email *"
                className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-4 outline-none focus:border-forest"
                required
              />
              <button
                disabled={otpBusy}
                className="w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm hover:opacity-90 shadow-sm disabled:opacity-60"
              >
                {otpBusy ? 'Sending OTP...' : 'Send OTP 📧'}
              </button>
            </form>
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setUseEmailPassword(true)}
                className="text-xs text-forest font-semibold hover:underline"
              >
                Use Email & Password instead
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleVerifyEmailOtp}>
            <p className="text-xs text-ink/70 mb-2">
              OTP sent to <strong>{otpEmail}</strong>{' '}
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtpCode(''); setDevOtpHint(''); }}
                className="text-forest font-bold underline ml-1"
              >
                Change
              </button>
            </p>
            <input
              type="text"
              inputMode="numeric"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              className="w-full border border-ink/20 rounded-lg p-3 text-center tracking-widest font-mono text-base mb-4 outline-none focus:border-forest"
              required
            />
            <button
              disabled={otpBusy}
              className="w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
            >
              {otpBusy ? 'Verifying...' : 'Verify & Log in ✓'}
            </button>
            <button
              type="button"
              onClick={handleSendEmailOtp}
              disabled={otpBusy}
              className="w-full text-xs text-forest font-bold hover:underline py-2"
            >
              Resend OTP
            </button>
          </form>
        )
      ) : (
        <>
          <form onSubmit={handleEmailSubmit}>
            {mode === 'register' && (
              <>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name *" className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest" required />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number (10 digits) *" maxLength={10} className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest" required />
                <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Complete Delivery Address (Flat/House No, Area, City) *" rows={2} className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest" required />
              </>
            )}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest" required />
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Password" className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-2 outline-none focus:border-forest" required />
            
            {mode === 'login' && (
              <div className="flex justify-end mb-4">
                <button type="button" onClick={handleForgotPassword} className="text-xs text-forest hover:underline font-semibold">Forgot Password?</button>
              </div>
            )}
            
            <button className={`w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm mb-2 hover:opacity-90 shadow-sm ${mode === 'register' ? 'mt-3' : ''}`}>
              {mode === 'login' ? 'Log in' : 'Sign up & Get Verification Link'}
            </button>
          </form>

          <div className="mt-6 text-center space-y-2">
            <div>
              <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="text-sm text-forest font-bold hover:underline">
                {mode === 'login' ? 'New to FreshTokry? Create an account' : 'Already have an account? Log in'}
              </button>
            </div>
            <div>
              <button type="button" onClick={() => setUseEmailPassword(false)} className="text-xs text-ink/60 hover:text-forest font-semibold hover:underline">
                ← Back to Email OTP
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
