'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Z=require('../shared/model.js');
const Grid=require('./grid.js');

test('Default mixed state exposes competing optima on 441 reproducible samples',()=>{
  const s=Z.makeState(), original=structuredClone(s);
  const plan=Grid.plan(s,[0,1],false);
  const points=Array.from({length:Grid.N},(_,i)=>Grid.row(plan,i)).flat();
  assert.equal(points.length,441);
  assert.equal(new Set(points.map(p=>[p.x,p.y].join(','))).size,441);
  assert.deepEqual(s,original);
  const f=Grid.range(points,'fw',s.c), w=Grid.range(points,'w90',s.c);
  assert.equal(f.ties,4);
  assert.equal(f.best.fw.toFixed(3),'0.538');
  assert.equal(f.best.w90.toFixed(3),'1.416');
  assert.equal(w.min.toFixed(3),'0.925');
  assert.equal(w.best.fw.toFixed(3),'0.601');
  assert.ok(f.best.rms>w.best.rms);
  assert.equal(w.best.x,0);assert.equal(w.best.y,0);
});
test('Fine windows stay inside the instrument bounds with fixed spacing',()=>{
  for(const x of [-1,-.99,-.8,-.25,0,.55,.81,.99,1]){
    const s=Z.start();s.c[0]=x;
    const plan=Grid.plan(s,[0,2],true);
    assert.ok(plan.x[0]>=-1&&plan.x.at(-1)<=1);
    assert.ok(plan.x.includes(x)||Math.abs(x)>.8);
    assert.equal(plan.x.length,21);
    for(let i=1;i<21;i++)assert.ok(Math.abs(plan.x[i]-plan.x[i-1]-.02)<1e-10);
  }
});
test('All six axis pairs keep non-scanned coefficients and use the exact model',()=>{
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
    const s=Z.makeState();
    const p=Grid.plan(s,[i,j],false);
    const point=Grid.row(p,3)[14];
    assert.equal(point.x,.4);assert.equal(point.y,-.7);
    s.c[i]=.4;s.c[j]=-.7;
    const r=Z.sim(s);
    Grid.keys.forEach(key=>assert.equal(point[key],r[key]));
  }
});
