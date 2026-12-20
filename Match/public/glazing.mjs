import {officeDetail} from './office-detail.mjs';
export const utils=`
  float rand2(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  vec2 pano(vec3 dir){return vec2(atan(dir.z,dir.x)*.15915494+.5,asin(clamp(dir.y,-1.,1.))*.31830989+.5);}
`;

// Recessed offices for the curtain wall batches. One slab intersection
// selects a wall, carpet, or the suspended ceiling behind each pair of panes.
// All coordinates are in metres. No extra meshes or transparent sorting.
export const officePanes=`
  vec2 cell=floor(grid),local=fract(grid),aa=min(vec2(.18),fwidth(grid)*.6);
  float choice=rand2(cell+midpoint.xz);
  float row=rand2(vec2(midpoint.z,cell.y+midpoint.x));
  vec2 halfPane=vec2(fract(grid.x*2.),local.y);
  vec2 rim=min(halfPane,1.-halfPane);
  vec2 border=smoothstep(vec2(.013,.01)-aa,vec2(.024,.023)+aa,rim);
  vec3 viewRay=normalize(wp-cameraPosition);
  float cosV=clamp(abs(dot(viewRay,axis)),.04,1.);
  float grazing=pow(1.-cosV,3.);
  vec2 slope=vec2(dot(viewRay.xz,tangent),viewRay.y)/(scale*cosV);
  vec2 bayPitch=slope, bayUV=local, bayID=cell, bayFootprint=aa;
  float baySeed=seed*7.35;
  ${officeDetail}
  vec2 tBox=mix(local,1.-local,step(vec2(0.),slope))/max(vec2(.0001),abs(slope));
  float depth=min(4.6,min(tBox.x,tBox.y));
  vec2 atWall=clamp(local+slope*depth,0.,1.);
  float onEnd=step(4.599,depth);
  float onTop=(1.-onEnd)*step(tBox.y,tBox.x)*step(.5,atWall.y);
  float onFloor=(1.-onEnd)*step(tBox.y,tBox.x)*step(atWall.y,.5);
  float atSide=(1.-onEnd)*(1.-onTop-onFloor);
  float separation=mix(atWall.x,depth/4.6,atSide);
  float lit=step(.77,choice*.68+row*.32);
  float curtain=rand2(cell.yx+midpoint.zx*1.72);
  float ceilingLight=(1.-smoothstep(.067,.08,abs(fract(atWall.x*2.)-.5)))*
      (1.-smoothstep(.26,.28,abs(fract(depth*.51)-.45)))*onTop;
  float frame=abs(fract(separation*2.)-.5);
  float recess=step(frame,.24)*step(.21,atWall.y)*step(atWall.y,.73);
  float surround=1.-.45*recess*(atSide+onEnd);
  vec3 lamp=mix(vec3(1.,.79,.51),vec3(.79,.88,1.),row);
  vec3 room=mix(vec3(.041,.062,.078),lamp*.142,lit)*(.98-.59*onFloor-.41*atSide)*surround;
  room*=.42+.57*smoothstep(0.,.28,depth);
  room+=lamp*ceilingLight*(.095+.96*lit);
  // Individual roller blinds sit slightly behind the pane.
  float slatV=local.y+slope.y*.115;
  float slats=.89+.11*cos(slatV*159.)*(1.-smoothstep(.007,.024,fwidth(grid.y)));
  float drop=1.58-1.37*curtain;
  float blind=smoothstep(drop-aa.y,drop+.013+aa.y,slatV);
  room=mix(room,mix(vec3(.118,.14,.148),vec3(.237,.212,.165),row)*slats,blind);
  float sheet=rand2(vec2(floor(2.*grid.x),cell.y)+midpoint.zx);
  vec3 ray=reflect(viewRay,axis);
  // Slight bowing breaks up straight reflected lines at panel joints.
  ray.y+=.009*(sheet-.5)+.003*sin(halfPane.x*6.283);
  ray.xz+=tangent*(.012*halfPane.x-.006);
  ray=normalize(ray);
  vec3 city=texture2D(urbanMap,pano(normalize(vec3(ray.x,ray.y*.79,ray.z)))).rgb;
  vec3 skyLight=mix(vec3(.96,.88,.77),vec3(.25,.50,.83),smoothstep(.04,.76,ray.y));
  vec3 reflection=mix(min(city,vec3(1.95)),skyLight,.51*smoothstep(.04,.46,ray.y));
  vec3 coating=mix(vec3(.51,.74,.79),vec3(.82,.79,.71),smoothstep(.4,.94,seed));
  coating*=mix(vec3(.92,.99,1.03),vec3(.77,.84,.96),sheet);
  // Spandrels sit over each floor slab, with a narrow horizontal transom.
  float slab=mix(.14,.31,step(.56,seed));
  float split=abs(local.y-1.+slab);
  float band=smoothstep(1.-slab-aa.y,1.-slab+.012+aa.y,local.y);
  float rail=smoothstep(.002-aa.y,.011+aa.y,split);
  float polished=border.x*border.y*rail*(1.-abs(axis.y));
  float reveals=mix(.45,1.,smoothstep(0.,.19,rim.y))*mix(.65,1.,smoothstep(0.,.12,rim.x));
  float dirt=texture2D(concreteMap,face*vec2(.27,.087)).g;
  room*=bayShade*bayRecess;
  vec3 glassColor=mix(room*reveals,diffuseColor.rgb*.50,band);
  vec3 trim=mix(vec3(.055,.067,.071),vec3(.31,.287,.245),step(.64,seed));
  float bevel=smoothstep(.002,.016,rim.x);
  vec3 backing=mix(trim*(.55+.85*bevel),glassColor,polished);
  diffuseColor.rgb=mix(backing,diffuseColor.rgb,abs(axis.y))*(.862+.364*dirt);
  vec3 paneLight=reflection*coating*polished*(.30+.53*grazing+.19*sheet)*(1.-.23*band);
  paneLight+=(room*.43+bayStrip*.39)*polished*(1.-band);
`;

export const offices=`
  vec2 tangent=vec2(axis.z,-axis.x);
  float span=max(1.,abs(dot(tangent,dims.xz)));
  float seed=rand2(midpoint.xz*.753);
  float bays=max(1.,floor(span/(3.31+1.18*seed)+.5));
  vec2 scale=vec2(span/bays,3.4);
  vec2 grid=vec2((dot(wp.xz-midpoint.xz,tangent)/span+.5)*bays,(wp.y-4.6)/scale.y);
  ${officePanes}
`;
