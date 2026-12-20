// Strada GT rear wing. Length, width and height below are measured from
// the fitted shell in metres. The stamped panel is continuous across the
// texture islands but the separate rolled wheel lip needs a hard edge.
// Only alter the tangent plane. Keep the scan, paint UVs and axle pivots.
const ease=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
export function finishStrada(body,edits){
  const {position:p,normal:n}=body.attributes;
  if(!n)return;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=Math.abs(x);
    if(z< -1.926||z>-.69||w<.715||y<.488||y>1.045)continue;
    const side=Math.sign(x),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    if(side*nx<=.55)continue;
    // At the arch the fender rolls onto a narrow flat face. Keep the
    // leading edge of that roll and the recess behind the light intact.
    const along=z+1.247;
    const radius=Math.hypot(along,y-.41);
    const flank=ease(-1.926,-1.823,z)*(1-ease(-.91,-.69,z));
    const arch=ease(.417,.493,radius);
    const crown=ease(.488,.704,y)*(1-ease(.952,1.045,y));
    const weight=flank*arch*crown*ease(.55,.78,side*nx)*ease(.69,.77,w);
    if(weight<.002)continue;
    // Surface slopes fitted to the upper belt and the two longitudinal
    // shoulders. The taper is steeper aft of the wheel than ahead of it.
    const dy=y-.77;
    const taper=along*(.665+.168*along+.56*dy);
    const rise=(.299+1.94*dy+1.62*dy*dy)*(1-.69*along*along);
    const k=weight/Math.hypot(1,rise,taper);
    const a=(1-weight)*nx+side*k,b=(1-weight)*ny+rise*k,c=(1-weight)*nz+taper*k;
    const m=1/Math.hypot(a,b,c);
    n.setXYZ(i,a*m,b*m,c*m);
    // Sparse normals in Unreal forward/right/up order for the offline
    // exporter. Never put extra mesh sections in the renderer.
    edits?.push(i,Math.round(c*m*1e5),Math.round(-a*m*1e5),Math.round(b*m*1e5));
  }
}
