// Shared session-only examples for the five RM journeys; no bank or ledger integration.
const BUSINESS_UNIT = 'Bury St Edmunds'
const date = (value, long = false) => new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: long ? 'long' : 'short', year: 'numeric', timeZone: 'Europe/London' })
const datetime = (value, long = false) => date(value, long) + ' at ' + new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })
const today = value => date(value) === date(new Date())
const list = value => (Array.isArray(value) ? value : value ? [value] : []).filter(v => v && v !== '_unchecked')
const hasInput = (values = {}) => Object.entries(values).some(([key, value]) => !['suspenseRef', 'suspenseVersion', '_csrf'].includes(key) && list(value).some(item => String(item).trim()))
function state(req) {
  req.session.data.financeRm = req.session.data.financeRm || {
    reports: [], nextId: 1, payouts: [], drafts: {}, credits: [], removedSuspense: [],
    lastCheque: 2883, chequeQueue: { major: 7, minor: 7 }, files: ['RM_presented_001.txt'],
    pending: { major: true, hmcts: true, bacs: 7 }, role: 'full', outcome: 'Ready'
  }
  const context = req.session.data.financeRm
  // RM has one fixed unit. Also refresh records retained by older browser sessions.
  context.businessUnit = BUSINESS_UNIT
  for (const records of [context.reports, context.payouts, context.suspense]) {
    for (const record of records || []) record.businessUnit = BUSINESS_UNIT
  }
  return context
}
function flash(req, text, variant = 'success') { state(req).flash = { text, variant } }
function takeFlash(req) { const message = state(req).flash; delete state(req).flash; return message }
function parseDate(value) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value || '').trim())
  if (!match) return null
  const [, day, month, year] = match.map(Number), parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? parsed : null
}
module.exports = { BUSINESS_UNIT, state, flash, takeFlash, list, hasInput, date, datetime, today, parseDate }
