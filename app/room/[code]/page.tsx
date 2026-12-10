'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { getSession } from '@/lib/session'
import type { Player, Room } from '@/lib/types'

export default function RoomPage() {
  const params = useParams()
  const code = (params.code as string).toUpperCase()
  const [room, setRoom] = useState<Room | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      await supabase.auth.getSession() // ensure client ready
      const { data: roomData, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', code)
        .single()
      if (cancelled) return
      if (roomErr || !roomData) {
        setError('Sala no encontrada')
        return
      }
      setRoom(roomData as Room)
      const { data: playersData } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', roomData.id)
        .order('joined_at')
      if (!cancelled) setPlayers((playersData as Player[]) ?? [])
    }
    load()
    return () => {
      cancelled = true
    }
  }, [code])

  const session = typeof window !== 'undefined' ? getSession() : null

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <p className="text-xl">{error}</p>
      </main>
    )
  }
  if (!room) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <p className="text-xl animate-pulse">Cargando sala…</p>
      </main>
    )
  }

  const teamA = players.filter((p) => p.team === 'A')
  const teamB = players.filter((p) => p.team === 'B')
  const isHost = session?.code === code && session?.isHost

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="text-center">
          <p className="text-slate-400 text-sm uppercase tracking-widest">
            Código de sala
          </p>
          <h1 className="text-6xl font-black tracking-widest text-purple-300">
            {room.code}
          </h1>
          <p className="mt-2 text-slate-400">
            {room.status === 'lobby' && 'Esperando jugadores…'}
            {room.status === 'playing' && `Turno #${room.turn_number} en curso`}
            {room.status === 'finished' && 'Partida terminada'}
          </p>
        </header>

        <div className="grid grid-cols-2 gap-4">
          {(['A', 'B'] as const).map((team) => {
            const list = team === 'A' ? teamA : teamB
            const score = list.reduce((s, p) => s + p.score, 0)
            return (
              <div
                key={team}
                className="rounded-2xl bg-white/5 border border-white/10 p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xl font-bold">
                    Equipo {team}
                  </h2>
                  <span className="text-2xl font-black text-purple-300">
                    {score}
                  </span>
                </div>
                <ul className="space-y-1">
                  {list.map((p) => (
                    <li
                      key={p.id}
                      className="flex justify-between text-slate-200"
                    >
                      <span>
                        {p.name}
                        {p.is_host && ' 👑'}
                      </span>
                      <span className="text-slate-400">{p.score} pts</span>
                    </li>
                  ))}
                  {list.length === 0 && (
                    <li className="text-slate-500 text-sm">Sin jugadores</li>
                  )}
                </ul>
              </div>
            )
          })}
        </div>

        {!isHost && (
          <p className="text-center text-slate-400 text-sm">
            Solo el host puede controlar la partida.
          </p>
        )}
      </div>
    </main>
  )
}
