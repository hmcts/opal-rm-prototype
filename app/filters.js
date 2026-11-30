//
// For guidance on how to create filters see:
// https://prototype-kit.service.gov.uk/docs/filters
//

const govukPrototypeKit = require('govuk-prototype-kit')
const addFilter = govukPrototypeKit.views.addFilter

// Add your filters here

// Keep the MOJ date/time styles, with two-digit days in all date variants.
const mojDate = require('moj-frontend/moj/filters/all')().mojDate
addFilter('mojDate', (value, type) => {
  const formatted = mojDate(value, type)
  return ['datetime', 'shortdatetime', 'date', 'shortdate'].includes(type)
    ? formatted.replace(/^(\d) /, '0$1 ')
    : formatted
})

addFilter('hearingDateLong', (value) => {
  const match = String(value || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return value
  const [, day, month, year] = match.map(Number)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'long', year: 'numeric'
  }).format(date)
})

