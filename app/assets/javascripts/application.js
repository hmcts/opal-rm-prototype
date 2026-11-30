window.GOVUKPrototypeKit.documentReady(() => {
  document.querySelectorAll('[data-module="rm-aliases"]').forEach(function ($aliases) {
    var $list = $aliases.querySelector('[data-alias-list]')
    var $count = $aliases.querySelector('[data-alias-count]')
    var $add = $aliases.querySelector('[data-alias-add]')
    var prefix = $aliases.getAttribute('data-alias-prefix')

    if (!$list || !$count || !$add || !prefix) {
      return
    }

    function getItems () {
      return Array.prototype.slice.call($list.querySelectorAll('[data-alias-item]'))
    }

    function updateInput ($input, aliasNumber) {
      var field = $input.getAttribute('data-alias-field')
      var id = prefix + '-alias-' + aliasNumber + '-' + field
      var $label = $input.closest('.govuk-form-group').querySelector('label')

      $input.id = id
      $input.name = id

      if ($label) {
        $label.setAttribute('for', id)
      }
    }

    function renumberAliases () {
      var items = getItems()
      var showRemoveLinks = items.length > 1

      $count.value = items.length

      items.forEach(function ($item, index) {
        var aliasNumber = index + 1
        var $heading = $item.querySelector('[data-alias-heading]')
        var $removeWrapper = $item.querySelector('[data-alias-remove-wrapper]')

        if ($heading) {
          $heading.textContent = 'Alias ' + aliasNumber
        }

        $item.querySelectorAll('[data-alias-field]').forEach(function ($input) {
          updateInput($input, aliasNumber)
        })

        if ($removeWrapper) {
          $removeWrapper.hidden = !showRemoveLinks
        }
      })
    }

    $add.addEventListener('click', function () {
      var $firstAlias = getItems()[0]
      var $newAlias = $firstAlias.cloneNode(true)

      $newAlias.querySelectorAll('[data-alias-field]').forEach(function ($input) {
        $input.value = ''
      })

      $list.appendChild($newAlias)
      renumberAliases()

      var $firstInput = $newAlias.querySelector('[data-alias-field]')
      if ($firstInput) {
        $firstInput.focus()
      }
    })

    $list.addEventListener('click', function (event) {
      var $remove = event.target.closest('[data-alias-remove]')

      if (!$remove) {
        return
      }

      event.preventDefault()

      var items = getItems()
      var $item = $remove.closest('[data-alias-item]')
      var itemIndex = items.indexOf($item)

      if (!$item || items.length === 1) {
        return
      }

      $item.remove()
      renumberAliases()

      var remainingItems = getItems()
      var $focusItem = remainingItems[Math.min(itemIndex, remainingItems.length - 1)]
      var $focusInput = $focusItem && $focusItem.querySelector('[data-alias-field]')

      if ($focusInput) {
        $focusInput.focus()
      }
    })

    renumberAliases()
  })

  document.querySelectorAll('[data-module="rm-toggle-details-summary"]').forEach(function ($details) {
    var $summaryText = $details.querySelector('.govuk-details__summary-text')
    var openText = $details.getAttribute('data-open-text')
    var closedText = $details.getAttribute('data-closed-text')

    if (!$summaryText || !openText || !closedText) {
      return
    }

    function updateSummaryText () {
      $summaryText.textContent = $details.open ? openText : closedText
    }

    $details.addEventListener('toggle', updateSummaryText)
    updateSummaryText()
  })

  var routeGuardLeaveMessage = 'Warning: Are you sure you want to leave this page? Any information you entered will be lost.'

  document.querySelectorAll('[data-module="rm-route-guard"]').forEach(function ($form) {
    var isSubmitting = false
    var isLeavingAfterConfirmation = false
    var isDirty = $form.getAttribute('data-route-guard-active') === 'true'
    var leaveMessage = routeGuardLeaveMessage

    function getFormSnapshot () {
      return Array.prototype.slice.call($form.elements)
        .filter(function ($field) {
          return $field.name && !$field.disabled && $field.type !== 'hidden'
        })
        .map(function ($field) {
          if ($field.type === 'checkbox' || $field.type === 'radio') {
            return $field.name + ':' + $field.value + ':' + $field.checked
          }

          return $field.name + ':' + $field.value
        })
        .join('|')
    }

    var initialSnapshot = getFormSnapshot()

    function updateDirtyState () {
      isDirty = $form.getAttribute('data-route-guard-active') === 'true' ||
        getFormSnapshot() !== initialSnapshot
    }

    $form.addEventListener('input', updateDirtyState)
    $form.addEventListener('change', updateDirtyState)
    $form.addEventListener('submit', function () {
      isSubmitting = true
    })

    var guardedLinks = Array.prototype.slice.call($form.querySelectorAll('a[href]'))

    if ($form.id) {
      guardedLinks = guardedLinks.concat(
        Array.prototype.slice.call(
          document.querySelectorAll('[data-route-guard-link="' + $form.id + '"]')
        )
      )
    }

    guardedLinks.forEach(function ($link) {
      $link.addEventListener('click', function (event) {
        updateDirtyState()

        if (!isDirty && $link.getAttribute('data-route-guard-always') !== 'true') {
          return
        }

        if (!window.confirm(leaveMessage)) {
          event.preventDefault()
          return
        }

        isLeavingAfterConfirmation = true
      })
    })

    window.addEventListener('beforeunload', function (event) {
      updateDirtyState()

      if (!isDirty || isSubmitting || isLeavingAfterConfirmation) {
        return undefined
      }

      event.preventDefault()
      event.returnValue = leaveMessage
      return leaveMessage
    })
  })

  document.querySelectorAll('a[data-route-guard-always="true"]').forEach(function ($link) {
    if ($link.closest('[data-module="rm-route-guard"]')) {
      return
    }

    $link.addEventListener('click', function (event) {
      if (!window.confirm(routeGuardLeaveMessage)) {
        event.preventDefault()
      }
    })
  })

  document.querySelectorAll('[data-module="rm-hearing-date-check"]').forEach(function ($inset) {
    var inputId = $inset.getAttribute('data-date-input-id')
    var $dateInput = inputId && document.getElementById(inputId)

    if (!$dateInput) {
      return
    }

    function parseDate (value) {
      var match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)

      if (!match) {
        return null
      }

      var day = Number(match[1])
      var month = Number(match[2])
      var year = Number(match[3])
      var date = new Date(year, month - 1, day)

      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null
      }

      return date
    }

    function updateHearingDateInset () {
      var hearingDate = parseDate($dateInput.value)
      var today = new Date()

      today.setHours(0, 0, 0, 0)
      $inset.hidden = !hearingDate || hearingDate >= today
    }

    $dateInput.addEventListener('input', updateHearingDateInset)
    $dateInput.addEventListener('change', updateHearingDateInset)
    updateHearingDateInset()
  })

  document.querySelectorAll('[data-suppress-show-all-sections="true"]').forEach(function ($accordion) {
    var $showAllControls = $accordion.querySelector('.govuk-accordion__controls')

    if ($showAllControls) {
      $showAllControls.remove()
    }
  })
})

