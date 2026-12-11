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
  return (await r.json()).access_token
}
async function rpc(token, fn, args) {
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const t = await r.text()
  if (!r.ok) return { error: `${r.status} ${t}` }
  if (!t) return { data: null }
  try { return { data: JSON.parse(t) } } catch { return { data: t } }
}
async function rest(token, path) {
  const r = await fetch(`${URL}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  })
  return r.json()
}
const out = []
const check = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`)

const host = await anonUser()
const p2 = await anonUser()
const p3 = await anonUser()

let r = await rpc(host, 'create_room', { p_name: 'Host' })
const code = r.data
r = await rpc(p2, 'join_room', { p_code: code, p_name: 'P2', p_team: 'B' })
await rpc(p3, 'join_room', { p_code: code, p_name: 'P3', p_team: 'A' })
const room = (await rest(host, `rooms?code=eq.${code}&select=id`))[0]

await rpc(host, 'start_game', { p_room_id: room.id })

// primer actor = primer NO-host del equipo A (P3)
let rm0 = (await rest(host, `rooms?id=eq.${room.id}&select=current_actor_id`))[0]
const pl0 = await rest(host, `players?room_id=eq.${room.id}&select=id,name,is_host`)
check('actor1 es P3 (no-host A)', pl0.find(p => p.id === rm0.current_actor_id)?.name === 'P3')

// candidates solo para el actor (P3); host no es actor -> vacio
r = await rpc(p3, 'get_candidate_words', { p_room_id: room.id })
check('candidates=3 para actor', Array.isArray(r.data) && r.data.length === 3, JSON.stringify(r.data))
r = await rpc(host, 'get_candidate_words', { p_room_id: room.id })
check('candidates vacio para no-actor', Array.isArray(r.data) && r.data.length === 0, JSON.stringify(r.data))
r = await rpc(p2, 'get_candidate_words', { p_room_id: room.id })
check('candidates vacio para P2', Array.isArray(r.data) && r.data.length === 0, JSON.stringify(r.data))

// elegir palabra (como P3)
const cand = (await rpc(p3, 'get_candidate_words', { p_room_id: room.id })).data
const pick = cand[0]
r = await rpc(p3, 'choose_word', { p_room_id: room.id, p_word_id: pick.id })
check('choose_word ok', !r.error, r.error || '')
r = await rpc(p3, 'choose_word', { p_room_id: room.id, p_word_id: cand[1].id })
check('re-choose bloqueado', !!r.error, (r.error || '').slice(0, 60))
r = await rpc(p3, 'get_current_word', { p_room_id: room.id })
check('palabra elegida visible', r.data === pick.text, r.data)

// award_point: host puede, no-host no
r = await rpc(host, 'award_point', { p_room_id: room.id, p_team: 'B' })
check('host award B', !r.error, r.error || '')
r = await rpc(p2, 'award_point', { p_room_id: room.id, p_team: 'A' })
check('no-host award bloqueado', !!r.error)
r = await rpc(host, 'award_point', { p_room_id: room.id, p_team: 'X' })
check('team invalido bloqueado', !!r.error)
let rm = (await rest(host, `rooms?id=eq.${room.id}&select=score_a,score_b`))[0]
check('score_b=1 score_a=0', rm.score_b === 1 && rm.score_a === 0, JSON.stringify(rm))

// end_turn -> nuevo actor con nuevas candidatas
await rpc(host, 'end_turn', { p_room_id: room.id })
rm = (await rest(host, `rooms?id=eq.${room.id}&select=current_actor_id`))[0]
const players = await rest(host, `players?room_id=eq.${room.id}&select=id,name`)
const actorName = players.find(p => p.id === rm.current_actor_id)?.name
check('turno rota a P2', actorName === 'P2', actorName)

// score_word revocado
r = await rpc(host, 'score_word', { p_room_id: room.id })
check('score_word revocado', !!r.error)

await rpc(host, 'finish_game', { p_room_id: room.id })
out.push('DONE code=' + code)
console.log(out.join('\n'))
