'use strict';
function mountPhotoReader({sim,start,modes,loadExample}){
  const P=ZlpProfile,F=ZlpFit,G=ZlpTrials;
  const local=document.getElementById('localZlpExample');
  const dialog=document.createElement('dialog');
  dialog.id='photoReader';
  dialog.setAttribute('aria-labelledby','pr-title');
  const pictureIcon='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><rect x="2.5" y="3" width="19" height="18" rx="4"/><circle cx="8.5" cy="9" r="2"/><path d="m4 18 4-4 3 3 5-6 5 6"/></svg>';
  const labels=['A','B','C','R'];
  const demos=F.names.map((name,i)=>`<option value="${i}">${name} · ${modes[i][1]}</option>`).join('');
  dialog.innerHTML=`
  <div class="pr-top">
    <h2 id="pr-title">实拍判图 <small>试用</small></h2>
    <div class="pr-switch"><button id="pr-read" aria-pressed="true">看形状</button><button id="pr-trials" aria-pressed="false">GMS 对照</button></div>
    <button class="pr-plain" id="pr-close" aria-label="关闭判图">×</button>
  </div>
  <div class="pr-content">
    <div class="pr-mode">
      <div class="pr-switch"><button id="pr-normal" aria-pressed="true">常规调焦</button><button id="pr-defocus" aria-pressed="false">FX 故意离焦</button></div>
      <button id="pr-clear" class="pr-plain">清空本次</button>
    </div>
    <div id="pr-note" role="status" hidden></div>
    <input id="pr-file" hidden type="file" accept="image/jpeg,image/png,image/webp,image/bmp,image/heic,image/heif">
    <section id="pr-first">
      <div id="pr-intro">
        <button class="pr-drop" id="pr-import">
          ${pictureIcon}<strong>导入二维 ZLP</strong><span>点选照片，或拖入、粘贴截图</span>
          <small>黑底亮峰 · 横向为能量 · JPG / PNG / WebP</small>
        </button>
        <div class="pr-start">
          <div><h3>只用这张图，先看什么？</h3>
            <p>比较峰线、上下粗细和两侧的尾巴。故意调开了 FX 时，选择「FX 故意离焦」查看剩余的不对称。</p>
          </div>
          <div class="pr-demo"><select id="pr-demo-mode" aria-label="模拟图类型">${demos}</select><button id="pr-demo">试用模拟图</button></div>
        </div>
      </div>
      <div id="pr-result" hidden>
        <div class="pr-tools">
          <span id="pr-source"></span>
          <div><button id="pr-replace">换图</button><button id="pr-frame">框选</button><button id="pr-auto">自动</button><button id="pr-turn" aria-label="顺时针旋转九十度">转 90°</button></div>
        </div>
        <div class="pr-columns" id="pr-visual">
          <figure class="pr-fig">
            <div class="pr-canvases">
              <canvas id="pr-photo" aria-label="照片中选取的亮带，叠加显示逐行宽度和中心位置"></canvas>
              <canvas id="pr-plot" aria-label="沿谱高变化的横向宽度曲线，照片像素"></canvas>
            </div>
            <figcaption><label><input id="pr-lines" type="checkbox" checked> 20% 边界与中线</label><label id="pr-ruler" hidden><input id="pr-correct" type="checkbox" checked> 按红标校斜</label></figcaption>
            <div id="pr-numbers"></div>
          </figure>
          <div class="pr-right" aria-live="polite">
            <div id="pr-loading" hidden>正在提取亮带…</div>
            <div id="pr-advice" hidden>
              <div id="pr-tag"></div>
              <h3 id="pr-head"></h3>
              <p id="pr-why"></p>
              <p id="pr-action"></p>
              <div id="pr-caution"></div>
              <div class="pr-next"><button id="pr-next" class="pr-primary">做前后对照</button><button id="pr-example">看模拟形状</button></div>
            </div>
          </div>
        </div>
        <details id="pr-cross" class="pr-details">
          <summary>上下对折看尾巴<span id="pr-pair-tag"></span></summary>
          <div class="pr-details-body">
            <div class="pr-traces"><strong id="pr-upper"></strong><strong id="pr-lower"></strong></div>
            <canvas id="pr-section" aria-label="上下两条等距离横截面的归一亮度"></canvas>
            <label class="pr-slide">靠近中心<input id="pr-height" type="range" min="6" max="90" step="2" value="64" aria-label="距中心占半谱高的百分比">靠近两端</label>
            <p id="pr-tails"></p>
            <p>每条线按自己的峰高归一，保留相对位置。图中左右尾长是每行亮度中位位置到 5% 和 95% 分位的距离，单位为原图像素。</p>
          </div>
        </details>
        <details id="pr-score" class="pr-details" hidden>
          <summary>低阶够不够？<span id="pr-score-note"></span></summary>
          <div class="pr-details-body">
            <div id="pr-fit"></div>
            <p>把谱高分成连续六段，每次留一段做检验。数字为留出段亮度分位位置的平均绝对误差，单位是原图像素，越小越好。低阶含 FX、FY、SX、SY。r² 是额外的径向二次项。</p>
            <div class="pr-line"><label>灰度还原指数 <select id="pr-power"><option value="1">1.0</option><option selected value="1.5">1.5</option><option value="2">2.0</option><option value="2.5">2.5</option></select></label><span>改一档，检查排序是否稳定</span></div>
            <div id="pr-nearest"></div>
            <p>只有额外单项让平均误差减少超过 10%，且至少四段改善时，才作为高阶复核线索。还要排除读数太小、截幅或过曝。阈值来自教学测试，尚无本机成功率。</p>
          </div>
        </details>
        <details id="pr-check-model" class="pr-details" hidden>
          <summary>换到另一侧会怎样？<span>±FX 模拟</span></summary>
          <div class="pr-details-body">
            <div class="pr-line">
              <label>保留一项 <select id="pr-extra"></select></label>
              <span>只切换 FX，其他不变</span>
            </div>
            <div class="pr-predictions">
              <figure><canvas id="pr-left-sim"></canvas><figcaption>负 FX · 模拟</figcaption></figure>
              <figure><canvas id="pr-right-sim"></canvas><figcaption>正 FX · 模拟</figcaption></figure>
            </div>
            <p id="pr-expect"></p>
            <p>以上为对称入射的单项叠加示意，仅用于辨认变化。正负号与设备按钮方向没有已知对应。</p>
          </div>
        </details>
      </div>
    </section>
    <section id="pr-second" hidden>
      <div class="pr-fields">
        <label>实际控件 <select id="pr-field" aria-label="实际使用的 GMS 控件"><optgroup label="Focus">${G.focus.map(k=>'<option>'+k+'</option>').join('')}</optgroup><optgroup label="Pre-Slit Lens Setup">${G.fields.map(k=>'<option>'+k+'</option>').join('')}</optgroup></select></label>
        <button id="pr-open-table" class="pr-plain">查看 40 项读数 ↗</button>
      </div>
      <p id="pr-context"></p>
      <div id="pr-shots"></div>
      <label class="pr-check"><input type="checkbox" id="pr-confirm"><span id="pr-check-text"></span></label>
      <div id="pr-outcome" role="status"></div>
      <div id="pr-widths" hidden></div>
      <div class="pr-record">
        <label>色散 <input id="pr-disp" type="text" maxlength="14" placeholder="eV/ch" autocomplete="off"></label>
        <label>光阑 <input id="pr-ap" type="text" maxlength="14" placeholder="mm" autocomplete="off"></label>
        <button id="pr-export">保存记录</button>
      </div>
      <details class="pr-details" id="pr-gms">
        <summary>Pre-Slit Lens Setup <span id="pr-table-count"></span></summary>
        <div class="pr-details-body">
          <p>只记录 A 图当时的读数。点格内编号选为对照项，数字可手动修订。OX、OY、DCX、DCY 与模拟谐波的对应关系待实测。</p>
          <img id="pr-panel" hidden alt="供人工核对的本机 GMS 读数">
          <div id="pr-matrix"></div>
          <div class="pr-line"><button id="pr-panel-pick">附 A 面板图核对</button><button id="pr-paste-table">粘贴读数</button><button id="pr-json-pick">读记录</button></div>
          <input id="pr-json" type="file" accept=".json,application/json" hidden>
          <div id="pr-raw" hidden>
            <textarea rows="4" id="pr-paste" aria-label="粘贴 GMS 面板读数" placeholder="每行一个字段和值，如 FX1 1.234&#10;也可逐行填四列，如 SX 1 0 0 0"></textarea>
            <div class="pr-line"><label>对应图 <select id="pr-destination"><option>A</option><option>B</option><option>C</option><option>R</option></select></label>
            <button id="pr-apply">应用读数</button><button id="pr-forget-table">清除对应表</button></div>
            <p>粘贴到 A 将更新相应格。B、C、R 各自替换上一份记录，仅对两张表都填过的字段查差异。</p>
            <div id="pr-loaded"></div>
          </div>
          <small>读记录只恢复 A 的面板数值，照片请在本机重新选择。面板图片只供核对，未自动识别数字。</small>
        </div>
      </details>
    </section>
    <section id="pr-editor" hidden>
      <h3 id="pr-edit-head"></h3>
      <p>在图上拖出一个框，保留完整亮带和左右暗边，尽量避开菜单、文字及其他谱线。</p>
      <canvas id="pr-box"></canvas>
      <div class="pr-line"><button id="pr-cancel">取消</button><button id="pr-rotate">转 90°</button><button id="pr-use" class="pr-primary">分析选区</button></div>
    </section>
    <details class="pr-details" id="pr-help">
      <summary>怎样读图和判断方向？</summary>
      <div class="pr-details-body">
        <p>同一张图里，按各行峰高的 20% 量左右外缘间距。上、下段取距中心半高的 50%–80%，中段取中心两侧各 15%，显示各段中位数。蓝线表示每行灰度加权中位位置。红标校斜只在它确实是竖直参照时启用。</p>
        <p>引擎假设圆孔、均匀照明与固定高斯模糊，用逐行亮度形状匹配教学模型。最多取 48 个横截面。灰度非线性、样品散射、遮挡、斜拍及照明不均都可能改变排序。高阶只作候选，不能换算为 GMS 通道。</p>
        <p>常规调焦时，一次只比较一个已获准使用的控件。B、C 分列原位 A 两侧，R 回到 A 复拍。只用 A 和 B 也可判已测方向。负数更接近零表示增大。各次需固定光路、色散、光阑、曝光、对比度和拍摄比例，优先看 GMS 实测 FWHM 及拖尾。</p>
        <p>对照以谱高归一化全高叠加的显示半高外宽、20% 外宽与中央 90% 灰度跨度。三项一致且中位改善超过 7%、1.5 个采样像素和两倍复拍变化才提示方向。若填写实测 FWHM，也要同向收窄。阈值仅用于筛查。</p>
        <p>故意离焦时，A、B 要在同一最佳焦点两侧且展宽相近。比较去掉圆孔弦长因素后的行方差变化。看上下粗细是否反转，以及中部与两肩是否响应不同。这里不给最佳值。</p>
        <p>单帧不能可靠区分正负。把入射坐标 u 换成 −u，FX、SY、OC、DS 同时反号，理想对称投影不变。服务页只记读数，不代替厂家调校。</p>
        <p><a href="https://www.eels.info/solutions/spectroscopy/focus-the-spectrometer" target="_blank" rel="noopener noreferrer">Gatan 调焦指南</a> · <a href="https://patents.google.com/patent/US5798524A/en" target="_blank" rel="noopener noreferrer">经典 GIF 设计</a> · <a href="https://arxiv.org/abs/2302.12922" target="_blank" rel="noopener noreferrer">Guo 与 Lupini 的角度扫描方法</a></p>
      </div>
    </details>
    <div class="pr-foot">图片只在本机分析，不上传、不连接仪器。关闭面板暂留本次状态，刷新清除新增输入。</div>
  </div>`;
  document.body.append(dialog);
  if(local){
    dialog.querySelector('#pr-title small').textContent='本机';
    dialog.querySelector('.pr-foot').textContent='此文件内含实拍图和本机读数。刷新将恢复案例。公开分享请用无照片的通用版。';
  }
  const $=id=>dialog.querySelector('#pr-'+id);
  const button=document.getElementById('openReader');
  const notes=message=>{$('note').textContent=message;$('note').hidden=!message};
  const mark=(name,pressed)=>$(name).setAttribute('aria-pressed',String(pressed));
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  const shots=[null,null,null,null], values=['','','',''],fwhm=['','','',''];
  const attached=[null,null,null,null];
  let table={},field='FX',defocused=false,trial=false,picking=0,editor=null,token=0,loaded=false,matchKey=null;
  const dpr=()=>Math.min(3,window.devicePixelRatio||1);
  function page(toTrial){
    if(editor)endEdit();
    trial=toTrial;
    mark('read',!trial);mark('trials',trial);
    $('first').hidden=trial;$('second').hidden=!trial;
    notes('');
    if(trial)renderTrials();
    else if(shots[0]){paint();if(!shots[0].result)runFit(shots[0]);else advice()}
    dialog.scrollTop=0;
  }
  function setMode(yes){
    defocused=yes;mark('normal',!yes);mark('defocus',yes);
    $('check-model').hidden=!yes;
    if(yes&&!/^FX[1-4]?$/.test(field))choose('FX');
    $('confirm').checked=false;
    if(trial)renderTrials();else if(shots[0]?.result)advice();
  }
  function show(){
    if(!dialog.open)dialog.showModal();
    document.documentElement.classList.add('reading-photo');
    if(!loaded&&local){loaded=true;loadLocal()}
    else if(!trial&&shots[0])paint();
  }
  button.onclick=show;
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>document.documentElement.classList.remove('reading-photo'));
  $('read').onclick=()=>page(false);$('trials').onclick=$('next').onclick=()=>page(true);
  $('defocus').onclick=()=>setMode(true);$('normal').onclick=()=>setMode(false);
  $('example').onclick=()=>{
    if(!matchKey)return;
    const i=F.names.indexOf(matchKey);dialog.close();loadExample(i);
  };
  function pick(i){picking=i;$('file').value='';$('file').click()}
  $('import').onclick=$('replace').onclick=()=>pick(0);
  $('panel-pick').onclick=()=>pick(-1);
  $('file').onchange=e=>{const file=e.target.files[0];if(file)importFile(file,picking)};
  dialog.addEventListener('paste',e=>{
    if(e.target.matches('input,textarea,select')||editor)return;
    const f=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'));
    if(f){e.preventDefault();importFile(f,trial&&shots[0]?1:0)}
  });
  dialog.ondragover=e=>{e.preventDefault();dialog.classList.add('pr-hover')};
  dialog.ondragleave=()=>dialog.classList.remove('pr-hover');
  dialog.ondrop=e=>{
    e.preventDefault();dialog.classList.remove('pr-hover');
    if(editor)return;
    const file=e.dataTransfer.files[0],target=e.target.closest('[data-shot]');
    if(file)importFile(file,target?Number(target.dataset.shot):trial&&shots[0]?1:0);
  };

  function imageFrom(src){
    return new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('这个浏览器读不了该图片。请用 JPG、PNG 或 WebP 截图。'));
      img.src=src;
    });
  }
  function makeImage(src,kind='照片'){
    const sw=src.naturalWidth||src.width,sh=src.naturalHeight||src.height;
    if(!sw||!sh||sw*sh>80000000)throw new Error('图片尺寸过大，请只截取二维谱窗口。');
    const f=Math.min(2048/Math.max(sw,sh),1);
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(sw*f);canvas.height=Math.round(sh*f);
    const g=canvas.getContext('2d',{willReadFrequently:true});
    g.drawImage(src,0,0,canvas.width,canvas.height);
    const img=P.decode(g.getImageData(0,0,canvas.width,canvas.height));
    return {canvas,img,scale:sw/canvas.width,kind};
  }
  function rotate(source){
    const cv=document.createElement('canvas'),old=source.canvas;
    cv.width=old.height;cv.height=old.width;
    const g=cv.getContext('2d');g.translate(cv.width,0);g.rotate(Math.PI/2);g.drawImage(old,0,0);
    return {...makeImage(cv,source.kind),scale:source.scale};
  }
  async function importFile(file,i){
    if(!/^image\/(jpeg|png|webp|bmp|heic|heif)$/i.test(file.type)||file.size>35*1024*1024){
      notes('请选择 35 MB 以内的 JPG、PNG 或浏览器可读取的照片。');return;
    }
    const url=URL.createObjectURL(file);
    const id=++importTicket;
    try{
      const img=await imageFrom(url);if(id!==importTicket)return;
      if(i===-1){
        const source=makeImage(img);
        $('panel').src=source.canvas.toDataURL('image/jpeg',.94);$('panel').hidden=false;
        notes('面板图片仅用来核对，请手动填写读数。');return;
      }
      attempt(makeImage(img),i);
    }catch(e){notes(e.message)}finally{URL.revokeObjectURL(url)}
  }
  let importTicket=0;
  function attempt(source,i,box=null,again=false){
    let profile;
    try{
      const roi=P.locate(source.img,box);
      profile=P.measure(source.img,roi,true);
    }catch(e){
      startEdit(source,i,box,again);notes(e.message);return;
    }
    endEdit();notes('');
    if(!again){
      if(shots[i]){fwhm[i]='';values[i]='';attached[i]=null}
      if(i===0&&shots[0]){
        for(let k=1;k<4;k++){shots[k]=null;values[k]='';fwhm[k]=''}
        attached.fill(null);
        table={};$('panel').hidden=true;$('panel').removeAttribute('src');
        $('disp').value='';$('ap').value='';
      }
    }
    shots[i]={source,profile,box,result:null};
    $('confirm').checked=false;
    if(i===0){
      $('intro').hidden=true;$('result').hidden=false;
      $('correct').checked=!!profile.ref;
      $('power').value='1.5';
      $('score').open=false;
      $('height').value='64';$('cross').open=$('check-model').open=false;
      if(!trial){paint();runFit(shots[0])}
    }
    if(trial)renderTrials();
  }
  $('auto').onclick=()=>attempt(shots[0].source,0,null,true);
  $('turn').onclick=()=>attempt(rotate(shots[0].source),0,null,true);
  $('frame').onclick=()=>startEdit(shots[0].source,0,shots[0].box||previewRect(shots[0]),true);
  $('lines').onchange=paint;
  $('correct').onchange=()=>{
    const a=shots[0];
    a.profile=P.measure(a.source.img,a.profile.roi,$('correct').checked);
    $('confirm').checked=false;paint();runFit(a);
  };
  $('power').onchange=()=>runFit(shots[0]);
  function startEdit(source,i,box=null,again=false){
    editor={source,i,box,again};
    $('editor').hidden=false;$('first').hidden=$('second').hidden=true;
    $('edit-head').textContent=labels[i]+' · 框选二维谱';
    drawBox();dialog.scrollTop=0;
  }
  function endEdit(){
    if(!editor)return;
    editor=null;$('editor').hidden=true;$('first').hidden=trial;$('second').hidden=!trial;
    $('box').width=1;$('box').height=1;notes('');
  }
  $('cancel').onclick=endEdit;
  $('rotate').onclick=()=>{
    editor.source=rotate(editor.source);editor.box=null;notes('');drawBox();
  };
  $('use').onclick=()=>attempt(editor.source,editor.i,editor.box,editor.again);
  function drawBox(){
    const c=$('box'),g=c.getContext('2d'),{source,box}=editor;
    c.width=source.canvas.width;c.height=source.canvas.height;
    c.style.width=Math.min(840,c.width/c.height*Math.max(220,innerHeight*.55))+'px';
    g.drawImage(source.canvas,0,0);
    if(box){
      g.fillStyle='#080b0e88';g.fillRect(0,0,c.width,c.height);
      const {x,y,w,h}=box;
      if(w>0&&h>0)g.drawImage(source.canvas,x,y,w,h,x,y,w,h);
      g.lineWidth=Math.max(1,2*c.width/(c.clientWidth||300));
      g.strokeStyle='#6db9ff';g.strokeRect(x,y,w,h);
    }
  }
  const position=e=>{
    const c=$('box'),rect=c.getBoundingClientRect();
    return [P.clip((e.clientX-rect.left)*c.width/rect.width,0,c.width),
      P.clip((e.clientY-rect.top)*c.height/rect.height,0,c.height)];
  };
  $('box').onpointerdown=e=>{
    if(!editor||e.button!==0)return;
    $('box').setPointerCapture(e.pointerId);editor.anchor=position(e);
  };
  $('box').onpointermove=e=>{
    if(!editor?.anchor)return;
    const [x0,y0]=editor.anchor,[x1,y1]=position(e);
    editor.box={x:Math.min(x0,x1),y:Math.min(y0,y1),w:Math.abs(x0-x1),h:Math.abs(y0-y1)};
    drawBox();
  };
  $('box').onlostpointercapture=()=>{if(editor)editor.anchor=null};
  function previewRect({source,profile}){
    const {x,y,w,h}=profile.roi,iw=source.canvas.width,ih=source.canvas.height;
    const left=Math.max(0,x),top=Math.max(0,y-Math.round(.012*h));
    return {x:left,y:top,w:Math.min(iw-left,w),h:Math.min(ih-top,h+Math.round(.024*h))};
  }
  function setSize(c,w,h){
    const s=dpr();c.width=Math.round(w*s);c.height=Math.round(h*s);
    const g=c.getContext('2d');g.scale(s,s);return g;
  }
  function thumbnail(c,shot,overlays=false) {
    const w=c.clientWidth,h=c.clientHeight;
    if(!w||!h)return;
    const g=setSize(c,w,h),b=previewRect(shot);
    const factor=Math.min(w/b.w,h/b.h),dx=(w-b.w*factor)/2,dy=(h-b.h*factor)/2;
    g.fillStyle='#090b0d';g.fillRect(0,0,w,h);
    g.drawImage(shot.source.canvas,b.x,b.y,b.w,b.h,dx,dy,b.w*factor,b.h*factor);
    if(overlays)for(const key of ['lo','hi','center']){
      g.beginPath();
      shot.profile.bands.forEach((v,j)=>g[j?'lineTo':'moveTo'](dx+(v[key]-b.x)*factor,dy+(v.y-b.y)*factor));
      g.lineWidth=key==='center'?1.35:1;g.strokeStyle=key==='center'?'#72b8ff':'#ffc080';
      g.stroke();
    }
  }
  function paint(){
    const shot=shots[0];if(!shot||!dialog.open||trial||editor)return;
    const {source,profile}=shot,{scale}=source,{bands,stats}=profile;
    $('source').textContent=source.kind+' A · '+(profile.roi.manual?'手动框选':'自动定位');
    $('ruler').hidden=!profile.ref;
    thumbnail($('photo'),shot,$('lines').checked);
    const c=$('plot'),w=c.clientWidth,h=c.clientHeight;
    if(!w||!h)return;
    const g=setSize(c,w,h),max=Math.max(...bands.map(b=>b.w20))*1.05;
    const reserved=w>150?53:44;
    const x=t=>8+(w-reserved-8)*t/max,y=t=>19+(h-31)*(1-t.v)*.5;
    g.font='500 11px -apple-system, sans-serif';g.fillStyle='#665f55';
    g.fillText('横向宽度 / px',10,14);
    for(const f of [0,.5,1]){
      g.beginPath();g.moveTo(x(f*max),21);g.lineTo(x(f*max),h-10);g.strokeStyle='#e1ddd6';g.stroke();
    }
    g.beginPath();g.moveTo(x(0),y(bands[0]));
    for(const t of bands)g.lineTo(x(t.w20),y(t));
    g.lineTo(x(0),y(bands.at(-1)));g.closePath();g.fillStyle='#e6eff9';g.fill();
    for(const [key,color] of [['w20','#356bb4'],['w50','#8eabc7']]){
      g.beginPath();bands.forEach((v,i)=>g[i?'lineTo':'moveTo'](x(v[key]),y(v)));
      g.strokeStyle=color;g.lineWidth=key==='w20'?1.8:1.1;g.stroke();
    }
    g.fillStyle='#314e70';g.font='600 '+(w>150?12:11)+'px -apple-system,sans-serif';
    g.textAlign='right';
    for(const [key,v,txt] of [['upper',.65,'上'],['middle',0,'中'],['lower',-.65,'下']]){
      const val=stats[key].w20;
      const label=txt+' '+Math.round(val*scale);
      const bx=x(val),by=y({v});
      g.beginPath();g.arc(bx,by,2.6,0,Math.PI*2);g.fill();
      g.fillText(label,w-6,by+4);
    }
    $('numbers').textContent='深蓝为 20% 外宽，浅蓝为半高外宽。'+(profile.slope?' 斜率已按红标修正。':'');
    drawSection();
  }
  function drawSection(){
    const a=shots[0];if(!a||!dialog.open)return;
    const {profile,source}=a, {bands}=profile;
    const v=+$('height').value/100;
    $('pair-tag').textContent='距中心 '+Math.round(100*v)+'% 半谱高';
    if(!$('cross').open)return;
    const nearest=t=>bands.reduce((p,q)=>Math.abs(q.v-t)<Math.abs(p.v-t)?q:p);
    const pair=[nearest(v),nearest(-v)];
    const c=$('section'),w=c.clientWidth,h=c.clientHeight;
    if(!w||!h)return;
    const g=setSize(c,w,h);
    const center=P.median(bands.map(b=>b.mid));
    const span=Math.max(...bands.map(b=>Math.max(center-b.mid+b.left,b.mid-center+b.right)))*1.36+1;
    const x=n=>12+(n-center+span)/(2*span)*(w-24),y=t=>10+(1-t)*(h-34);
    g.lineWidth=1;g.strokeStyle='#dedad4';
    for(const t of [0,.5,1]){g.beginPath();g.moveTo(12,y(t));g.lineTo(w-12,y(t));g.stroke()}
    g.beginPath();g.moveTo(x(center),7);g.lineTo(x(center),h-24);g.stroke();
    g.font='11px -apple-system,sans-serif';g.fillStyle='#716d67';
    g.fillText('左侧',12,h-7);g.textAlign='center';g.fillText('相对位置 / px',w/2,h-7);
    g.textAlign='right';g.fillText('右侧',w-12,h-7);
    const dist=n=>Math.round(n*source.scale);
    for(let j=0;j<2;j++){
      const row=pair[j];
      $(j?'lower':'upper').textContent=(j?'下段 · ':'上段 · ')+'左 '+dist(row.left)+' / 右 '+dist(row.right);
      g.strokeStyle=j?'#aa5925':'#285e9e';g.lineWidth=2;g.setLineDash(j?[6,3]:[]);
      g.beginPath();
      for(let i=0;i<row.line.length;i++){
        const px=x(i-row.shift);
        if(px>=12&&px<=w-12)g.lineTo(px,y(row.line[i]/row.peak));
      }
      g.stroke();
    }
    const describe=row=>row.left>1.25*row.right?'左尾更长':row.right>1.25*row.left?'右尾更长':'左右接近';
    $('tails').textContent='上段'+describe(pair[0])+'，下段'+describe(pair[1])+'。沿谱高移动滑块，检查这个差异能否持续。';
  }
  $('height').oninput=drawSection;
  $('cross').ontoggle=drawSection;
  $('extra').innerHTML=F.names.slice(1).map((k,i)=>'<option value="'+k+'">'+k+' · '+modes[i+1][1]+'</option>').join('');
  $('extra').value='OC';
  function drawPair(){
    if(!$('check-model').open||!defocused)return;
    const key=$('extra').value;
    const suggestions={
      FY:'FY 保留上下方向的斜率。单独改变 FX 的符号，两侧投影在这个模型中相同。',
      SX:'SX 造成的弯弧和单侧尾在两张图里保持。只换 FX 的符号，弧线不会跟着翻面。',
      SY:'留意细腰的位置。SY 与 FX 叠加时，原先较宽的一端会变窄，上下粗细对调。',
      OC:'注意中段和两肩。OC 与 FX 叠加时，一侧的肩部收紧，另一侧可能展开。只有 OC 和 FX 时，上下仍然对称。',
      OS:'OS 引起的反向弯折在两侧保持。观察上半和下半的亮脊往哪里弯。',
      DC:'DC 形成的弯边在两侧保持。若强烈依赖入口照明，也要排查遮挡和偏心。',
      DS:'DS 与 FX 叠加时，多处收束会随离焦换侧。可同 SY 的单次上下变化作对比。'
    };
    for(const [id,sign] of [['left-sim',-1],['right-sim',1]]){
      const state=start();state.c[0]=sign*.52;state.c[F.names.indexOf(key)]=.34;state.d=.015;
      const r=sim(state,168,176),c=$(id);
      const w=c.width=340,h=c.height=370,g=c.getContext('2d'),image=g.createImageData(w,h);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const u=Math.round(r.mid+(i/w-.5)*2.26/r.d),p=(j*w+i)*4;
        const z=u<0||u>=r.w?0:r.pix[(j*r.h/h|0)*r.w+u]/r.pk;
        const v=240*z**.55;
        image.data[p]=7+v;image.data[p+1]=10+v;image.data[p+2]=13+v;image.data[p+3]=255;
      }
      g.putImageData(image,0,0);
    }
    $('expect').textContent=suggestions[key];
  }
  $('check-model').ontoggle=drawPair;$('extra').onchange=drawPair;
  new ResizeObserver(paint).observe($('photo').parentElement);
  async function runFit(shot){
    const current=++token;
    shot.result=null;
    $('score').hidden=$('advice').hidden=true;
    $('loading').hidden=false;
    $('loading').textContent='正在沿谱高检查亮带…';
    await tick();
    try{
      const it=F.steps(shot.profile,+$('power').value);
      let last=performance.now();
      while(true){
        if(current!==token||shot!==shots[0])return;
        const r=it.next();
        if(r.done){shot.result=r.value;break}
        if(performance.now()-last>36){
          $('loading').textContent='正在分段检验模型 · '+Math.round(r.value.progress*100)+'%';
          await tick();last=performance.now();
        }
      }
      advice();
    }catch(e){notes('暂时无法比较模型。'+e.message)}
    finally{if(current===token)$('loading').hidden=true}
  }
  function advice(){
    const shot=shots[0];if(!shot?.result)return;
    const {profile,result,source}=shot,hint=F.hint(profile,result,defocused);
    const candidate=result.models.find(m=>m.key===hint.candidate);
    $('advice').hidden=$('score').hidden=false;
    $('tag').textContent=defocused?'已知 FX 离焦 · '+(candidate?candidate.wins+' / 6 段预测改善':'观察残差'):hint.mixed?'单项匹配较弱 · 可能混合':'形状提示 · 单帧';
    $('head').textContent=hint.headline;
    $('why').textContent=hint.reason;
    $('action').textContent=hint.action;
    $('next').textContent=defocused?'对照另一侧 FX':'做前后对照';
    $('caution').textContent=profile.warnings.join('')+(hint.ambiguous?'径向二次项也能解释这部分形状。':'')+
      (defocused&&hint.candidate==='OC'&&Math.abs(profile.stats.imbalance)>.15?'仅有 FX 和 OC 时上下仍对称。':'')+
      (defocused||F.names.indexOf(hint.key)>=4?'高阶候选不能直接对应 OX、OY 或 DCX、DCY。':'单张图不能确定 GMS 增减方向。');
    matchKey=hint.key;
    $('example').hidden=!matchKey;
    $('example').textContent='看 '+(matchKey||'')+' 模拟图';
    if(defocused&&candidate){$('extra').value=candidate.key;if($('check-model').open)drawPair()}
    const low=result.models[0],max=Math.max(...result.models.map(m=>m.error));
    $('score-note').textContent=candidate?candidate.key+' 型误差减少 '+Math.round(candidate.gain*100)+'%':'查看留出误差';
    $('fit').innerHTML=`<div class="pr-bar pr-headers"><span>模型</span><span>误差越小越好</span><span>像素</span><span>改善段数</span></div>`+
      result.models.map(m=>`<div class="pr-bar ${candidate===m?'pr-winner':''}"><b>${m===low?'低阶':m.key==='3+4'?'全八项':'低阶 + '+m.key}</b>
       <div><i style="width:${100*m.error/max}%"></i></div><span>${(m.error*source.scale).toFixed(2)}</span><span>${m===low?'—':m.wins+' / 6'}</span></div>`).join('');
    $('nearest').textContent='仅用单项匹配时，最近的参考形状为 '+result.matches.slice(0,3).map(m=>m.key).join('、')+'。这不是实机故障概率。';
  }

  function choose(next){
    if(!G.controls.includes(next))return;
    if(defocused&&!/^FX[1-4]?$/.test(next)){
      notes('当前比较的是 FX 两侧。要比较其他控件，请先切到常规调焦。');$('field').value=field;return;
    }
    if(next!==field){
      field=next;values.fill('');
      values[0]=String(table[field]??'');
      for(let i=1;i<4;i++)values[i]=String(attached[i]?.[field]??'');
      $('confirm').checked=false;
      // Retain the photographs, but never transfer a setting or confirmation to another control.
    }
    $('field').value=field;
    if(trial)renderTrials();
  }
  $('field').onchange=()=>choose($('field').value);
  $('confirm').onchange=outcome;
  function noteValue(i,v){
    values[i]=v;
    if(i===0&&G.fields.includes(field)){
      table[field]=v;const input=$('matrix').querySelector('[data-cell="'+field+'"]');
      if(input)input.value=v;countTable();
    }
    $('confirm').checked=false;outcome();
  }
  function renderTrials(){
    $('field').value=field;
    for(const option of $('field').options)option.disabled=defocused&&!/^FX[1-4]?$/.test(option.value);
    $('context').textContent=defocused?'以最佳焦点为中心，在 FX 两侧取展开程度接近的图。只比较形状，不选哪一侧更好。':
      '先记原位。B 只改一项，C 到原位另一侧，R 回原位复拍。C 和 R 可选。'+(G.focus.includes(field)?'':'服务页只记录已经做过的试探。');
    $('check-text').textContent=defocused?'确认是同一最佳焦点两侧，仅改变 FX，采集和显示条件一致。':
      '确认只改变了 '+field+'，光路、光阑、色散、拍摄比例和显示条件相同。';
    const captions=defocused?['一侧','另一侧']:['原位','试探','反侧','复拍'];
    $('shots').innerHTML='<div class="pr-shot pr-headers"><span>状态</span><span>二维谱</span><span>'+field+' 读数</span><span>'+(defocused?'上下宽度比':'FWHM / eV')+'</span><span></span></div>'+
      captions.map((caption,i)=>`<div class="pr-shot" data-slot="${i}">
        <strong>${labels[i]} <small>${caption}</small></strong>
        <button data-shot="${i}" aria-label="导入 ${labels[i]} 图" ${i&&!shots[0]?'disabled':''}>${shots[i]?'<canvas></canvas>':'＋ 图'}</button>
        <input id="pr-val${i}" type="text" aria-label="${labels[i]} 实际读数" autocomplete="off" spellcheck="false" placeholder="${i===3?'同 A':'未填'}" maxlength="18">
        ${defocused?'<span>'+(shots[i]?(shots[i].profile.stats.upper.w20/shots[i].profile.stats.lower.w20).toFixed(2):'—')+'</span>':
          '<input id="pr-fw'+i+'" type="text" aria-label="'+labels[i]+' 实测 FWHM" autocomplete="off" inputmode="decimal" maxlength="14" placeholder="选填">'}
        <button class="pr-plain" data-edit="${i}" aria-label="调整 ${labels[i]} 框选" ${shots[i]?'':'disabled'}>框</button>
      </div>`).join('');
    captions.forEach((caption,i)=>{
      const b=$('shots').querySelector('[data-shot="'+i+'"]');b.onclick=()=>pick(i);
      if(shots[i])thumbnail(b.querySelector('canvas'),shots[i]);
      $('shots').querySelector('[data-edit="'+i+'"]').onclick=()=>startEdit(shots[i].source,i,shots[i].box||previewRect(shots[i]),true);
      const value=$('val'+i);value.value=values[i];value.oninput=()=>noteValue(i,value.value);
      if(!defocused){
        const width=$('fw'+i);width.value=fwhm[i];
        width.oninput=()=>{fwhm[i]=width.value;outcome()};
      }
    });
    renderTable();outcome();
    $('widths').hidden=!(defocused?shots[1]:shots.slice(1).some(Boolean));
    if(shots[0]&&!$('widths').hidden){
      const group=defocused?shots.slice(0,2):shots;
      const norm=(p,w)=>(100*w/p.roi.h).toFixed(1);
      $('widths').innerHTML='<div class="pr-values"><b>图</b><span>上段</span><span>中段</span><span>下段</span><span>叠加</span><span></span></div>'+
        group.map((shot,i)=>{
          if(!shot)return '';
          const p=shot.profile,s=p.stats;
          return '<div class="pr-values"><b>'+labels[i]+'</b>'+
             [s.upper.w20,s.middle.w20,s.lower.w20,p.metrics.w20].map(v=>'<span>'+norm(p,v)+'</span>').join('')+
             (i?'<button class="pr-plain" data-remove="'+i+'">移除</button>':'<span></span>')+'</div>';
        }).join('')+'<small>20% 外宽 / 谱高 × 100，按显示尺寸归一。叠加列先把各行亮度相加再量宽度。</small>';
      for(const b of $('widths').querySelectorAll('button'))b.onclick=()=>{
        const i=+b.dataset.remove;
        shots[i]=attached[i]=null;values[i]=fwhm[i]='';$('confirm').checked=false;renderTrials();
      };
    }
  }
  function readTrial(){
    if(shots[0]&&shots.some(s=>s&&(s.source.kind==='模拟图')!==(shots[0].source.kind==='模拟图')))
      return {direction:0,text:'不要混用演示图和导入图。请换成同一设置下的实拍图。'};
    return G.evaluate({shots:shots.map(s=>s?.profile??null),settings:values,fwhm,field,defocused,
      tables:[table,...attached.slice(1)],confirmed:$('confirm').checked});
  }
  function outcome(){
    const ans=readTrial();
    $('outcome').textContent=ans.text;
    $('outcome').classList.toggle('pr-good',!!ans.direction);
  }
  function countTable(){
    $('table-count').textContent=G.fields.filter(k=>G.number(table[k])!==null).length+' / 40';
  }
  function renderTable(){
    countTable();
    $('loaded').textContent=attached.map((t,i)=>t?labels[i]+' 已附 '+Object.keys(t).length+' 项':'').filter(Boolean).join(' · ');
    $('matrix').innerHTML=G.fields.map(k=>`<div class="${field===k?'pr-selected':''}"><button type="button" data-field="${k}">${k}</button><input data-cell="${k}" type="text" spellcheck="false" maxlength="18" placeholder="—" aria-label="A 图 ${k}" autocomplete="off"></div>`).join('');
    for(const input of $('matrix').querySelectorAll('input')){
      const k=input.dataset.cell;input.value=table[k]??'';
      input.oninput=()=>{
        table[k]=input.value;countTable();
        if(field===k){$('val0').value=input.value;noteValue(0,input.value)}
        input.setAttribute('aria-invalid',String(input.value!==''&&G.number(input.value)===null));
      };
    }
    for(const b of $('matrix').querySelectorAll('button'))b.onclick=()=>{
      const k=b.dataset.field;choose(k);
      dialog.scrollTop=0;
    };
  }
  $('open-table').onclick=()=>{$('gms').open=true;$('gms').scrollIntoView({block:'start'})};
  $('paste-table').onclick=()=>{$('raw').hidden=!$('raw').hidden;if(!$('raw').hidden)$('paste').focus()};
  function pasteTable(text,slot=0){
    try{
      const good=G.parseTable(text);
      if(slot===0)table={...table,...good};
      else attached[slot]=good;
      if(G.fields.includes(field))values[slot]=String((slot?good:table)[field]??'');
      $('confirm').checked=false;renderTrials();$('raw').hidden=true;$('paste').value='';
      notes(labels[slot]+' 已录入 '+Object.keys(good).length+' 项读数，请核对符号和小数点。');
    }catch(e){notes('无法导入，请检查记录格式。'+(e instanceof SyntaxError?'':e.message))}
    dialog.scrollTop=0;
  }
  $('apply').onclick=()=>pasteTable($('paste').value,$('destination').selectedIndex);
  $('forget-table').onclick=()=>{
    const i=$('destination').selectedIndex;
    if(!i)table={};else attached[i]=null;
    if(G.fields.includes(field))values[i]='';
    $('confirm').checked=false;renderTrials();
  };
  $('json-pick').onclick=()=>{$('json').value='';$('json').click()};
  $('json').onchange=async()=>{
    const file=$('json').files[0];if(!file)return;
    if(file.size>200000)return notes('读数文件过大。');
    try{pasteTable(await file.text())}catch{notes('无法读取这份记录。')}
  };
  function saveRecord(){
    const known={};
    for(const k of G.fields){
      if(String(table[k]??'').trim()==='')continue;
      if(G.number(table[k])===null){notes(k+' 的读数无效。');dialog.scrollTop=0;return}
      known[k]=G.number(table[k]);
    }
    const record={format:'ZLP Focus / local record 1',when:new Date().toISOString(),field,table:known,
      dispersion:$('disp').value,aperture:$('ap').value,defocused,confirmed:$('confirm').checked,
      summary:readTrial().text,otherTables:attached.slice(1,defocused?2:4),measurements:[]};
    for(let i=0;i<(defocused?2:4);i++){
      const shot=shots[i];
      if(!shot)continue;
      const {roi,metrics,stats,slope,warnings}=shot.profile;
      record.measurements.push({slot:labels[i],kind:shot.source.kind,setting:values[i],fwhmEV:defocused?null:G.number(fwhm[i]),
        imagePixelsPerWorkingPixel:shot.source.scale,roi,metrics,stats,slope,warnings,model:shot.result});
    }
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
    a.download='ZLP-'+field+'-'+Date.now()+'.json';a.href=url;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notes('已生成本地 JSON，含读数及分析结果，不含图片。');dialog.scrollTop=0;
  }
  $('export').onclick=saveRecord;
  $('clear').onclick=()=>{
    ++importTicket;++token;endEdit();notes('');
    shots.fill(null);attached.fill(null);values.fill('');fwhm.fill('');table={};field='FX';defocused=false;
    $('destination').selectedIndex=0;
    $('confirm').checked=false;$('disp').value=$('ap').value=$('paste').value=$('file').value=$('json').value='';
    for(const el of dialog.querySelectorAll('canvas'))el.width=1;
    $('panel').hidden=true;$('panel').removeAttribute('src');
    $('gms').open=false;$('raw').hidden=true;$('intro').hidden=false;$('result').hidden=true;
    $('fit').textContent=$('nearest').textContent=$('why').textContent=$('action').textContent=$('head').textContent='';
    page(false);setMode(false);renderTrials();
  };
  // A local test image generated by exactly the same model as Free focus.
  $('demo').onclick=()=>{
    const state=start();state.c[+$('demo-mode').value]=.8;state.d=.02;
    const r=sim(state,180,148);
    const cv=document.createElement('canvas');cv.width=r.w*2;cv.height=r.h*2;
    const g=cv.getContext('2d'),img=g.createImageData(cv.width,cv.height);
    for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){
      const k=(y*cv.width+x)*4,a=8+226*(r.pix[(y>>1)*r.w+(x>>1)]/r.pk)**.62;
      img.data[k]=img.data[k+1]=img.data[k+2]=a;img.data[k+3]=255;
    }
    g.putImageData(img,0,0);attempt(makeImage(cv,'模拟图'),0);
  };
  async function loadLocal(){
    try{
      const {picture,panel,readings,aperture,dispersion}=JSON.parse(local.textContent);
      const id=++importTicket,original=await imageFrom(picture);
      if(id!==importTicket)return;
      setMode(true);attempt(makeImage(original,'实拍'),0);
      table=G.parseTable(JSON.stringify(readings));$('disp').value=dispersion;$('ap').value=aperture;
      $('panel').src=panel;$('panel').hidden=false;
    }catch(e){notes('本地案例读取失败，请直接导入原图。')}
  }
  let entry=window;
  try{if(window.parent.location.origin===location.origin)entry=window.parent}catch{}
  if(local||new URLSearchParams(entry.location.search).get('photo')==='1')show();
}
