'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { ensureSession, getSession, saveSession } from '@/lib/session'
import { useRoomState } from '@/lib/useRoomState'
import type { LocalSession, Player, Room, Round } from '@/lib/types'

export default function PlayPage() {
  const params = useParams()
  const code = (params.code as string).toUpperCase()
  const { room, notFound, players, activeRound, loading } =
    useRoomState(code)

  const [me, setMe] = useState<LocalSession | null>(null)
  const [hydrated, setHydrated] = useState(false)

  const [name, setName] = useState('')
  const [team, setTeam] = useState<'A' | 'B' | ''>('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)

  useEffect(() => {
    setMe(getSession())
    setHydrated(true)
  }, [])

  const myPlayer =
    me && me.code === code
      ? players.find((p) => p.id === me.playerId)
      : undefined
  const joined = hydrated && !!me && me.code === code && !!me.playerId

  const teamACount = players.filter((p) => p.team === 'A').length
  const teamBCount = players.filter((p) => p.team === 'B').length
  const suggestedTeam: 'A' | 'B' = teamACount <= teamBCount ? 'A' : 'B'
  const selectedTeam = team || suggestedTeam

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    setJoinError(null)
    if (!name.trim()) {
      setJoinError('Escribe tu nombre')
      return
    }
    setJoining(true)
    try {
      await ensureSession()
      const { data: playerId, error: rpcError } = await supabase.rpc(
        'join_room',
        { p_code: code, p_name: name.trim(), p_team: selectedTeam }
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
        team: (player as Player).team,
        isHost: (player as Player).is_host,
      })
      setMe({
        code,
        playerId: playerId as string,
        name: name.trim(),
        team: (player as Player).team,
        isHost: (player as Player).is_host,
      })
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Error al unirse'
      )
    } finally {
      setJoining(false)
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <p className="text-xl animate-pulse">Cargando…</p>
      </main>
    )
  }
  if (notFound || !room) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-4">
        <div className="text-center space-y-4">
          <p className="text-xl">Sala no encontrada. Revisa el código.</p>
          <a href="/" className="text-purple-300 underline">
            Volver al inicio
          </a>
        </div>
      </main>
    )
  }

  // ---- Lobby: unirse ----
  if (!joined) {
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
              disabled={joining}
              className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold py-3 transition"
            >
              {joining ? 'Uniéndote…' : 'Unirme a la sala'}
            </button>
          </form>

          {joinError && (
            <p className="text-center text-red-300 text-sm">{joinError}</p>
          )}
        </div>
      </main>
    )
  }

  // ---- Ya unido ----
  if (room.status === 'finished') {
    return (
      <FinishedView
        players={players}
        scoreA={room.score_a}
        scoreB={room.score_b}
      />
    )
  }

  const isActor = (myPlayer?.id ?? me?.playerId) === room.current_actor_id

  if (room.status === 'lobby') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-white p-4 gap-6">
        <h1 className="text-4xl font-black">
          ¡Estás dentro, {myPlayer?.name ?? me?.name}!
        </h1>
        <p className="text-slate-300 text-lg">
          Equipo{' '}
          <b className="text-purple-300">
            {myPlayer?.team ?? me?.team}
          </b>{' '}
          {players.length} jugador{players.length === 1 ? '' : 'es'} en sala
        </p>
        <p className="text-slate-400 animate-pulse">
          Esperando a que el host empiece…
        </p>
      </main>
    )
  }

  // ---- Partida en curso ----
  return isActor ? (
    <ActorView room={room} round={activeRound} />
  ) : (
    <WaitingView
      players={players}
      actorId={room.current_actor_id}
      timerEndsAt={room.timer_ends_at}
      turnSeconds={room.turn_seconds}
      scoreA={room.score_a}
      scoreB={room.score_b}
    />
  )
}

type Difficulty = 'easy' | 'medium' | 'hard'

interface Candidate {
  id: number
  text: string
  difficulty: Difficulty
}

const DIFF_STYLE: Record<
  Difficulty,
  { label: string; pts: number; card: string; badge: string }
> = {
  easy: {
    label: 'Fácil',
    pts: 1,
    card: 'bg-emerald-600/30 border-emerald-400/60 hover:bg-emerald-600/60',
    badge: 'bg-emerald-500',
  },
  medium: {
    label: 'Medio',
    pts: 2,
    card: 'bg-sky-600/30 border-sky-400/60 hover:bg-sky-600/60',
    badge: 'bg-sky-500',
  },
  hard: {
    label: 'Difícil',
    pts: 3,
    card: 'bg-red-600/30 border-red-400/60 hover:bg-red-600/60',
    badge: 'bg-red-500',
  },
}

