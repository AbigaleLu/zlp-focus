'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Z=require('../lab/shared/model.js');
const P=require('./profile.js');
const Fit=require('./fit.js');
const T=require('./compare.js');

function render(c,gamma=.62){
  const s=Z.start();s.d=.02;
  c.forEach((v,i)=>s.c[i]=v);
  const r=Z.sim(s,180,148),width=r.w*2,height=r.h*2;
  const data=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    data[y*width+x]=8+Math.round(226*(r.pix[(y>>1)*r.w+(x>>1)]/r.pk)**gamma);
  return {data,width,height};
}
function read(image){
  const frame=P.decode(image);return P.measure(frame,P.locate(frame));
}
const shot=c=>read(render(c));
function trial(p={}) {
  return T.evaluate({field:'FX1',shots:[shot([.5]),shot([.35])],
    settings:['-2.2','-2.15','',''],confirmed:true,...p});
}

test('identical forward basis, including the simultaneous sign ambiguity',()=>{
  const s=Z.start();
  [0.35,-.22,.14,.1,.3,-.2,.08,-.1].forEach((x,i)=>s.c[i]=x);
  for(const [u,v] of [[.7,-.43],[.3,.2],[-.4,-.7],[0,.8]]){
    const b=Fit.basis(u,v);
    assert(Math.abs(Z.val(s.c,u,v)-s.c.slice(0,8).reduce((a,x,i)=>a+x*b[i+1],0))<1e-10);
  }
  const a=Z.sim(s);
  for(const i of [0,3,4,7])s.c[i]*=-1;
  const b=Z.sim(s);
  const delta=a.pix.reduce((m,v,i)=>Math.max(m,Math.abs(v-b.pix[i])),0);
  assert(delta/a.pk<2e-5);
});
test('single terms match the eight simulator examples, at either sign and at a lower amplitude',()=>{
  for(const amplitude of [.8,-.6,.3])for(let i=0;i<8;i++){
    const c=Array(8).fill(0);c[i]=amplitude;
    const p=shot(c);
    const {matches}=Fit.steps(p).next().value;
    assert.equal(matches[0].key,Fit.names[i],String(amplitude)+' '+Fit.names[i]);
  }
});
test('six held-out bands, defocus does not recommend undoing FX, and a straight spectrum abstains',()=>{
  for(const c of [[0],[.56,0,0,0,.24],[0,0,0,-.6]]){
    const p=shot(c),r=Fit.compare(p);
    assert(r.models.every(m=>Number.isFinite(m.error)&&m.losses.length===6));
    if(!c[0]&&c.length===1)assert.equal(Fit.hint(p,r,false).key,null);
    if(c[4]){
      assert.equal(Fit.hint(p,r,true).candidate,'OC');
      assert(!Fit.hint(p,r,true).headline.includes('先试 FX'));
    }
    if(c[3])assert.equal(Fit.hint(p,r,false).key,'SY');
  }
});
test('ignore coloured brackets and find the spectrum inside a neutral display',()=>{
  const src=render([.7,0,0,.1]),width=900,height=530;
  const data=new Uint8Array(width*height*3).fill(230);
  for(let y=70;y<470;y++)for(let x=5;x<688;x++){
    const i=(y*width+x)*3;
    const v=x>=99&&x<99+src.width&&y>=130&&y<130+src.height?src.data[(y-130)*src.width+x-99]:9;
    data.fill(v,i,i+3);
    if(y>140&&y<406&&Math.abs(x-349-.012*y)<1.6)data[i]=230;
  }
  const r=read({data,width,height});
  assert(Math.abs(r.slope-.012)<.001);
  assert(r.roi.x<180&&r.roi.y>100);
  assert(r.stats.imbalance<-.10);
});
test('reject blank, clipped, tiny and multi-spectrum inputs',()=>{
  for(const value of [0,255])assert.throws(()=>read({data:new Uint8Array(40000).fill(value),width:200,height:200}));
  assert.throws(()=>P.decode({data:[0],width:1,height:1}));
  const im=render([.8]),width=im.width*2;
  const multi=new Uint8Array(width*im.height);
  for(let y=0;y<im.height;y++)for(let x=0;x<width;x++)multi[y*width+x]=im.data[y*im.width+x%im.width];
  assert.throws(()=>read({...im,data:multi,width}),/多条/);
  const gray=P.decode({...im,data:multi,width});
  assert(P.measure(gray,P.locate(gray,{x:0,y:0,w:im.width,h:im.height})).bands.length===48);
  const sat=render([0]);sat.data=sat.data.map(v=>v>120?255:v);
  assert.throws(()=>read(sat));
});
test('signed GMS comparisons require a measured change, same control, scale and repeatability',()=>{
  assert.equal(trial().direction,1);
  assert.equal(trial({settings:['-2.2','-2.25']}).direction,-1);
  for(const opt of [
    {confirmed:false},{settings:['1','1']},{settings:['','']},{settings:['1','-']},
    {shots:[shot([.5])]}, {shots:[shot([.5]),shot([.50])]},
    {shots:[shot([.5]),shot([.35]),shot([.38])],settings:['1','1.1','1.2']},
    {shots:[shot([.5]),shot([.35]),null,shot([.3])]},
    {shots:[shot([.5]),{...shot([.35]),roi:{h:900}}]},
    {fwhm:['1.1','1.2']},{fwhm:['','1']},{fwhm:['1','-3']},
    {tables:[{FX1:-2.2,FY1:1},{FX1:-2.15,FY1:2}]},
    {tables:[{FX1:-2.2},{FX1:-2.11}]},{tables:[{FY1:1},{FY1:2}]},
    {field:'not a field'}
  ])assert.equal(trial(opt).direction,0);
  assert.equal(trial({shots:[shot([.5]),shot([.35]),shot([.64]),shot([.5])],
    settings:['-2.2','-2.15','-2.25','-2.2'],fwhm:['1.0','.85','1.32','1.01']}).direction,1);
});
test('paired ±FX differentiates waist flip and symmetric shoulders, without a dial sign',()=>{
  for(const k of [3,4,5]){
    const c=Array(8).fill(0);c[0]=.5;c[k]=.3;
    const a=shot(c);c[0]=-.5;const b=shot(c);
    const r=trial({shots:[a,b],defocused:true});
    assert.equal(r.direction,0);
    assert.equal(r.contrast.flip,k===3);
    if(k===4)assert.match(r.text,/OC/);
    if(k===5)assert(Math.abs(r.contrast.even)<.1);
  }
});
test('only known GMS labels and finite decimal data are accepted',()=>{
  assert.deepEqual(T.parseTable('FX1 −2.75\nSX 1 0 -1.5 0'),{FX1:-2.75,SX1:1,SX2:0,SX3:-1.5,SX4:0});
  assert.deepEqual(T.parseTable('{"table":{"DCX1":0,"key":"foo"}}'),{DCX1:0});
  for(const s of ['','FX1 x','OC1 1','NaN','FX1 1\nFX1 2','{"table":{"FX1":null}}','<img src=x>'])assert.throws(()=>T.parseTable(s));
});
