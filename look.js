// How everything looks: one soft clay-like material, the light of the lamp in it, the sea, the sky and the beam.
import * as THREE from 'three';
import { BEAM } from './world.js';
export const C = h => new THREE.Color(h);
const MOON = new THREE.Vector3(0.42, 0.36, 1).normalize();
export const U = { // shared by every shader
  uTime: { value: 0 }, uBeam: { value: new THREE.Vector4(0, 1, 1, 0) }, // sin, cos, brightness, flash
  uPool: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 0, 1, 0)) }, // warm pools of light: x, z, size, strength
  uShade: { value: new THREE.Vector4(0, 0, 0, 1) }, uMoon: { value: MOON },
};
const LIGHT = `
uniform vec4 uBeam; uniform vec4 uPool[5]; uniform float uTime;
float wedge(vec2 p){ float r=length(p); float off=abs(atan(p.x*uBeam.y-p.y*uBeam.x, p.x*uBeam.x+p.y*uBeam.y));
  return (1.-smoothstep(${BEAM.core.toFixed(3)},${BEAM.edge.toFixed(3)},off))*smoothstep(${(BEAM.near - 3).toFixed(1)},${BEAM.near.toFixed(1)},r)*(1.-smoothstep(${(BEAM.far - 14).toFixed(1)},${BEAM.far.toFixed(1)},r))*uBeam.z; }
float pools(vec2 p){ float s=0.; for(int i=0;i<5;i++){ vec2 d=p-uPool[i].xy; s+=uPool[i].w*exp(-dot(d,d)/(uPool[i].z*uPool[i].z)); } return min(s,1.4); }`;
const SKY = `
uniform vec3 uMoon;
vec3 sky(vec3 d){ float y=max(d.y,0.); float side=.5+.5*dot(normalize(d.xz+1e-5),normalize(uMoon.xz));
  vec3 low=mix(vec3(.23,.18,.44),vec3(.66,.31,.42),side*side), mid=mix(vec3(.10,.10,.31),vec3(.20,.15,.42),side), top=vec3(.030,.040,.16);
  vec3 c=mix(low,mid,smoothstep(0.,.24,y)); c=mix(c,top,smoothstep(.16,.8,y)); float m=max(dot(d,uMoon),0.); return c+vec3(1.,.82,.72)*(pow(m,60.)*.20+pow(m,8.)*.07); }`;

