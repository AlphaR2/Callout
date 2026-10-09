'use client';
import { useEffect } from 'react';
import { shallowEqual } from 'react-redux';
import type { Room } from '@earnduel/contract';
import { rest } from './api';
import { useAppDispatch, useAppSelector } from './index';

/**
 * Several rooms' host views at once (the start screen's list). RTK Query has no "many queries" hook, so this subscribes
 * to one cache entry per room and reads them back. Every time the list changes or the screen mounts the server is asked
 * again (forceRefetch): an event that ended a moment ago must say Ended here, not what this browser last saw.
 */
export function useHostRooms(list: ReadonlyArray<{ id: string; token: string }>) {
  const dispatch = useAppDispatch();
  const key = list.map((r) => `${r.id}:${r.token}`).join('|');
  useEffect(() => {
    const subs = list.map((r) =>
      dispatch(rest.endpoints.hostRoom.initiate({ roomId: r.id, token: r.token }, { forceRefetch: true })),
    );
    return () => subs.forEach((s) => s.unsubscribe());
    // `key` stands for the list: a new array with the same rooms must not subscribe again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, key]);
  const entries = useAppSelector(
    (state) => list.map((r) => rest.endpoints.hostRoom.select({ roomId: r.id, token: r.token })(state)),
    shallowEqual,
  );
  return entries.map((e): { room: Room | undefined; loading: boolean } => ({
    room: e.data,
    loading: e.status === 'pending' && !e.data,
  }));
}
