// Dry-run check of a transfer terms file before an admin loads it. Reads JSON from stdin.
// Prints counts only: never prices, the markup, the supplier or parser details.
import {readFileSync} from 'node:fs'
import {readTransferTerms} from '../src/domain/transferTerms'
try {
 const terms=readTransferTerms(JSON.parse(readFileSync(0,'utf8')))
 const day=process.argv[2]
 if(!day||!/^\d{4}-\d\d-\d\d$/.test(day)||new Date(day).toISOString().slice(0,10)!==day)throw Error()
 const dated=terms.tariffs.length>0
 const active=terms.tariffs.filter(row=>row.from<=day&&day<=row.through)
 const zonePrices=terms.zones.flatMap(z=>[z.sedan,z.van]).filter(n=>n!==null).length
 const daytime=dated?active.filter(row=>row.net!==null).length:zonePrices
 const night=dated?active.filter(row=>row.nightNet!==null).length:[terms.nightNet.sedan,terms.nightNet.van].filter(n=>n!==null).length
 console.log(JSON.stringify({day,verifiedAt:terms.verifiedAt,register:dated?'dated':'zones',rows:dated?terms.tariffs.length:terms.zones.length,daytime,nightReturns:night,childSeats:terms.childSeatNet?'priced':'on request'}))
 if(!daytime&&!night)process.exitCode=1
} catch {
 console.error('Invalid terms file, overlapping dated rows or invalid date. Use YYYY-MM-DD.')
 process.exitCode=1
}
