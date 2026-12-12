'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Z=require('../shared/model.js');
const {analyze,section}=require('./analysis.js');
const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
function fixture(i){
  const s=Z.start();s.c[i]=.7;
  const r=Z.sim(s), a=analyze(r);
  return {r,a,top:section(r,a,32,12),bottom:section(r,a,96,12)};
}
test('FX and FY have the same integrated line but different slice widths',()=>{
  const fx=fixture(0), fy=fixture(1);
  fx.r.line.forEach((v,i)=>near(v,fy.r.line[i],1e-7));
  near(fx.r.fw,fy.r.fw,1e-9);
  near(fx.top.fw,1.11548,.00001);
  near(fy.top.fw,.33408,.00001);
  near(fy.top.mean,-fy.bottom.mean);
  near(fx.a.between,0);
  assert.ok(fy.a.between/fy.a.total>.87);
});
test('Weighted variance and integrated signal are conserved for all rows',()=>{
  for(const d of [.01,.025,.05,.1,.25])for(const D of [1,2.5,5]){
    const r=Z.sim({...Z.makeState(),D,d}),a=analyze(r);
    const all=section(r,a,r.h/2,r.h);
    near(a.between+a.within,a.total,1e-10);
    near(all.share,1,1e-9);
    near(all.fw,r.fw);
    near(all.mean,r.mean);
    near(all.w90,r.w90);
    near(a.sum,r.line.reduce((t,y)=>t+y,0),.02);
  }
});
test('Clamp bands and exclude empty margins, including at the limits',()=>{
  const {a,r}=fixture(2);
  for (const n of [2,12,60])for(const center of [-100,0,64,200]){
    const b=section(r,a,center,n), m=section(r,a,r.h-b.center,n);
    assert.ok(b.top>=a.start&&b.bottom<=a.stop);
    assert.equal(b.bottom-b.top,n);
    near(b.share,m.share);
    near(b.mean,m.mean);
    assert.ok(Number.isFinite(b.fw));
  }
});
