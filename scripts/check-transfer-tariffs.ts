// Reads the private file from stdin. Never echo prices, filenames or parser errors.
import {readFileSync} from 'node:fs'
import {readTariffs} from '../server/airportTransfer'
try {
 const raw=readFileSync(0,'utf8')
 const rows=readTariffs(raw)
 if(!rows.length)throw Error()
 const day=process.argv[2]
 if(!day||!/^\d{4}-\d\d-\d\d$/.test(day)||new Date(day).toISOString().slice(0,10)!==day)throw Error()
 const active=rows.filter(row=>row.from<=day&&day<=row.through)
 const priced=active.filter(row=>row.net!==null)
 const night=active.filter(row=>row.nightNet!==null)
 const luggage=active.filter(row=>row.maxBags!==null)
 console.log(JSON.stringify({day,rows:rows.length,active:active.length,daytime:priced.length,nightReturns:night.length,knownBaggage:luggage.length}))
 if(!priced.length&&!night.length)process.exitCode=1
} catch {
 console.error('Invalid or empty tariff file, overlapping coverage or invalid date. Use YYYY-MM-DD.')
 process.exitCode=1
}