window.GOVUKPrototypeKit.documentReady(function () {
  document.querySelectorAll('form[action^="/finance/payments-in/"], form[data-finance-form]').forEach(function (form) {
    // GOV.UK's conditional radios add unsupported aria-expanded (upstream issue #979).
    // Keep the native reveal and aria-controls association; describe it in the group hint.
    function removeUnsupportedRadioExpanded () {
      form.querySelectorAll('input[type="radio"][aria-controls][aria-expanded]').forEach(function (input) {
        input.removeAttribute('aria-expanded')
      })
    }
    new MutationObserver(removeUnsupportedRadioExpanded).observe(form, {
      attributes: true, subtree: true, attributeFilter: ['aria-expanded']
    })
    removeUnsupportedRadioExpanded()
  })

  document.querySelectorAll('[data-pay-print]').forEach(function (button) {
    button.addEventListener('click', function () { window.print() })
  })

  document.querySelectorAll('form[data-pay-multi-select]').forEach(function (form) {
    var count = form.querySelector('[data-pay-selection-count]')
    if (!count) return
    function updateCount () {
      count.textContent = form.querySelectorAll('tbody input[type="checkbox"]:checked').length
    }
    form.addEventListener('click', updateCount)
    form.addEventListener('change', updateCount)
    updateCount()
  })

  document.querySelectorAll('[data-pay-balance]').forEach(function (input) {
    var message = document.querySelector('[data-pay-overpayment]')
    var amountText = message && message.querySelector('[data-pay-overpayment-amount]')
    if (!message || !amountText) return
    function updateOverpayment () {
      var value = input.value.trim().replace(/^£\s*/, '').replace(/,/g, '')
      var parts = value.split('.')
      var amount = /^\d{1,18}(?:\.\d{1,2})?$/.test(value)
        ? BigInt(parts[0]) * 100n + BigInt((parts[1] || '').padEnd(2, '0')) : 0n
      var difference = amount - BigInt(input.getAttribute('data-pay-balance') || '0')
      message.hidden = difference <= 0n
      if (difference > 0n) amountText.textContent = '£' + (difference / 100n).toLocaleString('en-GB') + '.' + String(difference % 100n).padStart(2, '0')
    }
    input.addEventListener('input', updateOverpayment)
    updateOverpayment()
  })
})