// ---- soft material. fade: per-instance or whole opacity. sway: grass and trees move in the wind.
const patched = (m, { sway = 0, seen = false, glow = 0 }) => {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; ${seen ? 'attribute float aSeen; varying float vSeen;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${seen ? 'vSeen=aSeen;' : ''}
        mat4 mw=modelMatrix;
        #ifdef USE_INSTANCING
          mw=modelMatrix*instanceMatrix;
        #endif
        vec3 root=mw[3].xyz; ${sway ? `float up=max(position.y,0.); float gust=sin(uTime*1.3+root.x*.35+root.z*.22)+.5*sin(uTime*2.7+root.x*.9); transformed.xz+=vec2(gust,gust*.6)*up*up*${sway.toFixed(3)};` : ''}
        vW=(mw*vec4(transformed,1.)).xyz;`);
    if (sway > 0.3) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection = [^;]+;/, 'float faceDirection = 1.0;')); // blades of grass are bright on both sides
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; ${seen ? 'varying float vSeen;' : ''}\n${LIGHT}`)
      .replace('#include <opaque_fragment>', `
        vec3 n=normalize(normal), toEye=normalize(vViewPosition); float rim=pow(1.-max(dot(n,toEye),0.),3.);
        vec3 nw=inverseTransformDirection(n,viewMatrix); vec3 lamp=normalize(vec3(0.,15.,0.)-vW); float w=wedge(vW.xz)*smoothstep(13.,6.,vW.y);
        outgoingLight+=diffuseColor.rgb*vec3(1.35,1.02,.62)*w*(.45+.75*max(dot(nw,lamp),0.));
        outgoingLight+=diffuseColor.rgb*vec3(1.25,.74,.38)*pools(vW.xz)*smoothstep(9.,1.,vW.y)*(.75+.35*nw.y);
        outgoingLight+=vec3(.52,.47,.86)*rim*(.30+.25*nw.y); float top=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)); if(top>.7) outgoingLight*=(.7+.28*(1.-exp((.7-top)/.4)))/top; // never burnt out
        ${glow ? `outgoingLight+=diffuseColor.rgb*${glow.toFixed(2)};` : ''}
        ${seen ? 'diffuseColor.a*=vSeen; if(vSeen<.01) discard;' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `soft${sway}${seen}${glow}`; return m;
};
export const soft = (o = {}) => patched(new THREE.MeshLambertMaterial({ vertexColors: o.plain !== true, color: o.color ?? '#ffffff', transparent: !!(o.seen || o.fade), side: o.side ?? THREE.FrontSide, forceSinglePass: true }), o);

// ---- models.bin
export async function loadModels(url) {
  const b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), base = 4 + n, out = {};
  for (const [name, parts] of Object.entries(list)) { out[name] = {}; for (const [part, m] of Object.entries(parts)) {
    const g = new THREE.BufferGeometry(), raw = new Int16Array(b, base + m.p, m.n * 3), pos = new Float32Array(m.n * 3), col = new Float32Array(m.n * 3), c = new Uint8Array(b, base + m.c, m.n * 3);
    for (let i = 0; i < pos.length; i++) { pos[i] = raw[i] / 32767 * m.big; col[i] = (c[i] / 255) ** 2; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, base + m.q, m.n * 3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, base + m.x, m.i), 1));
    g.userData.pivot = m.pivot; out[name][part] = g;
  } }
  return out;
}

// ---- the sea
export function makeSea() {
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `
    precision highp float; varying vec3 vW; uniform vec4 uShade; ${LIGHT} ${SKY}
    float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
    float caustic(vec2 p,float t){ vec2 i=p; float c=0.; for(int n=0;n<3;n++){ float tt=t*(1.-3.5/float(n+1)); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x)); c+=1./length(vec2(p.x/(sin(i.x+tt)*200.),p.y/(cos(i.y+tt)*200.))); } c=1.17-pow(c/3.,1.4); return pow(abs(c),8.); }
    void main(){
      vec2 p=vW.xz; vec3 V=cameraPosition-vW; float far=length(V); V/=far; float calm=1./(1.+far*far*.0004), t=uTime;
      vec2 g=vec2(0.); g+=vec2(.8,.6)*cos(dot(p,vec2(.8,.6))*.42+t*.9)*.055; g+=vec2(-.5,.86)*cos(dot(p,vec2(-.5,.86))*.63-t*.8)*.05; g+=vec2(.2,-.98)*cos(dot(p,vec2(.2,-.98))*1.15+t*1.3)*.04*calm; g+=vec2(-.93,-.36)*cos(dot(p,vec2(-.93,-.36))*1.7+t*1.7+sin(p.x*.4))*.035*calm; g+=vec2(.55,-.83)*cos(dot(p,vec2(.55,-.83))*3.1-t*2.2+sin(p.y*.7))*.035*calm;
      vec3 N=normalize(vec3(-g.x,1.,-g.y)), R=reflect(-V,N); R.y=abs(R.y); float fres=.05+.95*pow(1.-max(dot(N,V),0.),4.);
      float swell=.5+.5*sin(p.x*.05+sin(p.y*.04+t*.07)*2.)*sin(p.y*.06-t*.05); vec3 col=mix(vec3(.012,.040,.135),vec3(.018,.092,.190),swell*.7);
      float shore=length(p-vec2(0.,-2.)); col=mix(col,vec3(.06,.30,.36),smoothstep(22.,11.,shore)*.75);
      col=mix(col,sky(normalize(R)),fres*.55); col+=vec3(1.,.74,.62)*min(pow(max(dot(R,uMoon),0.),260.)*.7,.32);
      float lines=sin(p.x*.55+sin(p.y*.8+t*.5)*1.3+t*.35)*sin(p.y*.75+sin(p.x*.6-t*.4)*1.2); col+=vec3(.10,.16,.26)*smoothstep(.80,.97,lines)*calm;
      float lit=wedge(p), warm=pools(p); float ca=0.; if(lit+warm>.01) ca=min(caustic(mod(p*.42,6.2832)-250.,t*.7),1.);
      col=mix(col,vec3(.085,.34,.40)+fres*.05,lit*.80); col+=vec3(1.,.64,.30)*lit*(.16+ca*.60*calm+.10*smoothstep(20.,70.,far));
      col+=vec3(1.,.56,.24)*warm*(.17+ca*.22+.28*pow(max(N.x*.3+N.z*.3+.55,0.),6.));
      vec2 q=p*.9, c=floor(q), f=fract(q)-.5; float h=hash(c); vec2 o=(vec2(hash(c+3.1),hash(c+7.7))-.5)*.6; float d=length(f-o);
      col+=vec3(.35,1.,.92)*smoothstep(.13,0.,d)*step(.70,h)*(.35+.65*sin(t*1.4+h*60.))*(.10+lit*1.1)*smoothstep(85.,30.,far);
      vec2 b=p-uShade.xy; float sh=uShade.z, cs=uShade.w; b=vec2(b.x*cs-b.y*sh,b.x*sh+b.y*cs); col*=1.-.5*smoothstep(1.35,.5,length(b/vec2(1.05,2.)));
      float a=atan(p.x,p.y+2.), edge=shore-12.2-sin(a*3.)*.5-sin(a*5.+1.)*.35; float ring=smoothstep(.35,0.,abs(edge-.4-.5*sin(t*.6)))*.6+smoothstep(.22,0.,abs(edge-1.9-.4*sin(t*.6+1.)+.25*sin(a*22.)))*.35; col+=vec3(.75,.80,.95)*ring*.5;
      col=mix(col,sky(normalize(vec3(-V.x,.012,-V.z))),smoothstep(90.,330.,far));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), m); o.frustumCulled = false; return o;
}
export function makeSky() {
  const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `
    precision highp float; varying vec3 vD; uniform float uTime; ${SKY}
    float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
    void main(){ vec3 d=normalize(vD), c=sky(d);
      vec3 q=d*62., i=floor(q), f=fract(q)-.5; float h=hash(i); float s=smoothstep(.22,0.,length(f))*step(.955,h)*(.55+.45*sin(uTime*(1.+h*2.)+h*900.)); c+=vec3(1.,.95,.85)*s*smoothstep(.06,.4,d.y);
      float m=dot(d,uMoon); vec3 side=normalize(cross(uMoon,vec3(0.,1.,0.))), upm=cross(side,uMoon); vec2 k=vec2(dot(d,side),dot(d,upm))/.058; float disc=smoothstep(1.03,.97,length(k))*step(0.,m);
      float spots=smoothstep(.34,.26,length(k-vec2(-.35,.25)))+smoothstep(.24,.17,length(k-vec2(.3,-.35)))+smoothstep(.16,.1,length(k-vec2(.38,.38))); vec3 mc=mix(vec3(1.,.95,.82),vec3(.96,.84,.76),min(spots,1.)); c=mix(c,mc*(1.-.12*smoothstep(-.2,1.,length(k-vec2(-.4,.4)))),disc);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
// ---- the beam you see in the air
export function makeBeam(y) {
  const L = 92, g = new THREE.CylinderGeometry(1, 0.03, 1, 40, 12, true).translate(0, 0.5, 0).rotateX(Math.PI / 2); // from the lamp along +z
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uL: { value: L } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vK; varying vec3 vP,vN; uniform float uL; void main(){ vK=position.z; vec3 p=vec3(position.x*uL*.155,position.y*(1.2+position.z*2.6),position.z*uL); p.y+=${y.toFixed(1)}-position.z*${(y - 2.4).toFixed(1)}; vec3 n=normalize(vec3(position.x*3.,position.y*uL*.155/2.6*1.6,-.16*uL*.02)); vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; varying float vK; varying vec3 vP,vN; uniform vec4 uBeam; uniform float uTime; void main(){ vec3 V=normalize(cameraPosition-vP); float e=abs(dot(normalize(vN),V)); float a=pow(e,1.6)*(1.-smoothstep(.15,1.,vK))*.30*uBeam.z*(1.+uBeam.w); a*=.86+.14*sin(vP.x*.35+uTime*.5)*sin(vP.z*.27-uTime*.4); a*=smoothstep(1.,9.,length(cameraPosition-vP)); gl_FragColor=vec4(vec3(1.,.84,.55)*a,1.); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
// ---- small pictures for glows and bubbles
export function picture(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
let glowMap; export function glow(color, size, strength = 1, lift = true) { // lift: drawn a little nearer, so the water does not cut the glow in half
  glowMap ??= picture(128, (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#ffffffb0'); g.addColorStop(0.45, '#ffffff38'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, s, s); });
  const m = new THREE.SpriteMaterial({ map: glowMap, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: strength, fog: false }), o = new THREE.Sprite(m);
  if (lift) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n vec3 e=mvPosition.xyz; float big=length(modelMatrix[0].xyz); vec4 q=projectionMatrix*vec4(e*max(.2,1.-big*1.6/length(e)),1.); gl_Position.z=q.z/q.w*gl_Position.w;`); }; m.customProgramCacheKey = () => 'lifted'; }
  o.scale.setScalar(size); return o;
}
