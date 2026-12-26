// A villa type chosen elsewhere on the site, opened once when the resort page appears.
let wanted = '';
export const focusVilla = (id: string) => { wanted = id; };
export const focusedVilla = () => wanted;
