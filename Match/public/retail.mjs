// The street-level pane is a window onto an offset spherical panorama.
// Intersect a ray with a room anchored to the building, so that walking
// past the shop changes the angle into it. Keep only the glass reflective.
export const retail=`
  vec3 retailLight=vec3(0.);
  float suite=rand2(floor(midpoint.xz*4.)+axis.xz*19.);
  float unitIndex=floor(horiz);
  float unitWidth=span/units;
  float selection=rand2(vec2(suite*25.,unitIndex*13.+2.11));
  float typeCode=floor(3.*fract(.73+selection*2.44+suite));
  vec2 surf=vec2((tileUV.x-.5)*unitWidth,wp.y);
  float trimDist=min(.5*unitWidth-abs(surf.x),min(surf.y-.29,3.08-surf.y));
  vec2 pixel=max(vec2(.002),fwidth(face));
  float pane=smoothstep(-.008,.018+pixel.y,trimDist-.147);
  float divider=abs(fract((tileUV.x-.5)*4.+.5)-.5)*unitWidth*.25;
  float bar=smoothstep(.014,.032+pixel.x*.52,divider);
  float transom=smoothstep(.018,.037+pixel.y*.5,abs(wp.y-2.55));
  float openGlass=pane*bar*transom;
  float useSuite=step(.343,selection+.18*suite)*(1.-abs(axis.y));
  // The photos have different camera heights and window orientations.
  vec3 into=normalize(vec3(dot(ray.xz,dir),ray.y,max(.02,-dot(ray,axis))));
  vec3 origin=vec3(surf.x,surf.y-1.53,-1.87);
  float b=dot(origin,into);
  float travel=-b+sqrt(max(.0,b*b+36.-dot(origin,origin)));
  vec3 target=normalize(origin+travel*into);
  float orient=typeCode==0.?.404:typeCode==1.?.247:.545;
  float angle=atan(target.x,target.z)*.15915494+orient+(suite-.5)*.26;
  vec2 hotelUV=vec2(angle,(2.-typeCode+.5+asin(clamp(target.y,-1.,1.))*.31830989)/3.);
  vec3 room=textureGrad(lobbyMap,hotelUV,dFdx(face)*vec2(.034,.024),dFdy(face)*vec2(.034,.024)).rgb;
  room*=typeCode==1.?vec3(.268,.226,.17):vec3(1.04,.873,.706);
  float shade=.52+.48*smoothstep(.14,.57,trimDist);
  vec3 reflectedShop=skyline*vec3(.36,.48,.57)*(.34+.57*graze*graze);
  vec3 glass=room*shade+reflectedShop;
  float sliver=smoothstep(.008,.035,divider)*(1.-bar);
  vec3 rim=mix(vec3(.036,.046,.052),vec3(.157,.14,.116),sliver);
  float riser=smoothstep(.0,.14,trimDist);
  vec3 masonry=texture2D(masonryMap,face*.42).rgb;
  vec3 outer=seed<.44?masonry*1.19:vec3(.055,.069,.076)*(.7+grime);
  outer*=.61+.39*smoothstep(.0,.42,wp.y);
  vec3 framing=mix(outer,rim,riser);
  float apron=step(3.18,wp.y)*step(wp.y,4.58);
  framing=mix(framing,mix(vec3(.062,.098,.101),vec3(.14,.108,.077),suite),apron);
  framing*=.77+.23*smoothstep(.0,.3,abs(wp.y-3.14));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(framing,vec3(.015,.021,.023),openGlass),useSuite);
  retailLight=glass*openGlass*useSuite*(.84+.16*grime);
  polished=mix(polished,openGlass,useSuite);
  // A warm LED reveal sits just inside the top edge of the frame.
  retailLight+=vec3(1.1,.76,.47)*useSuite*openGlass*(1.-smoothstep(.015,.042+pixel.y,abs(wp.y-2.86)));
`;

