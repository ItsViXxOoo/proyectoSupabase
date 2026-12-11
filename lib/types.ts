export interface Room {
  id: string
  code: string
  status: 'lobby' | 'playing' | 'finished'
  turn_seconds: number
  turn_number: number
  current_actor_id: string | null
  timer_ends_at: string | null
  score_a: number
  score_b: number
  created_at: string
}

export interface Player {
  id: string
  room_id: string
  user_id: string
  name: string
  team: 'A' | 'B'
  score: number
  is_host: boolean
  joined_at: string
}

export interface Round {
  id: string
  room_id: string
  actor_id: string
  current_word_id: number | null
  candidate_word_ids: number[]
  correct_count: number
  passed_count: number
  used_word_ids: number[]
  started_at: string
  ended_at: string | null
}

export interface LocalSession {
  code: string
  playerId: string
  name: string
  team: 'A' | 'B'
  isHost: boolean
}
