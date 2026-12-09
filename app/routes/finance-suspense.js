const express = require(require.resolve('express', { paths: [require.resolve('govuk-prototype-kit')] }))
const examples = require('../data/finance-examples.json')
const { state, flash, takeFlash, list, hasInput, date } = require('./finance-rm-state')

const previousExampleReference = '123'
const suspenseExample = examples.suspenseItems.find(item => item.id === 'susp-013')

module.exports = function financeSuspense(helpers) {
  const router = express.Router(), base = '/finance/suspense', escape = helpers.escapeHtml
  const actions = ['transfer', 'confirm-transfer', 'repay-respondent', 'confirm-repay-respondent', 'confirm-repay-third-party', 'pay-hmcts', 'reverse', 'add-note']
  const canManage = req => !['none', 'view-only'].includes(state(req).role)
  const normalise = value => String(value || '').trim().replace(/^0+(?=\d)/, '')
  function items(req) {
    const context = state(req)
    if (!context.suspense) {
      const legacy = req.session.data.financeUcd || {}
      context.suspense = structuredClone(examples.suspenseItems).map(item => {
        const legacyReference = item.id === suspenseExample.id ? previousExampleReference : item.referenceNumber
        return { ...item,
          transactions: [...(legacy.suspenseTransactions?.[legacyReference] || []).map(txn => ({ ...txn, sessionMovement: true })), ...item.transactions],
          notes: [...(legacy.suspenseNotes?.[legacyReference] || []), ...item.notes] }
      })
      // Explicit fictional exhausted item for the blocked-action and List and delete examples.
      context.suspense.push({ referenceNumber: '900', balance: 0, balanceFormatted: '£0.00', transactions: [{ firstPayment: true, date: new Date().toISOString(), dateFormatted: date(new Date()), type: 'UN', typeLabel: 'Unidentified amount', paymentInType: 'Auto', accountNumber: '12345678A', source: 'allpay', amount: 0, amountFormatted: '£0.00' }], notes: [] })
      if (context.longHistory) for (let i = 0; i < 30; i++) context.suspense[0].notes.push({ text: 'Example history note ' + (i + 1), dateAdded: new Date(Date.now() - i * 1000).toISOString(), dateAddedFormatted: date(new Date()), authorName: 'Joe Bloggs' })
    }
    return context.suspense.filter(item => !context.removedSuspense.includes(item.referenceNumber))
  }
  const find = (req, value) => items(req).find(item => item.referenceNumber === normalise(value))
  const amount = item => item.balance + item.transactions.filter(txn => txn.sessionMovement).reduce((total, txn) => total + txn.amount, 0)
  const version = item => item.transactions.length + item.notes.length
  const draftKey = (ref, action) => 'suspense/' + ref + '/' + action
  function migrateExampleReference(context) {
    const item = context.suspense?.find(item => item.id === suspenseExample.id && item.referenceNumber === previousExampleReference)
    if (!item) return

    const reference = suspenseExample.referenceNumber
    item.referenceNumber = reference
    context.removedSuspense = context.removedSuspense.map(ref => ref === previousExampleReference ? reference : ref)
    for (const creditor of context.credits) {
      if (creditor.suspenseRef === previousExampleReference) creditor.suspenseRef = reference
    }
    for (const action of actions) {
      const oldDraft = draftKey(previousExampleReference, action)
      if (Object.hasOwn(context.drafts, oldDraft)) {
        context.drafts[draftKey(reference, action)] = context.drafts[oldDraft]
        delete context.drafts[oldDraft]
      }
      const oldTarget = previousExampleReference + '/' + action
      if (context.targets && Object.hasOwn(context.targets, oldTarget)) {
        context.targets[reference + '/' + action] = context.targets[oldTarget]
        delete context.targets[oldTarget]
      }
    }
  }
  const accountFor = value => {
    const ref = String(value || '').trim().toUpperCase()
    return helpers.accounts().find(account => account.ref === ref || (/^\d{8}$/.test(ref) && account.ref.slice(0, 8) === ref))
  }
  function redirect(req, res, href) { req.session.save(error => error ? res.status(500).send('The example could not be saved. Try again.') : res.redirect(href)) }
  function render(req, res, template, values = {}, messages = {}) {
    const item = values.item, action = values.action || template, draft = item ? state(req).drafts[draftKey(item.referenceNumber, action)] || {} : {}
    const ref = values.suspenseRef || item?.referenceNumber
    const target = ref ? state(req).targets?.[ref + '/' + action.replace('confirm-', '')] : null
    const account = accountFor(target)
    const accountRowOptions = template === 'confirm-transfer'
      ? { multilineAddress: true, balanceLabel: 'Account balance' }
      : undefined
    const original = item?.transactions.find(txn => txn.firstPayment)
    const snapshot = item ? { ...item, balance: amount(item), balanceFormatted: helpers.money(String(amount(item))), firstPaymentTransaction: original ? { ...original, createdFormatted: date(original.date, true) } : null } : null
    const ids = { accountNumber: 'account-number', suspenseNote: 'suspense-note' }
    const message = takeFlash(req)
    const fieldOrder = ['accountNumber', '3rdPartyType', '3rdPartyTypeIndividualLastName', '3rdPartyTypeIndividualCompanyName', 'partyPaymentMethod', '3rdPartAccountName', '3rdPartSortCode', '3rdPartAccountNumber', '3rdPartPaymentReference', 'amountToTransfer', 'amountToRepay', 'suspenseNote']
    const orderedErrors = Object.entries(messages).sort((a, b) => fieldOrder.indexOf(a[0]) - fieldOrder.indexOf(b[0]))
    return res.render('finance/suspense/' + template, { sourceErrors: orderedErrors.map(([key, text]) => ({ text, href: '#' + (ids[key] || key) })),
      fieldErrors: Object.fromEntries(Object.entries(messages).map(([key, text]) => [key, { text }])), sourceFlash: message?.text, sourceFlashVariant: message?.variant,
      showNav: ['search', 'item', 'not-found'].includes(template),
      canManage: canManage(req), routeGuardActive: hasInput(draft), data: { serviceDomain: 'RM', ...draft, ...values.data }, suspenseRef: ref,
      suspenseVersion: item ? version(item) : '', respondentAccount: account, respondentRows: account ? helpers.accountRows(account, accountRowOptions) : [],
      outstandingBalance: account && Number(account.balance) > 0,
      backHref: ref ? base + '/item?ref=' + ref : '/finance', ...values, item: snapshot,
      firstPaymentTxn: snapshot?.firstPaymentTransaction })
  }
  function denied(req, res) { return res.render('finance/checks/message', { pageName: 'You do not have permission to manage suspense items', message: 'Contact your administrator if you need access.', backHref: '/finance', sourceErrors: [], errorSummary: [], showNav: false }) }
  router.use('/suspense', (req, res, next) => {
    const context = state(req)
    if (context.role === 'none') return denied(req, res)
    migrateExampleReference(context)
    next()
  })
  router.all(/^\/suspense\/(?:transfer-maintenance-paid-in-advance|advance(?:\/review)?)(?:\.html)?\/?$/, (req, res) => redirect(req, res, '/finance'))
  router.get('/suspense', (req, res) => redirect(req, res, base + '/search'))
  router.get('/suspense/search', (req, res) => render(req, res, 'search', { data: { suspenseReference: '' } }))
  router.post(['/suspense/search', '/suspense/quick-search'], (req, res) => {
    const quick = req.path.endsWith('quick-search'), value = String(quick ? req.body.search || '' : req.body.suspenseReference || '').trim()
    const messages = !value ? { [quick ? 'search' : 'suspenseReference']: 'Enter a suspense reference number' } : !/^\d+$/.test(value) ? { [quick ? 'search' : 'suspenseReference']: 'Enter a valid suspense reference number' } : {}
    if (Object.keys(messages).length) {
      const item = quick && find(req, req.body.currentRef)
      if (item) return itemPage(req, res, item, messages, value)
      if (quick) return render(req, res, 'not-found', { referenceNumber: req.body.currentRef, searchValue: value }, messages)
      return render(req, res, 'search', { data: { suspenseReference: value } }, quick ? { suspenseReference: Object.values(messages)[0] } : messages)
    }
    const item = find(req, value)
    return redirect(req, res, item ? base + '/item?ref=' + item.referenceNumber : base + '/not-found?ref=' + encodeURIComponent(value))
  })
  router.get('/suspense/not-found', (req, res) => render(req, res, 'not-found', { referenceNumber: req.query.ref, searchValue: req.query.ref }))
  function itemPage(req, res, item, messages = {}, searchValue = item.referenceNumber) {
    const notes = item.notes.map(note => ({ ...note, type: 'Note', isNote: true, detail: escape(note.text), date: note.dateAdded, dateFormatted: note.dateAddedFormatted, amountFormatted: '' }))
    const types = { 'Transferred to respondent': 'Transfer to respondent', 'Repaid to respondent': 'Repay to respondent', 'Transferred to HMCTS/Other': 'Transfer to HMCTS/Other', Reversed: 'Reverse' }
    const all = [...item.transactions.map(txn => ({ ...txn, type: types[txn.type] || txn.type, accountHref: accountFor(txn.accountNumber) ? '/active-case/' + encodeURIComponent(accountFor(txn.accountNumber).id) : null })), ...notes].sort((a, b) => String(b.date).localeCompare(String(a.date)))
    const page = helpers.page(all, req, base + '/item?ref=' + item.referenceNumber)
    return render(req, res, 'item', { item, history: page.items, sourcePagination: page.pagination, searchValue }, messages)
  }
  router.get('/suspense/item', (req, res) => {
    const item = find(req, req.query.ref)
    if (!item) return redirect(req, res, base + '/search')
    // Returning to the item ends its unfinished action and removes its selected account.
    for (const action of actions) delete state(req).drafts[draftKey(item.referenceNumber, action)]
    for (const key of Object.keys(state(req).targets || {})) if (key.startsWith(item.referenceNumber + '/')) delete state(req).targets[key]
    return itemPage(req, res, item)
  })
  router.get('/suspense/creditor/:ref', (req, res) => {
    const creditor = state(req).credits.find(credit => credit.reference === req.params.ref)
    if (!creditor) return redirect(req, res, base + '/search')
    const row = (key, value) => ({ key: { text: key }, value: value ? { text: String(value) } : { html: '<span aria-label="No data">—</span>' } })
    return res.render('finance/checks/summary', { pageName: 'Minor creditor ' + creditor.reference, backHref: base + '/item?ref=' + creditor.suspenseRef,
      sourceErrors: [], errorSummary: [], general: [row('Name', creditor.name), row('Address', creditor.address), row('Payment method', creditor.method), row('Amount', helpers.money(String(creditor.amount)))],
      criteria: creditor.bank ? [row('Name on account', creditor.bank.name), row('Sort code', creditor.bank.sortCode), row('Account number', creditor.bank.accountNumber), row('Payment reference', creditor.bank.reference)] : [] })
  })
  router.get('/suspense/cannot-action', (req, res) => {
    const item = find(req, req.query.ref)
    return item ? render(req, res, 'cannot-action', { item, attemptedAction: req.query.action }) : redirect(req, res, base + '/search')
  })
  router.use('/suspense/:action(' + actions.join('|') + ')', (req, res, next) => canManage(req) ? next() : denied(req, res))
  function actionItem(req, res) {
    const item = find(req, req.method === 'POST' ? req.body.suspenseRef : req.query.ref)
    if (!item) { redirect(req, res, base + '/search'); return null }
    const action = req.params.action
    if (action !== 'add-note' && amount(item) <= 0) { redirect(req, res, base + '/cannot-action?ref=' + item.referenceNumber + '&action=' + action); return null }
    return item
  }
  router.get('/suspense/:action(' + actions.join('|') + ')', (req, res) => {
    const item = actionItem(req, res)
    if (!item) return
    const action = req.params.action
    if (['confirm-transfer', 'confirm-repay-respondent'].includes(action)) {
      const first = action.replace('confirm-', ''), target = state(req).targets?.[item.referenceNumber + '/' + first]
      if (!accountFor(target)) return redirect(req, res, base + '/' + first + '?ref=' + item.referenceNumber)
    }
    return render(req, res, action, { item, action, backHref: action.startsWith('confirm-') && action !== 'confirm-repay-third-party' ? base + '/' + action.replace('confirm-', '') + '?ref=' + item.referenceNumber : base + '/item?ref=' + item.referenceNumber })
  })
  router.post('/suspense/:action(' + actions.join('|') + ')', (req, res) => {
    const item = actionItem(req, res)
    if (!item) return
    const context = state(req), action = req.params.action, body = req.body, messages = {}
    context.drafts[draftKey(item.referenceNumber, action)] = body
    if (['transfer', 'repay-respondent'].includes(action)) {
      const entered = String(body.accountNumber || '').trim().toUpperCase(), account = accountFor(entered)
      if (!entered) messages.accountNumber = 'Enter an account number'
      else if (!/^\d{8}[A-Z0-9]?$/i.test(entered)) messages.accountNumber = 'Enter an account number in the correct format'
      if (Object.keys(messages).length) return render(req, res, action, { item, action }, messages)
      if (!account) return render(req, res, 'respondent-not-found', { item, action, enteredAccount: entered, backHref: base + '/' + action + '?ref=' + item.referenceNumber })
      context.targets = context.targets || {}; context.targets[item.referenceNumber + '/' + action] = account.ref
      return redirect(req, res, base + '/confirm-' + action + '?ref=' + item.referenceNumber)
    }
    if (String(body.suspenseVersion) !== String(version(item))) {
      flash(req, 'This suspense item has changed. Check its balance and try again.', 'warning')
      return redirect(req, res, base + '/item?ref=' + item.referenceNumber)
    }
    const note = String(body.suspenseNote || '').trim()
    if (action === 'add-note' && !note) messages.suspenseNote = 'Enter suspense note'
    if (note.length > 1000) messages.suspenseNote = 'Suspense note must be 1,000 characters or fewer'
    const full = ['pay-hmcts', 'reverse'].includes(action), amountField = action === 'confirm-transfer' ? 'amountToTransfer' : 'amountToRepay'
    const pence = full ? String(amount(item)) : helpers.parseMoney(String(body[amountField] || ''))
    if (action !== 'add-note' && !full) {
      const transfer = action === 'confirm-transfer', thirdParty = action === 'confirm-repay-third-party', verb = transfer ? 'transfer' : 'repay'
      if (!String(body[amountField] || '').trim()) messages[amountField] = thirdParty ? 'Enter amount to repay' : 'Enter an amount to ' + verb
      else if (pence === null || BigInt(pence || '0') <= 0n) messages[amountField] = thirdParty ? 'Enter a valid amount' : 'Enter a valid amount to ' + verb
      else if (BigInt(pence) > BigInt(amount(item))) messages[amountField] = 'Amount to ' + verb + ' cannot be higher than the balance'
    }
    const targetAction = action.replace('confirm-', ''), account = accountFor(context.targets?.[item.referenceNumber + '/' + targetAction])
    if (['confirm-transfer', 'confirm-repay-respondent'].includes(action) && !account) return redirect(req, res, base + '/' + targetAction + '?ref=' + item.referenceNumber)
    if (action === 'confirm-repay-third-party') {
      if (!['Individual', 'Company'].includes(body['3rdPartyType'])) messages['3rdPartyType'] = 'Select creditor type'
      if (body['3rdPartyType'] === 'Individual' && !String(body['3rdPartyTypeIndividualLastName'] || '').trim()) messages['3rdPartyTypeIndividualLastName'] = 'Enter last name'
      if (body['3rdPartyType'] === 'Company' && !String(body['3rdPartyTypeIndividualCompanyName'] || '').trim()) messages['3rdPartyTypeIndividualCompanyName'] = 'Enter company name'
      if (!['Pay by cheque', 'Pay by BACS'].includes(body.partyPaymentMethod)) messages.partyPaymentMethod = 'Select payment method'
      if (body.partyPaymentMethod === 'Pay by BACS') {
        for (const [name, text] of [['3rdPartAccountName', 'Enter name on account'], ['3rdPartSortCode', 'Enter sort code'], ['3rdPartAccountNumber', 'Enter account number'], ['3rdPartPaymentReference', 'Enter a payment reference']]) if (!String(body[name] || '').trim()) messages[name] = text
        if (body['3rdPartSortCode'] && !/^\d{6}$/.test(String(body['3rdPartSortCode']).replace(/[\s-]/g, ''))) messages['3rdPartSortCode'] = 'Enter a 6-digit sort code'
        if (body['3rdPartAccountNumber'] && !/^\d{8}$/.test(String(body['3rdPartAccountNumber']).trim())) messages['3rdPartAccountNumber'] = 'Enter an 8-digit account number'
        if (String(body['3rdPartPaymentReference'] || '').length > 18) messages['3rdPartPaymentReference'] = 'Payment reference must be 18 characters or fewer'
      }
    }
    if (Object.keys(messages).length) return render(req, res, action, { item, action }, messages)
    const now = new Date(), displayDate = date(now), amountInPence = Number(pence)
    if (note) item.notes.unshift({ text: note, authorName: typeof helpers.currentUser === 'string' ? helpers.currentUser : 'Joe Bloggs', dateAdded: now.toISOString(), dateAddedFormatted: displayDate })
    let message = 'Suspense note added.'
    if (action !== 'add-note') {
      let type, detail
      if (account) {
        type = action === 'confirm-transfer' ? 'Transfer to respondent' : 'Repay to respondent'
        detail = 'Respondent account: <a class="govuk-link" href="/active-case/' + encodeURIComponent(account.id) + '">' + escape(account.ref) + '</a> | ' + escape(account.name)
      } else if (action === 'confirm-repay-third-party') {
        type = 'Repaid to third party'
        const name = body['3rdPartyType'] === 'Company' ? body['3rdPartyTypeIndividualCompanyName'] : [body['3rdPartyTypeIndividualTitle'], body['3rdPartyTypeIndividualFirstName'], body['3rdPartyTypeIndividualLastName']].filter(Boolean).join(' ')
        const country = body['3rdPartyCountry'] ? helpers.getCountryLabel(body['3rdPartyCountry']) : ''
        const address = [1, 2, 3, 4, 5].map(n => body['3rdPartyAddressL' + n]).concat(body['3rdPartyPostCode'], country).filter(Boolean).join(', ')
        const reference = String(25000083 + context.credits.length) + 'L'
        const bank = body.partyPaymentMethod === 'Pay by BACS' ? { name: body['3rdPartAccountName'], sortCode: body['3rdPartSortCode'], accountNumber: body['3rdPartAccountNumber'], reference: body['3rdPartPaymentReference'] } : null
        context.credits.push({ reference, suspenseRef: item.referenceNumber, name, address, method: body.partyPaymentMethod, amount: amountInPence, bank })
        detail = ['Creditor type: ' + body['3rdPartyType'], name, address, body.partyPaymentMethod, bank ? 'Payment reference: ' + bank.reference : ''].filter(Boolean).map(escape).join(' | ') + ' | Minor creditor: <a class="govuk-link" href="' + base + '/creditor/' + reference + '">' + reference + '</a>'
        if (body.partyPaymentMethod === 'Pay by BACS') context.pending.bacs++
        else context.chequeQueue.minor++
      } else if (action === 'pay-hmcts') { type = 'Transfer to HMCTS/Other'; detail = ''; context.pending.hmcts = true; context.hmctsTransferAmount = (context.hmctsTransferAmount || 0) + amountInPence }
      else { type = 'Reverse'; detail = list(body.dishonouredCheque).includes('Dishonoured cheque') ? 'Dishonoured cheque' : '' }
      item.transactions.unshift({ sessionMovement: true, date: now.toISOString(), dateFormatted: displayDate, authorName: typeof helpers.currentUser === 'string' ? helpers.currentUser : 'Joe Bloggs', type, detail, amount: -amountInPence, amountFormatted: helpers.money(String(amountInPence)) })
      const verb = { 'confirm-transfer': 'transferred to respondent', 'confirm-repay-respondent': 'repaid to respondent', 'confirm-repay-third-party': 'repaid to third party', 'pay-hmcts': 'transferred to HMCTS/Other', reverse: 'reversed' }[action]
      message = helpers.money(String(amountInPence)) + ' ' + verb + (action === 'reverse' && detail ? ' – dishonoured cheque' : '') + '.'
    }
    delete context.drafts[draftKey(item.referenceNumber, action)]
    if (context.targets) delete context.targets[item.referenceNumber + '/' + targetAction]
    flash(req, message)
    return redirect(req, res, base + '/item?ref=' + item.referenceNumber)
  })
  // Stale inherited routes cannot bypass the current journey's guards.
  router.all('/suspense/*', (req, res) => redirect(req, res, base + '/search'))
  return router
}
