'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from '@/lib/supabase/client'
import { getSession } from '@/lib/session'
import { useRoomState } from '@/lib/useRoomState'
import type { LocalSession, Player } from '@/lib/types'

export default function RoomPage() {
  const params = useParams()
  const code = (params.code as string).toUpperCase()
  const { room, notFound, players, loading } = useRoomState(code)

  const [me, setMe] = useState<LocalSession | null>(null)
  const [origin, setOrigin] = useState('')
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const autoEndedFor = useRef<string | null>(null)

  useEffect(() => {
    setMe(getSession())
    setOrigin(window.location.origin)
  }, [])

  const isHost = !!me && me.code === code && me.isHost
  const status = room?.status ?? 'lobby'

  // Reloj del timer (solo para mostrar)
  useEffect(() => {
    if (status !== 'playing') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [status])

  const remaining =
    room?.timer_ends_at != null
      ? Math.max(
          0,
          Math.ceil(
            (new Date(room.timer_ends_at).getTime() - now) / 1000
          )
        )
      : 0

  async function callRpc(fn: string, args: Record<string, unknown> = {}) {
    setBusy(true)
    setError(null)
    try {
      const { error: rpcError } = await supabase.rpc(fn, {
        p_room_id: room!.id,
        ...args,
      })
      if (rpcError) throw rpcError
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  // El host corre el timer: cuando llega a 0 → end_turn
  useEffect(() => {
    if (
      status !== 'playing' ||
      !isHost ||
      !room?.timer_ends_at ||
      remaining > 0
    )
      return
    const key = room.timer_ends_at
    if (autoEndedFor.current === key) return
    autoEndedFor.current = key
    callRpc('end_turn')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, isHost, room?.timer_ends_at, remaining])

  if (loading || !room) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <p className="text-xl animate-pulse">
          {notFound ? 'Sala no encontrada' : 'Cargando sala…'}
        </p>
      </main>
    )
  }

  const teamA = players.filter((p) => p.team === 'A')
  const teamB = players.filter((p) => p.team === 'B')
  const scoreA = room.score_a
  const scoreB = room.score_b
  const actor = players.find((p) => p.id === room.current_actor_id)
  const canStart =
    teamA.length >= 1 && teamB.length >= 1 && players.length >= 2

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {error && (
          <p className="text-center text-red-300 bg-red-950/50 rounded-xl py-2">
            {error}
          </p>
        )}

        {status === 'lobby' && (
          <>
            <header className="text-center">
              <p className="text-slate-400 text-sm uppercase tracking-widest">
                Código de sala
              </p>
              <h1 className="text-7xl font-black tracking-widest text-purple-300">
                {room.code}
              </h1>
              <p className="mt-2 text-slate-300">
                Escanea el QR para unirte desde tu celular
              </p>
            </header>

            <div className="flex flex-col md:flex-row gap-6 items-center justify-center">
              <div className="rounded-2xl bg-white p-4">
                <QRCodeSVG
                  value={`${origin}/play/${code}`}
                  size={220}
                  level="M"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 w-full md:w-auto">
                {(['A', 'B'] as const).map((team) => {
                  const list = team === 'A' ? teamA : teamB
                  return (
                    <div
                      key={team}
                      className="rounded-2xl bg-white/5 border border-white/10 p-4 min-w-44"
                    >
                      <h2 className="text-lg font-bold mb-2">
                        Equipo {team}
                      </h2>
                      <ul className="space-y-1 text-slate-200">
                        {list.map((p) => (
                          <li key={p.id}>
                            {p.name}
                            {p.is_host && ' 👑'}
                          </li>
                        ))}
                        {list.length === 0 && (
                          <li className="text-slate-500 text-sm">
                            Vacío
                          </li>
                        )}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </div>

            {isHost ? (
              <div className="text-center space-y-3">
                <button
                  onClick={() => callRpc('start_game')}
                  disabled={busy || !canStart}
                  className="rounded-2xl bg-green-600 hover:bg-green-500 disabled:opacity-40 text-white text-xl font-black px-10 py-4 transition"
                >
                  EMPEZAR PARTIDA
                </button>
                {!canStart && (
                  <p className="text-slate-400 text-sm">
                    Se necesita al menos 1 jugador por equipo
                  </p>
                )}
              </div>
            ) : (
              <p className="text-center text-slate-400">
                Esperando a que el host empiece…
              </p>
            )}
          </>
        )}

        {status === 'playing' && (
          <>
            <div className="text-center">
              <p className="text-slate-400 text-sm uppercase tracking-widest">
                Turno de
              </p>
              <h1 className="text-5xl font-black text-purple-300">
                {actor?.name ?? '…'}
              </h1>
              <p className="text-slate-400">
                Equipo {actor?.team ?? '—'} · Turno #{room.turn_number}
              </p>
              {actor?.is_host && (
                <p className="mt-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 px-4 py-2 text-sm">
                  Te toca actuar — abre{' '}
                  <b>/play/{room.code}</b> en tu celular para elegir palabra
                </p>
              )}
            </div>

            <div className="flex items-center justify-center">
              <div
                className={`w-36 h-36 rounded-full flex items-center justify-center text-6xl font-black border-8 ${
                  remaining <= 10
                    ? 'border-red-500 text-red-400'
                    : 'border-purple-500 text-white'
                }`}
              >
                {remaining}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
              <div className="rounded-2xl bg-blue-600/20 border border-blue-400/30 p-4 text-center">
                <p className="text-blue-300 font-bold">Equipo A</p>
                <p className="text-4xl font-black">{scoreA}</p>
              </div>
              <div className="rounded-2xl bg-red-600/20 border border-red-400/30 p-4 text-center">
                <p className="text-red-300 font-bold">Equipo B</p>
                <p className="text-4xl font-black">{scoreB}</p>
              </div>
            </div>

            {isHost && (
              <div className="space-y-4">
                <p className="text-center text-slate-300 font-semibold">
                  ¿Qué equipo adivinó la palabra?
                </p>
                <div className="flex justify-center gap-4">
                  <button
                    onClick={() => callRpc('award_point', { p_team: 'A' })}
                    disabled={busy}
                    className="rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 disabled:opacity-40 text-white font-black text-lg px-8 py-4 transition"
                  >
                    ✅ Equipo A anotó
                  </button>
                  <button
                    onClick={() => callRpc('award_point', { p_team: 'B' })}
                    disabled={busy}
                    className="rounded-2xl bg-red-600 hover:bg-red-500 active:scale-95 disabled:opacity-40 text-white font-black text-lg px-8 py-4 transition"
                  >
                    ✅ Equipo B anotó
                  </button>
                </div>
                <p className="text-center text-slate-500 text-xs">
                  Si nadie adivinó, no toques nada y termina el turno.
                </p>
                <div className="flex justify-center gap-4">
                  <button
                    onClick={() => callRpc('end_turn')}
                    disabled={busy}
                    className="rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold px-6 py-3 transition"
                  >
                    Terminar turno
                  </button>
                  <button
                    onClick={() => callRpc('finish_game')}
                    disabled={busy}
                    className="rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-bold px-6 py-3 transition"
                  >
                    Terminar juego
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {status === 'finished' && (
          <FinishedView players={players} scoreA={scoreA} scoreB={scoreB} />
        )}
      </div>
    </main>
  )
}

function FinishedView({
  players,
  scoreA,
  scoreB,
}: {
  players: Player[]
  scoreA: number
  scoreB: number
}) {
  const ranking = [...players].sort((a, b) => b.score - a.score)
  const winner =
    scoreA === scoreB ? 'Empate' : scoreA > scoreB ? 'Equipo A' : 'Equipo B'

  return (
    <div className="text-center space-y-6">
      <h1 className="text-5xl font-black text-yellow-300">¡Partida terminada!</h1>
      <p className="text-2xl">
        Gana <span className="font-black text-purple-300">{winner}</span> — A:{' '}
        {scoreA} · B: {scoreB}
      </p>
      <ol className="max-w-sm mx-auto space-y-2 text-left">
        {ranking.map((p, i) => (
          <li
            key={p.id}
            className="flex justify-between rounded-xl bg-white/5 border border-white/10 px-4 py-2"
          >
            <span>
              {i + 1}. {p.name}{' '}
              <span className="text-slate-400">
                (Equipo {p.team})
              </span>
            </span>
            <b>{p.score} pts</b>
          </li>
        ))}
      </ol>
    </div>
  )
}
