// The same wall of ice seen from further and further away, up to a glass tank of water 14 mm wide.
// Thickness and time come from growth.js. Everything here is a picture: one ray per pixel through tank, water and ice.
// Lengths in the shader are in units of the camera distance, so the picture works at every scale.
import * as THREE from 'three';

export const TANK = [14e-3, 10e-3, 6e-3]; // m: length away from the plate, height, depth
const FRAG = `
precision highp float;
uniform vec2 res; uniform vec3 ro; uniform mat3 cam; uniform float tanHalf;
uniform float H;      // thickness of the ice
uniform vec3 tank;    // size of the water
uniform float rise;   // water level above the start
uniform vec2 zoom;    // whole and fractional part of log2(camera distance)
uniform float macro;  // 0 = far too small to see, 1 = real things around
uniform float cloudy; // how fast the ice froze at a distance of one thickness: fast ice holds more bubbles

float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
// detail fixed to the ice while the camera draws back: coarse patterns shrink and new ones take their place
float detail(vec3 p){ float s=0.,w=0.;
  for(int i=0;i<4;i++){ float k=float(i)-zoom.y; float a=smoothstep(-1.,.4,k)*(1.-smoothstep(2.,3.,k));
    s+=a*noise(p*exp2(5.-k)+mod(zoom.x+float(i),64.)*17.3); w+=a; } return s/w; }

vec2 box(vec3 o,vec3 d,vec3 a,vec3 b,out vec3 n){ vec3 t0=(a-o)/d,t1=(b-o)/d,lo=min(t0,t1),hi=max(t0,t1);
  float n0=max(max(lo.x,lo.y),lo.z),f0=min(min(hi.x,hi.y),hi.z);
  n=-sign(d)*step(vec3(n0),lo); return vec2(n0,f0); }
float panel(vec3 d,vec3 c,vec2 s){ vec3 w=normalize(c),u=normalize(cross(vec3(0,1,0),w)),v=cross(w,u); float k=dot(d,w); if(k<=0.)return 0.;
  vec2 q=abs(vec2(dot(d,u),dot(d,v))/k)-s; return 1.-smoothstep(-.35,.35,max(q.x,q.y)); }
vec3 room(vec3 d){ vec3 c=mix(vec3(.010,.030,.065),vec3(.05,.12,.21),smoothstep(-.5,.7,d.y));
  c+=vec3(.55,.80,1.)*mix(.10,.34,macro)*panel(d,vec3(.1,.12,-1.),vec2(.9,.5)); // light behind the tank
  c+=vec3(1.,.97,.9)*1.5*panel(d,vec3(.5,1.,.35),vec2(.35,.3)); return c; } // light above
vec3 table(vec3 p,vec3 d){ vec3 q=p-vec3(tank.x*.5,0,-tank.z*.5); vec2 e=max(abs(q.xz)-tank.xz*.5,0.); float r=length(e)/tank.y;
  vec3 c=vec3(.020,.045,.080)*(1.+.5*noise(vec3(p.xz*90./tank.y,1.)));
  c*=1.-.65*exp(-3.*r); c+=vec3(.10,.17,.22)*exp(-1.6*length(q.xz-vec2(0,tank.z*.9))/tank.y); // shade and light thrown by the tank
  float far=length(q.xz)/tank.y; return mix(room(vec3(d.x,abs(d.y)*.2,d.z))*.35,c,exp(-.12*far*far)); }
vec3 around(vec3 o,vec3 d){ if(d.y<-.001){ float t=(-tank.y*.5-o.y)/d.y; if(t>0.) return mix(room(d),table(o+d*t,d),macro); } return room(d); }
vec3 plate(vec3 p,vec3 n,vec3 d){ float g=noise(vec3(p.y*260.,p.z*6.,3.))*.5+noise(vec3(p.y*70.,p.z*3.,7.))*.5;
  vec3 r=reflect(d,normalize(n+vec3(0,(g-.5)*.16,0)));
  vec3 c=vec3(.30,.35,.40)*(.42+.35*max(dot(n,normalize(vec3(.4,.8,.6))),0.))+room(r)*.42; return c*(.86+.28*g); }
float front(vec2 q){ return H*(1.+.10*(detail(vec3(q,0.))-.5)); }

vec3 inside(vec3 p,vec3 d,vec3 a,vec3 b,float jit){
  vec3 n; vec2 t=box(p+d*1e-4,d,a,b,n); float len=max(t.y,0.);
  if(len<1e-3) return plate(p,vec3(1,0,0),d)*.8; // the edge where the pane meets the plate
  float s0=p.x<front(p.yz)?1.:0.;                       // starts in the ice?
  float tc=(H-p.x)/d.x; for(int i=0;i<2;i++) tc=(front((p+d*clamp(tc,0.,len)).yz)-p.x)/d.x;
  bool cross_=tc>0.&&tc<len; vec2 ice=s0>.5?vec2(0.,cross_?tc:len):(cross_?vec2(tc,len):vec2(0.));
  vec3 bend=d; vec3 glint=vec3(0);
  if(cross_){ vec3 c=p+d*tc; float e=.006; // the front of the ice, drawn a little stronger than it is
    float f=front(c.yz); vec3 nf=normalize(vec3(1.,-(front(c.yz+vec2(e,0))-f)/e*1.6,-(front(c.yz+vec2(0,e))-f)/e*1.6));
    bend=normalize(d+vec3(0,nf.yz)*.35); if(dot(nf,d)>0.) nf=-nf; float fr=pow(1.-abs(dot(nf,d)),3.);
    glint=room(reflect(d,nf))*(.05+.38*fr)+vec3(.35,.6,.75)*.10; }
  // where the ray leaves the tank
  vec3 pe=p+d*len; vec3 lo=abs(pe-a),hi=abs(pe-b); vec3 col;
  float m=min(min(min(lo.x,lo.y),lo.z),min(min(hi.x,hi.y),hi.z));
  if(m==lo.x) col=plate(pe,vec3(1,0,0),d)*vec3(.72,.86,.95);
  else { vec3 ne=m==lo.y?vec3(0,1,0):m==lo.z?vec3(0,0,1):m==hi.x?vec3(-1,0,0):m==hi.y?vec3(0,-1,0):vec3(0,0,-1);
    vec3 o=refract(bend,ne,1.33); if(dot(o,o)<.5) o=reflect(bend,ne);
    if(m==lo.y) col=mix(room(o),table(pe,o)*1.5,macro); else col=around(pe,o); }
  float depth=min(len,9.)/max(.17,min(tank.z,1.)); // tint: stronger than in reality at this size
  col*=exp(-vec3(.42,.13,.07)*min(depth,4.)); col+=vec3(.012,.055,.095)*(1.-exp(-min(depth,4.)*.7))*mix(.7,1.,macro);
  col=mix(col,col+glint,cross_?1.:0.);
  float n0=ice.x,n1=min(ice.y,ice.x+1.6);
  if(n1>n0){ const int N=18; float dt=(n1-n0)/float(N),tr=1.; vec3 sum=vec3(0);
    for(int i=0;i<N;i++){ vec3 q=p+d*(n0+dt*(float(i)+jit));
      float x=max(q.x,0.)/H; float fast=1./(x+.12);           // the ice near the plate froze fastest
      float streak=detail(vec3(q.x*.22,q.yz*1.5));            // bubbles drawn out along the growth
      float white=smoothstep(.50,.80,streak)*fast*cloudy;
      float dens=mix(2.3,.75,macro)+white*mix(1.2,9.,macro);
      float k=exp(-dens*dt); vec3 lit=mix(vec3(.28,.52,.70),vec3(.80,.90,.96),clamp(white*.6,0.,1.))*(.62+.55*smoothstep(-.6,.6,q.y/max(min(tank.y,1.),.01)));
      sum+=tr*(1.-k)*lit; tr*=k; }
    col=col*tr+sum; }
  // far too small to see: the wall of ice runs on into the dark of the water
  if(s0<.5) col=mix(vec3(.012,.055,.12),col,mix(exp(-.75*max((cross_?tc:len)-.25,0.)),1.,macro));
  return col; }

void main(){
  vec2 uv=(2.*gl_FragCoord.xy-res)/res.y; vec3 d=normalize(cam*vec3(uv*tanHalf,-1.));
  float jit=hash(vec3(gl_FragCoord.xy,1.));
  vec3 a=vec3(0,-tank.y*.5,-tank.z),b=vec3(tank.x,tank.y*.5+rise,0),n,np;
  float over=.012; vec2 t=box(ro,d,a,b,n),tp=box(ro,d,vec3(-.055,a.y,a.z-over),vec3(0,b.y+over*2.,b.z+over),np);
  bool ht=t.x<t.y&&t.y>0.,hp=tp.x<tp.y&&tp.y>0.; vec3 col;
  if(hp&&(!ht||tp.x<t.x+1e-5)) col=plate(ro+d*tp.x,np,d);
  else if(ht){ vec3 p=ro+d*t.x; float c=max(dot(-d,n),0.); float f=.02+.98*pow(1.-c,5.);
    vec3 r=refract(d,n,1./1.33); col=inside(p,r,a,b,jit); vec3 rr=reflect(d,n); col=mix(col,around(p,rr),f);
    vec3 e=min(abs(p-a),abs(p-b))+abs(n)*9.; e.x=min(e.x,abs(p.x-b.x)+abs(n.x)*9.); float edge=min(e.y,min(e.z,abs(p.x-b.x)+abs(n.x)*9.));
    col+=vec3(.55,.75,.85)*.42*(1.-smoothstep(.0012,.0042,edge))*macro; }
  else col=around(ro,d);
  col=1.-exp(-col*1.55); gl_FragColor=vec4(pow(col,vec3(1./2.2))+(jit-.5)/255.,1.);
}`;

