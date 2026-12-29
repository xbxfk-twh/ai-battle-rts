'use strict';
// Seven orders of the valley. Gear is built around the actual attachment
// points used by the walk, swing, bow draw and mounted animations.
const PineUnits=(()=>{
 const {Sculpt,teams,tone,both,tau}=Forge,{pine,studs,leaf}=Armory;
 const ink='152033',shadow='222738',steel='5b718am',iron='34425cm',shine='ccdce5m',snow='e2e5e3m';
 const brass='bf762am',bronze='834122m',gold='ffd278m',leather='653924',strap='a06132',boots='3c2630';
 const pi=Math.PI;
 function cloth(m,p,length,w,style){
   // Folded panels, fully faced on both sides.
   const royal=style==='vanguard',sage=style==='sage',scout=style==='bow';
   const base=sage?'48428d':p.mid;
   const border=royal?gold:scout?'93b17a':sage?'a7f3e9':p.light;
   const N=10;
   const hem=i=>(royal&&i===5?.193:0)+(i%2?.08:0)+Math.pow((i-5)/5,2)*.14;
   function at(i,t,z=0){
     const a=(i-N/2)/(N/2);
     const swing=(1-Math.cos(t*pi/2));
     return [a*w*(.73+.62*t),-(t*length)+hem(i)*t,-.038-.213*t-.182*swing+.152*a*a+(i%2?.048:0)+z];
   }
   for(let j=0;j<N;j++){
     let prev=0;
     for(const d of [.15,.61,.9,.943,1]){
       const q=[at(j,prev),at(j+1,prev),at(j+1,d),at(j,d)];
       const c=d===.943?border:tone(base,j%2?.92:1.34);
       m.facet(q,c,1-prev*.22);m.facet(q.reverse(),c,.73);
       prev=d;
     }
   }
   if(royal||sage){
     m.at([0,-.454*length,-.22],[.32,pi,0],()=>{
       if(royal)pine(m,0,.015,.028,.124,'ffd875m');
       else m.diamond(0,.019,.034,.084,.192,'ded1ff',.012);
     });
   }
 }
 function bootsAndLegs(m,s,k,p){
   const mage=k==='sage',rider=k==='rider',miner=k==='worker',bow=k==='bow',giant=k==='giant',hero=k==='vanguard',heavy=!miner&&!bow&&!mage;
   const w=giant?.144:mage?.081:.109;
   const greave=giant?'424357m':hero?'adc2d5m':heavy?steel:miner?'6a4834':'65413a';
   m.joint('hip'+s,[s*(giant?.212:rider?.182:.134),-.031,0],()=>{
     m.lathe([[-.32,w*.85,w*.91],[-.21,w,w*1.11],[-.047,w*1.05,w*1.04],[.035,w*.83,w*.94]],miner?'5b5960':heavy?ink:'322039',9);
     if(bow||miner)m.rod([0,-.201,0],[0,-.158,0],w*1.09,leather,9);
     m.joint('knee'+s,[0,-.315,0],()=>{
       m.lathe([[-.326,w*.801,w*.93,0,-.027],[-.249,w*.893,w*.892,0,-.025],[-.101,w*1.11,w*1.067],[.007,w,w]],greave,9);
       m.lathe([[-.132,w*1.123,w*1.112],[-.081,w*1.204,w*1.132]],heavy?(hero?gold:iron):strap,9);
       m.lathe([[-.291,w,w*.975,0,-.018],[-.258,w*.966,w*.974,0,-.025]],heavy?(hero?gold:brass):boots,9);
       if(heavy){
         m.plate([[0,.081],[w,.019],[w*.72,-.087],[0,-.131],[-w*.72,-.087],[-w,.019]],w*1.05,.086,hero?gold:iron,.012,.025);
         m.diamond(0,-.026,w*1.3,w*.66,.072,hero?p.dye:giant?brass:steel,.018);
       }
       m.joint('ankle'+s,[0,-.311,-.019],()=>{
         m.block(0,-.075,.057,w*2.147,.092,.355,boots,null,.026);
         m.lathe([[-.065,w*1.12,.174,0,.048],[-.011,w*1.13,.163,0,.043],[.062,w*.882,.104,0,-.01]],greave,10);
         if(heavy)m.block(0,-.021,.15,w*2.144,.112,.182,hero?gold:giant?bronze:iron,[.12,0,0],.029);
         if(rider){
           m.ring(0,-.01,.06,.135,.014,brass,[0,0,0],14);
           m.block(0,-.125,.029,.229,.038,.122,gold);
         }
       });
     });
   });
 }
 function skirt(m,k,p){
  const giant=k==='giant',hero=k==='vanguard',mage=k==='sage',rider=k==='rider';
  const w=giant?.362:.246;
  if(mage){
    m.lathe([[-.776,.302,.263,0,-.112],[-.67,.305,.261,0,-.079],[-.4,.256,.215,0,-.04],[-.232,.221,.183],[.062,.181,.128]],(i,j)=>j===0?'edc887':(i%2?'32306b':'413a87'),14);
    m.lathe([[-.635,.318,.27,0,-.061],[-.623,.317,.267,0,-.061]],gold,14);
    for(let i=-3;i<=3;i++){
      const a=i*.715;
      m.at([0,-.036,0],[0,a,0],()=>{
        m.at([0,0,.13],[-.209,0,0],()=>{
          const l=.49+.056*Math.abs(i);
          const c=i===0?p.mid:Math.abs(i)===1?'f8eee8':i%2?'8566a2':'534585';
          m.plate([[0,.107],[.088,.019],[.115,-l*.66],[0,-l],[-.115,-l*.66],[-.082,.019]],.023,.037,c,.004,.009);
          m.diamond(0,-l*.678,.044,.054,.119,gold,.009);
          m.diamond(0,-l*.667,.053,.031,.082,i===0?'8de6ee!':p.dye,.008);
        });
      });
    }
    return;
  }
  m.lathe([[-.188,w*1.053,.201],[.049,w*.866,.168]],k==='bow'?'32504a':k==='worker'?'6f4327':p.dark,10);
  if(rider)return;
  const f=k==='worker'?strap:k==='giant'?'b74e2b':k==='bow'?'638f4d':p.dye;
  if(k!=='worker')both(s=>{
   m.at([s*(w-.057),-.023,.056],[-.029,.47*s,.205*s],()=>{
    for(const [depth,c] of [[2,k==='bow'?leather:iron],[1,k==='bow'?'528266':hero?brass:steel],[0,k==='bow'?'438765':hero?snow:iron]]){
      const y=-depth*.068;
      m.plate([[-.107,y+.048],[.107,y+.048],[.108,y-.092],[0,y-.135],[-.108,y-.078]],.128-depth*.015,.096,c,.009,.009);
    }
   });
  });
  m.plate([[-.135,.021],[.135,.021],[.111,-.251],[.015,-.34],[-.108,-.242]],.207,.032,f,.003,.014);
  if(hero||giant||k==='guard')m.diamond(0,-.174,.237,.041,.092,hero?gold:brass,.011);
 }
 function torso(m,k,p){
  const giant=k==='giant',hero=k==='vanguard',mage=k==='sage',rider=k==='rider',bow=k==='bow',miner=k==='worker';
  const w=giant?.385:mage?.193:bow?.216:.275,d=giant?.251:mage?.135:.184;
  const clothColor=miner?'a57e53':bow?'275145':mage?'423773':giant?'613326':p.dark;
  m.lathe([[-.066,w*.812,d*.771],[.059,w*.724,d*.771],[.205,w*.828,d*.947],[.365,w,d],[.465,w*.976,d*.919],[.554,w*.502,d*.673]],clothColor,12);
  m.lathe([[.44,.127,.127],[.63,.101,.087]],miner?'975637':'c28261',10);
  if(mage){
    m.lathe([[.077,.155,.114],[.141,.151,.126],[.244,.189,.146],[.359,.219,.18],[.412,.205,.172],[.481,.18,.105]],'fff1dc',12);
    both(s=>{
     m.pipe([[s*.171,.441,.088,.026],[s*.121,.315,.166,.024],[s*.043,.149,.133,.031],[s*.011,.015,.127,.019]],gold,6);
     m.plate([[0,.251],[s*.158,.386],[s*.172,.216],[s*.103,.093],[0,.032]],.143,.085,p.dye,.017,.015);
    });
    m.diamond(0,.291,.198,.089,.152,'b59164m',.026);
    m.diamond(0,.29,.218,.059,.112,'60eadf!',.017);
    m.lathe([[.43,.205,.14],[.46,.249,.177],[.503,.216,.154],[.558,.201,.132]],'6c519a',13);
    m.lathe([[.437,.224,.159],[.454,.248,.174]],gold,13);
  }else if(bow||miner){
    m.lathe([[.025,w*.81,d*.89],[.251,w*.923,d],[.349,w*.991,d],[.43,w*.581,d*.77]],miner?leather:'563525',11);
    both(s=>{
      m.pipe([[s*.167,.476,-.131,.042],[s*.176,.514,.001,.044],[s*.146,.405,.135,.046],[s*.124,.212,.173,.036]],miner?strap:'865529',7);
      m.gem(s*.143,.328,.192,.021,.021,brass);
    });
    if(bow){
      m.lathe([[.36,.231,.191],[.43,.28,.226],[.531,.256,.178],[.552,.208,.156]],p.mid,11);
      m.lathe([[.431,.285,.236],[.46,.279,.226]],p.light,11);
      m.plate([[0,.254],[.214,.438],[-.144,.442]],.221,.041,p.dye);
      leaf(m,.106,.336,.231,.126,.037,-.577,gold);
    }else{
      m.plate([[0,.155],[.181,.464],[-.178,.447]],.183,.047,'936236');
      m.lathe([[.415,.211,.147],[.488,.227,.188],[.531,.201,.186]],p.mid,9);
      m.block(0,.25,-.222,.413,.436,.248,leather,null,.057);
      m.block(0,.364,-.259,.428,.189,.224,'ab783a',null,.032);
      both(i=>m.block(i*.104,.169,-.351,.042,.302,.038,'372633'));
      m.rod([-.244,.478,-.235],[.244,.478,-.235],.077,'879264',9);
      for(const i of [-1,1])m.rod([i*.143,.478,-.235],[i*.17,.478,-.235],.084,leather,8);
      m.joint('ore',[0,.492,-.248],()=>{
        m.gem(-.087,.077,0,.101,.085,'ffc43a!');m.gem(.044,.044,-.02,.081,.129,'ffb12d!');
        m.gem(.118,.038,.006,.071,.074,gold);
      });
    }
  }else{
    const rim=hero||rider?gold:giant?brass:steel;
    const shell=hero?'a4bcd9m':giant?'393545m':rider?'586f91m':'405775m';
    m.lathe([[.067,w*.78,d*.923],[.178,w*.925,d*1.048],[.277,w*1.01,d*1.161],[.379,w*1.106,d*1.19],[.455,w,d*.98],[.491,w*.726,d*.821]],shell,12);
    for(const y of [.097,.166,.237]){
      const l=w*(.733+.893*y);
      m.lathe([[y,l,d*(.965+y)],[y+.021,l+.016,d*(1.04+y)]],hero?shine:iron,12);
    }
    if(giant){
      m.block(0,.291,.222,.392,.272,.147,bronze,null,.041);
      m.block(0,.294,.286,.351,.235,.065,'2d222b',null,.029);
      for(let i=-2;i<=2;i++)m.block(i*.059,.293,.326,.037,.173-.015*Math.abs(i),.026,i%2?'ff6929!':'ffad32!',null,.011);
      both(i=>m.rod([i*.128,.341,-.188],[i*.293,.718,-.282],.078,iron,9,.095));
      both(i=>m.rod([i*.266,.668,-.266],[i*.307,.755,-.288],.109,bronze,9,.105));
    }else{
      const z=d*1.18;
      m.plate([[0,.074],[w*.903,.362],[w*.674,.485],[0,.385],[-w*.674,.485],[-w*.903,.362]],z,.104,rim,.012,.016);
      m.plate([[0,.129],[w*.729,.366],[w*.63,.433],[0,.335],[-w*.63,.433],[-w*.729,.366]],z+.024,.068,p.dark,.008,.01);
      if(hero)both(i=>{for(let j=0;j<3;j++)leaf(m,i*.034,.256-j*.024,z+.047,.228-j*.029,.031,-i*(.735+j*.228),gold);});
      if(hero||rider){
        m.diamond(0,.288,z+.074,.084,.119,brass,.024);
        m.diamond(0,.293,z+.096,.056,.082,p.gem,.021);
      }else pine(m,0,.292,z+.05,.081,'f5e8c2');
    }
    m.lathe([[.442,.228,.196],[.507,.249,.203],[.528,.238,.195]],p.mid,12);
  }
  m.lathe([[-.018,w*.889,d*.947],[.076,w*.836,d*.956]],boots,11);
  m.block(0,.031,d,.119,.086,.055,gold);
  m.block(0,.032,d+.031,.066,.04,.021,bronze);
  if(!mage)m.block(w*.728,.013,.102,.119,.146,.134,leather,[.075,.434,.045],.027);
  if(bow){
   m.at([-.047,.285,-.222],[-.068,.022,.63],()=>{
    m.lathe([[-.353,.087],[-.217,.112],[.368,.127]],leather,9);
    for(const y of [-.283,.271,.34])m.rod([0,y,0],[0,y+.026,0],.13,brass,10);
    for(let i=-2;i<=2;i++){
     m.rod([i*.039,.345,.01],[i*.059,.627+.043*Math.cos(i),i*.028],.011,strap,6);
     leaf(m,i*.054,.531+.041*Math.cos(i),i*.022,.143,.028,-i*.053,i%2?'e76531':'fce5a8');
    }
   });
  }
  if(!giant&&!miner&&!rider)m.joint('cape',[0,.451,-.173],()=>cloth(m,p,hero?1.211:mage?1.309:bow?.831:.613,w*1.29,k));
 }
 function arm(m,s,k,p){
  const giant=k==='giant',hero=k==='vanguard',mage=k==='sage',bow=k==='bow',miner=k==='worker',rider=k==='rider';
  const r=giant?.154:mage?.071:bow?.079:.097;
  const x=giant?.424:hero?.327:mage?.223:bow?.236:.293;
  const y=giant?.386:.414,L=giant?.309:mage?.255:.273;
  const armor=hero?shine:giant?'393849m':mage?'fcf7e5':bow||miner?'77402a':steel;
  const hand=miner||giant?'a45631':mage?'efbfa6':'422834';
  m.joint('arm'+s,[x*s,y,0],()=>{
   m.lathe([[-L,r*.866],[-L+.078,r*.992],[-.066,r*1.061],[.016,r*.883]],giant?'af6142':mage?p.mid:miner?'b9985c':bow?'466556':ink,10);
   if(miner||bow)m.rod([0,-L+.039,0],[0,-L+.091,0],r*1.11,strap,10);
   m.joint('elbow'+s,[0,-L,0],()=>{
     m.oval(0,-.011,0,r,r,r,ink,8,4);
     m.lathe([[-.207,r*.803],[-.15,r*(mage?1.67:1.038)],[-.06,r*1.202],[.014,r*.99]],armor,10);
     for(const j of [-.188,-.059]){
       m.rod([0,j,0],[0,j+.026,0],r*(j<-.17?(mage?1.22:1.024):1.267),miner||bow?leather:giant?bronze:gold,10);
     }
     if(!mage&&!miner&&!bow)m.diamond(0,-.109,r*1.119,r*.716,.096,giant?brass:p.mid,.015);
     m.joint('hand'+s,[0,-.244,0],()=>{
      m.oval(0,-.017,.016,r*.956,r*1.003,r*1.031,hand,9,5);
      m.oval(-s*r*.501,-.003,r*.68,r*.443,r*.513,r*.454,hand,8,5);
      if(!mage&&!miner)for(let j=-1;j<2;j++)m.block(s*r*.492,-.024+j*r*.471,r*.677,r*.85,r*.487,r*.754,armor,null,.012);
      const item=bow?(s===1?'longbow':null):s===1?(rider||k==='guard'?'shield':null):
        miner?'pick':giant?'hammer':rider?'lance':mage?'staff':'sword';
      if(item)m.joint('gear'+s,[0,-.026,r*.592],()=>Armory[item](m,p,hero));
     });
   });
  });
  const r1=giant?.216:hero?.189:mage?.113:bow?.124:miner?.109:.157;
  m.at([x*s,y,.001],[0,0,-s*.231],()=>{
    if(miner){m.oval(0,-.024,0,r1,.124,r1,'ad8857',8,5);return;}
    m.lathe([[-.117,r1*.874,r1*1.198],[-.087,r1*1.021,r1*1.156],[.021,r1*1.043,r1*1.115],[.106,r1*.774,r1*.79],[.138,r1*.395,r1*.456]],giant?armor:mage?'8468b1':hero?gold:bow?'51372a':iron,10);
    m.lathe([[-.071,r1*1.082,r1*1.204],[-.016,r1*1.131,r1*1.222],[.053,r1*1.071,r1*1.166],[.123,r1*.776,r1*.94],[.159,r1*.395,r1*.531]],giant?'95572fm':bow?'587a4b':p.dye,10);
    m.lathe([[-.073,r1*1.127,r1*1.264],[-.039,r1*1.16,r1*1.284]],hero||mage?gold:giant?bronze:bow?'c19d5d':shine,11);
    if(hero||mage){
      for(let j=0;j<3;j++)leaf(m,s*(.016+j*.011),.085-j*.052,.086-j*.009,hero?.258-j*.022:.174-j*.022,.05,-s*(.84+j*.241),j===0?gold:shine,brass);
      m.diamond(0,.009,r1*1.206,r1*.438,r1*.555,gold,.034);
      m.diamond(0,.013,r1*1.31,r1*.287,r1*.382,p.gem,.021);
    }else if(giant){
      for(let j=-1;j<=1;j++){
        const X=j*.108;
        m.pipe([[X,.116,.016,.058],[X*1.427,.219-.025*Math.abs(j),.015,.048],[X*2.103,.32-.046*Math.abs(j),-.009,.002]],'e5c58em',6);
      }
      for(let i=-1;i<=1;i++)m.gem(i*.109,0,.258-Math.abs(i)*.036,.031,.031,gold);
    }else if(!bow)m.diamond(0,.032,r1*1.25,.051,.057,rider?gold:shine,.024);
  });
 }
 function human(m,k,p){
  const mounted=k==='rider',giant=k==='giant';
  m.joint('hips',[0,mounted?1.234:.791,mounted?-.112:0],()=>{
    skirt(m,k,p);
    both(s=>bootsAndLegs(m,s,k,p));
    m.joint('body',[0,.078,0],()=>{
      torso(m,k,p);
      both(s=>arm(m,s,k,p));
      m.joint('head',[0,.53,.028],()=>PineFaces(m,k,p));
    });
  });
 }
 const actors={worker:.51,guard:.67,bow:.64,giant:.846,rider:.706,vanguard:.837,sage:.813,wolf:.932,bear:1.073,...PineFlight.scales};
 function build(k,side){
   const m=new Sculpt(),p=teams[side]||teams[2];
   if(PineFlight.air(k))PineFlight.forms[k](m,p);
   else if(k==='wolf'||k==='bear')PineWild.animal(m,k);
   else{
    if(k==='rider')PineWild.horse(m,p);
    human(m,k,p);
   }
   return m.baked();
 }
 return {build,actors};
})();
