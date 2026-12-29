import { fillMessage, greetingName, offerRecipients, skippedText } from '../offers';

test('puts the name in, every time it appears, and keeps special characters', () => {
  expect(fillMessage('Hi {name}, 20% off. Thanks {NAME}!', 'Anil')).toBe('Hi Anil, 20% off. Thanks Anil!');
  expect(fillMessage('Hi {name}', 'A$& Co')).toBe('Hi A$& Co');
});
test('no real name: the greeting still reads well', () => {
  for (const n of ['Unknown', '', null, '24 Dec 2026, 02:05 PM', '9847012345', '+91 98470']) expect(fillMessage('Hi {name}, offer', n)).toBe('Hi, offer');
});
test('Malayalam names are used', () => { expect(greetingName('അനിൽ')).toBe('അനിൽ'); });
test('leaves out already sent, opted out, bad and repeated numbers', () => {
  const l = (id: string, phone: string, no_marketing = false) => ({ id, phone, no_marketing });
  const r = offerRecipients([l('a', '9847012345'), l('b', '9847012346'), l('c', '+91 98470 12345'), l('d', '9847012347', true), l('e', '123'), l('f', '9847012348')], ['9847012346']);
  expect(r.ok.map((x) => x.id)).toEqual(['a', 'f']);
  expect(r.skipped).toEqual({ sent: 1, no_marketing: 1, bad_number: 1, same_number: 1 });
  expect(skippedText(r.skipped)).toBe('Left out: 1 already got it, 1 asked not to be messaged, 1 without a mobile number, 1 listed twice');
  expect(skippedText({ sent: 0, no_marketing: 0, bad_number: 0, same_number: 0 })).toBeNull();
});
