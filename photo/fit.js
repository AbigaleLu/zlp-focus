/* Conditional projections through a circular pupil. A shape fit, NOT a calibration.
   X is in working image pixels. In particular X(u,v) and X(-u,v) are indistinguishable. */
'use strict';
const ZlpFit = (() => {
  const P=typeof module!=='undefined'?require('./profile.js'):ZlpProfile;
  const names=['FX','FY','SX','SY','OC','OS','DC','DS'];
  const quantiles=[.025,.05,.10,.16,.24,.32,.40,.50,.60,.68,.76,.84,.90,.95,.975];
  const mean=a=>a.reduce((s,b)=>s+b,0)/a.length;
  const basis=(u,v)=>[1,u,v,u*u-v*v,2*u*v,u*(u*u-3*v*v),v*(3*u*u-v*v),u**4-6*u*u*v*v+v**4,4*u*v*(u*u-v*v),u*u+v*v];
  const rays=39, Q=quantiles.length, K=10;
  function prepare(profile,power){
    const middle=P.median(profile.bands.map(b=>b.mid));
    const data=profile.bands.map(({v,line,shift})=>{
      const values=P.cuts(line,power,quantiles).map(x=>x-shift-middle);
      const X=new Float64Array(rays*K);
      for(let i=0;i<rays;i++)X.set(basis(((i+.5)*2/rays-1)*Math.sqrt(1-v*v),v),i*K);
      return {values,v,X};
    });
    const scale=P.median(data.map(row=>row.values[13]-row.values[1]));
    return {data,scale,middle};
  }
  // Normal CDF with absolute error below 8e-8 on the range used here.
  function phi(z,exp){
    const t=1/(1+.2316419*Math.abs(z));
    const p=.39894228040143*exp*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
    return z>=0 ? 1-p : p;
  }
  function project(row,c,cols,out){
    for(let j=0;j<rays;j++){
      let x=0;
      for(let k=0;k<cols.length;k++)x+=c[k]*row.X[j*K+cols[k]];
      out[j]=x;
    }
  }
  // Small damped normal system. Parameters are a horizontal offset, the chosen
  // polynomial coefficients, and a single Gaussian blur shared across heights.
  function solve(A,b,lambda){
    const n=b.length,m=A.slice(),x=b.map(t=>-t);
    for(let i=0;i<n;i++){
      m[i*n+i]+=lambda*(m[i*n+i]+.000001);
      for(let j=0;j<i;j++)m[j*n+i]=m[i*n+j];
    }
    for(let i=0;i<n;i++){
      const p=m[i*n+i];
      if(!(p>1e-18))return null;
      for(let j=i+1;j<n;j++){
        const s=m[j*n+i]/p;
        for(let k=i;k<n;k++)m[j*n+k]-=s*m[i*n+k];
        x[j]-=s*x[i];
      }
    }
    for(let i=n-1;i>=0;i--){
      for(let j=i+1;j<n;j++)x[i]-=m[i*n+j]*x[j];
      x[i]/=m[i*n+i];
    }
    return x;
  }
  function loss(rows,cols,c,jac){
    const n=c.length, sigma=c[n-1], mu=new Float64Array(rays);
    const A=new Float64Array(n*n), b=new Float64Array(n), j=new Float64Array(n);
    let score=0;
    for(const row of rows){
      project(row,c,cols,mu);
      for(let l=0;l<Q;l++){
        const x=row.values[l];
        let sum=0;
        if(jac)j.fill(0);
        for(let k=0;k<rays;k++){
          const z=(x-mu[k])/sigma;
          if(z>=7){sum++;continue}
          if(z<=-7)continue;
          const ex=Math.exp(-.5*z*z);
          sum+=phi(z,ex);
          if(jac){
            const d=-.39894228040143*ex/(rays*sigma);
            for(let a=0;a<n-1;a++)j[a]+=d*row.X[k*K+cols[a]];
            j[n-1]+=d*z;
          }
        }
        const err=sum/rays-quantiles[l];score+=err*err;
        if(jac)for(let a=0;a<n;a++){
          b[a]+=err*j[a];
          for(let k=0;k<=a;k++)A[a*n+k]+=j[a]*j[k];
        }
      }
    }
    return {score,A,b};
  }
  function optimize(rows,cols,init,scale){
    let lambda=.02,c=init,r=loss(rows,cols,c,true);
    const bound=Math.max(1,scale*.025);
    for(let it=0;it<28;it++){
      const delta=solve(r.A,r.b,lambda);
      if(!delta)break;
      const next=c.map((v,i)=>i===c.length-1?P.clip(v+delta[i],bound,scale*1.4):
        P.clip(v+delta[i],-scale*20,scale*20));
      const trial=loss(rows,cols,next,false);
      if(trial.score<r.score){
        c=next;
        if(r.score-trial.score<1e-6*(.001+r.score))break;
        lambda=Math.max(.00001,lambda*.35);
        r=loss(rows,cols,c,true);
      }else if((lambda*=7)>1e5)break;
    }
    return c;
  }
  function predict(row,cols,c){
    const mu=new Float64Array(rays),sigma=c.at(-1);
    project(row,c,cols,mu);
    const low=Math.min(...mu)-4*sigma,high=Math.max(...mu)+4*sigma;
    return quantiles.map(q=>{
      let a=low,b=high;
      for(let i=0;i<16;i++){
        const m=(a+b)*.5;
        let p=0;
        for(let k=0;k<rays;k++){
          const z=(m-mu[k])/sigma;
          if(z>=7)p++;
          else if(z>-7)p+=phi(z,Math.exp(-z*z*.5));
        }
        if(p<q*rays)a=m;else b=m;
      }
      return (a+b)*.5;
    });
  }
  function initial(rows,cols,scale){
    const avg=mean(rows.map(r=>r.values[7]));
    const cov=f=>rows.reduce((s,r)=>s+f(r.v)*(r.values[7]-avg),0)/
      Math.max(.01,rows.reduce((s,r)=>s+f(r.v)**2,0));
    const seeds=[avg,scale*.6,cov(v=>v),cov(v=>.3-1.33*v*v),0,0,0,0,0,0];
    const widths=(a,b)=>rows.filter(r=>Math.abs(r.v)>=a&&Math.abs(r.v)<b).map(r=>r.values[13]-r.values[1]);
    if(cols.length>2&&P.median(widths(0,.25))<.68*P.median(widths(.47,.8))){
      seeds[1]=.03*scale;seeds[4]=scale*.8;
    }
    if(cols.length===2){
      if([4,5,8].includes(cols[1]))seeds[cols[1]]=scale*.95;
      if(cols[1]===6)seeds[6]=cov(v=>v-2*v**3);
      if(cols[1]===7)seeds[7]=cov(v=>.2-2.4*v*v+3.2*v**4);
    }
    return [...cols.map(i=>seeds[i]),scale*.16];
  }
  const error=(row,q)=>mean(row.values.map((v,i)=>Math.abs(v-q[i])));
  function single(prepared) {
    const {data,scale}=prepared;
    return names.map((key,i)=>{
      const cols=[0,i+1], c=optimize(data,cols,initial(data,cols,scale),scale);
      return {key,error:mean(data.map(row=>error(row,predict(row,cols,c))))};
    }).sort((a,b)=>a.error-b.error);
  }
  const base=[0,1,2,3,4];
  const types=[['low',base],['OC',[...base,5]],['OS',[...base,6]],['DC',[...base,7]],['DS',[...base,8]],
    ['r²',[...base,9]],['3+4',[...base,5,6,7,8]]];
  // Withhold contiguous heights, never isolated pixels from a row used in training.
  // Fold-specific starting values and blur scales avoid deriving seeds from held-out bands.
  function* steps(profile,power=1.5) {
    const prepared=prepare(profile,power),{data,scale}=prepared;
    if(!(scale>1))throw new Error('可用横向信号太少，无法比较模型。');
    const matches=single(prepared);
    yield {matches,progress:0};
    const models=[];
    const folds=6;
    for(const [key,cols] of types){
      const errors=[],losses=[];
      for(let f=0;f<folds;f++){
        const a=Math.floor(f*data.length/folds),b=Math.floor((f+1)*data.length/folds);
        const train=data.slice(0,a).concat(data.slice(b));
        const size=P.median(train.map(r=>r.values[13]-r.values[1]));
        const c=optimize(train,cols,initial(train,cols,size),size);
        const held=data.slice(a,b).map(row=>error(row,predict(row,cols,c)));
        errors.push(...held);losses.push(mean(held));
        yield {progress:(models.length*folds+f+1)/(types.length*folds)};
      }
      models.push({key,error:mean(errors),losses});
    }
    const low=models[0];
    for(const m of models){
      m.gain=1-m.error/Math.max(.001,low.error);
      m.wins=m.losses.filter((e,i)=>e<low.losses[i]).length;
    }
    return {power,scale,matches,models};
  }
  function compare(profile,power){
    const iter=steps(profile,power);let current;
    do{current=iter.next()}while(!current.done);
    return current.value;
  }

  function hint(profile,result,defocused){
    const s=profile.stats, best=result.matches[0];
    const reason=[];
    if(s.spread>1.14)reason.push('中段比上下两段更宽');
    if(s.spread<.78)reason.push('中段收腰');
    if(Math.abs(s.imbalance)>.16)reason.push(s.imbalance>0?'下段比上段宽':'上段比下段宽');
    if(Math.abs(s.skewU)>.16)reason.push(s.skewU<0?'上段左尾较长':'上段右尾较长');
    if(Math.abs(s.skewL)>.16)reason.push(s.skewL<0?'下段左尾较长':'下段右尾较长');
    if(Math.abs(s.tilt)>.23)reason.push('上下段的亮度中位线错开');
    if(Math.abs(s.bow)>.14)reason.push('中段与两端的中心位置不同');
    const variation=key=>{
      const values=profile.bands.map(b=>b[key]);
      return (P.frac(values,.95)-P.frac(values,.05))/s.width;
    };
    if(!reason.length&&variation('w20')>.23)reason.push('沿谱高有局部收束和展开');
    if(!reason.length&&variation('mid')>.15)reason.push('亮带中心随谱高偏移');
    const text=reason.length?reason.join('，')+'。':'各段差异不大，暂时没有突出的单项特征。';
    const low=result.models[0];
    const alternatives=result.models.slice(1,5).sort((a,b)=>a.error-b.error);
    const first=alternatives[0],generic=result.models[5];
    const support=first.gain>.10&&first.wins>=4&&low.error-first.error>.22&&low.error>.018*result.scale;
    const candidate=support?first.key:null;
    const mixed=best.error>.092*result.scale;
    const indistinct=!reason.length&&Math.max(variation('w20'),variation('w50'),variation('mid'))<.2;
    const unreliable=profile.hot>0||profile.roi.cropped||profile.warnings.length>0;
    let key=best.key,headline,action;
    if(defocused){
      key=candidate;
      headline=key?'优先验证 '+key+' 型残差':'先比较 FX 两侧';
      action='在最佳焦点另一侧拍一张展开程度相近的 FX 图。';
      if(candidate==='OC')action+='看两肩与中段的宽度差是否改变。';
      if(candidate==='OS')action+='看上下反向弯折是否在两侧保持。';
      if(Math.abs(s.imbalance)>.15)action+='若上下粗细对调，再查 SY 型交叉项。';
    }else if(best.error>.18*result.scale&&!support){
      key=null;headline='单项形状不够吻合';action='先确认选区、显示增益和光路。可能存在多项叠加，不据此指定某个控件。';
    }else if(indistinct){
      key=null;headline='没有明显的单项特征';action='保留起点，核对原谱宽度与漂移。近直线也不能证明已达到最佳焦点。';
    }else if(support&&names.indexOf(key)<4&&mixed){
      headline='先核对 '+key+'，再看 '+candidate+' 型残差';
    }else headline=names.indexOf(key)<4?'先试 '+key:'先核对 '+key+' 型形状';
    if(!action){
      action=({
        FX:'保留起点，只试 FX 一个最小常用步。看中段和全高谱是否一起收窄。',
        FY:'先确认屏幕竖直方向。若截图中仍有斜率，单独微试 FY，看上下峰心是否更齐。',
        SX:'先确认焦点，再单独微试 SX。看同向弯弧与侧尾是否一起减小。',
        SY:'先确认焦点，再单独微试 SY。看收腰与上下两侧的展开是否减小。'
      })[key]||'先排除低阶混合、倾斜和截幅。用正反离焦复核，暂不据此改服务通道。';
    }
    if(unreliable){
      headline='请先复核原图';action='亮带有贴边、饱和或采样风险。请用完整、未过曝的截图再试，暂不给调整方向。';key=null;
    }
    return {headline,reason:text,action,key,candidate:unreliable||indistinct&&!defocused?null:candidate,
      mixed,unreliable,ambiguous:support&&generic.error<=first.error*1.04};
  }
  return {steps,compare,hint,basis,names};
})();
if(typeof module!=='undefined')module.exports=ZlpFit;