export function makeMacro(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas });
  const uniforms = Object.fromEntries(
    Object.entries({ res: new THREE.Vector2(), ro: new THREE.Vector3(), cam: new THREE.Matrix3(), tanHalf: 0, H: 0, tank: new THREE.Vector3(), rise: 0, zoom: new THREE.Vector2(), macro: 0, cloudy: 0 }).map(([k, value]) => [k, { value }])
  );
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FRAG }));
  quad.frustumCulled = false;
  scene.add(quad);
  const still = new THREE.Camera();
  let ratio = Math.min(devicePixelRatio, 1.5);
  const u = (k) => uniforms[k].value;
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.getDrawingBufferSize(u('res'));
  }
  return {
    resize,
    // a slow computer gets a coarser picture
    coarser() {
      if (ratio <= 0.4) return;
      ratio *= 0.8;
      resize();
    },
    get ratio() {
      return ratio;
    },
    // h: thickness (m), dist: distance of the camera (m), target (m, from the plate at mid-height of the front pane), camera: gives the direction
    render({ h, dist, target, camera, arm }) {
      uniforms.H.value = h / dist;
      u('tank').set(...TANK.map((x) => Math.min(x / dist, 2000)));
      uniforms.rise.value = ((1 - 0.917) * h * (TANK[1] / TANK[0])) / dist;
      const e = Math.log2(dist) + 64;
      u('zoom').set(Math.floor(e), e - Math.floor(e));
      uniforms.macro.value = THREE.MathUtils.smoothstep(Math.log10(dist), -4, -2);
      uniforms.cloudy.value = THREE.MathUtils.clamp(0.9 / (1 + h / 2.5e-3), 0.1, 1);
      u('ro').copy(target).divideScalar(dist).add(arm);
      u('cam').setFromMatrix4(camera.matrixWorld);
      uniforms.tanHalf.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      renderer.render(scene, still);
    },
  };
}
