// Picture of the freezing cell of tray.js: the quarter is cut free, so the two faces towards the viewer pass through the middle of the ice cube.
import * as THREE from 'three';
import { EGG_LONG, areaAt, bubblesAt } from './bubbles.js';
import { onLight } from '../common/backdrop.js';
import { makeLayer } from './layer.js';
import { WIDE, pack, threads } from './threads.js';
import { FILL, HALF, NX, NY, ROUND, early } from './tray.js';

const RIM = 21.5; // mm, height of the steel
const FRAG = `
precision highp float; precision highp sampler3D;
uniform vec2 res; uniform vec3 ro; uniform mat3 cam; uniform float tanHalf;
uniform float light;       // 1 = white background
uniform sampler3D field;   // r: time of freezing (0..1), g, b: area of the long and of the short bubbles there, mm2 per mm3
uniform sampler2D surf;    // final height above FILL
uniform float early;       // near the steel, time = early * distance^2
uniform float now, rise;   // time (0..1), height of the liquid surface now
uniform vec2 egg;          // width of a short bubble (mm), length per width
uniform sampler2D pipes;   // the long bubbles, see pack() in threads.js
uniform vec3 grid;         // side of a cube in mm, cubes across, cubes up; 0: no long bubbles
uniform float deep;        // mm behind the surface in which single long bubbles are drawn
uniform float thread;      // width of a long bubble (mm)
const float HAZE=.3; // share of the haze that stays where single bubbles are drawn: light goes from bubble to bubble
const int SHEETS=4; const float EGGS=1.8; // mm behind the cut in which single short bubbles are drawn
const float L=${HALF.toFixed(2)},F=${FILL.toFixed(2)},R=${ROUND.toFixed(2)},TOP=${RIM.toFixed(2)},W=1.1,LIP=5.;
out vec4 outColor;

float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }

float top(vec2 q){ return F+min(texture(surf,q/L).r,rise); }
float wall(vec3 p){ vec3 q=R-p; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-R; }
vec3 cell(vec3 p){ vec3 c=texture(field,vec3(p.x/L,p.z/L,p.y/F)).rgb; float d=max(-wall(p),0.); c.r=mix(early*d*d,c.r,smoothstep(.6,1.3,d)); return c; }
// haze of all bubbles s mm behind the surface; near: share to which the long and the short ones are drawn one by one
float haze(vec3 c,float s,vec2 near){ return dot(c.gb,mix(vec2(1),max(smoothstep(vec2(0),vec2(deep,EGGS),vec2(s)),HAZE),near)); }
vec3 growth(vec3 p){ vec2 h=vec2(.5,0); return normalize(vec3(cell(p+h.xyy).r-cell(p-h.xyy).r,cell(p+h.yxy).r-cell(p-h.yxy).r,cell(p+h.yyx).r-cell(p-h.yyx).r)+1e-5); }
float cut(vec3 p){ return max(p.x-L,p.z-L); }
float steel(vec3 p){ float d=wall(p); float shell=max(max(-d,d-W),p.y-TOP);
  float up=min(p.x,p.z); float lip=max(max(-d,-up-LIP),abs(p.y-TOP+W*.5)-W*.5);
  return max(min(shell,lip),cut(p)); }
float body(vec3 p){ return max(max(wall(p),cut(p)),(p.y-top(p.xz))*.55); }

float box(vec3 d,vec3 c,vec2 s,float soft){ vec3 w=normalize(c),u=normalize(cross(vec3(0,1,0),w)),v=cross(w,u); float k=dot(d,w); if(k<=0.)return 0.;
  vec2 q=abs(vec2(dot(d,u),dot(d,v))/k)-s; return 1.-smoothstep(-soft,soft,max(q.x,q.y)); }
vec3 room(vec3 d){ vec3 c=mix(vec3(.030,.040,.055),vec3(.16,.21,.27),smoothstep(-.4,.9,d.y));
  c+=vec3(1.,.98,.94)*1.5*box(d,vec3(.1,1.,.25),vec2(.6,.35),.12);
  c+=vec3(.75,.88,1.)*.75*box(d,vec3(1.,.25,-.35),vec2(.35,.6),.2);
  c+=vec3(1.,.95,.88)*.55*box(d,vec3(-.3,.35,1.),vec2(.3,.6),.2); return c; }
vec3 back(vec3 o,vec3 d){ vec3 sky=mix(vec3(.035,.045,.062),vec3(1.28,1.25,1.17),light); float t=(-W-.02-o.y)/d.y; if(d.y<0.&&t>0.){ vec3 p=o+d*t; vec2 q=max(max(-p.xz-vec2(W),p.xz-vec2(L)),0.); float r=length(q);
    vec3 c=mix(vec3(.075,.095,.125),vec3(1.05,1.02,.95),light)*(1.-.75*exp(-r*.22)); float far=length(p.xz-L*.5); return mix(sky,c,exp(-far*far*.00012)); }
  return mix(sky,mix(vec3(.06,.08,.11),sky,light),smoothstep(0.,.8,d.y)); }

vec3 grad(vec3 p){ vec2 e=vec2(.02,0); return normalize(vec3(steel(p+e.xyy)-steel(p-e.xyy),steel(p+e.yxy)-steel(p-e.yxy),steel(p+e.yyx)-steel(p-e.yyx))); }
vec3 metal(vec3 p,vec3 d,float wet){ vec3 n=grad(p); bool sawn=max(p.x,p.z)>L-.03;
  if(sawn) return vec3(.36,.39,.42)*(.8+.25*noise(vec3(p*9.)))*(.75+.25*n.x);
  // brushed: the grain runs level, so reflections smear up and down
  vec3 q=vec3(p.x*.5,p.y*16.,p.z*.5); if(abs(n.y)>.7) q=vec3(p.x*.4,3.,p.z*16.);
  float g=noise(q)*.6+noise(q*2.7)*.4-.5; vec3 across=abs(n.y)>.7?vec3(0,0,1):vec3(0,1,0); vec3 c=vec3(0);
  for(int i=-1;i<=1;i++) c+=room(reflect(d,normalize(n+across*(g*.16+float(i)*.13))));
  float deep=smoothstep(-6.,TOP,p.y); float inner=wall(p)<.05?mix(.45,1.,deep):1.;
  return (c/3.*vec3(.74,.77,.80)+vec3(.045,.05,.055)+vec3(.05)*max(n.y,0.))*(inner*(1.+g*.22))*mix(1.,.85,wet); }

// from p inside the ice and water along d
vec3 inside(vec3 p,vec3 d,float jit,vec2 near){
  vec3 sum=vec3(0); float tr=1.; const int N=60; float s=.02,ds=.62; vec3 q=p; float was=cell(p).r-now;
  vec3 warm=vec3(1);
  for(int i=0;i<N;i++){
    q=p+d*(s+ds*jit); 
    if(wall(q)>-.05) { vec3 m=p+d*s; m.xz=min(m.xz,vec2(L-.2));
      if(was>0.&&now>0.){ vec3 n=grad(m); float fr=pow(1.-abs(dot(n,d)),3.); sum+=tr*(room(reflect(d,n))*(.05+.30*fr)+vec3(.10,.17,.21)*(.5+.5*abs(n.y))); tr*=.93; } // a film of ice thinner than a step
      return sum+tr*warm*metal(m,d,1.); }
    if(i>0&&(cut(q)>0.||q.y>top(q.xz)+.05)) { vec3 o=d; return sum+tr*warm*back(q,o); }
    vec3 c=cell(q); float f=c.r-now;
    if(f*was<0.){ vec3 e=vec3(.5,0,0); vec3 n=normalize(vec3(cell(q+e.xyy).r-cell(q-e.xyy).r,cell(q+e.yxy).r-cell(q-e.yxy).r,cell(q+e.yyx).r-cell(q-e.yyx).r)+1e-6);
      float fr=pow(1.-abs(dot(n,d)),3.); sum+=tr*(room(reflect(d,n))*(.05+.30*fr)+vec3(.10,.17,.21)*(.5+.5*abs(n.y))); tr*=.93; } // the front, drawn stronger than it is
    was=f;
    float dens=.004; vec3 lit=vec3(.70,.86,.95);
    if(f<0.){
      float w=(c.g+c.b)*(.8+.4*noise(q*.8)); dens=.015+haze(c,s,near)*(.8+.4*noise(q*.8)); lit=mix(lit,vec3(.93,.96,.98),smoothstep(0.,.04,w)); }
    else { warm*=exp(-vec3(.075,.022,.008)*ds); lit=vec3(.05,.25,.42); dens=.035; }
    float k=exp(-dens*ds); lit*=.55+.5*smoothstep(0.,F,q.y); sum+=tr*warm*(1.-k)*lit; tr*=k; if(tr<.03) return sum; s+=ds; }
  return sum+tr*warm*vec3(.3,.36,.4); }

// Short bubbles just behind a cut face with the normal n: they lie on a few sheets, long along the growth of the ice, the end that froze last pointed.
// px: size of a picture pixel in mm. rgb: light, a: share covered
vec4 eggs(vec3 p,vec3 d,vec3 n,float px){ vec3 sum=vec3(0); float open=1.,s=.6*egg.x*egg.y; vec3 side=vec3(n.z,0,-n.x);
  for(int k=0;k<SHEETS;k++){ vec3 q=p+d*(EGGS*(float(k)+.5)/float(SHEETS))/max(-dot(d,n),.2); vec3 c=cell(q); if(c.r>now||wall(q)>-.1||q.y>top(q.xz)) continue;
    float many=c.b*EGGS/float(SHEETS)*s*s/(.75*egg.x*egg.x*egg.y); if(many<.002) continue;
    vec3 g=growth(q); vec2 u=vec2(dot(g,side),g.y); float flat_=length(u); u/=max(flat_,1e-3); float len=egg.x*mix(1.,egg.y,flat_); // seen from the end it is round
    vec2 a=vec2(dot(q,side),q.y)/s,i=floor(a);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 h=vec3(i+vec2(x,y),float(k)*9.+n.x*4.); if(hash(h+3.7)>many) continue;
      vec2 v=(i+vec2(x,y)+vec2(hash(h+11.3),hash(h+23.9))-a)*-s; float z=.6+.8*hash(h+31.1);
      float l=dot(v,u)/(len*.5*z),w=dot(v,vec2(-u.y,u.x))/(egg.x*.5*z*(1.-.35*l)); float m=sqrt(l*l+w*w); float edge=px/(egg.x*z);
      float in_=1.-smoothstep(1.-edge,1.+edge,m); if(in_<=0.) continue;
      // light bends at the rim; the middle lets the ice behind shine through
      float up=clamp(w*u.x*sign(u.x+1e-4)+l*u.y,-1.,1.); float rim=smoothstep(.25,.95,m); float cover=in_*(.35+.6*rim);
      vec3 lit=mix(vec3(.22,.27,.32),vec3(1.05,1.1,1.12),.5+.5*up)*mix(.8,1.,rim)+vec3(1.4)*smoothstep(.35,.1,length(vec2(l,w)-vec2(0,.45*sign(u.x+1e-4))));
      sum+=open*cover*lit; open*=1.-cover; } }
  return vec4(sum,1.-open); }

vec4 texel(int i){ return texelFetch(pipes,ivec2(i%${WIDE},i/${WIDE}),0); }
// The long bubbles on the way from p along d, from cube to cube of the grid. The haze in front of them (and the water) dims them.
vec4 pipesOn(vec3 p,vec3 d,float px,vec2 near){ vec3 sum=vec3(0); float open=1.,clear=1.,t=.001,last=0.;
  vec3 dir=sign(d)+step(abs(d),vec3(0)),inv=1./(abs(d)+1e-6)*dir; vec3 c=min(floor((p+d*t)/grid.x),grid.yzy-1.); // the cut faces lie on the edge of the grid
  for(int n=0;n<64;n++){
    if(any(lessThan(c,vec3(0)))||c.x>=grid.y||c.z>=grid.y||c.y>=grid.z||t>deep) break;
    vec3 far=((c+max(dir,0.))*grid.x-p)*inv; float out_=min(far.x,min(far.y,far.z)); vec3 mid=p+d*.5*(t+out_);
    if(wall(mid)>.3*grid.x) break;
    vec4 head=texel(int(c.x+grid.y*(c.z+grid.y*c.y))); int at=int(head.x),many=int(head.y);
    // the two nearest pipes here; two pieces of the same pipe count once
    vec4 h1=vec4(1e9,0,0,0),h2=h1; vec3 o1=vec3(0),o2=o1;
    for(int k=0;k<many;k++){ vec4 a=texel(at+4*k),b=texel(at+4*k+1); vec3 u=b.xyz-a.xyz,w=p-a.xyz; float uu=dot(u,u)+1e-9,ud=dot(u,d),uw=dot(u,w),dw=dot(d,w);
      vec3 o=w-.5*u; float reach=a.w+px+.5*sqrt(uu); o-=d*dot(o,d); if(dot(o,o)>reach*reach) continue;
      float v=clamp((uw-ud*dw)/max(uu-ud*ud,1e-6),0.,1.),s=v*ud-dw; if(s<t||s>=out_) continue; // where the ray passes closest
      o=w+d*s-u*v; float m=length(o)/a.w,edge=px/a.w; if(m>=1.+edge) continue;
      if(v<=0.&&dot(o,texel(at+4*k+2).xyz-a.xyz)>1e-6||v>=1.&&dot(o,texel(at+4*k+3).xyz-b.xyz)>1e-6) continue; // the neighbouring piece is closer
      vec4 h=vec4(s,m,edge,b.w);
      if(h.w==h1.w){ if(m<h1.y){ h1=h; o1=o; } } else if(h.w==h2.w){ if(m<h2.y){ h2=h; o2=o; } }
      else if(s<h1.x){ h2=h1; o2=o1; h1=h; o1=o; } else if(s<h2.x){ h2=h; o2=o; } }
    if(h2.x<h1.x){ vec4 h=h1; h1=h2; h2=h; vec3 o=o1; o1=o2; o2=o; }
    for(int k=0;k<2;k++){ vec4 h=k==0?h1:h2; vec3 o=k==0?o1:o2; if(h.x>1e8||h.w==last) continue; vec3 q=p+d*h.x; if(cell(q).r>now||q.y>top(q.xz)) continue; last=h.w;
      float m=min(h.y,1.),rim=smoothstep(.25,.95,m),in_=1.-smoothstep(1.-h.z,1.+h.z,h.y); vec3 nn=normalize(o+1e-6)*m-d*sqrt(1.-m*m);
      float cover=in_*(.35+.6*rim)*clear*(1.-smoothstep(.7,1.,h.x/deep));
      vec3 lit=mix(vec3(.22,.27,.32),vec3(1.05,1.1,1.12),.5+.5*clamp(o.y/max(length(o),1e-6)*m,-1.,1.))*mix(.8,1.,rim)+vec3(1.4)*smoothstep(.93,.995,dot(nn,normalize(vec3(0,.9,0)-d)));
      sum+=open*cover*lit; open*=1.-cover; }
    if(open*clear<.07) break;
    vec3 f=cell(mid); clear*=exp(-(out_-t)*(f.r<now?.015+haze(f,t,near):.035));
    t=out_; c+=far.x==out_?vec3(dir.x,0,0):far.y==out_?vec3(0,dir.y,0):vec3(0,0,dir.z); }
  return vec4(sum,1.-open); }

vec3 bodyNormal(vec3 p){ if(p.x>L-.03) return vec3(1,0,0); if(p.z>L-.03) return vec3(0,0,1);
  float e=.35; float a=top(p.xz+vec2(e,0))-top(p.xz-vec2(e,0)),b=top(p.xz+vec2(0,e))-top(p.xz-vec2(0,e)); return normalize(vec3(-a,2.*e,-b)); }

void main(){
  vec2 uv=(2.*gl_FragCoord.xy-res)/res.y; vec3 d=normalize(cam*vec3(uv*tanHalf,-1.)); float jit=hash(vec3(gl_FragCoord.xy,1.));
  vec3 col; float t=0.; bool hit=false; float ds=0.,db=0.; vec3 p;
  // start at a box around everything
  vec3 a=(vec3(-LIP-W,-W-.5,-LIP-W)-ro)/d,b=(vec3(L+.1,F+12.,L+.1)-ro)/d,lo=min(a,b),hi=max(a,b); t=max(max(lo.x,max(lo.y,lo.z)),0.); float end=min(hi.x,min(hi.y,hi.z));
  if(t<end) for(int i=0;i<110;i++){ p=ro+d*t; ds=steel(p); db=body(p); float m=min(ds,db); if(m<.012){ hit=true; break; } t+=m*.92; if(t>end) break; }
  if(!hit) col=back(ro,d);
  else if(ds<db) col=metal(p,d,0.);
  else { vec3 n=bodyNormal(p); vec3 c=cell(p); bool ice=c.r<now; bool sawn=n.y<.5;
    vec3 nn=n; if(ice&&!sawn) nn=normalize(n+.10*(vec3(noise(p*1.1),0,noise(p*1.1+9.))-.5)); 
    float cs=max(dot(-d,nn),0.),fr=.02+.98*pow(1.-cs,5.);
    float px=t*2.*tanHalf/res.y; vec2 near=vec2(grid.x>0.,sawn&&ice)*(1.-smoothstep(.6,1.6,px/vec2(thread,egg.x))); // bubbles smaller than a pixel only show as haze
    vec3 e=refract(d,nn,1./1.32); col=inside(p,e,jit,near);
    if(near.x>0.){ vec4 b=pipesOn(p,e,px,near)*near.x; col=col*(1.-b.a)+b.rgb; }
    if(near.y>0.){ vec4 b=eggs(p,e,n,px)*near.y; col=col*(1.-b.a)+b.rgb; }
    if(sawn){ if(ice) col=col*.90+vec3(.055,.075,.085); // the sawn face of the ice
      float w=fwidth(c.r); col+=vec3(.45,.62,.70)*.55*(1.-smoothstep(.5,1.8,abs(c.r-now)/max(w,1e-5)))*step(.0005,now)*step(now,.999); fr*=ice?.5:.35;
      float along=p.x>L-.03?p.z:p.x; col=mix(col,vec3(1.1,.42,.08),.85*step(.5,fract(along*.8))*(1.-smoothstep(.07,.13,abs(p.y-F)))*step(.15,rise)); } // where the water stood at first
    col=mix(col,room(reflect(d,nn)),fr*(ice&&!sawn?.75:1.)); }
  col=1.-exp(-col*1.75); outColor=vec4(pow(col,vec3(1./2.2))+(jit-.5)/255.,1.);
}`;

