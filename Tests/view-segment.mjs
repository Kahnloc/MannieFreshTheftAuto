// The game uses x east and z south. Evaluate horizontal protection of
// the camera-to-player segment alongside the full unmodified captures.
// A root distance is a diagnostic, not a silhouette or a visual verdict.
export function gapToView(x,z,px,pz,cx,cz){
  const u=cx-px,v=cz-pz;
  const t=Math.max(0,Math.min(1,((x-px)*u+(z-pz)*v)/Math.max(1e-12,u*u+v*v)));
  return Math.hypot(x-px-u*t,z-pz-v*t)
}
