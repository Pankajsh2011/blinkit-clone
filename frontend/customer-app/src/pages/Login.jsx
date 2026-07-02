import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api.js'

export default function Login() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [mode, setMode] = useState('login')
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      const res = mode === 'login'
        ? await api.login({ phone, password })
        : await api.register({ name, phone, password, role: 'customer' })
      localStorage.setItem('token', res.access_token)
      localStorage.setItem('customer_id', res.user_id)
      navigate('/')
    } catch (e2) {
      setError(e2.message)
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm mx-auto bg-white rounded-xl2 border border-ink/10 p-6">
      <h2 className="text-xl font-bold mb-4">{mode === 'login' ? 'Log in' : 'Create account'}</h2>
      {mode === 'register' && (
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
      )}
      <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
      <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Password" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
      {error && <p className="text-red-600 text-xs mb-3">{error}</p>}
      <button className="w-full bg-mango text-forest font-semibold rounded-xl2 py-2.5 mb-2">
        {mode === 'login' ? 'Log in' : 'Sign up'}
      </button>
      <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="w-full text-xs text-forest underline">
        {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
      </button>
    </form>
  )
}
