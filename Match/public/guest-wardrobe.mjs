// Crowd only. Use the same bind-pose coordinate and linear-light transfer
// in both clients. 0..143 store height from 0.72 m in 8 mm steps. Hands
// keep their independent 160..255 occlusion range and never touch the dye.
export function clothByte(y,mask){
  return mask>.60?Math.round(255*mask):Math.min(143,Math.max(0,Math.round((y-.72)*125)))
}

export const wardrobe=`
  if(Code>.60)return Skin*clamp((255.*Code-160.)/95.,.18,1.);
  float y=.72+2.04*Code;
  float L=dot(Photo,vec3(.2126,.7152,.0722));
  float red=Photo.r+.002;
  float green=Photo.g+.002;
  float blue=Photo.b+.002;
  float dye=1.;
  float gain=1.;
  float hat=0.;
  float startY=.95;
  float neck=1.552;
  // Cut by the actual texel at the neck, armholes and cap edges. The
  // chest graphic, skin and tattoos retain their original colour.
  if(Style<.5){
    dye=smoothstep(.48,.73,blue/red)*smoothstep(.045,.19,L);
    gain=1.18;
    hat=smoothstep(1.615,1.68,y)*smoothstep(1.9,3.5,red/green);
  }else if(Style<1.5){
    dye=smoothstep(1.62,2.42,red/green)*smoothstep(1.48,2.09,green/blue);
    gain=4.5;
    startY=.994;
    neck=1.542;
  }else if(Style<2.5){
    dye=1.-smoothstep(1.32,1.72,red/green)*smoothstep(1.34,1.46,y);
    gain=3.12;
    startY=.982;
    neck=1.574;
  }else if(Style<3.5){
    dye=smoothstep(.45,.655,blue/red)*smoothstep(.066,.25,L);
    gain=1.29;
    startY=1.073;
    neck=1.548;
  }else if(Style<4.5){
    dye=smoothstep(1.08,1.43,green/red);
    gain=8.45;
    neck=1.584;
    hat=smoothstep(1.604,1.68,y)*dye;
  }else{
    dye=smoothstep(1.24,2.6,blue/red);
    gain=1.88;
    startY=1.14;
    neck=1.519;
  }
  float zone=smoothstep(startY-.018,startY+.013,y)*(1.-smoothstep(neck-.012,neck+.024,y));
  float fold=clamp(L*gain,.0,1.36);
  vec3 cotton=Hue*(.83*fold+.17*sqrt(fold));
  // Narrow woven chest bands follow the rest pose through every motion,
  // including the compact native tracks. Fade subpixel stripes at range.
  float footprint=max(.001,fwidth(y));
  float band=abs(y-1.254);
  float stripe=(1.-smoothstep(.011,.014+footprint,band))+
    (1.-smoothstep(.003,.005+footprint,abs(band-.029)));
  float piping=(1.-smoothstep(.008,.021,footprint))*step(Hue.r+.12,Hue.b);
  cotton=mix(cotton,vec3(.82,.74,.58)*fold,clamp(stripe*piping,0.,1.)*.77);
  vec3 dyed=mix(Photo,cotton,.93*zone*dye);
  vec3 accent=Hue.brg*(.09+1.51*sqrt(max(.0,L)));
  return mix(dyed,accent,.87*hat);
`;
