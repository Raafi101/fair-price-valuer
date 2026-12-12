import {normalize,type Facts} from './financials';
const cache=new Map<string,{value:unknown;at:number}>(),pending=new Map<string,Promise<unknown>>();
export async function cached<T>(key:string,ttl:number,load:()=>Promise<T>):Promise<T&{fetchedAt:string;cached:boolean;stale?:boolean}>{
 const old=cache.get(key);if(old&&Date.now()-old.at<ttl)return {...old.value as T,fetchedAt:new Date(old.at).toISOString(),cached:true};
 if(pending.has(key))return pending.get(key) as ReturnType<typeof cached<T>>;
 const task=(async()=>{try{const value=await load();const at=Date.now();if(cache.size>=60)cache.delete(cache.keys().next().value!);cache.set(key,{value,at});return {...value,fetchedAt:new Date(at).toISOString(),cached:false};}catch(e){if(old)return {...old.value as T,fetchedAt:new Date(old.at).toISOString(),cached:true,stale:true};throw e;}finally{pending.delete(key);}})();pending.set(key,task);return task;
}
async function get(url:string,ttl=0){
 const r=await fetch(url,{headers:{'User-Agent':'FairPriceValuer/1.0 Personal financial research (local user application)','Accept':'application/json, text/csv, application/rss+xml, */*'},signal:AbortSignal.timeout(14000),...(ttl?{cf:{cacheTtl:ttl,cacheEverything:true}}:{})});
 if(!r.ok)throw new Error(`Source returned ${r.status}`);return r;
}
const known:Record<string,string>={META:'1326801',AAPL:'320193',MSFT:'789019',GOOG:'1652044',GOOGL:'1652044',AMZN:'1018724',NVDA:'1045810',TSLA:'1318605',AMD:'2488',NFLX:'1065280',COST:'909832',WMT:'104169',JPM:'19617',V:'1403161',MA:'1141391',AVGO:'1730168',ORCL:'1341439',CRM:'1108524',ADBE:'796343',PLTR:'1321655',UBER:'1543151',DIS:'1744489',KO:'21344',PEP:'77476',BAC:'70858',XOM:'34088',CVX:'93410',INTC:'50863',CSCO:'858877',QCOM:'804328',PYPL:'1633917',ABNB:'1559720',SHOP:'1594805',NKE:'320187',TGT:'27419',HD:'354950',LOW:'60667',UNH:'731766',JNJ:'200406',PFE:'78003',ABBV:'1551152',LLY:'59478',BMY:'14272',CAT:'18230',DE:'315189',GE:'40545',GS:'886982',MS:'895421',WFC:'72971',AXP:'4962',SCHW:'316709',SPGI:'64040','BRK-B':'1067983','BRK-A':'1067983',MCD:'63908',SBUX:'829224',ADP:'8670',PANW:'1327567',CRWD:'1535527',SNOW:'1640147',SOFI:'1818874',HOOD:'1783879',COIN:'1679788',RBLX:'1315098',DUOL:'1562088',RDDT:'1713445',TTD:'1671933',NOW:'1373715',MU:'723125',AMAT:'6951',LRCX:'707549',BKNG:'1075531',PDD:'1737806',BABA:'1577552'};
export function validSymbol(raw:string){const s=raw.trim().toUpperCase().replaceAll('.','-');if(!/^[A-Z][A-Z0-9^-]{0,11}$/.test(s))throw new Error('Enter a valid stock ticker, such as META.');return s;}
async function resolveCik(symbol:string,cik?:string){if(cik){if(!/^\d{1,10}$/.test(cik))throw new Error('SEC CIK must be 1–10 digits.');const id=cik.padStart(10,'0');const sub:any=await(await get(`https://data.sec.gov/submissions/CIK${id}.json`,86400)).json();if(!(sub.tickers??[]).map((s:string)=>s.replaceAll('.','-')).includes(symbol))throw new Error('That SEC CIK does not match this ticker.');return id;}
 if(known[symbol])return known[symbol].padStart(10,'0');
 try{const resolved=await cached('cik:'+symbol,86400000,async()=>{const end=new Date().toISOString().slice(0,10),start=String(Number(end.slice(0,4))-2)+'-01-01';const params=new URLSearchParams({entityName:symbol,forms:'10-K,10-Q,20-F',dateRange:'custom',startdt:start,enddt:end});const map:any=await(await get('https://efts.sec.gov/LATEST/search-index?'+params,86400)).json();const matches=new Set<string>();for(const hit of map.hits?.hits??[])for(const display of hit._source?.display_names??[]){const parts=[...String(display).matchAll(/\(([^)]+)\)/g)].map(m=>m[1]);if(parts.some(p=>p.split(',').map(t=>t.trim().replaceAll('.','-')).includes(symbol)))for(const p of parts){const c=/^CIK (\d+)$/.exec(p);if(c)matches.add(c[1].padStart(10,'0'));}}if(matches.size!==1)throw Error('Ambiguous ticker');return {cik:[...matches][0]};});return resolved.cik;}catch{}
 throw new Error('SEC ticker lookup is unavailable for this symbol. Enter its SEC CIK in Model inputs, or use manual revenue and shares.');
}
export async function fundamentals(symbol:string,cik?:string){return cached(`fund:${symbol}:${cik??''}`,6*3600000,async()=>{const id=await resolveCik(symbol,cik);return {...normalize(await(await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${id}.json`,21600)).json() as Facts),symbol};});}
export async function quote(symbol:string){return cached('quote:'+symbol,60000,async()=>{
 const raw:any=await(await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d`,60)).json();const data=raw.chart?.result?.[0];if(!data)throw new Error('No quote found for this ticker.');const m=data.meta,closes=data.indicators?.quote?.[0]?.close??[];
 const history=(data.timestamp??[]).flatMap((t:number,i:number)=>Number.isFinite(closes[i])?[{date:new Date(t*1000).toISOString().slice(0,10),close:closes[i]}]:[]);
 const price=Number(m.regularMarketPrice);if(!Number.isFinite(price)||price<=0)throw new Error('Price is unavailable.');
 const date=new Date(m.regularMarketTime*1000).toISOString(),prior=history.filter((p:{date:string})=>p.date<date.slice(0,10)).at(-1)?.close;
 const pct=Number.isFinite(m.regularMarketChangePercent)?m.regularMarketChangePercent:prior?(price/prior-1)*100:null;
 return {symbol,name:m.longName??m.shortName??symbol,price,change:pct!=null?price-price/(1+pct/100):null,changePercent:pct,currency:m.currency,exchange:m.exchangeName,quoteTime:date,history,source:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`,disclaimer:'Yahoo Finance indicative quote; may be delayed. Personal research use.'};
 });}
const decode=(s:string)=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
export async function news(symbol:string){return cached('news:'+symbol,30*60000,async()=>{const xml=await(await get(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`,1800)).text();const items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0,8).map(m=>{const field=(name:string)=>decode(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`).exec(m[1])?.[1]??'');return {title:field('title'),url:field('link'),date:field('pubDate')};}).filter(n=>/^https:\/\//.test(n.url)&&n.title);return {items,source:'Yahoo Finance headlines'};});}
export async function macro(){
 const definitions=[{id:'DGS10',label:'10-year Treasury',unit:'%',url:`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=${new Date().getFullYear()}`,source:'https://home.treasury.gov/resource-center-data-chart-center/interest-rates'},{id:'CUUR0000SA0',label:'US inflation (YoY)',unit:'%',url:'https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0',source:'https://www.bls.gov/cpi/'},{id:'LNS14000000',label:'Unemployment',unit:'%',url:'https://api.bls.gov/publicAPI/v2/timeseries/data/LNS14000000',source:'https://www.bls.gov/cps/'}];
 const items=await Promise.all(definitions.map(async d=>{
  try{return await cached('macro:'+d.id,86400000,async()=>{
   const r=await get(d.url,86400);
   if(d.id==='DGS10'){
    const xml=await r.text();const rows=[...xml.matchAll(/<entry[^>]*>([\s\S]*?)<\/entry>/g)].flatMap(m=>{const date=/<d:NEW_DATE[^>]*>([^<]+)</.exec(m[1])?.[1]?.slice(0,10),text=/<d:BC_10YEAR[^>]*>([^<]+)</.exec(m[1])?.[1],value=Number(text);return date&&text&&Number.isFinite(value)?[{date,value}]:[];}).sort((a,b)=>b.date.localeCompare(a.date));
    if(!rows[0])throw Error('Treasury data unavailable');return {...d,...rows[0]};
   }
   const j:any=await r.json(),points=j.Results?.series?.[0]?.data?.filter((p:any)=>p.period!=='M13'),p=points?.[0];if(!p)throw Error('BLS data unavailable');
   const prior=points.find((x:any)=>Number(x.year)===Number(p.year)-1&&x.period===p.period),value=d.id==='CUUR0000SA0'?(prior?(Number(p.value)/Number(prior.value)-1)*100:NaN):Number(p.value);
   if(!Number.isFinite(value))throw Error('Observation unavailable');return {...d,value,date:`${p.year}-${p.period.slice(1)}`};
  });}catch{return {...d,value:null,date:null};}
 }));
 return {items,fetchedAt:new Date().toISOString()};
}



