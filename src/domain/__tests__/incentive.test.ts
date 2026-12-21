import { incentiveFor, INCENTIVE_SLABS, nextLevel } from '../incentive';

const R = (rupees: number) => rupees * 100;

test('no incentive below ₹4,000', () => {
  expect(incentiveFor(0)).toBe(0);
  expect(incentiveFor(R(3999))).toBe(0);
});
test('slabs: 4k→300, 5k→400, 6k→500, 8k→600, 10k→850', () => {
  expect(incentiveFor(R(4000))).toBe(R(300));
  expect(incentiveFor(R(4999))).toBe(R(300));
  expect(incentiveFor(R(5000))).toBe(R(400));
  expect(incentiveFor(R(6000))).toBe(R(500));
  expect(incentiveFor(R(7999))).toBe(R(500));
  expect(incentiveFor(R(8000))).toBe(R(600));
  expect(incentiveFor(R(10000))).toBe(R(850));
  expect(incentiveFor(R(25000))).toBe(R(850));
});
test('slabs are in rising order', () => {
  for (let i = 1; i < INCENTIVE_SLABS.length; i++) {
    expect(INCENTIVE_SLABS[i].minPaise).toBeGreaterThan(INCENTIVE_SLABS[i - 1].minPaise);
    expect(INCENTIVE_SLABS[i].rewardPaise).toBeGreaterThan(INCENTIVE_SLABS[i - 1].rewardPaise);
  }
});
test('next level tells how much more to bill and the progress towards it', () => {
  expect(nextLevel(R(2000))).toEqual({ level: 0, nextMinPaise: R(4000), nextRewardPaise: R(300), remainingPaise: R(2000), progress: 0.5 });
  const n = nextLevel(R(5500));
  expect(n.level).toBe(2);
  expect(n.nextRewardPaise).toBe(R(500));
  expect(n.remainingPaise).toBe(R(500));
  expect(n.progress).toBeCloseTo(0.5);
  expect(nextLevel(R(12000))).toEqual({ level: 5, nextMinPaise: null, nextRewardPaise: null, remainingPaise: 0, progress: 1 });
});
test('refunds or negative totals never give a negative incentive', () => {
  expect(incentiveFor(-500)).toBe(0);
  expect(nextLevel(-500).progress).toBe(0);
});
