'use client'

import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase/client'
import { ensureSession } from './session'
import type { Player, Room, Round } from './types'

export interface RoomState {
  room: Room | null
  notFound: boolean
  players: Player[]
  activeRound: Round | null
  loading: boolean
  refresh: () => Promise<void>
}

export function useRoomState(code: string): RoomState {
  const [room, setRoom] = useState<Room | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [players, setPlayers] = useState<Player[]>([])
  const [activeRound, setActiveRound] = useState<Round | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async (roomId?: string) => {
    const id = roomId ?? room?.id
    if (!id) return
    const [roomRes, playersRes, roundRes] = await Promise.all([
      supabase.from('rooms').select('*').eq('id', id).single(),
      supabase
        .from('players')
        .select('*')
        .eq('room_id', id)
        .order('joined_at'),
      supabase
        .from('rounds')
        .select('*')
        .eq('room_id', id)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])
    if (roomRes.data) setRoom(roomRes.data as Room)
    setPlayers((playersRes.data as Player[]) ?? [])
    setActiveRound((roundRes.data as Round) ?? null)
  }, [room?.id])

  // Cargar sala por código
  useEffect(() => {
    let cancelled = false
    async function load() {
      await ensureSession()
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', code)
        .single()
      if (cancelled) return
      if (error || !data) {
        setNotFound(true)
        setLoading(false)
        return
      }
      setRoom(data as Room)
      await refresh((data as Room).id)
      if (!cancelled) setLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  // Suscripción Realtime
  useEffect(() => {
    if (!room) return
    const id = room.id
    const channel = supabase
      .channel(`room-${id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${id}`,
        },
        () => refresh(id)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'players',
          filter: `room_id=eq.${id}`,
        },
        () => refresh(id)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rounds',
          filter: `room_id=eq.${id}`,
        },
        () => refresh(id)
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id])

  return { room, notFound, players, activeRound, loading, refresh }
}
