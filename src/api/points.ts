import { supabase } from './supabase';
import { many, run } from './call';
import type { LocationPoint } from './types';

export type PointIn = { lat: number; lng: number; at: string; accuracy?: number | null; source?: string };

/** Sends route points. The server keeps only those inside today's check-in window. Returns how many were kept. */
export const sendPoints = (points: PointIn[]) => run(supabase.rpc('add_points', { p_points: points })) as Promise<number>;

export const routeFor = (userId: string, fromIso: string, toIso: string) =>
  many(supabase.from('location_points').select('*').eq('user_id', userId).gte('at', fromIso).lt('at', toIso).order('at').limit(5000).returns<LocationPoint[]>());