// Keep Clear BACS selections when following the standard MoJ pagination links.
window.GOVUKPrototypeKit.documentReady(function () {
  document.querySelectorAll('form[data-clear-bacs-selection]').forEach(function (form) {
    var count = form.querySelector('[data-clear-bacs-count]')
    var elsewhere = Number(form.getAttribute('data-selected-elsewhere')) || 0
    function updateCount () {
      var selected = form.querySelectorAll('tbody input[type="checkbox"]:checked').length
      count.textContent = elsewhere + selected
      var toggle = form.querySelector('#clear-bacs-checkboxes-all')
      if (toggle) {
        var total = form.querySelectorAll('tbody input[type="checkbox"]').length
        toggle.checked = selected === total
        toggle.indeterminate = selected > 0 && selected < total
      }
    }
    form.addEventListener('click', updateCount)
    form.addEventListener('change', updateCount)
    updateCount()
    var selectAllLabel = form.querySelector('label[for="clear-bacs-checkboxes-all"] .govuk-visually-hidden')
    if (selectAllLabel) selectAllLabel.textContent = 'Select all transactions on this page'
    // The MoJ toggle does not restore its internal state from persisted row values.
    // Use the native checked state so its first click can also deselect a saved page.
    var toggle = form.querySelector('#clear-bacs-checkboxes-all')
    if (toggle) toggle.addEventListener('click', function (event) {
      event.stopImmediatePropagation()
      var checked = toggle.checked
      form.querySelectorAll('tbody input[type="checkbox"]').forEach(function (input) { input.checked = checked })
      updateCount()
    }, true)
    form.querySelectorAll('.moj-pagination a').forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        form.elements['fi-intent'].value = 'page'
        form.elements['fi-target-page'].value = new URL(link.href).searchParams.get('page') || '1'
        form.requestSubmit()
      })
    })
  })
})

// Use the MoJ sort controls, but sort all fixtures before slicing into pages.
// The component otherwise sorts only the rows currently present in the DOM.
window.GOVUKPrototypeKit.documentReady(function () {
  document.querySelectorAll('[data-fines-table-poc]').forEach(function (section) {
    var table = section.querySelector('table')
    if (!table) return
    table.addEventListener('click', function (event) {
      var button = event.target.closest('th[data-poc-sort] button')
      if (!button) return // Server-rendered links also work without JavaScript.
      event.preventDefault()
      event.stopImmediatePropagation()
      var key = button.closest('th').getAttribute('data-poc-sort')
      var direction = table.getAttribute('data-poc-current-sort') === key &&
        table.getAttribute('data-poc-current-direction') === 'ascending' ? 'descending' : 'ascending'
      var target = new URL(window.location.href)
      target.search = new URLSearchParams({ sort: key, direction: direction, page: '1' }).toString()
      target.hash = 'impositions'
      window.location.assign(target.href)
    }, true)
  })
})
