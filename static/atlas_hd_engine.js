// Pixel City Atlas HD Engine — Firmópolis (Onda 4).
// Motor Z-buffered pixel-a-pixel derivado do Pixel City Atlas Studio (MIT) + NB3 (MIT/CC0).
// Ver créditos completos em static/atlas/CREDITS.txt.
// 100% offline, zero globais vazados, compatível com browser (window.AtlasHDEngine) e Node (module.exports).
"use strict";

const AtlasHDEngine = (() => {
  const WORLD_W = 2048;
  const WORLD_H = 1440;
  const WORLD_L = -1024;
  const WORLD_T = -80;
  const BLOCK_S = 736;
  const DEFAULT_ART = typeof AtlasHDArt !== "undefined"
    ? AtlasHDArt
    : (typeof window !== "undefined" && window.AtlasHDArt)
      ? window.AtlasHDArt
      : (typeof require === "function" ? (() => { try { return require("./atlas_hd_art.js"); } catch { return null; } })() : null);

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function mod(v, d) { return ((v % d) + d) % d; }
  function nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  }
  function rgba(r, g, b) {
    return (255 << 24) | (clamp(b | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(r | 0, 0, 255);
  }
  function color(c) { return rgba((c >> 16) & 255, (c >> 8) & 255, c & 255); }
  function shadePixel(c, m, k) {
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    if (m === 0) return c;
    if (k === 5) return m === 2 ? rgba(r * 0.91 + 2, g * 1.07 + 4, b * 1.14 + 8) : rgba(r + 22, g * 0.85 + 15, b * 0.77 + 3);
    if (k === 2) return rgba(54 + r * 1.32, 29 + g * 1.11, b * 1.08 + 8);
    if (k === 1) return m === 1 ? rgba(225 + r * 0.25, 117 + g * 0.56, 54 + b * 0.37) : rgba(238 + r * 0.2, 123 + g * 0.66, 38 + b * 0.46);
    if (k === 3) return rgba(47 + r * 0.63, 129 + g * 0.52, 159 + b * 0.51);
    if (m === 1) {
      const v = (r + g + b) * 0.37;
      return rgba(18 + r * 0.89 + v * 0.21, 10 + g * 0.62 + v * 0.142, 39 + b * 0.47 + v * 0.032);
    }
    return rgba(9 + r * 0.178 + g * 0.044, 12 + g * 0.295 + b * 0.037, 36 + b * 0.447 + r * 0.068);
  }
  function blendAbgr(c, d, k) {
    const f = k | 0;
    const rb = c & 0xff00ff, g = c & 0xff00;
    return 0xff000000 | ((rb + ((((d & 0xff00ff) - rb) * f) >> 8)) & 0xff00ff) | ((g + ((((d & 0xff00) - g) * f) >> 8)) & 0xff00);
  }
  function parseHexNum(s, fallback) {
    const t = String(s || "").trim();
    if (/^#[\da-f]{6}$/i.test(t)) return parseInt(t.slice(1), 16);
    if (/^#[\da-f]{3}$/i.test(t)) return parseInt(t.slice(1).split("").map(ch => ch + ch).join(""), 16);
    return fallback;
  }
  function hashPredios(tema, predios) {
    let h = 2166136261 >>> 0;
    const add = (str) => {
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
    };
    add(String(tema || "dm"));
    const list = Array.isArray(predios) ? predios : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i] || {};
      add("|" + (p.id || i) + ":" + (p.estilo || "oficina") + ":" + (p.cor || "") + ":" + (p.entregas || 0));
    }
    return h.toString(16);
  }
  // --- Funções puras canônicas de cinemática e mão de trânsito (Onda 5) ---
  // Projeção: x = a - b, y = (a + b) / 2 - z
  //   SE (+a): vel = (+1, +0.5) => axis=0, rev=0
  //   NW (-a): vel = (-1, -0.5) => axis=0, rev=1
  //   SW (+b): vel = (-1, +0.5) => axis=1, rev=0
  //   NE (-b): vel = (+1, -0.5) => axis=1, rev=1
  function orientacaoPorVetor(da, db) {
    const a = Number(da) || 0;
    const b = Number(db) || 0;
    if (Math.abs(a) >= Math.abs(b)) {
      return a >= 0
        ? { dir: "SE", axis: 0, rev: 0 }
        : { dir: "NW", axis: 0, rev: 1 };
    }
    return b >= 0
      ? { dir: "SW", axis: 1, rev: 0 }
      : { dir: "NE", axis: 1, rev: 1 };
  }

  const TEMAS_OK = ["dm", "savassi", "rio", "shibuya", "ny", "paris"];
  function normalizarTema(t) {
    return TEMAS_OK.includes(t) ? t : "dm";
  }

  function leftTrafficPorTema(tema) {
    return tema === "shibuya";
  }

  function faixaPorDirecao(dir, leftTraffic, tipo = "car") {
    const isBike = tipo === "bike" || tipo === "ciclista" || tipo === "rider";
    const off = isBike ? 68 : 28;
    const lt = Boolean(leftTraffic);
    const kindKey = isBike ? "bike" : "veh";
    switch (dir) {
      case "SE":
        return {
          dir: "SE", axis: 0, rev: 0, da: 1, db: 0,
          fixedCoord: "b", laneCoord: lt ? BLOCK_S - off : BLOCK_S + off,
          leftTraffic: lt, laneKey: "SE:" + kindKey,
        };
      case "NW":
        return {
          dir: "NW", axis: 0, rev: 1, da: -1, db: 0,
          fixedCoord: "b", laneCoord: lt ? BLOCK_S + off : BLOCK_S - off,
          leftTraffic: lt, laneKey: "NW:" + kindKey,
        };
      case "SW":
        return {
          dir: "SW", axis: 1, rev: 0, da: 0, db: 1,
          fixedCoord: "a", laneCoord: lt ? BLOCK_S + off : BLOCK_S - off,
          leftTraffic: lt, laneKey: "SW:" + kindKey,
        };
      case "NE":
      default:
        return {
          dir: "NE", axis: 1, rev: 1, da: 0, db: -1,
          fixedCoord: "a", laneCoord: lt ? BLOCK_S - off : BLOCK_S + off,
          leftTraffic: lt, laneKey: "NE:" + kindKey,
        };
    }
  }

  function screenVelocity(da, db) {
    return { vx: (Number(da) || 0) - (Number(db) || 0), vy: ((Number(da) || 0) + (Number(db) || 0)) * 0.5 };
  }

  function spriteFrontVec(tipo, axis, rev) {
    const sx = axis ? -1 : 1;
    const dir = rev ? -1 : 1;
    return { vx: sx * dir, vy: 0.5 * dir };
  }

  // Coincide 100% com People.at (0=S, 1=SE, 2=E, 3=NE, 4=N, 5=NW, 6=W, 7=SW)
  function rowPorVetor(da, db) {
    const ang = Math.atan2(Number(db) || 0, Number(da) || 0);
    return mod(1 + Math.round(-ang * 4 / Math.PI), 8);
  }

  // Ciclo semafórico real por eixo no cruzamento (736,736) — ALL-RED clearance evita colisões em X!
  function estadoSemaforoEixos(tema, tSec = 0) {
    const t = Math.max(0, Number(tSec) || 0);
    if (tema === "shibuya") {
      const u = mod(t, 18.0);
      if (u < 4.6) return { fase: "eixoA", eixoAVerde: true, eixoBVerde: false, pedestreVerde: false, allRed: false };
      if (u < 6.2) return { fase: "allredA", eixoAVerde: false, eixoBVerde: false, pedestreVerde: false, allRed: true };
      if (u < 10.8) return { fase: "eixoB", eixoAVerde: false, eixoBVerde: true, pedestreVerde: false, allRed: false };
      if (u < 12.4) return { fase: "allredB", eixoAVerde: false, eixoBVerde: false, pedestreVerde: false, allRed: true };
      return { fase: "pedestres", eixoAVerde: false, eixoBVerde: false, pedestreVerde: true, allRed: false };
    }
    // DM, Savassi, Rio, Nova York e Paris: ciclo periódico de 14s
    const u = mod(t, 14.0);
    if (u < 5.2) return { fase: "eixoA", eixoAVerde: true, eixoBVerde: false, pedestreVerde: false, allRed: false };
    if (u < 7.0) return { fase: "allredA", eixoAVerde: false, eixoBVerde: false, pedestreVerde: false, allRed: true };
    if (u < 12.2) return { fase: "eixoB", eixoAVerde: false, eixoBVerde: true, pedestreVerde: false, allRed: false };
    return { fase: "allredB", eixoAVerde: false, eixoBVerde: false, pedestreVerde: false, allRed: true };
  }

  function abreviarProjeto(txt, maxLen) {
    const clean = String(txt || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9 &+./*-]/g, " ")
      .replace(/\s+/g, " ").trim();
    if (!clean) return "";
    const limit = maxLen || 9;
    if (clean.length <= limit) return clean;
    const words = clean.split(" ").filter(Boolean);
    if (words[0].length <= limit) return words[0];
    // Sigla elegante se houver múltiplas palavras longas
    if (words.length >= 2) {
      const sigla = words.map(w => w[0]).join("").slice(0, limit);
      if (sigla.length >= 2 && words[0].length > limit + 2) return sigla;
    }
    // Abreviação sem cortar vogal solta feia
    const cut = words[0].slice(0, limit);
    return cut.replace(/[AEIOU]$/, (m) => cut.length >= limit && words[0].length > limit ? m : m).trim();
  }

  function sanitizeLabel(txt, maxLen) {
    return abreviarProjeto(txt, maxLen || 9);
  }
  function moodFromEscuro(escuro) {
    const e = Number(escuro) || 0;
    if (e >= 0.62) return 2;
    if (e >= 0.26) return 1;
    return 0;
  }
  function isRainClima(clima) {
    return clima === "garoa" || clima === "chuva" || clima === "tempestade";
  }

  function createEngine(options = {}) {
    const art = options.art || DEFAULT_ART;
    const Props = art && typeof art.getAllProps === "function" ? art.getAllProps() : Object.create(null);
    const PLAN = {
      seed: 237,
      street: "AV DM",
      avenue: "R CENTRAL",
      busLabel: "DM",
      busLine: "01",
      railLabel: "YAMANOTE",
      taxiColor: 0xffb716,
      pavementStyle: "padrao",
    };

    // --- Módulos reais do Pixel City Atlas Studio (escopo 100% isolado) ---
// Fixed palette slots let one lossless daylight plate carry all three skies.
// Groups are the harbor, park lakes, tidal flats, ponds and reflected lights.
const Water=(()=>{
 const palettes=[
  [0x1e7098,0x237ca0,0x288aa6,0x2d99ad,0x35aab4,0x4ebdb9,0x72ccc0,0x418f9c,0x23647d,0x185574,
   0x238890,0x2a999a,0x33a69e,0x47b4a2,0x64c3ac,0x4b9b8d,0x317778,0x235f6b,
   0x247eac,0x2892b5,0x30a5ba,0x39babe,0x53ccc1,0x74d6c2,0x9ddfbe,0x408384,
   0x3a9387,0x58bfc5,0xe9cb86,0x8ccbd0,0x4e9b94,0x96b6a1],
  [0x41557e,0x4a6089,0x566d94,0x697998,0x8389a3,0x9b93a0,0xbd9e9c,0x79677b,0x524d69,0x323e61,
   0x526984,0x5e788f,0x6b8593,0x87969a,0xa69f96,0x827979,0x536373,0x3c5064,
   0x4c5c8d,0x596997,0x68799d,0x7d86a0,0x96919f,0xbca09e,0xe1b795,0x6b677b,
   0x65797c,0xa0908e,0xffb55e,0xa9def0,0x779494,0xaa8388],
  [0x10264c,0x122e56,0x153660,0x193f68,0x1e4971,0x255779,0x306481,0x203e61,0x122947,0x0e2040,
   0x102e50,0x12395c,0x174265,0x1c4a69,0x24586e,0x173e59,0x122e49,0x0c2036,
   0x132d59,0x163560,0x184167,0x1b4a70,0x265579,0x326488,0x437891,0x193853,
   0x153e54,0x397296,0xffb757,0x81c8ed,0x54aca7,0x334667]
 ]
 const {abs,max,min,sin,cos,PI,floor,round,imul}=Math
 const pack=c=>(255<<24)|(c>>>16)|(c&0xff00)|((c&255)<<16)
 const inks=palettes.map(a=>a.map(pack))
 function blend(c,d,k){
   // Integer coverage 0..256, in the compositor's native ABGR order.
   k|=0
   const r=c&0xff00ff,g=c&0xff00
   return 0xff000000|((r+((((d&0xff00ff)-r)*k)>>8))&0xff00ff)|((g+((((d&0xff00)-g)*k)>>8))&0xff00)
 }
 function light(c,slot,m){
   const other=inks[m][slot]
   if(slot===28||slot===29)return blend(other,inks[m][4],m===2?63:112)
   if(slot===30)return blend(inks[m][0],other,m===2?129:104)
   if(slot===31)return blend(c,other,m===2?220:138)
   const base=inks[0][slot]
   if((base|0)===(c|0))return other
   const r=c&255,g=c>>8&255,b=c>>16&255
   const k=m===1?.59:.35
   const ch=(v,n)=>min(255,max(0,(other>>n&255)+k*(v-(base>>n&255))))
   return 0xff000000|ch(r,0)|(ch(g,8)<<8)|(ch(b,16)<<16)
 }
 // A tile indexes its wet intervals once. Dry blocks have no wave cost.
 function chart(tile,size){
   if(tile.wet)return tile.wet
   const starts=new Uint32Array(size+1),edges=[]
   for(let y=0;y<size;y++){
     starts[y]=edges.length
     let start=-1,calm=0
     for(let x=0,p=y*size;x<size;x++,p++){
       const wet=(tile.light[p]&7)===4
       const slow=wet&&tile.z[p]>=3?1:0
       if(start>=0&&(!wet||slow!==calm)){
         edges.push(start,x,calm)
         start=-1
       }
       if(wet&&start<0){start=x;calm=slow}
     }
     if(start>=0)edges.push(start,size,calm)
   }
   starts[size]=edges.length
   return tile.wet={starts,edges:Uint16Array.from(edges)}
 }
 function hash(x,y){
   let n=imul(x,0x1f1f1f1f)^imul(y,0x35a3f455)
   n=imul(n^(n>>>16),0x7feb352d)
   n=imul(n^(n>>>15),0x846ca68b)
   return (n^(n>>>16))>>>0
 }
 // Two superposed currents at different scales. Tables are periodic in
 // world space, so camera motion and tile changes never reset their phases.
 const NX=1024,NY=512
 function field(octaves,seed){
   const grid=new Float32Array(NX*NY)
   for(const [w,h,weight] of octaves){
     const r=NX/w,s=NY/h,noise=new Float32Array((r+1)*(s+1))
     for(let y=0;y<=s;y++)for(let x=0;x<=r;x++)
       noise[y*(r+1)+x]=(hash(x%r+seed,y%s+seed)/2147483648-1)*weight
     for(let y=0,j=0;y<NY;y++){
       const f=(y%h)/h,q=f*f*(3-2*f),row=floor(y/h)*(r+1)
       for(let k=0;k<r;k++){
         const a=noise[row+k]*(1-q)+noise[row+r+1+k]*q
         const b=noise[row+k+1]*(1-q)+noise[row+r+2+k]*q
         for(let i=0;i<w;i++){
           const v=i/w
           grid[j++]+=a+(b-a)*v*v*(3-2*v)
         }
       }
     }
   }
   return Int8Array.from(grid,v=>round(v))
 }
 let swell,chop
 function prepare(){
   if(swell)return
   swell=field([[64,32,24],[32,8,21],[16,4,18],[8,2,12],[4,1,9]],491)
   chop=field([[32,16,14],[16,4,15],[8,2,15],[8,1,13],[4,1,13]],192)
 }
 const colorSets=[
  [0x11446d,0x70d9d8,0xaeefe5,0xfffddb,0xafe4ca],
  [0x303566,0xe2a2a2,0xffbb86,0xffefb5,0xff955d],
  [0x070f32,0x497fb0,0x74afcf,0xd6f1ff,0x6396bc]
 ].map(a=>a.map(pack))
 function stroke(dst,mask,x,y,n,w,h,c,f){
   if(y<0||y>=h||x>=w||x+n<=0)return
   for(let i=y*w+max(0,x),end=y*w+min(w,x+n);i<end;i++)
     if((mask[i]&7)===4)dst[i]=blend(dst[i],c,f)
 }
 function paint(frame,t,m,scene){
   const {dst,src,mask,spans,w,h,l,top}=frame
   if(!spans.length)return
   prepare()
   const [dark,pale,foam,spark,gold]=colorSets[m]
   const x0=scene.sunX??0
   const phase=t*.92
   const pitch=w*h>4600000?8:4
   for(let n=0;n<spans.length;n+=4){
     const y=spans[n],lo=spans[n+1],end=spans[n+2],wy=y+top
     const line=y*w,band=wy>>1,calm=spans[n+3]
     const a=phase*(calm?2.6:4.4)+2*sin(wy*.021+t*.37)
     const b=phase*(calm?1.4:2.9)+1.8*cos(wy*.039-t*.34)
     const a0=floor(a),b0=floor(b),fa=a-a0,fb=b-b0
     const i=(band&511)<<10,j=((band+39)&511)<<10
     const skew=round((sin(band*.68+phase*1.72)*4+sin(band*.26-phase*1.07)*4+sin(wy*.84+phase*2)*1.9)*(calm?.54:1))
     const sun=x0+104*sin(wy*.008)+24*sin(wy*.24+t*.9)+87*cos(wy*.003)
     for(let x=lo;x<end;){
       const X=x+l,k=X>>2,u=k+a0,v=k-b0
       const p=swell[i+(u&1023)],q=chop[j+(v&1023)]
       const f=p+(swell[i+((u+1)&1023)]-p)*fa
       const g=q+(chop[j+((v-1)&1023)]-q)*fb
       const value=f+g,off=skew+((g*.13)|0)
       const idx=line+x+off
       let c=src[(x+off>=0&&x+off<w&&(mask[idx]&7)===4)?idx:line+x]
       const amp=calm?.69:1
       if(value< -14)c=blend(c,dark,amp*(value< -49?65:value< -33?41:22))
       else if(value>10)c=blend(c,pale,amp*(value>53?70:value>35?41:value>23?25:12))
       const focal=abs(X-sun)
       if(m===1&&focal<850){
         const k=1-focal/850
         const amount=k*k*min(168,max(0,79+g*1.85+f))
         c=blend(c,gold,amount)
         if(value+56*k>66)c=blend(c,spark,min(223,(value+56*k-66)*4))
       }
       if(g>27&&value>27){
         const k=min(178,(g-27)*3+(value>52?30:0))
         c=blend(c,foam,k*amp)
       }
       const z=min(end,x+pitch-(X&(pitch-1)))
       for(let e=line+x;e<line+z;e++)dst[e]=c
       x=z
     }
   }
   // Broken wind crests. A wavelet grows sideways, briefly catches light,
   // then shrinks. The small companion crests move at the same speed.
   for(let cy=floor((top-12)/19);cy<=floor((top+h+12)/19);cy++){
     for(let cx=floor((l-56)/64);cx<=floor((l+w+56)/64);cx++){
       const s=hash(cx,cy),x=cx*64+(s&63)-l,y=cy*19+(s>>>6)%19-top
       if(y< -7||y>h+7)continue
       const tag=mask[min(h-1,max(0,y))*w+min(w-1,max(0,x))]
       if((tag&7)!==4)continue
       const kind=tag>>3,calm=kind>=10&&kind<=17||kind===26
       const k=sin(t*(.83+(s>>16&15)*.043)+(s>>>13&1023)*.043)
       if(k< -.18)continue
       const power=(k+.18)*.84
       const X=x+round(sin(t*.83+(s&1023))*9),d=2+round((6+(s>>>18&15))*power)
       const opacity=power*(calm?99:m===2?91:149)
       stroke(dst,mask,X-(d>>1),y,d,w,h,foam,opacity)
       stroke(dst,mask,X-2,y+1,d>>1,w,h,dark,opacity*.68)
       if((s&7)<4){
         stroke(dst,mask,X+(d>>1)+3,y-1,1+(d>>2),w,h,foam,opacity*.91)
         stroke(dst,mask,X-d,y+4,d>>1,w,h,pale,opacity*.8)
       }
       if((s&31)===4&&power>.57){
         const f=(power-.57)*2.32
         stroke(dst,mask,X-3,y,7,w,h,spark,233*f)
         if(f>.65&&!calm){
           for(let j=-3;j<=3;j++)stroke(dst,mask,X,y+j,2,w,h,spark,193*f)
           stroke(dst,mask,X-1,y-1,3,w,h,spark,200*f)
         }
       }
     }
   }
   if(m)lamps(frame,t,m,scene)
 }
 function lamps({dst,mask,w,h,l,top},t,m,scene){
   const gold=pack(0xff9c38),sun=pack(0xffda76),cream=pack(0xfff5bb)
   for(const lamp of scene.lights){
     const [a,b,r,type,z]=lamp
     if(type!==0||z<35)continue
     const x=round(a-l),y=round(b+2*z-top)
     if(x< -68||x>w+68||y< -145||y>h+145)continue
     const torch=scene.torch&&a===scene.torch[0]&&b===scene.torch[1]
     if(torch&&r<80)continue
     const len=torch?137:min(79,z*.86),radius=torch?26:12
     for(let j=-floor(len*.64);j<=len;j++){
       const Y=y+j
       if(Y<0||Y>=h)continue
       const f=max(0,1-abs(j<0?j*1.56:j)/len)
       const ripple=sin(j*.31+a+t*1.8)+.52*sin(j*1.07+t*2.4)
       const u=x+round(ripple*(5+(1-f)*9)+sin(j*.093-t)*6)
       const q=f*(m===1?.54:1)*(torch?1:.81)
       const half=round(radius*(.84+.27*ripple+.3*f))
       for(let i=-half;i<=half;i++){
         const X=u+i
         if(X<0||X>=w)continue
         const p=Y*w+X
         if((mask[p]&7)!==4)continue
         const k=(1-abs(i)/half)*q
         dst[p]=blend(dst[p],gold,k*(ripple>0?159:84))
       }
       if(j%3===0&&ripple>-.79){
         const n=round(half*(.43+.4*sin(j*2+t)+.48*f))
         stroke(dst,mask,u-(n>>1),Y,n,w,h,ripple>.5?cream:sun,min(253,304*q))
       }
     }
   }
 }
 // The visible bottom of each column is the contact line. Displace each
 // reflected scanline together, then split it into shorter wavelets. Near
 // the hull the reflection should still read as painted steel and glass.
 function hull({dst,mask,w,h,l,top},z,terrain,x,y,t,m,speed){
   const mid=round(y),left=max(0,round(x)-200),right=min(w,round(x)+201)
   const bottom=min(h-1,mid+103),low=max(0,mid-99)
   if(right<=left||bottom<low)return
   prepare()
   const shade=pack(m===2?0x07122b:0x0c3149)
   const edge=pack(m===2?0x77a2bc:m?0xffdb9e:0xc0fff1)
   const limits=new Int32Array(right-left)
   for(let u=left;u<right;u++){
     let v=bottom
     for(;v>=low;v--){
       const p=v*w+u
       if(z[p]>terrain[p]&&z[p]<=26)break
     }
     limits[u-left]=v<low?-1:v
   }
   for(let v=max(0,low);v<min(h,bottom+153);v++){
     const wy=v+top
     const a=sin(wy*.31+t*1.83)+.52*cos(wy*1.07-t*2.6)
     const b=sin(wy*.19-t*1.12)+.61*sin(wy*.8+t*2.5)
     for(let u=left,p=v*w+left;u<right;u++,p++){
       const foot=limits[u-left],j=v-foot
       if(foot<0||j<1||j>148||(mask[p]&7)!==4||z[p]>terrain[p])continue
       const X=u+l,n=swell[((wy&511)<<10)+((X+floor(t*5))&1023)]/45
       const q=a*.67+b*.31+n*.55,spread=.8+j*(.078+.016*speed)
       const sx=u+round(q*spread),base=limits[sx-left]
       const sy=base-j+round((b+n)*spread*.57)
       const src=sy*w+sx
       let c=dst[p]
       if(j<25)c=blend(c,shade,(1-j/25)*148)
       if(base>=0&&sy>=0&&sy<h&&z[src]>terrain[src]){
         const tone=dst[src],f=1-j/149
         const lamp=m&&((tone&255)>180||(tone>>8&255)>154)
         const strength=(lamp?211:156)*f*(.84+q*.16)
         c=blend(c,tone,strength)
       }
       if(j<3&&q>.08)c=blend(c,edge,(q-.08)*(31+speed*94))
       dst[p]=c
     }
   }
 }

 // Foam collects at the edges of neighboring bubbles. Bake the ridge
 // distances once. World coordinates and the simulation clock, rather
 // than the current screen or random numbers per frame, drive the drift.
 let cells
 function foamField(){
   const field=new Uint8Array(256*256)
   for(let v=0;v<256;v++)for(let u=0;u<256;u++){
     const x=u/8,y=v/8
     let first=10,second=10
     for(let j=floor(y)-1;j<=floor(y)+1;j++)for(let i=floor(x)-1;i<=floor(x)+1;i++){
       const n=hash(i&31,j&31)
       const a=x-i-.15-(n&255)*.00275,b=y-j-.15-(n>>>8&255)*.00275
       const d=a*a+b*b
       if(d<first){second=first;first=d}else if(d<second)second=d
     }
     field[v*256+u]=round(255*max(0,1-(Math.sqrt(second)-Math.sqrt(first))*5.2))
   }
   return field
 }
 // Rasterize a strip across the water in screen space. Carry a lateral
 // coordinate and the local energy across its cross-section. Narrow wave
 // crests use the same geometry as the broad, aerated propeller wash.
 function ribbon(frame,A,B,foam,light,wash,dark,t,jet){
   const {dst,mask,w,h,l,top}=frame
   const P=[A[0],A[1],B[1],B[0]]
   const y0=max(0,Math.ceil(min(P[0][1],P[1][1],P[2][1],P[3][1])))
   const y1=min(h,Math.ceil(max(P[0][1],P[1][1],P[2][1],P[3][1])))
   const shift=floor(t*5)
   for(let y=y0;y<y1;y++){
     let lo=Infinity,hi=-Infinity,a,b,c,d
     for(let k=0;k<4;k++){
       const p=P[k],q=P[(k+1)%4]
       if((p[1]>y)===(q[1]>y))continue
       const f=(y-p[1])/(q[1]-p[1]),x=p[0]+f*(q[0]-p[0])
       const r=p[2]+f*(q[2]-p[2]),e=p[3]+f*(q[3]-p[3])
       if(x<lo){lo=x;a=r;c=e}
       if(x>hi){hi=x;b=r;d=e}
     }
     const end=min(w,Math.ceil(hi)),Y=y+top
     const noise=(Y&511)<<10,den=1/(hi-lo)
     for(let x=max(0,Math.ceil(lo)),i=y*w+x;x<end;x++,i++){
       if((mask[i]&7)!==4)continue
       const f=(x-lo)*den,X=x+l
       const n=chop[noise+((X-shift)&1023)]*.014
       const s=swell[noise+((X+shift)&1023)]*.017
       const r=a+f*(b-a)+n*(jet?.22:.36)+s*.23
       const power=c+(d-c)*f
       if(abs(r)>=1)continue
       let col=dst[i]
       if(jet){
         const k=min(1,power*(1-r*r)*(.87+n*.34+s*.24))
         const u=round(X*.73+4*s+2*n),v=round(1.5*Y+4*n)-shift
         const lace=cells[(v&255)*256+(u&255)]
         const small=cells[((v*2+shift)&255)*256+((u*2+shift)&255)]
         const bubbles=clamp01((lace+small*.29)/212+.38*n+.21*s)
         col=blend(col,wash,121*k)
         col=blend(col,foam,min(246,k*(20+220*bubbles+58*k)))
       }else{
         const crest=max(0,1-abs(r+.17)*2.4)
         col=blend(col,r>.22?dark:light,power*(1-r*r)*(r>.22?68:90))
         col=blend(col,foam,166*crest*power*clamp01(.81+n+s*.45))
       }
       dst[i]=col
     }
   }
 }
 const wakeSeconds=3.75
 function wake(frame,pose,t,m){
   const {l,top}=frame
   const bright=pack(m===2?0xb1d7ec:m===1?0xfff1d4:0xf1fffb)
   const sea=pack(m===2?0x5b93b6:m===1?0xeac4af:0x8ddbd8)
   const wash=pack(m===2?0x3778a1:m===1?0xc5a7a0:0x46b4b5)
   const dark=pack(m===2?0x091535:0x0d4f68)
   prepare()
   if(!cells)cells=foamField()
   const previous=[]
   function strip(id,s,u,v,x,y,r,p,jet=false){
     const a=s.a+x*u-y*v,b=s.b+x*v+y*u
     const X=a-b-l,Y=(a+b)*.5-top,dx=(u+v)*r,dy=(v-u)*r*.5
     const next=[[X-dx,Y-dy,-1,p],[X+dx,Y+dy,1,p]]
     if(previous[id])ribbon(frame,previous[id],next,bright,sea,wash,dark,t,jet)
     previous[id]=next
   }
   // The bow parts the surface, feeding the two shoulder waves. Project
   // each side independently so the near face occludes the opposite one.
   const now=pose(t),U=cos(now.heading),V=sin(now.heading)
   const speed=min(1,now.speed/146)
   if(speed>.02)for(let k=0;k<=20;k++){
     const f=k/20,r=1-(1-f)**2,x=134-71*f
     for(let j of [-1,1]){
       const a=sin(t*5+j*3+k*1.71)
       strip(8+j,now,U,V,x,j*(9+39*r+a*1.5),4+6*r,speed*(.94+.12*a))
     }
   }
   // Sample old headings as well as old positions, preserving the bend
   // after a turn. Prop wash dissipates faster than the trailing crests.
   for(let j=0;j<=78;j++){
     const f=j/78,age=f*wakeSeconds,s=pose(t-age)
     if(s.speed<.1){previous.length=0;continue}
     const u=cos(s.heading),v=sin(s.heading),pace=min(1,s.speed/145)
     const power=pace*(1-f)*(1-.28*f)
     for(let k of [-1,1]){
       const roll=sin((t-age)*5+3*k)*1.8+cos((t-age)*9)*1.4
       // Two distinct propeller jets spread and mix a hull length astern.
       if(f<.86)strip(k<0?0:10,s,u,v,-118,k*(16+8*f+roll),13+47*f,power*(1-f/.86)*1.58,true)
       strip(2+k,s,u,v,63,k*(48+pace*f*215+roll),10+15*f,power*.98)
       strip(5+k,s,u,v,-100,k*(36+pace*f*183+roll),8+11*f,power*.83)
     }
   }
 }
 function clamp01(x){return max(0,min(1,x))}
 // Three receding fronts with a bright lip and a quieter trailing trough.
 // Keep the origin in world space. A wake is clipped at the real shoreline.
 function ripple({dst,mask,w,h},x,y,t,m,radius){
   if(t<0||t>2.25)return
   const [dark,,crest,spark]=colorSets[m]
   for(let n=0;n<3;n++){
     const age=(t-n*.18)/1.83
     if(age<0||age>=1)continue
     const strength=(1-age)**1.24*(1-.18*n)
     const r=3+radius*(1.45*age-.45*age*age)
     const steps=round(22+r*2.3)
     for(let j=0;j<steps;j++){
       const a=j*2*PI/steps
       const q=sin(9*a+t*2)+cos(16*a-t*3)
       if(q+1.1<age*1.85)continue
       const d=r+q*age*1.1
       const u=round(x+cos(a)*d),v=round(y+sin(a)*d*.49)
       const light=q>.6?spark:crest
       stroke(dst,mask,u-1,v+1,3,w,h,dark,93*strength)
       stroke(dst,mask,u-1,v,3,w,h,light,175*strength)
     }
   }
   if(t<.45){
     const f=t/.45
     for(let k=0;k<7;k++){
       const a=k*2.4
       const u=round(x+cos(a)*f*21),v=round(y+sin(a)*f*9-(8+k*2)*sin(PI*f))
       stroke(dst,mask,u,v,2,w,h,spark,221*(1-f))
       stroke(dst,mask,u,v+1,2,w,h,crest,148*(1-f))
     }
   }
 }
 return {palettes,light,chart,paint,blend,stroke,hull,wake,wakeSeconds,ripple}
})()

const Pixel=(()=>{
const {sin,cos,PI,abs,min,max,floor,round,ceil,sqrt}=Math, tau=PI*2
let state=1074
function seed(n){state=n|0}
function r(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const int=(a,b)=>floor(a+(b-a+1)*r()), pick=a=>a[floor(r()*a.length)]
const clamp=n=>n<=0?0:n>=255?255:n|0
const rgb=(a,b,c)=>(clamp(a)<<16)|(clamp(b)<<8)|clamp(c)
const mix=(a,b,t)=>rgb((a>>16&255)*(1-t)+(b>>16&255)*t,(a>>8&255)*(1-t)+(b>>8&255)*t,(a&255)*(1-t)+(b&255)*t)
const dark=(c,t=.26)=>mix(c,0x222245,t),lit=(c,t=.24)=>mix(c,0xfff7ce,t)
const bulb=0x1000000, neon=0x2000000, cold=0x3000000, wave=0x4000000, ink=0x313550
const wstate={}
let W,H,L,T,pic,Z,shadow
function init(w,h,l,t){
 W=w;H=h;L=l;T=t
 pic=new Uint32Array(w*h); Z=new Uint16Array(w*h);shadow=new Uint8Array(w*h)
 Object.assign(wstate,{W,H,L,T,pic,Z,shadow})
}
function plot(x,y,z,c){
 x=round(x)-L;y=round(y)-T;z=round(z)
 if(x<0||x>=W||y<0||y>=H)return
 let p=x+y*W
 if(z>=Z[p]){Z[p]=z;pic[p]=c}
}
const proj=(a,b,z=0)=>[a-b,(a+b)/2-z,z]
function dot(a,b,z,c,size=1){for(let j=0;j<size;j++)for(let i=0;i<size;i++)plot(a-b+i,(a+b)/2-z+j,z,c)}
function poly(P,c){
 let lo=1e8,hi=-1e8
 for(const p of P){lo=min(lo,p[1]);hi=max(hi,p[1])}
 let a=0,b=0,x=0,y=0,z=0,k=0
 const n=P.length
 for(let j=max(T,ceil(lo));j<min(H+T,ceil(hi));j++){
   let left=1e8,right=-1e8,lz=0,rz=0
   for(let i=0;i<n;i++){
    const p=P[i],q=P[i===0?n-1:i-1]
    if((p[1]>j)===(q[1]>j))continue
    k=(j-p[1])/(q[1]-p[1])
    x=p[0]+(q[0]-p[0])*k
    z=p[2]+(q[2]-p[2])*k
    if(x<left){left=x;lz=z}
    if(x>right){right=x;rz=z}
   }
   if(right<L||left>=L+W||right===left)continue
   a=max(L,ceil(left-.00001));b=min(L+W,ceil(right-.00001))
   let i=(j-T)*W+a-L,step=(rz-lz)/(right-left)
   z=lz+(a-left)*step+.501
   for(x=a;x<b;x++,i++,z+=step)if((z|0)>=Z[i]){Z[i]=z;pic[i]=c}
 }
}
function face(P,c){poly(P.map(p=>proj(...p)),c)}
function line(p,q,c,size=1){
 let x=p[0]-p[1],y=(p[0]+p[1])*.5-p[2],dx=q[0]-q[1]-x,dy=(q[0]+q[1])*.5-q[2]-y,dz=q[2]-p[2]
 let n=max(1,ceil(max(abs(dx),abs(dy))))
 for(let i=0;i<=n;i++){
 let k=i/n,xx=round(x+k*dx),yy=round(y+k*dy),zz=round(p[2]+k*dz)
 for(let h=0;h<size;h++)for(let w=0;w<size;w++)plot(xx+w,yy+h,zz,c)
 }
}
function flat(a,b,w,d,z,c){face([[a,b,z],[a+w,b,z],[a+w,b+d,z],[a,b+d,z]],c)}
// side 0 is the sunny facade, 1 the cool one. Units go left to right for both.
function wall(s,a,b,z,w,h,c){
 const x=a-b,y=(a+b)*.5-z,k=s?-.5:.5
 poly([[x,y,z],[x+w,y+k*w,z],[x+w,y+k*w-h,z+h],[x,y-h,z+h]],c)
}
function box(a,b,z,w,d,h,c,l=dark(c,.12),r=dark(c,.34)){
 wall(0,a,b+d,z,w,h,l);wall(1,a+w,b+d,z,d,h,r)
 flat(a,b,w,d,z+h,c)
}
function ellipse(x,y,rx,ry,z,c,vertical=false){
 if(x+rx<L||x-rx>=L+W||y+ry<T||y-ry>=T+H)return
 for(let j=ceil(-ry);j<=ry;j++){
   let dx=round(rx*sqrt(max(0,1-j*j/(ry*ry))))
   let dep=vertical?max(0,round(z-j)):round(z)
   for(let i=-dx;i<=dx;i++)plot(x+i,y+j,dep,c)
 }
}
function disk(a,b,z,r,c){ellipse(a-b,(a+b)*.5-z,r,r*.5,z,c)}
function cyl(a,b,z,r,h,c,l=dark(c,.15),right=dark(c,.42),n=48){
 for(let i=0;i<n;i++){
  let t=i*PI/n,t2=(i+1)*PI/n
  let p=a-b+cos(t)*r,q=a-b+cos(t2)*r,y=(a+b)/2-z+sin(t)*r*.5,v=(a+b)/2-z+sin(t2)*r*.5
  poly([[p,y,z],[q,v,z],[q,v-h,z+h],[p,y-h,z+h]],i>n*.55?l:i<n*.32?right:mix(l,right,.48)|(l&0xf000000))
 }
 disk(a,b,z+h,r,c)
}
function shade(x,y,rx,ry,v=85){
 for(let j=ceil(max(-ry,T-y));j<=min(ry,T+H-y-1);j++){
  let dx=round(rx*sqrt(max(0,1-j*j/(ry*ry)))),ix=max(0,round(x)-L-dx),ex=min(W,round(x)-L+dx),a=(round(y)+j-T)*W
  for(let i=ix;i<ex;i++)if(shadow[a+i]<v)shadow[a+i]=v
 }
}
function sprite(name,a,b,z=1,variant=0){
 const meta=Props[name],im=meta
 let x=round(a-b-meta.anchor[0]),y=round((a+b)/2-z-meta.anchor[1]),w=im.width,h=im.height,arr=im.data
 if(x+w<L||x>=L+W||y+h<T||y>=T+H)return
 const plant=/tree|bush|sapling/.test(name)
 if(z<=4)shade(a-b+2,(a+b)/2+2,plant&&h>70?18:w*.5,plant&&h>70?9:w*.22,95)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   let p=(j*w+i)*4
   if(arr[p+3]<128)continue
   let R=arr[p],G=arr[p+1],B=arr[p+2],c=rgb(R,G,B)
   if(plant){
     if(G>R*1.09){
       const s=max(0,G-45)
       c=rgb(20+s*(variant===1?.46:variant===2?1.58:1.08),46+s*1.31,58+s*(variant===1?.67:variant===2?.06:.28))
     }else if(name==='tree_pink'&&j<h*.72)c=variant?rgb(R*.75,G*.95,B*1.28):rgb(R*1.1,G*1.12,B*1.05)
   }else if(name==='street_lamp'&&R>148)c|=bulb
   else if(name==='parasol_table'&&R>G*1.35&&j<h*.55&&variant)c=variant===1?rgb(R,G*.7+67,B*.5):rgb(G*.75,R*.82,R*.88)
   const depth=max(z,round(meta.anchor[1]-j+z))
   plot(x+i,y+j,depth,c)
 }
}
// Compact 5 x 7 sign painter. Lettering is drawn on the facade, not in the ground texture.
const fonts={
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101311110f',H:'1111111f111111',I:'0e04040404040e',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',Y:'11110a04040404',Z:'1f01020408101f',
 0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',8:'0e11110e11110e',9:'0e11110f01010e','-':'0000001f000000','+':'0004041f040400','&':'0c120c0d12150a','.':'00000000000606','/':'01010204081010','*':'04150e1f0e1504'
}
function letters(str,paint){
 for(let i=0;i<str.length;i++){
 let f=fonts[str[i]];if(!f)continue
 for(let j=0;j<7;j++){let bits=parseInt(f.slice(j*2,j*2+2),16)
 for(let k=0;k<5;k++)if(bits&(16>>k))paint(i*6+k,j)}
 }
}
function label(s,a,b,z,w,str,m,c){
 const step=(w-(str.length*6-1)*m)/2
 letters(str,(x,y)=>{let k=step+x*m;wall(s,a+(s?0:k),b-(s?k:0),z+(6-y)*m,m,m,c)})
}
function shadeMap(){
 let {W,H,Z,shadow,pic}=wstate
 for(let y=1;y<H-2;y++)for(let x=1,i=y*W+1;x<W-2;x++,i++){
  const z=Z[i];if(z<8)continue
  let u=x+round(z*.84),v=y+round(z*1.14)
  if(u+2>=W||v+2>=H)continue
  const p=v*W+u
  shadow[p]=max(shadow[p],78);shadow[p+1]=max(shadow[p+1],78)
  shadow[p+W]=max(shadow[p+W],78);shadow[p+W+1]=max(shadow[p+W+1],78)
 }
 for(let y=1;y<H-1;y++)for(let x=1,i=y*W+1;x<W-1;x++,i++){
   let c=pic[i],z=Z[i],edge=z-min(Z[i+1],Z[i-1],Z[i-W],Z[i+W])
   if(z<=6&&shadow[i])c=mix(c,0x251f53,shadow[i]/226)|(c&0xf000000)
   if(edge>=8&&z>6)c=mix(c,0x18213f,edge>18?.72:.5)|(c&0xf000000)
   if(z<=3&&(Z[i+2]>4||Z[i+W]>4||Z[i-2]>4||Z[i-W]>4))c=mix(c,0x342943,.29)|(c&0xf000000)
   pic[i]=c
 }
}
function move(l,t){ L=l; T=t; wstate.L=l; wstate.T=t }
return {sprite,move,seed,r,int,pick,clamp,rgb,mix,dark,lit,bulb,neon,cold,wave,ink,wstate,init,plot,proj,dot,poly,face,line,flat,wall,box,ellipse,disk,cyl,shade,letters,label,tau,shadeMap}
})()

const drawTree=(()=>{
// Small-scale tree portraits. A private stream at each planting point lets us
// change twig density without changing the streets, characters or traffic.
const {plot,shade,wstate}=Pixel
const {sin,cos,PI,sqrt,ceil,round,max,min,abs,floor}=Math
function paint(a,b,type,variant,h,size=1,base=0){
 const x=round(a-b),ground=round((a+b)/2)-base
 const {W,H,L,T}=wstate
 if(x<L-120||x>L+W+120||ground<T-10||ground>T+H+320)return
 let seed=Math.imul(round(a*12),73856093)^Math.imul(round(b*12),19349663)^0x72f53
 const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
 const range=(lo,hi)=>lo+random()*(hi-lo)
 // Local y is height above pavement. All silhouettes use one consistent
 // depth plane so a passer-by can cross either in front or behind a tree.
 function mark(u,v,c){plot(x+u,ground-v,base+max(4,round(v)+2),c)}
 function dab(u,v,w,c){for(let j=0;j<w;j++)for(let i=0;i<w;i++)mark(u+i,v+j,c)}
 function stroke(u,v,U,V,w,c){
   const n=max(1,ceil(max(abs(U-u),abs(V-v))))
   for(let i=0;i<=n;i++)dab(u+(U-u)*i/n,v+(V-v)*i/n,w,c)
 }
 const bark=[0x30273a,0x543843,0x745046,0x9a6e53,0xc89161,0xe8b876]
 const green=[
   [0x172e38,0x1e423c,0x295c43,0x38754a,0x629350,0x90b84f,0xb9d95f,0xe4ed8d],
   [0x152f3f,0x1b4147,0x185950,0x287964,0x429771,0x73b665,0xa1d374,0xdee88b],
   [0x1c3140,0x2e4b43,0x415f3e,0x5d8044,0x85a040,0xadc746,0xd9d552,0xffed8a]]
 const bloom=[
   [0x402e46,0x603753,0x854263,0xac5978,0xd77b92,0xf69daa,0xffc8bd,0xffeada],
   [0x252e50,0x413674,0x564486,0x7459a3,0x9075c5,0xb698ea,0xdbc1ff,0xfce7ff],
   [0x422438,0x6f2936,0x913831,0xb53429,0xd8582d,0xef7d37,0xffa744,0xffda86],
   [0x4a3416,0x734e1c,0x9e6c1e,0xc9941d,0xe8b926,0xffd43c,0xffe77d,0xfff6be]]
 const trunkWidth=type===4?6:type===3?3:type===0?8:5
 shade(x+3,ground+2,trunkWidth*2+4,trunkWidth+1,85)
 shade(x,ground,trunkWidth+3,4,138)
 // Trunk flares, short exposed roots and a contact shadow.
 for(let i=-2;i<=2;i++){
   const d=i*trunkWidth*.94,y=range(-1,3)
   stroke(d,y,d*.32,11,2,bark[0])
   stroke(d,y+1,d*.32,11,1,bark[i<0?3:1])
 }
 function limb(u,v,U,V,r,R){
   const n=max(1,ceil(max(abs(U-u),abs(V-v))))
   for(let j=0;j<=n;j++){
     const t=j/n,l=round(r+(R-r)*t),dx=u+(U-u)*t,dy=v+(V-v)*t
     for(let k=-l;k<=l;k++){
       const m=k/(l||1)
       const key=abs(k)===l?0:m>.4?1:m>=-.22?2:m<-.5?4:3
       mark(dx+k,dy,bark[key])
       if(abs(U-u)>abs(V-v))mark(dx,dy+k,bark[k>0?3:1])
     }
   }
 }
 if(type===4){
   // Ring scars on a slender, tapering Washingtonia trunk.
   const lean=variant*.55,fan=random()<.34,cx=round(lean)
   const axis=t=>round(lean*t+sin(t*PI)*lean*.3)
   for(let i=1;i<h;i++){
     const t=i/h,w=round((fan?4.1:5.5)+max(0,4-i*.17)+max(0,6-(h-i)*.25))
     for(let j=-w;j<=w;j++){
       const m=j/w,scar=floor(i+m*m*1.6-m*.7)%7
       let k=abs(j)===w?0:m>.48?1:m>-.05?2:m<-.68?4:3
       if(scar===1&&k>1)k--
       if(!scar&&k>2)k++
       mark(axis(t)+j,i,bark[k])
     }
   }
   for(let i=0;i<32;i++){
     const u=cx+range(-11,11)
     stroke(cx+(u-cx)*.4,h-4,u,h-range(9,23),2,bark[i%3+1])
   }
   const leaf=fan?[0x183342,0x1a4646,0x266151,0x358162,0x5e9c60,0x8bb851,0xbcd56a,0xe3e88d]:green[1]
   const leaves=[]
   for(let layer=0;layer<3;layer++){
     const count=(fan?[7,9,6]:[9,11,7])[layer],phase=range(0,PI)
     for(let j=0;j<count;j++){
       const t=j*2*PI/count+phase+range(-.14,.14)
       leaves.push({vx:cos(t),vy:sin(t),layer})
     }
   }
   if(fan)for(let j=0;j<7;j++){
     const t=j*2*PI/7
     leaves.push({vx:.47*cos(t),vy:.48*sin(t),layer:1})
   }
   leaves.sort((a,b)=>a.vy-b.vy)
   for(const {vx,vy,layer} of leaves){
     const front=vy>.3,light=min(5,max(1,round(2.8+layer*1.13-vx-.31*vy+range(-.4,.4))))
     const l=[48,62,35][layer]*size*range(.79,1.14)
     const U=vx*l,V=([-.53,.03,1.14][layer]-.50*vy)*l,arch=[12,22,11][layer]*size
     const px=t=>cx+U*t,py=t=>h+V*t+arch*sin(t*PI)
     if(fan){
       // Open blades spring from an arching stem. Cut into the tips so the
       // fan reads as an individual leaf even against a neighbouring crown.
       const reach=range(.55,.73),p=px(reach),q=py(reach)
       const angle=Math.atan2(V*.62-arch*.48,U*.56)+range(-.15,.15)
       const r=(layer===1?28:23)*size*range(.72,1.1),bend=range(3,9)*size
       for(let i=0;i<10;i++){
         const s=i*reach/10,e=(i+1)*reach/10
         stroke(px(s),py(s),px(e),py(e),2,leaf[1])
         stroke(px(s),py(s)+1,px(e),py(e)+1,1,leaf[light+1])
       }
       for(let j=-12;j<=12;j++){
         const theta=angle+j*.055,d=r*(1-.00165*j*j)*range(.89,1.08)
         const a=cos(theta)*d,b=sin(theta)*d*.91
         const tone=max(1,min(6,light+(j>2?1:0)-(j<-3?1:0)))
         stroke(p,q,p+a*.73,q+b*.73-bend*.53,2,leaf[tone-1])
         const tip=j%3===0?.75:1
         stroke(p+a*.68,q+b*.68-bend*.46,p+a*tip,q+b*tip-bend*tip*tip,1,leaf[tone])
         if(j%3!==0)stroke(p,q,p+a*.8,q+b*.8-bend*.64,1,leaf[tone+(j%2===0?1:0)])
       }
     }else{
       for(let j=2;j<28;j++){
         const t=j/28,u=px(t),v=py(t)
         const w=sin(PI*t)**.68*size*range(9,16)
         for(let s of [-1,1]){
           const dx=U*.053-vy*w*s,dy=(V+arch*cos(t*PI)*PI)*.05+vx*w*s*.62-w*.6
           const k=max(1,light+(s===1?-1:0))
           stroke(u,v,u+dx,v+dy,2,leaf[k-1])
           stroke(u,v+1,u+dx,v+dy+range(1,3),1,leaf[k+(j%3===0?1:0)])
         }
       }
       for(let j=0;j<14;j++)stroke(px(j/14),py(j/14),px((j+1)/14),py((j+1)/14),1,leaf[light+(front?1:2)])
     }
   }
   return
 }
 // A crown consists of lit branch masses, each built from small, connected
 // clusters. Isolated glints belong on the sunward side, never uniform noise.
 const palette=type===2?bloom[variant]:green[variant]
 function clump(u,v,w,d,level){
   const rx=type===3?3:5
   for(let j=-d;j<d;j+=rx*.74){
     const q=j/d,extent=sqrt(1-q*q)*w
     for(let i=-extent;i<extent;i+=rx*.86){
       let U=round(u+i+range(-2,2)),V=round(v-j+range(-2.9,2.9))
       const tone=round(level+(.08-q*.7-i/w*.52-.26*(i*i/(w*w)+q*q))*2.1+range(-.89,.83))
       const k=max(1,min(6,tone)),s=round(rx*range(.68,1.18))
       for(let m=-s;m<=s;m++){
         const length=round(sqrt(s*s-m*m))+((m+U)%4===1?1:0)
         for(let n=-length;n<=length;n++)mark(U+n,V+m,palette[m>s*.67&&n<0?k+1:m<-.68*s||n>s*.76?k-1:k])
       }
       if(random()<.63){dab(U-2,V+s,2,palette[k+1]);dab(U-1,V+s+1,2,palette[k+1]);dab(U+2,V+s+1,1,palette[k])}
       if(random()<.34)dab(U-4,V+s-2,1,palette[k+1])
     }
   }
 }
 const tall=type===1,young=type===3,flower=type===2
 const Ht=h??(young?112:tall?196:flower?168:193)*range(.88,1.06)
 const width=size*(young?31:tall?32:flower?72:84)*range(.84,1.05)
 const fork=Ht*(tall?.18:young?.44:.32),lean=range(-.09,.09)*fork
 limb(0,0,lean,fork,trunkWidth,max(2,trunkWidth*.73))
 limb(lean,fork,0,Ht*.87,trunkWidth*.68,1)
 const boughs=[]
 for(let j=0;j<(tall?8:3);j++){
   for(let s of [-1,1]){
     const reach=width*(tall?.54-j*.041:.71-j*.19)
     const U=s*reach*range(.8,1.12),V=tall?Ht*(.29+j*.084):Ht*(.53+j*.15)+range(-.04,.04)*Ht
     const bend=V-(V-fork)*range(.31,.60)
     limb(lean,fork,U*.57,bend,trunkWidth*.43,2)
     limb(U*.57,bend,U,V,2,1)
     limb(U*.57,bend,U*.46,V,1,0)
     boughs.push([U,V,width*(tall?.52-j*.036:range(.31,.46)),Ht*(tall?.11:range(.10,.163)),3.1-s*.28+j*.18])
   }
 }
 for(let mass of boughs)clump(...mass)
 clump(width*range(-.1,.1),Ht*.87,width*(tall?.31:.39),Ht*.1,4.65)
 for(let j=0;j<(tall?6:4);j++){
   const s=j%2?1:-1
   clump(width*s*range(.03,.39),Ht*(tall?.29+j*.104:.5+j*.093),width*(tall?.43-j*.035:.33),Ht*.098,3.49+j*.21)
 }
}
return paint
})()

const Buildings=(()=>{
const {seed,r,int,pick,clamp,rgb,mix,dark,lit,bulb,neon,cold,wave,ink,wstate,init,plot,proj,dot,poly,face,line,flat,wall,box,ellipse,disk,cyl,shade,sprite,letters,label,tau}=Pixel
const {sin,cos,PI,abs,min,max,floor,round,ceil,sqrt}=Math
const cream=0xffe5af, stucco=0xf4c994, aqua=0x168c91, deep=0x244062, red=0xd94b39, white=0xfff3d5
function facade(s,a,b){
 const point=(u,z,extrude=0)=>s?[a+extrude,b-u,z]:[a+u,b+extrude,z]
 function slab(u,z,w,h,e,c,l=dark(c,.14),ri=dark(c,.32)){
   if(s)box(a,b-u-w,z,e,w,h,c,l,ri);else box(a+u,b,z,w,e,h,c,l,ri)
 }
 const panel=(u,z,w,h,c,e=0)=>wall(s,...point(u,z,e),w,h,c)
 const text=(u,z,w,t,m,c,e=0)=>label(s,...point(u,z,e),w,t,m,c)
 return {point,slab,panel,text}
}
function glass(f,x,z,w,h,s,style=0,light=false){
 const {panel:P}=f
 const cool=s?[0x33547a,0x4b81a6,0x639db7,0x8dbbd0]:[0x27668a,0x4195b3,0x80cad5,0xbbebdf]
 let fill=pick(style?[1,1,2,2,2,3]:[0,0,0,1,1])
 let on=light?pick([bulb,bulb,cold]):(r()<.29?pick([bulb,bulb,cold]):0)
 if(style===2)on=0
 P(x,z,w,h,cool[fill]|on)
 P(x,z+h-6,w,6,dark(cool[fill],.3)|on)
 P(x,z,w,3,dark(cool[fill],.2)|on)
 let q=int(-h,w)
 for(let y=4;y<h-6;y++){
   let u=q+floor(y*.45)
   if(u>=0&&u<w-2)P(x+u,z+y,min(w-u,3),1,lit(cool[fill],.22)|on)
   if(u+5>=0&&u+5<w)P(x+u+5,z+y,1,1,lit(cool[fill],.23)|on)
 }
 if(!style){
   P(x,z+h-7,w,1,dark(cool[fill])|on)
   if(r()<.8)P(x+2,z+3,w/2,2,lit(cool[fill],.29)|on)
 }
}
function unit(a,b,z,w=28,d=21,h=15){
 box(a+3,b+4,z,w+5,d+3,1,0x847875)
 box(a,b,z+1,w,d,h,0xf6ebd3,0xbcaea1,0x92878a)
 for(let j=4;j<h;j+=3)wall(1,a+w,b+d,z+j,d-3,1,0x57566a)
 wall(0,a+4,b+d,z+3,w-9,h-5,0x817a7d)
 for(let j=6;j<w-6;j+=3)wall(0,a+j,b+d,z+4,1,h-7,0x524f61)
 let x=a+w/2,y=b+d/2
 disk(x,y,z+h+1,min(w,d)*.54,0x948889)
 disk(x,y,z+h+1,min(w,d)*.43,0x535363)
 for(let i=0;i<6;i++)line([x,y,z+h+2],[x+cos(i*PI/3)*7,y+sin(i*PI/3)*7,z+h+2],0xb5aaa2)
}
function solar(a,b,z,n=3,m=2){
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
 let x=a+i*31,y=b+j*24
 box(x+3,y+4,z,30,20,3,0x776969)
 box(x,y,z+3,30,23,2,0x95c0cf)
 for(let l=0;l<3;l++)for(let k=0;k<3;k++)flat(x+1+l*10,y+1+k*7,9,6,5+z,pick([0x315888,0x386496,0x2f537d,0x365987]))
 line([x+1,y+1,z+5],[x+30,y+1,z+5],0xc7edf4)
 }
}
function roof(a,b,z,w,d,kind){
 flat(a,b,w,d,z,0xb9a799)
 for(let w0=1;w0<9;w0++)flat(a+6,b+w0+5,w-11,1,z,0xab958a)
 for(let j=0;j<d;j+=16)flat(a,b+j,w,1,z,0xb3a092)
 for(let j=0;j<d*w/66;j++)flat(a+int(2,w-5),b+int(2,d-5),int(1,4),1,z,pick([0xc5b6a5,0xb29e94,0xbcaa9e]))
 for(const k of [0,1]){
   box(a,b+k*(d-6),z,w,6,11,0xffebc8,0xd7b692,0xb1998f)
   box(a+k*(w-6),b,z,6,d,11,0xffebce,0xd7b692,0xb1998f)
 }
 box(a+17,b+14,z,42,38,22,0xecd9be,0xc4a88b,0x887678)
 box(a+15,b+12,z+22,46,42,4,0xf8edda,0x958381,0x817681)
 wall(0,a+30,b+52,z,13,20,deep)
 line([a+w-36,b+38,z+1],[a+w-36,b+d-23,z+1],0x897b7b,3)
 if(kind||r()<.26)solar(a+19,b+68,z,min(4,floor((w-66)/31)),min(4,floor((d-78)/24)))
 else if(r()<.52){
  for(let j=0;j<2;j++)cyl(a+29+j*32,b+d-31,z,9,14,0xf1e4cc,0xb0a398,0x6e6872)
  box(a+33,b+d-36,z+1,61,6,4,0x918695)
  box(a+90,b+26,z+1,8,d-56,4,0xe3d6bd)
  box(a+70,b+19,z+1,52,32,6,0x716673)
  for(let i=0;i<4;i++)box(a+73+i*12,b+22,z+7,10,26,2,0x5f94a3,0x427787)
 }else{
  flat(a+13,b+62,w-72,d-76,z,0xb07b5c)
  for(let j=16;j<w-60;j+=7)flat(a+j,b+62,1,d-76,z,0xd69a65)
  for(let k=0;k<3;k++)sprite('pot_green',a+22+k*29,b+d-18,z+2)
  sprite('parasol_table',a+60,b+d-65,z+2,2)
  sprite('pot_flowers',a+89,b+41,z+2)
 }
 for(let j=0;j<min(3,floor((d-25)/42));j++)unit(a+w-48,b+18+j*42,z)
 if(r()<.48){
   line([a+34,b+34,z+25],[a+34,b+34,z+85],ink,2)
   for(let j=0;j<4;j++)line([a+26,b+30+j*4,z+77],[a+44,b+30+j*4,z+77],0x575061)
   dot(a+34,b+34,z+85,neon|0xff6d53,3)
 }
}
// A tiled hip or gable, with separate facets and glints on the barrel tiles.
function tileRoof(a,b,z,w,d,h,c=red,hip=0){
 const top=[a+w-hip,b+d*.5,z+h]
 face([[a,b,z],[a+w,b,z],top,[a+hip,b+d*.5,z+h]],dark(c,.26))
 face([[a+w,b+d,z],[a,b+d,z],[a+hip,b+d*.5,z+h],top],c)
 face([[a+w,b,z],[a+w,b+d,z],top],hip?dark(c,.29):0xf3cf9d)
 for(let i=1;i<w;i+=5){
  let dx=a+hip+i*(w-2*hip)/w
  line([a+i,b+d,z],[dx,b+d*.5,z+h],pick([lit(c,.29),lit(c,.18),lit(c,.07)]),2)
  line([a+i+2,b+d,z],[dx+2,b+d*.5,z+h],dark(c,.23))
  if(i%3===0)line([a+i,b,z],[dx,b+d*.5,z+h],dark(c,.11))
 }
 for(let i=0;i<d;i+=6){
  let t=i/d
  if(hip)line([a+w,b+i,z],[...top],dark(c,r()*.38))
  line([a+t*hip,b+d*(1-t*.5),z+h*t],[a+w-t*hip,b+d*(1-t*.5),z+h*t],dark(c,.16))
 }
 for(let side of [0,1])line([a+w,b+d*side,z],top,dark(c,.1),4)
 line([a+hip,b+d*.5,z+h],top,lit(c,.48),4)
 line([a,b+d,z],[a+w,b+d,z],dark(c,.46),3)
}
// A gable whose ridge runs back from the front wall, along the b axis.
function frontGable(a,b,z,w,d,h,roofColor,wallColor,trim){
 const m=a+w/2,y=b+d,ridge=[m,y,z+h]
 face([[a,y,z],[a+w,y,z],ridge],wallColor)
 for(let k of [0,1]){
   const edge=a+k*w,c=k?dark(roofColor,.22):roofColor
   face([[edge,b,z],[edge,y,z],ridge,[m,b,z+h]],c)
   for(let j=0;j<d;j+=4){
     line([edge,y-j,z],[m,y-j,z+h],lit(c,.13),2)
     line([edge,y-j-2,z],[m,y-j-2,z+h],dark(c,.13))
   }
   line([edge,y,z],ridge,trim,4)
 }
 line([m,b,z+h],[m,y,z+h],lit(roofColor,.21),4)
}
function awning(f,x,z,w,c,stripe=true,len=27){
 const {point:pt,panel:P}=f
 let n=Math.round(w/9)
 for(let i=0;i<n;i++){
   let u=x+i*w/n,v=x+(i+1)*w/n,co=stripe&&i%2?white:c
   face([pt(u,z,0),pt(v,z,0),pt(v,z-15,len),pt(u,z-15,len)],co)
   P(u,z-20,v-u,5,dark(co,.24),len)
   P(u+1,z-22,v-u-2,3,dark(co,.18),len)
   P(u,z-16,v-u,2,lit(co,.24),len)
   line(pt(u,z,0),pt(u,z-15,len),dark(co,.08))
 }
}
function shopfront(s,a,b,w,c,name,stripe=1){
 let f=facade(s,a,b),{panel:P,slab:B,text}=f
 P(0,1,w,90,s?0x806463:0x9b725e)
 P(0,5,w,78,s?0x423d55:0x62474a)
 let door=round(w*.52),left=door-19
 if(name&&name!=='TICKETS'){
   const [u,v]=f.point(door,0)
   Street.data.doors.push({a:u,b:v,s,kind:'shop',name})
 }
 for(let [x,len] of [[7,left-10],[left+41,w-left-48]]){
  if(len<6)continue
  P(x,10,len,53,deep)
  let count=max(1,round(len/28))
  for(let j=0;j<count;j++){
   let u=x+j*len/count
   glass(f,u+2,13,len/count-3,47,s,0,true)
   if(j%2===0){
    P(u+6,45,8,4,bulb|0xffb55a)
    P(u+4,44,12,2,bulb|cream)
    P(u+10,49,1,10,ink)
   }
  }
  P(x,13,len,4,0x795751)
  for(let k=0;k<floor(len/7);k++)P(x+2+int(0,len-7),17,int(2,5),int(3,11),pick([0xb26843,0xffb057,0x78b491,0xd95541,cream,0x4a7e6f]))
  B(x-2,6,len+4,6,4,cream)
 }
 P(left,2,38,64,ink)
 P(left+3,5,32,55,dark(c,.46))
 for(let i=0;i<2;i++){
  P(left+5+i*15,15,13,42,bulb|0x285572)
  P(left+15+i*6,23,2,12,white)
 }
 B(left-2,1,42,3,6,0xddd2bd)
 B(0,66,w,24,4,lit(c),s?dark(c):c,dark(c,.32))
 if(name){
 let m=min(3,floor((w-6)/(name.length*6-1)))
 text(0,68+(3-m)*3.5,w,name,m,neon|white,4)
 }
 if(stripe){
   // Separate awnings leave a clear sight line to the recessed glass doors.
   for(const [x,len] of [[5,door-30],[door+25,w-door-30]])
     if(len>14)awning(f,x,63,len,c,stripe===1,stripe===1?22:14)
   B(door-24,61,48,4,7,white,lit(c),dark(c))
 }
 for(let x of [1,w-6])B(x,2,5,65,3,cream,0xffdf9e,0xb09987)
}
function windows(s,a,b,w,base,h,c,t){
 const f=facade(s,a,b),{panel:P,slab:B}=f
 let n=round(w/(t===1?50:44)),gap=(w-12)/n
 for(let i=0;i<n;i++){
 let x=round(6+i*gap+5),width=round(gap-10),z=base+12
 const top=h-23
 P(x-3,z-3,width+7,top+7,dark(c,.36))
 P(x-2,z-1,width+4,top+4,t===1?0xffdb9a:cream)
 P(x,z,width,top,ink)
 glass(f,x+2,z+2,width-4,top-4,s)
 P(x+2,z+top-12,width-4,2,0x313651)
 if(t!==1||i%2===1)P(x+floor(width/2)-1,z,2,top,t?ink:0xede0bc)
 if(r()<.35)P(x+3,z+top-9,width-6,6,pick([0xe0bea2,0x89a2a3,0xe2d2ac]))
 B(x-4,z-5,width+8,5,6,s?0xd1b599:cream)
 if(t===1)B(x-3,z+top+1,width+6,5,4,0xf7bd83)
 if(t===2&&i%2===0){
    let p=f.point(x+width/2,z,6)
    sprite(s?'flowerbox_e':'flowerbox_s',...p)
 }
 }
}
function building(a,b,w,d,n,c,trim,title,type=0,side='',stripe=1){
 let h=92+n*70
 box(a,b,1,w,d,h,c,c,dark(c,.27))
 if(type===1){
 for(let i=0;i<(w+d)*n*.42;i++){
   let s=int(0,1),f=facade(s,a+(s?w:0),b+d)
   f.panel(int(1,(s?d:w)-11),int(19,floor(h/5)-1)*5,9,3,r()<.5?dark(c,s?.34:.09):s?dark(c,.2):lit(c,.15))
 }}
 for(let s=0;s<2;s++){
   let x=s?a+w:a,b0=b+d,len=s?d:w
   shopfront(s,x,b0,len,trim,s?side:title,s&&!side?0:stripe)
   for(let i=0;i<n;i++){
    windows(s,x,b0,len,94+i*70,70,s?dark(c,.25):c,type)
   }
 }
 for(let z of [90,h-4]){
   box(a-3,b-3,z,w+6,d+6,4,lit(c),cream,0xb58f77)
   box(a-5,b-5,z+4,w+10,d+10,4,white,lit(c,.33),0xd7b299)
 }
 if(type===2){
   tileRoof(a-6,b-6,h+9,w+12,d+12,min(54,d*.32),pick([0xdb5534,0xee7441,0xc64131]),w*.25)
   box(a+24,b+42,h+10,17,17,54,0xe5976b)
   box(a+21,b+39,h+64,23,23,7,0xecd8b9)
 }else roof(a,b,h+8,w,d,type===3)
}
function office(a,b,w,d,n,accent=0xf0e6cc,title='',style=0){
 let h=n*65+14
 box(a,b,2,w,d,h,0x326782,0x28536d,0x213855)
 for(let s=0;s<2;s++){
 const l=s?d:w,f=facade(s,a+(s?w:0),b+d),{panel:P,slab:B,text}=f
 const gap=l/round(l/29)
 for(let j=0;j<n;j++){
  let z=5+j*65
  for(let i=0;i<round(l/gap);i++){
    let x=i*gap
    glass(f,x+1,z,gap-2,58,s,j===0?0:1,j===0&&i%3===0)
    P(x+1,z,gap-2,4,s?0x537c9b:0x5eacc2)
    P(x+2,z+41,gap-2,2,0x335074)
    P(x+3,z+2,1,54,s?0x75b2c4:0xc7f6ec)
    if(j===0&&i%3===1)P(x+5,z+19,2,14,cream)
    if(style===2||style===1&&i%2===0)B(x-1,z,4,66,7,accent,lit(accent),dark(accent))
  }
  if(j>0){
    for(let k=0;k<3;k++){
     let start=(l*.35+86*k-z*.62+l*2)%(l+150)-60
     for(let t=0;t<46;t++)if((t+z+89*k)%12!==0){
       let u=round(start-t*.52)
       if(u>0&&u<l-10&&u%gap<gap-11)P(u,z+3+t,k===2?3:9,1,s?0x8ab2c6:0xa9dfe0)
     }
    }
  }
 }
 if(title&&n>1){
 let len=title.length*18+18
 B((l-len)/2,h-46,len,32,10,accent,dark(accent,.6),dark(accent,.65))
 text(0,h-41,l,title,3,neon|white,10)
 }
 for(let k of [0,l-6])B(k,3,6,h,4,accent,accent,dark(accent,.3))
 }
 for(let j=0;j<=n;j++){
 let z=1+j*65
 if(style!==2||!j||j===n)box(a-5,b-5,z,w+10,d+10,j===n?12:7,lit(accent,.36),accent,dark(accent,.27))
 }
 box(a-9,b-9,h,w+18,d+18,5,lit(accent,.51),accent,dark(accent,.23))
 roof(a,b,h+5,w,d,true)
 if(w>127&&d>95){
    // A recessed lobby with metal jambs, pulls and a lit glass canopy.
    const e=facade(0,a,b+d+8),m=round(w*.55)
    Street.data.doors.push({a:a+m,b:b+d+12,s:0,kind:'office',name:title||'Office'})
    e.slab(m-32,3,64,63,3,0x243849)
    for(let i of [-1,1]){
      let k=m+(i<0?-28:1)
      e.panel(k,8,27,51,cold|0x286184,4)
      e.panel(k+3,10,3,47,0x9adbe0,4)
      e.slab(k+(i<0?21:4),22,2,16,6,0xffdf99)
      e.slab(m+36*i,2,4,65,4,0xece9cd)
    }
    e.slab(m-41,63,85,4,17,0x83babb,0x305367)
    e.slab(m-36,60,77,2,16,bulb|0xffeaaa)
    e.slab(m-34,2,69,4,9,0xd4cdc6)
    Street.glow(a+m,b+d+17,45,65)
 }
}
return {frontGable,facade,glass,unit,solar,roof,tileRoof,awning,shopfront,windows,building,office}
})()

const Street=(()=>{
const {seed,r,int,pick,clamp,rgb,mix,dark,lit,bulb,neon,cold,wave,ink,wstate,init,plot,proj,dot,poly,face,line,flat,wall,box,ellipse,disk,cyl,shade,sprite,letters,label,tau}=Pixel
const {sin,cos,PI,abs,min,max,floor,round,ceil,sqrt}=Math
const {facade}=Buildings
const S=736
const data={S,cols:0,rows:0,doors:[],courts:[],blossoms:[],stations:{},noThrough:[-99,-99],locals:[],sound:[],walk:[],sit:[],water:[],lights:[],signals:[],flags:[],smoke:[],pairs:[],birds:[],roads:{},urban:true,glow:[]}
function edge(i,j,side=0){
 const key=[side,side?i:j,side?j:i].join(',')
 if(data.roads[key])return
 data.roads[key]=1
 road(i*S,j*S,side)
 data.cols=max(data.cols,i+1-side)
 data.rows=max(data.rows,j+side)
}
function palm(a,b,h=int(147,221),size=1){
 const lean=int(-14,14)
 // Preserve the map generator's original random stream for all later blocks.
 // Each old frond drew length, lift, drop and one width per sample.
 for(let j=0;j<17;j++){
   const length=int(47,85)*size
   r();r()
   for(let i=0;i<length;i++)r()
 }
 for(let i=0;i<10;i++)r()
 drawTree(a,b,4,lean,h,size)
}
function tree(a,b,type=0){
 if(type===4)return palm(a,b)
 if(type===2)data.blossoms.push([a-b,(a+b)*.5])
 drawTree(a,b,type,type===2?int(0,1):pick([0,0,0,1,1,2]))
}
function bed(a,b,w,d,floral=true,z=2){
 box(a,b,z,w,d,9,0xf1d9b4,0xc59272,0x89676a)
 flat(a+3,b+3,w-6,d-6,z+9,0x755240)
 for(let i=13;i<w;i+=24)for(let j=11;j<d;j+=20)sprite(floral?pick(['bush','bush_pink','bush_blue']):'bush',a+i,b+j,z+9)
}
function grass(a,b,w,d,z=2,shade=0){
 const col=[0x99c95a,0x80be59,0xa6cf59,0xbecb65][shade]
 flat(a,b,w,d,z,col)
 for(let i=0;i<w*d/72;i++){
  let x=int(a,a+w-5),y=int(b,b+d-4),c=pick([dark(col,.14),dark(col,.07),lit(col,.2),lit(col,.09)])
  flat(x,y,int(2,6),int(1,4),z,c)
  if(r()<.08){dot(x,y,z+1,0xffeb94,2);dot(x+3,y,z+1,0xffcd3f)}
 }
}
function walk(a,b,u,v,count=3,z=2,lane=13,slope){
 const path=[a,b,u,v,Math.min(count,Math.max(1,Math.floor(Math.hypot(u-a,v-b)/72))),z,int(0,10000),lane]
 if(slope)path.push(slope)
 data.walk.push(path)
}
function pair(a,b,z=2){data.pairs.push([a,b,z,int(0,98)])}
function bench(a,b,s=0,person=true,z=2){
 sprite(s?'bench_e':'bench_s',a,b,z)
 if(person)data.sit.push([a+(s?3:0),b+(s?0:3),s,z,int(0,100)])
}
function glow(a,b,z,r=82,type=0){data.lights.push([round(a-b),round((a+b)/2-z),r,type,z])}
function lamp(a,b){
 sprite('street_lamp',a,b,2)
 glow(a,b,103,48);glow(a,b,2,81,2)
}
function hydrant(a,b){
 cyl(a,b,2,6,18,0xff8a46,0xf55038,0xa32d39)
 cyl(a,b,18,7,3,0xff713d,0xf55038,0xa32d39)
 cyl(a,b,21,4,3,0xffb35f,0xf55038,0xb63a39)
 box(a+3,b+2,10,4,4,5,0xffc365,0xe14831,ink)
}
function mailbox(a,b,c=0x2c639c){
 for(let i of [-6,5])box(a+i,b,2,3,6,9,ink)
 box(a-9,b-6,9,18,13,23,lit(c),c,dark(c))
 box(a-8,b-5,32,16,11,3,lit(c,.34),c,dark(c))
 wall(0,a-7,b+7,26,14,3,ink)
 wall(0,a-3,b+7,17,6,4,0xf4ecda)
}
function signal(a,b,s){
 let z=83
 box(a-4,b-4,2,8,8,7,0x788594)
 box(a-2,b-2,9,4,4,z,0x647783,0x425866,0x273855)
 box(a-6,b-6,z-28,12,12,32,0xffc740,0x343049,0x25334a)
 for(let k of [0,1]){
   let f=facade(k,a+(k?6:-6),b+6)
   f.panel(0,z-28,2,32,0xf7b73b)
   f.panel(10,z-28,2,32,0xf7b73b)
   for(let i=0;i<3;i++){
    let [x,y,h]=f.point(6,z-22+i*10)
    ellipse(x-y,(x+y)*.5-h,3,3,h,[0x195b4c,0x68483e,0x732e38][i],true)
    data.signals.push([x-y,(x+y)*.5-h,k,i,h])
   }
 }
 const stLabel = (s?PLAN.avenue:PLAN.street)||'';
 const stW = max(38, stLabel.length*6+8);
 box(a-Math.floor(stW/2),b-1,91,stW,3,10,0xf8e8ad,0x1a8171,deep)
 label(0,a-Math.floor(stW/2),b+2,93,stW,stLabel,1,0xfef2b3)
}
const deep=0x29405e
function fountain(a,b,r=80){
 let x=a-b,y=(a+b)/2
 disk(a,b,2,r+16,0xb69e8b)
 cyl(a,b,2,r+11,8,0xffe2b0,0xc7976d,0x96766d)
 cyl(a,b,10,r+6,8,0xfff0cd,0xeab686,0x97786a)
 disk(a,b,18,r-3,0x327995)
 disk(a,b,18,r-8,0x45bebd|wave)
 for(let j=0;j<76;j++){
   let t=rndAngle(),d=r*sqrt(.8*random())
   let dx=round(cos(t)*d),dy=round(sin(t)*d*.5)
   for(let k=0;k<5;k++)plot(x+dx+k,y+dy-18,18,pick([0x77dbca,0x95fced,0x3d9cae]))
 }
 cyl(a,b,18,24,8,0xfee6ad)
 cyl(a,b,26,14,36,0xffcd79)
 cyl(a,b,62,34,7,0x78ead5,0xffcf8a,0xce9361)
 cyl(a,b,68,7,22,0xffbc58)
 for(let j=0;j<10;j++){
  let t=tau*j/10
  for(let i=0;i<=34;i++){
   let k=i/34,d=(r-20)*k,dep=90+45*sin(k*PI)-72*k*k
   let u=a+d*(cos(t)+sin(t))*.5,v=b+d*(sin(t)-cos(t))*.5
   dot(u,v,dep,0x9df8ea,3);dot(u+1,v+1,dep+1,0xe3ffef,2)
  }
 }
 data.water.push(['jet',a,b,r])
 glow(a,b,44,r,1)
}
const random=r,rndAngle=()=>random()*tau,pickColor=()=>pick([0x506177,0x3f4c64,0x48576f])
function road(a,b,swap,rail=false){
 function patch(x,y,w,d,c,z=0){
  if(swap)flat(a+y,b+x,d,w,z,c)
  else flat(a+x,b+y,w,d,z,c)
 }
 const local=swap?a===data.noThrough[0]*S:b===data.noThrough[1]*S
 patch(-81,-82,S+162,164,0x536078)
 for(let j=0;j<920;j++)patch(int(-81,S+79),int(-80,80),int(1,4),int(1,2),pick([0x485670,0x58677e,0x607088]))
 for(let y of [-68,68]){
   patch(85,y-12,S-170,24,0x428e87)
   patch(85,y-(y<0?-10:12),S-170,2,0xe5ecda)
   for(let k=0;k<6;k++){
     patch(86+k*16,y-10,6,20,0x536078)
     patch(S-92-k*16,y-10,6,20,0x536078)
   }
   for(let x of [216,S-216]){
     let u=a+(swap?y:x),v=b+(swap?x:y)
     for(let i of [-1,1]){
       for(let k=0;k<12;k++){
         let x0=6*i+cos(k*PI/6)*4,y0=sin(k*PI/6)*5
         patch(x+x0,y+y0,2,2,0xddf6d4)
       }
     }
     patch(x-5,y,11,2,0xe4ffed);patch(x-2,y-4,3,7,0xe4ffed)
   }
 }
 for(let y of [-4,2])patch(138,y,S-276,2,0xffc357)
 for(let x=140;x<S-130;x+=48)patch(x,-1,4,2,0xffe894)
 for(let side of [0,1]){
   let x=side?S-126:84
   for(let y=-75;y<75;y+=13)patch(x,y,42,7,0xfff3d7)
   patch(side?x-12:x+50,side?4:-53,5,49,0xf6edd9)
   for(let y of [-76,70])patch(side?x-32:x+66,y,18,5,0x384459)
 }
 if(local){
   for(let dir of [-1,1]){
    const y=dir*30
    for(let x of [303,431])patch(x,y-23,3,46,0xf2ecca)
    for(let v of [-24,23])patch(303,y+v,130,2,0xf2ecca)
   }
 }
 for(let x of [int(218,291),int(441,507)]){
  let y=pick([-27,27]),u=a+(swap?y:x),v=b+(swap?x:y)
  disk(u,v,0,11,0x343c57);disk(u,v,0,9,0x687380)
  for(let i=-4;i<=4;i+=4)line([u+i-4,v-4,0],[u+i+4,v+4,0],0x414962)
 }
}
function pavement(a,b,w=S,d=S){
 let m=82
 let l=w-2*m,u=d-2*m
 if(PLAN.pavementStyle==='portuguesa'){
  box(a+m,b+m,0,l,u,1,0xd8d2c5,0x6e7382,0x494e5c)
  // Calçada de Pedra Portuguesa (BH / Savassi): mosaico ondulado preto e branco
  for(let i=0;i<l;i+=4)for(let j=0;j<u;j+=4){
   const waveOff=sin((i+j*0.2)*PI/18)*4.6
   const band=floor((j+waveOff+64)/10)%2
   const edgeTrim=(i<16||j<16||i>=l-20||j>=u-20)&&((floor(i/8)+floor(j/8))%2===0)
   const c=edgeTrim?0x393e4a:(band===0?0xede8dc:0x393e4a)
   flat(a+m+i,b+m+j,min(4,l-i),min(4,u-j),1,c)
  }
 }else if(PLAN.pavementStyle==='copacabana'){
  box(a+m,b+m,0,l,u,1,0xf0ebe0,0x5f6472,0x2c323e)
  // Calçadão de Copacabana: ondas largas P&B (#f0ebe0 / #2c323e)
  for(let i=0;i<l;i+=4)for(let j=0;j<u;j+=4){
   const waveOff=sin(i*PI/32)*10.5
   const band=floor((j+waveOff+128)/14)%2
   const c=band===0?0xf0ebe0:0x2c323e
   flat(a+m+i,b+m+j,min(4,l-i),min(4,u-j),1,c)
  }
 }else if(PLAN.pavementStyle==='ny'){
  box(a+m,b+m,0,l,u,1,0xb7bac2,0x6e7380,0x4d525e)
  const step=28
  for(let i=0;i<l;i+=step)for(let j=0;j<u;j+=step){
   const c=pick([0xc0c3ca,0xb3b7bf,0xbac0c8,0xa9aeb7])
   flat(a+m+i+1,b+m+j+1,min(step-1,l-i-1),min(step-1,u-j-1),1,c)
  }
 }else if(PLAN.pavementStyle==='paris'){
  box(a+m,b+m,0,l,u,1,0xd5ccb8,0x8f887d,0x6e685f)
  const step=22
  for(let i=0;i<l;i+=step)for(let j=0;j<u;j+=step){
   const c=pick([0xdbd3c1,0xd2c9b6,0xc9c0ad,0xd5ccb8])
   flat(a+m+i+1,b+m+j+1,min(step-1,l-i-1),min(step-1,u-j-1),1,c)
  }
 }else{
  box(a+m,b+m,0,l,u,1,0xdbc8ac,0x9f8b84,0x897c7b)
  let step=26
  for(let i=0;i<l;i+=step)for(let j=0;j<u;j+=step){
   let c=pick([0xf9e7c4,0xf0dfc1,0xf5e4c5,0xf5e2bf,0xf5e2bf])
   flat(a+m+i+1,b+m+j+1,min(step-1,l-i-1),min(step-1,u-j-1),1,c)
  }
 }
 for(let s of [0,1])for(let j of [0,1]){
 let k=(j?s?w:d:0)+(j?-89:82)
 for(let i=0;i<(s?d:w)-164;i+=33){
  let c=i%165===0?0xd66d55:0xffeaca,u=min(32,(s?d:w)-164-i)
  if(s)flat(a+k,b+m+i,7,u,1,c)
  else flat(a+m+i,b+k,u,7,1,c)
 }
 let x=a+(s?k:j?w-122:m+6),y=b+(s?j?d-122:m+6:k)
 flat(x,y,s?7:30,s?30:7,1,0xffb947)
 }
}
return {S,data,edge,palm,tree,bed,grass,walk,pair,bench,glow,lamp,hydrant,mailbox,signal,fountain,road,pavement}
})()

// Reusable secondary fabric. Keep major landmarks in the city's own scene.
const District=(()=>{
 const {S,edge,pavement,tree,grass,signal,hydrant,bed,lamp,walk,bench,mailbox}=Street
 const {box,flat,wall,face,line,dark,lit,seed,r,int,pick,sprite,bulb}=Pixel
 const {building,office}=Buildings
 function block(i,j,paint){
   const a=i*S,b=j*S
   seed((PLAN.seed??237)+i*9311+j*32707)
   edge(i,j);edge(i,j+1);edge(i,j,1);edge(i+1,j,1)
   pavement(a,b)
   paint(a,b)
   for(let side=0;side<=1;side++){
     const here=(x,y)=>[a+(side?y:x),b+(side?x:y)]
     walk(...here(166,602),...here(564,602),4,4,12)
     walk(...here(159,116),...here(545,116),2,4,9)
     lamp(...here(163,639))
     if(!side)signal(...here(636,636),side)
     for(const x of [229,482])if(r()>.25)tree(...here(x,639),pick([0,1,1,2,3]))
     if(!side)hydrant(...here(549,639))
     else mailbox(...here(369,642))
   }
 }
 const walls=[0xd57145,0xffcf88,0xe18a6c,0xeab385,0xe98150,0xf0dca3,0xdd9562]
 const trims=[0x208480,0xbb423b,0x304d74,0x258079,0xc65d36]
 function row(a,b,names,style=0){
   const gap=pick([8,15,22]),split=pick([188,215,243])
   if(style===2)office(a+165,b+128,403,204,5,pick(trims),'',1)
   else {
     grass(a+153,b+149,416,176)
     for(let i=0;i<5;i++)tree(a+182+i*87,b+187,int(0,3))
     if(style===0)office(a+224,b+158,344,160,3,pick(trims),'',0)
     else bed(a+190,b+271,340,46)
   }
   const x=a+138+split+gap
   building(a+138,b+349,split,225,int(1,3),pick(walls),pick(trims),names[0],style===1?2:1)
   building(x,b+352,a+574-x,222,style===0?3:1,pick(walls),pick(trims),names[1],style===2?1:style===1?0:2,names[2]||'')
   sprite('flowerbox_s',a+160,b+584,3)
   sprite('pot_green',a+550,b+584,3)
   bench(a+120,b+325,1)
   tree(a+113,b+218,2)
   tree(a+115,b+465,3)
 }
 // From road edge (11) to pier (22), thence to the hinged ramp.
 function pier(x,y,length,opts={}){
  const {cyl,disk,label}=Pixel,{min,max,floor}=Math
  const boardText=opts.boardLabel||'EMBARQUE'
  const exitText=opts.exitLabel||'SAIDA'
  const cream=0xffe5bc,steel=0x405160
  const end=y-81,start=end-length
  const iron=0x273a4b,silver=0x899ba0,amber=0xffbd55,paint=0xffefca
  // The pile row supports the outer edge. Keep the middle clear for the
  // folding ramp and leave a full-height opening in the handrail.
  const pile=(u,v,r)=>{
    cyl(u,v,1,r,25,0x725039,0x704737,0x49353a)
    cyl(u,v,7,r+.4,4,iron)
    cyl(u,v,26,r-.5,11,0x825c48,0x9d7158,0x754e3f)
    cyl(u,v,34,r+.5,2,iron)
    cyl(u,v,37,r,3,cream,0xc2a486,0xa08379)
    disk(u,v,40,r*.66,0xe2cdb1)
    disk(u,v,40,1.3,steel)
  }
  const post=(u,v)=>{
    box(u-1,v-1,22,3,3,24,silver,0x556877,iron)
    box(u-2,v-2,22,5,5,4,steel)
    box(u-2,v-2,43,5,5,2,paint)
  }
  const rail=(a,b,u,v)=>{
    for(let [h,c,n] of [[31,silver,1],[42,iron,3],[44,0xe1cfac,2]])line([a,b,h],[u,v,h],c,n)
  }
  box(x-44,start,6,88,length,15,steel,0x6b473e,0x734e44)
  for(let j=0;j<length;j+=6){
    const v=start+j
    flat(x-44,v,88,min(6,length-j),22,j%12?0xbd9875:0xd1ab89)
    flat(x-44,v,88,1,22,0x987459)
    for(let i of [-38,38])flat(x+i,v+2,2,1,22,steel)
    // Stagger the plank ends and small bright streaks along the grain.
    flat(x-27+(j*11)%53,v,1,min(5,length-j),22,0x956e56)
    flat(x-36+(j*19)%48,v+3,8+(j*5)%15,1,22,0xe4c39a)
    if(j%30===0&&v<end-58)flat(x-1,v,2,14,22,paint)
  }
  for(let s of [-1,1]){
    const u=x+s*42
    for(let j=0;j<length-46;j+=27)post(u,start+j)
    for(let j=46;j<length-35;j+=90)pile(x+s*45,start+j,5)
    rail(u,start,u,end-44);post(u,end-44)
    flat(x+s*36-1,start,2,length-44,22,amber)
  }
  box(x-151,end-44,3,302,47,18,0x936b50,0x674337,iron)
  for(let k=-150;k<150;k+=6){
    flat(x+k,end-44,5,47,22,k%12?0xd9b28d:0xd4a77e)
    flat(x+k+1,end-39+(k+150)%14,1,14,22,0xe6c6a2)
    for(let side of [1,4])flat(x+k+side,end-6,1,1,22,steel)
  }
  flat(x-150,end-3,300,4,22,amber)
  wall(0,x-150,end+3,12,300,4,iron)
  for(let s of [-1,1]){
    for(let d of [28,60,92,124,146])post(x+d*s,end-1)
    rail(x+28*s,end-1,x+146*s,end-1)
    rail(x+146*s,end-1,x+146*s,end-42)
    rail(x+43*s,end-43,x+146*s,end-43)
    for(let d of [70,111,146])post(x+d*s,end-43)
    for(let d of [48,102,144])pile(x+d*s,end+2,7)
    const u=x+100*s
    // Two short bollards and a dedicated lamp on a raised pedestal.
    for(let k of [-8,8]){
      cyl(u+k,end-12,22,4,7,iron)
      cyl(u+k,end-12,27,6,2,silver)
    }
    const l=x+148*s
    box(l-4,end-42,22,8,8,8,steel)
    box(l-2,end-40,28,4,4,39,steel)
    box(l-5,end-43,65,10,10,11,0xffd778|bulb,0xffcc6b|bulb,0xff975a|bulb)
    Street.glow(l,end-38,68,78,2)
    // Placas elevadas acima do guarda-corpo (z=46..78) com todas as letras 100% legíveis!
    const su=x+94*s
    for(let d of [-32,32])box(su+d-1,end-43,22,3,3,26,steel)
    box(su-39,end-44,46,78,4,32,iron,0x174456,steel)
    wall(0,su-37,end-40,47,74,29,paint)
    wall(0,su-36,end-40,48,72,27,0x14606c)
    const signTxt=s===1?boardText:exitText
    const signScale=max(1,min(2,floor(68/(signTxt.length*6-1))))
    const signZ=signScale===2?54:58
    label(0,su-34,end-40,signZ,68,signTxt,signScale,paint)
    // A pair of arrows separates people leaving from those about to board.
    const v=end-64,a=x+s*19
    flat(a-2,v-9,4,18,22,paint)
    for(let j=0;j<8;j++)flat(a-j,v+s*(11-j),2*j+1,1,22,paint)
    flat(x+s*22-1,end-25,3,25,22,amber)
  }
  // The promenade starts at z=11. Ten shallow risers meet the boards
  // without a gap. Continue the handrails down the full approach.
  for(let k=0;k<10;k++)box(x-44,start-40+k*4,7,88,4,4+Math.round(k*11/9),cream)
  for(let s of [-1,1]){
    const a=x+42*s
    for(let k of [11,34])line([a,start-40,k],[a,start,k+11],steel,3)
    line([a,start-40,11],[a,start-40,35],steel,3)
  }
 }
 return {row,block,pier}
})()

const People=(()=>{
// One set of measurements for the painted frames and the hands that
// carry a shop purchase or hold a dog's lead in the live scene.
const posture=(()=>{
 const {abs,cos,sin,round,PI,max}=Math
 // Shoulder half-width, height adjustment, waist, reach and swing. The ground
 // and seat anchors are fixed even when the rest of the figure varies.
 const sizes=[
   [6,0,5,19,5], [6,2,6,17,4.6], [7,1,8,18,3.75],
   [5,0,4,19,5.5], [6,2,6,18,4], [5,5,4,16,5.25]
 ]
 const builds=[
   3,0,2,1,0,3,1,2,5,0, 0,4,2,3,0,1,3,4,3,2,
   0,1,0,4,0,1,2,0,3,3, 0,3,2,1,5,0,2,4,3,0
 ]
 function at(id,row,step,stop){
   const body=builds[id], [shoulder,drop,waist,reach,swing]=sizes[body]
   const dx=[0,1,1,1,0,-1,-1,-1][row],profile=row===2||row===6
   const back=row>=3&&row<=5
   const phase=step*PI/6,walk=stop?0:cos(phase)
   const weight=stop?0:sin(phase)
   const X=32+round(weight*(profile?.3:.79))
   const Y=drop-round(weight*weight*1.12)
   const near=dx?(back?dx:-dx):-1
   const wide=profile?Math.max(5,waist):shoulder
   // Project each shoulder, then let the forearm swing ahead of the elbow.
   function arm(s){
     const forward=-s*walk
     const lift=dx&&s===near?1:dx?-2:0
     const x=X+s*(profile?1:wide)+round(dx*forward)
     const y=Y+22+lift-round(abs(walk)*.55)
     // Leave space for the far cuff beyond a broad waist.
     const spread=profile?1:wide+(dx?2:1)+(body===2?(s===near&&dx?1:2):0)
     // The torso starts to turn before the hand follows through.
     // Keep the outside arm close to the rib cage in projection.
     const arc=-s*(walk*.97+weight*.23)*swing*(profile?1.55:1)
     const inward=stop||profile?0:round(max(0,arc*dx*s)*.32)
     const fx=X+s*(spread-inward)+round(dx*(arc+(stop?.45:.8)))
     const fy=Y+20+reach+lift-round(forward*forward*(body===2?1.1:1.8)+
        max(0,forward)*(profile?1.5:dx?1:2))
     return {x,y,fx,fy}
   }
   return {body,X,Y,near,wide,waist,dx,back,profile,walk,arm}
 }
 return {at}
})()

// The local horizontal axis runs from nape to nose. Each plate defines
// the silhouette from the crown down to the jaw, one scanline at a time.
const plates={
  front:[[-3,3],[-5,5],[-6,6],[-7,7],[-7,7],[-8,8],[-8,8],[-8,8],[-8,8],[-8,8],[-7,7],[-7,7],[-7,7],[-7,7],[-6,6],[-5,5],[-4,4],[-3,3]],
  quarter:[[-4,3],[-5,4],[-6,5],[-7,6],[-7,7],[-8,7],[-8,7],[-8,7],[-8,7],[-8,6],[-8,6],[-8,6],[-7,6],[-7,6],[-6,6],[-5,5],[-3,5],[-1,4]],
  profile:[[-4,3],[-6,4],[-7,5],[-7,6],[-8,7],[-8,7],[-8,7],[-8,7],[-8,7],[-8,6],[-8,6],[-8,6],[-7,6],[-7,6],[-6,6],[-5,5],[-2,5],[1,4]],
  back:[[-4,3],[-5,5],[-6,6],[-7,6],[-8,7],[-8,7],[-8,7],[-8,7],[-8,7],[-8,7],[-8,7],[-8,7],[-7,6],[-7,6],[-6,5],[-5,4],[-3,3],[-2,2]]
}
// Front, three-quarter and profile share the eye line but each has its own
// cheek and chin. The ends of each row are measured from the head pivot.
// Forehead starts at y=-5. Keep the highlights inside the face outline.
const faces={
 front:[[-4,4],[-5,5],[-6,6],[-6,6],[-6,6],[-6,6],[-6,6],[-6,6],[-6,6],[-6,6],[-6,6],[-5,5],[-4,4],[-3,3]],
 quarter:[[-2,4],[-3,5],[-4,6],[-4,6],[-4,6],[-4,6],[-4,6],[-4,6],[-4,6],[-4,6],[-4,6],[-3,6],[-2,5],[-1,4]],
 profile:[[3,5],[2,6],[1,6],[1,6],[1,6],[1,6],[0,6],[0,6],[0,6],[0,6],[0,6],[1,6],[2,5],[3,4]]
}
// Position of each lock's tip above the eyes, from the visible ear across.
const bangs={
  fringe:[3,1,-1,-2,-2,-1,-1,0,-2,-2,-3,-2,-3,-4],
  crop:[2,0,-3,-4,-4,-5,-5,-5,-5,-5,-5,-4,-4,-4],
  part:[3,1,0,-1,-2,-2,-3,-4,-5,-6,-5,-4,-3,-2],
  bob:[3,2,0,-1,-1,-1,-1,-2,-2,-3,-2,-2,-3,-1],
  wave:[3,2,1,0,-1,-2,-3,-4,-4,-3,-3,-2,-1,-2],
  swept:[3,1,-1,-2,-3,-4,-4,-4,-4,-5,-4,-4,-3,-2]
}
// On the front view, start from the centre part and work out towards
// the temples. Preserve an unbroken patch of forehead above each eye.
const hairlines={
  bob:[0,-1,-1,0,-1,-1,2],fringe:[0,-1,0,-1,-1,0,2],
  crop:[-5,-5,-5,-4,-4,-3,1],part:[-4,-4,-3,-2,-2,-1,2],
  wave:[-4,-3,-3,-2,-1,0,2],swept:[-4,-4,-4,-3,-3,-2,1]
}
function portrait({R,heading,x,y,kind,role,id,hair,skin,accent,blink,sway,beard,tint,greeting}){
 const dir=[0,1,1,1,0,-1,-1,-1][heading],d=dir||1
 const back=heading>=3&&heading<=5,profile=heading===2||heading===6
 const front=!dir&&!back,side=!!dir
 const long=kind==='bob'||kind==='wave',coils=kind==='curl'||kind==='afro'
 const cropped=kind==='crop',cap=kind==='cap'||kind==='brim'
 const sweep=kind==='part'||kind==='wave'
 const shade=(c,t)=>tint(c,0x0a0710,t),light=(c,t)=>tint(c,0xfff5e2,t)
 const edge=shade(hair,.71),deep=shade(hair,.4),lit=light(hair,.10)
 const sheen=light(hair,.27),shine=light(hair,.63)
 const warm=tint(skin,0xb95137,.32),rim=tint(skin,0x571e16,.64)
 function fill(u,v,w,h,c){R(x+(d>0?u:1-u-w),y+v,w,h,c)}
 function line(a,b,v,c){if(b>=a)fill(a,v,b-a+1,1,c)}
 function dot(u,v,c){fill(u,v,1,1,c)}
 function tuft(u,v,widths,c=hair){
   for(let j=0;j<widths.length;j++){
     const w=widths[j]
     line(u-w,u+w,v+j,shade(c,.55))
     if(j===widths.length-1)continue
     line(u-w+(d<0),u+w-(d>0),v+j,c)
     if(j<widths.length*.45)line(u-w+(d<0?2:0),u+w-(d>0?2:0),v+j,light(c,.11))
   }
 }
 function tail(u){
   if(kind==='tail'){
     const k=u+sway-(back?0:2)
     tuft(k,0,[1,2,3,3,3,3,3,2,2,1,1,0])
     tuft(u,-5,[1,3,3,3,3,2,2])
     line(u-2,u+2,-1,accent);dot(u-2,-1,0xffd08c)
     fill(k-1,2,1,4,lit);dot(k-1,2,sheen);dot(k+1,10,deep)
   }
   if(kind==='plait'){
     for(let i=0;i<5;i++){
       const k=u+(i&1)+(i>=2?sway:0)
       tuft(k,3*i,[1,2,2,1]);line(k-1,k,1+i*3,lit)
     }
     line(u+sway-1,u+sway+2,14,accent);line(u+sway,u+sway+1,15,deep)
   }
 }
 if(!back)tail(side?-8:-7)
 if(kind==='bun'){
   const u=back?(side?-4:0):side?-7:-5
   tuft(u,-9,[2,3,4,4,4,3,2,1]);line(u-2,u,-8,sheen)
   dot(u-3,-7,lit);line(u-4,u-2,-4,accent)
 }
 // The back layer of a bob ends at the jaw. Longer cuts taper over
 // the far shoulder, preserving a gap above the collar in profile.
 if(long){
   const end=kind==='wave'?15:8
   for(let v=-3;v<=end;v++){
     const k=v>8?sway:0
     const trim=v===end?2:v===end-1?1:0
     const a=-8+k+trim
     const b=side&&!back?(v>6?-4:-2):8+k-trim
     line(a,b,v,edge);line(a+1,b-1,v,deep)
     line(a+1,a+2,v,hair)
     if(v>=3&&v<end-2)dot(a+1,v,lit)
   }
 }
 // Reserve extra forehead on the far side of the turn. The cheek and
 // ear sit below the crown, not in the center of a front-facing disc.
 const view=back?'back':front?'front':profile?'profile':'quarter'
 const plate=plates[view]
 for(let i=0;i<plate.length;i++){
   const v=i-9,[a,b]=plate[i],l=a+(cropped&&a<-6?1:0)
   line(l,b,v,edge)
   const u=l+(d<0?2:0),r=b-(d>0?2:0)
   if(v<6){
     line(l+(d<0?1:0),b-(d>0?1:0),v,deep)
     line(u,r,v,v<-1?hair:deep)
     if(v<-4)line(u+1,r-1,v,lit)
   }
 }
 if(back){
   // A layered nape, with just the far edge of the cheek still visible.
   for(let u=-5;u<=4;u++){
     const n=6-Math.floor(Math.abs(u+1)*.42)
     fill(u,0,1,n,tint(hair,deep,.45))
     fill(u,n-2,1,2,u%3?deep:hair)
     dot(u,n,edge)
   }
   if(side&&!long){
     line(5,6,1,warm);line(5,6,2,skin);line(5,6,3,warm);dot(5,4,rim)
   }
   if(long){
     for(const m of [-6,-3,2,5]){
       fill(m,2,1,6,tint(hair,deep,.18));dot(m,1,lit);dot(m+1,5,hair)
     }
   }
 }else{
   const glasses=role==='glasses'
   const cheek=tint(skin,0xe85245,.42),peach=light(skin,.20)
   const face=faces[view]
   const cut=kind in bangs?kind:(coils||cap?'fringe':'swept')
   const brow=front?hairlines[cut]:bangs[cut]
   for(let i=0;i<face.length;i++){
     const v=i-5,[a,b]=face[i]
     for(let u=a;u<=b;u++){
       const temple=profile?u<=1:u===-4
       const fringe=front?brow[Math.abs(u)]:temple?1:brow[u+6]
       if(v<=fringe)continue
       const shadow=u===a||u===b||v===8
       const c=shadow?warm:v===fringe+1?tint(skin,warm,.46):v>=6?light(skin,.12):peach
       dot(u,v,c)
     }
   }
   // The ear tucks into the hairline, leaving the jaw clear on both sides.
   if(!long||side)for(const u of front?[-7,7]:[profile?-1:-5]){
     const inward=u<0?1:-1
     fill(u,3,1,3,warm);dot(u,3,skin);dot(u+inward,4,skin)
     if(kind==='bun'||kind==='tail')dot(u,6,0xffe39a)
   }
   const mouth=front?0:profile?5:2
   if(!profile)line(front?-5:-3,front?-4:-2,5,cheek)
   if(front)line(4,5,5,cheek)
   else dot(5,5,cheek)

   // No vertical parallax within a pair. At this scale one row of offset
   // is one third of an eye. Turn by moving the features horizontally.
   const eyes=front?[-3,3]:profile?[4]:[-1,5]
   const pupil=0x281521,iris=0x593128
   if(glasses){
     // Round off the corners and draw the bridge on the same scanline.
     const metal=0x392939,wire=tint(skin,0x482635,.55)
     const lens=tint(peach,0xd0eff6,.27)
     if(!front)line(profile?0:-5,eyes[0]-2,2,metal)
     if(!profile)line(eyes[0]+2,eyes[1]-2,2,metal)
     for(const u of eyes){
       line(u-1,u+1,0,metal)
       fill(u-2,1,1,4,metal);fill(u+2,1,1,4,metal)
       fill(u-1,1,3,4,lens);line(u-1,u+1,5,wire)
       dot(u-1,1,0xfffbf3)
       if(blink)line(u-1,u+1,3,iris)
       else fill(u,2,1,2,pupil)
     }
   }else{
     const mature=cropped||beard||kind==='part'||kind==='fringe'||kind==='cap'
     for(const u of eyes){
       const center=front||u===-1?u:u-1
       if(blink){
         line(center-1,center+1,3,pupil)
         if(greeting)dot(center,2,pupil)
       }else if(mature){
         fill(center,2,1,3,pupil);dot(center,4,iris)
         const glint=center+(front?Math.sign(u):1)
         dot(glint,2,light(peach,.72))
         dot(glint,3,tint(peach,iris,.36))
         dot(center,1,warm)
       }else{
         const left=front&&u<0?u-1:center
         fill(left,2,2,3,pupil)
         dot(left+1,4,iris)
         dot(left,2,0xfff5e4)
         dot(left,4,tint(iris,skin,.24))
       }
     }
   }
   if(greeting){
     line(mouth-1,mouth+1,6,0xa4343d)
     dot(mouth,7,0xef7462)
   }else if(!beard&&(glasses||long||kind==='tail')){
     dot(mouth,6,tint(skin,0x8f2e25,.42))
     if(glasses&&!profile)dot(mouth+1,6,tint(skin,0x8f2e25,.35))
   }
   if(beard){
     const color=tint(hair,skin,.21)
     for(let v=5;v<=8;v++){
       const [a,b]=face[v+5]
       const w=v<7?1:v===7?2:b-a+1
       line(a,a+w-1,v,color)
       if(front)line(b-w+1,b,v,color)
     }
   }
 }
 if(coils){
   const r=kind==='afro'?3:2
   for(let [u,v] of [[-7,-1],[-6,-4],[-3,-6],[1,-6],[4,-5],[6,-4],[6,-2]]){
     if(profile&&u===6&&v===-2)continue
     tuft(u,v-2,[1,r-1,r,r,r-1])
     line(u-1,u,v-1,lit);dot(u-1,v-1,sheen)
   }
   if(!back){line(-4,-2,-1,deep);dot(2,-1,hair)}
 }else if(cap){
   const brim=kind==='brim',c=brim?0xe0a035:accent
   tuft(0,-9,[3,5,6,7,8,8,8,8],c)
   line(-5,-3,-7,light(c,.47));dot(-6,-6,light(c,.5))
   if(brim){
     fill(-8,-4,16,2,0x9a431e)
     for(let u=-10;u<=10;u++){
       const v=-2-Math.round(u*dir*.14*d)
       dot(u,v+1,0x743a18);dot(u,v,light(c,.23))
     }
   }else if(back){
     fill(-3,-5,7,3,deep);line(-3,3,-2,c);dot(-2,-2,0xffeeaa)
     if(side)line(7,10,-3,c)
   }else{
     const u=profile?6:side?4:0
     line(u-2,u,-6,0xfff8e2);dot(u-1,-5,0xfff8e2)
     for(let m=-7;m<=6;m++){
       const v=-2-Math.round(m*(side?.18:0))
       dot(u+m,v,c);dot(u+m,v+1,shade(c,.53))
     }
     line(u-1,u+2,-2,light(c,.28))
   }
 }else{
   // Broken arcs of specular light, lifted up on the far temple.
   const h=cropped?-6:-3
   line(-6,-4,h,lit);line(-5,-4,h+1,sheen)
   dot(-3,h+1,shine);dot(-2,h,lit);dot(-1,h+1,sheen)
   if(!cropped){
     line(0,2,h,lit);line(2,3,h-1,sheen);dot(2,h,shine)
     dot(5,h-2,lit);dot(6,h-2,sheen)
   }
   if(sweep){
     dot(0,-7,deep);line(-2,0,-6,hair);line(-4,-3,-5,sheen)
     line(-5,-4,-4,lit);line(3,4,-6,lit)
   }
   if(!back){
     if(!cropped&&side){dot(-5,0,deep);dot(-5,1,edge)}
     if(kind==='fringe'||kind==='headset'){dot(1,-2,shine);dot(0,-2,sheen);dot(1,-1,deep);dot(3,-3,sheen)}
     if(side&&!cropped){dot(6,-3,sheen);dot(5,-2,lit)}
   }
   if(long){
     for(const i of [-1,1]){
       if(i>0&&side&&!back)continue
       const u=i*7
       fill(i<0?u-1:u,-3,2,8,hair);fill(u,-3,1,6,lit)
       line(u-1,u,-2,sheen);dot(u,-1,shine)
       if(kind==='wave')tuft(u+sway,5,[1,2,2,2,2,1,1])
       else fill(u,5,1,2,deep)
     }
     if(!back&&kind==='bob'&&id%2===0){line(-7,-5,0,accent);dot(-7,1,0xffeda2)}
   }
   if(kind==='headset'){
     for(let i=-7;i<=7;i++)fill(i,-Math.round(Math.sqrt(49-i*i))-1,1,2,0x0d1420)
     for(let i of side?[-1]:[-1,1]){
       const center=i*(front?9:7)
       tuft(center,-2,[1,2,3,3,3,3,2,1],0x273a56)
       fill(center-1,0,3,4,0x5c91ae);line(center-1,center,0,0xcdfbff)
     }
   }
 }
 if(back)tail(side?-4:0)
}

// Pixel puppets. Screen-space silhouettes with a projected foot rig. Each
// side has its own lighting, so travelling west never mirrors sunlight.
const {min,max,abs,round,floor,sin,cos,PI,sqrt}=Math
const ink=0x100d12,ivory=0xfff5de,teal=0x008262
function tint(a,b,t){
 let x=0
 for(let k of [0,8,16])x|=round((a>>k&255)*(1-t)+(b>>k&255)*t)<<k
 return x
}
const dark=(a,t=.34)=>tint(a,0x0d0b15,t),hi=(a,t=.36)=>tint(a,0xfff3df,t)
const skin=[0xffbe87,0xc77441,0xffcea1,0xa65f36,0xe99a60,0xc06e37]
const hair=[0x221b20,0x733723,0x1c181e,0x50281b,0x562427,0x2d1e1c,0xd98a2e,0x99918c,0x161a21]
const shirts=[
  0x149d94,0xb71b23,0x1763bd,0xfff5e1,0x152431,0xd12028,0xffce52,0xa37853,
  0xe4b063,0x171820,0xf9f5e3,0xb71d29,0xf4f5f4,0x107b87,0xe45529,0xe76371,
  0x1e252c,0x2f8972,0xfff0d4,0x095841,0x1665c6,0xf4a114,0x057c78,0xba3353,
  0xe6e3d1,0xfffaff,0x344258,0xf9f5eb,0x087876,0xefe8d0,0x20354d,0x9f231a,
  0x9ec8ee,0x36435b,0x3378b5,0xe3892b,0x1f5a4a,0x235aa7,0xf6d954,0x0c8174
]
const pants=[0x124387,0x17181e,0x262228,0x221b23,0x172138,0x204a83,0x5b3423,0x30282a,0x333041,0x214479,0x171920,0x151620]
const heads=['tail','cap','crop','bob','part','bun','bob','crop','plait','part','cap','afro','crop','wave','curl','bob','tail','headset','wave','bun','headset','brim','curl','brim','cap','fringe','part','afro','tail','wave','headset','bun','crop','brim','plait','part','afro','cap','wave','bob']
const colors=[0,2,2,3,0,1,0,7,4,2,3,0,7,6,3,0,2,2,6,3,8,4,0,2,3,2,5,3,3,6,2,4,7,0,4,8,0,6,5,1]
const roles=['pack','hood','polo','tee','glasses','camera','tee','glasses','skirt','pack','bag','zip','tee','stripe','zip','skirt','pack','tee','bag','apron','hood','skirt','jersey','camera','apron','scarf','glasses','tee','hood','vest','zip','bag','glasses','stripe','hood','camera','bag','jersey','skirt','pack']
const count=heads.length,frames=12
function pose(id,row,frame,look){
 const p=new Uint32Array(4096)
 // Two extra rows support seated passengers. Keep the knees and
 // hands in their original seat while rotating the head or blinking.
 const seatedView=row===12||row===13,blink=seatedView&&frame>=8
 const turn=!seatedView||blink?0:row===12?-1:1
 if(seatedView){
   const dir=blink?(row-12)*4+frame-8:frame
   row=8+(dir>>2);frame=8+(dir&3)
 }
 // A dedicated wave row leaves all twelve existing action cells available.
 const waveStep=row===14?frame:-1
 if(waveStep>=0){row=11;frame=look?.portrait?7:2}
 // Reuse spare cells for passengers. Idle rows 8/9, columns 8–11
 // hold seated views 0–3/4–7. Row 10, columns 7–11 hold the
 // corresponding crouch on the way to the seat, mirrored for views 5–7.
 const seat=(row===8||row===9)&&frame>=8
 const lower=row===10&&frame>=7,counter=row===10&&frame>=3&&!lower
 const still=row>=8,sit=row===10||seat,act=row===11
 const dir=seat?(row-8)*4+frame-8:lower?frame-7:counter?3:act&&frame>=4?[5,5,5,0,3,3,3,1][frame-4]:still?(sit||act?1:frame):row,dir8=dir%8
 const phase=frame*PI/6,rig=posture.at(id,dir8,frame,still)
 const {dx,back,profile,walk,body,near,wide,waist}=rig,far=-near,side=abs(dx)
 const sailor=id===25&&!look
 const kind=look?.hair??heads[id],role=look?.role??roles[id]
 const sk=skin[look?.tone??(sailor?0:[0,4,3,2,1,0,4,0,1,4,2,3,1,4,2,0,4,1,2,3,1,4,3,0][id%24])]
 const hc=hair[look?.dye??colors[id]]
 const shirt=look?.coat??shirts[id]
 const leg=look?.leg??(sailor?0x111933:id===27?0x182b59:pants[id%12])
 const accent=look?.trim??[0xdf4938,0xe65436,0xffbf30,0x208588,0xe4be70,0x25858d,0xf47b51,0x4471aa][id%8]
 const shoe=look?.shoe??(sailor||look?.tie?0x26181b:id%4===1?0xa95730:id%3===0?0x374c71:0xffefc6)
 const R=(x,y,w,d,c)=>{
   x=round(x);y=round(y)
   for(let j=max(0,y);j<min(y+d,64);j++)for(let i=max(0,x);i<min(x+w,64);i++)p[i+64*j]=c
 }
 const dot=(x,y,c)=>R(x,y,1,1,c)
 function disk(x,y,w,d,c){
  x=round(x);y=round(y)
  for(let j=-d;j<=d;j++){let v=floor((w+.36)*sqrt(1-j*j/(d+.37)**2));R(x-v,y+j,2*v+1,1,c)}
 }
 function ball(x,y,w,d,c){
   disk(x,y,w,d,dark(c,.53));disk(x-1,y-1,w-1,d-1,c)
   if(w>3&&d>3){disk(x-2,y-2,w-3,d-3,hi(c,.21));R(x-w+2,y-d+2,min(4,w-1),1,hi(c,.45))}
 }
 function bar(x,y,a,b,w,c){
   let n=max(1,abs(round(x-a)),abs(round(y-b)))
   for(let i=0;i<=n;i++)disk(x+(a-x)*i/n,y+(b-y)*i/n,w,w,c)
 }
 function limb(x,y,a,b,w,c){
    bar(x,y,a,b,w,dark(c,.56));bar(x-.6,y-.6,a-.6,b-.6,w-1,c)
    if(w>2)bar(x-w*.39,y-1,a-w*.39,b-1,0,hi(c,.34))
 }
 function patch(x,y,w,d,c){
   R(x+1,y,w-2,d,c);R(x,y+1,w,d-2,c)
 }
 // The torso rises once per support step. Project feet separately so that
 // each planted foot travels backwards linearly through the camera plane.
 const sway=still?0:round(cos(phase-.65))
 const X=lower?32+dx*3:rig.X,Y=lower?3:sit?6:act&&frame===9?8:rig.Y
 // Lay the highlight along the upper-left of the form, narrowing at
 // the ankle and wrist. Never outline an internal joint all the way round.
 function fabric(x,y,u,v,a,b,c){
   const count=max(1,abs(round(v-y)),abs(round(u-x)))
   const shadow=dark(c,.4),mid=dark(c,.17),sun=hi(c,.085)
   for(let i=0;i<=count;i++){
     const t=i/count,l=x+(u-x)*t,k=round(y+(v-y)*t),w=a+(b-a)*t
     const left=round(l-w),right=round(l+w)
     R(left,k,right-left+1,1,shadow)
     R(left,k,right-left,1,c)
     if(right-left>=4)dot(right-1,k,mid)
     if(t<.65)dot(left,k,sun)
   }
 }
 // Project the leg on the ground first. Over the loaded half of each
 // stride the sole must move backwards at a constant rate. On the return
 // stroke it rolls off the toe, tucks under the knee and extends again.
 const lateral=profile?0:side?(body===2?3.65:2.95):body===2?4:3
 const along=profile?11:side?8:0
 const slope=profile?0:back?-1:1
 const crouch=act&&frame===9
 function legAt(s){
   const load=side?s===near:s===-1, swing=still?0:max(0,-sin(phase)*s)
   const stride=swing>0?s*walk:Math.asin(s*walk)*2/PI
   const lift=round((profile?5:4)*swing*(1-stride*.26))
   const hip=32+s*lateral,hy=seat?42:lower?38:crouch?40:Y+34
   const feet=seat?11:lower?6:sit?8:0
   const advance=feet?feet:stride*along
   const foot=round(hip+dx*(advance+(profile&&still&&!sit?s*1.25:0))+(sit&&!side?s*2:0))
   const ground=57+(side?(load?1:-1):0)+(seat&&back&&!side?1:0)
   const fy=round(ground+(sit?slope*(seat?3:1):stride*slope*(side?3:5)-lift))
   const bend=sit?(lower?5:3):crouch?6:still?0:.5+swing*3.6
   const knee=round(sit?foot+dx*bend+(!side?s:0):(foot+hip)*.5+dx*bend)
   const ky=round(sit?hy+3+slope*(seat?2:1):(hy+fy)*.5-swing*2)
   const c=load?leg:tint(leg,0x080613,.53)
   const short=role==='skirt'||role==='jersey',calf=short?(load?sk:dark(sk,.24)):c
   const loose=sailor||look?.tie||body===2
   const kneeWidth=loose?2.96:body===3?2.14:2.43
   if(sit)limb(hip,hy,knee,ky,3,c)
   else fabric(hip,hy,knee,ky,body===2?3.91:loose?3.15:2.96,kneeWidth,c)
   fabric(knee,ky,foot,fy-2,kneeWidth,short?1.23:loose?2.44:1.86,calf)
   if(!short){
     if(swing>.36||sit){
       R(knee-2,ky-1,3,1,hi(c,.11));R(knee-1,ky+1,2,1,dark(c,.33))
     }
     // Keep the cuff distinct from the shoe at rest. The inside crease
     // runs under the knee and disappears when the foot lifts.
     if(load&&swing<.36&&!sit){
       for(let j=0;j<fy-ky-4;j++){
         const u=round(knee+(foot-knee)*j/(fy-ky))
         if(j<4)dot(u+near,ky+j,hi(c,j<2?.09:.045))
         if(!profile)dot(u-near*2,ky+j,dark(c,.48))
       }
     }
     R(foot-2,fy-3,4,1,dark(c,.24))
     if(load){R(foot-2,fy-4,3,1,hi(c,.105));dot(foot+1,fy-5,dark(c,.3))}
   }else if(role==='jersey'||look?.portrait){
     R(foot-1,fy-5,3,4,load?ivory:0xcac4bd)
     if(role==='jersey')R(foot-1,fy-4,3,1,shirt)
   }
   // A low shoe is only two to three painted rows at this pitch.
   // The toe stays down while the heel rolls away from the pavement.
   const d=dx||s,toe=side?4:2
   const leather=load?shoe:dark(shoe,.28)
   const tilt=round(swing*(1-stride)*1.45)
   const trim=look?.tie||sailor?0x171018:dark(leather,.52)
   for(let j=-2;j<=toe;j++){
     const u=foot+j*d,v=fy+round(tilt*max(0,j)/toe)
     dot(u,v,trim)
     dot(u,v-1,j<0?dark(leather,.3):leather)
     if(j>=-1&&j<2)dot(u,v-2,dark(leather,.19))
   }
   const glint=hi(leather,load?.58:.32)
   R(foot-1,fy-2,2,1,glint)
   if(!back)dot(foot+(toe-1)*d,fy-1+round(tilt*.68),glint)
 }
 // On the viewfinder side, the forearm should be visible between the
 // camera and the backpack through all three phases of the lift.
 const takingPhoto=act&&frame>=4&&frame<=6
 const cameraX=X-12,cameraY=Y+28-(frame-4)*6
 // The collar and anything hanging from the chest follow the shoulders.
 const twist=profile?0:round(walk*(back?-1:1)*.8)
 const cx=X+dx*(profile?4:side?2:0)+twist
 const ty=Y+20
 const tee=['tee','polo','jersey','apron','bag','camera'].includes(role)||[3,10,16,24,33,36].includes(id)
 const shortSleeve=sailor||!look?.tie&&!look?.coatLength&&tee
 const jacket=['zip','vest'].includes(role)
 function arm(s){
   const neutral=rig.arm(s)
   const x=X+neutral.x-rig.X,y=Y+neutral.y-rig.Y
   let fx=X+neutral.fx-rig.X,fy=Y+neutral.fy-rig.Y
   if(sit){
     fx=seat||lower?X+dx*6+s*(profile?2:back&&!side?7:5):X+6+s*5
     fy=ty+12+(seat?slope:0)
   }
   if(counter&&s===1){
     fx=X+[13,12,10,12][frame-3];fy=Y+[27,22,17,21][frame-3]
   }
   if((act&&frame===0||sit&&frame===1)&&s===-1){fx=X+5;fy=Y+21}
   if(sit&&frame===0&&s===-1){fx=X-2;fy=Y+30}
   if(sit&&frame===2){fx=X+7*s;fy=Y+32}
   if(act&&frame===1){fx=X+5+s*5;fy=Y+14}
   // Raise a camera in three steps, turn for a photo, or use a dispenser.
   if(takingPhoto){
     fx=cameraX+s*5;fy=cameraY+1
   }
   if(act&&frame>=8&&frame<=10&&s===1){
     fx=X+[14,12,11][frame-8];fy=Y+[22,43,30][frame-8]
   }
   if(act&&frame===11&&s===-1){fx=X+6;fy=Y+23}
   const wave=act&&(frame===2||frame===7)&&s===1
   if(wave){
     fx=X+(waveStep<0?13:[15,17,15,10][waveStep])
     fy=Y+(waveStep<0?8:[25,15,8,7][waveStep])
   }
   if(act&&frame===3&&s===-1){fx=X+7;fy=Y+25}
   const bend=act||sit?1.65:still?.48:1.35-s*walk*.88
   const ex=takingPhoto?X+(s===near?-9:-5):wave?X+(waveStep===0?11:13):round((x+fx)*.5-dx*bend+s*.45)
   const ey=takingPhoto?Y+32-(frame-4)*3:min(ty+12,round((y+fy)*.5+(shortSleeve?-1:1)-max(0,-walk*s)*2))
   const cloth=role==='apron'?0xfff0d6:shirt
   const shaded=side?s===far:s===1
   const c=shaded?dark(cloth,.2):cloth,fore=shortSleeve?(shaded?tint(sk,0x813a22,.23):sk):c
   disk(x,y+1,2,2,c)
   if(ey-y<5)limb(x,y+1,ex,ey,2,c)
   else fabric(x,y,ex,ey,2.05,shortSleeve?1.92:1.58,c)
   if(!shaded)R(x-1,y,2,1,hi(c,.32))
   if(fy<ey+4)limb(ex,ey,fx,fy,2,fore)
   else fabric(ex,ey,fx,fy,shortSleeve?(body===2?2:1.59):1.87,shortSleeve?1.19:1.32,fore)
   if(shortSleeve){
     if(role==='jersey'||body===2)R(ex-2,ey-1,5,1,shaded?0xcebfaf:ivory)
     R(ex-2,ey,5,1,dark(c,.39))
   }else if(fy>ey)R(fx-1,fy-1,3,1,dark(c,.5))
   const palm=shaded&&!wave?tint(sk,0x7d321a,.16):sk
   const shadow=tint(palm,0x792814,.49)
   R(fx-1,fy,3,4,shadow);R(fx-1,fy,3,3,palm)
   R(fx,fy-1,1,3,palm);R(fx-s*2,fy+1,1,2,palm)
   dot(fx-s*2,fy+2,shadow);dot(fx-1,fy,hi(palm,.2))
   dot(fx-1,fy+1,hi(palm,.33));dot(fx,fy+3,palm)
   if(wave){
     R(fx-2,fy-3,3,4,sk);R(fx-4,fy-1,2,2,sk);R(fx-1,fy-3,1,2,hi(sk))
     R(fx,fy-2,1,2,dark(sk,.21));dot(fx+1,fy-1,sk)
     if(waveStep>0){
       // A relaxed fan of fingers rolls with the moving wrist.
       const lean=waveStep===1?1:waveStep===3?-1:0
       R(fx-2+lean,fy-4,3,2,sk);R(fx-1+lean,fy-5,1,2,hi(sk,.19))
       dot(fx+1+lean,fy-3,tint(sk,0xbb4d42,.32))
     }
   }
   if(role==='bag'&&s===(back?1:-1)&&!act&&(!sit||seat||lower)){
     bar(fx-3,fy+5,fx,fy+2,0,ink);bar(fx+3,fy+5,fx,fy+2,0,ink)
     if(id===31||look?.tie){
       // A short rigid case with a flap and brass catch.
       const leather=0x384965
       patch(fx-6,fy+4,13,9,dark(leather,.55));R(fx-5,fy+5,10,7,leather)
       R(fx-5,fy+5,10,2,hi(leather,.24));R(fx-5,fy+7,10,1,dark(leather))
       R(fx-1,fy+7,2,2,0xffcb68)
     }else{
       const cloth=id===10?0xf29a49:id===18?0x368b82:0xe3c595
       patch(fx-4,fy+4,10,10,dark(cloth,.57));R(fx-4,fy+4,8,9,cloth);R(fx-3,fy+5,6,7,hi(cloth,.28))
       R(fx-4,fy+5,8,1,ivory);R(fx+4,fy+6,1,6,dark(cloth,.28));dot(fx,fy+8,ivory)
     }
   }
 }
 function pack(){
   let x=X-dx*(profile?7:back?2:6),y=ty+9
   const c=[0x173d43,0x1a2538,0x9c1721][id%3],w=profile?3:5
   ball(x,y-1,w,7,c)
   patch(x-w,y-3,2*w+1,11,dark(c,.48));patch(x-w,y-3,2*w-1,9,c)
   patch(x-w+1,y+1,2*w-2,6,dark(c,.28));R(x-w+1,y+2,2*w-3,3,hi(c,.1))
   R(x-w+1,y+1,2*w-2,1,dark(c,.67));R(x-2,y-4,4,2,0xd69b4f)
   R(x+2,y+1,1,2,0xf8ca75)
   R(x+w-1,y-1,2,5,0x34334b)
   R(x+w-1,y-1,1,3,0x73aab2)
   dot(x+w-1,y-2,ivory)
 }
 if(!sit){legAt(far);legAt(near)}
 if(role==='pack'&&!back){
   pack()
   if(side)R(X-dx*5-2,ty-2,5,6,0x4c2c3d)
 }
 arm(far)
 const base=role==='apron'?0xffeddb:shirt
 const formal=look?.tie||sailor
 const tilt=profile?0:side?dx*(back?-1:1):0
 // The belt and the hem wrap around the waist. A sloping seam across
 // the front plane gives the shirt a different angle from the sleeve.
 const hem=u=>ty+(formal?14:15)-round(tilt*u*.23)
 const belly=body===2,slouch=role==='hood'||role==='zip'
 disk(X,ty+15,waist,3,dark(leg,.2))
 for(let j=0;j<=18;j++){
   const size=j===0?3:j<3?wide-1:j<9?wide:waist
   const w=size+(slouch&&j>=8?1:0)
   const bias=belly&&j>=6&&j<15?dx:0
   const bulge=belly?min(2,max(0,j-7),max(0,16-j)):0
   const l=-w+bias-(dx<=0?bulge:0),r=w+bias+(dx>=0?bulge:0)
   for(let u=l;u<=r;u++){
     const dist=hem(u)-ty-j
     if(dist<0)continue
     const stripe=role==='stripe'&&j>3&&(dist+2)%5<=1
     const c=stripe?ivory:base
     // Broad areas of sun and a cool cast shadow under the near arm.
     let paint=c
     if(u===r||dist===0)paint=dark(c,.36)
     else if(u===r-1||j<2||u===l&&j>7)paint=dark(c,.16)
     else if(u<l+4&&j<11)paint=hi(c,.12)
     else if(dist===1&&u*dx<2)paint=dark(c,.12)
     dot(X+u,ty+j,paint)
   }
 }
 if(formal&&!sit){
   for(let u=-waist;u<=waist;u++){
     const v=hem(u)
     dot(X+u,v,0x251718);dot(X+u,v+1,0x1b1419)
   }
   if(!back)R(cx-1,hem(cx-X),2,1,0xc8ae8f)
 }
 // Curved neckline, with a short shaded neck visible between the jaw
 // and the collar even on a figure whose shoulders are raised.
 const neck=X+dx+twist
 disk(neck,ty+1,3,2,dark(base,.48))
 R(neck-2,ty-4,5,6,tint(sk,0x77391a,.58))
 if(!back)R(neck-1,ty,3,2,tint(sk,0xa94928,.4))
 if(role==='tee'||role==='polo'){
   const trim=role==='polo'?0xf2f2ed:dark(base,.22)
   if(profile)R(X+dx*2-2,ty+1,5,1,trim)
   else for(let i=-3;i<=3;i++)dot(neck+i,ty+3-round(abs(i)*.56),trim)
   if(id===27&&!back&&!profile){
     for(let j=0;j<5;j++){
       const w=3-j
       if(w>=0)R(cx-w,ty+1+j,2*w+1,1,j<2?tint(sk,0x622117,.24):sk)
       R(cx-4+j,ty+j+1,1,1,ivory);R(cx+4-j,ty+j+1,1,1,ivory)
     }
   }
   if(!back&&!profile&&role==='polo'){
     R(cx,ty+3,1,4,dark(base,.3));dot(cx,ty+4,ivory)
     for(let i=0;i<3;i++){R(cx+i-4,ty+i+1,3,1,trim);R(cx+2-i,ty+i+1,3,1,trim)}
   }
 }
 if(role==='skirt'||role==='apron'){
   const c=role==='apron'?teal:leg
   for(let j=0;j<(sit?4:9);j++){
     const w=wide+floor(j/3)
     R(X-w,ty+15+j,w*2+1,1,j===8?dark(c):c)
     for(let d of [-1,0,1])R(X+d*(w-2),ty+15+j,2,1,dark(c,.24))
   }
   if(role==='apron'){
     if(back){
       for(let i of [-1,1])bar(X+i*4,ty+2,X-i*4,ty+14,0,c)
       R(X-5,ty+14,11,2,dark(c,.3))
       R(X-2,ty+14,5,1,hi(c,.35))
     }else if(!profile){
       R(cx-4,ty+5,9,11,c)
       R(cx-3,ty+10,6,1,ivory)
       R(cx-4,ty+15,8,1,dark(c,.38))
       R(cx-4,ty+16,8,1,hi(c,.25))
       dot(cx-2,ty+6,0xffc775);dot(cx+2,ty+6,0xffc775)
       for(let i of [-1,1])bar(X+i*4,ty+2,cx+i*3,ty+6,0,c)
     }
   }else{
     const belt=dark(c,.49)
     R(X-wide,ty+14,2*wide+1,2,belt)
     R(X-wide+1,ty+14,2*wide-2,1,hi(belt,.31))
     if(!back)R(cx-1,ty+14,2,2,0xffd16b)
     if(!sit)for(let i of [-1,0,1])R(X+i*5-1,ty+19,1,3,hi(c,.19))
   }
 }
 // Rolled collar, jacket facing and open tees use the same shoulder line.
 if(!back&&!profile&&shortSleeve&&role!=='apron'&&role!=='tee'&&role!=='polo'){
   for(let i=0;i<4;i++){
     const a=cx-3+i,b=cx+3-i
     R(a,ty+1+i,2,1,dark(base,.37));R(b,ty+1+i,1,1,dark(base,.4))
     R(a,ty+i,2,1,hi(base,.49));R(b,ty+i,1,1,hi(base,.46))
   }
 }
 if(jacket&&!back&&!profile&&!look?.tie){
   const w=role==='vest'?3:role==='zip'?1:2
   R(cx-w,ty+3,w*2,12,ivory);if(role==='zip')R(cx,ty+5,1,9,dark(shirt,.45))
   for(let d of [-1,1])bar(X+d*3,ty,cx+d,ty+5,1,hi(base,.32))
   if(role==='zip'){R(cx-5,ty+7,3,2,ivory);R(cx-5,ty+7,3,1,accent)}
 }
 if(look?.tie&&!back&&!profile){
   for(let j=0;j<12;j++){
     const w=4-min(4,floor(j*.4))
     R(cx-w,ty+2+j,w*2+1,1,ivory)
     if(j>1){
       R(cx-1,ty+2+j,j===2||j===11?2:3,1,j===3?dark(accent,.45):accent)
       if(j>4)dot(cx-1,ty+2+j,hi(accent,.2))
     }
     if(j<8){dot(cx-w-1,ty+2+j,hi(shirt,.21));dot(cx+w+1,ty+2+j,dark(shirt,.26))}
   }
   R(cx-5,ty+8,3,1,hi(shirt,.6))
 }
 if(look?.coatLength){
   const len=look.coatLength
   for(let j=0;j<len;j++){
     const w=wide+1+floor(j/4)
     R(X-w,ty+15+j,w*2+1,1,j===len-1?dark(shirt,.62):dark(shirt,.21))
     R(X-w+1,ty+15+j,w+2,1,j===len-1?dark(shirt,.35):shirt)
     if(!back)dot(cx,ty+15+j,dark(shirt,.54))
   }
   if(!back)for(let j of [7,11,15])R(cx-1,ty+j,2,1,accent)
   R(X-wide,ty+12,wide*2,1,dark(shirt,.53))
   R(X-wide+1,ty+13,wide*2-3,1,hi(shirt,.2))
 }
 if(back&&role!=='pack'){
   // Shoulder yoke, central seam and the slight fold above a tucked hem.
   const edge=role==='stripe'?base:dark(base,.28)
   if(jacket||look?.tie){
     R(X-wide+1,ty+5,2*wide-2,1,edge)
     R(X-1,ty+6,2,2,dark(base,.17))
     R(X,ty+6,1,6,hi(base,.14))
   }
   if(role!=='apron'&&role!=='stripe')R(X-4,ty+14,7,1,hi(base,.14))
 }
 if(role==='jersey'){
   R(X-wide+1,ty+14,wide*2-1,1,ivory)
   if(!profile){
     const logo=back?X:cx-3
     R(logo-1,ty+5,3,1,ivory);R(logo+1,ty+6,1,2,ivory)
     R(logo,ty+8,1,2,ivory)
   }
 }
 if(role==='bag'&&!look?.tie&&!back&&!profile){
   // Short placket and a small chest pocket.
   R(cx,ty+3,1,5,dark(shirt,.36))
   dot(cx,ty+4,ivory);dot(cx,ty+7,ivory)
   R(cx-5,ty+7,3,3,dark(shirt,.18));R(cx-5,ty+7,3,1,hi(shirt,.32))
 }
 if(role==='pack'&&!back)for(let s of [-1,1]){
   bar(X+s*4,ty+1,X+s*4,ty+12,0,0x131721)
   R(X+s*4-1,ty+3,1,6,0x383337)
   R(X+s*4-1,ty+8,2,1,0xaa9680)
 }
 if(role==='camera'&&!back&&!profile&&!(act&&frame===1)){
   bar(X-4,ty,cx,ty+9,0,ink);bar(X+4,ty,cx,ty+10,0,ink)
   patch(cx-5,ty+9,10,6,ink);disk(cx+1,ty+11,2,2,0x5f94b6);dot(cx,ty+10,ivory)
 }
 if(role==='skirt'&&!back&&!profile){
   // A little folded bow on a portrait subject, a knit collar on the others.
   for(let i=0;i<3;i++){
     R(cx-4+i,ty+i+1,2,1,ivory);R(cx+3-i,ty+i+1,2,1,ivory)
   }
   if(look?.portrait){
     for(const s of [-1,1]){
       R(cx+2*s-1,ty+4,3,3,0xa12a4f)
       R(cx+2*s-1,ty+4,3,2,0xe7464e)
       R(cx+s,ty+7,1,2,0xb12546)
     }
     R(cx-1,ty+4,2,2,0xff8a55)
   }
 }
 if(sailor){
   const red=0xe91b26
   if(back){
     for(let i=0;i<6;i++)R(X-5+i,ty+i,11-i*2,1,i===0?red:dark(red,.15))
   }else if(!profile){
     for(let i=0;i<4;i++){
       R(cx+i-5,ty+i+1,2,1,0x867f7b);R(cx+3-i,ty+i,2,1,0xb0a9a1)
       R(cx+i-4,ty+i,1,1,0xfff9eb)
     }
     for(let j=0;j<7;j++){
       const x=cx-(dx||1)*floor(j*.54)
       R(x-1,ty+5+j,3,1,dark(red,.24));R(x-1,ty+5+j,2,1,red)
       if(j<5)R(cx+(dx||1)*floor(j*.56),ty+5+j,2,1,red)
     }
     R(cx-1,ty+4,3,2,0xff4934)
   }else R(cx,ty+3,2,7,red)
 }else if(role==='scarf'){
   patch(X-wide,ty-1,wide*2,5,dark(accent));R(X-wide,ty,wide*2-1,2,accent)
   R(X-wide+1,ty+1,wide,1,hi(accent,.28))
   const tip=cx-3-dx*2
   for(let j=0;j<9;j++){
     const m=tip+round((sway-dx)*j/7)
     R(m-1,ty+2+j,4,1,dark(accent,.48));R(m-1,ty+2+j,3,1,j===6?ivory:accent)
   }
 }else if(role==='hood'){
   if(back||profile){
     const u=X-dx*4
     disk(u,ty+3,6,5,dark(base,.45))
     disk(u-1,ty+2,5,4,base)
     R(u-3,ty+3,7,1,hi(base,.23));R(u-1,ty+6,5,1,dark(base,.22))
   }else{
     for(let i of [-1,1]){
       bar(X+i*4,ty+1,cx+i,ty+4,1,accent)
       R(cx+i*2,ty+4,1,4,ivory)
     }
     R(cx-3,ty+11,7,1,dark(base,.39));R(cx-3,ty+12,7,1,hi(base,.18))
   }
 }
 if(sit){
   legAt(far);legAt(near)
   if(!side){
     // From straight ahead the knees cover the seat edge. Facing away,
     // the hips occlude both upper legs before the seat back is drawn.
     if(back)patch(X-7,ty+14,15,7,dark(leg,.2))
     else{
       R(X-4,ty+17,9,2,dark(leg,.65))
     }
   }
   // Seated pleats travel along the thigh, and stay clear of the feet.
   if(role==='skirt'||role==='apron'){
     const c=role==='apron'?teal:leg
     const extent=side?seat?8:lower?6:5:0
     for(let i=-7;i<=7+extent;i++){
       const u=32+i*(dx||1),h=ty+16+round(max(0,i)*slope*.18)
       const trim=i===-7||i===7+extent?1:0
       R(u,h-1+trim,1,6-trim*2,dark(c,.42))
       R(u,h-1+trim,1,4-trim,i%5?c:dark(c,.22))
       if(i%5===1)R(u,h,1,3,hi(c,.18))
     }
   }
   if(!side&&!back)arm(far)
 }
 if(back&&role==='pack')pack()
 arm(near)
 portrait({R,heading:(dir8+turn+8)%8,x:X+(crouch?4:dx*(act||sit?1:2)),y:Y+11,
   kind,role,id,hair:hc,skin:sk,accent,sway,tint,
   blink:blink||row===9&&!seat||act&&frame===2&&waveStep===3,
   greeting:act&&(frame===2||frame===7),
   beard:!look&&[7,35,9,22].includes(id)})
 if(sit&&frame===2){
   // Rest the open book in both palms. Two distinct slopes make the
   // spine readable even when only the upper half clears a bench arm.
   patch(X-7,Y+28,18,9,0x254967)
   for(let j=-7;j<=7;j++){
     const v=Y+28+floor((7-abs(j))/3)
     R(X+1+j,v,1,5,j<0?0xe4ce9d:j>0?ivory:0xae7f59)
     if(abs(j)>1&&abs(j)<6)for(let i of [1,3])dot(X+1+j,v+i,0xad865f)
   }
   for(let i of [-1,1])R(X+7*i,Y+32,2,3,sk)
 }
 if(counter){
   // Chopsticks follow the right hand from bowl to mouth. Only a sliver
   // of the cheek and ear is visible from the street side of the counter.
   const i=frame-3,fx=X+[13,12,10,12][i],fy=Y+[27,22,17,21][i]
   const tip=[11,10,7,9][i]
   for(const q of [-1,1])bar(fx+4,fy-5+q,X+tip,fy+3+q,0,0xe0be7f)
   if(i===1||i===2){
     R(X+tip,fy+3,1,6,0xffe68d)
     R(X+tip+2,fy+4,1,3,0xe5ab58)
   }
   R(X+4,Y+12,2,4,sk)
 }
 if(sit&&frame<2||act&&frame===0){
   const raised=frame===1&&sit||act
   const u=raised?X+5:X-1,v=raised?Y+18:Y+27
   // The near wrist crosses the chest on the way to the lower lip.
   if(raised){
     const cuff=shortSleeve?sk:shirt
     limb(X-2,Y+26,X+3,Y+22,2,cuff)
     R(u-3,v+3,4,3,sk)
   }
   R(u,v,6,6,ivory);R(u+1,v+6,4,1,0xf1cf9d)
   R(u,v+2,6,3,teal);R(u+1,v+2,2,2,0x52ae8a)
   R(u+5,v,1,5,0x997254)
   R(u-1,v-1,8,2,0x553537);R(u,v-1,4,1,0xbb8770)
   R(u-1,v+4,3,2,sk);dot(u,v+4,hi(sk,.36))
 }
 if(takingPhoto){
   const ax=cameraX,ay=cameraY
   // Elbow bent, left hand supporting the body, right index on the shutter.
   limb(ax+3,ay+3,X-8,Y+31-(frame-4)*3,2,shirt)
   patch(ax-6,ay-3,13,8,ink)
   R(ax-3,ay-4,5,2,0x343549);R(ax-2,ay-4,3,1,0x9295ab)
   R(ax-5,ay-2,10,1,0x606e82)
   R(ax-4,ay,6,3,0x3d7b90);R(ax-4,ay,4,1,0xaff4ff)
   R(ax-2,ay+1,2,2,0x255073);dot(ax+3,ay,0xff6543)
   R(ax-6,ay+1,2,3,sk);R(ax-5,ay+2,2,2,sk)
   R(ax+4,ay,3,4,sk);R(ax+3,ay-2,3,2,sk)
   R(ax+3,ay-2,2,1,hi(sk));R(ax+4,ay+3,2,1,dark(sk,.27))
 }
 if(act&&frame===7){
   // Only the still portrait holds a fixed V sign. Wave fingers travel with the wrist.
   if(waveStep<0){
     R(X+11,Y+3,1,4,sk);R(X+14,Y+3,1,4,sk);R(X+11,Y+6,4,3,hi(sk,.13))
   }
 }
 if(act&&(frame===10||frame===11)){
   const sip=frame===11,u=sip?X+5:X+11,v=sip?Y+18:Y+25
   for(let j=0;j<9;j++){
     const off=sip?round(j*.68):0
     R(u-2+off,v+j,5,1,ink)
     R(u-2+off,v+j,4,1,j===0||j===8?ivory:j===3||j===4?0xe0e5c0:0x109bbc)
     if(j===1||j===2)dot(u-1+off,v+j,0x79e7e7)
   }
   R(u-2+(sip?2:0),v+5,4,2,sk)
 }
 if(act&&frame===1){
   patch(X-1,Y+10,13,8,ink);R(X+1,Y+10,9,1,0x8998af)
   disk(X+6,Y+14,3,3,0x5b85a4);disk(X+6,Y+14,2,2,0x1e354f)
   R(X+5,Y+12,2,1,ivory);dot(X+4,Y+13,0xa0e1ed)
   R(X-1,Y+14,2,3,sk);R(X+10,Y+14,2,3,sk)
 }
 if(act&&frame===3){
   patch(X+3,Y+23,6,9,ink);R(X+4,Y+24,4,6,0x83d9ea)
   R(X+4,Y+24,4,2,0x3693aa);R(X+5,Y+27,3,1,ivory)
   dot(X+6,Y+30,ivory);R(X+3,Y+27,2,2,sk)
 }
 const out=p.slice()
 for(let j=1;j<63;j++)for(let i=1;i<63;i++){
   let k=j*64+i
   if(p[k])continue
   // Pick up the adjacent material in the sunlit part of the outline.
   // Each edge is still a solid pixel with no partially covered texels.
   const inside=p[k+64]||p[k+1]||p[k-1]||p[k-64]
   if(inside)out[k]=tint(0x0d080d,inside,p[k+64]?.41:p[k+1]?.28:p[k-1]?.15:.08)
 }
 return out
}
return {pose,count,frames,portrait,posture}
})()

const Vehicles=(()=>{
// Body stations run from the tail to the nose. Keep both the front and
// rear views in world coordinates, so lighting and depth stay consistent.
const {face,line,dark,lit,neon,ink,box,wall}=Pixel
const {sin,cos,PI}=Math
const rubber=0x202035,chrome=0xdbe6ec
// Roofline, belt height, rear and front glazing, roof length and pillars.
const profiles={
  sedan:[39,24,-37,25,-20,9,-4],
  sport:[35,22,-41,23,-20,5,-7],
  hatch:[41,25,-45,27,-33,10,-4],
  suv:[46,28,-46,26,-37,11,-4],
  van:[54,28,-47,32,-43,20,0],
  pickup:[45,28,-14,22,-11,9,1]
}
const models=['suv','sport','sedan','hatch','pickup','van','sedan','suv','hatch','sport','sedan','van']
function car(c,reverse,id){
 const model=models[id]
 const [roof,belt,rear,front,back,top,post]=profiles[model]
 const suv=model==='suv',van=model==='van',truck=model==='pickup',sport=model==='sport'
 const tall=van||truck||suv,sgn=reverse?-1:1,wt=van?17:15
 const nose=belt-(tall?4:6),tail=belt-2,rock=tall?8:6
 const paint=dark(c,.12),shade=dark(c,.32),litEdge=lit(c,.48)
 const P=([x,y,z])=>[x*sgn,y,z],F=(verts,t)=>face(verts.map(P),t)
 const L=(a,b,t,w=1)=>line(P(a),P(b),t,w)
 const panel=(l,r,b,t,y,k)=>F([[l,y,b],[r,y,b],[r,y,t],[l,y,t]],k)
 // Cross-sections give the bumpers a tapered footprint and separate the
 // bright character line, the doors, the lower sill and the bevelled hood.
 const sections=[[-50,15,tail],[-47,20,tail+1],[-40,21,belt],[-24,21,belt],[20,21,belt],[32,21,belt-1],[43,20,nose+2],[49,17,nose],[50,13,nose-1]]
 const section=([x,w,h])=>[[x,w-2,rock],[x,w,rock+2],[x,w,h-7],[x,w,h-3],[x,w-1,h-1],[x,w-4,h],[x,0,h+1]]
 const far=([x,y,z])=>[x,-y,z]
 for(let i=1;i<sections.length;i++){
   const a=section(sections[i-1]),b=section(sections[i])
   const colors=[rubber,shade,paint,c,lit(c,.33),lit(c,.18)]
   for(let j=0;j<colors.length;j++){
     const points=[a[j],b[j],b[j+1],a[j+1]]
     const col=colors[j]
     F(points,i===1||i===8?dark(col,.23):col)
     F(points.map(far),j===5?lit(c,.26):dark(col,.23))
   }
 }
 for(const i of [0,sections.length-1]){
   const end=section(sections[i])
   F([...end,...end.slice().reverse().map(far)],shade)
 }
 // Underside and the far tires seen below the bumper.
 for(const x of [-32,31]){
   for(const y of [-16,19])wheel(x*sgn,y,tall?9:8,false)
 }
 panel(-37,37,5,10,13,rubber)
 for(let s of [-1,1]){
   L([front,s*12,belt+1],[44,s*11,nose+3],litEdge)
   L([front,s*13,belt+1],[44,s*12,nose+3],dark(c,.1))
 }
 // The bed of a pickup sits below its two raised side rails.
 if(truck){
   F([[-46,-17,29],[-13,-17,29],[-13,17,29],[-46,17,29]],rubber)
   for(let y=-13;y<14;y+=5)L([-43,y,29],[-14,y,29],0x494856,2)
   for(const s of [-1,1])L([-46,17*s,30],[-13,17*s,30],litEdge,2)
 }
 // Windows. Interpolate both sill width and roof rake on the sloping panes.
 const glass=0x214363,sky=0x578ba9
 for(const end of [0,1]){
   const lo=end?front:rear,hi=end?top:back
   const pos=(s,t)=>[lo+(hi-lo)*t,s*(19+(wt-19)*t),belt+(roof-belt)*t]
   const band=(a,b,t,u,col)=>F([pos(a,t),pos(b,t),pos(b,u),pos(a,u)],col)
   band(-1,1,0,1,c)
   band(-.94,.94,.02,.98,rubber)
   band(-.86,.86,.12,.91,end?0x325d7b:glass)
   band(-.86,.86,.58,.91,end?sky:0x366681)
   for(let s of [-.54,-.30,.55]){
     const w=s===-.54?.16:.05
     F([pos(s,.13),pos(s+w,.13),pos(s+.23+w,.9),pos(s+.23,.9)],end?0x93c6d8:0x5e91a9)
   }
   if(end)L(pos(-.73,.15),pos(.24,.15),0x253750)
   if(!end&&(suv||van))L(pos(-.54,.2),pos(.15,.24),0x1e2d41,2)
 }
 // Side glass, individual door frames, swept A and C pillars.
 const side=(x,t)=>[x,19.6+(wt-19.6)*t,belt+(roof-belt)*t]
 const pane=(a,b,d,e,t,u,k)=>{
   const A=v=>side(a+(d-a)*v,v),B=v=>side(b+(e-b)*v,v)
   F([A(t),B(t),B(u),A(u)],k)
 }
 pane(rear,front,back,top,0,1,c)
 pane(rear+3,front-2,back+2,top-2,.04,.96,rubber)
 const left=rear+5,lTop=back+4,right=front-4,rTop=top-3
 for(const [a,b,d,e] of [[left,post-2,lTop,post-2],[post+1,right,post+1,rTop]]){
   pane(a,b,d,e,.14,.86,glass)
   pane(a,b,d,e,.58,.86,0x397190)
   pane(a,b,d,e,.77,.86,sky)
   pane(a+1,a+4,d+5,d+8,.16,.83,0x5087a1)
 }
 if(van||suv)L(side(-25,.08),side(-25,.9),rubber,2)
 L(side(back,.98),side(top,.98),litEdge)
 L([rear,20,belt-1],[front,20,belt-1],litEdge)
 for(let x of [post,19,...(truck?[-13]:[-23])]){
   panel(x,x+1,rock+2,belt-1,21.5,shade)
 }
 panel(-19,19,rock+2,rock+4,21.25,tall?ink:shade)
 for(const x of (sport||truck?[post+3]:[post+3,-22])){
   panel(x,x+5,belt-6,belt-4,21.4,dark(c,.56))
   L([x,22,belt-4],[x+4,22,belt-4],chrome)
 }
 // Crown and panoramic glass, or fluted van roof.
 F([[back,-wt,roof],[top,-wt,roof],[top,wt,roof],[back,wt,roof]],lit(c,.29))
 F([[back+3,-wt+2,roof+1],[top-2,-wt+2,roof+1],[top-2,wt-2,roof+1],[back+3,wt-2,roof+1]],lit(c,.18))
 if(suv||sport||id===6){
   F([[back+5,-12,roof+2],[top-2,-12,roof+2],[top-2,12,roof+2],[back+5,12,roof+2]],rubber)
   F([[back+6,-11,roof+2],[top-4,-11,roof+2],[top-4,11,roof+2],[back+6,11,roof+2]],0x30506b)
   L([back+7,10,roof+2],[top-5,-4,roof+2],0x54728a,2)
 }
 if(suv)for(let y of [-14,14]){
   L([back+4,y,roof+2],[top-5,y,roof+2],rubber,2)
   L([back+5,y,roof+3],[top-6,y,roof+3],chrome)
 }
 if(van)for(let y of [-12,-6,0,6,12])L([back+5,y,roof+2],[top-8,y,roof+2],litEdge)
 for(const s of [-1,1]){
   L([front-8,16*s,belt+1],[front-6,24*s,belt+5],ink,2)
   box((front-6)*sgn-3,23*s-2,belt+3,6,4,4,lit(c,.4),paint,reverse?sky:shade)
 }
 // Bumper, license plate recess, lights wrapping around both corners.
 const h=reverse?tail:nose
 const trim=(l,r,z,w,col,x=50.35)=>wall(1,x,-l,z,r-l,w,col)
 trim(-16,16,rock,3,0x28293a)
 trim(-12,12,rock+3,3,rubber)
 if(!reverse){
   trim(-9,9,h-6,5,ink)
   trim(-8,8,h-5,1,0x738493)
   trim(-2,2,h-5,3,chrome)
 }else{
   trim(-12,12,h-5,2,dark(c,.57))
   trim(-2,2,h-3,2,chrome)
 }
 for(let d of [-1,1]){
   // The visible fascia already faces the camera, independent of travel.
   const at=(x,y,z)=>[x,d*y,z]
   const lamp=reverse?0xe52526:0xfdf8cf
   const cover=(lo,hi,z,t,k)=>{
     face([at(51,lo,z),at(49,hi,z),at(49,hi,t),at(51,lo,t)],k)
     if(d>0)face([at(49,hi,z),at(44,20,z+2),at(44,20,t+2),at(49,hi,t)],k)
   }
   cover(8,18,h-7,h,rubber)
   cover(9,18,h-6,h-1,lamp|neon)
   cover(9,18,h-3,h-2,(reverse?0xff9f77:0xffffff)|neon)
   if(!reverse&&d>0)face([at(47,20,h-5),at(44,21,h-4),at(44,21,h),at(47,20,h-1)],neon|0xffb23c)
 }
 trim(-5,5,rock+3,4,0xe3e5dc,51)
 trim(-3,3,rock+4,1,0x607486,51)
 // Separate arches and machined wheel faces.
 for(const x of [-32,31])wheel(x*sgn,21.4,tall?9:8,true,paint)
}
function wheel(x,y,r,near,paint){
 const h=r*1.17
 function oval(rx,ry,delta,c,top=false){
   const p=[]
   for(let k=0;k<(top?13:24);k++)p.push([x+rx*cos(k*PI/12),y+delta,h+ry*sin(k*PI/12)])
   face(p,c)
 }
 if(!near){oval(r,h,0,rubber);return}
 oval(r+2.4,h+2.4,0,dark(paint,.45),true)
 oval(r+1.5,h+1.5,.5,rubber,true)
 oval(r,h,1,0x303143)
 oval(r-1,h-1,1.2,0x1d1e2c)
 oval(r-2.6,h-3,1.6,0xaabac4)
 oval(r-3.6,h-4,1.8,0x465062)
 for(let k=0;k<5;k++){
   let t=2*PI*k/5
   line([x,y+2,h],[x+(r-3)*cos(t),y+2,h+(h-3)*sin(t)],chrome)
 }
 oval(2.1,2.4,2.2,0xc5d0d9)
}
return {car,models}
})()

const Riders=(()=>{
// Four commuters, each seen approaching and receding. Keep color, lamp mask
// and depth on identical grids so the wheels roll behind foreground objects.
const {portrait}=People
const {dark,lit,neon,tau,mix}=Pixel
const {sin,cos,round,floor,ceil,abs,max,min,sqrt,hypot}=Math
const ink=0x130e15,rubber=0x29283b,slate=0x3b475d,steel=0x78879b,silver=0xbeced3,white=0xfff4db
const kits=[
 // frame, jacket, helmet, skin, hair, pants, kit bag
 [0xf04d27,0xffaa25,0xf64435,0xffc491,0x381d1a,0x173456,0x105783],
 [0x42d1bb,0x007564,0xffcd46,0xb36241,0x1e1516,0x241b24,0xe57e42],
 [0x3076e4,0x1259a2,0xffeacc,0xeba570,0x211b24,0x151931,0xff5d43],
 [0xeec079,0xb92441,0x3dbdb1,0xf7cdab,0x72361a,0x21355e,0xbc7540]
]
const W=64,H=88,X=32,Y=72
function draw(kind,rev,index){
 const [paint,coat,helm,skin,hair,pants,pack]=kits[kind]
 const dir=rev?-1:1,cell=new Uint32Array(W*H)
 // The first 16 cells are a complete crank revolution. Ease off the
 // saddle in four steps, look up at the light, then rise to push off.
 const riding=index<16,launch=index>=23
 const rest=riding?0:launch?(27-index)/5:min(1,(index-15)/5)
 const glance=index===21,blink=index===22
 const angle=riding?index*tau/16:(launch?1:-1)*(1-rest)**2*tau/16
 const roll=angle*1.5
 const pos=([x,h,k=0])=>[round(dir*x-k),round((dir*x+k)/2-h)]
 function rect(x,y,w,h,c){
   x=round(x)+X;y=round(y)+Y
   if(x<0||y<0||x+w>W||y+h>H)throw Error('Rider cell overflow')
   for(let j=0;j<h;j++)cell.fill(c,x+(y+j)*W,x+w+(y+j)*W)
 }
 function oval(x,y,rx,ry,c){
   for(let j=-ry;j<=ry;j++){
     const r=floor((rx+.34)*sqrt(1-(j/(ry+.24))**2))
     rect(x-r,y+j,2*r+1,1,c)
   }
 }
 function line(x,y,u,v,r,c){
   const n=max(1,ceil(max(abs(x-u),abs(y-v))))
   for(let j=0;j<=n;j++){
     const a=x+(u-x)*j/n,b=y+(v-y)*j/n
     if(r)oval(a,b,r,r,c)
     else rect(a,b,1,1,c)
   }
 }
 const dot=(p,r,c)=>oval(...pos(p),r,r,c)
 const stroke=(p,q,r,c)=>line(...pos(p),...pos(q),r,c)
 function tube(p,q,r,c){
   const [x,y]=pos(p),[u,v]=pos(q)
   line(x,y,u,v,r,ink)
   line(x,y,u,v,r-1,dark(c,.22))
   if(r>1)line(x-.75,y-.75,u-.75,v-.75,r-2,c)
   if(r>=3)line(x-1,y-1,u-1,v-1,r-3,lit(c,.28))
 }
 function wheel(x){
   const at=(t,r=1)=>[x+9.6*r*cos(t),11+11*r*sin(t)]
   const center=[x,11]
   for(let i=0;i<6;i++)stroke(center,at(tau*i/6-roll,.86),0,i%2?steel:0x97a8b7)
   for(let i=0;i<96;i++){
     const t=i*tau/96
     dot(at(t,.94),1,ink)
   }
   for(let i=0;i<96;i++){
     const t=i*tau/96
     dot(at(t,.80),0,i>43&&i<78?silver:steel)
     if(i>9&&i<39)dot(at(t),0,slate)
   }
   // Twin wheel reflectors repeat every half turn. The tire travels one
   // circumference per revolution at the game's 736-unit block length.
   for(const a of [0,Math.PI]){
     const p=at(a-roll,.71)
     dot(p,1,0xd37922);dot(p,0,0xffdf80)
   }
   dot(center,2,ink);dot(center,1,silver);dot(center,0,slate)
   if(kind===1||kind===3)for(let i=0;i<33;i++){
     const p=at(.55+i*.07,1.06)
     dot(p,0,lit(paint))
   }
 }
 const seat=[-5,26],crank=[0,10],stem=[11,24],fork=[13,18],rear=[-15,11],front=[15,11]
 const hip=[-4+rest*3,28-rest*2]
 const sway=riding?sin(angle)*.72:rest
 const rise=riding?cos(2*angle)*.57:launch?(1-rest)*1.4:0
 const shoulder=[(kind===2?6:kind===3?1:3)-rest*2,42+rise+rest*2+(kind===3?1:kind===2?-1:0),sway]
 const bars=[13,kind===3?33:31]
 function leg(side){
   const near=side>0,lower=near?rest:0
   const cloth=near?pants:dark(pants,.37),k=side*3
   const pedal=[-side*sin(angle)*4.7,10-side*cos(angle)*5,k]
   const ankle=[pedal[0]-1.5+lower*1.5,pedal[1]+2.2-lower*4.75,k+lower*5]
   const h=[...hip,k*.83],dx=ankle[0]-h[0],dh=ankle[1]-h[1],d=hypot(dx,dh)
   // Two equal leg segments share a flexible knee. Keep it forward of
   // the crank and rotate the thigh as the planted foot takes the weight.
   const bend=sqrt(max(0,12.5**2-d*d*.25))/d
   const knee=[h[0]+dx*.5-dh*bend,h[1]+dh*.5+dx*bend,k+lower*2]
   const toe=[ankle[0]+4,ankle[1]-1,ankle[2]]
   stroke(crank,pedal,1,slate);stroke(crank,pedal,0,silver)
   stroke([pedal[0]-2,pedal[1],k],[pedal[0]+2,pedal[1],k],1,rubber)
   tube(h,knee,3,cloth)
   tube(knee,ankle,2,kind===2?skin:cloth)
   stroke([ankle[0],ankle[1]+1,ankle[2]],[ankle[0],ankle[1]+3,ankle[2]],1,near?white:steel)
   tube(ankle,toe,2,kind===1?0x95553a:near?white:silver)
   const [x,y]=pos(ankle)
   rect(x-1,y,2,1,paint)
 }
 function arm(side){
   const near=side>0,shirt=near?coat:dark(coat,.34)
   const p=[shoulder[0],shoulder[1],shoulder[2]+side*5]
   const q=[bars[0],bars[1]+.7,side*7]
   const elbow=[p[0]+(q[0]-p[0])*.33,p[1]+(q[1]-p[1])*.67,side*6]
   tube(p,elbow,3,shirt)
   tube(elbow,q,2,kind===2||kind===0?skin:shirt)
   const [a,b]=pos(elbow)
   rect(a-2,b-2,4,1,kind===2?0xff9870:near?white:silver)
   dot(q,2,rubber);dot(q,1,near?slate:0x393d53)
   dot([q[0]+1,q[1],q[2]],0,near?lit(skin):skin)
 }
 function head(){
   const [x,y]=pos([shoulder[0]+2,shoulder[1]+10,shoulder[2]])
   const R=(a,b,w,h,c)=>rect(x+a,y+b,w,h,c)
   const O=(a,b,w,h,c)=>oval(x+a,y+b,w,h,c)
   // Use the walking portrait at the same scale. The cyclist looks
   // towards the crossing just before setting off, under the fixed helmet.
   const layer=new Uint32Array(32*32)
   const face=(u,v,w,h,c)=>{
     for(let j=v;j<v+h;j++)layer.fill(c,j*32+u,j*32+u+w)
   }
   const heading=rev?(glance?6:5):(glance?0:1)
   portrait({R:face,x:16,y:16,heading,kind:['fringe','crop','part','tail'][kind],
     id:kind,skin,hair,blink,accent:helm,sway:round(sway),tint:mix,beard:kind===1})
   for(let v=1;v<31;v++)for(let u=1;u<31;u++){
     const i=v*32+u
     if(layer[i])R(u-16,v-16,1,1,layer[i])
     else if(layer[i-1]||layer[i+1]||layer[i-32]||layer[i+32])R(u-16,v-16,1,1,ink)
   }
   if(!rev){
     line(x-5,y,x-5,y+4,0,rubber)
     line(x-5,y+4,x-1,y+8,0,rubber)
     R(-5,4,2,1,steel)
     if(glance)line(x+6,y,x+6,y+4,0,rubber)
   }else if(glance)line(x+2,y,x+1,y+6,0,rubber)
   // Vented shell, sunlit crown, visor and a small rear reflector.
   O(0,-6,9,6,ink);O(0,-6,8,5,dark(helm,.28));O(-1,-7,7,4,helm)
   R(-5,-10,7,2,lit(helm,.47));R(-5,-10,3,1,white)
   R(-6,-9,2,2,white);R(-7,-7,1,1,lit(helm,.75))
   R(5,-8,2,1,lit(helm,.32));R(6,-7,2,2,dark(helm,.22))
   if(kind===0||kind===2){
     for(let i of [-4,1]){R(i,-7,3,1,ink);R(i+1,-8,2,1,dark(helm,.48))}
     R(-8,-3,17,1,kind===2?0x2760aa:white)
   }else{
     R(-8,-5,16,2,lit(helm,.6));R(-8,-3,16,1,helm)
     R(-5,-8,2,1,dark(helm,.47));R(-2,-8,2,1,dark(helm,.47))
   }
   R(-7,-2,15,1,rubber);R(-3,-1,4,1,hair);R(3,-1,2,1,hair)
   if(rev){R(2,-4,5,2,white);R(3,-4,3,1,0xe14d3e)}
   else {R(7,-3,4,2,ink);R(7,-3,3,1,helm)}
   if(kind===2&&(!rev||glance)){
     const a=rev?-7:glance?-6:-3
     const end=rev?3:glance?6:5
     for(let i=a;i<=end;i++){
       const j=round((end-i)*(glance?0:.17))
       R(i,j,1,4,ink)
       if(i>a&&i<end)R(i,j+1,1,2,i%4===0?0x86ddef:0x275e81)
     }
   }
 }
 wheel(-15);wheel(15);leg(-1)
 stroke([-15,9],[0,7],0,slate);stroke([-15,13],[0,13],0,silver)
 for(const [p,q] of [[rear,seat],[rear,crank],[crank,seat],[crank,fork],[stem,front],[kind===3?[-2,15]:seat,stem]]){
   tube(p,q,1,paint);stroke(p,q,0,paint)
 }
 tube(seat,[-6,28],1,steel);stroke([-9,27],[-2,27],1,rubber)
 dot(crank,3,ink);dot(crank,2,silver);dot(crank,1,slate)
 if(kind===1){
   tube([-14,11],[-20,24],1,steel)
   stroke([-23,24],[-8,24],1,slate)
   for(let i=-5;i<=5;i++){
     const [x,y]=pos([-16+i,24,4])
     rect(x,y-2,1,12,ink)
     if(abs(i)===5)continue
     rect(x,y-1,1,10,dark(pack))
     rect(x,y-1,1,4,pack);rect(x,y-1,1,1,lit(pack))
     if(abs(i)<3)rect(x,y+2,1,1,white)
     if(abs(i)===3)rect(x,y+2,1,4,rubber)
   }
 }
 stroke(stem,bars,1,slate);stroke(stem,bars,0,silver)
 stroke([...bars,-8],[...bars,8],1,ink)
 stroke([...bars,-5],[...bars,5],0,silver)
 stroke([10,21,2],[13,bars[1],4],0,steel)
 if(kind===3){
   const [x,y]=pos([18,27])
   rect(x-6,y-4,13,9,ink);rect(x-5,y-3,11,7,dark(pack))
   for(let i of [-3,-1,1,3])rect(x+i,y-3,1,6,pack)
   rect(x-6,y-4,13,2,lit(pack,.35))
   for(let i of [-4,-1,2,4]){
     oval(x+i,y-6+abs(i)%2,2,2,0x366049)
     oval(x+i,y-7+abs(i)%2,1,1,i<0?0xff9869:0xffcf61)
   }
 }
 dot([15,26],2,ink);dot([15,26],1,neon|0xffe99d)
 dot([-10,25],1,neon|0xf53641)
 arm(-1)
 tube(hip,shoulder,7,coat)
 const [cx,cy]=pos(shoulder),[hx,hy]=pos(hip)
 // A turned collar sits over the neck seam, with a contrasting
 // shoulder panel, hip pocket and reflective band on the commuter kit.
 line(cx+dir*3,cy-1,hx+dir*3,hy-2,0,lit(coat,.48))
 if(kind===1||kind===3){
   if(rev){
     line(cx-3,cy+1,cx+4,cy+3,1,kind===1?white:0xf2ba59)
     line(cx-3,cy+3,cx+4,cy+5,0,dark(coat,.37))
   }else line(cx+dir*2,cy+1,hx+dir*2,hy-4,1,kind===1?0xffdc72:0xffead9)
   line(cx+dir*2,cy+1,hx+dir*2,hy-4,0,dark(coat,.32))
   rect(hx-3,hy-6,5,1,lit(coat,.39))
 }
 line(hx-5,hy-3,hx+4,hy-2,1,dark(coat,.34))
 leg(1)
 stroke(shoulder,[shoulder[0]+1,shoulder[1]+6,shoulder[2]],3,dark(skin,.24))
 line(cx-3,cy-3,cx+4,cy-1,1,dark(coat,.34))
 line(cx-3,cy-3,cx+4,cy-1,0,kind===1||kind===2?white:lit(coat,.44))
 if(kind===0||kind===2){
   const px=cx-dir*8,py=cy+3-dir*3
   if(kind===2){
     for(let i=-9;i<=9;i++){
       const z=round(abs(i)*.5),x=px+i,y=py-z
       rect(x,y+2*z-12,1,23-2*z,ink)
       if(abs(i)===9)continue
       rect(x,y+2*z-11,1,10-2*z,lit(pack,.35))
       rect(x,y-1,1,11,i<0?pack:dark(pack,.33))
       rect(x,y-1,1,1,lit(pack,.08));rect(x,y+7,1,1,white)
     }
     rect(px-6,py,4,2,white);rect(px-5,py+2,2,2,white)
   }else{
     line(px+dir,py-4,px-dir*2,py+5,6,ink)
     line(px+dir,py-4,px-dir*2,py+5,5,dark(pack,.36))
     line(px+dir-1,py-5,px-dir*2-1,py+4,4,pack)
     rect(px-4,py-7,5,1,lit(pack));rect(px-3,py-2,6,1,rubber)
     rect(px-3-dir*2,py+2,7,3,dark(pack,.42))
     rect(px-2-dir*2,py+3,5,1,white)
   }
   if(!rev)line(cx-5,cy-3,hx,hy-4,1,rubber)
 }
 arm(1)
 head()
 return cell
}
const cache=new Map()
function get(kind,rev,index){
 const key=(2*kind+rev)*27+index
 if(cache.has(key))return cache.get(key)
 const data=draw(kind,rev,index),map=new Uint16Array(data.length)
 for(let i=0;i<data.length;i++){
   const c=data[i]
   if(!c)continue
   const x=i%W,y=floor(i/W)
   map[i]=max(0,round(Y-y+(x-X)/2))|((c>>>24)<<8)
   data[i]=color(c)
 }
 const sprite={data,map,x:X,y:Y,w:W,h:H}
 cache.set(key,sprite)
 return sprite
}
return {get}
})()
const Fleet=(()=>{
const {seed,r,int,pick,clamp,rgb,mix,dark,lit,bulb,neon,cold,wave,ink,wstate,init,plot,proj,dot,poly,face,line,flat,wall,box,ellipse,disk,cyl,shade,sprite,letters,label,tau}=Pixel
const {sin,cos,PI,abs,min,max,floor,round,ceil,sqrt}=Math
const {facade}=Buildings
const reds=0xe43e39, white=0xfff6dd
function tire(x,y,c=0x242337){
 for(let [w,h,k] of [[11,12,c],[7,8,0xa7b6c1],[4,5,0x51627a],[2,2,0xf6f2dd]]){
 for(let i=-w;i<=w;i++){
   let m=round(h*sqrt(1-i*i/(w*w)))
   wall(0,x+i,y,12-m,1,m*2+1,k)
 }}
}
const {car}=Vehicles
function transit(train,reverse,coach=false,livery='dm'){
 let len=train?244:179,a=-len/2,d=train?52:49,b=-d/2,h=train?115:79
 const f=facade(0,a,-b),g=facade(1,-a,-b)
 const isMove=!train&&livery==='move'
 const isRio=!train&&livery==='rio'
 const isNY=!train&&livery==='ny'
 const isParis=!train&&livery==='paris'
 // Yamanote Line (prata + verde-lima), MOVE/BHBUS (turquesa + branco + amarelo), RIO (branco + azul + amarelo), NYC (branco + azul), PARIS (turquesa-verde + branco), DM (grafite + creme + âmbar)
 let red=train?0x80c241:isMove?0x00a3c4:isRio?0x1f62b5:isNY?0x1c5aa6:isParis?0x00a396:0x2b3648
 let subStripe=train?0x4f8a22:isMove?0xffd23f:isRio?0xffcf2e:isNY?0x5092db:isParis?0x26bfa8:0xf5b841
 let base=train?0xcfd8e3:isMove?0xf7f9fc:isRio?0xfaf9f2:isNY?0xf6f8fc:isParis?0xf4f9f7:0xf4ead4
 let busTxt=isMove?'MOVE':isRio?'RIO':isNY?'NYC':isParis?'PARIS':(PLAN.busLabel||'DM')
 let busLn=isMove?'BH':isRio?'06':isNY?'M5':isParis?'72':(PLAN.busLine||'01')
 box(a+4,b+1,5,len-8,d-2,13,ink)
 box(a,b,12,len,d,h-14,base,base,dark(base,.18))
 f.panel(0,13,len,11,red);f.panel(0,14,len,3,subStripe)
 if(train){
  // Faixa verde-lima característica da JR Yamanote Line no topo e na cintura
  f.panel(0,h-16,len,6,red)
  f.panel(0,33,len,5,red)
 }
 for(let k of train?[22,len-27]:[27,len-42])tire(a+k,-b+1)
 let top=train?[39,78]:[32]
 for(let z of top){
   f.panel(0,z,len,26,ink)
   for(let i=4;i<len-14;i+=20){
    f.panel(i,z+3,16,19,pick([0x336382,0x224870,0x24496a])|bulb)
    f.panel(i+2,z+16,10,4,0x6893a8|bulb)
    f.panel(i+12,z+3,1,14,0x43849e)
   }
 }
 for(let i of train?[28,len-56]:reverse?[]:[67,len-29]){
   f.panel(i,14,26,h-21,red)
   f.panel(i+2,19,22,44,ink)
   for(let j of [3,14]){
    f.panel(i+j,20,10,42,dark(red,.09));f.panel(i+j+1,36,8,22,bulb|0x1c4359)
   }
 }
 if(train){
  f.panel(66,47,108,26,0xe8eef5)
  f.panel(68,49,104,22,0x80c241)
  f.text(68,54,104,PLAN.railLabel||'YAMANOTE',2,0x142615)
 }else{
  f.panel(0,24,len,4,subStripe)
  f.panel(reverse?44:90,56,64,18,0x142230)
  f.text(reverse?46:92,59,60,busTxt,2,neon|(isMove?0xffdf5c:0xffc857))
 }
 box(a-1,b,h-3,len+2,d,4,train?0xe2e8f0:isMove?0xf7f9fc:0xf4ead4,red,red)
 for(let i of [27,len-69])box(a+i,b+10,h+1,42,24,6,0xbec3c4,0x8e9398)
 if(train){
  for(let i=0;i<12;i++)flat(a+31+i*3,b+12,2,20,h+7,0x737d8c)
  // Frente/traseira real da JR Yamanote Line — SEM face preta tampando as luzes!
  const P=g.panel
  P(0,12,d,h-14,0xcfd8e3)
  P(0,12,d,4,ink)
  P(2,16,d-4,12,0x253042)
  P(2,28,d-4,7,0x80c241)
  P(2,h-16,d-4,7,0x80c241)
  // Para-brisa frontal/traseiro
  P(4,36,d-8,h-54,0x1a2638)
  P(6,38,d-12,h-58,0x2e587a)
  P(8,h-32,d-16,6,0x6ba6c4)
  P(12,h-24,d-24,6,0x162418)
  if(reverse){
    // Ponta de TRÁS (rev=1, indo para NW): lanternas VERMELHAS brilhantes!
    P(14,h-23,d-28,4,neon|0xff5c4d)
    for(const k of [4,d-13]){
      P(k,18,9,7,ink)
      P(k+1,19,7,5,neon|0xff2f2f)
      P(k+2,20,5,3,neon|0xff8f7a)
    }
  }else{
    // Ponta da FRENTE (rev=0, indo para SE): faróis BRANCOS brilhantes!
    P(14,h-23,d-28,4,neon|0xa2f55d)
    for(const k of [4,d-13]){
      P(k,18,9,7,ink)
      P(k+1,19,7,5,neon|0xfff7cf)
      P(k+2,20,5,3,neon|0xffffff)
    }
  }
 }else{
   g.panel(0,14,d,h-17,red)
   g.panel(3,32,d-6,h-41,0x233047)
   g.panel(6,36,d-12,h-56,0x305273)
   g.panel(9,h-18,d-18,5,neon|0xffb735)
   g.panel(14,19,d-28,3,white)
   for(let k of [4,d-10])g.panel(k,22,7,4,neon|(reverse?0xff2f2f:0xfff6c7))
   const P=g.panel
   P(0,10,d,4,ink)
   P(1,13,d-2,2,0x607180)
   P(16,16,d-32,5,0xe3e5d9)
   P(18,18,d-36,1,0x758091)
   for(const i of [27,len-69]){
     for(let x=0;x<7;x++)flat(a+i+3+5*x,b+13,2,18,h+7,0x798491)
     flat(a+i+3,b+13,35,2,h+7,0xe6e7de)
   }
   if(reverse){
     P(1,27,d-2,h-31,isMove?0xe9f3f7:0xdadccd)
     P(4,29,d-8,22,0x2e495a)
     for(let j=0;j<5;j++)P(6,31+4*j,d-12,2,0x64808a)
     P(5,54,d-10,18,ink)
     P(14,57,d-28,12,0x142839)
     g.text(15,60,19,busLn,1,neon|0xffc45a)
     for(const u of [3,d-8]){
       P(u,15,5,13,ink)
       P(u+1,16,3,4,neon|0xff352e)
       P(u+1,22,3,4,neon|0xff9b3f)
     }
     for(let k=0;k<5;k++)f.panel(len-21,57+k*3,17,1,0x607b86)
   }else{
     P(2,26,d-4,48,0x1d2a40)
     P(4,29,d-8,31,0x386387)
     P(4,51,d-8,9,0x507e9b)
     P(24,29,1,31,ink)
     for(let j of [7,28]){
       line(g.point(j,32,1),g.point(j+10,41,1),ink,2)
       line(g.point(j+5,52,1),g.point(j+8,57,1),0x82adc0)
     }
     g.text(5,64,d-10,busLn,1,neon|0xffc34c)
     for(let i of [4,d-12])P(i,18,8,5,neon|0xfff7cf)
     for(let side of [0,d]){
       const y=side?d+4:-4
       line(g.point(side,59),g.point(y,59,3),ink,2)
       g.slab(y-2,47,4,13,4,ink)
     }
   }
 }
}
function generate(all){
 function save(name,fn){
  const W=370,H=270,X=W/2,Y=185
  init(W,H,-X,-Y);fn()
  let {pic,Z}=wstate,l=W,t=H,w=0,h=0
  for(let i=0;i<pic.length;i++)if(pic[i]){l=min(l,i%W);w=max(w,i%W);t=min(t,floor(i/W));h=max(h,floor(i/W))}
  const width=w-l+1,height=h-t+1
  const data=new Uint32Array(width*height),map=new Uint16Array(data.length)
  for(let y=t;y<=h;y++)for(let x=l;x<=w;x++){
    const i=x+y*W,p=(y-t)*width+x-l
    if(!pic[i])continue
    data[p]=color(!pic[i+1]||!pic[i-1]||!pic[i+W]||!pic[i-W]?0x252940:pic[i])
    map[p]=Z[i]|((pic[i]>>>24)<<8)
  }
  all[name]={x:X-l,y:Y-t,w:width,h:height,data,map}
 }
 const colors=[0xf8f3e5,0xef443e,0x3683d2,0xfcb536,0x227a80,0x504d68,0xf9eede,0xbcced6,0xa5d0c8,0xfe7c42,0x354976,0xe8e3e0]
 for(let rev of [0,1]){
  colors.forEach((c,i)=>save('c'+(i+12*rev),()=>car(c,rev,i)))
  save('b'+rev,()=>transit(false,rev,false,'dm'))
  save('moveBus'+rev,()=>transit(false,rev,false,'move'))
  save('rioBus'+rev,()=>transit(false,rev,false,'rio'))
  save('nyBus'+rev,()=>transit(false,rev,false,'ny'))
  save('parisBus'+rev,()=>transit(false,rev,false,'paris'))
  save('taxi'+rev,()=>{
    car(PLAN.taxiColor??0xffb716,rev,2)
    box(-10,-5,39,20,10,8,0xffcc52,0x212336,ink)
    label(0,-10,5,39,20,'TAXI',1,bulb|white)
  })
  // Táxi do Rio de Janeiro (amarelo + faixa azul lateral)
  save('taxi_rio'+rev,()=>{
    car(0xffcc29,rev,2)
    wall(0,-34,21.8,14,68,4,0x1b5eb8)
    box(-10,-5,39,20,10,8,0xffd84d,0x1b5eb8,ink)
    label(0,-10,5,39,20,'TAXI',1,bulb|white)
  })
  // Táxi de Nova York (amarelo + faixa xadrez preta/amarela + luminoso NYC)
  save('taxi_ny'+rev,()=>{
    car(0xffc928,rev,2)
    for(let sx=-30;sx<=24;sx+=6){
      wall(0,sx,21.8,14,6,3,(Math.floor(sx/6)%2===0)?0x151820:0xffc928)
    }
    box(-10,-5,39,20,10,8,0x181c26,0x181c26,ink)
    label(0,-10,5,39,20,'NYC',1,bulb|0xffea96)
  })
  // Táxi de Belo Horizonte (branco + faixa xadrez preta/amarela)
  save('taxi_bh'+rev,()=>{
    car(0xf5f7fa,rev,2)
    for(let sx=-30;sx<=24;sx+=6){
      wall(0,sx,21.8,14,6,3,(Math.floor(sx/6)%2===0)?0x1c202a:0xffd23f)
    }
    box(-10,-5,39,20,10,8,0xfef2d4,0x212336,ink)
    label(0,-10,5,39,20,'TAXI',1,bulb|0xffb830)
  })
  // Táxi japonês de Tóquio/Shibuya (preto + faixa dourada + coroa no teto)
  save('taxi_jp'+rev,()=>{
    car(0x202633,rev,2)
    wall(0,-34,21.8,13,68,3,0xf5be2e)
    box(-8,-4,39,16,8,7,0xffd654,0x1f2430,ink)
    box(-4,-3,46,8,6,4,neon|0xfff2a8,0xffc53d,0xb87c14)
  })
 }
}
return {generate,transit}
})()

// Wildlife shares the city's simulation clock. A pose never depends on
// whether the camera has visited a patch of water.
const Wildlife=(()=>{
 const {cos,sin,PI,round,floor,max,min,hypot,abs}=Math
 const clamp=t=>max(0,min(1,t)),tau=2*PI
 const smooth=t=>clamp(t)**2*(3-2*clamp(t))
 const cache=new Map()
 // Pixel runs in local coordinates relative to the waterline or wing root.
 function stamp(key,w,h,x,y,draw){
   if(cache.has(key))return cache.get(key)
   const data=new Uint32Array(w*h)
   const span=(u,v,n,c,rows=1)=>{
     const col=(255<<24)|(c>>16)|(c&0xff00)|((c&255)<<16)
     for(let j=v;j<v+rows;j++){
       const p=(y+j)*w+x+u
       data.fill(col,p,p+n)
     }
   }
   draw(span)
   const art={w,h,x,y,data}
   cache.set(key,art)
   return art
 }
 function duck(type,dip=0){
   const chick=type==='young',male=type==='drake'
   const stroke=0x3a363a,cream=0xffefc7
   return stamp(type+dip,40,24,19,21,run=>{
     if(chick){
       run(-7,-5,12,stroke,4);run(-5,-2,9,stroke,3)
       run(-8,-6,4,stroke,2);run(-6,-5,10,0xf3ad37,4)
       run(-6,-5,6,cream);run(-3,-3,4,0x93522d)
       run(0,-10+dip,6,stroke,7);run(1,-11+dip,4,stroke)
       run(1,-10+dip,4,0xffdf68,7);run(0,-8+dip,4,0xffdf68,3)
       run(1,-10+dip,3,0xa56534);run(4,-8+dip,1,stroke)
       run(5,-6+dip,3,0xf28124,2)
       return
     }
     // Displace a small amount of water at the breast. Feet stay submerged.
     run(-13,-7,24,stroke,6);run(-10,-4,20,stroke,5)
     run(-11,-9,20,stroke,4);run(-7,-10,14,stroke)
     run(-16,-10,4,stroke,2);run(-15,-8,5,stroke,3)
     run(-12,-7,22,male?0xccd1be:0xb78047,5)
     run(-10,-4,19,male?0x92968c:0x976542,4)
     run(-10,-8,17,male?0xe7e5c9:0xe1ad66,4)
     run(-8,-9,12,cream);run(-12,-7,14,0x6d5344,3)
     run(-9,-8,12,male?0xacaba0:0x876037,2)
     run(-10,-5,8,0x363d78,2);run(-9,-3,7,cream)
     for(let j=0;j<3;j++)run(-6+j*3,-7+j,2,male?0x767575:0xe1ad66)
     run(4,-9,6,male?0x9b5235:0xdfae69,6)
     const h=-19+dip*2,u=4+dip
     run(5,-12,6,stroke,6);run(6,-11,4,male?0x234940:0xe6bb78,6)
     if(male)run(5,-10+min(dip,2),6,cream)
     run(u+1,h-1,6,stroke);run(u,h,9,stroke,8);run(u+1,h+8,7,stroke)
     run(u+1,h,6,male?0x208375:0xb77b3f,7)
     run(u+1,h+1,7,male?0x175853:0xe5b778,6)
     run(u+2,h,4,male?0x48ac90:0xf6c983)
     if(!male)run(u,h+3,6,0x784732)
     run(u+6,h+2,2,stroke,2);run(u+6,h+2,1,cream)
     run(u+8,h+5,5,stroke,2)
     run(u+8,h+4,4,male?0xffd046:0xff9638,2)
     run(u+12,h+5,1,0xf48e37)
   })
 }
 // Sample one common route at successive delays. A disturbance offsets
 // the current trajectory locally. It decays to zero even after repeated taps.
 function waterfowl(lake,t,events=[]){
   const [a,b,rx,ry]=lake,group=[]
   const period=rx>200?44:34
   function at(i,time){
     const q=(time-[0,1.76,3.14,4.5,12][i])*tau/period
     const inner=i===4?.81:1
     let u=a+rx*inner*cos(q),v=b+ry*inner*sin(q)
     if(i>0&&i<4){
       const offset=(i%2?6:-6)+2*sin(i+time*2)
       u+=offset*cos(q);v+=offset*sin(q)
     }
     let du=0,dv=0
     for(const e of events){
       const f=time-e.t
       if(f<0||f>5)continue
       const dx=u-e.a,dy=v-e.b,d=hypot(dx,dy)
       const push=smooth(f/.95)*smooth((5-f)/3.7)*smooth(1-d/206)
       du+=push*(dx+4*sin(i))*39/max(26,d)
       dv+=push*(dy+4*cos(i))*30/max(26,d)
     }
     const k=min(1,33/max(1,hypot(du,dv)))
     return [u+du*k,v+dv*k]
   }
   for(let i=0;i<5;i++){
     const [u,v]=at(i,t),[x,y]=at(i,t-.12)
     const type=i===0?'hen':i===4?'drake':'young'
     const dip=round((type==='young'?1:3)*clamp((cos(t*1.17+i*2.61)-.87)/.13))
     group.push({a:u,b:v,left:u-x<v-y,dx:u-x-v+y,dy:(u-x+v-y)/2,type,dip})
   }
   return group
 }
 // Two jointed wings and alternating periods of flapping and gliding.
 function gull(t,id){
   const q=t*8.5+id*2.1
   const lift=round((sin(q)*.94+.06)*5*clamp(1.4+sin(t*1.3+id)*1.65))
   const bank=round(2*sin(t*1.87+id*3.7))
   return stamp('g'+lift+'/'+bank,46,34,23,16,run=>{
     const dark=0x374355,mantle=0xb9cfdb,white=0xfff8e4
     for(let side of [-1,1]){
       const length=side<0?20:14
       for(let j=0;j<=length;j++){
         const f=j/length,elbow=min(1,f*2),tip=max(0,f*2-1)
         const y=round(-elbow*5+tip*4-lift*(elbow*.46+tip*1.18)+side*bank*f)
         const width=round(6-4*tip-2*elbow)
         const u=side*j
         run(u,y+1,1,dark,2+width)
         run(u,y,1,f>.79?dark:side<0?white:mantle,width+1)
         if(f<.85)run(u,y,1,white)
       }
     }
     run(-8,2,13,dark,3);run(-7,1,12,white,3)
     run(-7,3,9,mantle,2);run(-9,0,4,white,2)
     run(3,-1,5,dark,5);run(3,-2,4,white,5);run(6,-1,1,dark)
     run(7,1,3,0xe59b34)
   })
 }
 return {duck,gull,waterfowl}
})()

const spillLight=(()=>{
const {min,max,round}=Math,data=Street.data,wstate=Pixel.wstate
let halo
function spill(){
 const {W,H,pic,Z,L,T}=wstate,w=W/8,h=H/8
 let a=new Float32Array(w*h)
 for(let y=0;y<H;y++)for(let x=0,p=y*W;x<W;x++,p++){
   let m=pic[p]>>24
   if(m>0&&m<4)a[(y>>3)*w+(x>>3)]+=m===2?2:1
 }
 for(let j=0;j<4;j++){
   let b=new Float32Array(a.length)
   for(let i=w+1;i<a.length-w-1;i++)b[i]=(a[i-1]+a[i+1]+a[i-w]+a[i+w]+a[i]*2)/6
   a=b
 }
 halo=a
 data.lights=data.lights.filter(([x,y,r,k,z])=>{
  let p=(y-T)*W+x-L
  return Z[p]<=z+(k===1?105:24)
 })
}
return ()=>{spill();const a=halo;halo=null;return a}
})()

const tintWater=(()=>{
// Work on the continuous world before cutting it into streaming tiles. A ray
// from a point at height z meets its reflection 2*(z-waterLevel) rows below.
const {palettes:[day]}=Water
const {sin,cos,round,max,min}=Math
const wet=c=>(c>>>24&7)===4
const mix=(c,d,k)=>(((c>>16&255)*(1-k)+(d>>16&255)*k)<<16)|
 (((c>>8&255)*(1-k)+(d>>8&255)*k)<<8)|((c&255)*(1-k)+(d&255)*k)|0
return ({W,H,L,T,pic,Z,shadow},scene)=>{
 // The directional shadow pass has finished. Reuse its storage for a
 // distance transform in isometric pixels, doubling the vertical cost.
 const dist=shadow
 for(let i=0;i<pic.length;i++){
   if(wet(pic[i])){
     if(shadow[i]>30)pic[i]|=8<<24
     dist[i]=255
   }else dist[i]=Z[i]>8?255:0
 }
 for(let y=1;y<H;y++)for(let j=y*W+1,end=j+W-2;j<end;j++){
   if(dist[j])dist[j]=min(dist[j],dist[j-1]+1,dist[j-W]+2,dist[j-W-1]+2,dist[j-W+1]+2)
 }
 for(let y=H-2;y>=0;y--)for(let j=y*W+W-2,end=y*W;j>end;j--){
   if(dist[j])dist[j]=min(dist[j],dist[j+1]+1,dist[j+W]+2,dist[j+W+1]+2,dist[j+W-1]+2)
 }
 const levels=(d,steps)=>Uint8Array.from({length:d},(_,i)=>steps.find(([limit])=>i<=limit)[1])
 const sea=levels(256,[[3,8],[8,7],[16,6],[28,5],[48,4],[82,3],[137,2],[211,1],[255,0]])
 const lake=levels(256,[[3,16],[8,15],[14,14],[23,13],[43,12],[73,11],[255,10]])
 const bay=levels(256,[[6,25],[16,24],[30,23],[60,22],[94,21],[160,20],[215,19],[255,18]])
 // Keep the tidal salt ponds' distinct mineral colours.
 const salt=new Set([0x75b8a4,0xce8878,0x69b8a2,0xefad7a,0x77c7bb,0xb78b73])
 const urban=!!scene.urban
 const wobble=Int16Array.from({length:W},(_,x)=>round(sin(x*.032)*6+sin(x*.073)*4+sin(x*.113)*2))
 const shift=Int16Array.from({length:H},(_,y)=>round(sin(y*.27)*3+sin(y*.061)*7+sin(y*.99)*1.6))
 // Reproject visible solids into a sliding strip with a small overlap for
 // lateral refraction. This avoids another full-resolution city-sized buffer.
 const span=384,pad=24,cols=span+2*pad
 const mirror=new Uint32Array(cols*H)
 for(let left=0;left<W;left+=span){
   const right=min(W,left+span),u0=max(0,left-pad),u1=min(W,right+pad)
   let hasWater=false
   for(let i=left;!hasWater&&i<pic.length;i+=W)for(let x=i;x<i+right-left;x+=8)if(wet(pic[x])){hasWater=true;break}
   if(!hasWater)continue
   mirror.fill(0)
   for(let y=0;y<H-1;y++){
     for(let x=u0,p=y*W+x;x<u1;x++,p++){
       const z=Z[p]
       if(z<5||wet(pic[p])||z>1280)continue
       const reflected=y+z*2
       if(reflected>=H)continue
       const q=reflected*cols+x-left+pad
       const c=pic[p],kind=c>>>24
       // Only the leading surfaces survive the reflection depth test.
       const k=kind===1||kind===2?28:kind===3?29:kind===5?30:1
       const value=(k<<24)|(c&0xffffff)
       mirror[q]=value
       if(!mirror[q-cols])mirror[q-cols]=value
     }
   }
   for(let y=0;y<H;y++){
     const wy=T+y
     const noise=6*sin(wy*.16)+4*cos(wy*.073)+3*sin(wy*.45)
     for(let x=left,p=y*W+x;x<right;x++,p++){
       const original=pic[p]
       if(!wet(original))continue
       const level=Z[p],wx=L+x,d=dist[p]
       const shadowed=(original>>>24&8)!==0
       // Warped isobaths are narrow at the bank and broader in open water.
       const depth=min(255,max(0,d+round((wobble[x]+noise)*min(2.25,d/25))))
       let id
       if(level>6)id=27
       else if(level===3||level===4)id=shadowed?17:lake[depth]
       else if(urban)id=shadowed?9:sea[depth]
       else if(level<2)id=shadowed?9:bay[depth]
       else if(salt.has(original&0xffffff))id=31
       else if(level===4&&wx>6600)id=shadowed?17:depth<12?16:26
       else id=shadowed?17:lake[depth]
       let c=id===31?original&0xffffff:day[id]
       if(level<=5){
         const offset=round(shift[y]*min(1,.25+d/80))
         const my=y+level*2
         const ref=my<H?mirror[my*cols+x-left+pad+offset]:0
         if(ref){
           const kind=ref>>>24
           const strength=(level===4?.37:urban&&level===0?.57:.51)*(1-min(d,210)/520)
           const reflected=mix(ref,0x143952,.28)
           c=mix(c,reflected,strength)
           if(kind>1)id=kind
           // Coarsen underwater detail to keep the water quieter than land.
           c=(c&0xf8f8f8)|0x030303
         }
       }
       pic[p]=c|((4+(id<<3))<<24)
     }
   }
 }
}

})()


    // --- Cache de sprites de veículos, ciclistas, poses e koi ---
    const sprites = Object.create(null);
    let fleetReady = false;
    let fleetMetrics = { carWidth: 134, busWidth: 230 };
    function ensureFleet() {
      if (fleetReady) return sprites;
      const saved = { ...Pixel.wstate };
      PLAN.busLabel = "DM";
      PLAN.busLine = "01";
      PLAN.railLabel = "YAMANOTE";
      Fleet.generate(sprites);
      // Gera também os vagões do trem elevado JR Yamanote Line (prata + verde-lima, SEM face preta!)
      function saveCustom(name, fn, cw, ch) {
        const W0 = cw || 370, H0 = ch || 270, X0 = W0 >> 1, Y0 = Math.round(H0 * 0.72);
        Pixel.init(W0, H0, -X0, -Y0);
        fn();
        const { pic, Z } = Pixel.wstate;
        let l = W0, t = H0, w = 0, h = 0;
        for (let i = 0; i < pic.length; i++) {
          if (pic[i]) {
            const px = i % W0, py = (i / W0) | 0;
            if (px < l) l = px;
            if (px > w) w = px;
            if (py < t) t = py;
            if (py > h) h = py;
          }
        }
        if (w < l) return;
        const width = w - l + 1, height = h - t + 1;
        const data = new Uint32Array(width * height), map = new Uint16Array(data.length);
        for (let y = t; y <= h; y++) for (let x = l; x <= w; x++) {
          const i = x + y * W0, p = (y - t) * width + x - l;
          if (!pic[i]) continue;
          const border = !pic[i + 1] || !pic[i - 1] || !pic[i + W0] || !pic[i - W0];
          data[p] = color(border ? 0x252940 : pic[i]);
          map[p] = Z[i] | ((pic[i] >>> 24) << 8);
        }
        sprites[name] = { x: X0 - l, y: Y0 - t, w: width, h: height, data, map };
      }
      saveCustom("train0", () => Fleet.transit(true, false, false), 420, 320);
      saveCustom("train1", () => Fleet.transit(true, true, false), 420, 320);
      if (sprites.c2) fleetMetrics.carWidth = sprites.c2.w;
      if (sprites.b0) fleetMetrics.busWidth = sprites.b0.w;
      if (saved.pic) Pixel.init(saved.W, saved.H, saved.L, saved.T);
      fleetReady = true;
      return sprites;
    }

    // Decodificação opcional de FLEET.koi PNG no browser (fallback procedural limpo em Node)
    let koiLoading = false;
    let koiSprite = null;
    function ensureKoi() {
      if (koiSprite) return koiSprite;
      if (koiLoading) return null;
      const b64 = art && art.FLEET && art.FLEET.koi && art.FLEET.koi[2];
      if (!b64 || typeof Image === "undefined" || typeof document === "undefined") {
        // Fallback procedural 16-frame 37x17 koi strip para ambientes sem Image() (Node)
        const fw = 37, fh = 17, n = 16;
        const data = new Uint32Array(fw * n * fh);
        const orange = color(0xff6b2b), cream = color(0xfff1d2), dark = color(0xa6311d);
        for (let f = 0; f < n; f++) {
          const wag = Math.sin(f * Math.PI * 2 / n) * 2.2;
          for (let x = 0; x < 24; x++) {
            const t = x / 23;
            const cy = 8.5 + Math.sin(t * Math.PI * 1.4) * wag * (t > 0.55 ? 1 : 0.25);
            const r = t < 0.25 ? 2 + t * 10 : Math.max(1, (1 - t) * 5.2);
            for (let y = Math.round(cy - r); y <= Math.round(cy + r); y++) {
              if (y < 0 || y >= fh) continue;
              const px = f * fw + 6 + x;
              const col = x % 7 < 3 ? (x < 9 ? cream : orange) : (t > 0.8 ? dark : orange);
              data[y * (fw * n) + px] = col;
            }
          }
        }
        koiSprite = { w: fw * n, h: fh, data };
        return koiSprite;
      }
      koiLoading = true;
      const im = new Image();
      im.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = im.width; c.height = im.height;
          const cx = c.getContext("2d", { willReadFrequently: true });
          cx.drawImage(im, 0, 0);
          const raw = new Uint32Array(cx.getImageData(0, 0, c.width, c.height).data.buffer);
          const fw = 37, fh = 17, data = new Uint32Array(fw * 16 * fh);
          for (let f = 0; f < 16; f++) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
            const sy = Math.min(c.height - 1, Math.round(y * (c.height - 1) / (fh - 1)));
            const sx = Math.min(c.width - 1, f * 57 + Math.round(x * 56 / 36));
            data[y * fw * 16 + f * fw + x] = raw[sy * c.width + sx];
          }
          koiSprite = { w: fw * 16, h: fh, data };
          c.width = c.height = 1;
        } catch { /* fallback no próximo frame */ }
      };
      im.src = "data:image/png;base64," + b64;
      return null;
    }

    const poseCache = new Map();
    function getPose(id, row, frame, wardrobe) {
      id = mod(id, People.count);
      const key = (id * 15 + row) * 12 + frame;
      if (poseCache.has(key)) return poseCache.get(key);
      const data = People.pose(id, row, frame, wardrobe && wardrobe[id]);
      for (let i = 0; i < data.length; i++) if (data[i]) data[i] = color(data[i]);
      if (poseCache.size > 640) poseCache.delete(poseCache.keys().next().value);
      const sp = { data, w: 64, h: 64 };
      poseCache.set(key, sp);
      return sp;
    }

    // --- Helpers de construção de prédios reais e marcos ---
    function resetStreetData(tema) {
      const d = Street.data;
      d.cols = 0; d.rows = 0;
      d.doors = []; d.courts = []; d.blossoms = []; d.stations = {};
      d.noThrough = [-99, -99]; d.locals = []; d.sound = [];
      d.walk = []; d.sit = []; d.water = []; d.lights = [];
      d.signals = []; d.flags = []; d.smoke = []; d.pairs = [];
      d.birds = []; d.roads = {}; d.urban = tema !== "savassi";
      d.glow = []; d.lakes = []; d.wardrobe = {};
      d.sunX = -480;
    }

    function paintProjectBuilding(slot, predio) {
      const { a, b, w, d, slotIdx } = slot;
      const { building, office } = Buildings;
      const { grass, bed, tree, bench } = Street;
      const { sprite, mix } = Pixel;
      const estilo = predio && predio.estilo || (slotIdx % 3 === 0 ? "oficina" : slotIdx % 3 === 1 ? "torre" : "jardim");
      const entregas = Math.max(0, Number(predio && predio.entregas) || 0);
      const floors = Math.min(4, Math.max(1, 1 + Math.floor(entregas / 8) + (estilo === "torre" ? 1 : 0)));
      const label = sanitizeLabel(predio && predio.nome, 9) || (estilo === "torre" ? "TORRE" : estilo === "jardim" ? "JARDIM" : "OFICINA");
      const baseCor = parseHexNum(predio && predio.cor, estilo === "torre" ? 0x3b6e91 : estilo === "jardim" ? 0xe5d4a6 : 0xd57145);

      if (estilo === "torre") {
        office(a, b, w, d, floors, mix(baseCor, 0x208480, 0.45), label, slotIdx % 2);
      } else if (estilo === "jardim") {
        const wallCol = mix(0xf3e0b5, baseCor, 0.22);
        const trimCol = mix(0x2d8a6f, baseCor, 0.25);
        building(a, b, w, d, Math.min(2, floors), wallCol, trimCol, label, 2, "", 1);
        sprite("flowerbox_s", a + 22, b + d + 6, 3);
        sprite("pot_flowers", a + w - 22, b + d + 6, 3);
        if (d > 160) sprite("bush_pink", a - 14, b + d - 28, 3);
      } else {
        // Oficina: parede de tijolo/terracota com variação, telhado cerâmico e toldo
        const wallCol = mix(0xd97349, baseCor, 0.26);
        const trimCol = mix(0xbb423b, baseCor, 0.2);
        building(a, b, w, d, Math.min(2, floors), wallCol, trimCol, label, 1, "", 1);
        sprite("crates", a + 24, b + d + 10, 3);
        sprite("pot_green", a + w - 24, b + d + 8, 3);
        sprite("barrel", a + w + 10, b + d - 22, 3);
      }
      const h = estilo === "torre" ? floors * 65 + 14 : 92 + Math.min(2, floors) * 70 + 18;
      return {
        id: predio ? predio.id : ("slot-" + slotIdx),
        nome: predio ? predio.nome : label,
        estilo,
        cor: predio ? predio.cor : "#eb7957",
        a, b, w, d, h,
        cx: a + w * 0.5,
        cy: b + d * 0.5,
        topZ: h,
      };
    }

    function paintClockTower(x, y) {
      const { box, line, dot, face, cyl, bulb } = Pixel;
      const { facade, glass } = Buildings;
      const { glow } = Street;
      const stone = 0xf3bd76, cream = 0xffefbe, tile = 0x188785, red = 0xb83c32;
      for (const [z, h, e, c] of [[166, 100, 0, stone], [260, 8, 5, cream], [268, 82, 0, red], [344, 7, 5, cream], [351, 8, 8, tile]]) {
        box(x - e, y - e, z, 106 + 2 * e, 106 + 2 * e, h, c);
      }
      const dials = [];
      for (const side of [0, 1]) {
        const f = facade(side, x + 106 * side, y + 106);
        for (let i = 0; i < 3; i++) glass(f, 12 + i * 30, 192, 22, 52, side, 0, true);
        for (const u of [2, 94]) f.slab(u, 176, 10, 170, 3, cream);
        for (let v = -32; v <= 32; v++) {
          const n = Math.round(Math.sqrt(1024 - v * v));
          f.panel(53 - n, 310 + v, 2 * n + 1, 1, 0x254253, 1);
          if (n > 10) f.panel(57 - n, 310 + v, 2 * n - 7, 1, cream | bulb, 2);
        }
        const tip = (r, t) => f.point(53 + Math.sin(t) * r, 310 + Math.cos(t) * r, 3);
        for (let i = 0; i < 12; i++) line(tip(22, i * Math.PI / 6), tip(25, i * Math.PI / 6), 0x543235, 2);
        const centerPt = tip(0, 0);
        dials.push({ side, a: centerPt[0], b: centerPt[1], z: centerPt[2], x: x + 106 * side, y: y + 106 });
        dot(...centerPt, 0xcb322e, 4);
      }
      const cap = [[x - 6, y - 6, 359], [x + 112, y - 6, 359], [x + 112, y + 112, 359], [x - 6, y + 112, 359]];
      const apex = [x + 53, y + 53, 466];
      for (const i of [1, 2]) {
        const p = cap[i], q = cap[i + 1];
        face([p, q, apex], i === 1 ? 0x155462 : tile);
        for (let j = 0; j <= 12; j++) line(p.map((v, k) => v + (q[k] - v) * j / 12), apex, i === 1 ? 0x256471 : 0x49aa91, 2);
      }
      cyl(x + 53, y + 53, 465, 7, 12, 0xffc437);
      dot(x + 53, y + 53, 478, Pixel.neon | 0xffd25e, 4);
      glow(x + 53, y + 106, 310, 96, 0);
      glow(x + 53, y + 53, 476, 56, 0);
      return dials;
    }

    function paintKoiPond(cx, cy, rx, ry) {
      const { disk, cyl, ellipse, plot, pick, wave, dot } = Pixel;
      const { glow } = Street;
      // Borda em pedra clara
      for (let i = 0; i < 36; i++) {
        const t = i * Math.PI * 2 / 36;
        const bx = cx + Math.cos(t) * (rx + 8);
        const by = cy + Math.sin(t) * (ry + 8);
        cyl(bx, by, 2, 12, 8, i % 2 ? 0xe5d4b7 : 0xd5c0a0, 0xb19a7e, 0x806e62, 12);
      }
      // Água real com tag wave para tintWater + Water.paint
      const sx = cx - cy, sy = (cx + cy) * 0.5 - 3;
      ellipse(sx, sy, rx + 2, ry * 0.62, 3, 0x287c96);
      ellipse(sx, sy, rx - 3, ry * 0.56, 3, wave | 0x35aab4);
      // Vitórias-régias discretas
      for (const [dx, dy, r] of [[-rx * 0.42, -ry * 0.14, 9], [rx * 0.36, ry * 0.22, 8], [rx * 0.1, -ry * 0.26, 7]]) {
        disk(cx + dx, cy + dy, 4, r, 0x3f8f4e);
        disk(cx + dx - 1, cy + dy - 1, 4, r - 3, 0x67b560);
        if (r >= 9) dot(cx + dx + 2, cy + dy, 5, 0xffd0d6, 3);
      }
      glow(cx, cy, 12, rx * 0.8, 1);
      Street.data.water.push(["pond", cx, cy, Math.min(rx, ry), "dm"]);
    }

    function paintBusShelter(a, b) {
      const { box, wall, line, flat, label, bulb } = Pixel;
      const { glow } = Street;
      // Piso elevado de embarque
      box(a, b, 2, 124, 42, 5, 0xd8cbb2, 0xa89683, 0x85766e);
      flat(a, b + 36, 124, 6, 7, 0xffb947);
      // Pilares metálicos verde-DM
      for (const dx of [6, 60, 114]) {
        box(a + dx, b + 4, 7, 5, 5, 56, 0x2d6968, 0x1c4b4e, 0x14353c);
      }
      // Painel traseiro de vidro
      wall(0, a + 11, b + 7, 14, 103, 42, 0x5c9eb5);
      // Toldo curvo/plano iluminado
      box(a - 4, b - 2, 62, 132, 48, 6, 0x188785, 0x136367, 0x0e474e);
      flat(a - 4, b + 40, 132, 6, 68, 0xffc54d);
      wall(0, a + 4, b + 46, 59, 116, 3, bulb | 0xffe8a3);
      label(0, a + 8, b + 47, 63, 108, "ESTACAO DM", 2, 0xfff4dc);
      // Totem com mapa de linha
      box(a + 128, b + 16, 2, 8, 8, 66, 0x22384c);
      box(a + 124, b + 12, 68, 16, 16, 18, 0x188785, 0x11585c, 0x0d3d45);
      wall(0, a + 126, b + 28, 72, 12, 10, bulb | 0xffd166);
      glow(a + 62, b + 24, 52, 86, 0);
    }

    function paintCoretoBH(cx, cy) {
      const { cyl, disk, line, box, dot } = Pixel;
      const { glow } = Street;
      const white = 0xfcf2dc, cream = 0xebdbb9, teal = 0x1d8a86, roofDark = 0x145e61, gold = 0xffc54d;
      // Base octogonal / circular escalonada
      cyl(cx, cy, 2, 88, 10, cream, 0xd4be9b, 0xa8927b, 24);
      cyl(cx, cy, 12, 76, 14, white, 0xdccbb0, 0xaa9888, 24);
      // Escadaria frontal
      for (let s = 0; s < 3; s++) {
        box(cx - 18, cy + 72 + s * 8, 2, 36, 10, 18 - s * 6, white, cream, 0xa8927b);
      }
      // 8 colunas + guarda-corpo
      const cols = 8, rad = 62;
      for (let i = 0; i < cols; i++) {
        const t = i * Math.PI * 2 / cols;
        const u = cx + Math.cos(t) * rad, v = cy + Math.sin(t) * rad;
        cyl(u, v, 26, 4.5, 58, white, 0xdcd0bc, 0xa7998f, 10);
        const t2 = (i + 1) * Math.PI * 2 / cols;
        const u2 = cx + Math.cos(t2) * rad, v2 = cy + Math.sin(t2) * rad;
        if (i !== 2) {
          line([u, v, 44], [u2, v2, 44], teal, 3);
          line([u, v, 34], [u2, v2, 34], cream, 2);
        }
      }
      // Cúpula em camadas verde-turquesa
      cyl(cx, cy, 84, 72, 9, white, cream, 0xb1a08c, 24);
      for (let k = 0; k < 10; k++) {
        const r = 74 - k * 6.8;
        cyl(cx, cy, 93 + k * 5, Math.max(4, r), 6, k % 2 ? teal : 0x26a39a, teal, roofDark, 24);
      }
      cyl(cx, cy, 143, 5, 16, gold, 0xdba028, 0x996b18, 12);
      dot(cx, cy, 160, Pixel.bulb | 0xfff0aa, 4);
      disk(cx, cy, 26, 62, 0xe8d5b3);
      glow(cx, cy, 62, 92, 0);
    }

    function paintIgrejinhaPampulha(a, b) {
      const { box, flat, wall, face, line, dot, bulb } = Pixel;
      const { glow } = Street;
      const conc = 0xfaf5eb, concShade = 0xd6cfc2, concDark = 0x9fa1ae;
      const blueA = 0x1e5aa8, blueB = 0x4da6e0, blueC = 0x163d73, cream = 0xfcf7eb;
      // Esplanada de concreto claro na margem da Lagoa da Pampulha
      box(a - 24, b - 20, 2, 260, 175, 8, 0xe9dec8, 0xc3b29b, 0x968579);
      // 4 Abóbadas parabólicas brancas bem marcadas (Oscar Niemeyer)
      const vaults = [[0, 148, 86, 122], [38, 96, 62, 118], [94, 52, 46, 112], [134, 34, 42, 108]];
      for (let vi = 0; vi < vaults.length; vi++) {
        const [ox, vw, vh, vd] = vaults[vi];
        const slices = 14;
        for (let i = 0; i < slices; i++) {
          const t = (i + 0.5) / slices;
          const arch = Math.sin(t * Math.PI);
          const x0 = a + ox + i * (vw / slices);
          const hStep = Math.round(arch * vh) + 18;
          box(x0, b + 12, 10, Math.ceil(vw / slices) + 1, vd, hStep, conc, concShade, concDark);
          if (i === 0 || i === slices - 1) {
            flat(x0, b + 12, 2, vd, 10 + hStep, concShade);
          } else if (i % 4 === 2) {
            flat(x0, b + 12, 2, vd, 10 + hStep, blueB);
          }
        }
      }
      // Grande painel frontal de azulejos azul-e-branco estilo Portinari
      for (let u = 0; u < 144; u += 8) for (let v = 0; v < 56; v += 8) {
        const ux = Math.floor(u / 8), vy = Math.floor(v / 8);
        const checker = (ux + vy) % 2 === 0;
        const motif = (ux % 4 === 1 && vy % 3 === 1) || ((ux + vy * 2) % 5 === 0);
        const col = motif ? cream : (checker ? blueA : ((ux % 3 === 0) ? blueB : blueC));
        wall(0, a + 4 + u, b + 135, 14 + v, 7, 7, col);
      }
      // Fachada de vidro / entrada central sob marquise parabólica branca
      wall(0, a + 48, b + 136, 12, 56, 36, 0x243e59);
      for (let gx = 52; gx < 100; gx += 12) wall(0, a + gx, b + 136, 14, 10, 32, bulb | 0x4b87a8);
      box(a + 38, b + 126, 48, 76, 22, 5, conc, concShade, concDark);
      // Campanário esguio inclinado (característico de Niemeyer!)
      for (let k = 0; k < 16; k++) {
        const z = 10 + k * 9;
        const lean = Math.round(k * 0.65);
        box(a + 186 - lean * 0.35, b + 36, z, 18 + Math.round(k * 0.4), 22, 10, conc, concShade, concDark);
      }
      box(a + 178, b + 32, 154, 28, 30, 6, conc, concShade, concDark);
      // Cruz metálica no topo
      line([a + 192, b + 47, 160], [a + 192, b + 47, 200], 0x2a3848, 3);
      line([a + 180, b + 47, 188], [a + 204, b + 47, 188], 0x2a3848, 3);
      glow(a + 76, b + 138, 32, 96, 0);
      glow(a + 192, b + 47, 160, 56, 0);
    }

    function paintShibuya109(a, b) {
      const { cyl, box, label, dot, bulb, neon } = Pixel;
      const { glow } = Street;
      const silver = 0xe8edf5, slate = 0x5c6980, darkBand = 0x243045, glassCol = 0x3b6791;
      const coral = 0xe84855, white = 0xffffff;
      const cx = a + 84, cy = b + 82;
      // Base comercial cilíndrica ampla
      cyl(cx, cy, 2, 74, 48, silver, 0xd0d8e6, slate, 28);
      cyl(cx, cy, 50, 72, 10, darkBand, 0x1a2233, 0x121826, 28);
      // Torre cilíndrica escalonada icônica com faixas de vidro
      for (let fl = 0; fl < 6; fl++) {
        const z = 60 + fl * 32;
        const rad = 64 - fl * 2;
        cyl(cx, cy, z, rad, 24, fl % 2 ? 0xf2f5fa : silver, glassCol | bulb, 0x264463, 28);
        cyl(cx, cy, z + 24, rad + 2, 8, fl === 5 ? coral : darkBand, 0xdde5f0, 0x3b465c, 28);
      }
      // Coroa cilíndrica luminosa com grande emblema "109"
      cyl(cx, cy, 252, 54, 46, coral, 0xd13847, 0x992431, 28);
      cyl(cx, cy, 298, 57, 8, white, 0xe8edf5, slate, 28);
      // Placa frontal crisp "109"
      box(cx - 28, cy + 44, 256, 56, 12, 34, 0x1a1f2e, 0x1a1f2e, 0x121622);
      label(0, cx - 26, cy + 56, 263, 52, "109", 3, neon | 0xffffff);
      // Luzes de topo (calmas, sem flash)
      dot(cx, cy, 312, neon | 0xffd56e, 4);
      glow(cx, cy + 50, 272, 92, 0);
      glow(cx, cy, 180, 120, 1);
      Street.data.glow.push([cx - cy, (cx + cy) * 0.5 - 220, 88, 130, 0xe84855]);
    }

    function paintHachikoPlaza(a, b) {
      const { box, cyl, disk, wall, line, dot, flat } = Pixel;
      const { glow, bench, tree } = Street;
      // Piso de granito da praça + esplanada limpa (sem prédios cortando o cruzamento!)
      box(a, b, 2, 168, 156, 3, 0xc3cad6, 0x8992a3, 0x677082);
      for (let i = 0; i < 168; i += 24) for (let j = 0; j < 156; j += 24) {
        flat(a + i + 1, b + j + 1, 22, 22, 5, ((i + j) / 24) % 2 ? 0xcfd5e0 : 0xbec6d4);
      }
      // Pedestal do Hachikō
      const hx = a + 84, hy = b + 82;
      box(hx - 24, hy - 22, 5, 48, 44, 12, 0x7e8796, 0x576070, 0x3e4554);
      box(hx - 16, hy - 14, 17, 32, 28, 22, 0x9aa2b0, 0x6b7485, 0x4b5363);
      // Estátua em bronze do Hachikō (silhueta pixel-art sentada com orelhas pontudas!)
      const br = 0x966e46, brL = 0xc99c68, brD = 0x573b24;
      box(hx - 7, hy - 6, 39, 14, 11, 14, brL, br, brD); // torso
      box(hx - 4, hy - 5, 53, 10, 9, 9, brL, br, brD);   // cabeça
      box(hx - 3, hy - 5, 62, 3, 3, 5, brL, br, brD);    // orelha E
      box(hx + 2, hy - 5, 62, 3, 3, 5, brL, br, brD);    // orelha D
      box(hx + 5, hy - 2, 55, 5, 4, 4, brL, br, brD);    // focinho
      box(hx - 11, hy - 2, 42, 5, 4, 8, br, brD, brD);   // cauda enrolada
      // Jardineira e sakura
      box(a + 14, b + 16, 5, 140, 22, 8, 0x8b93a6, 0x5e677a, 0x464e60);
      flat(a + 18, b + 20, 132, 14, 13, 0x5c463c);
      tree(a + 38, b + 26, 2);
      tree(a + 132, b + 26, 2);
      bench(a + 32, b + 122, 0, true, 5);
      bench(a + 128, b + 122, 0, true, 5);
      glow(hx, hy, 56, 78, 0);
    }

    function paintKonbini(a, b, w, d) {
      const { box, wall, flat, label, bulb, neon } = Pixel;
      const { facade } = Buildings;
      const { glow } = Street;
      box(a, b, 2, w, d, 108, 0xeef1f5, 0xe4e8f0, 0xbec6d4);
      // Faixa tripla icônica (verde / laranja / azul calmo)
      for (const s of [0, 1]) {
        const f = facade(s, s ? a + w : a, b + d);
        const len = s ? d : w;
        f.panel(0, 82, len, 10, neon | 0x2ec28b, 2);
        f.panel(0, 74, len, 8, neon | 0xf29044, 2);
        f.panel(0, 68, len, 6, neon | 0x3b8ed9, 2);
        f.panel(0, 60, len, 8, 0x1b2438, 2);
        if (s === 0) {
          label(0, a + 6, b + d + 4, 62, w - 12, "24H", 2, neon | 0xffffff);
        }
        // Vitrines super iluminadas
        for (let x = 10; x < len - 18; x += 28) {
          f.panel(x, 8, Math.min(24, len - x - 8), 46, bulb | 0xeaf6ff, 1);
          f.panel(x + 2, 10, Math.min(20, len - x - 12), 14, 0xd8a86a, 1);
          f.panel(x + 2, 26, Math.min(20, len - x - 12), 10, 0x5ab2c9, 1);
        }
        if (s === 0) {
          Street.data.doors.push({ a: a + Math.round(w * 0.5), b: b + d + 2, s: 0, kind: "shop", name: "KONBINI" });
        }
      }
      flat(a + 8, b + 8, w - 16, d - 16, 110, 0x8992a3);
      Buildings.unit(a + w - 46, b + 18, 110);
      Buildings.unit(a + w - 46, b + 62, 110);
      // Brilhos neon calmos no asfalto (cian/magenta/âmbar)
      glow(a + w * 0.5, b + d + 12, 34, 96, 1);
      Street.data.glow.push([a + w * 0.5 - (b + d), (a + w * 0.5 + b + d) * 0.5, 92, 108, 0x4fe3e3]);
      Street.data.glow.push([a + w - (b + d * 0.5), (a + w + b + d * 0.5) * 0.5, 76, 92, 0xf276b8]);
    }

    function paintScrambleCrosswalk(a, b) {
      const { flat } = Pixel;
      const white = 0xf4f6fb;
      // 2 faixas diagonais em X sobre o cruzamento central (736, 736)
      for (const sgn of [-1, 1]) {
        for (let k = -66; k <= 66; k += 6) {
          const x = a + k;
          const y = b + k * sgn;
          for (let stripe = -20; stripe <= 20; stripe += 10) {
            flat(x - stripe * sgn * 0.65 - 3, y + stripe * 0.65 - 3, 6, 6, 0, white);
          }
        }
      }
      // Caixas de retenção em torno do cruzamento
      for (const d of [-82, 76]) {
        flat(a - 74, b + d, 148, 4, 0, 0xe8edf7);
        flat(a + d, b - 74, 4, 148, 0, 0xe8edf7);
      }
    }

    // --- Marcos autênticos: Rio · Copacabana ---
    function paintPaoDeAcucar(cx, cy) {
      const { cyl, disk, line, dot, box } = Pixel;
      // Pequena restinga/pedestal de granito na água para o costão carioca
      cyl(cx - 105, cy - 20, 1, 78, 8, 0x5c686e, 0x465157, 0x353e42, 20);
      cyl(cx + 52, cy + 8, 1, 96, 8, 0x5c686e, 0x465157, 0x353e42, 22);
      // Morro da Urca (mata atlântica contínua orgânica, sem listras!)
      const rockTop = 0x8b8e91, rockMid = 0x6f7478, rockDark = 0x4c5259;
      const gDark = 0x265938, gMid = 0x347344, gLit = 0x488f52;
      for (let k = 0; k < 12; k++) {
        const t = k / 11;
        const z = 8 + k * 9;
        const rad = Math.max(18, 72 * Math.pow(1 - t * 0.72, 0.78));
        const col = k >= 9 ? gLit : (k >= 5 ? gMid : gDark);
        cyl(cx - 105, cy - 20, z, rad, 11, col, k >= 6 ? gMid : gDark, 0x1d422c, 22);
      }
      disk(cx - 105, cy - 20, 118, 28, gLit);
      // Pão de Açúcar (cúpula parabólica de granito lisa + mata atlântica na encosta inferior!)
      for (let k = 0; k < 21; k++) {
        const t = k / 20;
        const z = 8 + k * 10;
        const rad = Math.max(14, 88 * Math.sqrt(Math.max(0.03, 1 - t * t * 0.90)));
        let topC, leftC, rightC;
        if (k < 6) {
          topC = gMid; leftC = gDark; rightC = 0x1d422c;
        } else if (k < 9) {
          topC = 0x557557; leftC = 0x3e5c45; rightC = rockDark;
        } else {
          topC = k > 16 ? rockTop : rockMid;
          leftC = rockMid;
          rightC = rockDark;
        }
        cyl(cx + 52, cy + 8, z, rad, 12, topC, leftC, rightC, 24);
      }
      disk(cx + 52, cy + 8, 220, 18, rockTop);
      // Torres das estações + cabo aéreo do bondinho
      box(cx - 113, cy - 28, 116, 16, 16, 12, 0xe8e2d5, 0xc2b8a3, 0x8f8678);
      box(cx + 44, cy, 218, 16, 16, 12, 0xe8e2d5, 0xc2b8a3, 0x8f8678);
      const p0 = [cx - 105, cy - 20, 128];
      const p1 = [cx + 52, cy + 8, 230];
      line(p0, p1, 0x1d2330, 2);
      line([p0[0], p0[1] + 5, p0[2] - 4], [p1[0], p1[1] + 5, p1[2] - 4], 0x323b4a, 1);
      dot(cx + 52, cy + 8, 236, Pixel.bulb | 0xffd166, 3);
      return { p0, p1 };
    }

    function paintGuardaSol(a, b, cor1, cor2) {
      const { line, disk, shade } = Pixel;
      shade(a - b + 5, (a + b) * 0.5 + 3, 22, 11, 88);
      line([a, b, 2], [a, b, 34], 0x5c4632, 2);
      disk(a, b, 30, 26, cor1);
      disk(a, b, 33, 18, cor2);
      disk(a, b, 36, 9, cor1);
      disk(a, b, 39, 3, 0xfff5e0);
    }

    function paintQuiosquePraia(a, b, titulo) {
      const { box, flat, label, cyl, bulb } = Pixel;
      const { glow } = Street;
      // Deck de madeira sobre a areia
      box(a, b, 2, 116, 64, 5, 0xc99c68, 0x997046, 0x735032);
      // Balcão branco/azul-turquesa carioca
      box(a + 10, b + 12, 7, 96, 40, 28, 0xf7f4eb, 0xe8e2d5, 0x1b8a99);
      flat(a + 8, b + 50, 100, 8, 35, 0x1b8a99);
      // Pilares de madeira + cobertura de palha/verde-turquesa
      for (const dx of [10, 56, 102]) box(a + dx, b + 14, 35, 4, 4, 34, 0x785336);
      for (const dx of [10, 102]) box(a + dx, b + 46, 35, 4, 4, 34, 0x785336);
      box(a - 2, b + 2, 69, 120, 58, 8, 0xd8a852, 0xb88635, 0x8f6626);
      box(a + 6, b + 8, 77, 104, 46, 6, 0x1b8a99, 0x146c78, 0x0f505c);
      Pixel.wall(0, a + 6, b + 60, 69, 104, 14, 0x12424f);
      const qTxt = titulo || "QUIOSQUE";
      const qScale = Math.max(1, Math.min(2, Math.floor(96 / (qTxt.length * 6))));
      label(0, a + 10, b + 61, qScale === 2 ? 70 : 73, 96, qTxt, qScale, 0xfff8e6);
      // Banquetas e garrafa/coco decorativo
      for (const sx of [24, 48, 72, 92]) cyl(a + sx, b + 60, 7, 5, 14, 0xf2e4c9, 0xc9b48e, 0x947e63, 10);
      glow(a + 58, b + 44, 52, 76, 0);
      if (bulb) glow(a + 58, b + 58, 66, 54, 0);
    }

    // --- Marcos autênticos: Nova York · SoHo ---
    function paintCastIronBuilding(a, b, w, d, floors, wallCol, trimCol, title, hasWaterTower) {
      const { box, wall, line, cyl, flat, label } = Pixel;
      const { facade, glass } = Buildings;
      const h = 76 + floors * 62;
      box(a, b, 2, w, d, h, wallCol, wallCol, Pixel.dark(wallCol, 0.25));
      // Cornija de ferro fundido
      box(a - 4, b - 4, h, w + 8, d + 8, 12, trimCol, Pixel.dark(trimCol, 0.14), Pixel.dark(trimCol, 0.34));
      for (const s of [0, 1]) {
        const f = facade(s, s ? a + w : a, b + d);
        const len = s ? d : w;
        // Térreo comercial com colunas cast-iron
        f.panel(0, 2, len, 58, trimCol, 1);
        for (let x = 10; x < len - 24; x += 42) {
          glass(f, x, 10, 32, 42, s, 0, true);
        }
        // Janelas altas típicas de SoHo
        for (let fl = 0; fl < floors; fl++) {
          const z0 = 76 + fl * 62;
          f.slab(0, z0 - 8, len, 6, 3, Pixel.dark(trimCol, 0.2));
          for (let x = 14; x < len - 26; x += 38) {
            glass(f, x, z0 + 2, 24, 44, s, 0, true);
          }
        }
        if (s === 0 && title) {
          f.panel(8, 52, len - 16, 18, 0x1e222e, 2);
          label(0, a + 10, b + d + 3, 55, w - 20, title, Math.max(1, Math.min(2, Math.floor((w - 24) / (title.length * 6)))), 0xffe8a6);
        }
        // Escada de incêndio externa em ferro grafite/preto desenhada em zigue-zague!
        if (s === 0 && len >= 140) {
          const fx = a + Math.floor(len * 0.22);
          const fw = Math.min(82, len - 68);
          for (let fl = 0; fl < floors; fl++) {
            const z0 = 76 + fl * 62;
            box(fx, b + d, z0, fw, 14, 3, 0x3a4152, 0x2a303d, 0x1c212b);
            line([fx, b + d + 14, z0 + 16], [fx + fw, b + d + 14, z0 + 16], 0x4b5468, 2);
            line([fx, b + d + 14, z0 + 3], [fx, b + d + 14, z0 + 16], 0x3a4152, 2);
            line([fx + fw, b + d + 14, z0 + 3], [fx + fw, b + d + 14, z0 + 16], 0x3a4152, 2);
            if (fl < floors - 1) {
              const pA = fl % 2 === 0 ? [fx + 10, b + d + 12, z0 + 3] : [fx + fw - 10, b + d + 12, z0 + 3];
              const pB = fl % 2 === 0 ? [fx + fw - 10, b + d + 12, z0 + 62] : [fx + 10, b + d + 12, z0 + 62];
              line(pA, pB, 0x3e4659, 2);
              line([pA[0], pA[1] + 2, pA[2] + 5], [pB[0], pB[1] + 2, pB[2] + 5], 0x5d677d, 1);
            } else {
              line([fx + 12, b + d + 12, z0 + 3], [fx + 12, b + d + 12, z0 - 38], 0x3e4659, 2);
            }
          }
        }
      }
      // Telhado com caixa d'água de madeira cilíndrica sobre cavaletes!
      flat(a + 6, b + 6, w - 12, d - 12, h + 12, 0x565c6b);
      if (hasWaterTower && w >= 120 && d >= 120) {
        const tx = a + Math.floor(w * 0.68), ty = b + Math.floor(d * 0.36);
        for (const [dx, dy] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
          line([tx + dx, ty + dy, h + 12], [tx + dx * 0.7, ty + dy * 0.7, h + 46], 0x3b3532, 2);
        }
        cyl(tx, ty, h + 44, 18, 30, 0x8a613c, 0x734f30, 0x4f3520, 14);
        cyl(tx, ty, h + 56, 19, 2, 0x262930, 0x1d2026, 0x15171c, 14);
        cyl(tx, ty, h + 66, 19, 2, 0x262930, 0x1d2026, 0x15171c, 14);
        for (let k = 0; k < 5; k++) {
          cyl(tx, ty, h + 74 + k * 3, Math.max(3, 20 - k * 3.8), 4, 0x5b5d66, 0x44474f, 0x31343c, 14);
        }
      }
    }

    function paintSubwayEntrance(a, b) {
      const { box, line, cyl, wall, label, neon } = Pixel;
      const { glow } = Street;
      const grn = 0x1d5e3a, grnD = 0x123e27, conc = 0xbec2c9;
      // Escada afundada emoldurada por guarda-corpo verde-escuro NYC
      box(a, b, 2, 86, 52, 4, conc, 0x898f9c, 0x626875);
      box(a + 8, b + 8, 2, 70, 36, 4, 0x191d26, 0x191d26, 0x191d26);
      for (let st = 0; st < 4; st++) box(a + 12 + st * 10, b + 10, 4, 8, 32, 3 - st * 0.5, 0x6e7482);
      // Guarda-corpo perimetral verde-escuro
      for (const s of [0, 1]) {
        const y0 = s ? b + 50 : b + 2;
        line([a + 2, y0, 22], [a + 84, y0, 22], grn, 3);
        for (let x = 2; x <= 84; x += 14) line([a + x, y0, 4], [a + x, y0, 22], grnD, 2);
      }
      // Dois postes verdes com globos luminosos verdes icônicos + placa SUBWAY
      for (const px of [a + 4, a + 82]) {
        box(px - 2, b + 48, 4, 5, 5, 60, grn, grnD, 0x0d2b1b);
        cyl(px, b + 50, 62, 7, 10, neon | 0x35e67d, 0x24c766, 0x168f48, 12);
        glow(px, b + 50, 66, 60, 1);
      }
      box(a + 10, b + 46, 54, 66, 6, 16, grnD, 0x0d2b1b, 0x0a1e13);
      wall(0, a + 12, b + 52, 56, 62, 12, grn);
      label(0, a + 14, b + 53, 58, 58, "SUBWAY", 1, neon | 0xffffff);
    }

    // --- Marcos autênticos: Paris · Sena ---
    function paintHaussmannBuilding(a, b, w, d, floors, title, sideTitle) {
      const { box, wall, face, line, label, bulb } = Pixel;
      const { facade, glass } = Buildings;
      const cream = 0xe8dec8, stone = 0xd6cab1, slate = 0x465368, slateD = 0x313c4f, iron = 0x232a36;
      const h = 68 + floors * 54;
      box(a, b, 2, w, d, h, cream, cream, Pixel.dark(cream, 0.16));
      box(a - 3, b - 3, h, w + 6, d + 6, 8, stone, Pixel.dark(stone, 0.1), Pixel.dark(stone, 0.25));
      for (const s of [0, 1]) {
        const f = facade(s, s ? a + w : a, b + d);
        const len = s ? d : w;
        // Térreo comercial elegante (bistrô / café / boulangerie)
        f.panel(0, 2, len, 54, 0x214b3a, 1);
        for (let x = 12; x < len - 22; x += 38) {
          glass(f, x, 8, 28, 38, s, 0, true);
          f.panel(x - 2, 42, 32, 6, s === 0 ? 0x9e3434 : 0x285c47, 1);
        }
        // Sacadas contínuas em ferro forjado preto + janelas francesas
        for (let fl = 0; fl < floors; fl++) {
          const z0 = 68 + fl * 54;
          f.slab(0, z0 - 6, len, 4, 2, stone);
          f.slab(0, z0 + 6, len, 2, 3, iron);
          for (let x = 16; x < len - 24; x += 34) {
            glass(f, x, z0, 20, 38, s, 0, true);
          }
        }
        const t = s === 0 ? title : sideTitle;
        if (t) {
          f.panel(8, 48, len - 16, 16, 0x19382c, 2);
          if (s === 0) label(0, a + 10, b + d + 3, 51, w - 20, t, Math.max(1, Math.min(2, Math.floor((w - 24) / (t.length * 6)))), 0xffebba);
        }
      }
      // Telhado inclinado de ardósia azul-cinza (#465368) com mansardas!
      const zRoof = h + 8;
      box(a + 4, b + 4, zRoof, w - 8, d - 8, 22, slate, slate, slateD);
      box(a + 14, b + 14, zRoof + 22, w - 28, d - 28, 18, slate, slate, slateD);
      for (let x = a + 22; x < a + w - 28; x += 48) {
        box(x, b + d - 12, zRoof + 4, 22, 16, 20, cream, stone, slateD);
        wall(0, x + 4, b + d + 4, zRoof + 8, 14, 12, bulb | 0x3a526e);
      }
      for (const ch of [a + 24, a + w - 36]) {
        box(ch, b + 20, zRoof + 40, 14, 14, 18, stone, cream, Pixel.dark(stone, 0.25));
      }
      void face; void line;
    }

    function paintBouquiniste(a, b, corTampa) {
      const { box, flat, wall } = Pixel;
      // Banca verde-escuro (#214b3a) de livros usados no cais do Rio Sena
      box(a, b, 11, 56, 26, 22, 0x214b3a, 0x18382b, 0x10281e);
      // Tampa aberta inclinada apoiada por hastes
      box(a, b - 2, 33, 56, 6, 22, corTampa || 0x2a5c47, 0x214b3a, 0x143025);
      // Livros coloridos expostos
      const cols = [0xc94f3d, 0xf2e4c9, 0x3b6fa0, 0xe8b948, 0x8a4f6e];
      for (let x = 4; x < 50; x += 7) {
        flat(a + x, b + 4, 5, 16, 33, cols[Math.floor(x / 7) % cols.length]);
      }
      wall(0, a + 4, b + 26, 15, 48, 12, 0x2a5e49);
    }

    function paintMetroParis(a, b) {
      const { box, line, cyl, wall, label, neon } = Pixel;
      const { glow } = Street;
      const grn = 0x2e6e58, grnL = 0x4b947a, amber = 0xffca6b;
      // Entrada Art Nouveau do metrô parisiense (arcos verdes orgânicos + globo âmbar!)
      box(a, b, 2, 88, 48, 4, 0xd5ccb8, 0xa89f8d, 0x7c7568);
      box(a + 8, b + 8, 2, 72, 32, 4, 0x202630, 0x202630, 0x202630);
      for (const px of [a + 4, a + 84]) {
        box(px - 2, b + 44, 4, 5, 5, 62, grn, grnL, 0x1c4537);
        cyl(px, b + 46, 66, 6, 9, neon | amber, 0xf5a638, 0xbd731e, 10);
        glow(px, b + 46, 68, 62, 0);
      }
      // Arco Art Nouveau conectando os postes + placa METRO
      line([a + 4, b + 46, 62], [a + 44, b + 46, 78], grnL, 3);
      line([a + 84, b + 46, 62], [a + 44, b + 46, 78], grnL, 3);
      box(a + 14, b + 42, 50, 60, 6, 16, grn, 0x1f4f3e, 0x16382c);
      wall(0, a + 16, b + 48, 52, 56, 12, 0xf2ebd9);
      label(0, a + 18, b + 49, 54, 52, "METRO", 1, 0x214b3a);
    }

    function paintEiffelTower(cx, cy) {
      const { box, line, cyl, dot, flat, neon } = Pixel;
      const { glow } = Street;
      const br = 0x876342, brL = 0xba8f60, brD = 0x523b27, amb = 0xffc864;
      // Esplanada de jardim Champ de Mars sobre o cais (100% livre da pista!)
      box(cx - 58, cy - 58, 10, 116, 116, 4, 0x588c5c, 0xb8af9c, 0x8c8576);
      flat(cx - 46, cy - 46, 92, 92, 14, 0xd9d0bc);
      // 4 pilares arqueados da base
      const legs = [[-42, -42], [42, -42], [-42, 42], [42, 42]];
      for (const [lx, ly] of legs) {
        box(cx + lx - 9, cy + ly - 9, 14, 18, 18, 14, 0xd1c7b2, 0xa39883, 0x736b5d);
        line([cx + lx, cy + ly, 28], [cx + lx * 0.54, cy + ly * 0.54, 108], br, 5);
        line([cx + lx * 0.84, cy + ly * 0.84, 52], [cx + lx * 0.54, cy + ly * 0.54, 108], brL, 2);
      }
      // Arco clássico inferior da Torre Eiffel + treliças
      for (let i = -32; i <= 32; i += 4) {
        const arcZ = Math.round(62 + (1 - (i * i) / (34 * 34)) * 22);
        dot(cx + i, cy + 36, arcZ, brL, 3);
        dot(cx + 36, cy + i, arcZ, br, 3);
      }
      // 1º andar
      box(cx - 32, cy - 32, 108, 64, 64, 12, brL, br, brD);
      box(cx - 36, cy - 36, 120, 72, 72, 5, 0xe8b96a, brL, br);
      // 2º trecho cônico + treliça em X
      for (const [lx, ly] of legs) {
        line([cx + lx * 0.54, cy + ly * 0.54, 125], [cx + lx * 0.28, cy + ly * 0.28, 214], br, 4);
      }
      for (let z = 132; z <= 202; z += 22) {
        const k = 0.54 - ((z - 125) / 89) * 0.26;
        const w = 42 * k;
        line([cx - w, cy + w, z], [cx + w, cy + w, z + 20], brL, 2);
        line([cx + w, cy + w, z], [cx - w, cy + w, z + 20], brL, 2);
        line([cx + w, cy - w, z], [cx + w, cy + w, z + 20], br, 2);
      }
      // 2º andar
      box(cx - 19, cy - 19, 214, 38, 38, 10, brL, br, brD);
      box(cx - 22, cy - 22, 224, 44, 44, 5, 0xf2c574, brL, br);
      // Agulha superior + topo + farol âmbar quente
      for (const [lx, ly] of legs) {
        line([cx + lx * 0.28, cy + ly * 0.28, 229], [cx + lx * 0.10, cy + ly * 0.10, 352], br, 3);
      }
      for (let z = 238; z <= 338; z += 26) {
        const k = 0.28 - ((z - 229) / 123) * 0.18;
        const w = 42 * k;
        line([cx - w, cy + w, z], [cx + w, cy + w, z + 20], brL, 2);
      }
      box(cx - 9, cy - 9, 352, 18, 18, 14, brL, 0xffd175, br);
      cyl(cx, cy, 366, 6, 16, brL, br, brD, 12);
      line([cx, cy, 382], [cx, cy, 424], 0xe6cfa8, 2);
      dot(cx, cy, 426, neon | amb, 5);
      // Iluminação âmbar acolhedora (especialmente visível ao entardecer/noite!)
      glow(cx, cy, 120, 110, 0);
      glow(cx, cy, 225, 98, 0);
      glow(cx, cy, 360, 88, 0);
      Street.data.glow.push([cx - cy, (cx + cy) * 0.5 - 210, 96, 195, 0xffc460]);
    }

    // --- Construtor dos 6 Distritos HD (funções isoladas por cidade para anti-vazamento linguístico!) ---
    function paintDM(ctxD) {
      const { list, buildingSlots, landmarkSlots, clockDials } = ctxD;
      const { grass, tree, bed, bench, walk, pair } = Street;
      const { flat, sprite, pick } = Pixel;
      const { building } = Buildings;
      const { block } = District;
      PLAN.seed = 237; PLAN.street = "AV DM"; PLAN.avenue = "R CENTRAL";
      PLAN.busLabel = "DM"; PLAN.busLine = "01"; PLAN.pavementStyle = "padrao";
      Street.data.wardrobe = { 5: { role: "camera", coat: 0x265594 }, 23: { hair: "bun", coat: 0xe5723e } };
      Street.data.sunX = -460;
      flat(WORLD_L - 1200, -1800, 5600, 4800, 0, 0x85b76d);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            grass(a + 132, b + 148, 424, 144);
            for (let k = 0; k < 5; k++) tree(a + 160 + k * 84, b + 178, k % 4);
            bed(a + 216, b + 260, 336, 30);
            building(a + 140, b + 318, 240, 256, 1, 0xf3bd76, 0xc54c35, "LAB DM", 1);
            building(a + 388, b + 338, 188, 236, 1, 0xffe4a8, 0x188785, "CAFE DM", 2, "PADARIA");
            const dials = paintClockTower(a + 206, b + 452);
            for (const dl of dials) clockDials.push(dl);
            bench(a + 158, b + 268);
            tree(a + 124, b + 422, 1);
            sprite("crate_apples", a + 166, b + 586, 4);
            sprite("crates", a + 202, b + 588, 4);
            sprite("pot_flowers", a + 410, b + 586, 4);
            sprite("parasol_table", a + 462, b + 590, 4, 0);
            sprite("parasol_table", a + 520, b + 588, 4, 1);
            Street.data.smoke.push([a + 480, b + 430, 178]);
            landmarkSlots.push({ id: "dm-torre", a: a + 259, b: b + 505, z: 465, r: 90 });
            landmarkSlots.push({ id: "dm-cafe", a: a + 478, b: b + 540, z: 95, r: 85 });
          } else if (i === 0 && j === 1) {
            grass(a + 132, b + 132, 472, 468, 2, 0);
            paintKoiPond(a + 368, b + 366, 128, 112);
            ctxD.lakeInfo = { a: a + 368, b: b + 366, rx: 128, ry: 112 };
            for (const [tx, ty, tp] of [
              [172, 188, 0], [278, 168, 2], [492, 176, 1], [552, 260, 0],
              [166, 396, 2], [186, 534, 1], [472, 548, 2], [548, 456, 0],
            ]) tree(a + tx, b + ty, tp);
            bed(a + 188, b + 244, 120, 26);
            bed(a + 440, b + 236, 110, 26);
            bench(a + 280, b + 500, 0, true, 3);
            bench(a + 440, b + 500, 0, true, 3);
            bench(a + 210, b + 340, 1, true, 3);
            walk(a + 150, b + 530, a + 570, b + 530, 3, 2, 12);
            pair(a + 372, b + 528, 2);
            sprite("cart", a + 248, b + 190, 3);
            sprite("pot_flowers", a + 516, b + 536, 3);
            landmarkSlots.push({ id: "dm-lago", a: a + 368, b: b + 366, z: 12, r: 125 });
          } else if (i === 1 && j === 0) {
            grass(a + 150, b + 144, 420, 130, 2, 1);
            for (let k = 0; k < 4; k++) tree(a + 178 + k * 96, b + 178, (k + 1) % 4);
            const pr = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 150, b: b + 284, w: 230, d: 210, slotIdx: 0 }, pr));
            const pr2 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 400, b: b + 300, w: 184, d: 194, slotIdx: 1 }, pr2));
            paintBusShelter(a + 212, b + 536);
            sprite("signpost", a + 184, b + 558, 3);
            sprite("bollard", a + 360, b + 586, 3);
            landmarkSlots.push({ id: "dm-estacao", a: a + 274, b: b + 558, z: 68, r: 85 });
          } else if (i === 1 && j === 1) {
            grass(a + 128, b + 128, 220, 210, 2, 2);
            bed(a + 152, b + 156, 170, 28);
            bench(a + 236, b + 204, 0, true, 3);
            sprite("parasol_table", a + 190, b + 266, 3, 0);
            sprite("parasol_table", a + 276, b + 264, 3, 1);
            tree(a + 154, b + 306, 4);
            const pr3 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 368, b: b + 176, w: 214, d: 204, slotIdx: 2 }, pr3));
            building(a + 152, b + 390, 200, 186, 1, 0xe18a6c, 0x304d74, "LIVROS", 1, "ARTES");
            const pr4 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 372, b: b + 396, w: 204, d: 182, slotIdx: 3 }, pr4));
            sprite("flowerbox_s", a + 172, b + 582, 3);
            sprite("parasol_table", a + 448, b + 590, 3, 2);
          } else {
            const names = pick([["FLORES", "ARTES", "LIVROS"], ["PADARIA", "CAFE DM", "LAB DM"], ["OFICINA", "PRACA DM", "ARTES"]]);
            District.row(a, b, names, (Math.abs(i * 3 + j) % 3));
          }
        });
      }
      const extraSlots = [
        { a: -580, b: 280, w: 210, d: 196, slotIdx: 4 },
        { a: 1620, b: 280, w: 210, d: 196, slotIdx: 5 },
        { a: 148, b: -520, w: 210, d: 196, slotIdx: 6 },
      ];
      for (const es of extraSlots) {
        const p = nextProj();
        if (!p) break;
        buildingSlots.push(paintProjectBuilding(es, p));
      }
      ctxD.heroFocus = { x: -165, y: 470, zoom: 1.0 };
    }

    function paintSavassi(ctxD) {
      const { list, buildingSlots, landmarkSlots } = ctxD;
      const { grass, tree, bed, bench, walk, pair, glow } = Street;
      const { flat, box, wave, sprite, pick } = Pixel;
      const { block, pier } = District;
      PLAN.seed = 419; PLAN.street = "AV GETULIO"; PLAN.avenue = "R PERNAMBUCO";
      PLAN.busLabel = "MOVE"; PLAN.busLine = "BH"; PLAN.pavementStyle = "portuguesa";
      Street.data.sunX = -320;
      flat(WORLD_L - 1200, -1800, 5600, 2880, 0, 0x85b76d);
      flat(WORLD_L - 1200, 1080, 5600, 3600, 0, wave | 0x37adbb);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 0; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            grass(a + 148, b + 148, 440, 436, 2, 1);
            paintCoretoBH(a + 368, b + 368);
            tree(a + 178, b + 186, 4);
            tree(a + 556, b + 186, 4);
            tree(a + 178, b + 542, 4);
            tree(a + 556, b + 542, 4);
            drawTree(a + 240, b + 172, 2, 3, 168, 1.0);
            drawTree(a + 498, b + 172, 2, 0, 166, 1.0);
            drawTree(a + 168, b + 364, 2, 3, 162, 0.96);
            drawTree(a + 564, b + 364, 2, 0, 164, 0.98);
            Street.data.blossoms.push([a + 240 - (b + 172), (a + 240 + b + 172) * 0.5]);
            Street.data.blossoms.push([a + 498 - (b + 172), (a + 498 + b + 172) * 0.5]);
            bed(a + 220, b + 528, 296, 30);
            bench(a + 260, b + 516, 0, true, 3);
            bench(a + 468, b + 516, 0, true, 3);
            pair(a + 368, b + 506, 3);
            walk(a + 150, b + 280, a + 580, b + 280, 2, 2, 12);
            landmarkSlots.push({ id: "savassi-coreto", a: a + 368, b: b + 368, z: 145, r: 98 });
          } else if (i === 1 && j === 0) {
            grass(a + 148, b + 142, 424, 120, 2, 2);
            drawTree(a + 188, b + 182, 2, 3, 164, 0.95);
            drawTree(a + 520, b + 180, 2, 0, 164, 0.95);
            const pr = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 154, b: b + 258, w: 224, d: 204, slotIdx: 0 }, pr));
            const pr2 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 402, b: b + 268, w: 180, d: 196, slotIdx: 1 }, pr2));
            sprite("stall", a + 240, b + 544, 4);
            sprite("crate_apples", a + 188, b + 558, 4);
            sprite("parasol_table", a + 332, b + 560, 4, 1);
            sprite("parasol_table", a + 404, b + 560, 4, 2);
            sprite("pot_flowers", a + 468, b + 556, 4);
            Street.data.smoke.push([a + 240, b + 540, 48]);
            landmarkSlots.push({ id: "savassi-paodequeijo", a: a + 240, b: b + 544, z: 54, r: 78 });
          } else {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 156, b: b + 240, w: 230, d: 220, slotIdx: pIdx + 1 }, pr));
            } else {
              const bhNames = (i === -1 && j === 0)
                ? ["CAFE SAVASSI", "LIVRARIA", "PADARIA"]
                : ["PAO DE QUEIJO", "PADARIA", "CAFE SAVASSI"];
              District.row(a, b, bhNames, Math.abs(i + j) % 3);
            }
          }
        });
      }

      grass(-600, 818, 2800, 142, 1, 1);
      for (let bx = 280; bx <= 1560; bx += 220) {
        if (Math.abs(bx - 1340) < 160) continue;
        bed(bx, 850, 96, 26, true, 1);
        if (bx % 440 === 280) drawTree(bx + 120, 868, 2, 3, 154, 0.92);
      }
      box(-800, 960, 0, 3200, 120, 10, 0xc78b55, 0x945337, 0x613e3d);
      for (let bb = 960; bb < 1079; bb += 7) {
        flat(-800, bb, 3200, 6, 11, pick([0xe9b972, 0xf6cf89, 0xefbd76]));
      }
      const pierA = 990;
      ctxD.pierInfo = { a: pierA, y: 1080 + 205 + 81, length: 205 };
      for (let k = -600; k < 2200; k += 30) {
        if (Math.abs(k - pierA) < 56) continue;
        box(k, 1073, 0, 5, 6, 37, 0xffdf95);
        Pixel.line([k, 1077, 36], [k + 30, 1077, 36], 0x80513a, 3);
      }
      for (let x = 220; x <= 1760; x += 220) {
        if (Math.abs(x - pierA) < 92) continue;
        sprite("street_lamp", x, 1062, 11);
        glow(x, 1062, 68, 86, 2);
        bench(x + 48, 1048, 0, true, 11);
        if (x % 440 === 0) tree(x - 52, 1054, 4);
      }
      walk(520, 995, 1460, 995, 5, 11, 11);
      pier(ctxD.pierInfo.a, ctxD.pierInfo.y, ctxD.pierInfo.length, { boardLabel: "EMBARQUE", exitLabel: "SAIDA" });
      paintIgrejinhaPampulha(1240, 820);
      landmarkSlots.push({ id: "savassi-pampulha", a: pierA + 95, b: 1185, z: 42, r: 165 });
      ctxD.heroFocus = { x: -420, y: 1165, zoom: 1.0 };
    }

    function paintRio(ctxD) {
      const { list, buildingSlots, landmarkSlots } = ctxD;
      const { grass, tree, bench, walk, pair, glow } = Street;
      const { flat, box, wave, sprite } = Pixel;
      const { building } = Buildings;
      const { block, pier } = District;
      PLAN.seed = 521; PLAN.street = "AV ATLANTICA"; PLAN.avenue = "R BARATA";
      PLAN.busLabel = "RIO"; PLAN.busLine = "06"; PLAN.pavementStyle = "copacabana";
      Street.data.sunX = -260;
      // Orla carioca: terra acima de 1080 e mar azul-turquesa vivo em b >= 1080
      flat(WORLD_L - 1200, -1800, 5600, 2880, 0, 0x8bc274);
      flat(WORLD_L - 1200, 1080, 5600, 3600, 0, wave | 0x2eaec2);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 0; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            grass(a + 148, b + 142, 428, 120, 2, 0);
            tree(a + 188, b + 180, 4);
            tree(a + 368, b + 178, 4);
            tree(a + 530, b + 180, 4);
            building(a + 150, b + 280, 224, 240, 2, 0xf7e7c8, 0x1b6eb5, "COPACABANA", 1, "POSTO 6");
            const pr = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 394, b: b + 288, w: 186, d: 228, slotIdx: 0 }, pr));
            bench(a + 230, b + 560, 0, true, 3);
            pair(a + 370, b + 558, 3);
            sprite("parasol_table", a + 448, b + 568, 3, 0);
            sprite("parasol_table", a + 518, b + 568, 3, 1);
          } else if (i === 1 && j === 0) {
            const pr2 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 152, b: b + 250, w: 220, d: 220, slotIdx: 1 }, pr2));
            building(a + 392, b + 250, 188, 220, 2, 0xffefcc, 0x1f8f7a, "CAFE RIO", 2, "PADARIA");
            tree(a + 184, b + 178, 0);
            tree(a + 528, b + 178, 4);
            paintQuiosquePraia(a + 216, b + 506, "ACAI");
            sprite("pot_flowers", a + 412, b + 548, 3);
            landmarkSlots.push({ id: "rio-quiosque", a: a + 274, b: b + 538, z: 72, r: 92 });
          } else {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 156, b: b + 240, w: 230, d: 220, slotIdx: pIdx + 1 }, pr));
            } else {
              const rioNames = (i === -1 && j === 0)
                ? ["COPACABANA", "PADARIA", "ACAI"]
                : ["CAFE RIO", "QUIOSQUE", "POSTO 6"];
              District.row(a, b, rioNames, Math.abs(i + j) % 3);
            }
          }
        });
      }

      // Ciclovia vermelha da Av. Atlântica (b = 856..896) com pictograma de bicicleta branco!
      flat(-800, 856, 3200, 40, 2, 0xb93b32);
      flat(-800, 856, 3200, 3, 2, 0xf7f2e6);
      flat(-800, 893, 3200, 3, 2, 0xf7f2e6);
      for (let bx = -500; bx <= 2000; bx += 220) {
        // Pictograma minimalista branco de bicicleta
        flat(bx, 872, 10, 2, 3, 0xffffff);
        flat(bx - 4, 875, 6, 5, 3, 0xffffff);
        flat(bx + 8, 875, 6, 5, 3, 0xffffff);
        flat(bx + 4, 868, 2, 5, 3, 0xffffff);
      }

      // Calçadão ondulado P&B de Copacabana ao longo da orla (b = 896..964)
      box(-800, 896, 0, 3200, 68, 8, 0xf0ebe0, 0x5f6472, 0x2c323e);
      for (let xi = -800; xi < 2400; xi += 8) for (let yj = 896; yj < 964; yj += 6) {
        const wOff = Math.sin(xi * Math.PI / 48) * 10;
        const band = Math.floor((yj + wOff + 128) / 14) % 2;
        flat(xi, yj, 8, Math.min(6, 964 - yj), 9, band === 0 ? 0xf0ebe0 : 0x2c323e);
      }
      walk(420, 926, 1520, 926, 5, 10, 10);

      // Faixa de areia dourada da praia (b = 964..1080) com guarda-sóis e quiosque!
      flat(-800, 964, 3200, 116, 4, 0xe8cf95);
      for (let xi = -700; xi < 2300; xi += 44) {
        flat(xi, 980 + ((Math.abs(xi) * 7) % 72), 28, 12, 4, 0xdfc07b);
      }
      // Espuma clara na beira da areia
      flat(-800, 1072, 3200, 10, 4, 0xf5f2e6);

      // Guarda-sóis coloridos ao longo da areia
      const parasols = [
        [240, 1018, 0xe0483a, 0xfff5e0], [340, 1032, 0x1b7eb8, 0xfff5e0],
        [450, 1012, 0xffbe2e, 0x1b7eb8], [540, 1034, 0x28a377, 0xfff5e0],
        [780, 1018, 0xe85a7a, 0xfff5e0], [1160, 1024, 0x1b7eb8, 0xffdf5c],
        [1280, 1008, 0xe0483a, 0xfff5e0], [1400, 1026, 0x28a377, 0xffdf5c],
      ];
      for (const [px, py, c1, c2] of parasols) paintGuardaSol(px, py, c1, c2);
      paintQuiosquePraia(610, 976, "QUIOSQUE");

      // Palmeiras e amendoeiras na orla
      for (let x = 220; x <= 1720; x += 240) {
        if (Math.abs(x - 990) < 96) continue;
        sprite("street_lamp", x, 902, 10);
        glow(x, 902, 68, 86, 2);
        tree(x - 42, 956, x % 480 === 220 ? 4 : 0);
      }

      // Píer / Posto 6 (100% PT-BR: POSTO 6 / PRAIA!)
      const pierA = 990;
      ctxD.pierInfo = { a: pierA, y: 1080 + 205 + 81, length: 205 };
      pier(ctxD.pierInfo.a, ctxD.pierInfo.y, ctxD.pierInfo.length, { boardLabel: "POSTO 6", exitLabel: "PRAIA" });
      landmarkSlots.push({ id: "rio-posto6", a: pierA + 65, b: 1185, z: 42, r: 145 });

      // Marco icônico do Pão de Açúcar + Bondinho no costão rochoso à direita do píer (ZERO colisão com a avenida!)
      ctxD.bondinhoTrack = paintPaoDeAcucar(1540, 1150);
      landmarkSlots.push({ id: "rio-paoacucar", a: 1592, b: 1158, z: 180, r: 135 });
      ctxD.heroFocus = { x: -120, y: 920, zoom: 0.62 };
    }

    function paintShibuya(ctxD) {
      const { list, buildingSlots, landmarkSlots, jpSigns } = ctxD;
      const { S, grass, tree, bench } = Street;
      const { flat, box, sprite } = Pixel;
      const { building, office } = Buildings;
      const { block } = District;
      PLAN.seed = 901; PLAN.street = "SHIBUYA"; PLAN.avenue = "HACHIKO";
      PLAN.busLabel = "SH"; PLAN.busLine = "88"; PLAN.railLabel = "YAMANOTE";
      PLAN.pavementStyle = "padrao";
      Street.data.sunX = -520;
      Street.data.taxis = true;
      flat(WORLD_L - 1200, -1800, 5600, 4800, 0, 0x454e66);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 152, b: b + 152, w: 220, d: 212, slotIdx: 0 }, pr));
            } else {
              office(a + 152, b + 152, 220, 212, 4, 0x3b638f, "SHIBUYA", 1);
            }
            office(a + 392, b + 162, 186, 200, 4, 0x355378, "QFRONT", 2);
            ctxD.qfrontScreen = { a: a + 412, b: b + 372, w: 146, z0: 96, z1: 184 };
            jpSigns.push({ text: "渋谷", a: a + 260, b: b + 372, z: 220, col: "#7fefff" });
            jpSigns.push({ text: "駅", a: a + 190, b: b + 566, z: 96, col: "#ffd666" });
            paintHachikoPlaza(a + 156, b + 402);
            drawTree(a + 480, b + 480, 2, 0, 168, 1.0);
            Street.data.blossoms.push([a + 480 - (b + 480), (a + 480 + b + 480) * 0.5]);
            landmarkSlots.push({ id: "shibuya-hachiko", a: a + 240, b: b + 484, z: 66, r: 95 });
          } else if (i === 1 && j === 0) {
            const pr2 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 368, b: b + 166, w: 206, d: 224, slotIdx: 1 }, pr2));
            paintKonbini(a + 156, b + 412, 224, 152);
            jpSigns.push({ text: "24H コンビニ", a: a + 268, b: b + 572, z: 82, col: "#7ff5c8" });
            tree(a + 486, b + 484, 2);
            sprite("crates", a + 178, b + 576, 3);
            sprite("bollard", a + 356, b + 578, 3);
            landmarkSlots.push({ id: "shibuya-konbini", a: a + 268, b: b + 488, z: 92, r: 105 });
          } else if (i === 0 && j === 1) {
            const pr3 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 158, b: b + 164, w: 220, d: 210, slotIdx: 2 }, pr3));
            building(a + 398, b + 186, 180, 188, 2, 0x627394, 0x208480, "RAMEN", 1, "CAFE");
            jpSigns.push({ text: "ラーメン", a: a + 488, b: b + 382, z: 112, col: "#ffcf70" });
            building(a + 168, b + 402, 200, 174, 2, 0x4e6485, 0xc65d36, "SHIBUYA", 0, "CAFE");
            building(a + 388, b + 406, 190, 170, 1, 0x5c6f91, 0x3b6e91, "24H", 0, "");
            jpSigns.push({ text: "カフェ", a: a + 268, b: b + 584, z: 94, col: "#ffb0d6" });
          } else if (i === 1 && j === 1) {
            grass(a + 132, b + 132, 196, 180, 2, 0);
            bench(a + 186, b + 198, 0, true, 3);
            sprite("parasol_table", a + 240, b + 248, 3, 2);
            const pr4 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 368, b: b + 176, w: 212, d: 196, slotIdx: 3 }, pr4));
            paintShibuya109(a + 148, b + 372);
            landmarkSlots.push({ id: "shibuya-109", a: a + 232, b: b + 454, z: 180, r: 95 });
            building(a + 390, b + 402, 188, 172, 2, 0x4a5d80, 0x304d74, "JR", 0, "");
          } else {
            District.row(a, b, ["RAMEN", "CAFE", "24H"], Math.abs(i * 2 + j) % 3);
          }
        });
      }
      paintScrambleCrosswalk(S, S);
      landmarkSlots.push({ id: "shibuya-scramble", a: S, b: S, z: 4, r: 118 });
      for (let x = -400; x <= 1900; x += 260) {
        box(x, 224, 0, 24, 34, 152, 0x8d95a6, 0x626b7d, 0x454d5e);
      }
      box(-460, 212, 152, 2480, 58, 18, 0xa2aab8, 0x6e778a, 0x4f5666);
      flat(-460, 224, 2480, 6, 170, 0x4a5263);
      flat(-460, 252, 2480, 6, 170, 0x4a5263);
      ctxD.heroFocus = { x: 10, y: 635, zoom: 0.74 };
    }

    function paintNY(ctxD) {
      const { list, buildingSlots, landmarkSlots } = ctxD;
      const { grass, tree, bench } = Street;
      const { flat, disk, sprite } = Pixel;
      const { block } = District;
      PLAN.seed = 733; PLAN.street = "BROADWAY"; PLAN.avenue = "SPRING ST";
      PLAN.busLabel = "NYC"; PLAN.busLine = "M5"; PLAN.pavementStyle = "ny";
      Street.data.sunX = -490;
      Street.data.taxis = true;
      flat(WORLD_L - 1200, -1800, 5600, 4800, 0, 0x4f5564);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            paintCastIronBuilding(a + 148, b + 150, 226, 222, 3, 0x9e4b3c, 0x3b3536, "SOHO", true);
            paintCastIronBuilding(a + 392, b + 162, 186, 210, 3, 0xc9bfa9, 0x363d4a, "BROADWAY", true);
            ctxD.broadwayScreen = { a: a + 408, b: b + 378, w: 152, z0: 98, z1: 182 };
            paintSubwayEntrance(a + 178, b + 492);
            sprite("bollard", a + 318, b + 540, 3);
            bench(a + 432, b + 530, 0, true, 3);
            tree(a + 528, b + 516, 1);
            landmarkSlots.push({ id: "ny-subway", a: a + 221, b: b + 518, z: 54, r: 95 });
            landmarkSlots.push({ id: "ny-broadway", a: a + 484, b: b + 378, z: 140, r: 100 });
          } else if (i === 1 && j === 0) {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 152, b: b + 160, w: 224, d: 210, slotIdx: 0 }, pr));
            } else {
              paintCastIronBuilding(a + 152, b + 160, 224, 210, 2, 0x7c3c32, 0x2e2a2d, "DELI", true);
            }
            const pr2 = nextProj();
            if (pr2) {
              buildingSlots.push(paintProjectBuilding({ a: a + 396, b: b + 166, w: 186, d: 204, slotIdx: 1 }, pr2));
            } else {
              paintCastIronBuilding(a + 396, b + 166, 186, 204, 3, 0x9e4b3c, 0x353b45, "COFFEE", false);
            }
            paintCastIronBuilding(a + 160, b + 402, 208, 174, 2, 0xc9bfa9, 0x2d323e, "BOOKS", false);
            paintCastIronBuilding(a + 390, b + 402, 188, 174, 2, 0x7c3c32, 0x2b2d36, "DELI", true);
            landmarkSlots.push({ id: "ny-brownstone", a: a + 264, b: b + 489, z: 120, r: 108 });
          } else if (i === 0 && j === 1) {
            const pr3 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 156, b: b + 164, w: 220, d: 206, slotIdx: 2 }, pr3));
            paintCastIronBuilding(a + 398, b + 168, 182, 202, 3, 0x9e4b3c, 0x2f343f, "COFFEE", true);
            paintCastIronBuilding(a + 162, b + 398, 212, 178, 2, 0xc9bfa9, 0x3a3638, "BOOKS", true);
            paintCastIronBuilding(a + 396, b + 400, 184, 176, 2, 0x7c3c32, 0x292d38, "SOHO", false);
          } else if (i === 1 && j === 1) {
            grass(a + 132, b + 132, 186, 174, 2, 0);
            bench(a + 188, b + 194, 0, true, 3);
            tree(a + 258, b + 240, 0);
            const pr4 = nextProj();
            buildingSlots.push(paintProjectBuilding({ a: a + 368, b: b + 176, w: 210, d: 196, slotIdx: 3 }, pr4));
            paintCastIronBuilding(a + 152, b + 382, 204, 190, 2, 0x7c3c32, 0x2c303c, "BROADWAY", true);
            paintCastIronBuilding(a + 382, b + 390, 196, 184, 2, 0xc9bfa9, 0x353b45, "SUBWAY", false);
          } else {
            District.row(a, b, ["DELI", "COFFEE", "BOOKS"], Math.abs(i * 2 + j) % 3);
          }
        });
      }

      // Bueiros de vapor na avenida (partículas suaves em renderFrame respeitando reduced-motion!)
      const vents = [[540, 742], [930, 738], [738, 540], [740, 920]];
      ctxD.steamVents = [];
      for (const [va, vb] of vents) {
        disk(va, vb, 1, 10, 0x252a36);
        disk(va, vb, 1, 7, 0x4b5364);
        ctxD.steamVents.push([va, vb, 4]);
      }
      ctxD.heroFocus = { x: -20, y: 470, zoom: 0.62 };
    }

    function paintParis(ctxD) {
      const { list, buildingSlots, landmarkSlots } = ctxD;
      const { grass, tree, bench, walk, pair, glow } = Street;
      const { flat, box, wave, sprite } = Pixel;
      const { block, pier } = District;
      PLAN.seed = 612; PLAN.street = "QUAI SEINE"; PLAN.avenue = "R RIVOLI";
      PLAN.busLabel = "PARIS"; PLAN.busLine = "72"; PLAN.pavementStyle = "paris";
      Street.data.sunX = -390;
      // Rio Sena abaixo de b = 1080
      flat(WORLD_L - 1200, -1800, 5600, 2880, 0, 0x7eb072);
      flat(WORLD_L - 1200, 1080, 5600, 3600, 0, wave | 0x2d7d96);

      let pIdx = 0;
      const nextProj = () => pIdx < list.length ? list[pIdx++] : null;
      for (let j = -1; j <= 0; j++) for (let i = -1; i <= 2; i++) {
        block(i, j, (a, b) => {
          if (i === 0 && j === 0) {
            paintHaussmannBuilding(a + 148, b + 150, 224, 228, 3, "BOULANGERIE", "CAFE");
            paintHaussmannBuilding(a + 392, b + 156, 186, 222, 3, "LIBRAIRIE", "BISTRO");
            paintMetroParis(a + 184, b + 492);
            sprite("parasol_table", a + 422, b + 522, 3, 0);
            sprite("parasol_table", a + 486, b + 522, 3, 2);
            sprite("parasol_table", a + 542, b + 520, 3, 1);
            bench(a + 332, b + 536, 0, true, 3);
            tree(a + 154, b + 454, 1);
            landmarkSlots.push({ id: "paris-bistro", a: a + 482, b: b + 492, z: 68, r: 95 });
          } else if (i === 1 && j === 0) {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 152, b: b + 160, w: 224, d: 210, slotIdx: 0 }, pr));
            } else {
              paintHaussmannBuilding(a + 152, b + 160, 224, 210, 3, "BISTRO", "CAFE");
            }
            const pr2 = nextProj();
            if (pr2) {
              buildingSlots.push(paintProjectBuilding({ a: a + 396, b: b + 166, w: 186, d: 204, slotIdx: 1 }, pr2));
            } else {
              paintHaussmannBuilding(a + 396, b + 166, 186, 204, 3, "LIBRAIRIE", "BOULANGERIE");
            }
            grass(a + 152, b + 402, 424, 168, 2, 1);
            tree(a + 208, b + 468, 0);
            tree(a + 518, b + 468, 2);
            bench(a + 362, b + 510, 0, true, 3);
            pair(a + 362, b + 484, 3);
          } else {
            const pr = nextProj();
            if (pr) {
              buildingSlots.push(paintProjectBuilding({ a: a + 156, b: b + 240, w: 230, d: 220, slotIdx: pIdx + 1 }, pr));
            } else {
              const frNames = (i === -1 && j === 0)
                ? ["BOULANGERIE", "CAFE", "LIBRAIRIE"]
                : ["BISTRO", "METRO", "QUAI SEINE"];
              District.row(a, b, frNames, Math.abs(i + j) % 3);
            }
          }
        });
      }

      // Cais de pedra bege-cinza do Rio Sena (QUAI SEINE, b = 954..1080)
      box(-800, 954, 0, 3200, 126, 10, 0xd5ccb8, 0x9e9584, 0x6f685c);
      for (let xx = -800; xx < 2400; xx += 24) {
        flat(xx, 956, 22, 122, 11, xx % 48 === 0 ? 0xdad1bd : 0xcfc6b2);
      }
      // Mureta de pedra baixa ao longo da água
      for (let k = -600; k < 2200; k += 40) {
        if (Math.abs(k - 990) < 60) continue;
        box(k, 1072, 11, 38, 8, 16, 0xd5ccb8, 0xa89f8d, 0x7c7568);
      }
      // Bouquinistes verde-escuro (#214b3a) alinhados ao longo do cais!
      const bqCoords = [440, 520, 600, 680, 760, 1120, 1200];
      for (let idx = 0; idx < bqCoords.length; idx++) {
        paintBouquiniste(bqCoords[idx], 1038, idx % 2 ? 0x295e49 : 0x214b3a);
      }
      landmarkSlots.push({ id: "paris-bouquinistes", a: 600, b: 1044, z: 42, r: 120 });

      // Postes verdes Haussmann com globo âmbar quente
      for (let x = 220; x <= 1760; x += 220) {
        if (Math.abs(x - 990) < 92) continue;
        box(x - 2, 1012, 11, 4, 4, 56, 0x214b3a, 0x18382b, 0x0f241c);
        Pixel.cyl(x, 1014, 67, 6, 8, Pixel.neon | 0xffd278, 0xffb84d, 0xd48e2a, 10);
        glow(x, 1014, 68, 86, 0);
        if (x % 440 === 0) tree(x - 62, 996, 1);
      }
      walk(420, 982, 1480, 982, 5, 11, 11);

      // Píer 100% francês (QUAI SEINE / DEPART) para o Bateau-Mouche!
      const pierA = 990;
      ctxD.pierInfo = { a: pierA, y: 1080 + 205 + 81, length: 205 };
      pier(ctxD.pierInfo.a, ctxD.pierInfo.y, ctxD.pierInfo.length, { boardLabel: "QUAI SEINE", exitLabel: "DEPART" });

      // Torre Eiffel icônica iluminada em âmbar na esplanada do cais (100% livre da pista!)
      paintEiffelTower(1465, 1012);
      landmarkSlots.push({ id: "paris-eiffel", a: 1465, b: 1012, z: 240, r: 145 });
      ctxD.heroFocus = { x: -120, y: 920, zoom: 0.62 };
    }

    function paintDistrict(tema, predios) {
      resetStreetData(tema);
      const ctxD = {
        list: Array.isArray(predios) ? predios : [],
        buildingSlots: [],
        landmarkSlots: [],
        clockDials: [],
        jpSigns: [],
        qfrontScreen: null,
        broadwayScreen: null,
        bondinhoTrack: null,
        steamVents: [],
        heroFocus: { x: 0, y: 690, zoom: 1.0 },
        pierInfo: null,
        lakeInfo: null,
      };
      if (tema === "savassi") paintSavassi(ctxD);
      else if (tema === "rio") paintRio(ctxD);
      else if (tema === "shibuya") paintShibuya(ctxD);
      else if (tema === "ny") paintNY(ctxD);
      else if (tema === "paris") paintParis(ctxD);
      else paintDM(ctxD);

      Street.data.places = ctxD.landmarkSlots.map(l => [l.id, l.id, l.a - l.b, (l.a + l.b) * 0.5 - l.z]);
      return {
        buildingSlots: ctxD.buildingSlots,
        landmarkSlots: ctxD.landmarkSlots,
        clockDials: ctxD.clockDials,
        heroFocus: ctxD.heroFocus,
        pierInfo: ctxD.pierInfo,
        lakeInfo: ctxD.lakeInfo,
        jpSigns: ctxD.jpSigns,
        qfrontScreen: ctxD.qfrontScreen,
        broadwayScreen: ctxD.broadwayScreen,
        bondinhoTrack: ctxD.bondinhoTrack,
        steamVents: ctxD.steamVents,
      };
    }

    // --- Cache de bake estático por (tema, hash dos projetos) ---
    const bakeCache = new Map();
    const SEEDS_POR_TEMA = { dm: 237, savassi: 419, rio: 521, shibuya: 901, ny: 733, paris: 612 };
    function bakeDistrict(tema, predios, opts = {}) {
      const temaId = normalizarTema(tema);
      const key = temaId + ":" + hashPredios(temaId, predios);
      if (!opts.force && bakeCache.has(key)) {
        const hit = bakeCache.get(key);
        return { ...hit, cacheHit: true };
      }
      const t0 = nowMs();
      Pixel.init(WORLD_W, WORLD_H, WORLD_L, WORLD_T);
      Pixel.seed(SEEDS_POR_TEMA[temaId] || 237);
      const info = paintDistrict(temaId, predios);
      const st = Pixel.wstate;
      Pixel.shadeMap();
      const shadowCount = (() => {
        let n = 0;
        const sh = st.shadow;
        for (let i = 0; i < sh.length; i++) if (sh[i] > 0) n++;
        return n;
      })();
      const lightField = spillLight();
      tintWater(st, Street.data);

      const { pic, Z } = st;
      const total = WORLD_W * WORLD_H;
      const data = new Uint32Array(total);
      const zBuf = new Uint16Array(Z);
      const light = new Uint8Array(total);
      const lw8 = WORLD_W >> 3;
      let waveCount = 0;
      for (let y = 0; y < WORLD_H; y++) {
        const row = y * WORLD_W;
        const my = (y >> 3) * lw8;
        const fy = (y & 7) / 8;
        for (let x = 0; x < WORLD_W; x++) {
          const p = row + x;
          const c = pic[p];
          data[p] = color(c);
          const kind = c >>> 24;
          if ((kind & 7) === 4) {
            light[p] = kind;
            waveCount++;
          } else {
            const m = my + (x >> 3);
            const fx = (x & 7) / 8;
            const l0 = lightField[m] || 0;
            const l1 = lightField[m + 1] || l0;
            const l2 = lightField[m + lw8] || l0;
            const l3 = lightField[m + lw8 + 1] || l0;
            const heat = (l0 * (1 - fx) + l1 * fx) * (1 - fy) + (l2 * (1 - fx) + l3 * fx) * fy;
            light[p] = kind | (Math.min(31, Math.round(heat * 0.53)) << 3);
          }
        }
      }
      // Limpa o buffer de trabalho temporário do Pixel
      Pixel.init(1, 1, 0, 0);

      // Pré-indexa spans úmidos por linha (para Water.paint ultra rápido!)
      const wet = Water.chart({ light, z: zBuf }, WORLD_W);

      const entry = {
        key,
        tema: temaId,
        W: WORLD_W,
        H: WORLD_H,
        L: WORLD_L,
        T: WORLD_T,
        data,
        z: zBuf,
        light,
        wet,
        moodBuffers: [data, null, null],
        lights: Street.data.lights.slice(),
        glow: Street.data.glow.slice(),
        signals: Street.data.signals.slice(),
        blossoms: Street.data.blossoms.slice(),
        smoke: Street.data.smoke.slice(),
        walk: Street.data.walk.slice(),
        sit: Street.data.sit.slice(),
        pairs: Street.data.pairs.slice(),
        wardrobe: { ...Street.data.wardrobe },
        water: Street.data.water.slice(),
        sunX: Street.data.sunX || -420,
        buildingSlots: info.buildingSlots,
        landmarkSlots: info.landmarkSlots,
        clockDials: info.clockDials,
        heroFocus: info.heroFocus,
        pierInfo: info.pierInfo,
        lakeInfo: info.lakeInfo,
        jpSigns: info.jpSigns || [],
        qfrontScreen: info.qfrontScreen || null,
        broadwayScreen: info.broadwayScreen || null,
        bondinhoTrack: info.bondinhoTrack || null,
        steamVents: info.steamVents || [],
        bounds: {
          x: WORLD_L,
          y: WORLD_T,
          w: WORLD_W,
          h: WORLD_H,
          cx: WORLD_L + WORLD_W * 0.5,
          cy: WORLD_T + WORLD_H * 0.5,
        },
        stats: {
          pixels: total,
          shadowPixels: shadowCount,
          wavePixels: waveCount,
          peopleCount: People.count,
          propsCount: art ? art.PROPS_COUNT : 0,
          treeSpecies: 5,
        },
        bakeMs: Math.round((nowMs() - t0) * 100) / 100,
        cacheHit: false,
      };
      // Warmup da frota e campos de água no fim do bake para 60 FPS desde o frame 1
      ensureFleet();
      // Mantém até 7 bakes em cache (6 cidades + 1 recente sem thrash!)
      if (bakeCache.size >= 7) bakeCache.delete(bakeCache.keys().next().value);
      bakeCache.set(key, entry);
      return entry;
    }

    function getMoodBuffer(baked, mood) {
      if (mood === 0) return baked.data;
      if (baked.moodBuffers[mood]) return baked.moodBuffers[mood];
      const { W, H, L, T, data, light, z } = baked;
      const out = new Uint32Array(data.length);
      for (let i = 0; i < data.length; i++) {
        const tag = light[i];
        if ((tag & 7) === 4) {
          out[i] = Water.light(data[i], tag >> 3, mood);
          continue;
        }
        let c = shadePixel(data[i], mood, tag & 7);
        if (tag >= 8) {
          const v = (tag >> 3) * (mood === 2 ? 1 : 0.42);
          c = rgba((c & 255) + 2.7 * v, ((c >> 8) & 255) + 1.38 * v, ((c >> 16) & 255) + v * 0.77);
        }
        out[i] = c;
      }
      // Poças de luz quente dos postes / faróis / vitrines
      for (const [lx, ly, r, k, lz] of baked.lights) {
        const X = lx - L, Y = ly - T;
        if (X + r < 0 || Y + r < 0 || X - r >= W || Y - r >= H) continue;
        const s = (k === 2 || k === 3) ? 0.58 : 1;
        const y0 = Math.max(0, Math.floor(Y - r * s));
        const y1 = Math.min(H, Math.ceil(Y + r * s));
        const x0 = Math.max(0, Math.floor(X - r));
        const x1 = Math.min(W, Math.ceil(X + r));
        for (let j = y0; j < y1; j++) {
          const dy2 = ((j - Y) * (j - Y)) / (s * s);
          const row = j * W;
          for (let i = x0; i < x1; i++) {
            const d2 = (dy2 + (i - X) * (i - X)) / (r * r);
            if (d2 >= 1) continue;
            const p = row + i;
            if (z[p] > lz + (k === 1 ? 120 : 19)) continue;
            let f = (1 - Math.sqrt(d2)) ** 2 * (mood === 2 ? 1 : 0.5);
            if (k === 3) f *= 0.32;
            const c = out[p];
            out[p] = rgba((c & 255) + f * (k === 1 ? 28 : 165), ((c >> 8) & 255) + f * (k === 1 ? 155 : 101), ((c >> 16) & 255) + f * (k === 1 ? 186 : 30));
          }
        }
      }
      // Reflexos neon calmos em Shibuya
      for (const [gx, gy, r, len, tint] of baked.glow) {
        const X = gx - L, Y = gy - T;
        if (X + r < 0 || X - r >= W || Y + len < 0 || Y - 140 >= H) continue;
        const cr = (tint >> 16) & 255, cg = (tint >> 8) & 255, cb = tint & 255;
        const gain = mood === 2 ? 0.85 : 0.25;
        const y0 = Math.max(0, Math.floor(Y - 140)), y1 = Math.min(H, Math.ceil(Y + len));
        const x0 = Math.max(0, Math.floor(X - r)), x1 = Math.min(W, Math.ceil(X + r));
        for (let j = y0; j < y1; j++) {
          const d = j - Y, row = j * W;
          for (let i = x0; i < x1; i++) {
            const p = row + i, zz = z[p], h = d + zz;
            if (zz > 140 || h < -50 || h > len) continue;
            const u = i - X;
            const q = 1 - (u * u) / (r * r) - (h < 0 ? (h * h) / 2500 : (h * h) / (len * len));
            if (q <= 0) continue;
            const f = gain * 0.2 * q * q;
            const c = out[p];
            out[p] = rgba((c & 255) + f * cr, ((c >> 8) & 255) + f * cg, ((c >> 16) & 255) + f * cb);
          }
        }
      }
      baked.moodBuffers[mood] = out;
      return out;
    }

    // --- Offscreen canvas reutilizável para drawImage com imageSmoothingEnabled=false ---
    let offCanvas = null;
    let offCtx = null;
    let offImg = null;
    let workBg = null;
    let workPx = null;
    let workDepth = null;
    let workHeight = null;
    let workMask = null;
    let workW = 0, workH = 0;

    function ensureFrameBuffers(w, h) {
      if (workW !== w || workH !== h || !workPx) {
        workW = w; workH = h;
        const len = w * h;
        workBg = new Uint32Array(len);
        workPx = new Uint32Array(len);
        workDepth = new Uint16Array(len);
        workHeight = new Uint16Array(len);
        workMask = new Uint8Array(len);
        offImg = null;
      }
      if (typeof document !== "undefined" && (!offCanvas || offCanvas.width !== w || offCanvas.height !== h)) {
        try {
          if (!offCanvas) offCanvas = document.createElement("canvas");
          offCanvas.width = w; offCanvas.height = h;
          offCtx = offCanvas.getContext("2d", { alpha: false });
          offImg = offCtx && typeof offCtx.createImageData === "function" ? offCtx.createImageData(w, h) : null;
        } catch {
          offCanvas = null; offCtx = null; offImg = null;
        }
      }
    }

    // --- Simulação cinética física determinística (dt=0.05s, zero teleporte, zero colisão em X!) ---
    const SIM_DT = 0.05;
    const BOX_LO = 615;
    const BOX_HI = 857;
    const FRONT_STOP_POS = 608; // < BOX_LO (615)
    const FRONT_STOP_NEG = 864; // > BOX_HI (857)
    const HALF_LEN = { car: 52, taxi: 52, van: 52, bus: 92, moveBus: 92, rioBus: 92, nyBus: 92, parisBus: 92, bike: 21 };
    const isBusKind = (k) => k === "bus" || k === "moveBus" || k === "rioBus" || k === "nyBus" || k === "parisBus";
    const simCaches = new Map();

    function criarEstadoInicialSim(temaId, comRota) {
      const lt = leftTrafficPorTema(temaId);
      const temOrlaSul = temaId === "savassi" || temaId === "rio" || temaId === "paris";
      const taxiPrefixMap = {
        dm: "taxi",
        savassi: "taxi_bh",
        rio: "taxi_rio",
        shibuya: "taxi_jp",
        ny: "taxi_ny",
        paris: "taxi",
      };
      const taxiPrefix = taxiPrefixMap[temaId] || "taxi";
      const pickCarSp = (rev, idx, isTaxi) => isTaxi ? (taxiPrefix + rev) : ("c" + (mod(idx, 12) + rev * 12));

      const lanes = {};
      function addLane(dir, kind, startCoord, endCoord, entities) {
        const meta = faixaPorDirecao(dir, lt, kind);
        const isPos = meta.da > 0 || meta.db > 0;
        const startS = isPos ? startCoord : -startCoord;
        const endS = isPos ? endCoord : -endCoord;
        const stopFrontS = isPos ? FRONT_STOP_POS : -FRONT_STOP_NEG;
        const boxLoS = isPos ? BOX_LO : -BOX_HI;
        const boxHiS = isPos ? BOX_HI : -BOX_LO;
        const axisGroup = (dir === "SE" || dir === "NW") ? "A" : "B";
        lanes[meta.laneKey] = {
          meta, isPos, startS, endS, stopFrontS, boxLoS, boxHiS, axisGroup,
          actors: entities.map(e => ({
            ...e,
            s: isPos ? e.initCoord : -e.initCoord,
            vel: e.cruise,
            braking: false,
            active: true,
            stopTimer: 0,
            hasStopped: false,
            halfLen: HALF_LEN[e.tipo] || 52,
            isBus: isBusKind(e.tipo),
            isBike: e.tipo === "bike",
          })),
        };
      }

      // Eixo A — SE (+a): ônibus temático + van (se rota ativa) + carros/táxis
      const seActors = [];
      if (temaId === "dm") {
        seActors.push({ id: "bus:dm1", tipo: "bus", spriteKey: "b0", initCoord: 520, cruise: 82, stopAt: 1000, stopDur: 3.0, z: 1 });
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 220, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "car", spriteKey: pickCarSp(0, 2, false), initCoord: -80, cruise: 94, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "taxi", spriteKey: pickCarSp(0, 3, true), initCoord: -320, cruise: 92, z: 1 });
      } else if (temaId === "savassi") {
        seActors.push({ id: "bus:move1", tipo: "moveBus", spriteKey: "moveBus0", initCoord: 480, cruise: 82, stopAt: 975, stopDur: 3.0, z: 1 });
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 180, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "taxi", spriteKey: pickCarSp(0, 2, true), initCoord: -110, cruise: 94, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "car", spriteKey: pickCarSp(0, 4, false), initCoord: -360, cruise: 92, z: 1 });
      } else if (temaId === "rio") {
        seActors.push({ id: "bus:rio1", tipo: "rioBus", spriteKey: "rioBus0", initCoord: 480, cruise: 82, stopAt: 975, stopDur: 3.0, z: 1 });
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 180, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "taxi", spriteKey: pickCarSp(0, 2, true), initCoord: -110, cruise: 94, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "car", spriteKey: pickCarSp(0, 5, false), initCoord: -360, cruise: 92, z: 1 });
      } else if (temaId === "ny") {
        seActors.push({ id: "bus:ny1", tipo: "nyBus", spriteKey: "nyBus0", initCoord: 490, cruise: 82, stopAt: 975, stopDur: 3.0, z: 1 });
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 190, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "taxi", spriteKey: pickCarSp(0, 2, true), initCoord: -100, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "taxi", spriteKey: pickCarSp(0, 3, true), initCoord: -350, cruise: 94, z: 1 });
      } else if (temaId === "paris") {
        seActors.push({ id: "bus:paris1", tipo: "parisBus", spriteKey: "parisBus0", initCoord: 480, cruise: 82, stopAt: 975, stopDur: 3.0, z: 1 });
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 180, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "car", spriteKey: pickCarSp(0, 7, false), initCoord: -110, cruise: 94, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "taxi", spriteKey: pickCarSp(0, 4, true), initCoord: -360, cruise: 92, z: 1 });
      } else {
        if (comRota) seActors.push({ id: "van:entrega", tipo: "van", spriteKey: "c5", initCoord: 490, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:0", tipo: "car", spriteKey: pickCarSp(0, 2, false), initCoord: 240, cruise: 96, z: 1 });
        seActors.push({ id: "car:SE:1", tipo: "taxi", spriteKey: pickCarSp(0, 3, true), initCoord: -10, cruise: 94, z: 1 });
        seActors.push({ id: "car:SE:2", tipo: "car", spriteKey: pickCarSp(0, 4, false), initCoord: -260, cruise: 94, z: 1 });
      }
      addLane("SE", "car", -260, 1860, seActors);

      // Eixo A — NW (-a): começa limpo em movimento para SE/NW
      addLane("NW", "car", 1860, -260, [
        { id: "car:NW:0", tipo: "taxi", spriteKey: pickCarSp(1, 4, true), initCoord: 960, cruise: 94, z: 1 },
        { id: "car:NW:1", tipo: "car", spriteKey: pickCarSp(1, 5, false), initCoord: 1230, cruise: 92, z: 1 },
        { id: "car:NW:2", tipo: "car", spriteKey: pickCarSp(1, 6, false), initCoord: 1500, cruise: 90, z: 1 },
      ]);

      // Eixo B — SW (+b) e NE (-b): começam ESTRITAMENTE fora da caixa [615..857]!
      // Em cidades com orla/água sul (savassi, rio, paris), SW/NE param ao norte da orla (b <= 940 < 950!).
      if (temOrlaSul) {
        addLane("SW", "car", -240, 900, [
          { id: "car:SW:0", tipo: "car", spriteKey: pickCarSp(0, 6, false), initCoord: 450, cruise: 94, z: 1 },
          { id: "car:SW:1", tipo: "taxi", spriteKey: pickCarSp(0, 7, true), initCoord: 180, cruise: 92, z: 1 },
        ]);
        addLane("NE", "car", 940, -240, [
          { id: "car:NE:0", tipo: "taxi", spriteKey: pickCarSp(1, 8, true), initCoord: 920, cruise: 94, z: 1 },
          { id: "car:NE:1", tipo: "car", spriteKey: pickCarSp(1, 9, false), initCoord: 938, cruise: 92, z: 1 },
        ]);
        lanes["NE:veh"].actors[1].active = false;
        lanes["NE:veh"].actors[1].s = -940;
      } else {
        addLane("SW", "car", -260, 1860, [
          { id: "car:SW:0", tipo: "car", spriteKey: pickCarSp(0, 6, false), initCoord: 440, cruise: 94, z: 1 },
          { id: "car:SW:1", tipo: "taxi", spriteKey: pickCarSp(0, 7, true), initCoord: 180, cruise: 92, z: 1 },
          { id: "car:SW:2", tipo: "car", spriteKey: pickCarSp(0, 8, false), initCoord: -80, cruise: 90, z: 1 },
        ]);
        addLane("NE", "car", 1860, -260, [
          { id: "car:NE:0", tipo: "taxi", spriteKey: pickCarSp(1, 8, true), initCoord: 950, cruise: 94, z: 1 },
          { id: "car:NE:1", tipo: "car", spriteKey: pickCarSp(1, 9, false), initCoord: 1210, cruise: 92, z: 1 },
          { id: "car:NE:2", tipo: "car", spriteKey: pickCarSp(1, 10, false), initCoord: 1470, cruise: 90, z: 1 },
        ]);
      }

      // Ciclistas nos 4 sentidos (respeitam sinal do eixo + caixa de exclusão!)
      addLane("SE", "bike", -120, 1760, [
        { id: "bike:SE:0", tipo: "bike", variant: 0, initCoord: 380, cruise: 58, z: 2 },
        { id: "bike:SE:1", tipo: "bike", variant: 2, initCoord: 40, cruise: 56, z: 2 },
      ]);
      addLane("NW", "bike", 1760, -120, [
        { id: "bike:NW:0", tipo: "bike", variant: 1, initCoord: 940, cruise: 58, z: 2 },
        { id: "bike:NW:1", tipo: "bike", variant: 3, initCoord: 1320, cruise: 56, z: 2 },
      ]);
      if (temOrlaSul) {
        addLane("SW", "bike", -120, 900, [
          { id: "bike:SW:0", tipo: "bike", variant: 1, initCoord: 500, cruise: 56, z: 2 },
        ]);
        addLane("NE", "bike", 920, -120, [
          { id: "bike:NE:0", tipo: "bike", variant: 2, initCoord: 900, cruise: 56, z: 2 },
        ]);
      } else {
        addLane("SW", "bike", -120, 1760, [
          { id: "bike:SW:0", tipo: "bike", variant: 1, initCoord: 490, cruise: 56, z: 2 },
          { id: "bike:SW:1", tipo: "bike", variant: 3, initCoord: 150, cruise: 54, z: 2 },
        ]);
        addLane("NE", "bike", 1760, -120, [
          { id: "bike:NE:0", tipo: "bike", variant: 2, initCoord: 920, cruise: 56, z: 2 },
          { id: "bike:NE:1", tipo: "bike", variant: 0, initCoord: 1280, cruise: 54, z: 2 },
        ]);
      }

      return { lanes, t: 0, lt, temaId, snapshots: [] };
    }

    function snapshotSim(sim) {
      const out = [];
      for (const lane of Object.values(sim.lanes)) {
        const ori = orientacaoPorVetor(lane.meta.da, lane.meta.db);
        for (const act of lane.actors) {
          if (!act.active) continue;
          const rawPos = lane.isPos ? act.s : -act.s;
          const a = lane.meta.fixedCoord === "a" ? lane.meta.laneCoord : rawPos;
          const b = lane.meta.fixedCoord === "b" ? lane.meta.laneCoord : rawPos;
          out.push({
            id: act.id,
            tipo: act.tipo,
            spriteKey: act.spriteKey,
            variant: act.variant || 0,
            a, b,
            z: act.z,
            axis: ori.axis,
            rev: ori.rev,
            da: lane.meta.da,
            db: lane.meta.db,
            dir: ori.dir,
            laneKey: lane.meta.laneKey,
            leftTraffic: sim.lt,
            braking: act.braking,
            riderFrame: act.isBike ? mod(Math.floor(sim.t * 10) + (act.variant || 0) * 4, 16) : 0,
          });
        }
      }
      const sig = estadoSemaforoEixos(sim.temaId, sim.t);
      const { occA, occB } = ocupacaoCaixa(sim);
      return { veiculos: out, sig, occA, occB };
    }

    function ocupacaoCaixa(sim) {
      let occA = false, occB = false;
      for (const lane of Object.values(sim.lanes)) {
        for (const act of lane.actors) {
          if (!act.active) continue;
          const front = act.s + act.halfLen;
          const rear = act.s - act.halfLen;
          if (front > lane.boxLoS - 6 && rear < lane.boxHiS + 6) {
            if (lane.axisGroup === "A") occA = true;
            else occB = true;
          }
        }
      }
      return { occA, occB };
    }

    function reqGapSim(prev, cur) {
      if (prev.isBus || cur.isBus) return 290;
      if (prev.isBike && cur.isBike) return 195;
      return 220;
    }

    function avancarTickSim(sim) {
      const sig = estadoSemaforoEixos(sim.temaId, sim.t);
      const { occA, occB } = ocupacaoCaixa(sim);

      for (const lane of Object.values(sim.lanes)) {
        const myGreen = lane.axisGroup === "A" ? sig.eixoAVerde : sig.eixoBVerde;
        const perpBusy = lane.axisGroup === "A" ? occB : occA;
        const canEnter = myGreen && !perpBusy;

        // Ordena ativos do líder (maior s) para o último (menor s)
        const ativos = lane.actors.filter(a => a.active).sort((x, y) => y.s - x.s);
        for (let i = 0; i < ativos.length; i++) {
          const act = ativos[i];
          let maxS = Infinity;
          let braking = false;

          // Parada de ponto do ônibus (sempre APÓS o cruzamento: DM a=1000, Savassi a=975!)
          if (act.stopAt !== undefined && !act.hasStopped) {
            const stopS = lane.isPos ? act.stopAt : -act.stopAt;
            if (act.s >= stopS - 2 && act.s <= stopS + 6) {
              act.stopTimer += SIM_DT;
              act.vel = 0;
              act.braking = true;
              if (act.stopTimer >= (act.stopDur || 3.0)) {
                act.hasStopped = true;
                act.stopTimer = 0;
              }
              continue;
            } else if (act.s < stopS) {
              maxS = Math.min(maxS, stopS);
              if (stopS - act.s < 28) braking = true;
            }
          }

          // Retenção semafórica ANTES da stopLine (nunca recua se já entrou no cruzamento!)
          const frontS = act.s + act.halfLen;
          if (!canEnter && frontS <= lane.stopFrontS + 0.01) {
            const stopCenterS = lane.stopFrontS - act.halfLen;
            maxS = Math.min(maxS, stopCenterS);
            if (stopCenterS - act.s < 16) braking = true;
          }

          // Seguimento seguro atrás do veículo da frente na MESMA faixa (zero empurrar pra trás!)
          if (i > 0) {
            const ahead = ativos[i - 1];
            const gap = reqGapSim(ahead, act);
            const followCap = ahead.s - gap;
            if (followCap - act.s < 16) braking = true;
            maxS = Math.min(maxS, followCap);
          }

          const targetS = act.s + act.cruise * SIM_DT;
          // REGRA DE OURO: s NUNCA diminui (monotonicidade estrita!)
          const nextS = Math.max(act.s, Math.min(targetS, maxS));
          act.vel = (nextS - act.s) / SIM_DT;
          act.braking = braking || act.vel < 1;
          act.s = nextS;
        }

        // Wrap-around seguro: só entra no início da via se o spawn estiver 100% livre!
        for (const act of lane.actors) {
          if (act.active && act.s > lane.endS) {
            act.active = false;
            act.hasStopped = false;
            act.stopTimer = 0;
          }
          if (!act.active) {
            let spawnFree = true;
            for (const other of lane.actors) {
              if (!other.active || other === act) continue;
              const gap = reqGapSim(other, act);
              if (Math.abs(other.s - lane.startS) < gap) {
                spawnFree = false;
                break;
              }
            }
            if (spawnFree) {
              act.s = lane.startS;
              act.vel = act.cruise;
              act.braking = false;
              act.active = true;
              act.hasStopped = false;
              act.stopTimer = 0;
            }
          }
        }
      }

      sim.t = Math.round((sim.t + SIM_DT) * 1000) / 1000;
      sim.snapshots.push(snapshotSim(sim));
    }

    function obterSnapshotSim(temaId, tSec, comRota) {
      const key = temaId + ":" + (comRota ? "1" : "0");
      let sim = simCaches.get(key);
      if (!sim) {
        sim = criarEstadoInicialSim(temaId, comRota);
        sim.snapshots.push(snapshotSim(sim));
        simCaches.set(key, sim);
      }
      // Limite seguro de 180s contínuos antes de reutilizar suavemente o início do ciclo
      const tClamped = Math.max(0, Number(tSec) || 0) % 180;
      const targetIdx = Math.floor(tClamped / SIM_DT + 1e-6);
      while (sim.snapshots.length <= targetIdx) {
        avancarTickSim(sim);
      }
      return sim.snapshots[targetIdx];
    }

    function simularTrafego(tema, animT, state = {}) {
      const temaId = normalizarTema(tema);
      const lt = leftTrafficPorTema(temaId);
      const comRota = Array.isArray(state.rotas) && state.rotas.length > 0;
      const snap = obterSnapshotSim(temaId, animT, comRota);
      const veiculos = snap.veiculos.slice();
      const pedestresScramble = [];

      // Trem elevado JR Yamanote Line (Shibuya) — independente no viaduto superior (z=174)
      if (temaId === "shibuya") {
        const tr = state.tremShibuya;
        if (tr && tr.ativo) {
          const dir = tr.direcao >= 0 ? 1 : -1;
          const ori = orientacaoPorVetor(dir, 0);
          const baseA = dir > 0 ? (-320 + tr.progresso * 2100) : (1780 - tr.progresso * 2100);
          for (let v = 0; v < 4; v++) {
            const va = baseA - v * 238 * dir;
            veiculos.push({
              id: "train:yamanote:" + v,
              tipo: "train",
              spriteKey: dir > 0 ? "train0" : "train1",
              a: va, b: 238, z: 174,
              axis: ori.axis,
              rev: ori.rev,
              da: dir, db: 0,
              dir: ori.dir,
              laneKey: "RAIL:" + ori.dir,
              leftTraffic: true,
              braking: false,
            });
          }
        }
        // Pedestres atravessando o Scramble em X somente com pedestreVerde E caixa livre!
        if (snap.sig.pedestreVerde && !snap.occA && !snap.occB) {
          for (let i = 0; i < 8; i++) {
            const f = mod(animT * 0.24 + i * 0.125, 1);
            const diag = i % 2 === 0;
            const px = 656 + (diag ? f : 1 - f) * 160 + (i - 4) * 5;
            const py = 656 + f * 160 + ((i % 3) - 1) * 8;
            const da = diag ? 160 : -160;
            const db = 160;
            const row = rowPorVetor(da, db); // diag ? 0 (S) : 6 (W) — ZERO de costas!
            pedestresScramble.push({
              id: i, a: px, b: py, z: 2, da, db, row,
              step: mod(Math.floor(animT * 9 + i * 2), 12),
            });
          }
        }
      }

      // Barcos em cidades com orla/água sul (savassi, rio, paris): proa 100% alinhada e folga >= 50px da ponta do píer!
      let barco = null;
      if (temaId === "savassi" || temaId === "rio" || temaId === "paris") {
        const pierEndB = 1285;
        const cfgBarco = temaId === "rio"
          ? { id: "barco:rio", nome: "Catamarã Carioca", cx: 940, cy: 1432, rx: 230, ry: 46, laneKey: "WATER:copacabana" }
          : temaId === "paris"
            ? { id: "barco:paris", nome: "Bateau-Mouche", cx: 930, cy: 1430, rx: 220, ry: 46, laneKey: "WATER:seine" }
            : { id: "barco:pampulha", nome: "Lancha Pampulha", cx: 920, cy: 1425, rx: 220, ry: 48, laneKey: "WATER:pampulha" };
        const poseFn = (clock) => {
          const ph = clock * 0.22;
          const a = cfgBarco.cx + Math.cos(ph) * cfgBarco.rx;
          const b = cfgBarco.cy + Math.sin(ph) * cfgBarco.ry;
          const da = -Math.sin(ph) * cfgBarco.rx * 0.22;
          const db = Math.cos(ph) * cfgBarco.ry * 0.22;
          return { a, b, da, db, heading: Math.atan2(db, da), speed: Math.hypot(da, db) * 1.6 };
        };
        const bp = poseFn(animT);
        barco = {
          id: cfgBarco.id,
          nome: cfgBarco.nome,
          laneKey: cfgBarco.laneKey,
          tipo: "barco",
          a: bp.a, b: bp.b, z: 0,
          da: bp.da, db: bp.db,
          heading: bp.heading,
          speed: bp.speed,
          pierEndB,
          minHullB: bp.b - 34,
          poseFn,
        };
      }

      return { veiculos, pedestresScramble, barco, leftTraffic: lt, semaforoEixos: snap.sig };
    }

    function coletarVeiculosFrame(tema, tempoMs = 0, dados = {}) {
      const temaId = normalizarTema(tema);
      const tSec = (Number(tempoMs) || 0) / 1000;
      const sim = simularTrafego(temaId, tSec, dados);
      const out = sim.veiculos.slice();
      if (sim.barco) {
        const bk = sim.barco;
        const ori = orientacaoPorVetor(bk.da, bk.db);
        out.push({
          id: bk.id,
          tipo: "barco",
          a: bk.a, b: bk.b, z: 0,
          axis: ori.axis, rev: ori.rev,
          da: bk.da, db: bk.db,
          dir: ori.dir,
          heading: bk.heading,
          pierEndB: bk.pierEndB,
          minHullB: bk.minHullB,
          laneKey: bk.laneKey || "WATER:pampulha",
          leftTraffic: false,
        });
      }
      return out;
    }

    // --- Renderização de um frame completo Z-buffered ---
    function renderFrame(ctx, viewW, viewH, state = {}) {
      const tStart = nowMs();
      const tema = normalizarTema(state.tema);
      const predios = state.predios || [];
      const baked = bakeDistrict(tema, predios);
      const tSec = (Number(state.tempo) || 0) / 1000;
      const reduced = Boolean(state.reducedMotion);
      const animT = reduced ? 1.6 : tSec;
      const ceu = state.ceu || { h: 12, escuro: 0 };
      const escuro = Number(ceu.escuro) || 0;
      const mood = moodFromEscuro(escuro);
      const clima = state.clima || "limpo";
      const chovendo = isRainClima(clima);
      const spritesMap = ensureFleet();

      const cam = state.camera || { x: baked.heroFocus.x, y: baked.heroFocus.y, zoom: baked.heroFocus.zoom };
      const zoom = clamp(Number(cam.zoom) || 1, 0.45, 3.0);
      const vw = Math.max(160, Math.min(WORLD_W, Math.round(viewW / zoom)));
      const vh = Math.max(120, Math.min(WORLD_H, Math.round(viewH / zoom)));
      const L = clamp(Math.round(cam.x - vw * 0.5), baked.L, baked.L + baked.W - vw);
      const T = clamp(Math.round(cam.y - vh * 0.5), baked.T, baked.T + baked.H - vh);

      ensureFrameBuffers(vw, vh);
      const pixels = workPx, background = workBg, depth = workDepth, heights = workHeight, mask = workMask;
      const srcData = getMoodBuffer(baked, mood);
      const bgFill = mood === 2 ? color(0x0c1328) : mood === 1 ? color(0x3a3254) : color(0x5a8ab0);
      background.fill(bgFill);
      heights.fill(0);
      mask.fill(0);

      // Copia somente a janela visível do bake estático HD
      const sx0 = Math.max(0, L - baked.L);
      const sy0 = Math.max(0, T - baked.T);
      const dx0 = Math.max(0, baked.L - L);
      const dy0 = Math.max(0, baked.T - T);
      const copyW = Math.min(baked.W - sx0, vw - dx0);
      const copyH = Math.min(baked.H - sy0, vh - dy0);
      const wetSpans = [];
      if (copyW > 0 && copyH > 0) {
        const { starts, edges } = baked.wet;
        for (let row = 0; row < copyH; row++) {
          const by = sy0 + row;
          const vy = dy0 + row;
          const bOff = by * baked.W + sx0;
          const vOff = vy * vw + dx0;
          background.set(srcData.subarray(bOff, bOff + copyW), vOff);
          heights.set(baked.z.subarray(bOff, bOff + copyW), vOff);
          mask.set(baked.light.subarray(bOff, bOff + copyW), vOff);
          const sx1 = sx0 + copyW;
          for (let ei = starts[by]; ei < starts[by + 1]; ei += 3) {
            const a = Math.max(sx0, edges[ei]);
            const b = Math.min(sx1, edges[ei + 1]);
            if (a < b) wetSpans.push(vy, dx0 + a - sx0, dx0 + b - sx0, edges[ei + 2]);
          }
        }
      }
      pixels.set(background);
      depth.set(heights);

      // Anima água real (Water.paint) somente nos spans úmidos visíveis
      const waterFrame = { dst: pixels, src: background, mask, spans: wetSpans, w: vw, h: vh, l: L, top: T };
      if (wetSpans.length > 0) {
        Water.paint(waterFrame, animT, mood, { sunX: baked.sunX, lights: baked.lights });
      }

      // Primitivas rápidas no framebuffer da janela visível
      const visible = (x, y, pad = 98, padY = pad) => x > -pad && x < vw + pad && y > -padY && y < vh + padY;
      function putPx(x, y, z, c, w = 1, h = 1) {
        x = Math.round(x); y = Math.round(y);
        if (x < 0 || y < 0 || x + w > vw || y + h > vh) return;
        for (let j = 0; j < h; j++) {
          const row = (y + j) * vw + x;
          for (let p = row, e = row + w; p < e; p++) {
            if (heights[p] <= z && depth[p] <= z) { pixels[p] = c; depth[p] = z; }
          }
        }
      }
      function blob(x, y, z, rx, ry, alpha = 0.32) {
        x = Math.round(x); y = Math.round(y);
        if (!visible(x, y, rx, ry)) return;
        for (let j = -ry; j <= ry; j++) {
          const yy = y + j; if (yy < 0 || yy >= vh) continue;
          const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry || 1))));
          const a = Math.max(0, x - hw), b = Math.min(vw, x + hw);
          for (let p = yy * vw + a, e = yy * vw + b; p < e; p++) {
            if (depth[p] > z + 4) continue;
            const c = pixels[p];
            pixels[p] = rgba((c & 255) * (1 - alpha) + 19 * alpha, ((c >> 8) & 255) * (1 - alpha) + 17 * alpha, ((c >> 16) & 255) * (1 - alpha * 0.75) + 31 * alpha);
          }
        }
      }
      function blit(s, x, y, z, flip = false, sx = 0, sy = 0, w = s.w, h = s.h, ax = s.x, ay = s.y) {
        if (!s || !s.data) return;
        const arr = s.data;
        const u = Math.round(x) - (flip ? w - ax : ax);
        const v = Math.round(y) - ay;
        const l0 = Math.max(0, -u), t0 = Math.max(0, -v);
        const end = Math.min(w, vw - u), bot = Math.min(h, vh - v);
        if (end <= l0 || bot <= t0) return;
        const step = flip ? -1 : 1;
        for (let j = t0; j < bot; j++) {
          let p = (j + v) * vw + u + l0;
          let q = (sy + j) * s.w + sx + (flip ? w - 1 - l0 : l0);
          const e = p + end - l0;
          const h0 = z + Math.max(3, ay - j);
          if (s.map) {
            for (; p < e; p++, q += step) {
              if (!arr[q]) continue;
              const h1 = z + (s.map[q] & 255) + 1;
              if (depth[p] <= h1) {
                depth[p] = h1;
                pixels[p] = mood ? shadePixel(arr[q], mood, (s.map[q] >> 8) & 255) : arr[q];
              }
            }
          } else {
            for (; p < e; p++, q += step) {
              if (!arr[q]) continue;
              if (depth[p] <= h0) {
                depth[p] = h0;
                pixels[p] = mood ? shadePixel(arr[q], mood, 0) : arr[q];
              }
            }
          }
        }
      }
      function carShadow(x, y, side, bus) {
        const half = bus ? 89 : 48, wide = bus ? 24 : 21;
        function pass(dx, dy, w, l, q) {
          const ext = (w + l) >> 1;
          for (let j = -ext; j <= ext; j++) {
            const v = y + j + dy;
            if (v < 0 || v >= vh) continue;
            let lo = Math.max(-2 * l - j * 2, j * 2 - 2 * w);
            let hi = Math.min(2 * l - j * 2, j * 2 + 2 * w);
            if (side) { const tmp = -hi; hi = -lo; lo = tmp; }
            const a = Math.max(0, x + dx + lo), b = Math.min(vw - 1, x + dx + hi);
            for (let k = a + v * vw, e = b + v * vw; k <= e; k++) {
              if (depth[k] > 4) continue;
              const c = pixels[k];
              pixels[k] = rgba((c & 255) * (1 - q) + 13 * q, ((c >> 8) & 255) * (1 - q) + 14 * q, ((c >> 16) & 255) * (1 - q) + 30 * q);
            }
          }
        }
        if (mood !== 2) pass((bus ? 16 : 10) * (mood === 1 ? 2 : 1), bus ? 6 : 4, wide, half, 0.22);
        pass(0, 1, wide + 1, half + 1, 0.28);
      }
      function roadLights(x, y, side, rev, bus, braking) {
        const axis = side ? -1 : 1, dir = rev ? -1 : 1, half = bus ? 88 : 48;
        for (const tail of [false, true]) {
          const fwd = tail ? -dir : dir, reach = tail ? 18 : 66;
          for (let i = 0; i < reach; i++) {
            const u = (half + i) * fwd, fade = 1 - i / reach;
            const width = tail ? 10 : 12 + i * 0.36, offset = (bus ? 18 : 14) + i * 0.05;
            const end = Math.ceil(offset + width);
            for (let v = -end; v <= end; v++) {
              const k = 1 - Math.abs(Math.abs(v) - offset) / width;
              if (k <= 0) continue;
              const xx = Math.round(x + axis * (u - v)), yy = Math.round(y + (u + v) * 0.5);
              if (xx < 0 || xx >= vw || yy < 0 || yy >= vh) continue;
              const p = yy * vw + xx;
              if (depth[p] > 3) continue;
              const c = pixels[p], f = k * fade * (tail ? (braking ? 0.78 : 0.28) : 0.72);
              pixels[p] = rgba((c & 255) + f * 107, ((c >> 8) & 255) + f * (tail ? 15 : 102), ((c >> 16) & 255) + f * (tail ? 7 : 78));
            }
          }
        }
      }
      function drawUmbrella(x, y, z, id) {
        const palettes = [
          [0xd94848, 0xff8a7a, 0x992525],
          [0x2b6cb0, 0x6ba6e3, 0x19426e],
          [0x188785, 0x5ec4b8, 0x0e5456],
          [0xf2a93b, 0xffd578, 0xb87414],
          [0x805ad5, 0xb799f2, 0x4f3294],
          [0xb5d6e8, 0xe8f5fc, 0x6b94ad],
        ];
        const pal = palettes[mod(id, palettes.length)];
        const col = color(pal[0]), hi = color(pal[1]), sh = color(pal[2]), rim = color(0x181c2e);
        const top = Math.round(y - 61);
        const rx = 14, ry = 10;
        // Cabo até a mão do pedestre
        for (let hy = top + 6; hy <= Math.round(y - 38); hy++) {
          if (hy >= 0 && hy < vh) {
            const xx = Math.round(x);
            if (xx >= 0 && xx < vw) {
              const p = hy * vw + xx;
              if (depth[p] <= z + 60) { depth[p] = z + 60; pixels[p] = rim; }
            }
          }
        }
        // Cúpula arredondada com gomos e brilho lateral
        for (let j = -ry; j <= 1; j++) {
          const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry))));
          const yy = top + j + 8;
          if (yy < 0 || yy >= vh) continue;
          for (let i = -hw; i <= hw; i++) {
            const xx = Math.round(x + i);
            if (xx < 0 || xx >= vw) continue;
            const p = yy * vw + xx;
            if (depth[p] <= z + 72) {
              depth[p] = z + 72;
              const border = j === 1 || Math.abs(i) === hw || (j === -ry + 1 && Math.abs(i) <= 2);
              const rib = Math.abs(i) === Math.round(hw * 0.45);
              pixels[p] = border ? rim : rib ? sh : (i < -1 && j < -2 ? hi : (i > 4 ? sh : col));
            }
          }
        }
        // Ponteira metálica no topo
        const tx = Math.round(x), ty = top - 3;
        if (tx >= 0 && tx < vw && ty >= 0 && ty < vh) {
          const p = ty * vw + tx;
          if (depth[p] <= z + 74) { depth[p] = z + 74; pixels[p] = rim; }
        }
      }

      // --- Fila de atores ordenada por profundidade ---
      const drawQueue = [];
      const actorMeta = [];
      function pushActor(a, b, z, fn, span = 90) {
        const x = Math.round(a - b) - L;
        const y = Math.round((a + b) * 0.5 - z) - T;
        if (visible(x, y, span, span + 60)) {
          drawQueue.push({ d: a + b, x, y, z, fn });
        }
      }
      function pushPerson(a, b, z, id, row, step, flip, idle) {
        pushActor(a, b, z, (x, y, zz) => {
          if (row < 8 && idle) { step = row; row = mod(animT + id * 2.23, 4.3) < 0.14 ? 9 : 8; }
          const sp = getPose(id, row, step, baked.wardrobe);
          if (row !== 10) blob(x, y, zz, 10, 3, mood === 2 ? 0.24 : 0.22);
          blit(sp, x, y, zz, flip, 0, 0, 64, 64, 32, 58);
          if (chovendo && row !== 10 && !idle) drawUmbrella(x, y, zz, id);
        });
      }
      function pushTerrier(ownerA, ownerB, z, id, dirSign, moving) {
        const dogA = ownerA + dirSign * 34;
        const dogB = ownerB;
        const stride = moving ? Math.sin(animT * 7.5 + id) : 0;
        pushActor(dogA, dogB, z, (x, y, h) => {
          blob(x + 2, y, h, 14, 4, 0.26);
          const coat = color(0xdf8645), white = color(0xffefc9), brown = color(0x633c34), eye = color(0x211c2c);
          const mark = (i, j, c, w = 1, r = 1) => {
            const u = Math.round(x + i * dirSign) - (dirSign < 0 ? w : 0);
            const v = Math.round(y - j);
            for (let k = Math.max(0, v); k < Math.min(v + r, vh); k++)
              for (let l = Math.max(0, u); l < Math.min(u + w, vw); l++) {
                const idx = k * vw + l, zz = h + y - k + 2;
                if (depth[idx] <= zz) { pixels[idx] = c; depth[idx] = zz; }
              }
          };
          // Coleira ligando mão do tutor ao cachorro
          const ox = Math.round(ownerA - ownerB) - L;
          const oy = Math.round((ownerA + ownerB) * 0.5 - z) - T - 24;
          const steps = Math.max(6, Math.round(Math.hypot(ox - x, oy - (y - 13))));
          for (let i = 0; i <= steps; i++) {
            const k = i / steps, sag = 6 * k * (1 - k);
            const lx = Math.round(x + (ox - x) * k);
            const ly = Math.round((y - 13) + (oy - (y - 13)) * k + sag);
            if (lx >= 0 && lx < vw && ly >= 0 && ly < vh) {
              const p = ly * vw + lx;
              if (depth[p] <= h + 18) { pixels[p] = brown; depth[p] = h + 18; }
            }
          }
          for (let k = 0; k < 4; k++) {
            const s = k === 0 || k === 3 ? 1 : -1;
            const leg = (k < 2 ? -8 : 3) + (k % 2) * 3 + Math.round(stride * s * 2);
            mark(leg, 7, s > 0 ? coat : brown, 3, 6);
            mark(leg, 2, white, 4, 2);
          }
          mark(-10, 13, brown, 18, 8); mark(-9, 13, coat, 17, 6); mark(-6, 8, white, 12, 2);
          mark(-3, 13, white, 4, 5);
          mark(4, 16, color(0xbe3435), 4, 9);
          mark(5, 19, brown, 10, 10); mark(6, 18, coat, 8, 8);
          mark(10, 13, white, 8, 4); mark(16, 14, eye, 3, 2); mark(12, 17, eye, 2, 2);
        }, 70);
      }
      function pushVehicle(a, b, z, id, axis, rev, braking, kind, spriteKey) {
        const isBus = isBusKind(kind);
        const key = spriteKey || (isBus ? (kind === "bus" ? ("b" + rev) : (kind + rev)) : kind === "taxi" ? ("taxi" + rev) : ("c" + (mod(id, 12) + rev * 12)));
        const sp = spritesMap[key];
        if (!sp) return;
        pushActor(a, b, z, (x, y, h) => {
          carShadow(x, y, !!axis, isBus);
          if (mood === 2) roadLights(x, y, !!axis, !!rev, isBus, braking);
          blit(sp, x, y, h, !!axis);
        }, 190);
        const nome = kind === "moveBus" ? "Ônibus MOVE" : kind === "rioBus" ? "Ônibus RIO" : kind === "nyBus" ? "Ônibus NYC" : kind === "parisBus" ? "Ônibus PARIS" : isBus ? "Ônibus DM" : (key.startsWith("taxi_bh") ? "Táxi BH" : key.startsWith("taxi_rio") ? "Táxi Rio" : key.startsWith("taxi_ny") ? "Táxi NYC" : key.startsWith("taxi_jp") ? "Táxi Tóquio" : kind === "van" ? "Van de entregas" : kind === "taxi" ? "Táxi" : "Carro");
        actorMeta.push({
          id: String(id),
          tipo: isBus ? "bonde" : "carro",
          nome,
          wx: a - b,
          wy: (a + b) * 0.5 - z,
        });
      }
      function pushRider(a, b, z, kind, axis, rev, f) {
        const sp = Riders.get(mod(kind, 4), rev, f);
        pushActor(a, b, z, (x, y, h) => {
          blob(x, y + 1, h, 12, 4, 0.25);
          blit(sp, x, y, h, !!axis);
        }, 90);
      }

      // 1) Pedestres nas calçadas + bancos + duplas conversando
      for (let i = 0; i < baked.sit.length; i++) {
        const [a, b, s, z, id] = baked.sit[i];
        pushPerson(a, b, z + 1, id, 10, (id % 3) ? ((animT + id) % 7 < 1.3 ? 1 : 0) : 2, !!s, true);
      }
      for (let i = 0; i < baked.pairs.length; i++) {
        const [a, b, z, id] = baked.pairs[i];
        const g = mod(animT + id, 14);
        pushPerson(a - 12, b + 8, z, id, g < 1.4 ? 11 : 1, g < 1.4 ? (id % 2 ? 0 : 3) : 0, false, true);
        pushPerson(a + 12, b - 8, z, id + 3, g > 6 && g < 7.3 ? 14 : 7, g > 6 && g < 7.3 ? 2 : 0, g > 6 && g < 7.3, true);
      }
      for (let i = 0; i < baked.walk.length; i++) {
        const [a, b, u, v, n, z, id] = baked.walk[i];
        const dist = Math.hypot(u - a, v - b) || 1;
        for (let k = 0; k < n; k++) {
          const speed = 28 + ((id + k * 7) % 10);
          const half = dist / speed;
          const cyc = mod(animT + k * (half / n) + id * 0.13, half * 2);
          const back = cyc >= half;
          const f = back ? 2 - cyc / half : cyc / half;
          const px = a + (u - a) * f;
          const py = b + (v - b) * f;
          const ang = Math.atan2(v - b, u - a);
          const row = mod(1 + Math.round(-ang * 4 / Math.PI) + (back ? 4 : 0), 8);
          const step = mod(Math.floor(f * dist * 12 / 32) + k * 3, 12);
          pushPerson(px, py, z, id + k * 7, row, step, false, false);
          if (k === 0 && i === 0 && tema === "dm") {
            pushTerrier(px, py, z, id, back ? -1 : 1, true);
          }
        }
      }

      // 2) Cidadão passeando com cachorro terrier na esquina hero de DM (sempre visível em clock-market!)
      if (tema === "dm") {
        const walkF = (Math.sin(animT * 0.42) + 1) * 0.5;
        const da = 270 + walkF * 185;
        const db = 602;
        const dir = Math.cos(animT * 0.42) >= 0 ? 1 : -1;
        pushPerson(da, db, 4, 23, dir > 0 ? 1 : 5, mod(Math.floor(animT * 8), 12), false, false);
        pushTerrier(da, db, 4, 23, dir, true);
        // Passageiros embarcando na Estação DM (1,0)
        pushPerson(980, 560, 4, 7, 3, 0, false, true);
        pushPerson(1022, 564, 4, 14, 1, 0, false, true);
      }

      // 3) Tráfego real unificado (Ônibus DM/MOVE, Carros, Táxis BH/Tóquio, Van em L, Ciclistas, Trem Yamanote)
      const trafficSim = simularTrafego(tema, animT, state);
      for (const v of trafficSim.veiculos) {
        if (v.tipo === "bike") {
          pushRider(v.a, v.b, v.z, v.variant, v.axis, v.rev, v.riderFrame);
        } else if (v.tipo === "train") {
          const spTrain = spritesMap[v.spriteKey];
          if (spTrain) {
            pushActor(v.a, v.b, v.z, (x, y, h) => {
              blit(spTrain, x, y, h, !!v.axis);
            }, 260);
          }
        } else {
          pushVehicle(v.a, v.b, v.z, v.id, v.axis, v.rev, v.braking, v.tipo, v.spriteKey);
        }
      }

      // 4) Onda de pedestres 64x64 atravessando o Scramble em X (Shibuya — row=0 S / row=6 W!)
      for (const pd of trafficSim.pedestresScramble) {
        pushPerson(pd.a, pd.b, pd.z, pd.id, pd.row, pd.step, false, false);
      }

      // 6) Carpas koi (FLEET.koi) e patos na Lagoa Koi (DM) + Lagoa da Pampulha (Savassi)
      if (baked.lakeInfo) {
        const { a: la, b: lb, rx, ry } = baked.lakeInfo;
        const koi = ensureKoi();
        if (koi) {
          for (let i = 0; i < 4; i++) {
            const v = animT * 0.28 + i * 1.6;
            const ka = la + Math.cos(v) * (rx * 0.55);
            const kb = lb + Math.sin(v) * (ry * 0.45);
            pushActor(ka, kb, 4, (x, y, z) => {
              blit(koi, x, y, z, Math.sin(v) > 0, (mod(Math.floor(animT * 10 + i * 3), 16)) * 37, 0, 37, 17, 18, 8);
            }, 50);
          }
        }
        const ducks = Wildlife.waterfowl([la, lb, rx * 0.62, ry * 0.55], animT, []);
        for (let i = 0; i < ducks.length; i++) {
          const d = ducks[i];
          const sp = Wildlife.duck(d.type, d.dip);
          pushActor(d.a, d.b, 4, (x, y, z) => {
            blob(x, y + 1, z, d.type === "young" ? 7 : 12, 3, 0.26);
            blit(sp, x, y, z, d.left);
          }, 50);
        }
      }

      // 7) Barco temático (Lancha Pampulha / Catamarã Carioca / Bateau-Mouche) + reflexo ondulado (Water.hull) + esteira (Water.wake) + gaivotas!
      if ((tema === "savassi" || tema === "rio" || tema === "paris") && baked.pierInfo && trafficSim.barco) {
        const poseFn = trafficSim.barco.poseFn;
        const bp = trafficSim.barco;
        const isRioBoat = tema === "rio";
        const isParisBoat = tema === "paris";
        if (wetSpans.length > 0) {
          Water.wake(waterFrame, poseFn, animT, mood);
        }
        // Desenha o casco autêntico por cidade (proa afilada, janelas, convés, boias e bandeira!)
        const boatX = Math.round(bp.a - bp.b) - L;
        const boatY = Math.round((bp.a + bp.b) * 0.5) - T;
        if (visible(boatX, boatY, 240)) {
          const cosH = Math.cos(bp.heading), sinH = Math.sin(bp.heading);
          const projPt = (u, v, z) => {
            const wa = bp.a + u * cosH - v * sinH;
            const wb = bp.b + u * sinH + v * cosH;
            return [wa - wb - L, (wa + wb) * 0.5 - z - T, z];
          };
          const drawPoly = (pts, col, outline) => {
            let top = vh, bot = 0;
            for (const p of pts) { if (p[1] < top) top = p[1]; if (p[1] > bot) bot = p[1]; }
            const colC = mood ? shadePixel(color(col), mood, 0) : color(col);
            const inkC = color(0x162235);
            for (let y = Math.max(0, Math.ceil(top)); y < Math.min(vh, Math.ceil(bot)); y++) {
              let l = 1e7, r = -1e7, lz = 0, rz = 0;
              for (let j = 0; j < pts.length; j++) {
                const p0 = pts[j], p1 = pts[(j + 1) % pts.length];
                if ((p0[1] > y) === (p1[1] > y)) continue;
                const f = (y - p0[1]) / (p1[1] - p0[1]);
                const x = p0[0] + f * (p1[0] - p0[0]);
                const z = p0[2] + f * (p1[2] - p0[2]);
                if (x < l) { l = x; lz = z; }
                if (x > r) { r = x; rz = z; }
              }
              if (r <= l) continue;
              const x0 = Math.max(0, Math.ceil(l)), x1 = Math.min(vw, Math.ceil(r));
              const dz = (rz - lz) / (r - l);
              let z = lz + (x0 - l) * dz + 0.5;
              for (let x = x0, idx = y * vw + x0; x < x1; x++, idx++, z += dz) {
                const zi = z | 0;
                if (zi >= depth[idx]) {
                  depth[idx] = zi;
                  const edge = outline && (x === x0 || x === x1 - 1);
                  pixels[idx] = edge ? inkC : colC;
                }
              }
            }
          };
          const drawLine3 = (p, q, col, sz = 1) => {
            const A = projPt(...p), B = projPt(...q);
            const n = Math.max(1, Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]))));
            const cc = mood ? shadePixel(color(col), mood, 0) : color(col);
            for (let i = 0; i <= n; i++) {
              const k = i / n;
              putPx(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, Math.round(A[2] + (B[2] - A[2]) * k), cc, sz, sz);
            }
          };
          const hullBox = (u0, u1, v0, v1, z0, z1, topC, sideC, endC, ol = true) => {
            drawPoly([projPt(u0, v0, z1), projPt(u1, v0, z1), projPt(u1, v1, z1), projPt(u0, v1, z1)], topC, ol);
            drawPoly([projPt(u0, v1, z0), projPt(u1, v1, z0), projPt(u1, v1, z1), projPt(u0, v1, z1)], sideC, ol);
            drawPoly([projPt(u0, v0, z0), projPt(u1, v0, z0), projPt(u1, v0, z1), projPt(u0, v0, z1)], endC, ol);
            drawPoly([projPt(u1, v0, z0), projPt(u1, v1, z0), projPt(u1, v1, z1), projPt(u1, v0, z1)], endC, ol);
            drawPoly([projPt(u0, v0, z0), projPt(u0, v1, z0), projPt(u0, v1, z1), projPt(u0, v0, z1)], sideC, ol);
          };
          // Casco com proa afilada adaptado por cidade
          const bow = [[68,-34],[94,-24],[110,0],[94,24],[68,34],[-92,34],[-100,22],[-100,-22],[-92,-34]];
          const hullBands = isRioBoat
            ? [[2, 10, 0x114975, 0x195d94], [10, 15, 0x20a8b8, 0x17808c], [15, 19, 0xffcf2e, 0xdba81c], [19, 23, 0xfaf6eb, 0xe8e0cf]]
            : isParisBoat
              ? [[2, 10, 0x142642, 0x1b3359], [10, 15, 0x1f3b66, 0x162b4d], [15, 19, 0xd8b26a, 0xb8924e], [19, 23, 0xf5efe0, 0xe5dcc8]]
              : [[2, 10, 0x162f48, 0x1a3754], [10, 15, 0xc84b31, 0x9c3825], [15, 19, 0x1f4766, 0x265678], [19, 23, 0xffd166, 0xd8b489]];
          for (const [z0, z1, colHull, colDeck] of hullBands) {
            const topPts = bow.map(([u, v]) => projPt(u, v, z1));
            drawPoly(topPts, colDeck, false);
            for (let i = 0; i < bow.length; i++) {
              const [u0, v0] = bow[i], [u1, v1] = bow[(i + 1) % bow.length];
              drawPoly([projPt(u0, v0, z0), projPt(u1, v1, z0), projPt(u1, v1, z1), projPt(u0, v0, z1)], colHull, false);
            }
          }
          // Ripas do convés principal
          for (let v = -26; v <= 26; v += 8) drawLine3([-90, v, 24], [88, v, 24], 0xb88f62, 1);
          // Guarda-corpo perimetral metálico
          for (let i = 0; i < bow.length; i++) {
            const [u0, v0] = bow[i], [u1, v1] = bow[(i + 1) % bow.length];
            drawLine3([u0, v0, 34], [u1, v1, 34], 0xf0ead6, 2);
            drawLine3([u0, v0, 29], [u1, v1, 29], 0x2c4257, 1);
            drawLine3([u0, v0, 23], [u0, v0, 35], 0x1b2b3d, 2);
          }
          // Defensas escuras no costado
          for (const u of [-72, -32, 8, 48]) {
            const fp = projPt(u, 35, 10);
            putPx(fp[0] - 2, fp[1] - 3, fp[2] + 4, color(0x1f2430), 5, 7);
          }
          // Cabine inferior com janelas panorâmicas (Bateau-Mouche envidraçado e iluminado em âmbar em Paris!)
          hullBox(-78, 52, -26, 26, 23, 55, isParisBoat ? 0xf5efe0 : 0xfcf6e8, isParisBoat ? 0xe8e0cf : 0xe8e2d6, 0x9fb0bd);
          hullBox(-78, 52, -27, 27, 23, 27, isRioBoat ? 0x1b7eb8 : isParisBoat ? 0x1b3359 : 0x1f4766, 0x183852, 0x132c42, false);
          for (let wx = -68; wx <= 36; wx += 18) {
            const winCol = (mood >= 1 && isParisBoat) || mood === 2 ? 0xffd578 : (isParisBoat ? 0x72b6cf : 0x2e6485);
            drawPoly([projPt(wx, 27, 32), projPt(wx + 13, 27, 32), projPt(wx + 13, 27, 48), projPt(wx, 27, 48)], winCol, true);
            drawLine3([wx + 2, 27, 45], [wx + 6, 27, 36], mood === 2 ? 0xfff5c9 : 0x9cd6e3, 1);
            drawPoly([projPt(wx, -27, 32), projPt(wx + 13, -27, 32), projPt(wx + 13, -27, 48), projPt(wx, -27, 48)], winCol, true);
          }
          // Convés superior com cadeiras azuis + passadiço (ponte de comando)
          hullBox(-80, 54, -27, 27, 55, 58, 0x567b96, 0x2a4d69, 0x1a344c);
          for (const [cx, cy] of [[-62,-12],[-62,10],[-38,-12],[-38,10]]) {
            hullBox(cx, cx + 10, cy, cy + 10, 58, 66, 0x2b6cb0, 0x1c4e82, 0x14385e);
          }
          hullBox(-18, 36, -18, 18, 58, 82, 0xfaf5e6, 0xe2dfd7, 0xa8bac7);
          hullBox(-14, 38, -19, 19, 66, 76, 0x285478, mood === 2 ? 0xffe08a : 0x3b7ca1, 0x1f4561);
          hullBox(-22, 40, -21, 21, 82, 86, 0xfcf8ee, 0x1c6975, 0x144b57);
          // Bote salva-vidas laranja + mastro com bandeira + 2 boias vermelhas
          hullBox(-6, 16, -8, 8, 86, 92, 0xe85a3a, 0xc44128, 0x942f1c);
          drawLine3([12, 0, 86], [12, 0, 112], 0x2c3b4c, 2);
          drawPoly([projPt(12, 0, 110), projPt(28, 0, 107), projPt(28, 0, 100), projPt(12, 0, 103)], 0x1f8a70, false);
          for (const [bu, bv] of [[-24, 27], [28, 27]]) {
            const bp0 = projPt(bu, bv, 45);
            putPx(bp0[0] - 4, bp0[1] - 4, bp0[2] + 8, color(0xe04634), 9, 9);
            putPx(bp0[0] - 2, bp0[1] - 2, bp0[2] + 9, color(0xfff5e2), 5, 5);
          }
          // Luzes de navegação verde/vermelha
          const lg = projPt(26, -18, 87), lr = projPt(26, 18, 87);
          putPx(lg[0], lg[1], lg[2] + 4, color(0x38e59b), 3, 3);
          putPx(lr[0], lr[1], lr[2] + 4, color(0xff5247), 3, 3);
          // Reflexo ondulado real na linha d'água!
          if (wetSpans.length > 0) {
            Water.hull(waterFrame, depth, heights, boatX, boatY, animT, mood, 0.72);
          }
          actorMeta.push({ id: bp.id, tipo: "barco", nome: bp.nome || "Lancha Pampulha", wx: bp.a - bp.b, wy: (bp.a + bp.b) * 0.5 });
        }
        // Gaivotas voando sobre a água (em Savassi e Rio)
        if (mood < 2 && (tema === "savassi" || tema === "rio")) {
          for (let g = 0; g < 4; g++) {
            const gf = animT * 0.65 + g * 1.65;
            const ga = 820 + Math.cos(gf) * 340 + g * 60;
            const gb = 1320 + Math.sin(gf * 0.85) * 180;
            const gx = ga - gb - L, gy = (ga + gb) * 0.5 - 150 - T;
            if (visible(gx, gy, 80)) blit(Wildlife.gull(animT, g), gx, gy, 180 + g * 8, Math.sin(gf) > 0);
          }
        }
      }

      // 7b) Bondinho do Pão de Açúcar deslizando suavemente no cabo aéreo (Rio · Copacabana)!
      if (tema === "rio" && baked.bondinhoTrack) {
        const { p0, p1 } = baked.bondinhoTrack;
        const u = reduced ? 0.52 : (Math.sin(animT * 0.35) + 1) * 0.5;
        const ba = p0[0] + (p1[0] - p0[0]) * u;
        const bb = p0[1] + (p1[1] - p0[1]) * u;
        const bz = p0[2] + (p1[2] - p0[2]) * u - 14;
        const bx = Math.round(ba - bb) - L;
        const by = Math.round((ba + bb) * 0.5 - bz) - T;
        if (visible(bx, by, 60)) {
          putPx(bx, by - 14, bz + 30, color(0x222938), 2, 10);
          putPx(bx - 10, by - 6, bz + 30, color(0xe0483a), 22, 12);
          putPx(bx - 8, by - 4, bz + 31, color(mood === 2 ? 0xffe296 : 0xbce7f5), 18, 5);
          putPx(bx - 10, by + 4, bz + 31, color(0xf7f2e6), 22, 3);
        }
      }

      // 8) Ordena e desenha todos os atores Z-buffered!
      drawQueue.sort((p, q) => p.d - q.d);
      for (let i = 0; i < drawQueue.length; i++) {
        const it = drawQueue[i];
        it.fn(it.x, it.y, it.z);
      }

      // 9) Ponteiros dinâmicos dos relógios da Torre DM (hora real de ceu.h!)
      if (baked.clockDials.length > 0) {
        const hVal = Number(ceu.h);
        const hora = Number.isFinite(hVal) ? hVal : 10.15;
        const angH = ((hora % 12) / 12) * Math.PI * 2;
        const angM = ((hora % 1)) * Math.PI * 2;
        const drawHand = (cx, cy, cz, rx, ry, ang, col, sz) => {
          const steps = 18;
          for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            putPx(cx + Math.sin(ang) * rx * k, cy - Math.cos(ang) * ry * k, cz, col, sz, sz);
          }
        };
        const handCol = color(0x281e33);
        const pinCol = color(0xcb322e);
        for (const dl of baked.clockDials) {
          const cx = dl.a - dl.b - L;
          const cy = (dl.a + dl.b) * 0.5 - dl.z - T;
          if (!visible(cx, cy, 40)) continue;
          const slopeX = dl.side ? -0.5 : 0.5;
          drawHand(cx, cy, dl.z + 8, 12, 11 + slopeX * 2, angH, handCol, 3);
          drawHand(cx, cy, dl.z + 9, 17, 16, angM, handCol, 2);
          putPx(cx - 1, cy - 1, dl.z + 10, pinCol, 4, 4);
        }
      }

      // 10) Luzes ativas dos semáforos sincronizadas por eixo real (side=0: Eixo A, side=1: Eixo B)
      const sigEixos = trafficSim.semaforoEixos || estadoSemaforoEixos(tema, animT);
      for (const [sx, sy, side, k, sz] of baked.signals) {
        const verde = side === 0 ? sigEixos.eixoAVerde : sigEixos.eixoBVerde;
        const ativoK = verde ? 0 : (sigEixos.allRed ? 1 : 2);
        if (k === ativoK) {
          const col = color([0x46fbac, 0xffb341, 0xff5144][k]);
          putPx(sx - L - 2, sy - T - 2, sz + 8, col, 5, 5);
        }
      }

      // 11) Pétalas de Sakura / Ipê e fumacinha do café / pão de queijo
      for (let i = 0; i < baked.blossoms.length; i++) {
        const [bx, by] = baked.blossoms[i];
        const x0 = bx - L, y0 = by - T;
        if (!visible(x0, y0, 180)) continue;
        const col = color(tema === "savassi" ? (i % 2 ? 0xffd84a : 0xffb0c4) : 0xffc8d2);
        for (let j = 0; j < 6; j++) {
          const f = mod(animT * 0.16 + j * 0.21 + bx * 0.013, 1);
          const py = y0 - 110 * (1 - f) + Math.sin(j) * 8;
          const px = x0 + Math.sin(j * 8 + f * Math.PI * 2) * 20 + j * 11 - 30 + f * 38;
          putPx(px, py, 160, col, 3, 2);
        }
      }
      for (let i = 0; i < baked.smoke.length; i++) {
        const [sa, sb, sh] = baked.smoke[i];
        const x0 = sa - sb - L, y0 = (sa + sb) * 0.5 - sh - T;
        if (!visible(x0, y0, 100)) continue;
        for (let k = 0; k < 4; k++) {
          const f = mod(animT * 0.34 + k * 0.25, 1);
          const sx = Math.round(x0 + f * f * 26 + Math.sin(k * 2 + animT) * 5);
          const sy = Math.round(y0 - f * 52);
          if (sx > 2 && sy > 2 && sx < vw - 6 && sy < vh - 6) {
            const c = pixels[sy * vw + sx];
            const al = 0.42 * (1 - f);
            putPx(sx, sy, sh + 40, rgba((c & 255) * (1 - al) + 245 * al, ((c >> 8) & 255) * (1 - al) + 238 * al, ((c >> 16) & 255) * (1 - al) + 225 * al), 4, 4);
          }
        }
      }

      // 11b) Vapor sutil subindo de bueiros em Nova York · SoHo (respeita reduced-motion!)
      if (tema === "ny" && baked.steamVents && baked.steamVents.length > 0 && !reduced) {
        for (let i = 0; i < baked.steamVents.length; i++) {
          const [va, vb, vz] = baked.steamVents[i];
          const x0 = va - vb - L, y0 = (va + vb) * 0.5 - vz - T;
          if (!visible(x0, y0, 80)) continue;
          for (let k = 0; k < 5; k++) {
            const f = mod(animT * 0.36 + k * 0.2 + i * 0.13, 1);
            const sx = Math.round(x0 + Math.sin(k * 1.9 + animT * 1.3) * 8 * f);
            const sy = Math.round(y0 - f * 48);
            const sz = Math.round(4 + f * 6);
            if (sx > 2 && sy > 2 && sx < vw - sz - 2 && sy < vh - sz - 2) {
              const c = pixels[sy * vw + sx];
              const al = 0.26 * (1 - f);
              putPx(sx, sy, 28, rgba((c & 255) * (1 - al) + 235 * al, ((c >> 8) & 255) * (1 - al) + 240 * al, ((c >> 16) & 255) * (1 - al) + 245 * al), sz, sz);
            }
          }
        }
      }

      // --- Blit final super nítido (imageSmoothingEnabled = false) no canvas ---
      let drewCanvas = false;
      if (ctx && offCtx && offImg && typeof ctx.drawImage === "function") {
        const dst32 = new Uint32Array(offImg.data.buffer);
        dst32.set(pixels);
        offCtx.putImageData(offImg, 0, 0);
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(offCanvas, 0, 0, vw, vh, 0, 0, viewW, viewH);
        ctx.imageSmoothingEnabled = prevSmooth;
        drewCanvas = true;
      }

      return {
        rendered: drewCanvas,
        cacheHit: baked.cacheHit,
        bakeMs: baked.bakeMs,
        frameMs: Math.round((nowMs() - tStart) * 100) / 100,
        viewport: { vw, vh, L, T, zoom },
        heroFocus: baked.heroFocus,
        bounds: baked.bounds,
        buildings: baked.buildingSlots,
        landmarks: baked.landmarkSlots,
        jpSigns: baked.jpSigns || [],
        qfrontScreen: baked.qfrontScreen || null,
        broadwayScreen: baked.broadwayScreen || null,
        bondinhoTrack: baked.bondinhoTrack || null,
        steamVents: baked.steamVents || [],
        vehicles: trafficSim.veiculos,
        semaforoEixos: trafficSim.semaforoEixos,
        scramblePedestrians: trafficSim.pedestresScramble,
        barco: trafficSim.barco ? { a: trafficSim.barco.a, b: trafficSim.barco.b, da: trafficSim.barco.da, db: trafficSim.barco.db, heading: trafficSim.barco.heading, pierEndB: trafficSim.barco.pierEndB, minHullB: trafficSim.barco.minHullB } : null,
        actors: actorMeta,
        stats: {
          ...baked.stats,
          wetSpansCount: wetSpans.length >> 2,
          mood,
          carWidth: fleetMetrics.carWidth,
          busWidth: fleetMetrics.busWidth,
        },
        framebuffer: pixels,
      };
    }

    function getCacheInfo() {
      return {
        size: bakeCache.size,
        keys: [...bakeCache.keys()],
      };
    }

    function clearCache() {
      bakeCache.clear();
    }

    return {
      WORLD_W, WORLD_H, WORLD_L, WORLD_T, BLOCK_S,
      TEMAS_OK,
      normalizarTema,
      PEOPLE_COUNT: People.count,
      PROPS_COUNT: art ? art.PROPS_COUNT : 0,
      TREE_SPECIES: 5,
      VEHICLE_MODELS: Vehicles.models.length,
      getMetrics: () => { ensureFleet(); return { ...fleetMetrics }; },
      bakeDistrict,
      renderFrame,
      simularTrafego,
      coletarVeiculosFrame,
      orientacaoPorVetor,
      faixaPorDirecao,
      leftTrafficPorTema,
      spriteFrontVec,
      screenVelocity,
      rowPorVetor,
      estadoSemaforoEixos,
      getCacheInfo,
      clearCache,
      // Exporta primitivas para testes/auditoria
      Pixel, Water, Street, District, Buildings, People, Vehicles, Riders, Fleet, Wildlife, drawTree,
      getSprites: () => ensureFleet(),
    };
  }

  let defaultEngine = null;
  function getDefaultEngine() {
    if (!defaultEngine) defaultEngine = createEngine();
    return defaultEngine;
  }

  return {
    WORLD_W, WORLD_H, WORLD_L, WORLD_T, BLOCK_S,
    TEMAS_OK,
    normalizarTema,
    PEOPLE_COUNT: 40,
    PROPS_COUNT: DEFAULT_ART ? DEFAULT_ART.PROPS_COUNT : 27,
    TREE_SPECIES: 5,
    VEHICLE_MODELS: 12,
    createEngine,
    getDefaultEngine,
    bakeDistrict: (tema, predios, opts) => getDefaultEngine().bakeDistrict(tema, predios, opts),
    renderFrame: (ctx, w, h, state) => getDefaultEngine().renderFrame(ctx, w, h, state),
    coletarVeiculosFrame: (tema, tMs, dados) => getDefaultEngine().coletarVeiculosFrame(tema, tMs, dados),
    simularTrafego: (tema, tSec, state) => getDefaultEngine().simularTrafego(tema, tSec, state),
    orientacaoPorVetor,
    faixaPorDirecao,
    leftTrafficPorTema,
    spriteFrontVec,
    screenVelocity,
    rowPorVetor,
    estadoSemaforoEixos,
    getMetrics: () => getDefaultEngine().getMetrics(),
    getCacheInfo: () => getDefaultEngine().getCacheInfo(),
  };
})();

if (typeof window !== "undefined") window.AtlasHDEngine = AtlasHDEngine;
if (typeof module !== "undefined" && module.exports) module.exports = AtlasHDEngine;
