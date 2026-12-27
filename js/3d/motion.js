'use strict';
const PineMotion=(()=>{
 const {sin,cos,PI,min,max}=Math,tau=PI*2;
 const cap=x=>min(1,max(x,0)),ease=x=>{const f=cap(x);return f*f*(3-2*f)};
 const offsets={worker:2.15,guard:2.33,bow:2.51,giant:2.35,rider:3.13,vanguard:2.57,sage:2.47,wolf:1.28,bear:1.65};
 // A planted foot moves backwards in model space exactly as fast as the
 // root moves forwards. Solve the two links against that point each frame.
 function legAngles(upper,lower,forward,down,sign=1){
   const cosKnee=(down*down+forward*forward-upper*upper-lower*lower)/(2*upper*lower);
   const knee=sign*Math.acos(max(-1,min(1,cosKnee)));
   const hip=Math.atan2(-forward,down)-Math.atan2(lower*sin(knee),upper+lower*cos(knee));
   return [hip,knee];
 }
 function pose(obj,k,t,walk=0,strike=-2,work=false,cast=0,cargo=false,phase=0,distance){
  const b=obj.poseMap;
  if(!b)return;
  const turn=(id,x=0,y=0,z=0)=>b[id].rotation.set(x,y,z,'YXZ');
  const pos=(id,x,y,z)=>{
    const bone=b[id],s=bone.userData.start;
    bone.position.set(s[0]+x,s[1]+y,s[2]+z);
  };
  const sine=sin(t*2.79+phase),pulse=sin(t*2.24+phase)*.013;
  if(work&&strike<0)strike=(t*1.43+phase)%1;
  const attack=strike>=0&&strike<1;
  // Normalized contact occurs at .48. Blend the wind-up and follow-through separately.
  const ready=attack?ease(strike/.31)*(1-ease((strike-.31)/.182)):0;
  const hit=attack?ease((strike-.301)/.179)*(1-ease((strike-.54)/.454)):0;
  const rider=k==='rider',giant=k==='giant',mage=k==='sage',bow=k==='bow',hero=k==='vanguard',miner=k==='worker';
  const freq=rider?2.27:k==='bear'?1.41:k==='wolf'?1.91:giant?1.38:miner?2.14:1.79;
  const reach=rider?.411:k==='wolf'?.257:k==='bear'?.284:.298;
  const gait=(distance==null?freq*t:distance/(reach*4))*tau+phase,step=sin(gait)*walk;
  const wave=Math.asin(sin(gait))*2/PI*walk;
  const lift=-.018*walk-reach*.268*wave*wave;
  if(rider||k==='wolf'||k==='bear'){
   const stride=gait;
   pos('spine',0,lift+pulse*.42+ready*.024,hit*.052);
   turn('spine',sin(stride*2)*walk*.042-ready*.111+hit*.066,0,walk*sin(stride)*.024);
   turn('muzzle',-.064+sine*.038+walk*cos(stride*2)*.073-ready*.46+hit*.215,cos(t*1.67+phase)*.083);
   turn('tail',sin(t*4.73)*.11-walk*.175,sin(t*3.24+phase)*.31);
   if(!rider)turn('jaw',.087+hit*.062+ready*.44+.034*sine);
   for(const i of [-1,1])for(const j of [-1,1]){
    const ang=stride+(i<0?PI:0)+(j<0?PI+(rider?.22:0):0);
    const drag=walk*max(0,cos(ang)),id=i+':'+j;
    const h=b['haunch'+id].position.y,offset=b['hock'+id].position.z;
    const pitch=b.spine.rotation.x;
    const down=h+b.spine.position.y-pitch*b['haunch'+id].position.z
       -drag*(rider?.197:.129)-(j>0?ready*.223:0);
    const forward=Math.asin(sin(ang))*2/PI*walk*reach+(j>0?ready*.176:0)+pitch*down;
    const a=Math.atan2(offset,h*.465),c=Math.atan2(offset,h*.535);
    const [hip,knee]=legAngles(Math.hypot(h*.465,offset),Math.hypot(h*.535,offset),forward,down,j);
    turn('haunch'+id,hip+a);
    turn('hock'+id,knee-a-c);
    turn('paw'+id,-hip-knee+c-pitch+drag*.214);
   }
   if(!rider)return;
  }
  const aim=bow&&attack?ease(strike/.27)*(1-ease((strike-.543)/.396)):0;
  const breathe=pulse*(mage?2.72:1);
  const lunge=hit*(giant?.154:.116);
  const heave=rider?lift-.041:mage?.142:-.039-.096*wave*wave;
  const drop=heave-.056*hit-.033*ready+breathe;
  pos('hips',.026*step,drop,lunge);
  turn('hips',0,-step*.095,step*.018);
  const twistBody=bow?-.211-.931*aim:rider?.016+hit*.166-ready*.234:.027-ready*.605+hit*.627;
  turn('body',.025+walk*.112+(bow?-.046*aim:hit*(mage?.088:rider?.141:.249)-ready*.132)+(miner?.107:giant?.049:0),-step*.274+twistBody,.017*sine+.036*hit);
  turn('head',-.078+sin(t*2+.4)*.031-walk*.066+hit*.028,step*.162+sin(t*1.48+phase)*.085-twistBody*(bow?.843:.772),-.034*sine);
  if(b.eye1){
    const blink=(t+phase*1.546)%4.893;
    const open=.094+.906*ease(Math.abs(blink-3.141)*11.91);
    b.eye1.scale.y=b['eye-1'].scale.y=open;
  }
  if(b.locks)turn('locks',walk*.281+sin(t*2.087+phase)*.031+cast*.14,step*.185,.067*sine);
  if(hero||mage)invoke(obj,k,t,cast);
  if(b.cape)turn('cape',.032+.065*sin(3.8*t+phase)+walk*.61+hit*.183,step*.093,step*.132+sin(2.1*t+phase)*.043);
  if(b.ore)b.ore.scale.setScalar(cargo?1:.0001);
  if(b.star)turn('star',.26*sin(t*1.17),sin(t*1.31)*.56,t*.513);
  for(const s of [-1,1]){
   const c=s*step,F=max(0,s*cos(gait))*walk;
   if(rider){
    turn('hip'+s,-.878,.02*s,.836*s);
    turn('knee'+s,1.07,.09*s,-.419*s);
    turn('ankle'+s,-.127,.336*s,-.314*s);
   }else if(mage){
    turn('hip'+s,.086+step*.057,0,-s*.018);
    turn('knee'+s,.132);b['ankle'+s].scale.setScalar(.76);
   }else{
    const roll=s*(giant?.184:.122);
    const stride=s*(reach*wave-.041)-lunge+(s===1?.216*hit:0);
    const down=(.638+drop-.166*F)/cos(roll);
    const [hip,knee]=legAngles(.315,Math.hypot(.311,.019),stride,down);
    turn('hip'+s,hip,.088*s,roll);
    turn('knee'+s,knee-.061);
    turn('ankle'+s,-hip-knee+.061+F*.122,0,-roll);
   }
   let u=.064+c*.462,d=-.539-Math.abs(c)*.113,out=s*(giant?.313:mage?.312:.224),twist=0;
   let weapon=.19,roll=.21,yaw=.05;
   if(s===-1){
    if(bow){
      u=-.234+c*.412-ready*1.031-hit*1.141;d=-.673+hit*.42-ready*.646;
      out=-.223-ready*.941;twist=.347-ready*.379;
    }else if(mage){
      u=-.145-ready*.58+hit*.066-cast*.46;
      d=-.827-.237*hit;out=-.567-.181*cast;
      weapon=.073-.39*ready+.713*hit+sin(t*1.61)*.047;roll=.109+.163*cast;
    }else if(rider){
      u=-.393-.719*hit+.073*step;d=-.695-.22*ready+.203*hit;out=-.618+.325*hit;
      weapon=.687+.72*hit-.381*ready;roll=.151-.094*hit;yaw=.023;
    }else{
      u-=.211+ready*1.953+hit*.978;
      d-=.196+ready*.18+hit*(-.254);
      out+=ready*(-.287)+hit*.204;
      weapon=.361-ready*1.333+hit*(giant?1.349:1.556);
      roll=(hero?.593:giant?.802:.567)+.035*sine+ready*.297-hit*.88;
      yaw=(hero?.161:.206)-.301*hit;
      if(hero&&cast){u-=.344*cast;weapon-=.266*cast;roll+=.246*cast}
      if(miner){
        u=.028+c*.485-ready*1.713-hit*1.09;d=-.427-ready*.691+hit*.087;
        weapon=.388-1.416*ready+1.792*hit;roll=.307-.317*hit;
        yaw=hit*.493;
      }
    }
   }else if(bow){
      u=-.267-c*.408-1.146*ready-.938*hit;
      d=-.625+.483*ready+.391*hit;
      out=.327-.21*ready;twist=-.093-.423*ready;
      weapon=.034;roll=-.335+.212*ready;yaw=-.153;
   }else if(hero&&cast){u=-.491-cast*1.498;d=-.48-cast*.339;out=.247+cast*.532;twist=-.217}
   else if(k==='guard'||rider){
      u=-.44-hit*.027+sine*.034;d=-.766+.091*step;
      out=.196;twist=-.33;
      weapon=-.095-.263*ready;roll=-.162;yaw=.368;
   }else if(mage){
      u=-.263-.81*hit-1.12*cast;d=-.638-.029*sine-.326*cast;
      out=.515+.152*sine+.482*cast;twist=-.274;
   }else if(miner){u=.129+c*.592-.29*ready;d=-.418-hit*.426;}
   else {u=.059+c*.319-1.144*ready+hit*.72;d=-.673+hit*.226;out+=ready*.303;}
   turn('arm'+s,u,twist,out);turn('elbow'+s,d);
   turn('hand'+s,0,0,0);
   if(b['gear'+s]){
     const q=b['arm'+s].quaternion.clone().multiply(b['elbow'+s].quaternion).invert();
     b['gear'+s].quaternion.setFromEuler(new THREE.Euler(weapon,yaw,roll,'YXZ')).premultiply(q);
   }
  }
  if(b.arrow){
   if(aim>0)drawBow(b,aim,ready);
   b.cord.scale.z=1+2.337*ready;
   b.arrow.scale.setScalar(hit>.11?.0001:1);
   pos('arrow',0,0,.268-ready*.402);
  }
 }
 // Two-link reach in torso space. The fingertips follow the nock while the
 // front arm extends. Keep the arrow level as the archer turns sideways.
 function drawBow(b,weight,pull){
   const {v}=Forge,down=v(0,-1,0);
   const front=v(.683,.428,.227),axis=v(.92,0,.392);
   for(const s of [1,-1]){
     const arm=b['arm'+s],lower=b['elbow'+s],target=front.clone();
     if(s<0){target.addScaledVector(axis,-.427-.398*pull);target.y+=.044}
     const d=target.sub(arm.position),len=min(.516,d.length());d.normalize();
     const elbow=v(s<0?-1:0,s<0?-.27:-1,s<0?-.27:0);
     elbow.addScaledVector(d,-elbow.dot(d)).normalize();
     const a=(len*len+.273**2-.244**2)/(2*len);
     elbow.multiplyScalar(Math.sqrt(max(0,.273**2-a*a))).addScaledVector(d,a);
     const upper=new THREE.Quaternion().setFromUnitVectors(down,elbow.clone().normalize());
     const fore=new THREE.Quaternion().setFromUnitVectors(down,d.multiplyScalar(len).sub(elbow).normalize());
     arm.quaternion.slerp(upper,weight);
     lower.quaternion.slerp(upper.invert().multiply(fore),weight);
     if(s>0)b.gear1.quaternion.slerp(fore.invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0,1.168,-.143))),weight);
   }
 }
 // Physical, rotating rings beneath the caster. Ground targeting and impact
 // use the referee's own coordinates instead of being part of this mesh.
 const circles=new Map();
 function invoke(o,k,t,power){
   if(!power){if(o.circle)o.circle.visible=false;return}
   if(!circles.has(k)){
     const sage=k==='sage',c=sage?'78ffcd!':'85dfff!',m=new Forge.Sculpt();
     m.ring(0,0,0,.952,.014,c,[-PI/2,0,0],48,5);
     m.ring(0,0,0,.798,.009,'ffdb73!',[-PI/2,0,0],48,4);
     for(let i=0;i<8;i++){
       m.at([0,0,0],[0,PI*i/4,0],()=>{
         m.oval(0,0,.942,.069,.043,.116,'ffedba!',5,4);
         if(sage){
           m.gem(0,.298+(i%3)*.193,1.002,.044,.134,c);
           m.rod([0,.114,1.002],[0,.278+(i%3)*.193,1.002],.008,c,4,.015);
         }else if(i%2===0){
           m.pipe([[0,0,.923,.024],[-.145,.421,.881,.031],[.021,.483,.814,.02],[-.102,.83,.851,.017],[.086,1.191,.905,.001]],c,5);
         }
         m.ring(0,0,0,1.072,.009,c,[-PI/2,0,0],9,4,.067,.646);
       });
     }
     circles.set(k,m.baked().geometry);
   }
   if(!o.circle){
     o.circle=new THREE.Mesh(circles.get(k),Forge.enamel);o.add(o.circle);
   }
   o.circle.visible=true;o.circle.position.y=.089;
   o.circle.rotation.y=t*(k==='sage'?1.437:-2.169);
   o.circle.scale.set(.547+power*.58,power,.547+power*.58);
 }
 return {pose,offsets};
})();
