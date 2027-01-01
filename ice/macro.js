// The same wall of ice seen from further and further away, from nanometres to a millimetre.
// Thickness and time come from growth.js. Everything here is a picture: one ray per pixel through water and ice, cut open at the plane z = 0.
// Lengths in the shader are in units of the camera distance, so the picture works at every scale.
import * as THREE from 'three';
import { onLight } from '../common/backdrop.js';
import { makeLayer } from './layer.js';

const STEEL = 1.1e-3; // m
const GRAIN = 25e-6; // m
const FRAG = `
precision highp float;
uniform vec2 res; uniform vec3 ro; uniform mat3 cam; uniform float tanHalf;
uniform float light;  // 1 = white background
uniform float H;      // thickness of the ice
uniform float X;      // distance from the steel to x = 0
uniform float HX;     // front of the ice: H - X, exact also where both are huge
uniform float W;      // thickness of the steel
uniform float grain;  // camera distance in grains of the metal
uniform vec2 zoom;    // whole and fractional part of log2(camera distance)
uniform float cloudy; // strength of the pattern in the ice; it only shows that the camera moves, bubbles do not form this close to the steel

float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
// detail fixed to the ice while the camera draws back: coarse patterns shrink and new ones take their place
float detail(vec3 p){ float s=0.,w=0.;
  for(int i=0;i<4;i++){ float k=float(i)-zoom.y; float a=smoothstep(-1.,.4,k)*(1.-smoothstep(2.,3.,k));
    s+=a*noise(p*exp2(5.-k)+mod(zoom.x+float(i),64.)*17.3); w+=a; } return s/w; }

float panel(vec3 d,vec3 c,vec2 s){ vec3 w=normalize(c),u=normalize(cross(vec3(0,1,0),w)),v=cross(w,u); float k=dot(d,w); if(k<=0.)return 0.;
  vec2 q=abs(vec2(dot(d,u),dot(d,v))/k)-s; return 1.-smoothstep(-.35,.35,max(q.x,q.y)); }
vec3 room(vec3 d){ vec3 c=mix(vec3(.010,.030,.065),vec3(.05,.12,.21),smoothstep(-.5,.7,d.y));
  c+=vec3(.55,.80,1.)*.10*panel(d,vec3(.1,.12,-1.),vec2(.9,.5)); // light behind the tank
  c+=vec3(1.,.97,.9)*1.5*panel(d,vec3(.5,1.,.35),vec2(.35,.3)); return c; } // light above
vec3 plate(vec3 p,vec3 n,vec3 d){ float g=noise(vec3(p.y*260.,p.z*6.,3.))*.5+noise(vec3(p.y*70.,p.z*3.,7.))*.5;
  vec3 r=reflect(d,normalize(n+vec3(0,(g-.5)*.16,0)));
  vec3 c=vec3(.30,.35,.40)*(.42+.35*max(dot(n,normalize(vec3(.4,.8,.6))),0.))+room(r)*.42; return c*(.86+.28*g); }
// grains of the metal, 25 micrometres wide
vec2 h2(vec2 p){ return vec2(hash(vec3(p,1.)),hash(vec3(p,2.))); }
vec3 steelCut(vec2 p){ vec2 q=p*grain,c=floor(q),best=vec2(0); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=c+vec2(x,y),r=g+h2(g)-q; float m=length(r); if(m<a){ b=a; a=m; best=g; } else b=min(b,m); }
  float show=1.-smoothstep(15.,60.,grain); float line=1.-smoothstep(.0,.05,b-a);
  return vec3(.31,.335,.36)*(1.+show*(.34*(hash(vec3(best,5.))-.5)-.45*line))*(.95+.1*noise(vec3(p*60.,2.))); }
float front(vec2 q){ return HX+min(H,.35)*.10*(detail(vec3(q,0.))-.5); }

vec3 inside(vec3 p,vec3 d,float jit){
  bool steel=d.x<0.; float len=steel?(p.x+X)/-d.x:1e3; if(len<1e-3) return plate(p,vec3(1,0,0),d)*.8; // the edge where the cut meets the steel
  float s0=p.x<front(p.yz)?1.:0.;                       // starts in the ice?
  float tc=(HX-p.x)/d.x; for(int i=0;i<2;i++) tc=(front((p+d*clamp(tc,0.,min(len,50.))).yz)-p.x)/d.x;
  bool cross_=tc>0.&&tc<len; vec2 ice=s0>.5?vec2(0.,cross_?tc:len):(cross_?vec2(tc,len):vec2(0.));
  vec3 glint=vec3(0);
  if(cross_){ vec3 c=p+d*tc; float e=.006; // the front of the ice, drawn a little stronger than it is
    float f=front(c.yz); vec3 nf=normalize(vec3(1.,-(front(c.yz+vec2(e,0))-f)/e*1.6,-(front(c.yz+vec2(0,e))-f)/e*1.6));
    if(dot(nf,d)>0.) nf=-nf; float fr=pow(1.-abs(dot(nf,d)),3.);
    glint=room(reflect(d,nf))*(.05+.38*fr)+vec3(.35,.6,.75)*.10; }
  vec3 col=steel?plate(p+d*len,vec3(1,0,0),d)*vec3(.72,.86,.95):mix(room(d)*.4,vec3(1.15,1.2,1.25),light);
  float depth=min(len,9.); // tint: stronger than in reality at this size
  col*=exp(-vec3(.42,.13,.07)*min(depth,4.)); col+=vec3(.012,.055,.095)*(1.-exp(-min(depth,4.)*.7))*.7;
  col=mix(col,col+glint,cross_?1.:0.);
  float n0=ice.x,n1=min(ice.y,ice.x+1.6);
  if(n1>n0){ const int N=18; float dt=(n1-n0)/float(N),tr=1.; vec3 sum=vec3(0);
    for(int i=0;i<N;i++){ vec3 q=p+d*(n0+dt*(float(i)+jit));
      float x=max(q.x+X,0.)/H; float fast=1./(x+.12);           // the ice near the plate froze fastest
      float streak=detail(vec3(q.x*.22,q.yz*1.5));            // drawn out along the growth
      float white=smoothstep(.50,.80,streak)*fast*cloudy;
      float dens=2.3+white*1.2;
      float k=exp(-dens*dt); vec3 lit=mix(vec3(.28,.52,.70),vec3(.80,.90,.96),clamp(white*.6,0.,1.))*(.62+.55*smoothstep(-.6,.6,q.y/1.));
      sum+=tr*(1.-k)*lit; tr*=k; }
    col=col*tr+sum; }
  // the wall of ice runs on into the dark of the water
  if(s0<.5) col=mix(mix(vec3(.012,.055,.12),vec3(.5,.85,1.15),light),col,exp(-.75*max((cross_?tc:len)-.25,0.)));
  return col; }

void main(){
  vec2 uv=(2.*gl_FragCoord.xy-res)/res.y; vec3 d=normalize(cam*vec3(uv*tanHalf,-1.));
  float jit=hash(vec3(gl_FragCoord.xy,1.));
  // the cut through steel, ice and water is the plane z = 0
  float t=-ro.z/d.z; vec3 col=room(d);
  if(t>0.){ vec3 p=ro+d*t;
    if(p.x<-X) col=p.x>-X-W?steelCut(p.xy+vec2(X,0.)):vec3(.05,.065,.085);
    else { vec3 n=vec3(0,0,1); float side=p.x-front(p.yz); float f=.02+.98*pow(1.-max(dot(-d,n),0.),5.); col=mix(inside(p,refract(d,n,1./1.33),jit),room(reflect(d,n)),f);
      // far from the steel: the edge of the ice drawn as a line, as in the picture of the tray, and the water darker
      float far=smoothstep(.0,.03,X); col*=1.-.45*far*smoothstep(0.,.02,side);
      col+=far*vec3(.45,.62,.70)*(1.-smoothstep(.002,.006,abs(side))); } }
  col=1.-exp(-col*1.55); gl_FragColor=vec4(pow(col,vec3(1./2.2))+(jit-.5)/255.,1.);
}`;

