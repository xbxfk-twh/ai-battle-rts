'use strict';
// Hand-shaped equipment. Points on a blade are laid out along its local +Y.
const Armory=(()=>{
 const {both,tau,tone}=Forge;
 const ink='17213a',steel='6a859b'+'m',shine='d5edf5m',brass='dd943cm',gold='ffd67am',bronze='774029m',hide='643521',grip='2b1e25';
 function studs(m,at,c=gold,r=.017){
  for(const [x,y,z] of at)m.oval(x,y,z,r,r,r,c,6,3);
 }
 function pine(m,x,y,z,w,c){
   m.at([x,y,z],[0,0,0],()=>{
    for(let i=0;i<3;i++){
      const r=(.54+i*.23)*w,Y=(.52-i*.50)*w;
      m.plate([[0,Y+.8*w],[r,Y-.36*w],[0,Y-.12*w],[-r,Y-.36*w]],i*.006,.009,c,.002,.004);
    }
    m.block(0,-w*.76,0,w*.22,w*.85,.014,c,null,0);
   });
 }
 function leaf(m,x,y,z,len,w,angle,c,spine){
  m.at([x,y,z],[0,0,angle],()=>{
    m.plate([[0,len],[w*.58,len*.59],[w,len*.18],[0,-len*.08],[-w*.73,len*.22],[-w*.32,len*.65]],0,.034,c,.008,.016);
    if(spine)m.rod([0,.01,.032],[0,len*.8,.018],.013,spine,5,.003);
  });
 }
 function shield(m,p,royal=false){
  const w=royal?.335:.285,h=royal?.402:.354;
  m.rod([-.145,0,0],[.145,0,0],.032,grip);
  for(const x of [-.13,.13])m.rod([x,0,.005],[x,0,.106],.024,brass);
  const rim=[[0,h],[w,h*.6],[w*.85,-h*.28],[0,-h*1.16],[-w*.85,-h*.28],[-w,h*.6]];
  for(const [sz,z,depth,c] of [[1.04,.107,.058,ink],[.995,.129,.025,brass],[.945,.142,.016,gold],[.84,.156,.017,p.dark],[.742,.171,.016,p.dye]])
    m.plate(rim.map(([x,y])=>[x*sz,y*sz]),z,depth,c,.006,.025);
  for(const i of [-1,1]){
    m.rod([0,-h*.88,.194],[i*w*.56,-h*.2,.192],.012,p.light,6);
    studs(m,[[w*i*.776,h*.546,.169],[w*i*.676,-h*.21,.18]],shine,.021);
  }
  m.diamond(0,-.015,.204,w*.55,h*.69,p.dark,.014);
  pine(m,0,.015,.229,w*.39,royal?gold:'fff5ce');
  m.diamond(0,h*.77,.175,.041,.055,gold);
 }
 function hilt(m,len=.31){
   m.rod([0,-len*.54,0],[0,len*.64,0],.036,grip,9);
   for(let i=0;i<5;i++){
    const y=-len*.43+i*len*.17;
    m.rod([0,y,0],[0,y+.016,0],.038,i===0?gold:hide);
   }
   m.gem(0,-len*.6,0,.056,.071,brass);
 }
 function sword(m,p,hero=false){
  hilt(m,hero?.41:.325);
  const y=hero?.225:.165,L=hero?1.34:.79,w=hero?.162:.085;
  m.at([0,y,0],[0,0,0],()=>{
    const blade=[[0,L],[w*.96,L*.79],[w,L*.25],[w*1.22,L*.14],[w*.53,0],[-w*.53,0],[-w*1.22,L*.14],[-w,L*.25],[-w*.96,L*.79]];
    m.plate(blade,.008,.032,shine,.009,.018);
    for(const side of [-1,1]){
     const z=side>0?.042:-.026;
     m.facet([[0,.03,z],[side>0?w*.84:0,L*(side>0?.74:.93),.014*side],[side>0?0:-w*.84,L*(side>0?.93:.74),.014*side]],side===1?'ffffffm':'729abam');
    }
    m.plate([[0,L*.95],[w*.62,L*.73],[w*.53,L*.23],[0,.017],[-w*.53,L*.23],[-w*.62,L*.73]],.038,.024,hero?'2274a4m':'7e9dbam',.005,.006);
    m.diamond(0,L*.53,.051,.026,L*.38,hero?'81ffff!':shine,.01);
    if(hero)for(let i=0;i<3;i++)m.diamond(0,.23+i*.128,.073,.054-i*.007,.068,'d7ffff!',.006);
    m.rod([-w*1.69,0,0],[w*1.69,0,0],hero?.053:.038,brass);
    both(i=>{
     m.pipe([[i*.02,0,0,.052],[i*w*1.34,.013,0,.041],[i*w*2,.088,0,.021]],gold,6);
     if(hero)for(let j=0;j<3;j++)leaf(m,i*(.081+j*.055),.028,.041-j*.009,.37-j*.069,.049,-i*(.35+j*.28),j===0?gold:brass,shine);
    });
    m.diamond(0,0,.067,w*.93,hero?.15:.098,brass,.047);
    m.diamond(0,.002,.106,w*.58,hero?.095:.066,p.gem,.028);
  });
 }
 function pick(m){
   m.rod([0,-.32,0],[0,.465,0],.032,'925c38',8,.044);
   for(const y of [-.32,.326,.45])m.rod([0,y,0],[0,y+.035,0],.05,steel);
   m.pipe([[-.389,.286,0,.006],[-.24,.39,0,.033],[-.06,.424,0,.065],[.078,.42,0,.066],[.221,.379,0,.045],[.318,.30,0,.008,.087]],steel,7);
   m.block(0,.413,0,.143,.149,.157,'384354');
   m.diamond(0,.41,.084,.039,.044,brass);
 }
 function hammer(m,p){
   m.rod([0,-.45,0],[0,.851,0],.059,'372632',9);
   for(let i=0;i<8;i++)m.rod([0,-.385+i*.118,0],[0,-.35+i*.118,0],.062,i%2?'a2552cm':hide);
   for(const y of [-.47,.45,.529,.867])m.rod([0,y,0],[0,y+.056,0],.089,gold,10);
   m.gem(0,-.51,0,.089,.094,bronze);
   m.at([0,.81,0],[0,0,0],()=>{
    m.block(0,0,0,.844,.42,.42,'263242m',null,.065);
    for(const i of [-1,1]){
     for(const [x,w,h,c] of [[.275,.05,.452,brass],[.38,.142,.49,'49586am'],[.45,.038,.48,shine],[.49,.072,.395,steel]])
       m.block(x*i,0,0,w,h,h,c,null,.025);
     for(let j=-1;j<=1;j++)m.block(.357*i,j*.113,.246,.066,.036,.015,'ff6420!',null,.003);
     m.pipe([[i*.205,.133,0,.079],[i*.221,.286,0,.049],[i*.337,.354,0,.002]],gold,6);
     m.block(i*.222,0,.21,.035,.39,.035,'ff8d32!',null,.012);
    }
    for(const [size,z,c] of [[.213,.217,brass],[.162,.258,ink],[.119,.278,'ff6918!'],[.063,.305,'ffd253!']])
       m.diamond(0,0,z,size,size,c,.036);
   });
 }
 function lance(m,p){
   m.rod([0,-.74,0],[0,1.32,0],.031,'733d22',10,.024);
   for(const a of [-.746,.134,.282,1.02,1.16])m.rod([0,a,0],[0,a+.063,0],.049,brass,9);
   m.lathe([[.113,.068],[.257,.124],[.283,.12],[.323,.057]],steel,10);
   m.gem(0,-.778,0,.045,.084,gold);
   m.plate([[0,1.77],[.109,1.335],[0,1.202],[-.109,1.335]],.012,.043,shine,.013,.018);
   m.diamond(0,1.401,.058,.041,.191,p.gem);
   m.at([0,1.164,0],[0,-.65,0],()=>{
     m.plate([[0,0],[.243,-.04],[.522,.012],[.391,-.12],[.548,-.197],[.229,-.26],[0,-.199]],0,.015,p.dye,.001,.006);
     m.diamond(.188,-.132,.016,.05,.081,gold,.008);
   });
 }
 function longbow(m,p){
   const wood='884626';
   for(const d of [-1,1]){
     m.pipe([[0,0,0,.031],[.018,d*.18,.015,.039],[.041,d*.39,-.065,.034],[.02,d*.568,-.183,.025],[0,d*.708,-.263,.019],[0,d*.804,-.237,.004]],wood,8);
     m.pipe([[.014,d*.16,.041,.017],[.033,d*.37,-.03,.018],[.015,d*.557,-.146,.012],[0,d*.704,-.244,.01]],gold,5);
     m.pipe([[.031,d*.537,-.154,.038],[0,d*.716,-.264,.029],[0,d*.813,-.236,.004]],brass,6);
     for(let j=0;j<2;j++)m.pipe([[0,d*(.127+j*.15),-.016,.029],[0,d*(.256+j*.15),.071-j*.058,.035],[0,d*(.34+j*.15),.071-j*.06,.001]],j?gold:'86bd78',6);
   }
   m.rod([0,-.131,0],[0,.131,0],.041,grip);
   for(const d of [-1,1])m.rod([0,d*.1,0],[0,d*.137,0],.05,brass);
   m.joint('cord',[.006,0,-.26],()=>{
    both(d=>m.rod([0,d*.708,0],[0,0,-.172],.005,'e9e4c1',4));
   });
   m.joint('arrow',[.036,.039,0],()=>arrow(m,p));
 }
 // The nocked arrow and the airborne one share the same local tip and vanes.
 function arrow(m,p){
   m.rod([0,0,-.7],[0,0,.226],.014,'ad6034',7);
   m.rod([0,0,.16],[0,0,.245],.021,brass,7);
   m.rod([0,0,.206],[0,0,.355],.044,shine,5,.001);
   for(let i=0;i<3;i++){
     m.at([0,0,-.68],[0,0,tau*i/3+.196],()=>{
       m.at([0,0,0],[Math.PI/2,0,0],()=>{
         m.plate([[.005,0],[.064,.024],[.047,.127],[0,.167]],0,.007,i?p.light:p.silk,.002,.001);
       });
     });
   }
 }
 const forward=Forge.v(0,0,1),tangent=Forge.v(0,0,0);
 function fly(o,start,end,q){
   const arc=Math.min(.76,start.distanceTo(end)*.211);
   tangent.subVectors(end,start);tangent.y+=arc*(1-2*q);
   tangent.normalize();
   o.quaternion.setFromUnitVectors(forward,tangent);
   o.scale.setScalar(PineUnits.actors.bow);
   o.position.lerpVectors(start,end,q).addScaledVector(tangent,-.355*o.scale.z);
   o.position.y+=arc*q*(1-q);
 }
 function staff(m,p){
  m.rod([0,-.914,0],[0,.716,0],.03,'553056m',9,.041);
  for(const y of [-.913,-.788,-.181,.18,.526,.627])m.rod([0,y,0],[0,y+.043,0],.051,brass,9);
  m.gem(0,-.958,0,.047,.087,'8ffaff!');
  for(const s of [-1,1]){
   m.pipe([[0,.428,0,.012],[s*.075,.62,0,.026],[s*.191,.75,0,.035],[s*.235,.924,0,.021],[s*.196,1.035,0,.001]],gold,7);
   leaf(m,s*.043,.555,.014,.284,.048,-s*.91,brass,shine);
  }
  m.joint('star',[0,.899,.009],()=>{
    m.ring(0,0,0,.175,.012,gold,[.04,.105,0],28);
    m.ring(0,0,0,.138,.009,'b286efm',[.5,1.163,0],22);
    for(let j=0;j<4;j++){
      const a=j*tau/4;
      m.at([0,0,0],[0,0,a],()=>m.diamond(0,.185,.015,.037,.079,gold,.014));
    }
    m.gem(0,0,0,.087,.144,'60ecec!');
    m.diamond(0,.01,.064,.024,.078,'fffeda!',.014);
  });
  m.diamond(0,.617,.047,.062,.115,p.gem,.009);
 }
 return {shield,sword,hammer,lance,pick,longbow,arrow,fly,staff,pine,studs,leaf};
})();
