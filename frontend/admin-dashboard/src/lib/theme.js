import { db } from './firebase.js'
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'

export const THEMES = [
  { id: 'fresh-green', name: 'Fresh Green', desc: 'Current Forest+Mango identity, richer gradients ke saath', swatch: '#0F3D2E', accent: '#F4A100' },
  { id: 'dark-premium', name: 'Dark Premium', desc: 'Dark charcoal-green + gold, premium food look', swatch: '#0B1F17', accent: '#FFB000' },
  { id: 'clean-minimal', name: 'Clean Minimal', desc: 'White + blue, saaf-suthra professional design', swatch: '#1D4ED8', accent: '#F59E0B' },
  { id: 'bold-market', name: 'Bold Market', desc: 'Red + orange, bade offers aur sales focus', swatch: '#B91C1C', accent: '#F97316' },
]

export function applyTheme(id) {
  document.documentElement.dataset.theme = id
  try { localStorage.setItem('freshtokry_theme', id) } catch (e) {}
}

export function initTheme() {
  const saved = localStorage.getItem('freshtokry_theme')
  if (saved) applyTheme(saved)
  try {
    return onSnapshot(doc(db, 'settings', 'designTheme'), (s) => {
      const t = s.data()?.themeId
      if (t) applyTheme(t)
    }, () => {})
  } catch (e) { return () => {} }
}

export async function saveTheme(id) {
  applyTheme(id)
  await setDoc(doc(db, 'settings', 'designTheme'), { themeId: id, updatedAt: serverTimestamp() }, { merge: true })
}
