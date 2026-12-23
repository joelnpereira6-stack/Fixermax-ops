import { pickAttendance } from '../attendance';
import type { Attendance } from '../types';

const row = (day: string, out: string | null = null) => ({ id: day, user_id: 'u', day, check_in_at: `${day}T03:30:00Z`, check_in_lat: 0, check_in_lng: 0, check_out_at: out, check_out_lat: null, check_out_lng: null, cash_in_hand_paise: null }) as Attendance;
// IST = UTC + 5:30
const at = (ist: string) => new Date(new Date(`${ist}Z`).getTime() - 330 * 60000);

test('a new day starts at 12:00 AM: yesterday checked out → nothing for today', () => {
  expect(pickAttendance([row('2026-12-23', '2026-12-23T13:00:00Z')], at('2026-12-24T00:01:00'))).toBeNull();
});
test('today’s record wins', () => {
  expect(pickAttendance([row('2026-12-23'), row('2026-12-24')], at('2026-12-24T02:00:00'))?.day).toBe('2026-12-24');
});
test('working past midnight: yesterday still open counts until 6 AM', () => {
  expect(pickAttendance([row('2026-12-23')], at('2026-12-24T00:40:00'))?.day).toBe('2026-12-23');
  expect(pickAttendance([row('2026-12-23')], at('2026-12-24T05:59:00'))?.day).toBe('2026-12-23');
});
test('forgot to check out: after 6 AM today starts fresh', () => {
  expect(pickAttendance([row('2026-12-23')], at('2026-12-24T06:00:00'))).toBeNull();
});
