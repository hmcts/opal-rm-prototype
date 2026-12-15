const express = require(require.resolve('express', { paths: [require.resolve('govuk-prototype-kit')] }))
const examples = require('../data/finance-examples.json')
const { BUSINESS_UNIT, state, flash, takeFlash, list, hasInput, date } = require('./finance-rm-state')

const previousExampleReference = '123'
const suspenseExample = examples.suspenseItems.find(item => item.id === 'susp-013')
const cashExample = examples.suspenseItems.find(item => item.id === 'susp-016')
const maintenanceOverpaymentExample = examples.suspenseItems.find(item => item.id === 'susp-015')
const suspenseUser = 'Joe Bloggs'
const cheque = 'Pay by cheque'
const ukBacs = 'Pay by BACS (UK)'
const nonUkBankTransfer = 'Pay by bank transfer (non-UK)'

function validIban(iban) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, letter => String(letter.charCodeAt(0) - 55))
  return BigInt(digits) % 97n === 1n
}

function validateRepaymentBankDetails(body, method, errors) {
  const nonUk = method === nonUkBankTransfer
  const accountNameField = nonUk ? '3rdPartNonUkAccountName' : '3rdPartAccountName'
  const referenceField = nonUk ? '3rdPartNonUkPaymentReference' : '3rdPartPaymentReference'
  const read = field => typeof body[field] === 'string' ? body[field].trim() : ''
  const name = read(accountNameField)
  const reference = read(referenceField)
  if (!name) errors[accountNameField] = 'Enter name on account'
  if (!reference) errors[referenceField] = 'Enter a payment reference'
  else if (reference.length > 18) errors[referenceField] = 'Payment reference must be 18 characters or fewer'

  if (nonUk) {
    const sortCode = read('3rdPartNonUkSortCode').replace(/\s/g, '')
    const bicOrSwiftCode = read('3rdPartBicOrSwiftCode').replace(/\s/g, '').toUpperCase()
    const iban = read('3rdPartIBAN').replace(/\s/g, '').toUpperCase()
    if (sortCode && !/^\d{1,12}$/.test(sortCode)) errors['3rdPartNonUkSortCode'] = 'Enter a branch code or sort code with 12 digits or fewer'
    if (!bicOrSwiftCode) errors['3rdPartBicOrSwiftCode'] = 'Enter a BIC or SWIFT code'
    else if (!/^[A-Z0-9]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(bicOrSwiftCode)) errors['3rdPartBicOrSwiftCode'] = 'Enter a BIC or SWIFT code in the correct format'
    if (!iban) errors['3rdPartIBAN'] = 'Enter an IBAN'
    else if (!validIban(iban)) errors['3rdPartIBAN'] = 'Enter an IBAN in the correct format'
    return {
      name, bicOrSwiftCode, iban, reference,
      bankName: read('3rdPartNonUkBankName'),
      sortCode,
      accountNumber: read('3rdPartNonUkAccountNumber')
    }
  }

  const sortCode = read('3rdPartSortCode').replace(/[\s-]/g, '')
  const accountNumber = read('3rdPartAccountNumber').replace(/\s/g, '')
  if (!read('3rdPartSortCode')) errors['3rdPartSortCode'] = 'Enter a sort code'
  else if (!/^\d{6}$/.test(sortCode)) errors['3rdPartSortCode'] = 'Enter a 6-digit sort code'
  if (!accountNumber) errors['3rdPartAccountNumber'] = 'Enter an account number'
  else if (!/^\d{6,8}$/.test(accountNumber)) errors['3rdPartAccountNumber'] = 'Enter an account number with 6 to 8 digits'
  return { name, sortCode, accountNumber, reference }
}

