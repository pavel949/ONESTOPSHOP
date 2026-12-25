/** A calendar entry the phone or computer opens by itself. Times are given as moments, so every calendar shows them right. */
export function calendarFile(event: {id: string; title: string; place: string; url: string; start: string; end: string}): string {
  const text = (value: string) => value.replace(/[\\;,]/g, x => '\\' + x).replace(/\r?\n/g, '\\n')
  // Lines longer than 75 bytes are folded, which strict calendars require.
  const fold = (line: string) => { const out: string[] = []; let part = ''
    for (const char of line) { if (new TextEncoder().encode(part + char).length > 73) { out.push(part); part = ' ' } part += char }
    return [...out, part].join('\r\n') }
  const when = (name: string, value: string) => value.length === 10 ? `${name};VALUE=DATE:${value.replaceAll('-', '')}` : `${name}:${value.replace(/[-:]/g, '').replace(/\.\d+/, '')}`
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//myUNO//Requests//EN', 'BEGIN:VEVENT', 'UID:' + event.id + '@myuno', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''),
    when('DTSTART', event.start), when('DTEND', event.end), 'SUMMARY:' + text(event.title), 'LOCATION:' + text(event.place), 'URL:' + event.url, 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
export function saveCalendar(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], {type: 'text/calendar;charset=utf-8'})), a = document.createElement('a')
  a.href = url; a.download = name + '.ics'
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
