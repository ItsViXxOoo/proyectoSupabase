import { readFileSync } from 'node:fs'
const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => l.split('=', 2).map((s) => s.trim()))
)
const URL = env.NEXT_PUBLIC_SUPABASE_URL
const KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY

async function anonUser() {
  const r = await fetch(`${URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: '{}',
  })
  const d = await r.json()
  if (!d.access_token) throw new Error('anon signup failed: ' + JSON.stringify(d))
  return d.access_token
}

async function rpc(token, fn, args) {
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  const text = await r.text()
  if (!r.ok) return { error: text }
  try { return { data: JSON.parse(text) } } catch { return { data: text } }
}

async function rest(token, path) {
  const r = await fetch(`${URL}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  })
  return r.json()
}

const results = []
const check = (name, cond, extra = '') =>
  results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`)

const t1 = await anonUser()
const t2 = await anonUser()
const t3 = await anonUser()
const t4 = await anonUser()

// host crea sala
let r = await rpc(t1, 'create_room', { p_name: 'Host' })
check('create_room', !r.error, r.data || r.error)
const code = r.data

// joins
r = await rpc(t2, 'join_room', { p_code: code, p_name: 'P2', p_team: 'B' })
const p2 = r.data; check('join P2->B', !r.error)
await rpc(t3, 'join_room', { p_code: code, p_name: 'P3', p_team: 'A' })
await rpc(t4, 'join_room', { p_code: code, p_name: 'P4', p_team: 'B' })

// room data
const rooms = await rest(t1, `rooms?code=eq.${code}&select=id,status,current_actor_id,timer_ends_at,turn_number`)
const room = rooms[0]
check('room lobby', room?.status === 'lobby')

// start (host)
r = await rpc(t1, 'start_game', { p_room_id: room.id })
check('start_game', !r.error, r.error || '')

let rooms2 = await rest(t1, `rooms?id=eq.${room.id}&select=status,current_actor_id,turn_number,timer_ends_at`)
check('status playing', rooms2[0].status === 'playing')
check('timer set', !!rooms2[0].timer_ends_at)

const players = await rest(t1, `players?room_id=eq.${room.id}&select=id,name,team,score&order=joined_at`)
const actorId = rooms2[0].current_actor_id
const actor = players.find(p => p.id === actorId)
check('first actor is host (A)', actor?.name === 'Host', `actor=${actor?.name}`)

// word secrecy: need actor's token. Host is actor (t1).
r = await rpc(t1, 'get_current_word', { p_room_id: room.id })
check('actor sees word', !r.error && typeof r.data === 'string' && r.data.length > 0, r.data)
r = await rpc(t2, 'get_current_word', { p_room_id: room.id })
check('non-actor gets null', r.data === null, JSON.stringify(r.data))

// score + pass as actor
r = await rpc(t1, 'score_word', { p_room_id: room.id })
check('score_word returns word', !r.error && typeof r.data === 'string')
r = await rpc(t1, 'pass_word', { p_room_id: room.id })
check('pass_word returns word', !r.error && typeof r.data === 'string')

// non-actor cannot score
r = await rpc(t2, 'score_word', { p_room_id: room.id })
check('non-actor score blocked', !!r.error)

// end_turn rotation: expect P2 (team B)
r = await rpc(t1, 'end_turn', { p_room_id: room.id })
rooms2 = await rest(t1, `rooms?id=eq.${room.id}&select=current_actor_id,turn_number`)
const actor2 = players.find(p => p.id === rooms2[0].current_actor_id)
// refetch players (ids same)
check('turn2 -> P2 (B)', actor2?.name === 'P2', `actor=${actor2?.name}`)
check('turn_number=2', rooms2[0].turn_number === 2)

r = await rpc(t2, 'end_turn', { p_room_id: room.id }) // any player can end
rooms2 = await rest(t1, `rooms?id=eq.${room.id}&select=current_actor_id`)
const actor3 = players.find(p => p.id === rooms2[0].current_actor_id)
check('turn3 -> P3 (A)', actor3?.name === 'P3', `actor=${actor3?.name}`)

// finish
r = await rpc(t1, 'finish_game', { p_room_id: room.id })
check('finish_game', !r.error, r.error || '')
rooms2 = await rest(t1, `rooms?id=eq.${room.id}&select=status`)
check('status finished', rooms2[0].status === 'finished')

// scores check
const playersEnd = await rest(t1, `players?room_id=eq.${room.id}&select=name,score`)
check('host score=1', playersEnd.find(p=>p.name==='Host')?.score === 1)

console.log(results.join('\n'))
console.log('ROOM_CODE=' + code)
