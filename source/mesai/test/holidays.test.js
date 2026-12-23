// Company calendar: the built-in list, and importing the mixed-country company file.
const assert = require('node:assert/strict'), H = require('../src/holidays.js');
for (const d of ['2027-01-01', '2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-04-23', '2027-05-17', '2027-05-18', '2027-05-19', '2027-05-20', '2027-05-21', '2027-07-15', '2027-08-30', '2027-10-28', '2027-10-29'])
  assert.ok(H.LIST[d], 'missing ' + d);
const ev = (a, b, t) => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${a}\r\nDTEND;VALUE=DATE:${b}\r\nSUMMARY:${t}\r\nEND:VEVENT\r\n`;
const days = H.parseICS(ev('20261226', '20270101', 'Company Holiday - Week between Christmas and New Years (US)') +
  ev('20261229', '20270101', 'Company Holiday - Time between Boxing Day and New Years (UK\\,CA\\,AU\r\n )') +
  ev('20270101', '20270102', 'Company Holiday - Yılbaşı (TR)') + ev('20270118', '20270119', 'Company Holiday - Martin Luther King Jr. Day') +
  ev('20270312', '20270313', 'Company Holiday - İdari Tatil (TR)') + ev('20270315', '20270316', 'Yıllık izin'),
  Date.UTC(2026, 11, 1), Date.UTC(2027, 11, 31), 540);
assert.deepEqual(days.map(d => d.date + ' ' + d.kind), ['2027-01-01 tatil', '2027-03-12 tatil', '2027-03-15 izin']);
if (process.argv[2]) {   // node holidays.test.js company.ics → the real file must match the built-in list
  const got = H.parseICS(require('fs').readFileSync(process.argv[2], 'utf8'), Date.UTC(2027, 0, 1), Date.UTC(2027, 11, 31), 540).map(d => d.date);
  const own = Object.keys(H.LIST).filter(d => d > '2027' && [1, 2, 3, 4, 5].includes(new Date(d).getUTCDay())).sort();
  assert.deepEqual(got, own); console.log(own.length + ' weekday holidays match the company file: ' + own.join(' '));
}
console.log('holiday checks passed');
