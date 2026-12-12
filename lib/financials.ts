export type Fact={start?:string;end:string;val:number;filed:string;form:string;accn:string;frame?:string};
export type Facts={cik:number;entityName:string;facts:Record<string,Record<string,{units:Record<string,Fact[]>}>>};
const tags={revenue:['RevenueFromContractWithCustomerExcludingAssessedTax','RevenueFromContractWithCustomerIncludingAssessedTax','Revenues','SalesRevenueNet','SalesRevenueGoodsNet'],income:['NetIncomeLoss','ProfitLoss'],operatingIncome:['OperatingIncomeLoss'],pretax:['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest','IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],tax:['IncomeTaxExpenseBenefit'],ocf:['NetCashProvidedByUsedInOperatingActivities'],capex:['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets'],cash:['CashAndCashEquivalentsAtCarryingValue'],investments:['ShortTermInvestments','MarketableSecuritiesCurrent','AvailableForSaleSecuritiesCurrent'],assets:['Assets'],liabilities:['Liabilities'],equity:['StockholdersEquity','StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],debtCurrent:['LongTermDebtCurrent','LongTermDebtAndCapitalLeaseObligationsCurrent'],debtNoncurrent:['LongTermDebtNoncurrent','LongTermDebtAndCapitalLeaseObligations'],debtTotal:['LongTermDebt'],shortDebt:['ShortTermBorrowings','ShortTermDebtCurrent'],shares:['WeightedAverageNumberOfDilutedSharesOutstanding']} as const;
type Metric=keyof typeof tags;
const days=(a:string,b:string)=>(Date.parse(b)-Date.parse(a))/86400000;
function points(data:Facts,key:Metric):Fact[]{
 const byPeriod=new Map<string,Fact>();
 for(const tag of tags[key])for(const p of data.facts['us-gaap']?.[tag]?.units[key==='shares'?'shares':'USD']??[]){
  if(!Number.isFinite(p.val)||!['10-K','10-Q','10-K/A','10-Q/A','20-F','20-F/A'].includes(p.form))continue;
  const k=`${p.start??''}/${p.end}`,old=byPeriod.get(k);
  if(!old||p.filed>old.filed||(p.filed===old.filed&&!!p.frame&&!old.frame))byPeriod.set(k,p);
 }
 return [...byPeriod.values()].sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed));
}
export function normalize(data:Facts){
 const series=Object.fromEntries(Object.keys(tags).map(key=>[key,points(data,key as Metric)])) as Record<Metric,Fact[]>;
 const revenues=series.revenue.filter(p=>p.start&&days(p.start,p.end)>60);
 const latest=revenues[0];if(!latest)throw new Error('No supported USD revenue facts. Use manual inputs for this company.');
 const annuals=revenues.filter(p=>p.start&&days(p.start,p.end)>=330&&days(p.start,p.end)<=380);
 const uniqueAnnuals=[...new Map(annuals.map(p=>[p.end,p])).values()].sort((a,b)=>b.end.localeCompare(a.end)).slice(0,12);
 const samePeriod=(key:Metric,start:string,end:string)=>series[key].find(p=>p.start===start&&p.end===end)??series[key].find(p=>p.start&&Math.abs(days(p.start,start))<=7&&Math.abs(days(p.end,end))<=7&&Math.abs(days(p.start,p.end)-days(start,end))<=7);
 const at=(key:Metric,end:string)=>series[key].find(p=>!p.start&&Math.abs(days(p.end,end))<=7)?.val??null;
 const debtAt=(end:string)=>{
  const long=at('debtTotal',end),nc=at('debtNoncurrent',end),cur=at('debtCurrent',end),short=at('shortDebt',end);
  // Missing debt tags do not establish a zero balance.
  if(long==null&&nc==null)return null;
  return (long??((nc??0)+(cur??0)))+(short??0);
 };
 const snapshot=(end:string)=>({cash:at('cash',end),investments:at('investments',end),assets:at('assets',end),liabilities:at('liabilities',end),equity:at('equity',end),debt:debtAt(end)});
 const annualRows=uniqueAnnuals.map(a=>{
  const get=(key:Metric)=>samePeriod(key,a.start!,a.end)?.val??null;
  const ocf=get('ocf'),capex=get('capex'),balance=snapshot(a.end);
  return {end:a.end,start:a.start!,filed:a.filed,accn:a.accn,revenue:a.val,income:get('income'),operatingIncome:get('operatingIncome'),pretax:get('pretax'),tax:get('tax'),ocf,capex,fcf:ocf!=null&&capex!=null?ocf-capex:null,shares:get('shares'),...balance};
 });
 const fy=uniqueAnnuals.find(p=>p.end<=latest.end);if(!fy)throw new Error('An annual filing is needed to calculate trailing financials. Use manual inputs.');
 const ytd=revenues.filter(p=>p.end===latest.end&&p.start&&p.start>fy.end).sort((a,b)=>a.start!.localeCompare(b.start!))[0];
 function trailing(key:Metric):number|null{
  const annual=samePeriod(key,fy!.start!,fy!.end);
  if(!annual)return null;if(latest.end===fy!.end)return annual.val;if(!ytd)return null;
  const current=samePeriod(key,ytd.start!,ytd.end);
  const prior=series[key].find(p=>p.start&&Math.abs(days(p.end,ytd.end)-365)<=10&&Math.abs(days(p.start,p.end)-days(ytd.start!,ytd.end))<=10);
  return current&&prior?annual.val+current.val-prior.val:null;
 }
 const ocf=trailing('ocf'),capex=trailing('capex');
 const newestShareEnd=series.shares.find(p=>p.end<=latest.end)?.end;
 const latestShares=series.shares.filter(p=>p.end===newestShareEnd);
 const sharesPoint=latestShares.find(p=>p.start&&days(p.start,p.end)>=60&&days(p.start,p.end)<=110)??latestShares[0];
 const foreignIssuer=latest.form.startsWith('20-F');
 const ttm={end:latest.end,revenue:trailing('revenue'),income:trailing('income'),operatingIncome:trailing('operatingIncome'),ocf,capex,fcf:ocf!=null&&capex!=null?ocf-capex:null,shares:foreignIssuer?null:sharesPoint?.val??null,sharesDate:sharesPoint?.end??null,...snapshot(latest.end)};
 const roic=(i:number)=>{const a=annualRows[i],prior=annualRows[i+1];if(!a||!prior||a.operatingIncome==null||a.tax==null||a.pretax==null||a.pretax<=0)return null;
  const invested=(b:typeof a)=>b.equity!=null&&b.debt!=null&&b.cash!=null?b.equity+b.debt-b.cash:null;
  const x=invested(a),y=invested(prior),taxRate=a.tax/a.pretax;
  return x!=null&&y!=null&&(x+y)>0&&taxRate>=0&&taxRate<=1?a.operatingIncome*(1-taxRate)/((x+y)/2)*100:null;
 };
 const history=[1,5,10].map(n=>{const a=annualRows[0],b=annualRows[n],rows=annualRows.slice(0,n),enough=rows.length===n;
  const ratio=(key:'income'|'fcf')=>enough&&rows.every(r=>r[key]!=null)?rows.reduce((s,r)=>s+r[key]!,0)/rows.reduce((s,r)=>s+r.revenue,0)*100:null;
  const roics=rows.map((_,i)=>roic(i));
  const actualYears=a&&b?days(b.end,a.end)/365.25:null;
  return {years:n,growth:a&&b&&actualYears&&b.revenue>0?(Math.pow(a.revenue/b.revenue,1/actualYears)-1)*100:null,profitMargin:ratio('income'),fcfMargin:ratio('fcf'),roic:enough&&roics.every(v=>v!=null)?roics.reduce<number>((s,v)=>s+v!,0)/n:null};
 });
 return {name:data.entityName,cik:String(data.cik).padStart(10,'0'),ttm,annual:annualRows,history,latestFiled:latest.filed,source:`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(data.cik).padStart(10,'0')}.json`,filingUrl:`https://www.sec.gov/Archives/edgar/data/${data.cik}/${latest.accn.replaceAll('-','')}/${latest.accn}-index.html`,warnings:[...(foreignIssuer?['Foreign issuer: ordinary shares may differ from US-traded ADS units. Enter verified ADS-equivalent shares manually.']:ttm.shares==null?['Diluted shares unavailable; enter shares manually.']:[]),...(ttm.revenue==null?['A matching period is missing; trailing revenue is unavailable.']:[]),...(days(latest.end,new Date().toISOString().slice(0,10))>210?['Financial period is more than seven months old.']:[])]};
}
export type Financials=ReturnType<typeof normalize>;

