import { leadMark } from '../leads';

const l = (f: Partial<{ status: string; last_called_at: string | null; last_outcome: string | null }>) =>
  ({ status: 'new', last_called_at: null, last_outcome: null, ...f });

test('yellow until someone calls', () => expect(leadMark(l({}))).toBe('not_called'));
test('blue once Call is tapped', () => expect(leadMark(l({ last_called_at: '2026-12-23T10:00:00Z' }))).toBe('called'));
test('blue for call later', () => expect(leadMark(l({ status: 'follow_up', last_called_at: 'x', last_outcome: 'rescheduled' }))).toBe('called'));
test('red when not picked', () => expect(leadMark(l({ status: 'follow_up', last_called_at: 'x', last_outcome: 'no_answer' }))).toBe('not_picked'));
test('green when confirmed', () => expect(leadMark(l({ status: 'converted', last_outcome: 'converted' }))).toBe('confirmed'));
test('grey when not interested', () => expect(leadMark(l({ status: 'closed', last_outcome: 'closed' }))).toBe('not_interested'));
