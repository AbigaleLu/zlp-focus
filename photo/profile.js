/* Read a photographed or captured *display*. No intensity or energy calibration is assumed. */
'use strict';
const ZlpProfile = (() => {
  const clip = (n,a,b)=>Math.min(b,Math.max(a,n));
  const median = a => {
    if (!a.length) return NaN;
    const b=Array.from(a).sort((x,y)=>x-y);
    return (b[(b.length-1)>>1]+b[b.length>>1])/2;
  };
  const frac = (a,q) => {
    const b=Array.from(a).sort((x,y)=>x-y);
    return b[Math.round((b.length-1)*q)];
  };
  const err = text => {throw new Error(text)};
  const noSignal = '没有找到一条完整的竖向亮带。请框选黑底二维 ZLP，保留上下尖端和左右暗边。只有参数表或一维谱不能判图。';

  function decode({data,width:w,height:h}) {
    if(w<32||h<48||w*h>5000000)err('图片太小或尺寸异常。请选择清晰的二维 ZLP。');
    const stride=data.length/(w*h);
    if(![1,3,4].includes(stride))err('无法读取图像像素。');
    const gray=new Uint8Array(w*h), reds=Array.from({length:h},()=>[]);
    for(let i=0,j=0;i<gray.length;i++,j+=stride){
      if(stride===1){gray[i]=data[j];continue}
      if(stride===4 && data[j+3]<128)continue;
      const r=data[j],g=data[j+1],b=data[j+2],max=Math.max(r,g,b),min=Math.min(r,g,b);
      if(r>116 && r>1.6*g && r>1.6*b)reds[(i/w)|0].push(i%w);
      // Ignore coloured annotations, including brackets crossing the processed area.
      if(max-min<=18+.26*max)gray[i]=(r+g+b)/3+.5;
    }
    return {gray,reds,w,h};
  }
  function rectangle(box,w,h){
    const x=clip(Math.round(box.x),0,w-1),y=clip(Math.round(box.y),0,h-1);
    return {x,y,w:clip(Math.round(box.x+box.w),x,w)-x,h:clip(Math.round(box.y+box.h),y,h)-y};
  }
  // Find long connected bright components with dark margins. Work on a small
  // search raster, then return to the original working pixels for all readings.
  function locate(img,box) {
    const {gray,w,h}=img, scope=box?rectangle(box,w,h):{x:0,y:0,w,h};
    if(scope.w<24||scope.h<44)err('框选区域太小。请把整条亮带和两侧暗背景一起选入。');
    const step=Math.max(1,Math.ceil(Math.max(scope.w,scope.h)/930));
    const W=Math.ceil(scope.w/step),H=Math.ceil(scope.h/step),N=W*H;
    const a=new Uint8Array(N), seen=new Uint8Array(N), queue=new Int32Array(N);
    let peak=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=(scope.y+step*y)*w+scope.x+step*x;
      let v=gray[i];
      if(step>1&&x<W-1&&y<H-1)v=Math.max(v,gray[i+1],gray[i+w],gray[i+w+1]);
      a[y*W+x]=v;if(v>peak)peak=v;
    }
    if(peak<25)err('亮带与背景的反差不足。请换用清晰的原始截图。');
    const candidates=[];
    for(const rel of [.14,.30,.48]){
      const threshold=Math.max(13,Math.round(peak*rel));
      seen.fill(0);
      for(let k=0;k<N;k++){
        if(seen[k]||a[k]<threshold)continue;
        let length=1,x0=W,x1=0,y0=H,y1=0,border=0;
        queue[0]=k;seen[k]=1;
        for(let p=0;p<length;p++){
          const i=queue[p],x=i%W,y=(i/W)|0;
          if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
          if(x===0||x===W-1)border++;
          for(let yy=Math.max(y-1,0);yy<=Math.min(y+1,H-1);yy++){
            for(let j=yy*W+Math.max(x-1,0),end=yy*W+Math.min(x+1,W-1);j<=end;j++){
              if(!seen[j]&&a[j]>=threshold){queue[length++]=j;seen[j]=1}
            }
          }
        }
        const hh=y1-y0+1,ww=x1-x0+1;
        if(hh<Math.max(30/step,H*(box ? .42 : .16))||ww<2||ww>hh*4.5||border>hh*.20)continue;
        const fill=length/(ww*hh);
        if(fill>.95&&ww>hh*.38)continue;
        let dark=0,grad=0,hot=0;
        const pad=Math.max(4,Math.round(ww*.12));
        for(let y=y0;y<=y1;y++){
          const l=a[y*W+Math.max(0,x0-pad)],r=a[y*W+Math.min(W-1,x1+pad)];
          if(Math.max(l,r)<Math.max(38,threshold*.9))dark++;
        }
        for(let p=0;p<length;p++){
          const v=a[queue[p]];if(v>249)hot++;
          if(v<peak*.8)grad++;
        }
        if(dark/hh<.6||hot/length>.8)continue;
        const score=hh*(.65+.35*dark/hh)*(.78+.22*Math.min(1,grad/length*3))*(1-.22*rel);
        candidates.push({score,xx:scope.x+x0*step,yy:scope.y+y0*step,width:ww*step,height:hh*step});
      }
    }
    if(!candidates.length)err(noSignal);
    candidates.sort((p,q)=>q.score-p.score);
    const best=candidates[0], {xx,yy,width,height}=best;
    if(candidates.some(c=>c.score>best.score*.77&&(c.xx+c.width<xx-3||xx+width<c.xx-3||c.yy+c.height<yy-4||yy+height<c.yy-4)))
      err('找到了多条亮带。请只框选要分析的那一条。');
    const margin=Math.max(14,Math.round(width*.40),Math.round(.058*height));
    const x=Math.max(scope.x,xx-margin),right=Math.min(scope.x+scope.w,xx+width+margin);
    const start=clip(yy,scope.y,scope.y+scope.h-1),end=clip(yy+height,scope.y,scope.y+scope.h);
    return {x,y:start,w:right-x,h:end-start,manual:!!box,
      cropped:start<=scope.y||end>=scope.y+scope.h,component:{x:xx,w:width}};
  }
  // A *possible* vertical on-screen ruler, never inferred from the ZLP itself.
  function ruler(img,roi) {
    const pts=[];
    for(let y=roi.y;y<roi.y+roi.h;y++){
      const row=img.reds[y].filter(x=>Math.abs(x-roi.x-roi.w*.5)<roi.h*.75);
      if(row.length>0&&row.length<Math.max(6,.025*roi.h)&&row.at(-1)-row[0]<Math.max(10,.03*roi.h))
        pts.push([y,(row[0]+row.at(-1))*.5]);
    }
    if(pts.length<.47*roi.h)return null;
    let fit=pts;
    let slope=0,intercept=0;
    for(let it=0;it<3;it++){
      const sum=fit.reduce((a,[y,x])=>[a[0]+y,a[1]+x,a[2]+y*y,a[3]+x*y],[0,0,0,0]);
      const [y,x,yy,xy]=sum,n=fit.length;
      slope=(n*xy-x*y)/(n*yy-y*y);intercept=(x-slope*y)/n;
      fit=pts.filter(([y,x])=>Math.abs(x-intercept-y*slope)<Math.max(1.6,.003*roi.h));
      if(fit.length<.43*roi.h)return null;
    }
    if(!Number.isFinite(slope)||Math.abs(slope)>.15||fit.at(-1)[0]-fit[0][0]<.52*roi.h)return null;
    return {slope,intercept};
  }
  function smooth(z,sigma){
    const n=z.length,m=Math.ceil(sigma*2.8);
    const weights=Array.from({length:2*m+1},(_,i)=>Math.exp(-.5*((i-m)/sigma)**2));
    const sum=weights.reduce((a,b)=>a+b,0);
    const out=new Float64Array(n);
    for(let i=0;i<n;i++){
      for(let j=-m;j<=m;j++)out[i]+=z[clip(i+j,0,n-1)]*weights[j+m];
      out[i]/=sum;
    }
    return out;
  }
  function cuts(line,power=1.5,quantiles=[.05,.5,.95]){
    let sum=0;
    const cdf=Float64Array.from(line,v=>{const x=Math.max(v,0)**power;sum+=x;return sum-x/2});
    let k=1;
    return quantiles.map(q=>{
      const t=q*sum;
      while(k<cdf.length-1&&cdf[k]<t)k++;
      return k-1+clip((t-cdf[k-1])/(cdf[k]-cdf[k-1]||1),0,1);
    });
  }
  function borders(line,peak,level) {
    const threshold=peak*level;
    let l=0,r=line.length-1;
    while(l<r&&line[l]<threshold)l++;
    while(r>l&&line[r]<threshold)r--;
    if(l===0||r===line.length-1)return null;
    const x1=l-(line[l]-threshold)/(line[l]-line[l-1]||1);
    const x2=r+(line[r]-threshold)/(line[r]-line[r+1]||1);
    return [x1,x2];
  }
  const at=(a,x)=>{const i=Math.floor(x);return i<0||i+1>=a.length?0:a[i]+(a[i+1]-a[i])*(x-i)};
  function measure(img,roi,correct=true){
    const {gray,w}=img, ref=ruler(img,roi), slope=correct&&ref?ref.slope:0;
    const end=roi.x+roi.w,h=roi.h;
    const steps=48,bands=[],yMid=roi.y+h/2,half=Math.max(0,Math.floor(h/110));
    const edge=Math.max(3,Math.floor(roi.w*.065)),total=new Float64Array(roi.w);
    let hot=0,cut=0,dim=0;
    for(let j=0;j<steps;j++){
      const v=.94*(1-2*(j+.5)/steps),y=Math.round(yMid-v*h/2);
      const a=new Float64Array(roi.w);
      for(let x=roi.x;x<end;x++){
        const values=[];
        for(let k=-half;k<=half;k++)values.push(gray[(y+k)*w+x]);
        a[x-roi.x]=median(values);
      }
      const line=smooth(a,clip(h*.00135,.65,2.2)),l=median(line.slice(0,edge)),r=median(line.slice(-edge));
      const base=Math.max(l,r),px=Math.max(...a),floor=clip((px-base)*.014,1,3.5);
      let peak=0,clipped=0;
      for(let i=0;i<line.length;i++){
        const bg=l+(r-l)*i/(line.length-1);
        if(a[i]>=250)clipped++;
        line[i]=Math.max(0,line[i]-bg-floor);
        peak=Math.max(peak,line[i]);
      }
      const p=borders(line,peak,.20),z=borders(line,peak,.50);
      if(peak<15||peak<base*.40){dim++;continue}
      if(!p||!z||base>peak*.45+14){cut++;continue}
      if(clipped>=Math.max(2,.14*(z[1]-z[0])))hot++;
      const shift=slope*(y-yMid),q=cuts(line);
      for(let i=0;i<line.length;i++)total[i]+=at(line,i+shift);
      bands.push({v,y,line,shift,lo:p[0]+roi.x,hi:p[1]+roi.x,peak,center:q[1]+roi.x,
        mid:q[1]-shift,w20:p[1]-p[0],w50:z[1]-z[0],left:q[1]-q[0],right:q[2]-q[1]});
    }
    if(bands.length<43||dim>4||cut>4)err('有效横截面不足，亮带可能被截断或背景太亮。请重新框选或改用原始截图。');
    const width=median(bands.map(row=>row.w20));
    if(width<3.5||median(bands.map(row=>row.w50))<2)err('亮带太细，当前图片不足以分辨行宽。请放大后重新截图。');
    if(hot>steps*.22)err('大段峰顶已接近纯白，无法可靠读取形状。请降低显示增益或改用未饱和的原始数据。');
    const summary=(low,high)=>{
      const seg=bands.filter(b=>b.v>=low&&b.v<high);
      return Object.fromEntries(['w20','w50','mid','left','right','peak'].map(k=>[k,median(seg.map(b=>b[k]))]));
    };
    const upper=summary(.50,.80),middle=summary(-.15,.15),lower=summary(-.80,-.50);
    const refCenter=(upper.mid+lower.mid)/2;
    const stats={upper,middle,lower,width,
      spread:middle.w20/((upper.w20+lower.w20)/2),imbalance:(lower.w20-upper.w20)/width,
      skewU:(upper.right-upper.left)/(upper.right+upper.left),skewL:(lower.right-lower.left)/(lower.right+lower.left),
      tilt:(lower.mid-upper.mid)/width,bow:(middle.mid-refCenter)/width};
    const tp=Math.max(...total),p=borders(total,tp,.20),z=borders(total,tp,.50);
    if(!p||!z)err('叠加后亮带碰到了边界。请保留更宽的暗边。');
    const qa=cuts(total,1);
    const metrics={w20:p[1]-p[0],w50:z[1]-z[0],w90:qa[2]-qa[0]};
    const warnings=[];
    if(roi.cropped)warnings.push('上下端贴边，可能漏掉了谱高。');
    if(hot)warnings.push('部分行接近显示饱和。');
    if(cut>1||dim>1)warnings.push('部分横截面未参与分析。');
    if(width<6)warnings.push('亮带像素数偏少。');
    if(bands.filter(b=>b.w50/b.w20>.94).length>38 && Math.abs(stats.tilt)<.06)err(noSignal);
    return {roi,ref,slope,bands,stats,metrics,warnings,hot};
  }
  return {decode,rectangle,locate,measure,cuts,median,frac,clip};
})();
if(typeof module!=='undefined')module.exports=ZlpProfile;
