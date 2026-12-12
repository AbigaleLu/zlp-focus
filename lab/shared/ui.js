'use strict';
const UI = (() => {
  const $ = id => document.getElementById(id);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(x, lo));
  const fmt = (x, digits = 3) => Number.isFinite(x) ? (Math.abs(x) < .5 * 10**-digits ? 0 : x).toFixed(digits) : '—';
  const sign = (x, digits = 3) => (x >= .5 * 10**-digits ? '+' : '') + fmt(x, digits);
  const colors = {blue:'#245fa1', orange:'#b75d20', ink:'#282622', grey:'#767570', green:'#52773e'};
  const variants = {slices:'分区读谱', scan:'双轴扫描', spectra:'实谱对照'};
  const sprite = new Image();
  sprite.src = '../shared/controls.png';
  let hideTimer;
  function toast(message) {
    $('notice').textContent = message;
    $('notice').hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { $('notice').hidden = true; }, 3200);
  }
  function shell(page, onExport) {
    const home = '../../index.html';
    const top = document.querySelector('.mast');
    const links = Object.entries(variants).map(([id,title]) =>
      '<a id="lab-' + id + '" href="../' + id + '/index.html"' +
      (page === id ? ' aria-current="page"' : '') + '>' + title + '</a>').join('');
    top.innerHTML =
      '<a class="brand" target="_blank" rel="noopener" href="'+home+'" title="打开原版模拟器">' +
      '<canvas aria-hidden="true" id="mark" width="80" height="42"></canvas>ZLP Focus</a>' +
      '<nav aria-label="实验工作区">' + links + '</nav>' +
      '<div class="actions"><a target="_blank" rel="noopener" href="'+home+'">原版</a>' +
      '<button class="quiet" id="guide">说明</button><button class="primary" id="export">导出 CSV</button></div>';
    const path = id => (location.hostname==='localhost'||location.hostname==='127.0.0.1')
      ? '../'+id+'/' : 'https://abigalelu.github.io/zlp-focus/lab/'+id+'/';
    for (const id of Object.keys(variants)) {
      const link = $('lab-'+id);
      if (id === page) link.removeAttribute('href');
      else link.href = path(id);
    }
    const logo = () => $('mark').getContext('2d').drawImage(sprite,504,0,80,42,0,0,80,42);
    if (sprite.naturalWidth) logo(); else sprite.addEventListener('load',logo,{once:true});
    $('guide').onclick = () => $('help').showModal();
    $('close').onclick = () => $('help').close();
    $('export').onclick = onExport;
    const footer = document.querySelector('.foot');
    const branch = document.createElement('a');
    branch.href = 'https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-' + page + '/lab/' + page;
    branch.target = '_blank';
    branch.rel = 'noopener';
    branch.textContent = 'GitHub · ' + variants[page];
    footer.append(branch);
    const status = document.createElement('div');
    status.className = 'live';
    status.id = 'notice';
    status.setAttribute('role','status');
    status.hidden = true;
    document.body.append(status);
  }

  // Only low-order synthetic settings can travel between the two simulators.
  // Never send file names, spectrum data or arbitrary URL fragments.
  const dispersions = [.01,.025,.05,.1,.25];
  const apertures = [1,2.5,5];
  function settings() {
    const params = new URLSearchParams(location.hash.slice(1));
    const s = ZLP.makeState();
    const raw = params.get('c')?.split(',') ?? [];
    if (raw.length === 4 && raw.every(x => /^-?(?:0(?:[.]\d{1,2})?|1(?:[.]00?)?)$/.test(x)))
      s.c.splice(0,4,...raw.map(Number));
    if (dispersions.includes(+params.get('d'))) s.d = +params.get('d');
    if (apertures.includes(+params.get('D'))) s.D = +params.get('D');
    return s;
  }
  function syncLink(to,s) {
    const link = $('lab-'+to);
    link.hash = 'c='+s.c.slice(0,4).join(',')+'&d='+s.d+'&D='+s.D;
  }
  function instruments(s,onChange) {
    for (const [id,values,unit] of [['d',dispersions,' eV/ch'],['D',apertures,' mm']]) {
      $(id).replaceChildren(...values.map(v => new Option((id==='d'?fmt(v):v)+unit,v)));
      $(id).value=s[id];
      $(id).onchange = () => { s[id] = +$(id).value; onChange(); };
    }
  }
  function download(name,rows) {
    const encode = v => {
      if (v == null || typeof v==='number'&&!Number.isFinite(v)) return '';
      return typeof v==='string' && /[,"\r\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : String(v);
    };
    const csv=rows.map(r=>r.map(encode).join(',')).join('\r\n')+'\r\n';
    const blob=new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const dialog=document.createElement('dialog');
    dialog.className='exporter';
    dialog.setAttribute('aria-labelledby','csv-title');
    dialog.innerHTML='<div class="title-row"><h2 id="csv-title">导出 CSV</h2><button>关闭</button></div>'+
      '<div class="prose stack"><strong></strong><span class="small"></span>'+
      '<textarea aria-label="CSV 数据" rows="8" wrap="off" readonly spellcheck="false"></textarea>'+
      '<div class="row"><button id="select-csv">全选文本</button><a class="button primary">下载 CSV</a></div></div>';
    const link=dialog.querySelector('a');
    link.download=name;
    link.href=url;
    dialog.querySelector('strong').textContent=name;
    const small=blob.size<1000000;
    dialog.querySelector('span').textContent=(rows.length-1).toLocaleString('zh-CN')+
      ' 行数据 · '+rows[0].length+' 列 · UTF-8'+(small?'':' · 仅预览前 10 行，下载包含完整数据');
    const area=dialog.querySelector('textarea');
    area.value=small?csv:rows.slice(0,11).map(r=>r.map(encode).join(',')).join('\n');
    const select=dialog.querySelector('#select-csv');
    select.hidden=!small;
    select.onclick=()=>{area.focus();area.select();};
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      dialog.remove();
      setTimeout(()=>URL.revokeObjectURL(url),12000);
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  function paint(canvas) {
    const scale = clamp(window.devicePixelRatio || 1,1,3);
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (canvas.width!==Math.round(w*scale)) canvas.width=Math.round(w*scale);
    if (canvas.height!==Math.round(h*scale)) canvas.height=Math.round(h*scale);
    const g=canvas.getContext('2d');
    g.setTransform(scale,0,0,scale,0,0);
    g.clearRect(0,0,w,h);
    g.lineJoin='round';
    return {g,w,h};
  }
  function label(g,str,x,y,color='#65635d',align='center',size=12,weight=450) {
    g.font=weight+' '+size+'px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif';
    g.textBaseline='middle';
    g.textAlign=align;
    g.fillStyle=color;
    g.fillText(str,x,y);
  }
  function line(g,x1,y1,x2,y2,c='#dedbd4',width=1,dash=[]) {
    g.strokeStyle=c;
    g.lineWidth=width;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(x1,y1);
    g.lineTo(x2,y2);
    g.stroke();
    g.setLineDash([]);
  }
  function dot(g,x,y,c,r=3,stroke='#fff',sw=1.5) {
    g.beginPath(); g.arc(x,y,r,0,2*Math.PI); g.fillStyle=c; g.fill();
    if(sw){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke();}
  }
  function relative(canvas,e) {
    const b=canvas.getBoundingClientRect();
    return {x:e.clientX-b.left,y:e.clientY-b.top};
  }
  function drag(canvas,move,commit=()=>{},cancel=()=>{}) {
    let active=null;
    canvas.addEventListener('pointerdown',e=>{
      if (e.button!==0 || active!==null) return;
      canvas.focus({preventScroll:true});
      active=e.pointerId;
      canvas.setPointerCapture(active);
      move(relative(canvas,e),true,e);
    });
    canvas.addEventListener('pointermove',e=>{
      if (active===e.pointerId) move(relative(canvas,e),false,e);
    });
    canvas.addEventListener('pointerup',e=>{
      if (active===e.pointerId) {active=null;commit(e);}
    });
    canvas.addEventListener('lostpointercapture',e=>{
      if (active===e.pointerId) {active=null;cancel();}
    });
  }
  function beam(canvas,r,extent) {
    const box=paint(canvas);
    const {g,w,h}=box;
    const image=document.createElement('canvas');
    const nx=image.width=Math.min(1050,Math.round(w*1.6));
    const ny=image.height=Math.min(760,Math.round(h*1.6));
    const ctx=image.getContext('2d');
    const frame=ctx.createImageData(nx,ny);
    const bytes=frame.data;
    for (let y=0;y<ny;y++) {
      const j=clamp((y+.5)*r.h/ny-.5,0,r.h-1.00001);
      const row=Math.floor(j), f=j-row;
      for(let x=0;x<nx;x++) {
        const col=Math.round(r.mid+((x+.5)/nx-.5)*2*extent/r.d);
        const i=row*r.w+col;
        const light=col<0||col>=r.w?0:((1-f)*r.pix[i]+f*r.pix[i+r.w])/r.pk;
        const t=Math.pow(clamp(light,0,1),.58);
        const k=4*(y*nx+x);
        bytes[k]=5+250*t; bytes[k+1]=8+247*t; bytes[k+2]=12+243*t; bytes[k+3]=255;
      }
    }
    ctx.putImageData(frame,0,0);
    g.drawImage(image,0,0,w,h);
    for(const f of [.25,.5,.75]) {
      line(g,w*f,0,w*f,7,'#eee9df99');
      line(g,w*f,h-7,w*f,h,'#eee9df99');
    }
    return box;
  }
  function toTrace(r,style={}) {
    return {x:i=>(i-r.mid)*r.d, y:i=>r.line[i]/r.peak, n:r.line.length, ...style};
  }
  function ticks(lo,hi,count) {
    const rough=(hi-lo)/count;
    const power=10**Math.floor(Math.log10(rough));
    const step=[1,2,2.5,5,10].find(v=>v*power>=rough)*power;
    const decimals=clamp(Math.ceil(-Math.log10(step))+((step/power===2.5)?1:0),0,8);
    const values=[];
    for (let k=Math.ceil(lo/step); k<=Math.floor(hi/step)&&values.length<32;k++)
      values.push([k*step, fmt(k*step,decimals)]);
    return values;
  }
  function plot(canvas,series,options) {
    const {g,w,h}=paint(canvas);
    const {lo,hi,log=false,half=null,cursor=null,shading=null}=options;
    const L=log?43:32, R=w-18, T=14, B=h-32;
    const X=x=>L+(x-lo)*(R-L)/(hi-lo);
    const Y=y=>B-(B-T)*(log?(1+Math.log10(Math.max(.001,y))/3):y);
    const E=x=>clamp(lo+(x-L)*(hi-lo)/(R-L),lo,hi);
    const font=w<400?11:12;
    if (shading) {
      const x1=clamp(X(shading[0]),L,R),x2=clamp(X(shading[1]),L,R);
      g.fillStyle='#e7edf678';g.fillRect(x1,T,x2-x1,B-T);
    }
    for (const v of log?[1,.1,.01,.001]:[0,.25,.5,.75,1]) {
      line(g,L,Y(v),R,Y(v),v===0?'#cbc6bc':'#e9e6df',1,v===.5?[4,3]:[]);
      if (log||v%0.5===0) label(g,String(v),L-7,Y(v),'#66645f','right',font);
    }
    const tickList=options.ticks || ticks(lo,hi,Math.max(3,Math.floor((R-L)/61)));
    for(const [x,txt] of tickList) {
      const px=X(x);
      if(px<L-.1||px>R+.1) continue;
      line(g,px,B,px,B+4,'#aaa59e');
      if(Math.abs(x)<1e-10) line(g,px,T,px,B,'#c7c1b6',1,[3,4]);
      label(g,txt,clamp(px,26,w-23),B+18,'#66645f','center',font);
    }
    line(g,L,T,L,B,'#cac5bc');
    g.save();
    g.beginPath(); g.rect(L,T-5,R-L,B-T+5); g.clip();
    for(const s of series) {
      if(!s||!s.n) continue;
      g.beginPath();
      let first=-1,last=-1;
      for(let i=0;i<s.n;i++){
        const x=X(s.x(i));
        if((x<L && i+1<s.n && X(s.x(i+1))<L) || (x>R && i && X(s.x(i-1))>R)) continue;
        if(first<0){g.moveTo(x,Y(s.y(i)));first=i;} else g.lineTo(x,Y(s.y(i)));
        last=i;
      }
      if(first<0)continue;
      g.lineWidth=s.weight||2.2;g.strokeStyle=s.color||colors.blue;
      g.setLineDash(s.dash||[]);g.stroke();g.setLineDash([]);
      if(s.fill){
        g.lineTo(X(s.x(last)),B);g.lineTo(X(s.x(first)),B);g.closePath();
        g.fillStyle=s.fill;g.fill();
      }
      if(s.points && last-first<Math.min(96,(R-L)/5)){
        for(let i=first;i<=last;i++) if(s.y(i)>.004) dot(g,X(s.x(i)),Y(s.y(i)),s.color||colors.blue,1.8,'',0);
      }
    }
    if(half && half.every(Number.isFinite)){
      line(g,X(half[0]),Y(.5),X(half[1]),Y(.5),colors.ink,1.6);
      for(const x of half) dot(g,X(x),Y(.5),colors.ink,3);
    }
    if(Number.isFinite(cursor) && cursor>=lo && cursor<=hi) {
      line(g,X(cursor),T,X(cursor),B,'#4c4842',1.25,[3,3]);
      for(const s of series) {
        const v=s?.sample?.(cursor);
        if(Number.isFinite(v))dot(g,X(cursor),Y(v),s.color,4.2);
      }
    }
    g.restore();
    return {E,X,Y};
  }
  function schedule(fn) {
    let pending=false;
    return () => {
      if(pending)return;
      pending=true;
      requestAnimationFrame(()=>{pending=false;fn();});
    };
  }
  return { $,clamp,fmt,sign,colors,sprite,shell,settings,instruments,syncLink,download,
    paint,label,line,dot,drag,relative,beam,toTrace,plot,schedule,toast };
})();
