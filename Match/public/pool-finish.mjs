// Pool coordinates are world metres. Use the same pair of scrolling swell
// samples and warped reflection in both games. The broad edge and shallow
// end are measured from the two semicircular returns of the actual coping.
export const poolSlope=`
  vec2 a=Current.xy-vec2(.5,.5);
  vec2 b=Crosswind.yx-vec2(.5,.5);
  return (a+b*.79)*.295;
`;
export const poolFinish=`
  vec2 d=P.xz+vec2(104.7,63.);
  d.y-=clamp(d.y,-7.5,7.5);
  float depth=smoothstep(0.,2.,3.1-length(d));
  vec2 t=P.xz+Slope*1.23;
  vec2 tile=abs(fract(t*4.)-.5);
  float joint=smoothstep(.44,.488,max(tile.x,tile.y));
  float caustic=1.-smoothstep(.018,.27,abs(sin(t.x*7.3+sin(t.y*5.7))+cos(t.y*4.7+t.x*1.5)));
  vec3 floorLight=mix(vec3(.042,.41,.39),vec3(.005,.19,.213),depth);
  floorLight*=.87+.32*caustic+.13*joint;
  vec3 ray=reflect(-V,normalize(vec3(Slope.x,1.,Slope.y)));
  // Evaluate the reflection against the east edge of the pool gallery.
  vec3 imp=P+ray*((-96.-P.x)/max(.025,ray.x));
  float panel=step(.0,ray.x)*(1.-smoothstep(21.2,21.7,imp.y))*(1.-smoothstep(6.6,7.,abs(imp.z+63.)));
  float post=1.-smoothstep(.023,.045,abs(fract((imp.z+63.)/2.)-.5));
  float night=smoothstep(.1,.94,Phase);
  vec3 sky=mix(vec3(.39,.61,.78),vec3(.085,.046,.128),night);
  vec3 mirror=mix(sky,mix(vec3(.08,.122,.147),vec3(.64,.49,.27),post),panel);
  float fresnel=.065+.64*pow(1.-clamp(dot(V,normalize(vec3(Slope.x,1.,Slope.y))),0.,1.),4.);
  float spark=pow(max(0.,dot(ray,normalize(vec3(-85.,73.,68.)))),420.);
  return mix(floorLight*(1.-.47*night),mirror,fresnel)+vec3(1.,.91,.68)*spark*2.8*(1.-night);
`;
