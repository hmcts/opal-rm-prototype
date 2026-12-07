window.GOVUKPrototypeKit.documentReady(function () {
  document.querySelectorAll('[data-finance-account-check]').forEach(function (input) {
    var accounts = JSON.parse(input.getAttribute('data-finance-account-check'))
    var result = document.querySelector('[data-finance-account-result]')
    var detail = document.querySelector('[data-finance-account-detail]')
    var alert = document.getElementById('respondent-check')
    if (!result || !detail || !alert) return
    function check () {
      var value = input.value.trim().toUpperCase()
      alert.hidden = value.length !== 9
      if (value.length !== 9) { result.textContent = ''; detail.textContent = ''; return }
      result.textContent = accounts[value] ? 'Respondent found' : 'Respondent not found'
      detail.textContent = accounts[value] || 'Enter a valid respondent account number.'
    }
    input.addEventListener('input', check)
    input.addEventListener('change', check)
    check()
  })
  document.querySelectorAll('[data-finance-last-cheque]').forEach(function (input) {
    var last = Number(input.getAttribute('data-finance-last-cheque'))
    var match = document.getElementById('cheque-match')
    var gap = document.getElementById('cheque-gap')
    var text = document.querySelector('[data-finance-missing-cheques]')
    if (!match || !gap || !text) return
    function compare () {
      var value = input.value.trim()
      var missing = Number(value) - last - 1
      var valid = /^\d{1,6}$/.test(value) && missing >= 0
      match.hidden = !valid || missing !== 0
      gap.hidden = !valid || missing === 0
      text.textContent = valid && missing > 0 ? missing + (missing === 1 ? ' cheque is missing' : ' cheques are missing') : ''
    }
    input.addEventListener('input', compare)
    input.addEventListener('change', compare)
    compare()
  })
})
