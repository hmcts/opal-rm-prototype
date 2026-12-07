// Small, inspectable example exports. Real report generation is outside this prototype.
function pdf(lines) {
  const escape = text => String(text).replace(/[^\x20-\x7e\xa3]/g, '-').replace(/[\\()]/g, '\\$&')
  const wrapped = lines.flatMap(line => String(line).match(/.{1,88}(?:\s|$)|.{1,88}/g) || [''])
  const pages = []
  for (let index = 0; index < wrapped.length; index += 43) pages.push(wrapped.slice(index, index + 43))
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
  const children = []
  for (const page of pages) {
    const pageId = objects.length + 1, contentId = pageId + 1
    children.push(pageId + ' 0 R')
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + contentId + ' 0 R >>')
    const stream = 'BT /F1 11 Tf 16 TL 45 790 Td\n' + page.map((line, i) => (i ? 'T* ' : '') + '(' + escape(line) + ') Tj').join('\n') + '\nET'
    objects.push('<< /Length ' + Buffer.byteLength(stream, 'latin1') + ' >>\nstream\n' + stream + '\nendstream')
  }
  objects[1] = '<< /Type /Pages /Kids [' + children.join(' ') + '] /Count ' + pages.length + ' >>'
  let body = '%PDF-1.4\n', offsets = [0]
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(body, 'latin1')); body += (index + 1) + ' 0 obj\n' + object + '\nendobj\n' })
  const xref = Buffer.byteLength(body, 'latin1')
  body += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n' + offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
  body += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF'
  return Buffer.from(body, 'latin1')
}
function download(res, report, format, rows) {
  const filename = 'rm-' + report.key + '-' + report.id + '.' + format.toLowerCase()
  res.set('Content-Disposition', 'attachment; filename="' + filename + '"')
  const lines = ['HMCTS Opal - Reciprocal Maintenance', report.title, 'Prototype example report', '', ...rows.map(row => row[0] + ': ' + row[1])]
  if (format === 'PDF') return res.type('application/pdf').send(pdf(lines))
  if (format === 'TXT') return res.type('text/plain').send(lines.join('\r\n') + '\r\n')
  const cell = value => '"' + String(value).replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"'
  return res.type('text/csv').send('\ufeffField,Value\r\n' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n')
}
module.exports = { download, pdf }
