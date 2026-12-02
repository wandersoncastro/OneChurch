export const CARD_SIZE_MM:{width:number;height:number};
export function buildCardPdf(front:string|Uint8Array,back:string|Uint8Array):Promise<Uint8Array>;
export function cardPrintHtml(front:string,back:string):string;

export function buildCardsPdf(cards:{front:string|Uint8Array;back:string|Uint8Array}[]):Promise<Uint8Array>;
export function cardsPrintHtml(cards:{front:string;back:string}[]):string;
