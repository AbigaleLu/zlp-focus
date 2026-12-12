'use strict';
const SpectrumData=(()=>{
  const maxN=65536;
  const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
  function parseNumber(value,where){
    if(!number.test(value)||!Number.isFinite(Number(value)))throw new Error(where+'存在空格、空值或非数值。');
    return Number(value);
  }
  function units(unit) {
    if(/^eV$/i.test(unit))return 1;
    if(/^meV$/.test(unit))return .001;
    if(/^keV$/i.test(unit))return 1000;
    throw new Error('请确认能轴单位为 eV、meV 或 keV。通道号不能直接用作能量。');
  }
  function validate({x,y,unit,format,assumed=false}){
    if(x.length!==y.length||x.length<7||x.length>maxN)
      throw new Error('每条单谱需要 7 到 65,536 对能量和强度数据。');
    const factor=units(unit);
    x=x.map(v=>v*factor);
    if(!x.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7)||!y.every(v=>Number.isFinite(v)&&Math.abs(v)<1e100))
      throw new Error('能量或强度超出有效数值范围。');
    const reversed=x[0]>x.at(-1);
    if(reversed){x.reverse();y=y.slice().reverse();}
    const d=(x.at(-1)-x[0])/(x.length-1);
    if(!(d>=1e-8))throw new Error('能轴范围过小或重复。');
    for(let i=1;i<x.length;i++){
      const delta=x[i]-x[i-1];
      if(!(delta>0))throw new Error('能轴存在重复值或顺序变化。请使用单调的能轴。');
      if(Math.abs(delta-d)>d*.001+1e-12)
        throw new Error('能轴间距不一致，可能有缺行或拼接。请核对后导入等间隔谱。');
    }
    const p=maxIndex(y);
    if(y[p]<=0||y.every(v=>v===y[p]))throw new Error('没有检测到可用的正强度峰。');
    return {x,y,d,p,format,unit,assumed,reversed};
  }
  function maxIndex(y){
    let k=0;
    for(let i=1;i<y.length;i++)if(y[i]>y[k])k=i;
    return k;
  }
  function parseMSA(lines){
    const header=new Map(),values=[];
    let active=false,seen=false;
    for(const [i,raw] of lines.entries()){
      const line=raw.trim();
      if(!line)continue;
      if(line.startsWith('#')){
        const name=line.slice(1).split(':')[0].trim().toUpperCase();
        if(name==='SPECTRUM'){
          if(seen)throw new Error('检测到多个 EMSA 数据块，请分别导出单谱。');
          active=seen=true;
        }else if(name==='ENDOFDATA')active=false;
        else if(!seen)header.set(name,line.slice(line.indexOf(':')+1).trim());
        continue;
      }
      if(!active)continue;
      if(/,\s*,|^,/.test(line))throw new Error('第 '+(i+1)+' 行有缺失值。');
      for(const token of line.replace(/,$/,'').split(/[,\s]+/))values.push(parseNumber(token,'第 '+(i+1)+' 行'));
      if(values.length>maxN*2)throw new Error('单谱超过 65,536 点。');
    }
    const type=header.get('DATATYPE')?.toUpperCase();
    if(!['Y','XY'].includes(type))throw new Error('EMSA 需要 Y 或 XY 单谱。');
    if(/^(EDS|EDX|XRF|WDS|XAS)$/i.test(header.get('SIGNALTYPE')))throw new Error('这条谱标注为其他信号类型，请使用 EELS 零损峰。');
    const x=[],y=[];
    if(type==='Y'){
      const d=parseNumber(header.get('XPERCHAN'),'EMSA 色散 XPERCHAN ');
      const origin=parseNumber(header.get('OFFSET'),'EMSA 起始能量 OFFSET ');
      values.forEach((v,i)=>{x.push(origin+d*i);y.push(v);});
    }else{
      if(values.length%2)throw new Error('EMSA 的 XY 数据没有成对出现。');
      for(let i=0;i<values.length;i+=2){x.push(values[i]);y.push(values[i+1]);}
    }
    if(header.has('NPOINTS')&&Number(header.get('NPOINTS'))!==x.length)
      throw new Error('实际数据长度与 EMSA 的 NPOINTS 不一致。');
    return validate({x,y,unit:header.get('XUNITS')||'',format:'MSA '+type});
  }
  function parse(text,column=1){
    if(text.length>4*1024*1024)throw new Error('文本文件上限为 4 MB。');
    if(text.includes('\0'))throw new Error('无法解析二进制文件。请选择单谱或两列文本。');
    const lines=text.replace(/^\uFEFF/,'').replace(/−/g,'-').split(/\r\n|\r|\n/);
    if(lines.some(l=>/^\s*#SPECTRUM\s*:/i.test(l)))return parseMSA(lines);
    const x=[],y=[];
    let first=true,assumed=true,unit='eV',delimiter=null,columns=2,fromSlices=false;
    for(const [i,raw] of lines.entries()){
      let line=raw.trim();
      if(!line)continue;
      if(line.startsWith('#')||line.startsWith('//')){
        if(!first||!/^\s*(#|\/\/)\s*(Energy|能量|eV|meV|keV)\b.*[,;\t]/i.test(line))continue;
        line=line.replace(/^(#|\/\/)\s*/,'');
      }
      if(first)delimiter=line.includes('\t')?'\t':line.includes(',')?',':line.includes(';')?';':/\s+/;
      if(first && typeof delimiter!=='string' && !number.test(line.split(/\s+/)[0])){
        line=line.replace(/^(?:energy(?:\s+loss)?|能量损失|能量)\s*\[?(?:\()?([mk]?eV)(?:\))?\]?\s+/i,'energy_$1 ');
      }
      const fields=line.split(delimiter).map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim());
      const where='第 '+(i+1)+' 行';
      if(first){
        first=false;
        if(!number.test(fields[0])&&fields[0]&&/[a-zA-Z\u4e00-\u9fff]/.test(fields[0])&&
           !number.test(fields[1])&&!/^(nan|infinity|null)$/i.test(fields[0])){
          const label=fields[0].replace(/[()_\[\]\/]/g,' ').trim();
          if(/\b(?:ch|channel|pixel|nm|s|mev|kev|ev|V|Hz)\b|通道|像素/i.test(label)){
            const token=label.match(/\b(?:meV|keV|eV)\b/i);
            if(!token||/\b(?:ch|channel|pixel)\b/i.test(label))throw new Error('第一列必须是能量，不能是通道号或其他坐标。');
            unit=token[0];assumed=false;
          }
          if(fields.slice(0,4).join(',')==='energy_eV,roi_au,full_au,mirror_au'){
            fromSlices=true;columns=fields.length;
            if(![1,2,3].includes(column))throw new Error('请选择分区读谱的强度列。');
          }else if(fields.length!==2)throw new Error('请导入两列，依次为能量 (eV) 和强度。');
          continue;
        }
      }
      if(fields.length!==columns)throw new Error(where+'列数不匹配。请使用两列或分区读谱原始导出。');
      x.push(parseNumber(fields[0],where));y.push(parseNumber(fields[fromSlices?column:1],where));
      if(x.length>maxN)throw new Error('单谱超过 65,536 点。');
    }
    const format=fromSlices?'分区 · '+['','选区','全高','对称区'][column]:'XY';
    return validate({x,y,unit,assumed,format});
  }

  function halfWidth(x,y,k){
    const half=y[k]/2;
    let left=k,right=k;
    while(left>0&&y[left]>=half)left--;
    while(right+1<y.length&&y[right]>=half)right++;
    const cross=(a,b)=>x[a]+(half-y[a])*(x[b]-x[a])/(y[b]-y[a]);
    if(y[left]>=half||y[right]>=half)return {fw:null,l:null,r:null,tail:false};
    const l=cross(left,left+1),r=cross(right,right-1);
    return {fw:r-l,l,r,tail:y.some((v,i)=>(i<left||i>right)&&v>=half)};
  }
  function autoRadius(sources){
    let radius=1.6;
    for(const s of sources.filter(Boolean)){
      const {fw}=halfWidth(s.x,s.y,s.p);
      radius=Math.max(radius,(fw||0)*4,8*s.d);
    }
    return Math.ceil(radius*10)/10;
  }
  function median(values){
    const v=[...values].sort((a,b)=>a-b),mid=Math.floor(v.length/2);
    return (v[mid]+v[v.length-1-mid])/2;
  }
  function analyze(s,{baseline='none',mode='peak',radius=2}={}){
    const middle=mode==='peak'?s.x[s.p]:0;
    const eps=s.d*1e-5;
    let i0=0,i1=s.x.length;
    if(mode!=='all'){
      while(i0<i1&&s.x[i0]<middle-radius-eps)i0++;
      while(i1>i0&&s.x[i1-1]>middle+radius+eps)i1--;
    }
    if(i1-i0<7)throw new Error('分析窗内少于 7 个点，请扩大半宽或更改窗口中心。');
    const x=s.x.slice(i0,i1),raw=s.y.slice(i0,i1);
    const n=x.length, m=Math.max(2,Math.floor(.05*n));
    let offset=0,slope=0;
    if(baseline==='linear'){
      const l=median(raw.slice(0,m)),r=median(raw.slice(-m));
      const lx=median(x.slice(0,m)),rx=median(x.slice(-m));
      slope=(r-l)/(rx-lx);
      offset=l-lx*slope;
    }
    const signed=raw.map((v,i)=>v-(offset+slope*x[i]));
    const k=maxIndex(signed), peak=signed[k];
    if(!(peak>0)||signed.every(v=>v===peak))
      throw new Error('窗口内没有可分辨的正峰。请检查范围或基线。');
    const y=signed.map(v=>Math.max(0,v)/peak);
    const {fw,l,r,tail}=halfWidth(x,signed,k);
    let sum=0,moment=0,negative=0;
    for(let i=0;i<n;i++){
      sum+=y[i];moment+=x[i]*y[i];
      if(signed[i]<0)negative-=signed[i]/peak;
    }
    const quantile=f=>{
      let acc=0;
      for(let i=0;i<n;i++){
        if(acc+y[i]>=sum*f&&y[i]>0)return x[i]+s.d*((sum*f-acc)/y[i]-.5);
        acc+=y[i];
      }
      return x.at(-1)+s.d/2;
    };
    const warnings=[];
    const plateau=signed.some((v,i)=>i>=2&&v===peak&&v===signed[i-1]&&v===signed[i-2]);
    if(fw===null)warnings.push('缺少一侧或两侧半高交点，无法报告 FWHM。');
    else if(fw/s.d<3)warnings.push('半高宽不足 3 个通道，采样偏粗。');
    if(plateau)warnings.push('出现连续平顶，可能饱和或量化受限。');
    if(tail)warnings.push('有多个分离高峰，FWHM 只量最高峰。');
    if(y[0]>.05||y.at(-1)>.05)warnings.push('边缘强度超过峰高 5%，窗口可能截尾。');
    if(negative/sum>.01)warnings.push('负信号绝对积分超过正信号 1%，质心及 90% 宽度可能偏移。');
    if(s.x[0]>0||s.x.at(-1)<0)warnings.push('原始能轴未覆盖 0 eV，请确认是零损峰。');
    else if(Math.abs(x[k])>Math.max(1.5,3*(fw||s.d)))warnings.push('峰顶偏离 0 eV 较远，请确认所选峰。');
    if(baseline==='linear'&&(k<m||k>=n-m))warnings.push('主峰进入基线估计区，请扩大分析范围。');
    return {x,y,n,raw,signed,peak,channels:fw===null?null:fw/s.d,peakX:x[k],fw,l,r,
      mean:moment/sum,w90:quantile(.95)-quantile(.05),offset,slope,warnings,i0,i1};
  }
  function interpolate(r,e){
    if(e<r.x[0]||e>r.x.at(-1))return null;
    let a=0,b=r.n-1;
    while(b-a>1){
      const mid=(a+b)>>1;
      if(r.x[mid]>e)b=mid;else a=mid;
    }
    return r.y[a]+(r.y[b]-r.y[a])*(e-r.x[a])/(r.x[b]-r.x[a]);
  }
  return {parse,validate,analyze,autoRadius,interpolate};
})();
if(typeof module!=='undefined')module.exports=SpectrumData;
