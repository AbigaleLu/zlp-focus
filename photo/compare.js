/* Read-only GMS notes. The labels are not a transfer matrix and do not set currents. */
'use strict';
const ZlpTrials = (() => {
  const P=typeof module!=='undefined'?require('./profile.js'):ZlpProfile;
  const focus=['FX','FY','SX','SY'];
  const rows=['FX','FY','SX','SY','OX','OY','DCX','DCY','AX','AY'];
  const fields=rows.flatMap(key=>[1,2,3,4].map(i=>key+i));
  const controls=[...focus,...fields];
  const number=s=>{
    const v=String(s??'').trim().replace(/^−/,'-');
    return /^[+-]?(?:\d{1,8}(?:\.\d{0,8})?|\.\d{1,8})$/.test(v)&&Number.isFinite(+v)?Number(v):null;
  };
  function parseTable(text){
    const clean={};
    const take=(key,value)=>{
      if(!fields.includes(key)||number(value)===null||Object.hasOwn(clean,key))throw new Error('请检查字段名、重复项和小数点。');
      clean[key]=number(value);
    };
    if(text.trim().startsWith('{')){
      const o=JSON.parse(text);
      const table=o.table??o.preLens??o;
      for(const [key,value] of Object.entries(table)){
        if(fields.includes(key))take(key,value);
      }
    }else{
      for(const line of text.trim().split(/\r?\n/)){
        if(!line.trim())continue;
        const [key,...items]=line.trim().toUpperCase().split(/[\s,=：:]+/);
        if(rows.includes(key)&&items.length===4)items.forEach((v,i)=>take(key+(i+1),v));
        else if(items.length===1)take(key,items[0]);
        else throw new Error('每行用一个字段和值，或一个行名与四个数。');
      }
    }
    if(!Object.keys(clean).length)throw new Error('未找到可用的 Pre-Slit 读数。');
    return clean;
  }
  const signed=x=>(x>0?'+':'')+(Math.round(x*1000)/10).toFixed(1)+'%';
  function paired(a,b) {
    // In the model, Var_B - Var_A = 4d Cov(u,g) for ±d around the same g.
    // Divide out the circular chord factor, then inspect odd and even height differences.
    const sample=p=>{
      const bands=p.bands.map(row=>{
        let s=0,x=0,t=0;
        for(let k=0;k<row.line.length;k++){
          const w=row.line[k]**1.5;s+=w;x+=k*w;t+=k*k*w;
        }
        return {v:row.v,k:Math.max(0,t/s-(x/s)**2)/((1-row.v**2)*p.roi.h**2)};
      });
      const zone=(lo,hi)=>P.median(bands.filter(r=>r.v>=lo&&r.v<hi).map(r=>r.k));
      return [zone(.48,.77),zone(-.15,.15),zone(-.77,-.48)];
    };
    const A=sample(a),B=sample(b),d=B.map((value,i)=>value-A[i]);
    const scale=(A[0]+A[1]+A[2]+B[0]+B[1]+B[2])/6;
    const odd=(d[2]-d[0])/scale,even=(d[1]-(d[0]+d[2])*.5)/scale;
    const flip=a.stats.imbalance*b.stats.imbalance<0&&Math.min(Math.abs(a.stats.imbalance),Math.abs(b.stats.imbalance))>.1;
    const lines=[];
    if(flip)lines.push('上下粗细对调，先验证 SY 型交叉项。');
    else if(Math.abs(odd)>.26)lines.push('两端宽度的响应不同，可复核 SY 型或更高阶的上下不对称。');
    if(Math.abs(even)>.22)lines.push('中段和两肩的响应不同，可对照 OC 型项及照明分布。');
    if(!lines.length)lines.push('两侧的形状差异较小，暂时没有分出稳定的高阶特征。');
    return {flip,odd,even,text:lines.join('')};
  }
  // A, first trial, opposite trial and repeated baseline. Only compare like with like.
  function evaluate({shots,settings,fwhm=[],field,defocused=false,confirmed=false,tables=[]}){
    const [a,b,c,r]=shots, vals=settings.map(number), [va,vb,vc,vr]=vals;
    const stop=(text,extra={})=>({direction:0,text,...extra});
    if(!a||!b)return stop(defocused?'A 放已知的离焦图，B 放最佳焦点另一侧、展宽相近的 FX 图。此处只比较对称性。':'A 放原位图，B 放只改变一项后的图。单张只给形状线索。');
    if(!controls.includes(field))return stop('选择你实际使用的控件。');
    for(let i=1;i<(defocused?2:4);i++){
      if(!shots[i]||!tables[i])continue;
      const common=fields.filter(k=>number(tables[0]?.[k])!==null&&number(tables[i][k])!==null);
      const changed=common.filter(k=>number(tables[0][k])!==number(tables[i][k]));
      const slot=['A','B','C','R'][i];
      if(changed.length>1)return stop(slot+' 与 A 同时改变了 '+changed.join('、')+'。不能把结果归给一个通道。');
      if(i===3&&changed.length)return stop('复拍时 '+changed[0]+' 没有回到 A 的读数。');
      if(fields.includes(field)&&changed.length&&changed[0]!==field)
        return stop(slot+' 的变化项是 '+changed[0]+'，与选择的 '+field+' 不同。');
      if(number(tables[i][field])!==null&&number(tables[i][field])!==vals[i])
        return stop(slot+' 的 '+field+' 与导入的面板记录不符，请重新核对。');
    }
    if(defocused&&!/^FX[1-4]?$/.test(field))return stop('离焦对照须选实际用来改变 FX 的控件。其他试探请切换到常规调焦。');
    const active=defocused?[a,b]:shots.filter(Boolean);
    if(active.some(p=>p.warnings.length))return stop('截图贴边、过亮或有效行不足。请重新取图后再对照。');
    if(active.some(p=>Math.abs(p.slope-a.slope)>.025))
      return stop('竖直参照或拍摄角度变化较大，请用同一视角的截图复核。');
    if(active.some(p=>Math.abs(p.roi.h/a.roi.h-1)>.065))
      return stop('谱高相差超过 6.5%，请固定拍摄倍率、显示比例和入口条件后重拍。');
    if(!confirmed)return stop(defocused?'请确认 A、B 是同一焦点两侧的 FX 离焦图，且其余条件相同。':'请确认只改变了所选的一项，采集和显示条件一致。');
    if((va!==null&&vb!==null)&&va===vb)return stop('A、B 的读数相同，不能判断正负方向。');
    if(defocused){
      const ratio=(b.metrics.w90/b.roi.h)/(a.metrics.w90/a.roi.h);
      if(ratio<.67||ratio>1.5)return stop('两次离焦的展开量差别太大，请取展宽更接近的两侧图。');
      const contrast=paired(a,b);
      return stop(contrast.text+' 两张都是离焦诊断图，不据此选焦点。',{contrast});
    }
    if(va===null||vb===null||(c&&vc===null))return stop('请填写对应照片的实际读数，负号和小数点也要保留。');
    if(c&&(vb-va)*(vc-va)>=0)return stop('C 应在 A 的另一侧，请核对三次的读数。');
    if(r&&vr!==null&&vr!==va)return stop('复拍读数与 A 不同，请核对原位。');
    if(fwhm.some((v,i)=>shots[i]&&String(v??'').trim()!==''&&!(number(v)>0)))return stop('请核对实测 FWHM，必须是正数。');
    const hasSpec=fwhm.some((v,i)=>shots[i]&&number(v)>0);
    if(hasSpec&&shots.some((p,i)=>p&&!(number(fwhm[i])>0)))return stop('有实测谱宽时，请填齐每个已导入状态的 FWHM，或全部留空。');
    const measures=shots.map((s,i)=>s&&[s.metrics.w20/s.roi.h,s.metrics.w50/s.roi.h,s.metrics.w90/s.roi.h,...(hasSpec?[number(fwhm[i])]:[])]);
    const change=i=>measures[i].map((v,k)=>v/measures[0][k]-1);
    const ref=r?change(3):[0], noise=Math.max(...ref.map(Math.abs));
    if(noise>.08)return stop('回原位的差异已超过 8%，先排查漂移、显示变化和回程重复性。');
    const limit=Math.max(.07,noise*2,1.5/a.metrics.w50);
    const tests=[1,2].filter(i=>shots[i]).map(i=>{
      const d=change(i), [outer,half,wide,meas]=d,score=P.median(d.slice(0,3));
      const agree=!hasSpec||meas< -Math.max(.025,noise);
      const good=score< -limit && outer<0&&half<0&&wide<0&&agree;
      return {i,d,score,good,bad:score>limit&&Math.min(outer,half,wide)>0&&(!hasSpec||meas>0)};
    });
    const label=tests.map(t=>['B','C'][t.i-1]+' 的显示宽度变化 '+signed(t.score)).join('，')+'。';
    const better=tests.filter(t=>t.good);
    if(better.length===1&&(!c||tests.find(t=>!t.good).score>=0)){
      const t=better[0],direction=Math.sign(vals[t.i]-va),way=direction>0?'增大':'减小';
      const action=focus.includes(field)?'先复测这一侧，勿按比例外推。':'这只记录已测差别，不生成服务通道设定值。';
      return {text:field+' 数值'+way+'的一侧更窄（'+(t.i===1?'B':'C')+'）。'+label+action,direction,tests,limit};
    }
    if(tests.every(t=>t.bad))return stop(label+(c?'两侧都变宽，保留 A，复核原谱。':'这一侧变宽，先回到 A，再验证另一侧。'),{tests,limit});
    return stop(label+'变化接近波动或各指标不一致，暂不报方向。请复拍原位并核对实测谱。',{tests,limit});
  }
  return {focus,fields,rows,number,controls,parseTable,paired,evaluate};
})();
if(typeof module!=='undefined')module.exports=ZlpTrials;