function ActorView({
  room,
  round,
}: {
  room: Room
  round: Round | null
}) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null)
  const [word, setWord] = useState<{
    text: string
    difficulty: Difficulty
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    let cancelled = false
    setCandidates(null)
    setWord(null)
    setError(null)
    if (!round) return
    const r = round
    async function load() {
      if (r.current_word_id == null) {
        const { data, error: rpcError } = await supabase.rpc(
          'get_candidate_words',
          { p_room_id: room.id }
        )
        if (cancelled) return
        if (rpcError) {
          setError(rpcError.message)
          return
        }
        setCandidates((data as Candidate[]) ?? [])
      } else {
        const { data, error: rpcError } = await supabase.rpc(
          'get_current_word_info',
          { p_room_id: room.id }
        )
        if (cancelled) return
        if (rpcError) {
          setError(rpcError.message)
          return
        }
        setWord((data as { text: string; difficulty: Difficulty }) ?? null)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [room.id, round?.id, round?.current_word_id])

  async function pick(c: Candidate) {
    setBusy(true)
    setError(null)
    try {
      const { error: rpcError } = await supabase.rpc('choose_word', {
        p_room_id: room.id,
        p_word_id: c.id,
      })
      if (rpcError) throw rpcError
      setWord({ text: c.text, difficulty: c.difficulty })
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (
        msg.includes('turn_expired') ||
        msg.includes('not_your_turn') ||
        msg.includes('already_chosen')
      ) {
        setError('Turno terminado')
      } else {
        setError(msg || 'Error')
      }
    } finally {
      setBusy(false)
    }
  }

  const remaining = room.timer_ends_at
    ? Math.max(
        0,
        Math.ceil((new Date(room.timer_ends_at).getTime() - now) / 1000)
      )
    : room.turn_seconds

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-950 text-white p-4 gap-6">
      <p className="text-xl text-slate-300 uppercase tracking-widest">
        Tu turno — elige una palabra y haz actuar a tu equipo
      </p>

      <div
        className={`w-20 h-20 rounded-full flex items-center justify-center text-3xl font-black border-8 ${
          remaining <= 10
            ? 'border-red-500 text-red-400'
            : 'border-emerald-500 text-white'
        }`}
      >
        {remaining}
      </div>

      {error ? (
        <p className="text-4xl font-black text-red-400 text-center">
          {error}
        </p>
      ) : word ? (
        <>
          <p className="text-slate-300 uppercase tracking-widest">
            Actúa esta palabra:
          </p>
          <span
            className={`${DIFF_STYLE[word.difficulty].badge} text-white text-sm font-bold px-3 py-1 rounded-full`}
          >
            {DIFF_STYLE[word.difficulty].label} ·{' '}
            {DIFF_STYLE[word.difficulty].pts} pt
            {DIFF_STYLE[word.difficulty].pts > 1 ? 's' : ''}
          </span>
          <h1 className="text-6xl md:text-8xl font-black text-center leading-tight break-words">
            {word.text}
          </h1>
        </>
      ) : candidates === null ? (
        <p className="text-3xl animate-pulse text-slate-300">
          Cargando palabras…
        </p>
      ) : candidates.length === 0 ? (
        <p className="text-2xl text-slate-300">
          Elige una palabra para empezar tu turno
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl">
          {candidates.map((c) => {
            const d = DIFF_STYLE[c.difficulty]
            return (
              <button
                key={c.id}
                onClick={() => pick(c)}
                disabled={busy}
                className={`rounded-2xl border-2 ${d.card} disabled:opacity-40 text-white font-black py-8 px-4 transition flex flex-col items-center gap-2`}
              >
                <span className="text-xl md:text-2xl leading-tight">
                  {c.text}
                </span>
                <span
                  className={`${d.badge} text-xs font-bold px-2 py-0.5 rounded-full`}
                >
                  {d.label} · {d.pts} pt{d.pts > 1 ? 's' : ''}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {!error && !word && candidates !== null && candidates.length > 0 && (
        <p className="text-slate-400 text-sm">
          Toca una palabra para empezar a actuar
        </p>
      )}
    </main>
  )
}

function WaitingView({
  players,
  actorId,
  timerEndsAt,
  turnSeconds,
  scoreA,
  scoreB,
}: {
  players: Player[]
  actorId: string | null
  timerEndsAt: string | null
  turnSeconds: number
  scoreA: number
  scoreB: number
}) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const remaining = timerEndsAt
    ? Math.max(
        0,
        Math.ceil((new Date(timerEndsAt).getTime() - now) / 1000)
      )
    : turnSeconds

  const actor = players.find((p) => p.id === actorId)

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-white p-4 gap-8">
      <p className="text-slate-400 uppercase tracking-widest">
        Turno de
      </p>
      <h1 className="text-5xl font-black text-purple-300">
        {actor?.name ?? '…'}
      </h1>
      <p className="text-slate-400">
        Equipo {actor?.team ?? '—'} está actuando…
      </p>

      <div
        className={`w-28 h-28 rounded-full flex items-center justify-center text-5xl font-black border-8 ${
          remaining <= 10
            ? 'border-red-500 text-red-400'
            : 'border-purple-500 text-white'
        }`}
      >
        {remaining}
      </div>

      <div className="grid grid-cols-2 gap-4 w-full max-w-xs">
        <div className="rounded-2xl bg-blue-600/20 border border-blue-400/30 p-4 text-center">
          <p className="text-blue-300 font-bold">Equipo A</p>
          <p className="text-4xl font-black">{scoreA}</p>
        </div>
        <div className="rounded-2xl bg-red-600/20 border border-red-400/30 p-4 text-center">
          <p className="text-red-300 font-bold">Equipo B</p>
          <p className="text-4xl font-black">{scoreB}</p>
        </div>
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
    <main className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white p-4 gap-6">
      <h1 className="text-5xl font-black text-yellow-300">
        ¡Partida terminada!
      </h1>
      <p className="text-2xl">
        Gana <span className="font-black text-purple-300">{winner}</span> — A:{' '}
        {scoreA} · B: {scoreB}
      </p>
      <ol className="w-full max-w-sm space-y-2">
        {ranking.map((p, i) => (
          <li
            key={p.id}
            className="flex justify-between rounded-xl bg-white/5 border border-white/10 px-4 py-2"
          >
            <span>
              {i + 1}. {p.name}{' '}
              <span className="text-slate-400">(Equipo {p.team})</span>
            </span>
            <b>{p.score} pts</b>
          </li>
        ))}
      </ol>
    </main>
  )
}
