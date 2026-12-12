'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const DM=require('./dm');
const S=require('./data');

// Make a small calibrated single spectrum in memory. All test pixels are synthetic.
function fixture(version,{little=true,extra=false,unit='eV',width=9,signal=[0,1,2,4,8,4,2,1,0]}={}){
  const join=(...args)=>Buffer.concat(args);
  function uint(x,n=4){const b=Buffer.alloc(n);b.writeUIntBE(x,0,n);return b;}
  const count=x=>version===3?uint(x):join(uint(0),uint(x));
  function tag(name,kind,data){
    return join(uint(kind,1),uint(name.length,2),Buffer.from(name),version===4?count(data.length):Buffer.alloc(0),data);
  }
  const group=(...t)=>join(Buffer.from([1,0]),count(t.length),...t);
  const dir=(name,...t)=>tag(name,20,group(...t));
  const field=(name,t,payload)=>tag(name,21,join(Buffer.from('%%%%'),count(t.length),...t.map(count),payload));
  const scalar=(name,value)=>field(name,[3],little?uint(value).reverse():uint(value));
  const float=value=>{let b=Buffer.alloc(4);if(little)b.writeFloatLE(value);else b.writeFloatBE(value);return b;};
  const u=Buffer.from(unit,'utf16le');
  const spectrum=dir('',dir('ImageData',
    scalar('DataType',2),
    dir('Dimensions',scalar('',width)),
    dir('Calibrations',dir('Dimension',dir('',
      field('Origin',[6],float(4)),field('Scale',[6],float(.125)),
      field('Units',[20,4,unit.length],little?u:u.swap16())))),
    field('Data',[20,6,signal.length],join(...signal.map(float)))));
  const imageList=extra?dir('ImageList',spectrum,spectrum):dir('ImageList',spectrum);
  const tree=group(imageList);
  return Uint8Array.from(join(uint(version),count(tree.length),uint(+little),tree,Buffer.alloc(8))).buffer;
}
test('DM3 and DM4 calibrated 1D data, both endian orders',()=>{
  for(const v of [3,4])for(const little of [true,false]){
    const s=S.validate(DM.parse(fixture(v,{little})));
    assert.equal(s.d,.125);assert.equal(s.x[4],0);assert.equal(s.y[4],8);
    assert.equal(S.analyze(s).fw,.25);
  }
});
test('Reject truncated, ambiguous, uncalibrated and incompatible DM datasets',()=>{
  for(const v of [3,4]){
    for(const bad of [{extra:true},{unit:'nm'},{width:100},{unit:''}]){
      assert.throws(()=>S.validate(DM.parse(fixture(v,bad))));
    }
    const original=fixture(v);
    for(const n of [10,23,40,120,original.byteLength-10])assert.throws(()=>DM.parse(original.slice(0,n)));
  }
});
