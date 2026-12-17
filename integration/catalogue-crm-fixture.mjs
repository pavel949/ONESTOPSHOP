import {CRM_TABLES} from './catalogue-crm-loader.mjs';
const row=(n,values)=>Object.assign(Array(n).fill(''),values);
export function syntheticCrmTables(){
 const tables=CRM_TABLES.map(x=>[[...x[3]]]);
 tables[0].push(row(24,{0:'TEST',1:'Tours',2:'Synthetic supplier',4:'supplier@example.invalid'}));
 tables[1].push(row(24,{0:'S02',1:'TEST',2:'Tours',3:'Example',4:'Пример',5:'Source programme',6:'On site',7:'L01',9:'4 guests',10:'2 hours',12:'Insurance pending',14:'C01',16:'https://example.invalid/offer',18:'Approved',19:'Approved',20:'Approved',22:'2026-12-15',23:1}));
 tables[2].push(row(15,{0:'T01',1:'S02',2:'Adult',4:1100.5,5:'THB',6:'per person',7:800.25,8:'Taxes to confirm',11:'2027-01-01',12:'https://example.invalid/rates',13:'Confirmed',14:'2026-12-15'}),row(15,{0:'T02',1:'S02',2:'Child',4:'Не подтверждено',5:'THB',6:'per person',7:0,12:'https://example.invalid/rates',14:'2026-12-15'}));
 tables[3].push(row(17,{0:'C01',1:'TEST',2:'Offer',3:0,4:'Confirmed',7:'Supplier',8:'Cash or card',10:'Monthly',12:'Refund terms pending',14:'https://example.invalid/terms',16:'2026-12-15'}));
 tables[4].push(row(14,{0:'L01',1:'TEST',2:'Площадка',3:'Synthetic venue',4:'Test area',5:'Thailand',6:7,7:98,8:'https://maps.google.com/?q=7,98',10:'https://example.invalid/map',11:'Verified',13:'2026-12-15'}));
 tables[5].push(row(12,{0:'TEST',1:'Synthetic supplier',2:'PDF',3:'https://example.invalid/private'}));
 tables[6].push(row(14,{0:'S02',1:1,2:'TEST',3:'Draft'}));
 return tables;
}
export const syntheticRef={supplierId:'TEST',offerId:'S02',version:1};
export const syntheticPolicy=()=>({category:'test',requiredFields:['schedule']});
