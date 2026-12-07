// RM Finance designs and supplied write-ups. Business-unit UI remains omitted by agreement.
const reports = {
  'cash-list': { title: 'Cash list report', formats: ['CSV', 'PDF'], automatic: true, days: 7, node: '4011:72027' },
  'bank-list': { title: 'Bank report', formats: ['PDF'], node: '4011:72015' },
  'outstanding-payment': { title: 'Reversed payments report', formats: ['PDF'], node: '4011:72103' },
  'cheques-report': { title: 'Cheques report', formats: ['CSV', 'PDF'], criteria: 'Cheques', choices: ['Unpresented', 'Presented'], node: '4011:71976' },
  'dishonoured-cheques': { title: 'Dishonoured cheques report', formats: ['PDF'], node: '4011:71948' },
  suspense: { title: 'Suspense report', formats: ['CSV', 'PDF'], criteria: 'Report type', choices: ['All', 'Selected', 'Outstanding', 'Movements', 'List and delete'], node: '4011:72082' },
  'bacs-file': { title: 'BACS file report', heading: 'BACS file and major creditor remittance reports', formats: ['CSV', 'PDF', 'TXT'], node: '4011:71999' },
  'major-c-bacs': { title: 'Major creditor remittance report', outputTitle: 'Major creditor remittance report – BACS', heading: 'BACS file and major creditor remittance reports', formats: ['CSV', 'PDF', 'TXT'], automatic: true, node: '4011:72000' },
  'bacs-payments': { title: 'BACS payments report', formats: ['CSV', 'PDF'], criteria: 'BACS payments', choices: ['Unprocessed', 'Processed'], node: '4011:72049' },
  'control-totals': { title: 'Control totals report', formats: ['PDF'], noCount: true, node: '4011:71934' },
  'quarter-control': { title: 'Quarter end control totals report', formats: ['PDF'], noCount: true, node: '4011:55042' },
  'cheques-printed': { title: 'Cheques printed report', formats: ['PDF'], automatic: true, node: '4011:100648' },
  'major-cheques': { title: 'Major creditor remittance report – Cheques', formats: ['CSV', 'PDF'], automatic: true, node: '4011:100649' },
  'automated-cheques': { title: 'Automated presented cheques report', formats: ['CSV', 'PDF'], automatic: true, node: '4011:100676' }
}
const daily = ['cash-list', 'bank-list', 'outstanding-payment', 'cheques-report', 'dishonoured-cheques', 'suspense', 'payout', 'bacs-file', 'bacs-payments', 'control-totals']
const month = ['cash-list', 'bank-list', 'outstanding-payment', 'dishonoured-cheques', 'cheques-report', 'suspense', 'payout', 'bacs-file', 'bacs-payments', 'control-totals']
module.exports = {
  reports, tasks: { 'daily-checks': daily, 'month-end': month, 'quarter-year-end': ['control-totals'] },
  categories: ['Fines', 'Maintenance', 'Over payments (all)', 'Unidentified', 'Court fees', 'Miscellaneous'],
  headings: { 'daily-checks': 'Daily checks', 'month-end': 'Month end', 'quarter-year-end': 'Quarter and year end', 'financial-movements': 'Financial movements' }
}
