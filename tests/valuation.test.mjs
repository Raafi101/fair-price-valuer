import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,screenshotScenarios,priceAtReturn} from '../lib/valuation.ts';
import {normalize} from '../lib/financials.ts';
test('all three screenshot prices match to the cent',()=>{
 const expected=[496.78,888.83,1555.42];
 screenshotScenarios.forEach((s,i)=>{const r=analyze(228.247e9,2.566e9,655.04,s,10,'screenshot');assert.equal(Number(r.profit.toFixed(2)),expected[i]);assert.equal(r.profit,r.fcf);assert.ok(Math.abs(r.profitReturn-[5.8715,13.5283,21.033][i])<.001);});
});
test('discount convention excludes a separate terminal-year flow',()=>{
 const s={...screenshotScenarios[0],growth:10,shareChange:0};
 assert.ok(Math.abs(priceAtReturn(100,s,1,20,10,.1,'screenshot')-200)<1e-8);
 assert.ok(Math.abs(priceAtReturn(100,s,3,20,15,.1,'screenshot')-340)<1e-8);
 assert.ok(Math.abs(priceAtReturn(100,s,3,20,15,.1,'terminal')-300)<1e-8);
});
test('discount rate changes present value but not exit price or modeled IRR',()=>{
 const s=screenshotScenarios[1],a=analyze(100,1,200,s,10,'screenshot'),b=analyze(100,1,200,{...s,requiredReturn:15},10,'screenshot');
 assert.ok(b.profit<a.profit);assert.equal(b.profitReturn,a.profitReturn);assert.equal(b.futureProfitPrice,a.futureProfitPrice);
});
test('P/E does not affect FCF; dilution reduces per-share value',()=>{
 const s=screenshotScenarios[1],a=analyze(100,1,200,s,10,'screenshot'),b=analyze(100,1,200,{...s,pe:40},10,'screenshot'),c=analyze(100,1,200,{...s,shareChange:3},10,'screenshot');
 assert.equal(b.fcf,a.fcf);assert.ok(b.profit>a.profit);assert.ok(c.profit<a.profit);
});
test('bad inputs do not produce plausible prices or positive returns',()=>{
 const s=screenshotScenarios[1];assert.equal(analyze(NaN,1,1,s,10,'screenshot'),null);assert.equal(analyze(1,0,1,s,10,'screenshot'),null);assert.equal(analyze(1,1,-1,s,10,'screenshot'),null);assert.equal(analyze(1,1,1,{...s,growth:-100},10,'screenshot'),null);assert.equal(analyze(1,1,1,s,1.5,'screenshot'),null);assert.equal(analyze(1,1,1,{...s,profitMargin:0},10,'screenshot').profitReturn,null);
});
const fact=(start,end,val,form='10-K')=>({start,end,val,filed:'2026-08-01',form,accn:'0000000001-26-000001'});
function fixture(){const units=values=>({units:{USD:values}});return {cik:1,entityName:'Fixture',facts:{'us-gaap':{
 Revenues:units([fact('2025-01-01','2025-12-31',1000),fact('2025-01-01','2025-06-30',400,'10-Q')]),
 RevenueFromContractWithCustomerExcludingAssessedTax:units([fact('2026-01-01','2026-06-30',600,'10-Q')]),
 NetCashProvidedByUsedInOperatingActivities:units([fact('2025-01-01','2025-12-31',300),fact('2025-01-01','2025-06-30',100,'10-Q'),fact('2026-01-01','2026-06-30',180,'10-Q')]),
 PaymentsToAcquirePropertyPlantAndEquipment:units([fact('2025-01-01','2025-12-31',80),fact('2025-01-01','2025-06-30',30,'10-Q'),fact('2026-01-01','2026-06-30',50,'10-Q')]),
 WeightedAverageNumberOfDilutedSharesOutstanding:{units:{shares:[fact('2026-04-01','2026-06-30',90,'10-Q')]}}
 }}};}
test('TTM handles changing taxonomy and cumulative cash-flow periods',()=>{const f=normalize(fixture());assert.equal(f.ttm.revenue,1200);assert.equal(f.ttm.ocf,380);assert.equal(f.ttm.capex,100);assert.equal(f.ttm.fcf,280);assert.equal(f.ttm.shares,90);});
test('a newer annual share average takes precedence over an older quarter',()=>{
 const f=fixture();f.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD=[fact('2026-01-01','2026-12-31',1400)];f.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares.push(fact('2026-01-01','2026-12-31',80));assert.equal(normalize(f).ttm.shares,80);
});
test('foreign issuers require explicit ADS-equivalent shares',()=>{const f=fixture();for(const tag of Object.values(f.facts['us-gaap']))for(const list of Object.values(tag.units))for(const p of list)p.form='20-F';const result=normalize(f);assert.equal(result.ttm.shares,null);assert.match(result.warnings.join(' '),/ADS/);});
