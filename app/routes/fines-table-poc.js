// Fictional display fixtures for the standalone scrolling/pagination experiment.
// The account totals and repeated example amounts reproduce the design; they
// are illustrative, not a reconciled ledger or RM business rules.
const basePath = '/proof-of-concepts/fines-account-enquiry'
const pageSize = 25
const columns = [
  { key: 'dateAdded', text: 'Date added' },
  { key: 'imposition', text: 'Imposition' },
  { key: 'creditor', text: 'Creditor' },
  { key: 'imposed', text: 'Imposed', numeric: true },
  { key: 'paid', text: 'Paid/Written off', numeric: true },
  { key: 'balance', text: 'Balance', numeric: true },
  { key: 'dateImposed', text: 'Date imposed' },
  { key: 'offence', text: 'Offence' },
  { key: 'imposedBy', text: 'Imposed by' },
  { key: 'id', text: 'Imposition ID' }
]
const firstIds = [1, 3, 21, 23, 25, 27, 29, 31, 35, 38, 40, 43]
const examples = Array.from({ length: 34 }, (_, index) => ({
  dateAdded: '11 Nov 2013',
  imposition: 'FCOMP',
  creditor: [4, 6].includes(index) ? 'HOGGETT, Esme' : index === 8 ? 'PATEL, Dipam' : 'Royal Mail',
  imposed: 300,
  paid: 200,
  balance: index === 3 ? null : 100,
  dateImposed: '01 Jan 2014',
  offence: 'Theft of mail bag/postal packet',
  imposedBy: 'Birmingham Magistrates’ Court',
  // Continue with distinct synthetic IDs where Figma repeats its example ID.
  id: '360000000' + String(firstIds[index] || index + 32).padStart(4, '0')
}))

function pageHref(page, sort, direction, fragment = 'impositions') {
  return `${basePath}?${new URLSearchParams({ page, sort, direction })}#${fragment}`
}

module.exports = function finesTablePoc(router) {
  router.get(basePath, (req, res) => {
    const sort = columns.some(column => column.key === req.query.sort) ? req.query.sort : 'imposition'
    const direction = req.query.direction === 'descending' ? 'descending' : 'ascending'
    const pageCount = Math.ceil(examples.length / pageSize)
    const requestedPage = Number(req.query.page)
    const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(pageCount, requestedPage)) : 1
    const sorted = [...examples].sort((a, b) => {
      // Keep missing values at the end in both directions.
      if (a[sort] === null || b[sort] === null) return a[sort] === b[sort] ? 0 : a[sort] === null ? 1 : -1
      const difference = typeof a[sort] === 'number'
        ? a[sort] - b[sort]
        : a[sort].localeCompare(b[sort], 'en-GB', { numeric: true })
      return direction === 'descending' ? -difference : difference
    })
    const from = (page - 1) * pageSize
    const money = value => value.toLocaleString('en-GB', { style: 'currency', currency: 'GBP' })
    const cellClasses = 'govuk-!-padding-right-8'
    const tableHead = columns.map(column => ({
      html: `<a class="govuk-link" href="${pageHref(1, column.key, sort === column.key && direction === 'ascending' ? 'descending' : 'ascending')}">${column.text.replace(/ /g, '\u00a0')}</a>`,
      format: column.numeric ? 'numeric' : undefined,
      classes: cellClasses,
      attributes: {
        'aria-sort': sort === column.key ? direction : 'none',
        'data-poc-sort': column.key
      }
    }))
    const tableRows = sorted.slice(from, from + pageSize).map(row => columns.map(column => {
      const value = row[column.key]
      const cell = {
        // Keep each date, name and description together using native text.
        // This preserves readable columns without adding a nowrap CSS rule.
        text: column.numeric && value !== null ? money(value) : String(value).replace(/ /g, '\u00a0'),
        classes: cellClasses,
        format: column.numeric ? 'numeric' : undefined,
        attributes: { 'data-sort-value': value === null
          ? direction === 'ascending' ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER
          : value }
      }
      if (column.key === 'balance' && value !== null) cell.classes += ' govuk-!-font-weight-bold'
      if (value === null) cell.html = '<span role="img" aria-label="No data">—</span>'
      if (column.key === 'creditor') {
        cell.html = `<a class="govuk-link" href="${basePath}?preview=creditor#poc-message">${value.replace(/ /g, '\u00a0')}</a>`
      }
      return cell
    }))
    const previewLabels = {
      search: 'Search', accounts: 'Accounts', finance: 'Finance', reports: 'Reports',
      administration: 'Administration', signout: 'Sign out', note: 'Add account note',
      actions: 'More actions', adjust: 'Adjust', writeoff: 'Write off',
      glance: 'At a glance', defendant: 'Defendant', terms: 'Payment terms',
      enforcement: 'Enforcement', history: 'History and notes', creditor: 'Creditor details',
      privacy: 'Privacy', cookies: 'Cookies', accessibility: 'Accessibility statement'
    }
    const preview = previewLabels[req.query.preview]
    res.render('proof-of-concepts/fines-account-enquiry', {
      basePath, tableHead, tableRows, sort, direction, page,
      previewMessage: preview ? `${preview} is outside this proof of concept. Use the table to try horizontal scrolling, sorting and pagination.` : null,
      pagination: {
        landmarkLabel: 'Impositions pagination',
        items: Array.from({ length: pageCount }, (_, index) => ({
          text: String(index + 1), selected: page === index + 1,
          href: pageHref(index + 1, sort, direction)
        })),
        previous: page > 1 ? { text: 'Previous', href: pageHref(page - 1, sort, direction) } : undefined,
        next: page < pageCount ? { text: 'Next', href: pageHref(page + 1, sort, direction) } : undefined,
        results: { from: from + 1, to: Math.min(from + pageSize, examples.length), count: examples.length }
      }
    })
  })
}
