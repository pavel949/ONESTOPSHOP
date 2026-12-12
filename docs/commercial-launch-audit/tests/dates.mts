import {stayRange} from '../../../src/domain/realEstate'
for(const start of ['2027-01-31','2027-02-01','2028-02-01','2027-04-01','2027-07-01']){
 const range=stayRange(start,1,'months')!
 console.log(start, range.end,range.days,(Date.parse(range.end)-Date.parse(start))/86400000)
}
