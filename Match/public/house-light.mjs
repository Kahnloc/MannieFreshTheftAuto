// Surface-to-source diffuse light and grazing highlights shared by both
// clients. Metres in east, up, south. Phase is 0 day, 1 dusk, 2 night.
// Masks limit each source to its footprint so it does not light neighbours.
export const houseFill=`
  vec3 bounceResult=vec3(0.,0.,0.);
  float grazing=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
  vec2 local=P.xz-vec2(-39.5,39.5);
  float height=smoothstep(.2,1.46,P.y);
  vec3 warm=vec3(1.,.68,.445);
  if(abs(local.x)<17.4&&abs(local.y)<16.9&&P.y<4.45){
    float side=smoothstep(6.6,9.,abs(local.x));
    float aisle=side*(1.-smoothstep(8.4,10.,local.y));
    float zone=side-aisle;
    vec3 toTable=vec3(sign(local.x)*14.42,1.105,sign(local.y)*3.32)-vec3(local.x,P.y,local.y);
    float shade=1.-smoothstep(.16,2.26,length(toTable));
    float diffuse=max(0.,.27+.72*dot(N,normalize(toTable)));
    vec2 overhead=vec2(sign(local.x)*11.94,-9.+4.02*clamp(floor((local.y+11.01)/4.02),0.,4.));
    vec3 lamp=vec3(overhead.x-local.x,2.71-P.y,overhead.y-local.y);
    float spot=.92*max(0.,.19+.81*dot(N,normalize(lamp)))/(1.+.57*dot(lamp,lamp));
    float spill=clamp(-sign(local.x)*N.x+.14,0.,1.);
    vec3 club=vec3(.94,.108,.35)*spill*(.07+.22*grazing);
    bounceResult+=aisle*(Pigment*(warm*(.11+spot+.69*diffuse*shade)+club)+.06*grazing*warm*shade);
    float sky=(1.-step(.5,Phase))*smoothstep(.5,1.55,P.y)*max(0.,.17-N.x);
    bounceResult+=zone*Pigment*(vec3(.60,.78,.92)*sky*.34+warm*.136);
    bounceResult*=.36+.64*height;
  }
  if(P.x< -56.8&&P.x> -80.&&P.z>32.&&P.z<67.&&Phase<.5){
    vec3 sky=vec3(-67.4,6.38,49.55)-P;
    float shade=(1.-smoothstep(6.4,16.9,length(sky)))*(.3+.7*height);
    float key=max(0.,dot(N,normalize(sky)));
    bounceResult+=shade*vec3(.87,.935,1.)*(Pigment*(.14+.48*key)+.145*grazing);
  }
  if(Phase>.5&&P.z< -14.&&P.x< -10.){
    // Area fill from both sides of the L-shaped shop window. Preserve
    // separation between light cast by the display and the pink curb.
    vec2 d=max(P.xz+vec2(21.54,24.55),vec2(0.,0.));
    float mask=(1.-smoothstep(3.,10.3,length(d)))*smoothstep(-59.,-55.,min(P.x,P.z));
    vec3 key=normalize(vec3(-d.x,1.79-P.y+.34,-d.y));
    float soft=max(0.,.39+.61*dot(N,key));
    float street=max(0.,dot(N,normalize(vec3(d.x,.2,d.y))));
    vec3 cool=vec3(.33,.67,.99)*street;
    vec3 wrap=(warm*(.18+.78*soft)+.27*cool)*(.49+.51*height);
    bounceResult+=mask*(Pigment*wrap+(.06*warm*soft+.069*cool)*grazing);
  }
  if(P.x>17.1&&P.x<21.5){
    float dz=P.z+32.88;
    vec3 lamp=vec3(19.21-P.x,1.016-P.y,sign(dz)*7.97-dz);
    float shade=1.-smoothstep(.45,1.95,length(lamp));
    float down=max(.05,.29+.71*dot(N,normalize(lamp)));
    float pool=smoothstep(.54,1.11,P.y)*shade;
    bounceResult+=pool*(Pigment*warm*(.16+down*.63)+grazing*.077*warm);
  }
  return bounceResult;
`;

// Brass sees both the copper pendant line and tall lamps in the aisle.
export const brassFill=`
  vec2 hall=P.xz-vec2(-39.5,39.5);
  float aisle=smoothstep(6.,8.4,abs(hall.x))*(1.-smoothstep(8.,10.,hall.y));
  aisle*=(1.-smoothstep(16.,17.4,abs(hall.x)))*smoothstep(-17.,-15.,hall.y);
  vec3 ray=reflect(-V,N);
  vec2 hit=hall+ray.xz*(2.71-P.y)/max(.035,ray.y);
  vec2 d=vec2(abs(hit.x)-11.94,hit.y+9.-4.02*clamp(floor((hit.y+11.01)/4.02),0.,4.));
  float disc=exp(-dot(d,d)*1.13)*smoothstep(.02,.22,ray.y);
  float stripe=pow(abs(ray.x),17.)*(.3+.7*abs(ray.z));
  float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),4.);
  vec3 accent=vec3(.38,.061,.055)*rim*max(0.,-sign(hall.x)*ray.x);
  return aisle*(accent+(Pigment+.11)*vec3(1.,.785,.51)*(.085+disc*1.39+stripe*.51+.28*rim));
`;