// where the camera stands at first: direction, distance and target in mm
export const HOME = new THREE.Vector3(0.66, 0.58, 0.8).normalize();
export const homeView = (aspect, fov) => ({
  dist: (Math.max(84, 62 / aspect) * Math.tan(Math.PI / 12)) / Math.tan(THREE.MathUtils.degToRad(fov / 2)),
  target: new THREE.Vector3(HALF * 0.42, FILL * (aspect < 0.8 ? 0.4 : 0.34), HALF * 0.42),
});
// the cut faces have to stay in front
export function limit(controls, on) {
  controls.minPolarAngle = on ? 0.35 : 0;
  controls.maxPolarAngle = on ? 1.5 : Math.PI;
  controls.minAzimuthAngle = on ? 0.12 : -Infinity;
  controls.maxAzimuthAngle = on ? Math.PI / 2 - 0.12 : Infinity;
}
export const stepAt = (r, t) => Math.min(r.times.length - 1, Math.round((t / r.total) * (r.times.length - 1)));

export function makeTray(canvas) {
  const uniforms = { res: { value: new THREE.Vector2() }, ro: { value: new THREE.Vector3() }, cam: { value: new THREE.Matrix3() }, tanHalf: { value: 0 }, field: { value: null }, surf: { value: null }, early: { value: 0 }, now: { value: 0 }, rise: { value: 0 }, egg: { value: new THREE.Vector2() }, pipes: { value: null }, grid: { value: new THREE.Vector3() }, deep: { value: 0 }, thread: { value: 0 } };
  uniforms.light = onLight;
  const layer = makeLayer(canvas, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FRAG }));
  let ice = null;
  const half = THREE.DataUtils.toHalfFloat;
  return {
    layer,
    // r: result of freeze()
    load(r, steelC) {
      ice = r;
      uniforms.field.value?.dispose();
      uniforms.surf.value?.dispose();
      const bubbles = bubblesAt(steelC);
      const data = new Uint16Array(4 * r.when.length);
      r.when.forEach((w, c) => data.set([w / r.total, ...[bubbles.threads, bubbles.eggs].map((area) => (w ? areaAt(area, r.left[c]) : 0)), 0].map(half), 4 * c));
      const field = new THREE.Data3DTexture(data, NX, NX, NY);
      field.format = THREE.RGBAFormat;
      const surf = new THREE.DataTexture(Uint16Array.from(r.height, half), NX, NX, THREE.RedFormat);
      for (const x of [field, surf]) {
        x.type = THREE.HalfFloatType;
        x.minFilter = x.magFilter = THREE.LinearFilter;
        x.needsUpdate = true;
      }
      uniforms.field.value = field;
      uniforms.surf.value = surf;
      uniforms.early.value = early(steelC) / r.total;
      uniforms.pipes.value?.dispose();
      const list = threads(r, steelC);
      const { data: texels, rows, side, across, up } = list.length ? pack(list, steelC) : { data: new Float32Array(4 * WIDE), rows: 1, side: 0, across: 0, up: 0 };
      const pipes = new THREE.DataTexture(texels, WIDE, rows, THREE.RGBAFormat, THREE.FloatType);
      pipes.needsUpdate = true;
      uniforms.pipes.value = pipes;
      uniforms.grid.value.set(side, across, up);
      uniforms.deep.value = bubbles.deep;
      uniforms.thread.value = bubbles.thread;
      uniforms.egg.value.set(bubbles.egg, EGG_LONG);
    },
    // t: s; eye: place of the camera in mm; camera: direction and angle of view
    render(t, eye, camera) {
      const done = t >= ice.total;
      uniforms.now.value = done ? 1.01 : t / ice.total;
      uniforms.rise.value = done ? 99 : ice.curve[stepAt(ice, t)];
      uniforms.ro.value.copy(eye);
      layer.draw(camera);
    },
  };
}
