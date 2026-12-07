const { state, flash, list, datetime, today } = require('./finance-rm-state')

module.exports = function financeMovements(router, helpers, ui) {
  const { render, errors, redirect, create, refresh, reportTable, denied, access, cell, url } = ui
  const groupPattern = ':group(daily-checks|month-end|financial-movements)'
  const accountFor = value => helpers.accounts().find(account => account.ref === String(value || '').trim().toUpperCase())
  function funds(req) {
    const context = state(req)
    // Fictional balances are consumed in this session, so a repeat run cannot pay them twice.
    context.payoutFunds ||= (context.empty ? [] : [
      { id: 'minor-cheque', creditor: 'Minor creditor', method: 'Cheques', account: '26000050B' },
      { id: 'minor-bacs', creditor: 'Minor creditor', method: 'BACS', account: '26000051C' },
      { id: 'major-cheque', creditor: 'Major creditor', method: 'Cheques' },
      { id: 'hmcts-bacs', creditor: 'Major creditor', method: 'BACS', hmcts: true }
    ]).map(record => ({ ...record, amount: 12500, due: 7500 }))
    if (context.hmctsTransferAmount) {
      const record = context.payoutFunds.find(record => record.hmcts)
      if (record) { record.amount += context.hmctsTransferAmount; record.due += context.hmctsTransferAmount }
      else context.payoutFunds.push({ id: 'hmcts-bacs', creditor: 'Major creditor', method: 'BACS', hmcts: true, amount: context.hmctsTransferAmount, due: context.hmctsTransferAmount })
      delete context.hmctsTransferAmount
    }
    return context.payoutFunds
  }
  const back = group => group === 'financial-movements' ? '/finance/financial-movements' : url(group, 'task-list')
  const payoutValues = (req, group, type) => ({ pageName: 'Pay creditors (' + type.toLowerCase() + ')', payoutType: type,
    cancelHref: url(group, 'payout'), formAction: url(group, 'payout/' + type.toLowerCase()),
    accountNames: Object.fromEntries(helpers.accounts().map(account => [account.ref, account.name])), values: state(req).drafts['payout/' + type] || {} })
  router.use('/' + groupPattern + '/payout', (req, res, next) => access(req, 'payout') && state(req).role !== 'view-only' ? next() : denied(req, res))
  function payoutPageValues(req) {
    const group = req.params.group, runs = state(req).payouts.filter(run => today(run.created))
    const records = runs.flatMap(run => run.rows.map(record => ({ run, record })))
    const page = helpers.page(records, req, url(group, 'payout'))
    const rows = page.items.map(({ run, record }) => {
      const pending = run.status === 'In progress' || run.status === 'Error'
      return [
        { ...cell(datetime(run.created)), attributes: { 'data-sort-value': Date.parse(run.created) } }, cell(record.creditor), cell(record.method),
        { ...cell(pending ? null : record.count), format: 'numeric', attributes: { 'data-sort-value': pending ? -1 : record.count } },
        { ...cell(pending ? null : helpers.money(String(record.amount))), format: 'numeric', attributes: { 'data-sort-value': pending ? -1 : record.amount } }, cell(run.status)
      ]
    })
    return { pageName: 'Pay out creditors', backHref: back(group), showNav: true, formAction: url(group, 'payout'), refreshAction: url(group, 'payout/refresh'),
      head: ['Date and time', 'Creditor', 'Paid by', 'Payouts made', 'Total amount', 'Status'].map((text, index) => ({ text,
        ...([3, 4].includes(index) ? { format: 'numeric' } : {}), attributes: { 'aria-sort': index === 0 ? 'descending' : 'none' } })), rows, pagination: page.pagination }
  }
  router.get('/' + groupPattern + '/payout', (req, res) => {
    delete state(req).drafts['payout/Normal']; delete state(req).drafts['payout/Demand']
    return render(req, res, 'payout', payoutPageValues(req))
  })
  router.post('/' + groupPattern + '/payout', (req, res) => {
    if (!['Normal', 'Demand'].includes(req.body.payoutType)) return errors(req, res, 'payout', payoutPageValues(req), { payoutType: 'Select type of payout' })
    return redirect(req, res, url(req.params.group, 'payout/' + req.body.payoutType.toLowerCase()))
  })
  router.get('/' + groupPattern + '/payout/:type(normal|demand)', (req, res) => render(req, res, 'payout-form', payoutValues(req, req.params.group, req.params.type === 'normal' ? 'Normal' : 'Demand')))
  router.post('/' + groupPattern + '/payout/:type(normal|demand)', (req, res) => {
    const type = req.params.type === 'normal' ? 'Normal' : 'Demand', context = state(req), body = req.body, messages = {}
    const minimum = helpers.parseMoney(String(body.minimumPayment || ''))
    if (!['Hold', 'Release'].includes(body.processingOption)) messages.processingOption = 'Select payment processing option'
    if (!String(body.minimumPayment || '').trim()) messages.minimumPayment = 'Enter minimum payment amount'
    else if (!/^\d+(?:\.\d+)?$/.test(String(body.minimumPayment).trim())) messages.minimumPayment = 'Enter numbers only'
    else if (String(body.minimumPayment).trim().split('.')[0].length > 6) messages.minimumPayment = 'Enter 6 digits or fewer'
    else if (minimum === null) messages.minimumPayment = 'Enter a minimum payment with no more than 2 decimal places'
    const account = accountFor(body.respondentAccount)
    if (type === 'Demand') {
      if (!body.respondentAccount) messages.respondentAccount = 'Enter respondent account number'
      else if (!/^[A-Z0-9]{9}$/i.test(body.respondentAccount.trim())) messages.respondentAccount = 'Enter a 9-digit account number in the format 0012345AB'
      else if (!account) messages.respondentAccount = 'Respondent account number is not recognised'
    }
    context.drafts['payout/' + type] = body
    if (Object.keys(messages).length) return errors(req, res, 'payout-form', payoutValues(req, req.params.group, type), messages)
    const includeMajor = type === 'Normal' && list(body.includeMajor).includes('yes')
    const allocations = funds(req).filter(record => type === 'Demand' ? record.account === account.ref : record.creditor === 'Minor creditor' || includeMajor)
      .map(record => ({ id: record.id, creditor: record.creditor, method: record.method, amount: body.processingOption === 'Hold' ? Math.min(record.due, record.amount) : record.amount, due: record.due }))
      .filter(record => record.amount > 0 && record.amount >= Number(minimum))
    for (const allocation of allocations) {
      const record = funds(req).find(record => record.id === allocation.id)
      record.amount -= allocation.amount
      record.due = Math.max(0, record.due - allocation.amount)
    }
    const rows = [
      { creditor: 'Minor creditor', method: 'Cheques' }, { creditor: 'Minor creditor', method: 'BACS' },
      ...(includeMajor ? [{ creditor: 'Major creditor', method: 'Cheques' }, { creditor: 'Major creditor', method: 'BACS' }] : [])
    ].map(row => {
      const matches = allocations.filter(record => record.creditor === row.creditor && record.method === row.method)
      return { ...row, count: matches.length, amount: matches.reduce((total, record) => total + record.amount, 0) }
    })
    const run = { id: String(context.nextId++), created: new Date().toISOString(), type, processing: body.processingOption,
      minimum: Number(minimum), includeMajor, account: account?.ref, rows, allocations, status: 'In progress', target: context.payoutError ? 'Error' : allocations.length ? 'Payout made' : 'None to pay' }
    context.payouts.unshift(run)
    delete context.drafts['payout/' + type]
    flash(req, 'Payout to creditors initiated.')
    return redirect(req, res, url(req.params.group, 'payout'))
  })
  router.post('/' + groupPattern + '/payout/refresh', (req, res) => {
    const context = state(req)
    context.payouts.filter(run => run.status === 'In progress').forEach(run => {
      run.status = run.target
      if (run.status === 'Error') {
        context.payoutError = false
        for (const allocation of run.allocations) {
          const record = funds(req).find(record => record.id === allocation.id)
          record.amount += allocation.amount; record.due = allocation.due
        }
      }
      if (run.status !== 'Payout made') return
      if (run.includeMajor) {
        context.pending.major = funds(req).some(record => record.creditor === 'Major creditor' && !record.hmcts && record.amount > 0)
        context.pending.hmcts = funds(req).some(record => record.hmcts && record.amount > 0)
      }
      context.chequeQueue.minor += run.rows.filter(record => record.creditor === 'Minor creditor' && record.method === 'Cheques').reduce((total, record) => total + record.count, 0)
      context.chequeQueue.major += run.rows.filter(record => record.creditor === 'Major creditor' && record.method === 'Cheques').reduce((total, record) => total + record.count, 0)
      context.pending.bacs += run.rows.filter(record => record.method === 'BACS').reduce((total, record) => total + record.count, 0)
    })
    return redirect(req, res, url(req.params.group, 'payout'))
  })

  const printTabs = (group, active) => [{ text: 'To print', href: url(group, 'print-cheques'), active: active === 'queue' }, { text: 'Print report', href: url(group, 'print-report'), active: active === 'reports' }]
  router.get('/' + groupPattern + '/print-cheques', (req, res) => {
    delete state(req).drafts.print
    return render(req, res, 'print', { pageName: 'Print cheques', backHref: back(req.params.group), showNav: true,
      queue: state(req).chequeQueue, tabs: printTabs(req.params.group, 'queue'), nextHref: url(req.params.group, 'check-print-number') })
  })
  function numberValues(req) { return { pageName: 'Confirm next cheque', cancelHref: url(req.params.group, 'print-cheques'), formAction: url(req.params.group, 'check-print-number'), lastCheque: String(state(req).lastCheque).padStart(10, '0'), lastChequeValue: state(req).lastCheque, values: state(req).drafts.print || {} } }
  router.get('/' + groupPattern + '/check-print-number', (req, res) => {
    if (!state(req).chequeQueue.major && !state(req).chequeQueue.minor) return redirect(req, res, url(req.params.group, 'print-cheques'))
    return render(req, res, 'print-number', numberValues(req))
  })
  router.post('/' + groupPattern + '/check-print-number', (req, res) => {
    const context = state(req), entered = String(req.body.nextChequeNumber || '').trim(), messages = {}
    context.drafts.print = { nextChequeNumber: entered }
    if (!entered) messages.nextChequeNumber = 'Enter cheque number'
    else if (!/^\d+$/.test(entered)) messages.nextChequeNumber = 'Enter a valid cheque number'
    else if (entered.length > 6) messages.nextChequeNumber = 'You have entered too many numbers, re-enter cheque number'
    else if (Number(entered) <= context.lastCheque) messages.nextChequeNumber = 'You cannot proceed as you are reusing a cheque number. Contact the service desk.'
    if (Object.keys(messages).length) return errors(req, res, 'print-number', numberValues(req), messages)
    if (!context.chequeQueue.major && !context.chequeQueue.minor) return redirect(req, res, url(req.params.group, 'print-cheques'))
    const total = context.chequeQueue.major + context.chequeQueue.minor
    create(req, 'cheques-printed', {}, { count: total })
    if (context.chequeQueue.major) create(req, 'major-cheques', {}, { count: context.chequeQueue.major })
    context.lastCheque = Number(entered) + total - 1
    context.chequeQueue = { major: 0, minor: 0 }
    delete context.sequenceNumber; delete context.drafts.print
    flash(req, 'Cheques printed.')
    return redirect(req, res, url(req.params.group, 'print-report'))
  })
  router.get('/' + groupPattern + '/print-report', (req, res) => {
    const group = req.params.group, reports = state(req).reports.filter(report => ['cheques-printed', 'major-cheques'].includes(report.key) && today(report.created))
    return render(req, res, 'reports', { pageName: 'Print cheques', period: 'Print report', emptyMessage: 'No cheques printed reports have been created.', tabs: printTabs(group, 'reports'), showNav: true, backHref: back(group), refreshAction: url(group, 'print-report/refresh'), ...reportTable(req, reports, group, 'print-report') })
  })
  router.post('/' + groupPattern + '/print-report/refresh', (req, res) => { refresh(req, ['cheques-printed', 'major-cheques']); return redirect(req, res, url(req.params.group, 'print-report')) })

  const processTabs = (group, active) => [{ text: 'To process', href: url(group, 'process-presented-cheques'), active: active === 'queue' }, { text: 'Processed report', href: url(group, 'processed-presented-cheques'), active: active === 'reports' }]
  router.get('/' + groupPattern + '/process-presented-cheques', (req, res) => render(req, res, 'process', { pageName: 'Automated presented cheques', backHref: back(req.params.group), showNav: true,
    tabs: processTabs(req.params.group, 'queue'), files: state(req).files, processing: state(req).processingFiles?.length || 0, formAction: url(req.params.group, 'process-presented-cheques'), refreshAction: url(req.params.group, 'process-presented-cheques/refresh') }))
  router.post('/' + groupPattern + '/process-presented-cheques', (req, res) => {
    const context = state(req)
    if (context.files.length && !context.processingFiles?.length) {
      context.processingFiles = context.files.splice(0)
      create(req, 'automated-cheques', {}, { count: 50, amount: 125000, fileErrors: 1 })
    }
    return redirect(req, res, url(req.params.group, 'process-presented-cheques'))
  })
  function finishProcessing(req) {
    const context = state(req), count = context.processingFiles?.length || 0
    const currentReports = context.reports.filter(report => report.key === 'automated-cheques' && report.status === 'In progress')
    refresh(req, ['automated-cheques'])
    if (count) {
      const failed = currentReports.some(report => report.status === 'Error')
      if (failed) context.files.push(...context.processingFiles)
      context.processingFiles = []
      flash(req, failed ? 'The files could not be processed. Try again.' : count + (count === 1 ? ' file processed.' : ' files processed.'), failed ? 'error' : 'success')
    }
  }
  router.post('/' + groupPattern + '/process-presented-cheques/refresh', (req, res) => { finishProcessing(req); return redirect(req, res, url(req.params.group, 'process-presented-cheques')) })
  router.get('/' + groupPattern + '/processed-presented-cheques', (req, res) => {
    const group = req.params.group, reports = state(req).reports.filter(report => report.key === 'automated-cheques' && today(report.created))
    return render(req, res, 'reports', { pageName: 'Automated presented cheques', period: 'Today', emptyMessage: 'No automated presented cheques reports have been created.', tabs: processTabs(group, 'reports'), showNav: true, backHref: back(group), refreshAction: url(group, 'processed-presented-cheques/refresh'), ...reportTable(req, reports, group, 'processed-presented-cheques') })
  })
  router.post('/' + groupPattern + '/processed-presented-cheques/refresh', (req, res) => { finishProcessing(req); return redirect(req, res, url(req.params.group, 'processed-presented-cheques')) })
}
