export const routes=[
 ['Банг Тао, Чонг Тале, Лагуна','Bang Tao, Choeng Thale, Laguna'],
 ['Сурин, Камала','Surin, Kamala'],
 ['Патонг','Patong'],
 ['Карон, Ката','Karon, Kata'],
 ['Раваи, Най Харн','Rawai, Nai Harn'],
 ['Чалонг','Chalong'],
 ['Пхукет-таун','Phuket Town'],
 ['Ко Кео','Koh Kaew'],
 ['Кату','Kathu'],
 ['Най Янг, Май Кхао','Nai Yang, Mai Khao'],
 ['Май Кхао — пирс Ао По','Mai Khao – Ao Po Pier'],
 ['Као Лак','Khao Lak'],
 ['Краби','Krabi'],
] as const
export type TransferEstimate={night:boolean;price:null|{base:number;min:number;max:number}}
