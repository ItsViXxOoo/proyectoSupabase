import { supabase } from './supabase/client'
import type { LocalSession } from './types'

const SESSION_KEY = 'caras-gestos:session'

export async function ensureSession() {
  const { data } = await supabase.auth.getSession()
  if (data.session) return data.session
  const { data: anon, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return anon.session
}

export function saveSession(s: LocalSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s))
}

export function getSession(): LocalSession | null {
  if (typeof window === 'undefined') return null
  const raw = localStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as LocalSession
  } catch {
    return null
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}