module.exports = function financeSuspense(helpers) {
  const router = express.Router(), base = '/finance/suspense', escape = helpers.escapeHtml
  const actions = ['transfer', 'confirm-transfer', 'repay-respondent', 'confirm-repay-respondent', 'confirm-repay-third-party', 'pay-hmcts', 'reverse', 'add-note']
  const canManage = req => !['none', 'view-only'].includes(state(req).role)
  const normalise = value => String(value || '').trim().replace(/^0+(?=\d)/, '')
  function repaymentFields(values) {
    const fields = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, helpers.getSingleValue(value)]))
    const legacyNonUk = fields.partyPaymentMethod === 'Pay by BACS (Non-UK)'

    for (const suffix of ['AccountName', 'SortCode', 'PaymentReference']) {
      const ukField = '3rdPart' + suffix
      const nonUkField = '3rdPartNonUk' + suffix
      // Older forms submitted the UK and non-UK controls under the same name, in that order.
      const original = values[ukField]
      if (Array.isArray(original)) {
        fields[ukField] = original[0]
        fields[nonUkField] ??= original[1]
      } else if (legacyNonUk) {
        fields[nonUkField] ??= original
        fields[ukField] = ''
      }
      for (const field of [ukField, nonUkField]) {
        if (typeof fields[field] === 'string' && /^\s*,[\s,]*$/.test(fields[field])) fields[field] = ''
      }
    }

    if (legacyNonUk || fields.partyPaymentMethod === 'Non-UK bank account') fields.partyPaymentMethod = nonUkBankTransfer
    if (['Pay by BACS', 'UK bank account'].includes(fields.partyPaymentMethod)) fields.partyPaymentMethod = ukBacs
    return fields
  }
  function items(req) {
    const context = state(req)
    if (!context.suspense) {
      const legacy = req.session.data.financeUcd || {}
      context.suspense = structuredClone(examples.suspenseItems).map(item => {
        // Earlier activity for reference 123 was carried forward to item 1234.
        if (item.id === cashExample.id) return item
        const legacyReference = item.id === suspenseExample.id ? previousExampleReference : item.referenceNumber
        return { ...item,
          transactions: [...(legacy.suspenseTransactions?.[legacyReference] || []).map(txn => ({ ...txn, sessionMovement: true })), ...item.transactions],
          notes: [...(legacy.suspenseNotes?.[legacyReference] || []), ...item.notes] }
      })
      // Explicit fictional exhausted item for the blocked-action and List and delete examples.
      context.suspense.push({ referenceNumber: '900', balance: 0, balanceFormatted: '£0.00', transactions: [{ firstPayment: true, date: new Date().toISOString(), dateFormatted: date(new Date()), type: 'UN', typeLabel: 'Unidentified amount', paymentInType: 'Auto', accountNumber: '12345678A', source: 'allpay', amount: 0, amountFormatted: '£0.00' }], notes: [] })
      if (context.longHistory) for (let i = 0; i < 30; i++) context.suspense[0].notes.push({ text: 'Example history note ' + (i + 1), dateAdded: new Date(Date.now() - i * 1000).toISOString(), dateAddedFormatted: date(new Date()), authorName: suspenseUser })
    }
    return context.suspense.filter(item => !context.removedSuspense.includes(item.referenceNumber)).map(item => {
      item.businessUnit = BUSINESS_UNIT
      return item
    })
  }
  const find = (req, value) => items(req).find(item => item.referenceNumber === normalise(value))
  const amount = item => item.balance + item.transactions.filter(txn => txn.sessionMovement).reduce((total, txn) => total + txn.amount, 0)
  const version = item => item.transactions.length + item.notes.length
  const draftKey = (ref, action) => 'suspense/' + ref + '/' + action
  function migrateExample(context) {
    if (!context.suspense) return

    if (!context.suspense.some(item => item.id === cashExample.id)) {
      context.suspense.push(structuredClone(cashExample))
    }
    const overpayment = context.suspense.find(item => item.id === maintenanceOverpaymentExample.id)
    const overpaymentReceipt = overpayment?.transactions.find(transaction => transaction.firstPayment)
    if (overpaymentReceipt?.type === 'OF') {
      Object.assign(overpaymentReceipt, maintenanceOverpaymentExample.transactions[0])
    }

    const item = context.suspense?.find(item => item.id === suspenseExample.id)
    if (!item) return

    // Refresh the seeded payment while preserving any notes and movements from the session.
    if (item.balance === 80) {
      const original = item.transactions.find(transaction => transaction.firstPayment)
      if (original) Object.assign(original, suspenseExample.transactions[0])
      item.balance = suspenseExample.balance
      item.balanceFormatted = suspenseExample.balanceFormatted
    }

    if (item.referenceNumber !== previousExampleReference) return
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
    const item = values.item, action = values.action || template
    const savedDraft = item ? state(req).drafts[draftKey(item.referenceNumber, action)] || {} : {}
    const draft = action === 'confirm-repay-third-party' ? repaymentFields(savedDraft) : savedDraft
    const ref = values.suspenseRef || item?.referenceNumber
    const target = ref ? state(req).targets?.[ref + '/' + action.replace('confirm-', '')] : null
    const account = accountFor(target)
    const accountRowOptions = {
      respondentConfirmation: ['confirm-transfer', 'confirm-repay-respondent'].includes(template),
      includeFrequencyInAmount: template !== 'confirm-transfer'
    }
    const original = item?.transactions.find(txn => txn.firstPayment)
    const snapshot = item ? { ...item, balance: amount(item), balanceFormatted: helpers.money(String(amount(item))), firstPaymentTransaction: original ? { ...original, createdFormatted: date(original.date, true) } : null } : null
    const ids = { accountNumber: 'account-number', suspenseNote: 'suspense-note' }
    const message = takeFlash(req)
    const fieldOrder = [
      'accountNumber', '3rdPartyType', '3rdPartyTypeIndividualLastName', '3rdPartyTypeIndividualCompanyName', '3rdPartyCountry', 'partyPaymentMethod',
      '3rdPartAccountName', '3rdPartSortCode', '3rdPartAccountNumber', '3rdPartPaymentReference',
      '3rdPartNonUkAccountName', '3rdPartBicOrSwiftCode', '3rdPartIBAN', '3rdPartNonUkPaymentReference', '3rdPartNonUkSortCode',
      'amountToTransfer', 'amountToRepay', 'suspenseNote'
    ]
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
    migrateExample(context)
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
    const bank = creditor.bank
    const bankDetails = bank && (creditor.method === nonUkBankTransfer
      ? [row('BIC or SWIFT code', bank.bicOrSwiftCode), row('IBAN', bank.iban), row('Payment reference', bank.reference),
          ...[['Bank name', bank.bankName], ['Branch code or sort code', bank.sortCode], ['Account number', bank.accountNumber]]
            .filter(([, value]) => value)
            .map(([key, value]) => row(key, value))]
      : [row('Sort code', bank.sortCode), row('Account number', bank.accountNumber), row('Payment reference', bank.reference)])
    return res.render('finance/checks/summary', { pageName: 'Minor creditor ' + creditor.reference, backHref: base + '/item?ref=' + creditor.suspenseRef,
      sourceErrors: [], errorSummary: [], general: [row('Name', creditor.name), row('Address', creditor.address), row('Payment method', creditor.method), row('Amount', helpers.money(String(creditor.amount)))],
      criteriaHeading: 'Bank details', criteria: bank ? [row('Name on account', bank.name), ...bankDetails] : [] })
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
    const context = state(req), action = req.params.action, messages = {}
    const body = action === 'confirm-repay-third-party' ? repaymentFields(req.body) : req.body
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
    if (!note) messages.suspenseNote = 'Enter suspense note'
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
    const paymentMethod = body.partyPaymentMethod
    let bank = null
    if (action === 'confirm-repay-third-party') {
      if (!['Individual', 'Company'].includes(body['3rdPartyType'])) messages['3rdPartyType'] = 'Select creditor type'
      if (body['3rdPartyType'] === 'Individual' && !String(body['3rdPartyTypeIndividualLastName'] || '').trim()) messages['3rdPartyTypeIndividualLastName'] = 'Enter last name'
      if (body['3rdPartyType'] === 'Company' && !String(body['3rdPartyTypeIndividualCompanyName'] || '').trim()) messages['3rdPartyTypeIndividualCompanyName'] = 'Enter company name'
      if (body['3rdPartyCountry'] && !helpers.isCountry(body['3rdPartyCountry'])) messages['3rdPartyCountry'] = 'Select a country from the list'
      if (![cheque, ukBacs, nonUkBankTransfer].includes(paymentMethod)) messages.partyPaymentMethod = 'Select bank account'
      if (paymentMethod === ukBacs || paymentMethod === nonUkBankTransfer) bank = validateRepaymentBankDetails(body, paymentMethod, messages)
    }
    if (Object.keys(messages).length) return render(req, res, action, { item, action }, messages)
    const now = new Date(), displayDate = date(now), amountInPence = Number(pence)
    if (note) item.notes.unshift({ text: note, authorName: suspenseUser, dateAdded: now.toISOString(), dateAddedFormatted: displayDate })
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
        context.credits.push({ reference, suspenseRef: item.referenceNumber, name, address, method: paymentMethod, amount: amountInPence, bank })
        detail = ['Creditor type: ' + body['3rdPartyType'], name, address, paymentMethod, bank ? 'Payment reference: ' + bank.reference : ''].filter(Boolean).map(escape).join(' | ') + ' | Minor creditor: <a class="govuk-link" href="' + base + '/creditor/' + reference + '">' + reference + '</a>'
        if (paymentMethod === ukBacs) context.pending.bacs++
        if (paymentMethod === cheque) context.chequeQueue.minor++
      } else if (action === 'pay-hmcts') { type = 'Transfer to HMCTS/Other'; detail = ''; context.pending.hmcts = true; context.hmctsTransferAmount = (context.hmctsTransferAmount || 0) + amountInPence }
      else { type = 'Reverse'; detail = list(body.dishonouredCheque).includes('Dishonoured cheque') ? 'Dishonoured cheque' : '' }
      item.transactions.unshift({ sessionMovement: true, date: now.toISOString(), dateFormatted: displayDate, authorName: suspenseUser, type, detail, amount: -amountInPence, amountFormatted: helpers.money(String(amountInPence)) })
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
