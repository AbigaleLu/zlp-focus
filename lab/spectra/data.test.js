'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Z=require('../shared/model');
const {parse,analyze,autoRadius,interpolate,validate}=require('./data');
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
function gaussian({d=.01,mean=.15,width=.4,base=0,slope=0}={}){
  const n=Math.round(4/d)+1;
  const x=Array.from({length:n},(_,i)=>i*d-2);
  const y=x.map(e=>Math.exp(-4*Math.log(2)*((e-mean)/width)**2)+base+slope*e);
  return validate({x,y,unit:'eV'});
}
test('Gaussian with offset and linear baseline recovers width, center, quantiles and cursor',()=>{
  const s=gaussian({slope:.02,base:.10});
  const r=analyze(s,{mode:'all',baseline:'linear'});
  near(r.fw,.4);near(r.mean,.15);near(r.peakX,.15);
  near(r.w90,2*1.64485363*.4/2.354820045,.0003);
  near(r.slope,.02);near(r.offset,.1);
  near(interpolate(r,.15),1);
  near(interpolate(r,.355),(r.y[235]+r.y[236])/2);
  assert.equal(interpolate(r,3),null);
  assert.ok(analyze(s,{mode:'all'}).fw>.4);
});
test('Direct model spectra retain original moments and channel-bin widths',()=>{
  for(const s of [Z.start(),Z.makeState()])for(const d of [.01,.025,.05,.1,.25]){
    const source=Z.sim({...s,d});
    const text='energy_eV,intensity\n'+Array.from(source.line,(value,i)=>[(i-source.mid)*d,value].join(',')).join('\n');
    const r=analyze(parse(text),{mode:'all'});
    for(const k of ['fw','l','r','w90','mean'])near(r[k],source[k]);
  }
});
const rows=[0,1,4,8,4,1,0];
test('Text supports scientific notation, BOM, descending energy in meV and optional comments',()=>{
  for(const sep of [',',';','\t',' ']){
    const text='\uFEFF# comment\nEnergy_meV'+sep+'Counts\n'+rows.map((n,i)=>[(3-i)*100,n.toExponential()].join(sep)).join('\r\n');
    const s=parse(text);
    assert.equal(s.reversed,true);
    near(s.d,.1);near(analyze(s).fw,.2);
  }
});
test('MSA Y uses calibrated OFFSET and XPERCHAN, XY uses the measured X column',()=>{
  const base='#FORMAT: EMSA/MAS Spectral Data File\n#XUNITS: eV\n#NPOINTS: 7\n#XPERCHAN: 0.1\n#OFFSET: -0.3\n';
  const fy=base+'#DATATYPE: Y\n#SPECTRUM: Start\n0,1,4,\n8,4,1,0,\n#ENDOFDATA: End\n';
  const fxy=base+'#DATATYPE: XY\n#SPECTRUM: Start\n'+rows.map((n,i)=>[(i-3)*.2,n].join(', ')).join('\n')+'\n#ENDOFDATA: End';
  near(analyze(parse(fy)).fw,.2);near(analyze(parse(fxy)).fw,.4);
  for(const bad of [fy+fy,fy.replace('7','9'),fy.replace('eV','nm'),fy.replace('0,1','0,,1'),fxy.replace('0, 8','0')])assert.throws(()=>parse(bad));
});
test('Slice exports can be read back as ROI, full and mirror',()=>{
  const data='energy_eV,roi_au,full_au,mirror_au,roi_first_row\n'+rows.map((n,i)=>[(i-3)*.2,n,n*2,n*3,40].join(',')).join('\n');
  for(let i=1;i<=3;i++)assert.deepEqual(parse(data,i).y,rows.map(v=>v*i));
});
test('Refuse missing, mixed, uncalibrated or invalid text',()=>{
  const text=rows.map((v,i)=>[i,v].join(',')).join('\n');
  for(const bad of ['','0,0','A,B,C\n'+text,text.replace('3,8','3,'),text.replace('2,4','2,NaN'),
    text.replace('2,4','1,4'),text.replace('2,4','2.1,4'),text.replace('1,1','1,1,1'),text.replace('1,1','1,Infinity'),
    'Channel,Counts\n'+text,'Energy(nm),Intensity\n'+text,'Spectrum,counts\n1,NaN\n'+text]){
    assert.throws(()=>parse(bad),bad);
  }
});
test('Truncated, split, undersampled and saturated peaks are flagged',()=>{
  const input=y=>analyze(validate({x:y.map((_,i)=>(i-4)*.1),y,unit:'eV'}));
  const clipped=input([0,1,2,4,8,6,5]);
  assert.equal(clipped.fw,null);assert.ok(clipped.warnings.length>0);
  assert.ok(input([0,7,0,1,8,1,0]).warnings.some(s=>s.includes('分离')));
  assert.ok(input([0,0,0,8,0,0,0]).warnings.some(s=>s.includes('通道')));
  assert.ok(input([0,1,8,8,8,1,0]).warnings.some(s=>s.includes('平顶')));
});
test('Narrow or empty windows cannot produce a fabricated result',()=>{
  const s=gaussian({d:.05});
  assert.throws(()=>analyze(s,{radius:.02}));
  assert.ok(autoRadius([s,null])>=1.6);
  assert.ok(analyze(s,{mode:'zero',radius:.5}).n===21);
});
test('Energy units in common commented and space-separated headers are respected',()=>{
  const vals=rows.map((n,i)=>[(i-3)*100,n]);
  const csv='# Energy loss (meV),Counts\n'+vals.map(v=>v.join(',')).join('\n');
  const space='Energy loss [meV] Counts\n'+vals.map(v=>v.join(' ')).join('\n');
  for(const text of [csv,space])near(parse(text).d,.1);
});
