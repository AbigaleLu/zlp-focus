'use strict';
const ScanGrid=(()=>{
  const kernel=typeof module!=='undefined'?require('../shared/model.js'):ZLP;
  const N=21;
  const keys=['fw','w90','rms'];
  function axis(center,fine){
    // Use integer hundredths on both grids. Slide the whole fine window inwards at an edge.
    const lo=fine?Math.max(-100,Math.min(60,Math.round(center*100)-20)):-100;
    return Array.from({length:N},(_,i)=>(lo+i*(fine?2:10))/100);
  }
  function plan(state,pair,fine){
    const s={...state,c:[...state.c]};
    const [i,j]=pair;
    return {s,i,j,x:axis(s.c[i],fine),y:axis(s.c[j],fine)};
  }
  function row(plan,j){
    const s={...plan.s,c:[...plan.s.c]};
    const y=plan.y[j];
    s.c[plan.j]=y;
    return plan.x.map(x=>{
      s.c[plan.i]=x;
      const {fw,w90,rms,tail}=kernel.sim(s);
      return {x,y,fw,w90,rms,tail};
    });
  }
  function range(points,key,origin){
    const min=Math.min(...points.map(p=>p[key]));
    const max=Math.max(...points.map(p=>p[key]));
    const candidates=points.filter(p=>Math.abs(p[key]-min)<1e-10);
    const distance=p=>(p.x-origin[0])**2+(p.y-origin[1])**2;
    candidates.sort((a,b)=>distance(a)-distance(b));
    return {min,max,best:candidates[0],ties:candidates.length};
  }
  return {N,keys,plan,row,range};
})();
if(typeof module!=='undefined')module.exports=ScanGrid;
