const fs = require('node:fs')
const path = require('node:path')

// Run in the application container, where Node can resolve the installed Kit.
const kitVersion = require('govuk-prototype-kit/package.json').version
if (kitVersion !== '13.20.6') {
  throw new Error('This session migration requires GOV.UK Prototype Kit 13.20.6')
}

const { tmpDir, sessionStoreDir } = require('govuk-prototype-kit/lib/utils/paths')
const marker = path.join(tmpDir, 'kit-session-format-13-20-6')
fs.mkdirSync(tmpDir, { recursive: true })

let sessionMigration = 'already-current'
if (!fs.existsSync(marker)) {
  sessionMigration = 'fresh'
  if (fs.existsSync(sessionStoreDir)) {
    // The security release encodes session strings differently. Keep old test
    // answers outside the active store rather than decoding them as new data.
    const archive = fs.mkdtempSync(path.join(tmpDir, 'sessions-before-kit-13-20-6-'))
    fs.renameSync(sessionStoreDir, path.join(archive, 'sessions'))
    sessionMigration = 'archived'
  }
  fs.writeFileSync(marker, '13.20.6\n', { flag: 'wx' })
}

// A safe deployment check: never log session contents or publishing credentials.
console.log('prototype-kit-security-startup ' + JSON.stringify({
  kitVersion,
  sessionMigration,
  checkedAt: new Date().toISOString()
}))
