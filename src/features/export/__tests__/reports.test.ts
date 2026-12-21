import { expensesReport, salaryReport, attendanceReport, billsReport, leadsReport } from '../reports';

const names = { t1: 'Rahul', t2: 'Anoop' };
test('expense report: rows per entry, totals by type', () => {
  const r = expensesReport([
    { id: '1', user_id: 't1', day: '2026-12-22', category: 'petrol', amount_paise: 30000, paid_by: 'cash', vendor: 'HP', note: null, job_id: null, company: false, created_by: 't1', created_at: '2026-12-22T05:00:00Z' },
    { id: '2', user_id: null, day: '2026-12-22', category: 'purchase', amount_paise: 900000, paid_by: 'bank', vendor: 'Copper Co', note: 'Pipe stock', job_id: null, company: true, created_by: 'a', created_at: '2026-12-22T06:00:00Z' },
  ], names, '22/12/2026');
  expect(r.rows).toEqual([
    ['22/12/2026', 'Rahul', 'Petrol', 'Cash', 'HP', '', '300'],
    ['22/12/2026', 'Company', 'Purchase', 'Bank', 'Copper Co', 'Pipe stock', '9,000'],
  ]);
  expect(r.summary[0]).toEqual(['Total', '₹ 9,300']);
  expect(r.summary).toContainEqual(['Petrol', '₹ 300']);
});

test('salary sheet: days worked, billed, incentive from daily slabs, advances', () => {
  const r = salaryReport([
    { name: 'Rahul', month: { totals: { worked_days: 2, days_so_far: 3, collection_paise: 1500000, expenses_paise: 20000, jobs_done: 5, advances_paise: 100000 },
      days: [{ collection_paise: 1050000 }, { collection_paise: 450000 }, { collection_paise: 0 }] } },
  ] as never, 'December 2026');
  // 10,500 → 850 ; 4,500 → 300 ; total incentive 1,150
  expect(r.rows).toEqual([['Rahul', '2', '1', '5', '15,000', '1,150', '1,000', '200']]);
  expect(r.summary).toContainEqual(['Incentive', '₹ 1,150']);
  expect(r.summary).toContainEqual(['Advances', '₹ 1,000']);
});

test('attendance report shows times, hours and cash in hand', () => {
  const r = attendanceReport([
    { id: 'a', user_id: 't1', day: '2026-12-22', check_in_at: '2026-12-22T03:30:00Z', check_in_lat: 0, check_in_lng: 0, check_out_at: '2026-12-22T12:00:00Z', check_out_lat: 0, check_out_lng: 0, cash_in_hand_paise: 154000 },
  ], names, 'Dec');
  expect(r.rows[0]).toEqual(['22/12/2026', 'Rahul', '9:00 AM', '5:30 PM', '8h 30m', '1,540']);
});

test('bills report totals billed, received and balance', () => {
  const r = billsReport([
    { number: 'FXM-0001', doc_date: '2026-12-22', customer_name: 'Omega', customer_phone: '9847012345', total_paise: 250000, paid_paise: 250000, payment_status: 'paid', payment_mode: 'upi' },
    { number: 'FXM-0002', doc_date: '2026-12-22', customer_name: 'Anil', customer_phone: null, total_paise: 100000, paid_paise: 0, payment_status: 'unpaid', payment_mode: null },
  ] as never, 'Dec');
  expect(r.summary).toEqual([['Billed', '₹ 3,500'], ['Received', '₹ 2,500'], ['Balance', '₹ 1,000'], ['Bills', '2']]);
  expect(r.rows[1]).toEqual(['FXM-0002', '22/12/2026', 'Anil', '', 'Not paid', '', '1,000', '0']);
});

test('leads report counts by status', () => {
  const r = leadsReport([
    { name: 'A', phone: '9847012345', area: 'Pattom', source: 'Insta', status: 'new', telecaller_id: 't1', follow_up_on: null, created_at: '2026-12-22T05:00:00Z' },
    { name: 'B', phone: '9847012346', area: null, source: null, status: 'converted', telecaller_id: null, follow_up_on: null, created_at: '2026-12-22T05:00:00Z' },
  ] as never, names, 'Dec');
  expect(r.summary).toEqual([['Leads', '2'], ['New', '1'], ['Follow-up', '0'], ['Converted', '1'], ['Closed', '0']]);
  expect(r.rows[0]).toEqual(['22/12/2026', 'A', '9847012345', 'Pattom', 'Insta', 'Rahul', 'New', '']);
});
