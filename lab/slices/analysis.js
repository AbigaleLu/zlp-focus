'use strict';
const SliceAnalysis = (() => {
  const kernel = typeof module !== 'undefined' ? require('../shared/model.js') : ZLP;
  // Total variance = mean within-row variance + variance of row centroids.
  // Empty detector margins have zero weight, including in the ROI percentage.
  function analyze(r) {
    const rows=[];
    let sum=0, first=0, second=0, intra=0;
    for(let j=0;j<r.h;j++) {
      let n=0,m=0,q=0;
      for(let i=0;i<r.w;i++) {
        const y=r.pix[j*r.w+i], x=(i-r.mid)*r.d;
        n+=y; m+=x*y; q+=x*x*y;
      }
      const mean=n?m/n:null, variance=n?Math.max(0,q/n-mean**2):null;
      rows.push({n,mean,variance});
      if(!n)continue;
      sum+=n; first+=m; second+=q; intra+=n*variance;
    }
    const start=rows.findIndex(row=>row.n>0);
    const stop=rows.length-rows.slice().reverse().findIndex(row=>row.n>0);
    const mean=first/sum;
    const between=rows.reduce((total,row)=>total+row.n*(row.mean-mean)**2,0)/sum;
    return {start,stop,rows,sum,within:intra/sum,between,total:second/sum-mean**2};
  }
  function section(r,a,center,count) {
    const length=Math.min(Math.max(1,Math.round(count)),a.stop-a.start);
    const top=Math.max(a.start,Math.min(a.stop-length,Math.round(center-length/2)));
    const bottom=top+length;
    const line=new Float64Array(r.w);
    let sum=0;
    for(let j=top;j<bottom;j++){
      sum+=a.rows[j].n;
      for(let i=0;i<r.w;i++)line[i]+=r.pix[j*r.w+i];
    }
    return {line,mid:r.mid,d:r.d,top,bottom,center:top+length/2,share:sum/a.sum,
      ...kernel.widthOf(line,r.mid,r.d)};
  }
  return {analyze,section};
})();
if (typeof module !== 'undefined') module.exports=SliceAnalysis;