export function makeMacro(canvas) {
  const uniforms = Object.fromEntries(
    Object.entries({ res: new THREE.Vector2(), ro: new THREE.Vector3(), cam: new THREE.Matrix3(), tanHalf: 0, H: 0, X: 0, HX: 0, W: 0, grain: 0, zoom: new THREE.Vector2(), cloudy: 0 }).map(([k, value]) => [k, { value }])
  );
  uniforms.light = onLight;
  const layer = makeLayer(canvas, new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FRAG }));
  const u = (k) => uniforms[k].value;
  return {
    layer,
    // h: thickness (m), dist: distance of the camera (m), target (m, from the plate at mid-height of the front pane), camera: gives the direction
    // from: distance from the plate (m) at which x = 0 lies
    render({ h, from, dist, target, camera, arm }) {
      uniforms.H.value = h / dist;
      uniforms.X.value = from / dist;
      uniforms.HX.value = (h - from) / dist;
      uniforms.W.value = STEEL / dist;
      uniforms.grain.value = dist / GRAIN;
      const e = Math.log2(dist) + 64;
      u('zoom').set(Math.floor(e), e - Math.floor(e));
      uniforms.cloudy.value = THREE.MathUtils.clamp(0.36 / (1 + h / 2.5e-3), 0.04, 0.4);
      u('ro').copy(target).divideScalar(dist).add(arm);
      layer.draw(camera);
    },
  };
}
