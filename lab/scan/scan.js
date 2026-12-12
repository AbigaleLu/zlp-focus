'use strict';
(() => {
  const { $,fmt,sign,colors,clamp }=UI;
  const { N,keys }=ScanGrid;
  const names=['FX','FY','SX','SY'];
  const labels={fw:'FWHM',w90:'90% 宽度',rms:'几何 σ'};
  const state=UI.settings();
  const presets=Array.from(document.querySelectorAll('#choices button'));
  const toggles=Array.from(document.querySelectorAll('#objectives button'));
  let pair=[0,1], metric='fw', fine=false, plan, points=[], ranges=null;
  let start=ZLP.sim(state), history=[state.c.slice()], index=0, worker=null, job=0, field=null;
  const refresh=UI.schedule(render);
  UI.shell('scan',exportCSV);
  UI.instruments(state,()=>pin(true));

  function locked(){
    return names.map((_,i)=>i).filter(i=>!pair.includes(i));
  }
  function inPlane(c){
    return locked().every(i=>plan.s.c[i]===c[i]);
  }
  function inWindow(c){
    return inPlane(c) && c[pair[0]]>=plan.x[0] && c[pair[0]]<=plan.x[N-1] &&
      c[pair[1]]>=plan.y[0] && c[pair[1]]<=plan.y[N-1];
  }
  function selectMetric(k) {
    metric=k;
    toggles.forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===k));
    presets.forEach(b=>b.classList.toggle('active',b.dataset.k===k));
    refresh();
  }
  function move(x,y) {
    state.c[pair[0]]=Math.round(clamp(x,plan.x[0],plan.x[N-1])*100)/100;
    state.c[pair[1]]=Math.round(clamp(y,plan.y[0],plan.y[N-1])*100)/100;
    refresh();
  }
  function commit(){
    if(state.c.some((x,i)=>history[index][i]!==x)){
      history.length=index+1;
      history.push(state.c.slice());index++;
    }
    refresh();
  }
  function restore(i) {
    index=clamp(i,0,history.length-1);
    state.c=history[index].slice();
    if(!inWindow(state.c))launch();
    refresh();
  }
  function pin(recalculate=false){
    start=ZLP.sim(state);
    history=[state.c.slice()];index=0;
    if(recalculate)launch();
    else if(ranges)finish();
    refresh();
  }
  function finish() {
    const origin=pair.map(i=>history[0][i]);
    ranges=Object.fromEntries(keys.map(k=>[k,ScanGrid.range(points,k,origin)]));
    for(const button of presets) {
      const k=button.dataset.k, best=ranges[k].best;
      button.disabled=false;
      button.querySelector('b').textContent=fmt(best[k])+' eV';
      button.querySelector('small').textContent=names[pair[0]]+' '+sign(best.x,2)+'　'+names[pair[1]]+' '+sign(best.y,2);
      button.title='移到当前网格的'+labels[k]+'最小点';
    }
    $('loading').hidden=true;
    $('export').disabled=false;
    refresh();
  }
  function launch(){
    const token=++job;
    worker?.terminate(); worker=null;
    plan=ScanGrid.plan(state,pair,fine);
    points=[];ranges=null;
    $('loading').hidden=false;
    $('progress').value=0;
    $('export').disabled=true;
    $('wide').setAttribute('aria-pressed',!fine);
    $('fine').setAttribute('aria-pressed',fine);
    $('minimum').textContent='小';
    $('midpoint').textContent='';
    $('maximum').textContent='大';
    $('insight').textContent='正在按原模型逐点计算。蓝色越深，所选指标的数值越小。';
    $('fixed').textContent='固定 '+locked().map(i=>names[i]+' '+sign(state.c[i],2)).join('，');
    presets.forEach(button=>{
      button.disabled=true;
      button.querySelector('b').textContent='计算中';
      button.querySelector('small').textContent='';
    });
    function accept(row){
      if(token!==job)return;
      points.push(...row);
      $('progress').value=points.length/N;
      if(points.length===N*N){
        worker?.terminate();worker=null;
        finish();
      }
    }
    // The local file protocol may disallow Worker. Keep the offline version interactive.
    function fallback(){
      if(token!==job)return;
      worker?.terminate();worker=null;points=[];
      let j=0;
      function next(){
        if(token!==job)return;
        accept(ScanGrid.row(plan,j));
        if(++j<N)setTimeout(next,0);
      }
      setTimeout(next,0);
    }
    if(location.protocol==='file:'||!window.Worker)fallback();
    else try{
      worker=new Worker('./worker.js');
      worker.onmessage=e=>accept(e.data);
      worker.onerror=e=>{e.preventDefault();fallback();};
      worker.postMessage(plan);
    }catch{fallback();}
    buildSliders();
    refresh();
  }
  function buildSliders(){
    $('sliders').replaceChildren();
    pair.forEach((i,j)=>{
      const axis=j===0?plan.x:plan.y;
      const label=document.createElement('label');
      label.textContent=names[i];
      const input=document.createElement('input');
      input.type='range';input.min=axis[0];input.max=axis[N-1];input.step=.01;
      input.value=state.c[i];input.id='control'+i;
      input.setAttribute('aria-label',names[i]+' 微调');
      const output=document.createElement('output');
      output.id='num'+i;
      input.oninput=()=>{state.c[i]=+input.value;refresh();};
      input.onchange=commit;
      label.append(input,output);
      $('sliders').append(label);
    });
  }

  // The interpolation is only for the color field. Readouts always call ZLP.sim directly.
  const stops=[[22,65,123],[51,120,164],[116,179,187],[201,222,201],[252,228,171],[232,154,99]];
  function color(frac){
    const t=clamp(frac,0,1)*(stops.length-1);
    const i=Math.min(stops.length-2,Math.floor(t));
    return 'rgb('+stops[i].map((v,j)=>Math.round(v+(stops[i+1][j]-v)*(t-i))).join(',')+')';
  }
  function drawField(){
    const {g,w,h}=UI.paint($('surface'));
    const L=52,R=w-24,T=19,B=h-34,W=R-L,H=B-T;
    const rx=plan.x[N-1]-plan.x[0], ry=plan.y[N-1]-plan.y[0];
    const X=x=>L+(x-plan.x[0])*W/rx,Y=y=>B-(y-plan.y[0])*H/ry;
    field={x:px=>plan.x[clamp(Math.round((px-L)*(N-1)/W),0,N-1)],
           y:py=>plan.y[clamp(Math.round((B-py)*(N-1)/H),0,N-1)]};
    if(!ranges)return;
    const range=ranges[metric];
    const img=document.createElement('canvas');
    img.width=img.height=N;
    const ctx=img.getContext('2d');
    points.forEach((p,k)=>{
      ctx.fillStyle=color(Math.sqrt((p[metric]-range.min)/(range.max-range.min||1)));
      ctx.fillRect(k%N,N-1-Math.floor(k/N),1,1);
    });
    g.save();
    g.beginPath();g.roundRect(L,T,W,H,9);g.clip();
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='low';
    g.drawImage(img,L-W/40,T-H/40,W*1.05,H*1.05);
    for(let i=0;i<N;i++)for(let j=0;j<N;j++)
      UI.dot(g,X(plan.x[i]),Y(plan.y[j]),'#ffffff80',1,'',0);
    for(const i of [5,10,15]){
      UI.line(g,X(plan.x[i]),T,X(plan.x[i]),B,'#ffffff50',1);
      UI.line(g,L,Y(plan.y[i]),R,Y(plan.y[i]),'#ffffff50',1);
    }
    let prev=null;
    for(let k=0;k<=index;k++){
      const c=history[k];
      if(!inWindow(c)){prev=null;continue;}
      const px=X(c[pair[0]]),py=Y(c[pair[1]]);
      if(prev){
        UI.line(g,...prev,px,py,'#25323ccc',2.2);
        UI.line(g,...prev,px,py,'#fffdf5',1,[4,3]);
      }
      UI.dot(g,px,py,k?'#334555':colors.orange,k?2.8:5.5);
      prev=[px,py];
    }
    g.restore();
    for(const i of [0,5,10,15,20]){
      const decimals=fine?2:1;
      UI.label(g,sign(plan.x[i],decimals),X(plan.x[i]),B+22,'#63625f','center',11);
      UI.label(g,sign(plan.y[i],decimals),L-14,Y(plan.y[i]),'#63625f','right',11);
    }
    UI.label(g,names[pair[0]],4,B+22,colors.ink,'left',13,650);
    UI.label(g,names[pair[1]],4,7,colors.ink,'left',12,650);
    const {best}=range;
    const bx=X(best.x),by=Y(best.y);
    UI.dot(g,bx,by,'transparent',10,'#24394d',4);
    UI.dot(g,bx,by,'transparent',10,'#fffdf7',2);
    const x=X(state.c[pair[0]]),y=Y(state.c[pair[1]]);
    UI.line(g,L,y,R,y,'#142d4b8c',1,[3,3]);
    UI.line(g,x,T,x,B,'#142d4b8c',1,[3,3]);
    UI.dot(g,x,y,colors.blue,6,'#fff',2.5);
    $('minimum').textContent=fmt(range.min)+' eV';
    $('maximum').textContent=fmt(range.max)+' eV';
    $('midpoint').textContent=fmt(range.min+.25*(range.max-range.min));
    const scale=UI.paint($('scale'));
    for(let i=0;i<scale.w;i++){
      scale.g.fillStyle=color(i/(scale.w-1));
      scale.g.fillRect(i,0,1.1,scale.h);
    }
  }
  function render(){
    const r=ZLP.sim(state);
    drawField();
    UI.syncLink('slices',state);
    pair.forEach(i=>{
      $('num'+i).textContent=sign(state.c[i],2);
      $('control'+i).value=state.c[i];
    });
    for(const key of keys){
      $(key).textContent=fmt(r[key]);
      $(key).classList.toggle('blue',key===metric);
      const delta=r[key]-start[key];
      const el=$('delta-'+key);
      el.textContent='Δ '+sign(delta);
      el.className=Math.abs(delta)<.0005?'':delta<0?'decrease':'increase';
    }
    $('step').textContent='第 '+index+' 步 / '+(history.length-1);
    $('undo').disabled=index===0;
    $('redo').disabled=index===history.length-1;
    $('home').disabled=index===0;
    const extent=Math.max(1.6,Math.ceil(Math.max(-r.min,r.max,-start.min,start.max)*1.1/.4)*.4);
    UI.beam($('beam'),r,extent);
    $('zoom').textContent='二维 ZLP · ±'+fmt(extent,1)+' eV';
    UI.plot($('trace'),[UI.toTrace(start,{color:colors.orange,dash:[5,4]}),UI.toTrace(r,{fill:'#2b67ab14'})],
      {lo:-extent,hi:extent,half:[r.l,r.r],log:$('log').checked,
        ticks:($('trace').clientWidth<300?[-1,0,1]:[-1,-.5,0,.5,1]).map(f=>[f*extent,sign(f*extent,1)])});
    if(ranges){
      const fw=ranges.fw.best, w90=ranges.w90.best;
      const diff=fw.w90-w90.w90;
      const label=ranges[metric].ties>1?'有 '+ranges[metric].ties+' 个并列最小点，空心圈标出其中一个。':'空心圈是网格最小点。';
      const text=diff>.001?'在 FWHM 最小点，90% 宽度比自身最小值多 '+fmt(diff)+' eV。':'在当前网格中，两种宽度可在同一点附近取得最小值。';
      $('insight').textContent=label+text+'点击地图或拖动蓝点试调。';
    }
    const warnings=[];
    if(Math.min(start.fw,r.fw)/state.d<3)warnings.push('峰宽不足 3 个通道。粗采样可能改变最小点排序，建议减小色散复核。');
    if(r.tail||start.tail) warnings.push('有分离的高峰，FWHM 只量主峰。');
    if(ranges && ranges[metric].best.tail)warnings.push('所选最小点存在分离高峰，注意比较拖尾。');
    $('warning').textContent=warnings.join(' ');
    $('warning').hidden=!warnings.length;
  }
  function exportCSV(){
    if(!ranges)return;
    const rows=[['kind','index','x_axis','y_axis','FX','FY','SX','SY','eV_per_ch','aperture_mm','FWHM_eV','W90_eV','geometric_sigma_eV','separated_peak']];
    const add=(kind,i,c,r)=>rows.push([kind,i,...pair.map(k=>names[k]),...c.slice(0,4),state.d,state.D,r.fw,r.w90,r.rms,+r.tail]);
    points.forEach((p,i)=>{
      const c=plan.s.c.slice();c[plan.i]=p.x;c[plan.j]=p.y;
      add('grid',i,c,p);
    });
    history.slice(0,index+1).forEach((c,i)=>add('path',i,c,ZLP.sim({...state,c})));
    UI.download('ZLP-scan-'+pair.map(i=>names[i]).join('-')+'.csv',rows);
  }
  UI.drag($('surface'),({x,y})=>{if(ranges&&field)move(field.x(x),field.y(y));},commit,()=>restore(index));
  $('surface').onkeydown=e=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.key];
    if(!d)return;
    e.preventDefault();
    const jump=e.shiftKey?.01:fine?.02:.1;
    move(state.c[pair[0]]+jump*d[0],state.c[pair[1]]+jump*d[1]);commit();
  };
  presets.forEach(btn=>btn.onclick=()=>{
    if(!ranges)return;
    selectMetric(btn.dataset.k);
    const best=ranges[metric].best;
    move(best.x,best.y);commit();
  });
  toggles.forEach(btn=>btn.onclick=()=>selectMetric(btn.dataset.k));
  $('undo').onclick=()=>restore(index-1);
  $('redo').onclick=()=>restore(index+1);
  $('home').onclick=()=>restore(0);
  $('pin').onclick=()=>{pin();UI.toast('已更新起点，后续变化将与此点比较。');};
  $('reset').onclick=()=>{
    Object.assign(state,ZLP.makeState());
    $('d').value=state.d;$('D').value=state.D;
    $('pair').value='01';pair=[0,1];fine=false;selectMetric('fw');
    pin(true);
  };
  $('pair').onchange=()=>{
    pair=$('pair').value.split('').map(Number);launch();
  };
  $('wide').onclick=()=>{fine=false;launch();};
  $('fine').onclick=()=>{fine=true;launch();};
  $('log').onchange=refresh;
  new ResizeObserver(refresh).observe($('surface'));
  window.addEventListener('resize',refresh);
  selectMetric('fw');
  launch();
})();
