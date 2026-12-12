'use strict';
(() => {
  const { $,fmt,sign,colors,clamp }=UI;
  const {validate,parse,analyze,autoRadius,interpolate}=SpectrumData;
  const ids=['a','b'];
  const slots={a:null,b:null};
  const rev={a:0,b:0};
  let exampleText='';
  const columns=document.querySelectorAll('#choose button[data-column]');
  let aligned=false, radius=2, cursor=0, lo,hi,axis,results={},pasteTarget='a',pending=null;
  const refresh=UI.schedule(draw);
  UI.shell('spectra',saveCSV);

  function simulation(i){
    const r=ZLP.sim(i?ZLP.start():ZLP.makeState());
    // The simulator trims empty margins separately for each run. Both synthetic
    // traces use the same 161-channel detector here, with empty outer bins at zero.
    const x=Array.from({length:161},(_,k)=>(k-80)*r.d);
    const y=x.map((_,k)=>r.line[k-80+r.mid]??0);
    const s=validate({x,y,unit:'eV',format:'模拟'});
    return {...s,model:true,name:i?'模拟 · 无像差':'模拟 · 混合'};
  }
  function demo(){
    ids.forEach((id,i)=>{rev[id]++;slots[id]=simulation(i);});
    $('auto').checked=true;$('baseline').value='none';$('window').value='peak';
    $('log').checked=false;aligned=false;
    setError('');
    update();
  }
  function setError(message){
    $('import-error').textContent=message;
    $('import-error').hidden=!message;
  }
  function install(id,s,name){
    rev[id]++;
    slots[id]={...s,name,model:s.format.startsWith('分区')||s.format==='模拟'};
    setError('');
    update();
    UI.toast('已载入 '+id.toUpperCase()+' · '+s.x.length+' 个通道');
  }
  function receive(id,text,name){
    if(/^\s*energy_eV,roi_au,full_au,mirror_au,/m.test(text)){
      pending={id,text,name};
      $('target').textContent='将所选列作为谱线 '+id.toUpperCase()+' 载入。';
      if($('paste').open)$('paste').close();
      $('choose').showModal();return;
    }
    install(id,parse(text),name);
  }
  columns.forEach(btn=>btn.onclick=()=>{
    if(!pending)return;
    const {id,text,name}=pending;
    try{install(id,parse(text,Number(btn.dataset.column)),name);}
    catch(e){setError(e.message);}
    $('choose').close();
  });
  $('column-cancel').onclick=()=>$('choose').close();
  $('choose').onclose=()=>{pending=null;};
  async function read(id,file){
    if(!file)return;
    const current=++rev[id];
    try{
      const dm=/\.dm[34]$/i.test(file.name);
      if(file.size>(dm?16:4)*1024*1024)throw new Error(dm?'DM 文件上限为 16 MB。':'文本文件上限为 4 MB。');
      const buffer=await file.arrayBuffer();
      if(rev[id]!==current)return;
      if(dm){
        const src=DigitalSpectrum.parse(buffer);
        install(id,validate(src),file.name);
      }else{
        const marker=new Uint8Array(buffer,0,Math.min(buffer.byteLength,2));
        const encoding=marker[0]===255&&marker[1]===254?'utf-16le':marker[0]===254&&marker[1]===255?'utf-16be':'utf-8';
        receive(id,new TextDecoder(encoding).decode(buffer),file.name);
      }
    }catch(e){
      if(current===rev[id])setError(id.toUpperCase()+' 未更改。'+e.message);
    }
  }
  for(const id of ids){
    const input=$('file-'+id),zone=$('slot-'+id);
    $('pick-'+id).onclick=()=>input.click();
    input.onchange=()=>{read(id,input.files[0]);input.value='';};
    $('remove-'+id).onclick=()=>{rev[id]++;slots[id]=null;setError('');update();};
    $('paste-'+id).onclick=()=>{
      pasteTarget=id;
      $('paste-title').textContent='粘贴谱线 '+id.toUpperCase();
      $('paste-error').hidden=true;
      $('paste').showModal();$('raw').focus();
    };
    zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
    zone.ondragleave=()=>zone.classList.remove('over');
    zone.ondrop=e=>{
      e.preventDefault();zone.classList.remove('over');
      if(e.dataTransfer.files.length!==1){setError('请一次向一个区域拖入一份单谱文件。');return;}
      read(id,e.dataTransfer.files[0]);
    };
  }
  window.addEventListener('dragover',e=>e.preventDefault());
  window.addEventListener('drop',e=>e.preventDefault());
  $('paste').onclose=()=>{$('raw').value='';exampleText='';};
  $('cancel').onclick=()=>$('paste').close();
  $('example').onclick=()=>{
    const s=simulation(0);
    exampleText=$('raw').value='energy_eV,intensity\n'+s.x.map((x,i)=>fmt(x,5)+','+s.y[i]).join('\n');
  };
  $('apply').onclick=()=>{
    try{
      if(exampleText&&$('raw').value===exampleText)install(pasteTarget,{...parse(exampleText),format:'模拟'},'模拟 · 混合');
      else receive(pasteTarget,$('raw').value,'粘贴 · '+pasteTarget.toUpperCase());
      if($('paste').open)$('paste').close();
    }catch(e){$('paste-error').textContent=e.message;$('paste-error').hidden=false;}
  };
  $('demo').onclick=demo;
  $('native').onclick=()=>{aligned=false;update();};
  $('align').onclick=()=>{aligned=true;update();};
  $('log').onchange=refresh;
  for(const id of ['baseline','window','auto'])$(id).onchange=update;
  $('radius').onchange=update;
  $('radius').onkeydown=e=>{if(e.key==='Enter')$('radius').blur();};

  function update(){
    $('native').setAttribute('aria-pressed',!aligned);
    $('align').setAttribute('aria-pressed',aligned);
    $('axis-title').textContent=aligned?'相对峰顶 / eV':'能量损失 / eV';
    const mode=$('window').value;
    $('radius-row').hidden=mode==='all';
    $('radius').disabled=$('auto').checked;
    if($('auto').checked)$('radius').value=autoRadius(Object.values(slots));
    radius=+$('radius').value;
    if(!Number.isFinite(radius)||radius<.000001){
      radius=autoRadius(Object.values(slots));$('radius').value=radius;
      UI.toast('半宽须为正数，已采用自动值。');
    }
    const warnings=[];
    const baseline=$('baseline').value;
    results={};
    for(const id of ids){
      const s=slots[id], name=id.toUpperCase();
      $('remove-'+id).disabled=!s;
      $('name-'+id).textContent=s?s.name:'未载入';
      $('name-'+id).title=s?s.name:'';
      $('info-'+id).textContent=s?[s.format,s.x.length+' ch',Number(s.d.toPrecision(5))+' eV/ch'].join(' · '):'拖入单谱或选择文件';
      if(s){
        try{
          const r=analyze(s,{radius,mode,baseline});
          r.shift=aligned?r.peakX:0;
          results[id]=r;
          if(s.assumed)warnings.push(name+' 未标注单位，按 eV 读取。');
          if(s.reversed)warnings.push(name+' 原始能轴递减，已反转为升序。');
          if(r.warnings.length)warnings.push(name+' '+r.warnings.join(' '));
        }catch(e){warnings.push(name+' '+e.message);}
      }
      $(id+'-val').textContent=fmt(results[id]?.fw);
      $('legend-'+id).hidden=!results[id];
    }
    const a=results.a,b=results.b;
    const valid=Object.values(results);
    const diff=Number.isFinite(a?.fw)&&Number.isFinite(b?.fw)?b.fw-a.fw:null;
    $('difference').textContent=sign(diff);
    const mixed=slots.a&&slots.b&&slots.a.model!==slots.b.model;
    if(mixed)warnings.unshift('当前将模拟与导入谱对照。比较调焦前后时，请载入同一采集条件的两条实谱。');
    if(a&&b&&Math.abs(slots.a.d-slots.b.d)>Math.min(slots.a.d,slots.b.d)*.001)
      warnings.push('两谱色散不同，请先核对采样影响。');
    if(a&&b&&Math.abs((a.x.at(-1)-a.x[0])-(b.x.at(-1)-b.x[0]))>2*Math.max(slots.a.d,slots.b.d))
      warnings.push('两谱实际覆盖的能量宽度不同，请谨慎比较质心和 90% 宽度。');
    $('quality').hidden=!warnings.length;
    $('quality').replaceChildren(...warnings.map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));
    $('summary').className=warnings.length?'warning':'hint';
    if(warnings.length)$('summary').textContent=warnings[0]+(warnings.length>1?' 另有 '+(warnings.length-1)+' 条提示，见读数下方。':'');
    else if(diff!==null){
      const delta=diff/a.fw*100;
      const note=slots.a.model&&slots.b.model?'模拟对照。':'';
      $('summary').textContent=note+(Math.abs(delta)<.05?'两谱半高宽接近。':
        'B 比 A '+(diff<0?'窄':'宽')+' '+fmt(Math.abs(delta),1)+'%。')+'90% 宽度变化 '+sign(b.w90-a.w90)+' eV。';
    }else $('summary').textContent=valid.length?'拖动游标查看强度。加载第二条谱后可比较差值。':'支持本地文件或粘贴两列数据。';
    $('empty').hidden=!!valid.length;
    $('trace').hidden=!valid.length;
    $('export').disabled=!valid.length;
    $('results').replaceChildren();
    for(const [key,title,precision] of [['fw','半高宽',3],['channels','半高宽 / ch',2],['w90','90% 宽度',3],
      ['peakX','峰顶通道能量',3],['mean','质心',3],['l','左半高交点',3],['r','右半高交点',3]]){
      const tr=document.createElement('tr');
      const th=document.createElement('th');
      th.scope='row';th.textContent=title;tr.append(th);
      const left=a?.[key],right=b?.[key];
      const delta=Number.isFinite(left)&&Number.isFinite(right)?right-left:null;
      for(const value of [fmt(left,precision),fmt(right,precision),sign(delta,precision)]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      $('results').append(tr);
    }
    if(valid.length){
      lo=Math.min(...valid.map(z=>z.x[0]-z.shift));
      hi=Math.max(...valid.map(z=>z.x.at(-1)-z.shift));
      cursor=valid[0].peakX-valid[0].shift;
    }
    refresh();
  }

  function draw(){
    const series=[];
    for(const id of ids){
      const r=results[id];
      if(!r){$('cursor-'+id).textContent='';continue;}
      series.push({
        n:r.n,x:i=>r.x[i]-r.shift,y:i=>r.y[i],sample:e=>interpolate(r,e+r.shift),
        color:id==='a'?colors.blue:colors.orange,dash:id==='a'?[]:[7,4],
        fill:id==='a'?'#3369aa12':null,points:true
      });
      const value=interpolate(r,cursor+r.shift);
      $('cursor-'+id).textContent=id.toUpperCase()+' '+fmt(value);
    }
    if(!series.length){$('cursor-e').textContent='';axis=null;return;}
    const canvas=$('trace');
    axis=UI.plot(canvas,series,{lo,hi,log:$('log').checked,cursor});
    const g=canvas.getContext('2d');
    for(const id of ids){
      const r=results[id];
      if(!r||!Number.isFinite(r.fw))continue;
      const color=id==='a'?colors.blue:colors.orange;
      const x1=axis.X(r.l-r.shift),x2=axis.X(r.r-r.shift),y=axis.Y(.5);
      UI.line(g,x1,y,x2,y,color,1.3,id==='b'?[4,3]:[]);
      for(const x of [x1,x2])UI.dot(g,x,y,color,3.8);
    }
    $('cursor-e').textContent=sign(cursor)+' eV';
    canvas.setAttribute('aria-valuemin',lo);
    canvas.setAttribute('aria-valuemax',hi);
    canvas.setAttribute('aria-valuenow',cursor);
    canvas.setAttribute('aria-valuetext',[$('cursor-e').textContent,$('cursor-a').textContent,$('cursor-b').textContent].join(' '));
  }
  UI.drag($('trace'),({x})=>{if(axis){cursor=axis.E(x);refresh();}});
  $('trace').onkeydown=e=>{
    if(!axis||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const step=Math.min(...ids.filter(id=>results[id]).map(id=>slots[id].d));
    e.preventDefault();
    cursor=e.key==='Home'?lo:e.key==='End'?hi:clamp(cursor+(e.key==='ArrowRight'?1:-1)*step,lo,hi);
    refresh();
  };
  function saveCSV(){
    const rows=[['spectrum','type','energy_eV','raw','in_window','signed_corrected','normalized',
      'window_mode','radius_eV','window_low_eV','window_high_eV','baseline','baseline_intercept','baseline_slope',
      'peak_channel_eV','FWHM_eV','left_half_eV','right_half_eV','W90_eV','centroid_eV','eV_per_ch','source_unit','unit_assumed','warnings']];
    for(const id of ids){
      const s=slots[id],r=results[id];
      if(!r)continue;
      const mode=$('window').value;
      const info=[mode,mode==='all'?null:radius,r.x[0],r.x.at(-1),$('baseline').value,r.offset,r.slope,
        r.peakX,r.fw,r.l,r.r,r.w90,r.mean,s.d,s.unit,+s.assumed,r.warnings.join(' ')];
      s.x.forEach((x,i)=>{
        const k=i-r.i0;
        rows.push([id.toUpperCase(),s.model?'simulation':'import',x,s.y[i],+(k>=0&&k<r.n),r.signed[k],r.y[k],...info]);
      });
    }
    UI.download('ZLP-compare.csv',rows);
  }
  new ResizeObserver(refresh).observe(document.querySelector('.canvas-box'));
  window.addEventListener('resize',refresh);
  demo();
})();
