'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { ensureSession, getSession, saveSession } from '@/lib/session'
import type { Player, Room } from '@/lib/types'

export default function PlayPage() {
  const params = useParams()
  const code = (params.code as string).toUpperCase()

  const [room, setRoom] = useState<Room | null>(null)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [players, setPlayers] = useState<Player[]>([])

  const [name, setName] = useState('')
  const [team, setTeam] = useState<'A' | 'B' | ''>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [joined, setJoined] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data: roomData, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', code)
        .single()
      if (cancelled) return
      if (roomErr || !roomData) {
        setRoomError('Sala no encontrada. Revisa el código.')
        return
      }
      const r = roomData as Room
      setRoom(r)
      const { data: playersData } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', r.id)
        .order('joined_at')
      if (!cancelled) setPlayers((playersData as Player[]) ?? [])

      const existing = getSession()
      if (existing && existing.code === code) {
        const me = (playersData as Player[])?.find(
          (p) => p.id === existing.playerId
        )
        if (me) setJoined(true)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [code])

  const teamACount = players.filter((p) => p.team === 'A').length
  const teamBCount = players.filter((p) => p.team === 'B').length
  const suggestedTeam: 'A' | 'B' =
    teamACount <= teamBCount ? 'A' : 'B'
  const selectedTeam = team || suggestedTeam

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Escribe tu nombre')
      return
    }
    setLoading(true)
    try {
      await ensureSession()
      const { data: playerId, error: rpcError } = await supabase.rpc(
        'join_room',
        {
          p_code: code,
          p_name: name.trim(),
          p_team: selectedTeam,
        }
      )
      if (rpcError) throw rpcError

      const { data: player } = await supabase
        .from('players')
        .select('*')
        .eq('id', playerId as string)
        .single()

      saveSession({
        code,
        playerId: playerId as string,
        name: name.trim(),
        team: player!.team,
        isHost: player!.is_host,
      })
      setJoined(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al unirse')
    } finally {
      setLoading(false)
    }
  }

  if (roomError) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-4">
        <div className="text-center space-y-4">
          <p className="text-xl">{roomError}</p>
          <a href="/" className="text-purple-300 underline">
            Volver al inicio
          </a>
        </div>
      </main>
    )
  }
  if (!room) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <p className="text-xl animate-pulse">Cargando…</p>
      </main>
    )
  }

  if (joined) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-white p-4">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-black">¡Estás dentro!</h1>
          <p className="text-slate-300">
            Sala <span className="font-bold text-purple-300">{code}</span> —
            esperando a que el host empiece la partida…
          </p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-white p-4">
      <div className="w-full max-w-md rounded-2xl bg-white/10 backdrop-blur border border-white/10 p-6 space-y-6">
        <div className="text-center">
          <p className="text-slate-400 text-sm uppercase tracking-widest">
            Sala
          </p>
          <h1 className="text-5xl font-black tracking-widest text-purple-300">
            {code}
          </h1>
          <p className="mt-2 text-slate-300">
            {players.length} jugador{players.length === 1 ? '' : 'es'} dentro
          </p>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre"
            className="w-full rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400"
          />

          <div className="grid grid-cols-2 gap-3">
            {(['A', 'B'] as const).map((t) => (
              <label
                key={t}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 cursor-pointer transition ${
                  selectedTeam === t
                    ? 'bg-purple-600 border-purple-400'
                    : 'bg-white/5 border-white/15 hover:bg-white/10'
                }`}
              >
                <input
                  type="radio"
                  name="team"
                  className="accent-purple-400"
                  checked={selectedTeam === t}
                  onChange={() => setTeam(t)}
                />
                <span className="font-bold">Equipo {t}</span>
                <span className="text-slate-300 text-sm">
                  ({t === 'A' ? teamACount : teamBCount})
                </span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold py-3 transition"
          >
            {loading ? 'Uniéndote…' : 'Unirme a la sala'}
          </button>
        </form>

        {error && <p className="text-center text-red-300 text-sm">{error}</p>}
      </div>
    </main>
  )
}
