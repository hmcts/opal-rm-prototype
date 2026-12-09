const express = require(require.resolve('express', { paths: [require.resolve('govuk-prototype-kit')] }))
const { randomUUID } = require('node:crypto')
const design = require('../data/finance-rm-designs')
const { BUSINESS_UNIT, state, flash, takeFlash, list, hasInput, date, datetime, today, parseDate } = require('./finance-rm-state')
const { download } = require('./finance-report-download')

module.exports = function financeChecks(helpers) {
  const router = express.Router(), base = '/finance'
  const escape = helpers.escapeHtml
  const cell = value => value === null || value === undefined || value === '' ? { html: '<span aria-label="No data">—</span>' } : { text: String(value) }
  const row = (key, value) => ({ key: { text: key }, value: cell(value) })
  const link = (href, text, hidden = '') => '<a class="govuk-link" href="' + escape(href) + '">' + escape(text) + (hidden ? '<span class="govuk-visually-hidden"> ' + escape(hidden) + '</span>' : '') + '</a>'
  const url = (group, screen) => base + '/' + group + '/' + screen
  const keyFor = (group, key) => group === 'quarter-year-end' && key === 'control-totals' ? 'quarter-control' : key
  const access = (req, action) => !['none', 'view-only'].includes(state(req).role) && !(state(req).role === 'checks-only' && action === 'payout')
  function redirect(req, res, href) {
    req.session.save(error => error ? res.status(500).send('The example could not be saved. Try again.') : res.redirect(href))
  }
  function render(req, res, template, values) {
    const showBusinessUnitCaption = (['reports', 'criteria', 'payout', 'payout-form', 'print', 'print-number', 'process'].includes(template) && !values?.history) ||
      (template === 'message' && values?.pageName === 'You cannot start quarter and year end')
    return res.render('finance/checks/' + template, { sourceErrors: [], errorSummary: [], fieldErrors: {}, values: {},
      flash: takeFlash(req), showNav: false, showBusinessUnitCaption, routeGuardActive: hasInput(values?.values), ...values })
  }
  function denied(req, res) { return render(req, res, 'message', { pageName: 'You do not have permission to access this page', message: 'Contact your administrator if you need access.', backHref: base }) }
  function errors(req, res, template, values, messages) {
    return render(req, res, template, { ...values, values: req.body,
      errorSummary: Object.entries(messages).map(([name, text]) => ({ text, href: '#' + name })),
      fieldErrors: Object.fromEntries(Object.entries(messages).map(([name, text]) => [name, { text }])) })
  }
  function reportTitle(report) {
    const definition = design.reports[report.key]
    if (report.key === 'cash-list') {
      const existing = (report.title || '').replace(/^Cash list report – /, '').replace(/ \(\d+\)$/, '').replace(/^\d+ – /, '')
      const source = report.cashSource || (/^(Auto – .+|Manual)$/.test(existing) ? existing : 'Auto – allpay')
      report.cashSource = source
      return 'Cash list report – ' + source + ' (' + (report.criteria.till || '005576') + ')'
    }
    return (definition.outputTitle || definition.title) + (report.criteria.type ? (report.key === 'cheques-report' && report.originGroup !== 'month-end' ? ' - ' : ' – ') + report.criteria.type : '')
  }
  function create(req, key, criteria = {}, extra = {}) {
    const context = state(req), definition = design.reports[key]
    const noRecords = context.outcome === 'No records' || (key === 'suspense' && criteria.type === 'Movements' && !criteria.from && !criteria.to)
    const report = { id: String(context.nextId++), key, originGroup: req.params.group, created: new Date().toISOString(), author: typeof helpers.currentUser === 'string' ? helpers.currentUser : 'Joe Bloggs',
      status: 'In progress', target: noRecords ? 'No records' : context.outcome, count: 7, amount: 125000, criteria, ...extra, businessUnit: BUSINESS_UNIT }
    report.title = reportTitle(report)
    context.reports.unshift(report)
    return report
  }
  function refresh(req, keys) {
    const context = state(req)
    context.reports.filter(report => keys.includes(report.key) && report.status === 'In progress').forEach(report => {
      report.status = report.target
      if (report.status === 'No records') { report.count = 0; report.amount = 0 }
      if (report.status === 'No records') report.fileErrors = 0
      if (report.status === 'Error') context.outcome = 'Ready'
      if (report.status === 'Ready' && report.key === 'quarter-control') context.lastQuarterReport = report.created
      if (report.status === 'Ready' && report.key === 'bacs-file') context.pending.bacs = 0
      if (report.status === 'Ready' && report.key === 'suspense' && report.criteria.type === 'List and delete') {
        // Explicit synthetic eligibility example authorised by the user; not the final RM deletion policy.
        const eligible = report.criteria.categories.includes('Unidentified') && !context.removedSuspense.includes('900') ? ['900'] : []
        context.removedSuspense.push(...eligible)
        report.count = eligible.length; report.amount = 0
        if (!eligible.length) report.status = 'No records'
        flash(req, eligible.length ? '1 suspense item deleted. Report created.' : 'Report created. No suspense items were deleted.')
      }
    })
  }
  function summary(report, group) {
    if (!report.originGroup && group) report.originGroup = group
    report.title = reportTitle(report)
    const definition = design.reports[report.key], unavailable = ['In progress', 'Error'].includes(report.status)
    const general = [row('Status', report.status), row('Date created', datetime(report.created, true)),
      row('Business unit', BUSINESS_UNIT),
      row('No. of records', unavailable || (definition.noCount && report.status !== 'No records') ? null : report.count), row('Created by', report.author)]
    const criteria = []
    if (report.key === 'suspense') {
      criteria.push(row('Type', report.criteria.type))
      if (report.criteria.type !== 'All') criteria.push(row('Categories', report.criteria.categories.join(', ')))
      if (report.criteria.type === 'Movements') {
        const from = parseDate(report.criteria.from), to = parseDate(report.criteria.to)
        criteria.push({ key: { text: 'Date range' }, value: from || to ? { text: 'From ' + (from ? date(from, true) : 'Not provided') + ' to ' + (to ? date(to, true) : 'Not provided'), html: 'From ' + (from ? date(from, true) : '<span aria-label="No data">—</span>') + ' to ' + (to ? date(to, true) : '<span aria-label="No data">—</span>') } : cell(null) })
      }
      criteria.push(row('Amount', unavailable ? null : helpers.money(String(report.amount))))
    }
    if (report.key === 'cash-list') criteria.push(row('Till number', report.criteria.till || '005576'), row('Amount', helpers.money(String(report.amount))))
    if (report.key === 'cheques-report') criteria.push(row('Cheques', report.criteria.type), row('Amount', unavailable ? null : helpers.money(String(report.amount))))
    if (report.key === 'bacs-payments') criteria.push(row('BACS payments', report.criteria.type))
    if (report.key === 'bacs-file') criteria.push(row('File name', unavailable ? null : 'RM_BACS_' + report.id.padStart(6, '0') + '.txt'))
    if (report.key === 'major-cheques') criteria.push(row('Report type', 'Cheques'))
    if (report.key === 'automated-cheques') criteria.push(row('Amount', unavailable ? null : helpers.money(String(report.amount))), row('Errors', unavailable ? null : report.fileErrors || 0))
    if (report.status === 'Error') report.errorCode ||= randomUUID()
    const reportErrors = report.status === 'Error' ? [row('Error description', 'The report could not be generated. Try creating the report again. If the problem continues, contact the service desk and quote the error code.'), row('Error code', report.errorCode)] : []
    return { general, criteria, reportErrors }
  }
  function reportTable(req, reports, group, screen, history = false) {
    const page = helpers.page(reports, req, history ? base + '/reports/checks' + (req.query.type ? '?type=' + encodeURIComponent(req.query.type) : '') : url(group, screen))
    const rows = page.items.map(report => { report.originGroup ||= group; report.title = reportTitle(report); return [
      { html: link(url(group, 'reports/' + report.id), datetime(report.created), report.title), attributes: { 'data-sort-value': report.created } }, cell(report.title), cell(BUSINESS_UNIT), cell(report.author), cell(report.status),
      { html: ['Ready', 'No records'].includes(report.status) ? design.reports[report.key].formats.map(format => link(url(group, 'reports/' + report.id + '/download/' + format.toLowerCase()), format, report.title + ' created ' + datetime(report.created))).join(' ') : '<span aria-label="No data">—</span>' }
    ] })
    return { head: ['Date and time', 'Title', 'Business unit', 'Created by', 'Status', 'Actions'].map(text => ({ text, attributes: text === 'Actions' ? {} : { 'aria-sort': text === 'Date and time' ? 'descending' : 'none' } })), rows, pagination: page.pagination, history }
  }
  function seedCash(req) {
    const context = state(req)
    const allocated = []
    const payments = req.session.data.paymentsIn || {}, legacy = Object.values(payments.units || {})
    for (const data of payments.manual ? [payments.manual] : legacy) {
      for (const till of data.tills || []) if (till.status === 'allocated') allocated.push({ source: 'manual/' + till.id, till: till.number, cashSource: 'Manual', created: till.allocatedAt, count: till.payments.length, amount: Number(till.payments.reduce((sum, payment) => sum + BigInt(payment.amount), 0n)) })
    }
    for (const data of payments.automatic ? [payments.automatic] : legacy) {
      for (const file of data.files || []) if (file.status === 'allocated') allocated.push({ source: 'auto/' + file.id, till: file.tillNumber, cashSource: 'Auto – ' + file.source, created: file.allocatedAt, count: file.records, amount: Number(file.amount) })
    }
    for (const till of allocated) if (!context.reports.some(report => report.source === till.source)) create(req, 'cash-list', { till: till.till }, { ...till, status: 'Ready' })
    if (context.cashSeeded) return
    context.cashSeeded = true
    if (context.empty || allocated.length) return
    create(req, 'cash-list', { till: '005576' }, { status: 'Ready', created: new Date(Date.now() - 86400000).toISOString(), count: 12, amount: 68500 })
  }
  function prerequisites(req) {
    const context = state(req)
    return [context.pending.major && 'pay out to major creditors', context.pending.hmcts && 'payout to the HMCTS/Other creditor',
      context.chequeQueue.major + context.chequeQueue.minor > 0 && 'print outstanding creditor cheques', context.pending.bacs > 0 && 'create the BACS file report'].filter(Boolean)
  }

  // Scenario setup is separate from the user journeys and changes this browser's example session only.
  router.get('/prototype-examples', (req, res) => render(req, res, 'examples', { pageName: 'Finance prototype examples', backHref: base }))
  router.post('/prototype-examples', (req, res) => {
    delete req.session.data.financeRm
    delete req.session.data.financeUcd
    const context = state(req)
    const examples = ['standard', 'empty', 'report-error', 'instance-error', 'payout-error', 'no-records', 'ready-quarter', 'view-only', 'no-access', 'checks-only', 'history']
    const example = examples.includes(req.body.example) ? req.body.example : 'standard'
    if (example === 'empty') { context.empty = true; context.chequeQueue = { major: 0, minor: 0 }; context.files = []; context.pending = { major: false, hmcts: false, bacs: 0 } }
    if (example === 'report-error') context.outcome = 'Error'
    if (example === 'instance-error') context.instanceError = true
    if (example === 'payout-error') context.payoutError = true
    if (example === 'no-records') context.outcome = 'No records'
    if (example === 'ready-quarter') { context.pending = { major: false, hmcts: false, bacs: 0 }; context.chequeQueue = { major: 0, minor: 0 } }
    if (['view-only', 'no-access', 'checks-only'].includes(example)) context.role = example === 'no-access' ? 'none' : example
    if (example === 'history') {
      for (let i = 0; i < 30; i++) create(req, 'bank-list', {}, { status: 'Ready' })
      create(req, 'bank-list', {}, { status: 'Ready', created: new Date(Date.now() - 86400000).toISOString() })
      context.longHistory = true
    }
    flash(req, 'Finance example selected.')
    return redirect(req, res, base + '/daily-checks/task-list')
  })
  router.get('/financial-movements', (req, res) => access(req) ? render(req, res, 'tasks', { pageName: 'Financial movements', backHref: base, showNav: true,
    tasks: [{ title: { text: 'Print cheques' }, href: url('financial-movements', 'print-cheques') }, { title: { text: 'Automated presented cheques' }, href: url('financial-movements', 'process-presented-cheques') }, ...(access(req, 'payout') ? [{ title: { text: 'Pay out' }, href: url('financial-movements', 'payout') }] : [])] }) : denied(req, res))

  router.use('/:group(daily-checks|month-end|quarter-year-end|financial-movements)', (req, res, next) => access(req) ? next() : denied(req, res))
  router.use('/quarter-year-end', (req, res, next) => prerequisites(req).length && req.path !== '/cannot-start-quarter-year-end' ? redirect(req, res, url('quarter-year-end', 'cannot-start-quarter-year-end')) : next())
  router.get('/:group(daily-checks|month-end)', (req, res) => redirect(req, res, url(req.params.group, 'task-list')))
  router.get('/quarter-year-end', (req, res) => redirect(req, res, url('quarter-year-end', prerequisites(req).length ? 'cannot-start-quarter-year-end' : 'task-list')))
  router.get('/:group(daily-checks|month-end|quarter-year-end)/:entry(tasks|select-business-unit|select-check)', (req, res) => redirect(req, res, req.params.group === 'quarter-year-end' ? base + '/quarter-year-end' : url(req.params.group, 'task-list')))
  router.get('/quarter-year-end/cannot-start-quarter-year-end', (req, res) => {
    const warnings = prerequisites(req)
    return warnings.length ? render(req, res, 'message', { pageName: 'You cannot start quarter and year end', message: 'You need to:', warnings, backHref: base }) : redirect(req, res, url('quarter-year-end', 'task-list'))
  })
  router.get('/:group(daily-checks|month-end|quarter-year-end)/task-list', (req, res) => {
    const group = req.params.group
    if (group === 'quarter-year-end' && prerequisites(req).length) return redirect(req, res, url(group, 'cannot-start-quarter-year-end'))
    const tasks = design.tasks[group].filter(key => key !== 'payout' || access(req, 'payout')).map(key => ({ title: { text: key === 'payout' ? 'Pay out' : key === 'bacs-file' ? (group === 'month-end' ? 'BACS file and major creditor remittance reports' : 'BACS file report and major creditor remittance report') : design.reports[keyFor(group, key)].title }, href: url(group, key) }))
    return render(req, res, 'tasks', { pageName: design.headings[group], tasks, backHref: base, showNav: true })
  })

  // Report summaries and downloads are available from initiation, with output only in terminal successful states.
  router.get('/:group(daily-checks|month-end|quarter-year-end|financial-movements)/reports/:id/download/:format', (req, res) => {
    const report = state(req).reports.find(item => item.id === req.params.id), format = req.params.format.toUpperCase()
    if (!report || !design.reports[report.key].formats.includes(format) || !['Ready', 'No records'].includes(report.status)) return res.status(404).send('Report not available')
    const values = summary(report, req.params.group)
    const quarterRows = report.key === 'quarter-control' ? [['Quarter end account summary', 'Since the last successfully created report'], ['Receipts', '£1,500.00'], ['Payments', '£1,250.00'], ['Financial movements', '£250.00'], ['Cumulative accounts summary', 'To date'], ['Cumulative receipts', '£15,000.00'], ['Cumulative payments', '£12,500.00'], ['Cumulative financial movements', '£2,500.00']] : []
    return download(res, report, format, [['Report', report.title], ['Example data', 'This report contains fictional prototype data.'], ...[...values.general, ...values.criteria].map(item => [item.key.text, item.value.text || 'Not applicable']), ...quarterRows, ...(report.status === 'No records' ? [['Records', 'No records found']] : [['Example record', 'RM-001'], ['Amount', helpers.money(String(report.amount))]])])
  })
  router.get('/:group(daily-checks|month-end|quarter-year-end|financial-movements)/reports/:id', (req, res) => {
    const report = state(req).reports.find(item => item.id === req.params.id)
    if (!report) return render(req, res, 'message', { pageName: 'Report not found', message: 'Return to the report list and select a report.', backHref: url(req.params.group, 'task-list') })
    const backScreen = report.key === 'quarter-control' ? 'control-totals' : ['cheques-printed', 'major-cheques'].includes(report.key) ? 'print-report' : report.key === 'automated-cheques' ? 'processed-presented-cheques' : report.key
    const details = summary(report, req.params.group)
    return render(req, res, 'summary', { pageName: report.title, report, ...details, backHref: url(req.params.group, backScreen) })
  })
  router.get('/reports/checks', (req, res) => {
    if (!access(req)) return denied(req, res)
    const reports = state(req).reports.filter(report => !req.query.type || report.key === req.query.type)
    return render(req, res, 'reports', { pageName: 'Reports', backHref: base, showNav: true, period: 'All dates', ...reportTable(req, reports, 'financial-movements', 'report-history', true) })
  })
  router.get('/financial-movements/report-history', (req, res) => redirect(req, res, base + '/reports/checks' + (req.query.page ? '?page=' + req.query.page : '')))

  const reportPattern = 'cash-list|bank-list|outstanding-payment|cheques-report|dishonoured-cheques|suspense|bacs-file|major-c-bacs|bacs-payments|control-totals'
  router.get('/:group(daily-checks|month-end|quarter-year-end)/:report(' + reportPattern + ')', (req, res) => {
    const group = req.params.group, screen = req.params.report, key = keyFor(group, screen), definition = design.reports[key]
    if (group === 'quarter-year-end' && prerequisites(req).length) return redirect(req, res, url(group, 'cannot-start-quarter-year-end'))
    if (key === 'cash-list') seedCash(req)
    delete state(req).drafts[group + '/' + key]
    const reports = state(req).reports.filter(report => report.key === key && (definition.days ? Date.now() - Date.parse(report.created) < definition.days * 86400000 : today(report.created)))
    const tabs = ['bacs-file', 'major-c-bacs'].includes(key) ? [{ text: 'BACS file report', href: url(group, 'bacs-file'), active: key === 'bacs-file' }, { text: 'Major creditor remittance report', href: url(group, 'major-c-bacs'), active: key === 'major-c-bacs' }] : null
    return render(req, res, 'reports', { pageName: definition.heading || definition.title, reportTitle: definition.title, emptyMessage: 'No ' + definition.title.toLowerCase().replace(/^bacs/, 'BACS').replace(/ report$/, ' reports') + ' have been created.', refreshWhenEmpty: key === 'cash-list', period: definition.days ? 'Last 7 days' : 'Today',
      backHref: url(group, 'task-list'), showNav: true, tabs, createHref: definition.criteria ? url(group, screen + '/create') : null, createAction: !definition.automatic && !definition.criteria ? url(group, screen + '/create') : null, refreshAction: url(group, screen + '/refresh'),
      historyHref: base + '/reports/checks?type=' + key, ...reportTable(req, reports, group, screen) })
  })
  router.post('/:group(daily-checks|month-end|quarter-year-end)/:report(' + reportPattern + ')/refresh', (req, res) => {
    const key = keyFor(req.params.group, req.params.report)
    refresh(req, key === 'bacs-file' ? ['bacs-file', 'major-c-bacs'] : [key])
    return redirect(req, res, url(req.params.group, req.params.report))
  })
  function criteriaValues(group, key) {
    return { pageName: 'Create report', definition: design.reports[key], cancelHref: url(group, key), formAction: url(group, key + '/create'), categories: design.categories, categoryLabel: group === 'month-end' ? 'Categories' : 'Parameters' }
  }
  router.get('/:group(daily-checks|month-end|quarter-year-end)/:report(' + reportPattern + ')/create', (req, res) => {
    const group = req.params.group, key = keyFor(group, req.params.report), definition = design.reports[key]
    if (definition.automatic) return redirect(req, res, url(group, req.params.report))
    if (group === 'quarter-year-end' && prerequisites(req).length) return redirect(req, res, url(group, 'cannot-start-quarter-year-end'))
    if (!definition.criteria) return redirect(req, res, url(group, req.params.report))
    return render(req, res, 'criteria', { ...criteriaValues(group, key), values: state(req).drafts[group + '/' + key] || {} })
  })
  router.post('/:group(daily-checks|month-end|quarter-year-end)/:report(' + reportPattern + ')/create', (req, res) => {
    const group = req.params.group, key = keyFor(group, req.params.report), definition = design.reports[key], body = req.body, messages = {}
    if (definition.automatic) return redirect(req, res, url(group, req.params.report))
    if (group === 'quarter-year-end' && prerequisites(req).length) return redirect(req, res, url(group, 'cannot-start-quarter-year-end'))
    const categoryField = 'categories-' + String(body.reportType || '').toLowerCase().replaceAll(' ', '-')
    const criteria = { type: body.reportType, categories: list(body[categoryField]), from: body.dateFrom || '', to: body.dateTo || '' }
    if (definition.criteria && !definition.choices.includes(criteria.type)) messages.reportType = 'Select report type'
    if (key === 'suspense' && definition.choices.includes(criteria.type)) {
      if (criteria.type !== 'All' && !criteria.categories.some(category => design.categories.includes(category))) messages['categories-' + criteria.type.toLowerCase().replaceAll(' ', '-')] = 'Select at least 1 category'
      criteria.categories = criteria.categories.filter(category => design.categories.includes(category))
      if (criteria.type === 'Movements') {
        if (criteria.from && !parseDate(criteria.from)) messages.dateFrom = /[^\d/]/.test(criteria.from) || /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(criteria.from) ? 'Enter a valid date' : 'Date from must be in the format DD/MM/YYYY'
        if (criteria.to && !parseDate(criteria.to)) messages.dateTo = /[^\d/]/.test(criteria.to) || /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(criteria.to) ? 'Enter a valid date' : 'Date to must be in the format DD/MM/YYYY'
        if (criteria.from && !criteria.to) messages.dateTo = 'Enter date to'
        if (parseDate(criteria.from) && parseDate(criteria.to) && parseDate(criteria.to) < parseDate(criteria.from)) messages.dateTo = 'Date to cannot be earlier than date from'
      } else { criteria.from = ''; criteria.to = '' }
      if (criteria.type === 'All') criteria.categories = []
    }
    state(req).drafts[group + '/' + key] = body
    if (Object.keys(messages).length) return errors(req, res, 'criteria', criteriaValues(group, key), messages)
    if (state(req).instanceError) {
      delete state(req).instanceError
      flash(req, 'The report could not be initiated. Try creating the report again.', 'error')
      return redirect(req, res, definition.criteria ? url(group, req.params.report + '/create') : url(group, req.params.report))
    }
    create(req, key, criteria)
    if (key === 'bacs-file') create(req, 'major-c-bacs')
    delete state(req).drafts[group + '/' + key]
    flash(req, 'Report initiated.')
    return redirect(req, res, url(group, req.params.report))
  })
  router.get('/:group(daily-checks|month-end)/:report(' + reportPattern + ')/cancel', (req, res) => redirect(req, res, url(req.params.group, req.params.report)))
  router.post('/:group(daily-checks|month-end)/:report(' + reportPattern + ')/cancel', (req, res) => {
    if (req.body.cancel !== 'yes') return redirect(req, res, url(req.params.group, req.params.report + '/create'))
    delete state(req).drafts[req.params.group + '/' + req.params.report]
    return redirect(req, res, url(req.params.group, req.params.report))
  })

  // Supplied FMV flows are available both standalone and from their checks context.
  require('./finance-movements')(router, helpers, { render, errors, redirect, create, refresh, summary, reportTable, denied, access, row, cell, url, prerequisites })

  // Compatibility entry URLs lead to the corresponding RM form, never the inherited Fines screens.
  const aliases = { 'create-suspense-report': 'suspense/create', 'create-suspense-report-2': 'suspense/create', 'create-cheques-report': 'cheques-report/create', 'create-bacs-payments': 'bacs-payments/create', 'unpresented-cheques': 'cheques-report', 'presented-cheques': 'cheques-report', 'payout-minor': 'payout', 'payout-major': 'payout', 'payout-hmcts': 'payout', 'payout-method-normal': 'payout/normal', 'payout-method-demand': 'payout/demand' }
  router.all('/:group(daily-checks|month-end|quarter-year-end|financial-movements)/:screen', (req, res) => redirect(req, res, url(req.params.group, aliases[req.params.screen] || (req.params.group === 'financial-movements' ? 'print-cheques' : 'task-list'))))
  router.all('/:group(daily-checks|month-end|quarter-year-end|financial-movements)/*', (req, res) => redirect(req, res, req.params.group === 'financial-movements' ? base + '/financial-movements' : url(req.params.group, 'task-list')))
  router.all('/checks/*', (req, res) => redirect(req, res, base))
  return router
}
