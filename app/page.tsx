'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { ensureSession, saveSession } from '@/lib/session'

export default function Home() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await ensureSession()
      const { data: code, error: rpcError } = await supabase.rpc('create_room', {
        p_name: name,
      })
      if (rpcError) throw rpcError
      const roomCode = code as string

      const { data: sessionData } = await supabase.auth.getSession()
      const userId = sessionData.session?.user.id
      const { data: room } = await supabase
        .from('rooms')
        .select('id')
        .eq('code', roomCode)
        .single()
      const { data: player } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', room!.id)
        .eq('user_id', userId!)
        .single()

      saveSession({
        code: roomCode,
        playerId: player!.id,
        name: name || 'Jugador',
        team: player!.team,
        isHost: player!.is_host,
      })
      router.push(`/room/${roomCode}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear la sala')
      setLoading(false)
    }
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const code = joinCode.trim().toUpperCase()
    if (!code) return
    router.push(`/play/${code}`)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-5xl font-black text-white tracking-tight">
            Caras y Gestos
            <span className="block text-3xl text-purple-300">Live</span>
          </h1>
          <p className="mt-3 text-slate-300">
            El clásico juego de palabras por equipos, en vivo y multijugador.
          </p>
        </div>

        <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/10 p-6 space-y-6">
          <form onSubmit={handleCreate} className="space-y-3">
            <label className="block text-sm font-semibold text-slate-200">
              Tu nombre
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Alex"
              className="w-full rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold py-3 transition"
            >
              {loading ? 'Creando sala…' : 'Crear sala'}
            </button>
          </form>

          <div className="flex items-center gap-3 text-slate-400 text-sm">
            <div className="h-px flex-1 bg-white/15" />
            o únete con un código
            <div className="h-px flex-1 bg-white/15" />
          </div>

          <form onSubmit={handleJoin} className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="CÓDIGO"
              maxLength={6}
              className="flex-1 rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-white placeholder-slate-400 uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            <button
              type="submit"
              className="rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-bold px-5 py-3 transition"
            >
              Unirme
            </button>
          </form>
        </div>

        {error && (
          <p className="text-center text-red-300 text-sm">{error}</p>
        )}
      </div>
    </main>
  )
}
