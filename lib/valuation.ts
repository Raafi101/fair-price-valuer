export type Scenario = { growth:number; profitMargin:number; fcfMargin:number; pe:number; pfcf:number; requiredReturn:number; shareChange:number };
export type Method = 'screenshot' | 'terminal';
export const scenarioNames = ['Low','Mid','High'] as const;
export const screenshotScenarios:Scenario[] = [6,10,14].map((growth,i)=>({growth,profitMargin:[27,31,35][i],fcfMargin:[27,31,35][i],pe:[18,22,26][i],pfcf:[18,22,26][i],requiredReturn:9.5,shareChange:0}));
export function priceAtReturn(rps:number,s:Scenario,years:number,margin:number,multiple:number,rate:number,method:Method){
 let value=0;for(let t=1;t<=years;t++){const flow=rps*Math.pow((1+s.growth/100)/(1+s.shareChange/100),t)*margin/100;value+=flow*(t===years?multiple:method==='screenshot'?1:0)/Math.pow(1+rate,t);}return value;
}
export function impliedReturn(rps:number,s:Scenario,years:number,margin:number,multiple:number,price:number,method:Method):number|null{
 if(price<=0||rps<=0||margin<=0||multiple<=0)return null;let lo=-0.999,hi=10;
 if(priceAtReturn(rps,s,years,margin,multiple,hi,method)>price)return null;
 for(let n=0;n<100;n++){const mid=(lo+hi)/2;if(priceAtReturn(rps,s,years,margin,multiple,mid,method)>price)lo=mid;else hi=mid;}return (lo+hi)/2*100;
}
export function analyze(revenue:number,shares:number,price:number,s:Scenario,years:number,method:Method){
 if(![revenue,shares,price,years,...Object.values(s)].every(Number.isFinite)||revenue<=0||shares<=0||price<=0||!Number.isInteger(years)||years<1||years>30||s.growth<=-100||s.shareChange<=-100||s.requiredReturn<=-100||s.profitMargin<0||s.fcfMargin<0||s.pe<=0||s.pfcf<=0)return null;
 const rps=revenue/shares,profit=priceAtReturn(rps,s,years,s.profitMargin,s.pe,s.requiredReturn/100,method),fcf=priceAtReturn(rps,s,years,s.fcfMargin,s.pfcf,s.requiredReturn/100,method),futureRevenue=revenue*Math.pow(1+s.growth/100,years),futureShares=shares*Math.pow(1+s.shareChange/100,years);
 if(![profit,fcf,futureRevenue,futureShares].every(Number.isFinite))return null;
 return {profit,fcf,profitReturn:impliedReturn(rps,s,years,s.profitMargin,s.pe,price,method),fcfReturn:impliedReturn(rps,s,years,s.fcfMargin,s.pfcf,price,method),futureRevenue,futureShares,futureProfitPrice:futureRevenue/futureShares*s.profitMargin/100*s.pe,futureFcfPrice:futureRevenue/futureShares*s.fcfMargin/100*s.pfcf};
}
