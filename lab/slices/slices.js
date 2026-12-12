'use strict';
(() => {
  const { $,fmt,sign,clamp,colors }=UI;
  const { analyze,section }=SliceAnalysis;
  const state=UI.settings();
  const presets=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>i===j?.7:0));
  presets.push(ZLP.makeState().c.slice(0,4));
  if(!new URLSearchParams(location.hash.slice(1)).has('c')) state.c.splice(0,4,...presets[1]);
  let center=32, r, a, band, mirror, extent=1.6;
  let cacheKey='';
  UI.shell('slices',exportCSV);
  const refresh=UI.schedule(render);
  UI.instruments(state,refresh);
  function compute() {
    const key=[state.d,state.D,...state.c].join(',');
    if(key!==cacheKey){
      r=ZLP.sim(state);
      a=analyze(r);
      cacheKey=key;
      extent=Math.max(1.6,Math.ceil(Math.max(-r.min,r.max)*1.12/.4)*.4);
      UI.syncLink('scan',state);
    }
    band=section(r,a,center,+$('rows').value);
    center=band.center;
    mirror=section(r,a,r.h-center,+$('rows').value);
  }
  function position(id){
    return {top:r.h/4,middle:r.h/2,bottom:3*r.h/4}[id];
  }
  const positionButtons=document.querySelectorAll('#positions button');
  positionButtons.forEach(b=>b.onclick=()=>{ center=position(b.dataset.pos);refresh(); });
  const caseButtons=document.querySelectorAll('#cases button');
  caseButtons.forEach(b=>b.onclick=()=>{ state.c.splice(0,4,...presets[b.dataset.case]);refresh(); });
  $('reset').onclick=()=>{state.c.fill(0);refresh();};
  for (const id of ['rows','mirror','ridge']) $(id).oninput=refresh;
  UI.drag($('beam'),({y})=>{center=y*r.h/$('beam').clientHeight;refresh();});
  $('beam').onkeydown=e=>{
    const jump={ArrowUp:-1,ArrowDown:1,PageUp:-10,PageDown:10,Home:-r.h,End:r.h}[e.key];
    if(!jump)return;
    e.preventDefault();
    center+=jump;
    refresh();
  };
  function detector(){
    const canvas=$('beam');
    const {w,h,g}=UI.beam(canvas,r,extent);
    const y=row=>row*h/r.h, x=energy=>w*(.5+energy/(2*extent));
    if($('ridge').checked){
      g.beginPath();
      for(let j=a.start;j<a.stop;j++){
        const px=x(a.rows[j].mean), py=y(j+.5);
        if(j===a.start)g.moveTo(px,py);else g.lineTo(px,py);
      }
      g.strokeStyle='#352000a1';g.lineWidth=3.5;g.stroke();
      g.strokeStyle='#ffcb6c';g.lineWidth=1.75;g.stroke();
    }
    function overlay(z,c,dashed){
      const top=y(z.top), end=y(z.bottom);
      g.fillStyle=c+'30';
      g.fillRect(0,top,w,end-top);
      for(const row of [top,end])UI.line(g,0,row,w,row,c,1.6,dashed?[5,4]:[]);
    }
    if($('mirror').checked && mirror.top!==band.top)overlay(mirror,'#ffb366',true);
    overlay(band,'#6abfff',false);
    UI.dot(g,x(band.mean),y(band.center),colors.blue,4.2,'#fff',1.8);
    const right=band.mean < -extent*.3;
    UI.label(g,'拖动选区',right?w-11:11,y(band.center),'#dbf2ff',right?'right':'left',12,600);
    const ticks=[-1,-.5,0,.5,1].map(t=>t?sign(t*extent,1):'0 eV');
    $('axis').replaceChildren(...ticks.map(t=>{const el=document.createElement('span');el.textContent=t;return el;}));
    canvas.setAttribute('aria-valuemin',a.start+1);
    canvas.setAttribute('aria-valuemax',a.stop-(band.bottom-band.top)+1);
    canvas.setAttribute('aria-valuenow',r.h-band.bottom+1);
    canvas.setAttribute('aria-valuetext','自上向下第 '+(band.top+1)+' 到 '+band.bottom+' 行');
  }
  function render(){
    compute();
    detector();
    positionButtons.forEach(b=>b.setAttribute('aria-pressed',center===position(b.dataset.pos)));
    caseButtons.forEach(b=>b.setAttribute('aria-pressed',presets[b.dataset.case].every((v,i)=>v===state.c[i])));
    const showMirror=$('mirror').checked;
    $('local').textContent=fmt(band.fw);
    $('full').textContent=fmt(r.fw);
    $('center').textContent=sign(band.mean);
    $('count').textContent=$('rows').value+' 行';
    $('share').textContent='第 '+(band.top+1)+'–'+band.bottom+' 行 · 信号 '+fmt(band.share*100,1)+'%';
    const curves=[UI.toTrace(r,{color:colors.grey,dash:[6,5],weight:2})];
    if(showMirror)curves.push(UI.toTrace(mirror,{color:colors.orange,weight:2.2}));
    curves.push(UI.toTrace(band,{color:colors.blue,fill:'#4284cf17',points:true}));
    UI.plot($('trace'),curves,{lo:-extent,hi:extent,half:[band.l,band.r],
      ticks:[-1,-.5,0,.5,1].map(f=>[f*extent,sign(f*extent,1)])});
    const percent=clamp(Math.round(a.between/a.total*1000)/10,0,100);
    $('between').style.width=percent+'%';
    $('inter').textContent='行间质心差 '+fmt(percent,1)+'%';
    $('intra').textContent='行内展宽 '+fmt(100-percent,1)+'%';
    $('sigma').textContent='σ = '+fmt(Math.sqrt(a.total))+' eV';
    const preset=presets.findIndex(v=>v.every((x,i)=>x===state.c[i]));
    const messages=[
      '切换到 FY 倾斜。全高谱几乎不变，但每行的峰形不同。',
      '上下拖动蓝色选区，看局部窄峰如何叠成宽峰。再试 FX 展宽。',
      '比较上部和下部的质心，再移到中部，观察亮带弯向哪侧。',
      '从中部移向两端，留意质心近乎不动时，局部峰宽如何变化。',
      '先减小 FY，再减小 SX，观察行间质心差与拖尾的变化。'
    ];
    $('hint').textContent=messages[preset] || (r.rms<1e-8 ?
      '几何残差已归零。源能宽、相机模糊和通道采样仍会展宽谱峰。' :
      percent>50?'行间质心差占主导。打开对称区，比较两条局部谱的峰位。':
        '行内展宽占主导。改变选区高度，比较局部与全高的半高宽。');
    $('observation').textContent=showMirror?
      '对称区质心 '+sign(mirror.mean)+' eV，选区减对称区为 '+sign(band.mean-mirror.mean)+' eV。':
      '条形图按强度加权分解全谱方差，与选区位置无关。';
    const warnings=[];
    if(Math.min(band.fw,r.fw,showMirror?mirror.fw:Infinity)/state.d<3)warnings.push('峰宽不足 3 个通道，半高宽对采样敏感。可减小色散再比较。');
    if(r.tail||band.tail||(showMirror&&mirror.tail))warnings.push('存在分离的高峰，FWHM 只量主峰。');
    $('warn').hidden=!warnings.length;
    $('warn').textContent=warnings.join(' ');
    dials.forEach(d=>d());
  }

  // Use the original texture and rotation calibration, including the zero mark.
  const dials=state.c.slice(0,4).map((_,i)=>{
    const name=ZLP.modes[i][0], color=i<2?colors.blue:colors.green;
    const div=document.createElement('div');
    div.className='dial';
    div.innerHTML='<canvas tabindex="0" role="slider" aria-orientation="vertical" aria-label="'+name+
      ' 旋钮" aria-valuemin="-1" aria-valuemax="1"></canvas><label for="number'+i+'">'+name+
      '</label><input id="number'+i+'" type="number" step="0.01" min="-1" max="1" aria-label="'+name+' 数值">';
    $('dials').append(div);
    const canvas=div.querySelector('canvas'), input=div.querySelector('input');
    const set=v=>{state.c[i]=Math.round(clamp(v,-1,1)*100)/100;refresh();};
    let from=null;
    UI.drag(canvas,({x,y},start,e)=>{
      if(start){from={x,y,v:state.c[i]};return;}
      set(from.v+((x-from.x)+(from.y-y))/(e.shiftKey?600:110));
    });
    canvas.ondblclick=()=>set(0);
    canvas.onkeydown=e=>{
      const delta={ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,ArrowRight:1,PageUp:5,PageDown:-5}[e.key];
      if(!delta && !['0','Home','End'].includes(e.key))return;
      e.preventDefault();
      set(delta?state.c[i]+delta*(e.shiftKey?.01:.05):e.key==='Home'?-1:e.key==='End'?1:0);
    };
    input.onchange=()=>{
      if(Number.isFinite(input.valueAsNumber))set(input.valueAsNumber);
      input.value=fmt(state.c[i],2);
    };
    input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
    input.onblur=()=>input.value=fmt(state.c[i],2);
    return ()=>{
      const v=state.c[i];
      if(document.activeElement!==input)input.value=fmt(v,2);
      canvas.setAttribute('aria-valuenow',v);
      if(!UI.sprite.naturalWidth)return;
      const {g,w,h}=UI.paint(canvas);
      g.scale(w/166,h/166);g.translate(83,89);
      const base=-Math.PI*.5,spread=Math.PI*.778,target=v*spread;
      function arc(radius,from,to,c,width){
        g.beginPath();g.arc(0,0,radius,base+from,base+to,to<from);
        g.lineWidth=width;g.strokeStyle=c;g.stroke();
      }
      arc(76,-spread,-.115,'#d7d2ca',2.45);arc(76,.115,spread,'#d7d2ca',2.45);
      if(v)arc(76,0,target,color,3.8);
      UI.line(g,0,-88,0,-76,'#59534d',2);
      g.save();
      g.beginPath();g.arc(0,0,61.6,0,Math.PI*2);g.clip();
      g.rotate(target-(i<2?.409:.976));
      g.drawImage(UI.sprite,i<2?1:126.5,.5,124,124,-62,-62,124,124);
      g.restore();
    };
  });
  function exportCSV(){
    compute();
    const rows=[['energy_eV','roi_au','full_au','mirror_au','roi_first_row','roi_last_row',
      'FX','FY','SX','SY','eV_per_ch','aperture_mm','within_eV2','between_eV2',
      'roi_FWHM_eV','full_FWHM_eV','roi_centroid_eV','mirror_centroid_eV']];
    for(let i=0;i<r.w;i++)rows.push([+fmt((i-r.mid)*r.d,6),band.line[i],r.line[i],mirror.line[i],
      band.top+1,band.bottom,...state.c.slice(0,4),state.d,state.D,a.within,a.between,
      band.fw,r.fw,band.mean,mirror.mean]);
    UI.download('ZLP-slices.csv',rows);
  }
  UI.sprite.addEventListener('load',refresh);
  new ResizeObserver(refresh).observe($('beam'));
  window.addEventListener('resize',refresh);
  render();
})();
