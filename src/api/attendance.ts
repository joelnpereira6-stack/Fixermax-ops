import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Attendance, Profile } from './types';

export const checkIn = (lat: number, lng: number, photoPath: string | null = null) =>
  one(supabase.rpc('check_in', { p_lat: lat, p_lng: lng, p_photo: photoPath }).single<Attendance>());

export const checkOut = (lat: number, lng: number) =>
  one(supabase.rpc('check_out', { p_lat: lat, p_lng: lng }).single<Attendance>());

export function todayIST(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 10);
}

export const myAttendanceToday = (userId: string) =>
  run(supabase.from('attendance').select('*').eq('user_id', userId).eq('day', todayIST()).maybeSingle<Attendance>());

export type TeamRow = Profile & { attendance: Attendance | null };
export async function teamToday(): Promise<TeamRow[]> {
  const people = await run(supabase.from('profiles').select('*').in('role', ['technician', 'telecaller']).eq('active', true).order('full_name'));
  const att = await run(supabase.from('attendance').select('*').eq('day', todayIST()));
  const byUser = new Map((att as Attendance[]).map((a) => [a.user_id, a]));
  return (people as Profile[]).map((p) => ({ ...p, attendance: byUser.get(p.id) ?? null }));
}
