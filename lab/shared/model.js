// Numerical kernel from desktop/index.html @ bf1ba06. Keep both excerpts in sync.
// No UI state, display effects or random noise enter these calculations.
'use strict';
const ZLP = (() => {
const modes=[
['FX','中部展宽','u','先看各行自身有多宽。对称入射时，FX 反号后的二维谱可以相同，试小步比较峰宽。'],
['FY','峰线倾斜','v','看上、下区域的峰心是否对齐。即使各行很窄，斜着叠加也会使全高谱变宽。'],
['SX','弧形亮脊','u² − v²','两头向同一侧弯，中段和两端有峰位差。尝试把弯弧拉直，同时观察单侧长尾。'],
['SY','中部收腰','2uv','找中间细、上下张开的形状。理想对称入射时反号不改变单项投影，注意两侧弱信号。'],
['OC','对称侧翼','u³ − 3uv²','观察上、中、下的分层侧翼。采用三阶余弦分量，单项反号可同形。'],
['OS','反向弯折','3u²v − v³','观察上下半部反向弯折与倾斜尾部。此处采用三阶正弦分量。'],
['DC','多重弯边','u⁴ − 6u²v² + v⁴','留意中部与外侧亮脊的弯曲方向。四阶余弦分量对光阑边缘更敏感。'],
['DS','多处收束','4uv(u² − v²)','四阶正弦分量可产生多层侧翼，单项反号可同形。缩小光阑，比较边缘贡献。'],
['T122','横角平方','u²','只依赖横向入射角，产生单侧展宽。与 T144 等量反向时可组成 SX。'],
['T144','纵角平方','v²','各行峰心随谱高呈抛物线变化。与 T122 等量反向时可组成 SX。'],
['T124','双角交叉','uv','数学上与半个 SY 同形。这里按单项系数定义，不含额外排列因子。'],
['T126','横角与动量','uδ','改变各条射线的能量展宽。本模型用源能偏移代理相对动量，作用在源宽上，零偏差等色图不变。'],
['T324','纵向交叉','Δv ∝ uv','把落点沿非色散方向移动。全高积分保留总谱，单独改变它不应让全谱变窄。'],
['U1222','三阶横角','u³','轴上贡献小，光阑边缘展开，常出现强中峰与弱尾。'],
['U1244','三阶混合','uv²','靠近中心行时贡献小，向两侧增加。与 U1222 的线性组合可形成 OC。'],
['V12244','四阶混合','u²v²','沿两条坐标轴为零，对角方向有同号偏差。'],
['W122244','五阶混合','u³v²','Gubbens 论文正文和图 3 的写法。只有角度依赖，不含动量偏差。'],
['W124444','五阶混合','uv⁴','Gubbens 表 1 的另一写法。为避免混淆，这里把这两个五阶项分列。'],
['T166','纯动量二次项','δ²','使源能量分布发生非线性变形，观察正负反号的峰尾与质心。此项与 T126 的角度耦合不同，不是 Fe 页的标定系数。']];
const N=modes.length,blank=()=>Array(N).fill(0),start=()=>({c:blank(),d:.05,D:5,source:.30,psf:.7,shift:0,drift:0}),mixed=[.17,.43,.57,-.15,0,0,0,0],makeState=()=>{let s=start();s.c.splice(0,8,...mixed);return s};
function val(c,u,v){
 let a=u*u,b=v*v;
 return c[0]*u+c[1]*v+c[2]*(a-b)+c[3]*2*u*v+c[4]*u*(a-3*b)+c[5]*v*(3*a-b)+c[6]*(a*a-6*a*b+b*b)+c[7]*4*u*v*(a-b)+c[8]*a+c[9]*b+c[10]*u*v+c[13]*a*u+c[14]*u*b+c[15]*a*b+c[16]*a*u*b+c[17]*u*b*b
}
const cdf=new Float64Array(8193);let q=0;for(let i=0;i<cdf.length;i++){q+=Math.exp(-.5*((i-4096)/1024)**2);cdf[i]=q}for(let i=0;i<cdf.length;i++)cdf[i]/=q;
function widthOf(y,mid,d){
 let peak=0,sum=0,m=0,k=0;for(let i=0;i<y.length;i++){if(y[i]>peak){peak=y[i];k=i}sum+=y[i];m+=(i-mid)*y[i]}
 const h=peak/2;let lo=k,hi=k;while(lo>0&&y[lo]>=h)lo--;while(hi<y.length-1&&y[hi]>=h)hi++;
 let l=(lo+(h-y[lo])/(y[lo+1]-y[lo])-mid)*d,r=(hi-(h-y[hi])/(y[hi-1]-y[hi])-mid)*d;
 let tail=false;for(let i=0;i<y.length;i++)if((i<lo||i>hi)&&y[i]>h)tail=true;
 function pct(frac){let a=0;for(let i=0;i<y.length;i++){a+=y[i];if(a>=sum*frac)return d*(i+.5-mid-(a-sum*frac)/y[i])}return 0}
 return {peak,mean:m/sum*d,fw:r-l,l,r,tail,w90:pct(.95)-pct(.05),min:pct(.002),max:pct(.998)}
}
// The nonlinear branch integrates the quadratic transformation of a Gaussian source.
function Phi(z){
 let k=z*1024+4095.5;
 if(k<=0)return 0;if(k>=8192)return 1;
 let i=Math.floor(k);return cdf[i]+(cdf[i+1]-cdf[i])*(k-i)
}
function quadKernel(t,b,sig,blur,d){
 const div=20,delta=d/div,rad=Math.ceil((4.1*(t*sig+blur)+17*Math.abs(b)*sig*sig)/delta)+3;
 let arr=new Float64Array(2*rad+1);
 function cdfX(x){return Phi(x/sig)}
 function prob(x){
  let disc=t*t+4*b*x;if(disc<=0)return b<0?1:0;
  let a=Math.sqrt(disc),p=(-t-a)/(2*b),q=2*x/(t+a);
  return b>0?cdfX(q)-cdfX(p):1-(cdfX(p)-cdfX(q))
 }
 let count=blur?Math.min(180,Math.max(28,Math.ceil(24*blur/sig))):1,weights=[],norm=0;
 for(let j=0;j<count;j++){let v=((j+.5)/count-.5)*8,wt=Math.exp(-.5*v*v);weights.push([v*blur,wt]);norm+=wt}
 for(let i=0;i<arr.length;i++){
  let a=0,xx=(i-rad)*delta;for(let j=0;j<count;j++)a+=weights[j][1]*prob(xx-weights[j][0]);arr[i]=a/norm
 }
 return {arr,rad,div}
}
function sim(o,n=152,h=128){
 const c=o.c,d=o.d,rad=o.D/5,sig=o.source/2.354820045,noise2=(o.psf*d)**2+o.drift**2;
 const extra=c.reduce((a,b,i)=>a+(i===11||i===12||i===18?0:Math.abs(b)),0);
 const mid=Math.ceil((Math.abs(o.shift)+extra+4.2*(sig*(1+.6*Math.abs(c[11]))+Math.sqrt(noise2))+9*Math.abs(c[18])*sig*sig+.1)/d)+2,w=2*mid+1;
 let pix=new Float32Array(w*h),line=new Float64Array(w),rays=0,energy=0,e2=0,pk=0;
 let fixed=c[18]&&!c[11]?quadKernel(1,.5*c[18],sig,Math.sqrt(noise2),d):null;
 for(let a=0;a<n;a++){
  let x=(a+.5)*2/n-1,u=x*rad,scale=1024*d/Math.hypot(sig*(1+.6*c[11]*u),Math.sqrt(noise2)),rr=4096/scale+.5;
  let kernel=fixed||(c[18]?quadKernel(1+.6*c[11]*u,.5*c[18],sig,Math.sqrt(noise2),d):null);if(kernel)rr=kernel.rad/kernel.div+.5;
  for(let b=0;b<n;b++){
   let y=1-(b+.5)*2/n;if(x*x+y*y>1)continue;
   let v=y*rad,e=val(c,u,v),p=mid+(e+o.shift)/d,j=(.5-(y+.48*c[12]*u*y)/2.4)*h-.5;
   let j0=Math.floor(j),f=j-j0,off=j0*w,mn=Math.max(0,Math.ceil(p-rr)),mx=Math.min(w-1,Math.floor(p+rr)),prev=0;
   energy+=e;e2+=e*e;rays++;
   for(let i=mn;i<=mx;i++){
    let a1=Phi((i+.5-p)*scale/1024),dv=a1-prev;
    if(kernel){
     let qi=(i+.5-p)*kernel.div+kernel.rad,il=Math.floor(qi);
     a1=il<0?0:il>=kernel.arr.length-1?1:kernel.arr[il]+(qi-il)*(kernel.arr[il+1]-kernel.arr[il]);dv=a1-prev;
    }
    pix[off+i]+=dv*(1-f);pix[off+i+w]+=dv*f;line[i]+=dv;prev=a1
   }
  }
 }
 for(let a=0;a<pix.length;a++)if(pix[a]>pk)pk=pix[a];
 let rms=Math.sqrt(Math.max(0,e2/rays-(energy/rays)**2));
 return {pix,line,w,h,d,mid,pk,rms,...widthOf(line,mid,d)}
}

return {modes, start, makeState, sim, widthOf, val};
})();
if (typeof module !== 'undefined') module.exports = ZLP;
