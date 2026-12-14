const gross=(net:number)=>net*140/100
export const routes=[
 ['Банг Тао, Чонг Тале, Лагуна','Bang Tao, Choeng Thale, Laguna',500,700],
 ['Сурин, Камала','Surin, Kamala',600,800],
 ['Патонг','Patong',600,800],
 ['Карон, Ката','Karon, Kata',600,800],
 ['Раваи, Най Харн','Rawai, Nai Harn',700,900],
 ['Чалонг','Chalong',600,null],
 ['Пхукет-таун','Phuket Town',500,700],
 ['Ко Кео','Koh Kaew',500,700],
 ['Кату','Kathu',600,700],
 ['Най Янг, Май Кхао','Nai Yang, Mai Khao',300,300],
 ['Май Кхао — пирс Ао По','Mai Khao – Ao Po Pier',500,700],
 ['Као Лак','Khao Lak',1500,1900],
 ['Краби','Krabi',2000,2600]
] as const
export function transferQuote(zone:number,van:boolean,people:number,seats:number,time:string,returning:boolean){
 if(!Number.isInteger(zone)||!routes[zone]||!Number.isInteger(people)||people<1||people>(van?8:3)||!Number.isInteger(seats)||seats<0||seats>people||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return
 const night=returning&&(time>='22:00'||time<'06:00')
 const net=night?(van?4500:3000):routes[zone][van?3:2]
 if(net===null)return {night,price:null}
 const base=gross(net)
 return {night,price:{base,min:base+seats*gross(200),max:base+seats*gross(300)}}
}
