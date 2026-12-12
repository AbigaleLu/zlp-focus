'use strict';
// Narrow, read-only DigitalMicrograph reader. Skip unrelated tag values, including metadata.
// Layout references: C. Boothroyd, https://www3.ntu.edu.sg/home/cbb/info/dmformat/
// and https://imagej.net/ij/plugins/DM3Format.gj.html
const DigitalSpectrum=(()=>{
  const sizes=[0,0,2,4,2,4,4,8,1,1,1,8,8];
  const readers=['','','getInt16','getInt32','getUint16','getUint32','getFloat32','getFloat64','getUint8','getInt8','getUint8','getBigInt64','getBigUint64'];
  const pixelTypes=new Map([[1,2],[2,6],[6,10],[7,3],[9,9],[10,4],[11,5],[12,7]]);
  const invalid=()=>{throw new Error('DM 标签结构不完整或暂不支持，请导出带 eV 能轴的单谱。');};
  function parse(buffer) {
    if(buffer.byteLength<24||buffer.byteLength>16*1024*1024)invalid();
    const view=new DataView(buffer);
    const version=view.getUint32(0);
    if(version!==3&&version!==4)invalid();
    let pos=4;
    const labelDecoder=new TextDecoder('utf-8');
    const take=n=>{
      if(!Number.isSafeInteger(n)||n<0||pos+n>buffer.byteLength)invalid();
      pos+=n;return pos-n;
    };
    const number=()=>{
      const v=version===3?view.getUint32(take(4)):Number(view.getBigUint64(take(8)));
      if(!Number.isSafeInteger(v))invalid();
      return v;
    };
    const rootLength=number();
    if(rootLength>buffer.byteLength)invalid();
    const byteOrder=view.getUint32(take(4));
    if(byteOrder!==0&&byteOrder!==1)invalid();
    const little=byteOrder===1;
    const read=(type,off)=>Number(view[readers[type]](off,little));
    const images=new Map(), thumbs=new Set();
    let visited=0;
    function parseType(level=0){
      if(level>8)invalid();
      const type=number();
      if(sizes[type])return {type,bytes:sizes[type]};
      if(type===18)return {type,bytes:number()};
      if(type===20){
        const item=parseType(level+1), count=number();
        return {type,count,item:item.type,bytes:count*item.bytes};
      }
      if(type===15){
        number();
        const fields=number();
        if(fields>2048)invalid();
        let bytes=0;
        for(let i=0;i<fields;i++){number();bytes+=parseType(level+1).bytes;}
        return {type,bytes};
      }
      invalid();
    }
    function keep(path,spec,off){
      const scalar=()=>{if(!sizes[spec.type])invalid();return read(spec.type,off);};
      if(path[0]==='Thumbnails'&&path.at(-1)==='ImageIndex'){thumbs.add(scalar());return;}
      if(path[0]!=='ImageList'||path[2]!=='ImageData')return;
      const id=path[1];
      if(!images.has(id))images.set(id,{dims:[],axes:new Map()});
      const img=images.get(id);
      if(path[3]==='DataType'&&path.length===4)img.type=scalar();
      if(path[3]==='Data'&&path.length===4)img.data={...spec,off};
      if(path[3]==='Dimensions'&&path.length===5)img.dims.push(scalar());
      if(path[3]==='Calibrations'&&path[4]==='Dimension'&&path.length===7){
        const key=path[5];
        if(!img.axes.has(key))img.axes.set(key,{});
        const ax=img.axes.get(key);
        if(path[6]==='Scale')ax.scale=scalar();
        if(path[6]==='Origin')ax.origin=scalar();
        if(path[6]==='Units'&&spec.item===4&&spec.count<=64){
          const chars=Array.from({length:spec.count},(_,i)=>read(4,off+2*i));
          ax.units=String.fromCharCode(...chars).replace(/\0/g,'').trim();
        }
      }
    }
    function group(path) {
      if(path.length>48)invalid();
      take(2);
      const n=number();
      visited+=n;
      if(visited>100000)invalid();
      for(let i=0;i<n;i++) {
        const tag=view.getUint8(take(1));
        const count=view.getUint16(take(2));
        if(count>4096)invalid();
        const name=count?labelDecoder.decode(new Uint8Array(buffer,take(count),count)):i;
        const next=path.concat(name);
        const length=version===4?number():null;
        const start=pos;
        if(length!==null&&(!['ImageList','Thumbnails'].includes(next[0]) ||
          (next[0]==='ImageList'&&next.length>=3&&next[2]!=='ImageData'))){
          take(length);
          continue;
        }
        if(tag===20)group(next);
        else if(tag===21) {
          if(view.getUint32(take(4))!==0x25252525)invalid();
          const fields=number(),offset=pos;
          const spec=parseType();
          if(pos-offset!==fields*(version===3?4:8))invalid();
          keep(next,spec,take(spec.bytes));
        }else invalid();
        if(length!==null&&pos-start!==length)invalid();
      }
    }
    group([]);
    const candidates=[...images].filter(([i,img])=>!thumbs.has(i)&&img.data&&img.dims.filter(d=>d>1).length===1);
    if(candidates.length!==1)throw new Error('需要唯一的一维单谱。请先从图像、多谱或谱像 SI 中提取一条 ZLP。');
    const img=candidates[0][1], axis=img.dims.findIndex(d=>d>1), count=img.dims[axis];
    const ax=[...img.axes.values()][axis], type=pixelTypes.get(img.type);
    if(!ax||!ax.units||!Number.isFinite(ax.scale)||!ax.scale||!Number.isFinite(ax.origin))
      throw new Error('缺少可用的 DM 能量标定。请核对能轴并导出两列文本。');
    if(!type||!Number.isInteger(count)||count>65536||img.data.type!==20||
        img.data.bytes!==count*sizes[type]||img.dims.some(d=>d!==count&&d!==1))
      throw new Error('不支持这一 DM 像素类型或谱长。请使用实数单谱，最多 65,536 点。');
    const x=[],y=[];
    for(let i=0;i<count;i++){
      x.push((i-ax.origin)*ax.scale);
      y.push(read(type,img.data.off+i*sizes[type]));
    }
    return {x,y,unit:ax.units,format:'DM'+version};
  }
  return {parse};
})();
if(typeof module!=='undefined')module.exports=DigitalSpectrum;
