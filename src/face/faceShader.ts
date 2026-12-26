/** Ray-marched driver heads: anatomy, wet shading and gore, then quantised to a pixel-art palette. */
export const FACE_VERT = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;

/** Order must match POSE_KEYS in facePose.ts. */
/** One small program per driver: the branches on ID are resolved at compile time. */
export const faceFrag = (id: number) => `#version 300 es
#define uId ${id}
precision highp float;
precision highp int;
out vec4 outC;
uniform vec2 uRes;
uniform float uT;
uniform sampler2D uNoise;
uniform float P[28];
uniform mat3 uHead;
uniform vec3 uFlash,uSkin,uEye,uHair,uCloth,uUnder;
uniform vec4 uTrait; // fat, gaunt, seed, gore
uniform float uLevels;
#define JAW P[3]
#define PART P[4]
#define SMILE P[5]
#define SNEER P[6]
#define BROWI P[7]
#define BROWO P[8]
#define LIDL P[9]
#define LIDR P[10]
#define GX P[11]
#define GY P[12]
#define PUPIL P[13]
#define TONGUE P[14]
#define TONGX P[15]
#define PUFF P[16]
#define VEIN P[17]
#define SWEAT P[18]
#define BLOOD P[19]
#define STAIN P[20]
#define WOUND P[21]
#define PALE P[22]
#define SOOT P[23]
#define DROOL P[24]
#define NOSEB P[25]
#define DEAD P[26]
#define SPEED P[27]
#define FAT uTrait.x
#define GAUNT uTrait.y
#define SEED uTrait.z
#define GORE uTrait.w
#define BUTCHER 0
#define ROT 1
#define PSYCHO 2
#define CLOWN 3
#define PLAGUE 4
#define REV 5

float h1(float n){return fract(sin(n*127.1+SEED)*43758.5453);}
float h3(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 vec2 uv=(i.xy+vec2(37.,239.)*i.z)+f.xy;vec2 r=textureLod(uNoise,(uv+.5)/256.,0.).yx;return mix(r.x,r.y,f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+3.1)*.3+vn(p*4.3+7.7)*.15;}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smx(float a,float b,float k){return -sm(-a,-b,k);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,c=b-a;return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.))-r;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}

const vec3 EYE=vec3(.275,.065,.595);
const float ER=.156;

// Mouth space: x along the lips, y from the lip line, z depth. h/w are the opening half sizes.
vec3 mouthP(vec3 p,out float w,out float h){
  vec3 m=p-vec3(0.,-.455-JAW*.19,.64);
  m.z+=m.x*m.x*.75;
  m.y-=SMILE*.62*m.x*m.x-(SMILE<0.?SMILE*.02:0.);
  m.y-=SNEER*.09*smoothstep(-.02,.24,m.x);
  w=.250+.11*max(SMILE,0.)-.05*max(-SMILE,0.)-.07*max(PUFF,0.);
  h=.008+JAW*.19+PART*.062;
  if(uId==CLOWN)w+=.07;
  if(uId==ROT&&p.x>0.){w+=.12;h+=.035;}
  return m;
}

float skinD(vec3 p){
  p.x+=.03*sin(p.y*2.3+SEED);
  p.y+=.022*sin(p.x*3.1+SEED*1.7);
  float s=p.x<0.?-1.:1.;
  vec3 a=vec3(abs(p.x),p.yz);
  float d=ell(p-vec3(0.,.31,-.12),vec3(.745,.755,.86));
  d=sm(d,ell(p-vec3(0.,-.12,.10),vec3(.58,.72,.68)),.22);
  d=sm(d,ell(a-vec3(.40,-.11,.45),vec3(.19,.13,.19)),.15);
  float ch=.13+FAT*.17+PUFF*.12+max(SMILE,0.)*.035;
  d=sm(d,length(a-vec3(.40+FAT*.05,-.40+max(SMILE,0.)*.08,.34))-ch,.2);
  vec3 q=p-vec3(0.,-.14,-.14);
  q.yz=rot(-JAW*.42)*q.yz;
  float jw=ell(q-vec3(0.,-.52,.42),vec3(.40+FAT*.18,.22+FAT*.08,.38));
  jw=sm(jw,length(q-vec3(0.,-.60,.72))-.125,.14);
  d=sm(d,jw,.17);
  if(FAT>.5)d=sm(d,ell(p-vec3(0.,-.98-JAW*.1,.12),vec3(.60,.20,.46)),.12);
  d=smx(d,-(length(a-vec3(.60,-.44,.56))-GAUNT*.22),.2);
  d=smx(d,-(length(a-vec3(.88,.20,.42))-.15-GAUNT*.08),.18);
  // eye sockets
  d=smx(d,-ell(a-vec3(.29,.075,.86),vec3(.215,.165+GAUNT*.05,.25+GAUNT*.05)),.10);
  // brow ridge follows the frown
  d=sm(d,cap(a,vec3(.08,.245+BROWI*.085,.785),vec3(.50,.27+BROWO*.075,.55),.07+GAUNT*.012),.09);
  // nose
  if(uId==ROT){
    d=smx(d,-ell(a-vec3(.055,-.17,.82),vec3(.085,.15,.24)),.05);
  }else{
    float n=cap(p,vec3(0.,.15,.76),vec3(.015,-.17,.955),.066);
    n=sm(n,length(p-vec3(.012,-.185,.945))-.098,.08);
    n=sm(n,length(a-vec3(.092,-.215-SNEER*-.02,.87))-.066,.06);
    n=smx(n,-ell(a-vec3(.048,-.262,.95),vec3(.030,.036,.06)),.03);
    d=sm(d,n,.07);
  }
  // naso-labial fold and eye bags
  float fold=.012+.026*max(SMILE,0.)+.02*abs(SNEER)+.012*GAUNT;
  d=smx(d,-cap(a,vec3(.15,-.20,.90),vec3(.345+.05*SMILE,-.47+.05*SMILE,.70),fold),.07);
  d=sm(d,ell(a-vec3(.285,-.075,.70),vec3(.125,.035,.08)),.05);
  // lids: shell around the eyeball with an almond opening
  float lid=s<0.?LIDL:LIDR;
  bool noEye=uId==ROT&&s>0.;
  if(!noEye){
    vec3 e=a-EYE;
    float x=e.x/.168;
    float o=.092*lid*(1.-x*x);
    float mid=.012-.02*(1.-min(lid,1.))-.012*e.x*sign(BROWO+.01);
    float op=max(e.y-mid-o*1.05,-(e.y-mid)-o*.85);
    float shell=max(length(e)-ER-.03,-op-.006);
    if(uId==ROT)shell=max(shell,-(e.y-.02));
    d=sm(d,shell,.035);
  }else{
    d=smx(d,-ell(a-vec3(.29,.06,.72),vec3(.17,.15,.34)),.05);
  }
  // ears
  if(uId!=PSYCHO){
    float er=ell(a-vec3(.78,.03,-.08),vec3(.075,.20,.125));
    er=smx(er,-ell(a-vec3(.845,.045,-.02),vec3(.05,.13,.075)),.03);
    if(uId==REV)er=smx(er,p.y-.05+p.x*.2,.02);
    d=sm(d,er,.05);
  }
  // lips + opening
  float w,h;vec3 m=mouthP(p,w,h);
  float lip=ell(m-vec3(0.,0.,.03),vec3(w+.055,h+.058+.012*FAT,.165));
  if(uId==REV||uId==ROT)lip+=.028;
  d=sm(d,lip,.06);
  d=smx(d,-ell(m,vec3(w,h,.42)),.028);
  if(uId==CLOWN&&GORE>.2){ // torn cheeks
    vec3 c=a-vec3(.30,-.40-JAW*.1,.70);
    d=smx(d,-(cap(c,vec3(0.),vec3(.26,.17,-.20),.018+JAW*.03)),.03);
  }
  if(uId==ROT){ // decayed half sinks to the bone
    float edge=p.x+.10*sin(p.y*7.)+.07*sin(p.y*17.+1.);
    d+=.034*smoothstep(.02,.10,edge);
  }
  // open cheek wound
  if(WOUND*GORE>.55&&uId!=PLAGUE)d=smx(d,-(ell(p-vec3(-.45,-.37,.60),vec3(.17,.10,.20)*(WOUND*GORE*1.6-.75))),.03);
  return d;
}

float teethD(vec3 p){
  float w,h;vec3 m=mouthP(p,w,h);
  float bend=m.x*m.x*.95;
  float best=1e3;
  float pitch=uId==CLOWN||uId==REV?.062:.074;
  float n=clamp(floor(m.x/pitch+.5),-4.,4.);
  float zz=p.z-.655+p.x*p.x*1.45;
  for(int k=0;k<2;k++){
    float up=k==0?1.:-1.;
    float r=h1(n+float(k)*17.+3.),r2=h1(n*3.1+float(k)*9.);
    if(r2<.16&&uId!=CLOWN)continue;
    float len=.055+.045*r+(uId==REV?.03:0.)+(uId==CLOWN?.035:0.)+(uId==ROT?.035:0.);
    float edge=up*(JAW*.19+.012);
    float cy=edge-up*(len*.5-.03);
    vec3 t=vec3(m.x-n*pitch,(p.y+.455+JAW*.19-SMILE*.35*m.x*m.x)-cy,zz);
    t.xy=rot((r-.5)*.5)*t.xy;
    float tw=.030+.006*r;
    if(uId==CLOWN||uId==REV)tw*=clamp(.42+up*t.y/len*1.15+.35,.12,1.);
    best=min(best,box(t,vec3(tw,len*.5,.026),.012));
  }
  return best;
}
float gumD(vec3 p){
  float z=p.z-.615+p.x*p.x*1.45;
  float y=p.y+.455-SMILE*.35*p.x*p.x;
  float a=length(vec2(y-.028,z))-.05;
  float b=length(vec2(y+JAW*.38+.045,z))-.05;
  return max(min(a,b),abs(p.x)-.36);
}
float tongueD(vec3 p){
  float J=JAW;
  vec3 a=vec3(0.,-.55-J*.26,.25),b=vec3(TONGX*.10,-.53-J*.22+.03*TONGUE,.64+.20*TONGUE);
  vec3 c=b+vec3(TONGX*.17,-.27*TONGUE+.05*abs(TONGX)*TONGUE+.02*sin(uT*5.)*TONGUE,.05*TONGUE);
  vec3 q=p;
  float d=cap(q,a,b,.085);
  if(TONGUE>.05)d=sm(d,cap(q,b,c,.07-.012*TONGUE),.06);
  d=smx(d,-cap(q,a+vec3(0,.095,0),c+vec3(0,.055,.04),.018),.03);
  return d;
}

vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
// 1 skin 2 eye 3 tooth 4 gum 5 tongue 6 hair 7 cloth 8 leather 9 glass 10 metal 11 maggot 12 red nose 13 thread
vec2 map(vec3 w0){
  vec3 p=uHead*(w0-vec3(0.,-.25,-.1))+vec3(0.,.25,.1);
  vec2 r=vec2(1e3,0.);
  // neck + shoulders stay with the seat
  float nk=cap(w0,vec3(0.,-.6,-.12),vec3(0.,-1.5,-.3),.33+FAT*.17-GAUNT*.05);
  if(uId==REV||uId==ROT)nk+=.02*sin(w0.x*24.)*smoothstep(.3,0.,abs(w0.x));
  float cl=ell(w0-vec3(0.,-1.92,-.25),vec3(1.32+FAT*.2,.64,.62));
  cl=sm(cl,length(vec2(length(w0.xz-vec2(0.,-.18))-.44-FAT*.14,w0.y+1.30))-.085,.1);
  r=U(r,vec2(cl,7.));
  float bound=length(p-vec3(0.,-.05,.0))-1.62;
  if(uId==PLAGUE)bound=length(p-vec3(0.,.0,.35))-1.95;
  if(bound>.35)return U(r,vec2(min(nk,bound),1.));
  if(uId==PLAGUE){
    vec3 a=vec3(abs(p.x),p.yz);
    float d=ell(p-vec3(0.,.22,-.08),vec3(.80,.92,.86));
    d=sm(d,ell(p-vec3(0.,-.45,.05),vec3(.60,.55,.62)),.2);
    float t=clamp((p.z-.55)/1.25,0.,1.);
    float by=-.16-.42*t*t-DEAD*.12*t;
    float br=mix(.31,.035,pow(t,.8));
    vec2 bq=vec2(p.x,(p.y-by)*(1.-.12*t));
    float bk=max(length(bq)-br,max(.35-p.z,p.z-1.82));
    bk=max(bk*.8,-1.);
    d=sm(d,bk,.10);
    d+=.012*smoothstep(.02,.0,abs(p.x))*step(.6,p.z);
    d=smx(d,-(length(a-vec3(.33,.12,.86))-.16),.05);
    r=U(r,vec2(d,8.));
    vec3 g=a-vec3(.33,.12,.735);g.xz=rot(.42)*g.xz;
    r=U(r,vec2(length(vec2(length(g.xy)-.185,g.z))-.042,10.));
    r=U(r,vec2(max(length(g-vec3(0.,0.,-.23))-.28,length(g.xy)-.175),9.));
    // hat and hood
    float hat=length(p.xz-vec2(0.,-.12));
    float bm=max(abs(p.y-.74-.10*sin(atan(p.x,p.z)*2.+1.)*hat*.6)-.03,hat-1.28);
    bm=min(bm,max(max(p.y-1.55,.7-p.y),hat-.66+.10*(p.y-.7)));
    r=U(r,vec2(bm*.85,6.));
    float hd=max(ell(p-vec3(0.,-.12,-.22),vec3(1.02,1.12,.98)),-ell(p-vec3(0.,.05,.75),vec3(.76,.92,.98)));
    r=U(r,vec2(hd+.02*sin(p.x*9.+p.y*4.),7.));
    return r;
  }
  float sk=skinD(p);
  sk=sm(sk,nk,.12);
  r=U(r,vec2(sk,1.));
  vec3 a=vec3(abs(p.x),p.yz);
  if(!(uId==ROT&&p.x>0.))r=U(r,vec2(length(a-EYE)-ER,2.));
  float zone=length((p-vec3(0.,-.60,.6))*vec3(1.,.9,1.))-.62;
  if(zone<.12){
    if(GORE>-1.){
      r=U(r,vec2(teethD(p)*.8,3.));
      r=U(r,vec2(gumD(p)*.8,4.));
      if(JAW>.07||TONGUE>.05)r=U(r,vec2(tongueD(p),5.));
    }
  }
  if(uId==BUTCHER){
    vec3 h=p-vec3(.60,-.40,.60);h.xz=rot(.7)*h.xz;
    float hk=length(vec2(length(h.xy-vec2(0.,-.07))-.105,h.z))-.016;
    r=U(r,vec2(max(hk,h.y-.02+h.x*.2),10.));
  }
  if(uId==ROT){
    for(int i=0;i<7;i++){
      float f=float(i);
      vec3 c=i<5?vec3(.29+.10*sin(f*2.4+uT*.9),.02+.075*cos(f*1.9+uT*.7),.66+.03*sin(f+uT))
                :vec3(.42+.05*sin(f+uT*.8),-.36+.05*cos(f*3.+uT),.66);
      float an=f*1.7+sin(uT*2.6+f)*.8;
      vec3 dir=vec3(cos(an),sin(an),.25)*.035;
      r=U(r,vec2(cap(p,c-dir,c+dir,.021+.004*sin(uT*7.+f+p.y*70.)),11.));
    }
  }
  if(uId==PSYCHO){
    float w,h;vec3 m=mouthP(p,w,h);
    float px=.072;float n=clamp(floor(m.x/px+.5),-3.,3.);
    vec3 t=vec3(m.x-n*px-m.y*.18*(h1(n)-.5),m.y,m.z-.17-.012*cos(m.y*20.));
    r=U(r,vec2(box(t,vec3(.0095,h+.062,.012),.008)*.9,13.));
    // staples along the scalp seam
    vec3 q=p-vec3(.16,.5,0.);
    float sy=clamp(floor((p.y-.32)/.11+.5),0.,5.);
    float zc=sqrt(max(0.,1.-pow((p.y-.38)/.80,2.)-pow(p.x/.78,2.)))*.88-.12;
    if(p.z>.1)r=U(r,vec2(box(vec3(p.x+.17-.03*sin(p.y*9.),p.y-.32-sy*.11,p.z-zc-.004),vec3(.055,.011,.016),.006)*.7,10.));
  }
  if(uId==CLOWN){
    r=U(r,vec2(length(p-vec3(.012,-.175,1.0))-.135,12.));
    float hr=length((a-vec3(.80,.42,-.18))*vec3(1.05,.9,.9))-.36;
    hr=min(hr,length(a-vec3(.72,.80,-.25))-.22);
    hr+=.09*(vn(p*7.)-.5)+.05*sin(p.y*30.+sin(p.x*22.)*2.)*.5;
    r=U(r,vec2(hr*.6,6.));
  }
  if(uId==REV){
    float ang=atan(p.x,p.z+.1);
    float sh=ell(p-vec3(0.,.30,-.16),vec3(.93,.98,.98));
    sh=min(sh,max(length(p.xz-vec2(0.,-.2))-.86-.06*sin(p.y*3.),max(p.y-.3,-1.7-p.y)));
    float open=ell(p-vec3(.05,-.22,.86),vec3(.52+.04*sin(p.y*9.),1.02,.92));
    sh=smx(sh,-open,.05);
    sh+=.022*sin(ang*42.+sin(p.y*4.)*1.5)+.012*sin(ang*97.);
    r=U(r,vec2(sh*.62,6.));
    // wet strands stuck across the face
    float st=min(cap(p,vec3(-.10,.95,.66),vec3(-.24,-.30,.93),.017),cap(p,vec3(-.24,-.30,.93),vec3(-.16,-.95,.66),.014));
    st=min(st,cap(p,vec3(.24,.92,.62),vec3(.43,-.15,.77),.02));
    r=U(r,vec2(st,6.));
  }
  return r;
}

float boil(vec3 p,out float core){
  vec3 q=p*4.6;vec3 i=floor(q);float best=9.;
  float h=h3(i+SEED);
  vec3 c=i+.5+.3*(vec3(h3(i+1.7),h3(i+2.9),h3(i+4.1))-.5);
  if(h>.80)best=length(q-c);
  core=smoothstep(.13,.05,best);
  return smoothstep(.34,.08,best);
}
float veins(vec3 p){
  vec3 q=p*3.4+vec3(fbm(p*3.)*1.6);
  float v=1.-abs(2.*vn(q)-1.);
  return smoothstep(.90,.99,v);
}
float bumpH(vec3 p){
  float b=vn(p*34.)*.0055+vn(p*15.)*.010+vn(p*6.)*.018;
  float fz=smoothstep(.30,.42,p.y)*smoothstep(.95,.6,p.y)*step(0.,p.z);
  b+=fz*sin((p.y+.03*cos(p.x*5.))*46.)*.0045*clamp(.15+abs(BROWI)*1.1,0.,1.);
  float gl=smoothstep(.13,.0,abs(p.x))*smoothstep(.12,.26,p.y)*smoothstep(.52,.34,p.y);
  b+=gl*sin(p.x*75.)*.012*max(-BROWI,0.);
  vec3 e=vec3(abs(p.x)-.285,p.y-.07,0.);
  float rr=length(e.xy*vec2(1.,1.35));
  b+=smoothstep(.40,.24,rr)*smoothstep(.17,.21,rr)*sin(rr*105.)*.0016;
  b+=veins(p)*.010*VEIN;
  float c;b+=boil(p,c)*.03*GORE;
  if(uId==ROT)b+=smoothstep(.02,.12,p.x+.1*sin(p.y*7.))*vn(p*22.)*.02;
  if(uId==CLOWN){float k=abs(vn(p*9.)-.5);b-=smoothstep(.035,.0,k)*.010;}
  return b;
}

float bloodMask(vec3 p){
  float n=fbm(p*vec3(5.2,1.7,3.2)+vec3(SEED,uT*.018,0.));
  float s=vn(p*13.+SEED);
  float low=smoothstep(.55,-.75,p.y)*.10;
  float m=smoothstep(.72,.78,n*.78+s*.12+low+BLOOD*.40);
  float dr=0.;
  // drips run down from the mouth corners, brow and nose
  float x=abs(p.x);
  dr=max(dr,smoothstep(.030,.014,abs(x-.29-.02*sin(p.y*13.)))*smoothstep(-.40,-.46,p.y)*step(.35,BLOOD+DROOL*.4));
  return clamp(max(m,dr*.9),0.,1.);
}

struct S{vec3 c;float gloss;float sss;};
S skin(vec3 p,vec3 n){
  S s;
  float f=fbm(p*3.3+SEED);
  vec3 c=uSkin;
  c=mix(c,c*vec3(1.05,.66,.60),smoothstep(.40,.75,f)*.65);
  c=mix(c,c*vec3(.62,.72,.60),smoothstep(.55,.25,f)*.45);
  c*=.86+.28*vn(p*26.);
  vec3 a=vec3(abs(p.x),p.yz);
  float eye=length((a.xy-vec2(.285,.055))*vec2(1.,1.2));
  c=mix(c,vec3(.36,.075,.085),smoothstep(.235,.165,eye)*.85*step(.2,p.z));
  c=mix(c,vec3(.17,.10,.15),smoothstep(.34,.20,length((a.xy-vec2(.27,-.045))*vec2(1.,1.5)))*(.45+.3*GAUNT)*step(.2,p.z));
  c=mix(c,c*vec3(1.22,.62,.55),smoothstep(.22,.05,length(p-vec3(0.,-.2,.95)))*.6);
  c=mix(c,c*vec3(1.15,.7,.62),smoothstep(.70,.80,a.x)*.5);
  float v=veins(p);
  float va=smoothstep(.2,.55,p.y)+smoothstep(.45,.7,a.x)+smoothstep(-.7,-1.,p.y);
  vec3 vc=uId==REV||uId==PSYCHO?vec3(.13,.09,.24):vec3(.30,.06,.13);
  c=mix(c,vc,v*clamp(.16+VEIN*.75,0.,.9)*clamp(va,.25,1.));
  s.gloss=.22+.5*SWEAT;
  s.sss=1.;
  // stubble / eyebrows
  if(uId==BUTCHER){
    float st=smoothstep(-.18,-.5,p.y)*step(-.95,p.y)*step(.0,p.z);
    c=mix(c,vec3(.08,.06,.055),st*step(.55,vn(p*46.))*.65);
    float br=cap(a,vec3(.07,.285+BROWI*.085,.84),vec3(.47,.31+BROWO*.075,.60),.048);
    c=mix(c,vec3(.05,.035,.03),smoothstep(.025,-.01,br)*step(.36,vn(p*vec3(48.,30.,30.))));
    float sc=abs(p.x-.18+.06*sin(p.y*8.));float sr=step(.30,p.y);
    c=mix(c,vec3(.33,.05,.05),smoothstep(.022,.008,sc)*sr);
    c=mix(c,vec3(.04,.03,.03),sr*step(sc,.055)*step(.70,fract(p.y*13.)));
  }
  if(uId==ROT){
    float e=p.x+.10*sin(p.y*7.)+.07*sin(p.y*17.+1.);
    float bone=smoothstep(.055,.095,e);
    float rim=smoothstep(-.05,.05,e)*(1.-bone);
    vec3 bc=mix(vec3(.62,.54,.36),vec3(.28,.20,.11),smoothstep(.35,.75,fbm(p*6.)));
    bc=mix(bc,vec3(.12,.05,.03),smoothstep(.04,.0,abs(vn(p*7.)-.5))*.8);
    c=mix(c,vec3(.15,.19,.08),smoothstep(.45,.75,fbm(p*4.+9.))*.75);
    c=mix(c,vec3(.36,.035,.03),rim);
    c=mix(c,bc,bone);
    s.gloss=mix(s.gloss+.35*rim,.35,bone);s.sss=1.-.7*bone;
  }
  if(uId==PSYCHO){
    float se=min(abs(p.x+.17-.03*sin(p.y*9.)),min(abs(p.y-.26-.10*p.x+.02*sin(p.x*13.)),abs(p.y+.24+.35*(p.x-.1))+step(p.x,.12)));
    float pa=step(-.17,p.x)+2.*step(.26+.1*p.x,p.y);
    vec3 tint=pa<.5?vec3(1.12,.88,.74):pa<1.5?vec3(.86,.96,.88):pa<2.5?vec3(.92,.80,.84):vec3(1.15,1.02,.80);
    c*=tint;
    c=mix(c,vec3(.24,.03,.035),smoothstep(.034,.010,se));
    c=mix(c,vec3(.02),step(se,.040)*step(.74,fract((p.y+p.x)*15.))*step(.004,se));
    s.gloss+=.10;
  }
  if(uId==CLOWN){
    float cr=smoothstep(.030,.006,abs(vn(p*9.)-.5));
    float peel=smoothstep(.60,.70,fbm(p*5.+4.));
    vec3 pt=mix(vec3(.66,.62,.54),vec3(.34,.29,.22),smoothstep(.3,.7,fbm(p*6.)));
    vec3 face=mix(pt,c*vec3(.72,.46,.42),max(cr*.85,peel*.9));
    float fr=smoothstep(-.15,.1,p.z);
    c=mix(c,face,fr);
    float di=abs(a.x-.285)/.11+max(p.y-.07,-(p.y-.07)*.62)/.27;
    c=mix(c,vec3(.03,.035,.07),smoothstep(1.06,.92,di+.16*(fbm(p*9.)-.5))*fr);
    float ru=smoothstep(.026,.008,abs(a.x-.30-.03*sin(p.y*11.)))*smoothstep(.0,-.08,p.y)*smoothstep(-.42,-.30,p.y);
    c=mix(c,vec3(.03,.03,.06),ru*.85);
    float w,h;vec3 m=mouthP(p,w,h);
    float mk=length(m.xy/vec2(w+.20,h+.125+.03*fbm(p*8.)));
    c=mix(c,vec3(.52,.015,.03),smoothstep(1.06,.94,mk)*fr);
    vec3 cc=a-vec3(.30,-.40-JAW*.1,.70);
    c=mix(c,vec3(.30,.0,.01),smoothstep(.065,.03,cap(cc,vec3(0.),vec3(.26,.17,-.20),.0))*GORE);
  }
  if(uId==REV){
    c=mix(c,vec3(.16,.20,.24),smoothstep(.45,.75,fbm(p*2.6+2.))*.6);
    c=mix(c,vec3(.10,.03,.09),smoothstep(.60,.80,fbm(p*4.4+6.))*.7);
    s.gloss=.72;
  }
  // lips
  if(uId!=CLOWN&&uId!=ROT){
    float w,h;vec3 m=mouthP(p,w,h);
    float l=length(m.xy/vec2(w+.055,h+.052));
    vec3 lc=uId==REV?vec3(.10,.07,.13):uId==PSYCHO?vec3(.30,.09,.09):vec3(.40,.10,.09);
    lc=mix(lc,vec3(.12,.02,.02),step(.62,vn(vec3(p.x*60.,p.y*8.,1.)))*.7);
    c=mix(c,lc,smoothstep(1.10,.90,l)*step(.3,p.z)*.85);
    s.gloss=mix(s.gloss,.7,smoothstep(1.1,.9,l));
  }
  // boils with pus
  float core;float bo=boil(p,core)*GORE*(uId==ROT&&p.x>0.?0.:1.);
  c=mix(c,vec3(.42,.07,.05),bo*.75);
  c=mix(c,vec3(.80,.72,.26),core*GORE*(uId==CLOWN?.6:1.));
  s.gloss=max(s.gloss,core*.9);
  c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.80,.95,.92)*1.02,PALE*.72);
  // bruised eye, brow gash, open cheek
  float wd=WOUND*GORE;
  c=mix(c,vec3(.14,.03,.13),smoothstep(.36,.16,length((p.xy-vec2(.30,.03))*vec2(1.,1.2)))*smoothstep(.2,.7,wd)*.8*step(.2,p.z));
  float ga=abs(p.y-.44-.35*(p.x+.22)+.02*sin(p.x*30.))+max(0.,abs(p.x+.25)-.22);
  float gash=smoothstep(.040,.012,ga)*smoothstep(.12,.35,wd)*step(.0,p.z);
  c=mix(c,vec3(.33,.015,.02),gash);
  float ck=length((p.xy-vec2(-.45,-.37))*vec2(1.,1.65))+.030*(vn(p*22.)-.5)+max(0.,.35-p.z);
  float cr2=smoothstep(.55,.85,wd);
  float open=smoothstep(.17,.14,ck)*cr2;
  vec3 fib=mix(vec3(.22,.012,.016),vec3(.46,.10,.08),vn(vec3(p.x*11.+p.y*9.,p.y*46.-p.x*20.,2.)));
  float mol=smoothstep(.030,.018,abs(p.y+.372))*step(.16,fract(p.x*15.))*smoothstep(.13,.10,ck);
  fib=mix(fib,vec3(.50,.40,.20),mol);
  c=mix(c,fib,open);
  c=mix(c,vec3(.07,.0,.008),smoothstep(.20,.165,ck)*smoothstep(.13,.165,ck)*cr2);
  s.gloss=max(s.gloss,max(gash,open)*.95);
  c=mix(c,c*vec3(.16,.14,.13),smoothstep(.62-.35*SOOT,.78-.30*SOOT,fbm(p*2.7+11.))*SOOT);
  // dried then fresh blood
  float dry=smoothstep(.74,.80,fbm(p*vec3(6.,3.4,5.)+20.)*.85+STAIN*.36)*GORE;
  c=mix(c,vec3(.13,.025,.015),dry*.85);
  float b=bloodMask(p)*GORE;
  float nb=smoothstep(.030,.012,abs(abs(p.x-.012)-.05-.012*sin(p.y*22.)))*smoothstep(-.25,-.27,p.y)*smoothstep(-.28-.45*NOSEB,-.24-.40*NOSEB,p.y)*step(.5,p.z)*step(.03,NOSEB);
  b=max(b,nb*GORE);
  c=mix(c,mix(vec3(.10,.001,.004),vec3(.30,.004,.008),vn(p*8.)),b*.95);
  s.gloss=max(s.gloss,b);
  s.sss*=1.-b*.6;
  // sweat beads
  float sw=vn(p*vec3(30.,17.,30.)+vec3(0.,uT*.5,0.));
  s.gloss=max(s.gloss,smoothstep(.74,.82,sw)*SWEAT*1.2);
  s.c=c;
  return s;
}

vec3 eyeCol(vec3 n,float side,out float gloss){
  float lz=uId==PSYCHO||DEAD>.5?side*.10*(.4+DEAD):0.;
  vec3 g=normalize(vec3(GX*.52+lz+.03*side*-1.,GY*.44-DEAD*.05*side,1.));
  vec3 t=normalize(cross(vec3(0,1,0),g)),b=cross(g,t);
  float ca=dot(n,g);
  float r=acos(clamp(ca,-1.,1.));
  float an=atan(dot(n,b),dot(n,t));
  vec3 c=vec3(.70,.63,.50);
  c=mix(c,vec3(.62,.30,.20),smoothstep(.55,1.25,r)*.8);
  float v=1.-abs(2.*vn(n*7.+side*3.+vec3(fbm(n*6.)*2.))-1.);
  c=mix(c,vec3(.50,.02,.03),smoothstep(.80,.97,v)*smoothstep(.40,.95,r)*(.55+.45*VEIN));
  float ir=.50;
  float pr=clamp(.10+PUPIL*.30,.07,.44);
  vec3 ic=uEye*(.55+.7*vn(vec3(an*7.,r*9.,side)));
  ic*=mix(1.25,.45,smoothstep(pr,ir,r));
  c=mix(c,ic,smoothstep(ir+.03,ir-.02,r));
  c=mix(c,c*.18,smoothstep(.09,.0,abs(r-ir))*.8);
  float pu=uId==CLOWN?length(vec2(dot(n,t)*3.4,dot(n,b))):r;
  c=mix(c,vec3(.004),smoothstep(pr+.03,pr-.01,pu));
  if(uId==REV)c=mix(c,vec3(.56,.60,.60),.62*smoothstep(.85,.2,r));
  c=mix(c,vec3(.46,.48,.46),DEAD*.45*smoothstep(.8,.2,r));
  c=mix(c,vec3(.42,.0,.01),smoothstep(.45,1.,WOUND)*.5*GORE*smoothstep(.45,.75,r));
  gloss=1.4*(1.-DEAD*.75);
  return c;
}

vec3 bg(vec2 uv){
  vec3 c=mix(vec3(.020,.016,.020),vec3(.052,.030,.034),smoothstep(-1.,1.,uv.y));
  // windows left and right with passing street lights
  float side=smoothstep(.62,.80,abs(uv.x))*smoothstep(-.55,-.30,uv.y);
  float st=fract(abs(uv.x)*.6+uv.y*.05-uT*(.15+SPEED*2.2));
  c+=side*(uUnder*.25+vec3(.9,.55,.25)*smoothstep(.12,.0,abs(st-.5))*(.25+SPEED*.6));
  // head rest
  vec2 q=abs(uv-vec2(0.,.10))-vec2(.52,.60);
  float hr=length(max(q,0.))+min(max(q.x,q.y),0.)-.12;
  c=mix(c,vec3(.030,.024,.026)*(1.+.6*smoothstep(-.1,.0,hr)),smoothstep(.02,-.02,hr));
  return c;
}

float bayer(ivec2 q){int x=q.x&3,y=q.y&3;int m=(x^y);int v=((m&1)<<3)|((y&1)<<2)|((m&2))|((y&2)>>1);return (float(v)+.5)/16.;}

void main(){
  vec2 uv=(gl_FragCoord.xy*2.-uRes)/uRes.y;
  vec3 ro=vec3(0.,uId==PLAGUE?-.12:-.24,5.4);
  vec3 rd=normalize(vec3(uv*(uId==PLAGUE?.248:.234),-1.));
  float t=uId==PLAGUE?2.9:3.7,m=0.,sh=1.,st=.05,ao=1.;
  vec3 w=ro,N=vec3(0.),L=normalize(vec3(-.60,.72,.40));
  int phase=0,k=0;
  // march, normal, shadow and occlusion share one map() call: the compiler inlines it only once
  for(int i=0;i<74;i++){
    vec3 e=.5773*(2.*vec3(float(((k+3)>>1)&1),float((k>>1)&1),float(k&1))-1.);
    float ah=.05+.10*float(k);
    vec3 q=phase==0?ro+rd*t:phase==1?w+e*.004:phase==2?w+N*.02+L*st:w+N*ah;
    vec2 h=map(q);
    if(phase==0){
      if(h.x<.0009*t){m=h.y;w=q;phase=1;}
      else{t+=h.x*.84;if(t>7.4||i>56)break;}
    }else if(phase==1){
      N+=e*h.x;k++;
      if(k>3){N=normalize(N);phase=2;k=0;}
    }else if(phase==2){
      sh=min(sh,8.*h.x/st);st+=clamp(h.x,.04,.22);k++;
      if(k>8||st>1.6||sh<.02){phase=3;k=0;}
    }else{
      ao-=(ah-h.x)*(1.5/(1.+float(k)*1.4));k++;
      if(k>2)break;
    }
  }
  sh=clamp(sh,0.,1.);ao=clamp(ao,.08,1.);
  vec3 col=bg(uv);
  if(m>.5){
    vec3 p=uHead*(w-vec3(0.,-.25,-.1))+vec3(0.,.25,.1);
    vec3 n=uHead*N;
    S s;s.c=vec3(.5);s.gloss=.3;s.sss=0.;
    float emi=0.;
    if(m<1.5){
      bool neck=p.y<-1.02;
      vec3 gr=vec3(0.);
      for(int i=0;i<4;i++){
        vec3 e=.5773*(2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.);
        gr+=e*bumpH(p+e*.011);
      }
      gr*=.75/.011;
      n=normalize(n-(gr-n*dot(gr,n))*1.15);
      N=transpose(uHead)*n;
      s=skin(p,n);
      float mw,mh;vec3 mp=mouthP(p,mw,mh);
      float inside=length(mp.xy/vec2(mw,mh));
      if(inside<1.02&&mp.z<.12&&!neck){s.c=mix(vec3(.22,.02,.03),vec3(.02,.0,.002),smoothstep(.06,-.22,mp.z));s.gloss=.8;s.sss=.3;}
      if(uId==ROT&&p.x>0.&&length(p.xy-vec2(.29,.06))<.15&&p.z<.70){s.c=vec3(.07,.012,.012);s.gloss=.8;}
    }else if(m<2.5){
      float sd=p.x<0.?-1.:1.;
      vec3 en=normalize(vec3(p.x-sd*EYE.x,p.yz-EYE.yz));
      s.c=eyeCol(en,sd,s.gloss);s.sss=.2;
      float ls=smoothstep(.02,.12,.10*(sd<0.?LIDL:LIDR)-(p.y-EYE.y)+.03);
      s.c*=mix(.35,1.,ls);
    }else if(m<3.5){
      float r=vn(vec3(floor(p.x/.074+.5)*3.,p.y>-.46-JAW*.19?1.:7.,SEED));
      s.c=mix(vec3(.62,.50,.26),vec3(.30,.20,.08),smoothstep(.35,.8,r));
      s.c=mix(s.c,vec3(.10,.05,.02),step(.74,r)*.8);
      s.c=mix(s.c,vec3(.25,.02,.02),smoothstep(.45,.75,fbm(p*vec3(17.,9.,9.)))*(.25+.75*max(BLOOD,uId==BUTCHER?.65:0.))*GORE);
      s.gloss=.85;s.sss=.3;
    }else if(m<4.5){
      s.c=mix(vec3(.36,.07,.09),vec3(.16,.03,.06),smoothstep(.4,.7,fbm(p*14.)));s.gloss=1.;s.sss=.6;
    }else if(m<5.5){
      s.c=mix(vec3(.46,.12,.14),vec3(.42,.34,.26),smoothstep(.45,.75,fbm(p*vec3(20.,12.,12.)))*.7);
      s.c=mix(s.c,vec3(.34,.0,.01),smoothstep(.4,.6,fbm(p*9.+uT*.1))*BLOOD*GORE);
      if(uId==REV||DEAD>.5)s.c=mix(s.c,vec3(.17,.10,.20),.7);
      s.gloss=1.1;s.sss=.7;
    }else if(m<6.5){
      s.c=uHair*(.6+.9*vn(p*vec3(26.,5.,26.)));s.gloss=uId==REV?.9:.25;
      if(uId==PLAGUE){s.c=uHair*(.8+.6*vn(p*20.));s.gloss=.2;}
    }else if(m<7.5){
      s.c=uCloth*(.65+.5*vn(w*vec3(30.,30.,30.))*(.7+.3*sin(w.x*70.)*sin(w.y*70.)));
      float bb=smoothstep(.56,.66,fbm(w*vec3(3.2,1.7,3.)+4.)+(BLOOD+STAIN)*.10+(uId==BUTCHER?.07:0.));
      s.c=mix(s.c,vec3(.20,.008,.012),bb*GORE);s.gloss=.12+.6*bb;
    }else if(m<8.5){
      s.c=uSkin*(.45+.9*fbm(p*9.));
      s.c=mix(s.c,s.c*.25,smoothstep(.02,.0,abs(vn(p*11.)-.5))*.8);
      float seam=abs(p.x);s.c=mix(s.c,vec3(.03,.02,.02),smoothstep(.022,.010,seam)*step(.45,p.z));
      s.c=mix(s.c,vec3(.48,.44,.36),step(seam,.055)*step(.72,fract(p.z*11.+p.y*2.))*step(.55,p.z)*step(.012,seam)*.9);
      float pus=smoothstep(.62,.70,fbm(p*vec3(7.,2.5,7.)+2.)+.05);
      s.c=mix(s.c,vec3(.42,.44,.12),pus*.7*GORE);
      float b=bloodMask(p)*GORE;s.c=mix(s.c,vec3(.24,.004,.01),b);
      s.gloss=max(max(.42,b),pus*.8);
    }else if(m<9.5){
      float sd=p.x<0.?-1.:1.;
      vec2 g=vec2(p.x-sd*.33,p.y-.12);
      float lid=sd<0.?LIDL:LIDR;
      vec3 en=normalize(vec3(g*5.4,1.));float gg;
      vec3 ec=eyeCol(en,sd,gg);
      float o=.115*lid*(1.-pow(g.x/.17,2.));
      vec3 flesh=mix(vec3(.26,.08,.07),vec3(.30,.27,.10),fbm(p*12.));
      ec=mix(flesh,ec,smoothstep(.012,-.006,abs(g.y)-o));
      ec=mix(ec,vec3(.52,.50,.18),smoothstep(.02,.0,abs(abs(g.y)-o))*.55*GORE);
      float fog=smoothstep(.35,.8,fbm(vec3(g*9.,uT*.05)))*(.22+.5*JAW);
      s.c=mix(ec,vec3(.30,.33,.30),fog);s.gloss=1.6;emi=.20;
      float b=bloodMask(p*1.3)*GORE;s.c=mix(s.c,vec3(.28,.0,.01),b*.8);
    }else if(m<10.5){
      s.c=mix(vec3(.34,.30,.26),vec3(.22,.09,.04),smoothstep(.4,.65,fbm(p*18.)));s.gloss=1.2;
    }else if(m<11.5){
      s.c=vec3(.74,.68,.50);s.gloss=.9;s.sss=1.;
    }else if(m<12.5){
      s.c=mix(vec3(.46,.01,.02),vec3(.20,.01,.01),smoothstep(.45,.65,fbm(p*9.)));s.gloss=1.1;
    }else{
      s.c=vec3(.030,.022,.022);s.gloss=.3;
    }
    vec3 V=-rd;
    float nl=dot(N,L);
    vec3 wrap=mix(vec3(0.),vec3(.30,.10,.06),s.sss);
    vec3 dif=clamp((vec3(nl)+wrap)/(1.+wrap),0.,1.);dif*=dif*.35+.65;
    dif*=mix(vec3(sh),vec3(1.),wrap*.55);
    vec3 lit=s.c*dif*vec3(2.10,1.72,1.36);
    vec3 U1=normalize(vec3(.30,-.82,.60));
    lit+=s.c*clamp(dot(N,U1)*.7+.3,0.,1.)*uUnder*.80*ao;
    vec3 R1=normalize(vec3(.86,.22,-.46));
    float rim=pow(clamp(1.-dot(N,V),0.,1.),2.2)*clamp(dot(N,R1)+.35,0.,1.);
    lit+=rim*vec3(.30,.46,.72)*.8*ao;
    lit+=s.c*vec3(.075,.07,.09)*ao;
    vec3 FL=normalize(vec3(sin(uT*9.)>0.?.9:-.9,.15,.55));
    lit+=(s.c*.9+.05)*clamp(dot(N,FL)*.8+.2,0.,1.)*uFlash*ao;
    float pw=mix(14.,150.,clamp(s.gloss*.75,0.,1.));
    float sp=pow(clamp(dot(N,normalize(L+V)),0.,1.),pw)*sh+.45*pow(clamp(dot(N,normalize(U1+V)),0.,1.),pw)*ao;
    lit+=sp*s.gloss*vec3(1.,.95,.88)*(.35+pw*.010);
    lit+=pow(clamp(dot(N,normalize(FL+V)),0.,1.),40.)*s.gloss*uFlash*.6;
    lit*=mix(vec3(1.),vec3(ao)*vec3(1.,.86,.82),.75);
    lit+=s.c*emi;
    col=lit;
  }
  // drool / blood string hanging from the lip, flies, breath
  col*=1.-.38*dot(uv*vec2(.80,.72),uv*vec2(.80,.72));
  float fl=step(.25,DEAD)*4.+(uId==ROT?3.:0.);
  for(int i=0;i<7;i++){
    if(float(i)>=fl)break;
    float f=float(i),a=uT*(1.9+f*.45)+f*2.2;
    vec2 q=vec2(cos(a)*(.42+.07*f)+sin(uT*11.+f)*.02,.12+sin(a*1.37)*(.36+.07*f));
    if(DEAD>.5&&i<2)q=vec2(-.12+.32*f+.02*sin(uT*.7+f),-.12-.10*f+.02*cos(uT*.9));
    vec2 dq=abs(uv-q)*uRes.y*.5;
    if(dq.x<1.1&&dq.y<.8)col=vec3(.004);
    else if(dq.x<2.0&&dq.y<1.6&&uv.y>q.y&&sin(uT*60.+f)>-.2)col=mix(col,vec3(.45,.5,.55),.45);
  }
  col=max(col,0.);
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.3,.55,.15))),col,.92);
  col=pow(clamp(col,0.,1.),vec3(1./2.05));
  col=clamp(floor(col*uLevels+bayer(ivec2(gl_FragCoord.xy)))/uLevels,0.,1.);
  outC=vec4(col,1.);
}`;
