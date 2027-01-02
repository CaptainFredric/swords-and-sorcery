// One frame for simulation, effects and the camera. Positive pitch raises the point.
const project=.72, interval=60/450, beats=18;
// Centre contact on each beat so the leading edge has reached the first target.
const strikes=Object.freeze(Array.from({length:beats},(_,i)=>project+(i+.5)*interval));
export const REGALIA = Object.freeze({
  project, strikes, gather:project+beats*interval, lift:3.29, cut:3.39, free:3.81,
  near:12, far:28, width:1.85, interval, turn:1.25, film:1.08,
});
export const clamp01=x=>Math.max(0,Math.min(1,x));
export function bladeFrame(a,t) {
  const r=REGALIA, progress=clamp01((t-r.project)/(r.gather-r.project));
  const pitch=a.pitch??0, end=Math.PI/2;
  const elevation=pitch+(end-pitch)*clamp01((t-r.lift)/(r.cut-r.lift));
  const length=(r.near+(r.far-r.near)*progress)*clamp01((t-r.project)/interval);
  return {length,elevation,end,way:{x:-Math.sin(a.yaw)*Math.cos(elevation),y:Math.sin(elevation),z:-Math.cos(a.yaw)*Math.cos(elevation)}};
}
export function inBlade(a,base,p,t,previous=t) {
  const {length,elevation}=bladeFrame(a,t);
  const low=bladeFrame(a,previous).elevation;
  const x=p.x-base.x,z=p.z-base.z,y=p.y-base.y-.17;
  const forward=-x*Math.sin(a.yaw)-z*Math.cos(a.yaw);
  const side=x*Math.cos(a.yaw)-z*Math.sin(a.yaw);
  // Nearest point in the angular interval traversed since the preceding tick.
  const angle=Math.max(low,Math.min(elevation,Math.atan2(y,forward)));
  const along=forward*Math.cos(angle)+y*Math.sin(angle);
  const height=y*Math.cos(angle)-forward*Math.sin(angle);
  return along>=0 && along<=length+.35 && Math.abs(side)<=REGALIA.width+.35 &&
    Math.abs(height)<=(t>=REGALIA.lift?1.05:1.85-.55*along/(length||1));
}
export function swordsOnly(room,p,now) {
  if(!p)return false;
  return room.emblems?.some(e=>now<e.until && Math.abs(e.point.y-p.position.y)<2.4 &&
    Math.hypot(p.position.x-e.point.x,p.position.z-e.point.z)<=e.radius) ?? false;
}
