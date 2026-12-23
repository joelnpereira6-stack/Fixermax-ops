import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Attendance, Profile } from './types';

export const checkIn = (lat: number, lng: number, photoPath: string | null = null) =>
  one(supabase.rpc('check_in', { p_lat: lat, p_lng: lng, p_photo: photoPath }).single<Attendance>());

/** cashPaise: cash the person is holding at the end of the day (0 if none). */
export const checkOut = (lat: number, lng: number, cashPaise: number) =>
  one(supabase.rpc('check_out', { p_lat: lat, p_lng: lng, p_cash: cashPaise }).single<Attendance>());

export const attendanceFor = (userId: string, day: string) =>
  run(supabase.from('attendance').select('*').eq('user_id', userId).eq('day', day).maybeSingle<Attendance>());

export const attendanceRange = (from: string, to: string) =>
  many(supabase.from('attendance').select('*').gte('day', from).lte('day', to).order('day').returns<Attendance[]>());

export function todayIST(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 10);
}

/** Today's record. Before 6:00 AM a still-open record from yesterday counts (late-night work), matching check_out. */
export function pickAttendance(rows: Attendance[], now = new Date()): Attendance | null {
  const today = todayIST(now);
  const yesterday = todayIST(new Date(now.getTime() - 86400000));
  const t = rows.find((r) => r.day === today);
  if (t) return t;
  const istHour = new Date(now.getTime() + 330 * 60000).getUTCHours();
  return rows.find((r) => r.day === yesterday && !r.check_out_at && istHour < 6) ?? null;
}

export async function myAttendanceToday(userId: string, now = new Date()) {
  const days = [todayIST(new Date(now.getTime() - 86400000)), todayIST(now)];
  const rows = (await run(supabase.from('attendance').select('*').eq('user_id', userId).in('day', days))) as Attendance[];
  return pickAttendance(rows ?? [], now);
}

export type TeamRow = Profile & { attendance: Attendance | null };
export async function teamToday(): Promise<TeamRow[]> {
  const people = await run(supabase.from('profiles').select('*').in('role', ['technician', 'telecaller']).eq('active', true).order('full_name'));
  const att = await run(supabase.from('attendance').select('*').eq('day', todayIST()));
  const byUser = new Map((att as Attendance[]).map((a) => [a.user_id, a]));
  return (people as Profile[]).map((p) => ({ ...p, attendance: byUser.get(p.id) ?? null }));
}

export type DaySummary = {
  user_id: string; day: string; collection_paise: number; bills: number; jobs_done: number; expenses_paise: number;
  cash_in_hand_paise: number | null; check_in_at: string | null; check_out_at: string | null;
};
export type TeamDayRow = DaySummary & { full_name: string; username: string };
export type MonthDay = DaySummary & { worked: boolean; advance_paise: number };
export type MonthSummary = {
  month: string; days: MonthDay[];
  advances: { id: string; day: string; amount_paise: number; paid_by: string; note: string | null; given_by: string | null }[];
  totals: { worked_days: number; days_so_far: number; collection_paise: number; expenses_paise: number; jobs_done: number; advances_paise: number };
};

export const daySummary = (userId: string, day: string) =>
  run(supabase.rpc('tech_day_summary', { p_user: userId, p_day: day })) as Promise<DaySummary>;
export const teamDaySummary = (day: string) =>
  run(supabase.rpc('team_day_summary', { p_day: day })) as Promise<TeamDayRow[]>;
export const monthSummary = (userId: string, anyDayInMonth: string) =>
  run(supabase.rpc('tech_month_summary', { p_user: userId, p_month: anyDayInMonth })) as Promise<MonthSummary>;

export const addAdvance = (a: { user_id: string; amount_paise: number; paid_by: string; note: string | null; day: string }) =>
  run(supabase.from('advances').insert(a));
export const deleteAdvance = (id: string) => run(supabase.from('advances').delete().eq('id', id));

/** Main admin or a Team manager: undo a check-out made by mistake. Logged. */
export const reopenDay = (attendanceId: string) =>
  run(supabase.rpc('reopen_day', { p_attendance: attendanceId }).single<Attendance>());
