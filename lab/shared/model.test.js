'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Z=require('./model');

test('Published labs use the exact desktop kernel and original texture',()=>{
  const text=fs.readFileSync(path.join(__dirname,'../../desktop/index.html'),'utf8');
  const code=fs.readFileSync(path.join(__dirname,'model.js'),'utf8');
  for(const [a,b] of [['const modes=[','let s=makeState()'],['function val(c,u,v)','function pad(canvas)']]){
    const from=text.indexOf(a), to=text.indexOf(b,from);
    assert.ok(from>=0&&to>from&&code.includes(text.slice(from,to)));
  }
  assert.equal(fs.readFileSync(path.join(__dirname,'controls.png')).toString('base64'),
    text.match(/texture.src='data:image\/png;base64,([^']+)'/)[1]);
});
test('Original mixed, zero and coarse sampling fixtures',()=>{
  const mixed=Z.sim(Z.makeState());
  assert.equal(mixed.fw.toFixed(3),'0.558');
  assert.equal(mixed.w90.toFixed(3),'1.232');
  assert.equal(Z.sim(Z.start()).fw.toFixed(3),'0.314');
  const coarse=Z.sim({...Z.start(),d:.25});
  assert.ok(coarse.fw/coarse.d<3);
});
test('Rotational symmetry and analytical geometric RMS for single terms',()=>{
  for(const D of [1,2.5,5]){
    const s={...Z.start(),D};
    for(let i=0;i<4;i++){
      s.c.fill(0);s.c[i]=.7;
      const expected=i<2?.7*(D/5)/2:.7*(D/5)**2/Math.sqrt(6);
      assert.ok(Math.abs(Z.sim(s).rms/expected-1)<.004);
    }
  }
});
