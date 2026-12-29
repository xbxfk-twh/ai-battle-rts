'use strict';
// Architectural miniatures. Each structure is built on its simulation footprint.
const PineTowns=(()=>{
 const {Sculpt,tone,teams,tau,both}=Forge;
 const gold='f4bf58m',brass='bb7634m',ink='272334',lamp='ffad44!',log='63332a',beam='955933',oak='c98546',wall='f2d29b',slate='636979';
 const stones=['8f8990','ada69e','ccc1b3','d6cbbd','cfc1ae'],tiles=['412b38','5a3b3b','86422d'];
 const pick=(a,i)=>a[(i+a.length)%a.length];
 function base(m,w,d,h=.21){
   m.block(0,h*.26,0,w,h*.74,d,'544c53',null,.053);
   m.block(0,h*.71,0,w*.982,h*.61,d*.98,'918779',null,.068);
   for(let i=0;i<4;i++){
     const a=i*tau/4,v=i%2?w:d,u=i%2?d:w,n=Math.round(u/.38);
     // Raised edging. Stop the side courses at the front/back corner stones.
     const step=(i%2?u*.926-.15:u-.13)/n;
     m.at([0,0,0],[0,a,0],()=>{
       for(let j=0;j<n;j++)m.block((j+.5-n/2)*step,h*.73,v*.463,step-.008,h*.67,.142,stones[1+(i+j*3)%3],null,.019);
     });
   }
 }
 function brassTop(m,x,y,z,w){
   m.rod([x,y,z],[x,y+w*1.7,z],w*.53,brass,8,w*.232);
   m.gem(x,y+w*1.5,z,w*.754,w, gold);
 }
 function banner(m,p,x,y,z,w){
   m.rod([x,y-.098,z],[x,y+w*.96,z],w*.029,beam,8);
   brassTop(m,x,y+w*.94,z,w*.063);
   m.joint('flag',[x,y+w*.935,z],()=>{
     m.at([0,0,0],[.05,0,-.104],()=>{
      for(const [r,Z,c] of [[1,0,gold],[.93,.025,p.dye],[.93,-.021,p.mid]]){
        m.plate([[0,.01],[w*.5,w*.04*r],[w*r,w*.145*r],[w*r*.724,-w*.143],[w*r,-w*.348*r],[w*.5,-w*.443*r],[0,-w*.387*r]],Z,.016,c,.003,.002);
      }
      Armory.pine(m,w*.323,-w*.169,.041,w*.143,p.silk);
     });
   });
 }
 // Replace a flat cone with overlapping courses and flared eaves.
 function spire(m,p,y,r,h,n=10){
   m.lathe([[y-.097,r*.811],[y-.062,r],[y,r]],(i,j)=>j?gold:log,n);
   for(let i=0;i<4;i++){
     const a=i/4,b=(i+1)/4,f=t=>(1-t)**1.44;
     m.lathe([[y+a*h,r*(f(a)+.067)],[y+a*h+.047,r*(f(a)+.026)],[y+b*h+.035,r*(f(b)+.031)]],
       (j,k)=>!k?p.dark:tone(i<2?p.mid:p.dye,.79+((j+i*7)%3)*.113),n);
   }
   brassTop(m,0,y+h,0,r*.151);
 }
 function windowPane(m,x,y,z,w,h){
   m.block(x,y,z,w,h,.059,ink,null,.012);
   for(const j of [-1,1])m.block(x+w*.172*j,y,z+.028,w*.215,h*.743,.015,lamp,null,.004);
   m.block(x,y-h*.484,z+.036,w*1.29,.034,.062,beam);
 }
 function tur(m,p,x,z,h,r,cap=true){
   m.at([x,0,z],[0,0,0],()=>{
     m.lathe([[.062,r*1.07],[.366,r*1.056],[.452,r*.96],[h-.187,r*.928],[h-.064,r*1.14],[h,r*1.15]],
       (i,j)=>j===0?slate:j===1||j===3?stones[1]:j===4?brass:stones[2+i%3],10,.5);
     for(let i=0;i<5;i++){
       m.at([0,0,0],[0,tau*i/5,0],()=>{
        windowPane(m,0,h-.337,r*.862,r*.366,.253);
        if(!cap)m.block(0,h+.094,r*.921,r*.611,.23,r*.417,stones[3]);
       });
     }
     if(cap)spire(m,p,h+.073,r*1.335,r*1.967);
     else m.lathe([[h,r*.866],[h+.026,r*.836]],log,10);
   });
 }
 function arch(m,x,y,z,w,h,c){
   const p=[[-w,0],[-w,h*.696],[-w*.919,h*.831],[-w*.622,h*.947],[0,h],[w*.622,h*.947],[w*.919,h*.831],[w,h*.696],[w,0]];
   m.plate(p.map(([a,b])=>[a+x,b+y]),z,.073,c,.006,.003);
 }
 function gate(m,w,h,z){
   arch(m,0,.154,z,w*1.251,h*1.124,log);
   arch(m,0,.154,z+.058,w*1.157,h*1.056,stones[3]);
   arch(m,0,.154,z+.101,w,h,ink);
   for(let i=-3;i<=3;i++) {
     const H=h*(.941-.176*(i/3)**2);
     m.block(i*w*.261,.16+H*.5,z+.115,w*.249,H,.036,i%2?beam:log,null,.006);
   }
   for(const a of [.19,.62]){
     m.block(0,.174+a*h,z+.151,w*1.921,.061,.034,ink);
     both(s=>m.gem(w*.715*s,.174+a*h,z+.169,.018,.021,gold));
   }
   m.ring(0,.154+h*.47,z+.183,w*.174,.013,brass);
   m.block(0,.085,z+.238,w*2.48,.182,.349,stones[2]);
   m.block(0,.042,z+.393,w*2.78,.092,.204,stones[1]);
 }
 function hall(m,p,tier){
   const grand=tier===2,Y=grand?1.976:1.563;
   base(m,2.87,2.509);
   m.block(0,.616,.004,2.486,.951,2.176,'b8a89e',null,.061);
   m.block(0,1.08,0,2.593,.153,2.232,slate);
   m.block(0,1.173,0,2.631,.056,2.252,grand?gold:oak);
   m.block(0,1.219,-.243,1.617,1.324,1.39,wall);
   for(let i=0;i<4;i++){
     m.at([0,0,-.243],[0,tau*i/4,0],()=>{
       const r=i%2?.798:.685;
       for(const x of [-.54,0,.54]){
         m.block(x,1.516,r,.28,.71,.123,log);
         windowPane(m,x,1.548,r+.062,.196,.377);
       }
       if(grand){
         m.block(0,1.806,r,1.689,.077,.193,brass);
         m.diamond(0,1.799,r+.136,.201,.204,gold);
         m.diamond(0,1.799,r+.17,.144,.16,p.gem);
       }
     });
   }
   m.at([0,0,-.244],[0,Math.PI/4,0],()=>spire(m,p,Y+.329,1.4,grand?1.15:.896,4));
   // Lower aisle and the four watch turrets.
   for(const s of [-1,1]){
     m.block(s*.944,1.13,0,.468,.453,2.006,p.mid,[0,0,-s*.516],.025);
     tur(m,p,s*1.057,-.856,grand?2.047:1.667,.389,true);
     tur(m,p,s*1.047,.919,grand?1.562:1.259,.411,grand);
     for(let i=0;i<3;i++)m.block(s*1.253,.746,(i-1)*.396,.035,.284,.086,ink,null,.006);
     m.block(s*.601,.82,1.12,.165,.79,.102,p.dye);
     m.diamond(s*.601,.524,1.186,.091,.084,gold);
     for(let i=0;i<3;i++)m.block(s*.67,.29+i*.197,-1.086,.487,.169,.042,stones[(i+1)%4]);
   }
   m.block(0,1.367,.953,1.354,.462,.341,slate);
   for(let j=-2;j<=2;j++)m.block(j*.267,1.644,.966,.182,.203,.301,stones[3]);
   gate(m,.394,.872,1.132);
   for(const [w,z,c] of [[.349,1.169,gold],[.288,1.211,p.mid]])m.plate([[-w,1.606],[w,1.606],[w*.695,1.25],[0,1.131],[-w*.695,1.25]],z,.067,c);
   Armory.pine(m,0,1.41,1.253,.139,grand?gold:p.silk);
   banner(m,p,0,Y+(grand?1.343:1.109),-.244,grand?.943:.813);
 }
 function pitched(m,p,w,d,y,h,straw=false){
   const angle=Math.atan2(h,w),len=Math.sqrt(h*h+w*w),roof=straw?['90512a','b97430','d68c39','f1bb5d']:[p.dark,p.mid,p.dye,p.light];
   both(s=>{
     m.at([0,y+h,0],[0,0,-s*angle],()=>{
       m.block(s*len*.487,-.067,0,len*1.071,.103,d*1.968,log,null,.023);
       const N=straw?4:5;
       for(let j=0;j<N;j++){
         m.block((j+.479)*len*s/N,.019,0,len/N+.061,.096,2*d,roof[j===N-1?1:j===0?3:2],[0,0,-s*.147],.018);
         for(let k=0;k<(straw?2:4);k++){
           const z=((k+(j%2)*.5+.29)/(straw?2:4)-.5)*d*1.88;
           m.block((j+.499)*len*s/N,.065,z,len/N,.013,.021,tone(roof[1],.83),[0,0,-s*.147],.002);
         }
       }
       for(const u of [-1,1])m.block(s*len*.5,-.043,d*u,len*1.087,.155,.109,beam);
     });
     m.rod([0,y+h+.047,d*s],[w*1.065,y-.007,d*s],.032,straw?oak:gold,7);
   });
   m.block(0,y+h+.059,0,.139,.109,d*2+.219,straw?beam:brass);
 }
 function lodge(m,p,w,d,h,rise,straw){
   m.block(0,.452,0,w*2,h-.076,d*2,wall);
   both(s=>{
    m.plate([[-w,h-.113],[w,h-.113],[0,h+rise-.093]],d*s+.034,.052,wall);
    m.block(0,h-.041,s*d,2*w+.097,.106,.124,beam);
    m.block(w*s,h-.041,0,.126,.112,d*2+.153,beam);
    for(const t of [-1,1]){
      m.block(w*s,h*.5,d*t,.123,h,.124,log);
      m.block(w*s,h*.694,d*t*.641,.113,d*.858,.088,beam,[.86*t,0,0]);
    }
    m.block(0,h+rise*.346,s*d,.099,rise*.823,.083,beam);
    m.at([s*w,0,0],[0,s*tau/4,0],()=>windowPane(m,0,.51,.009,Math.min(.311,d*.62),Math.min(h*.47,.388)));
   });
   pitched(m,p,w+.152,d+.14,h-.032,rise,straw);
 }
 function mill(m,p){
   base(m,1.365,1.197,.132);
   m.at([.123,0,-.153],[0,0,0],()=>{
     lodge(m,p,.471,.386,.76,.451,true);
     gate(m,.143,.389,.353);
     m.block(.35,.63,.432,.163,.232,.083,p.dye);
     m.block(-.379,1.023,-.136,.171,.491,.183,stones[0]);
     m.block(-.379,1.263,-.136,.214,.061,.207,stones[2]);
   });
   m.at([-.334,0,.102],[0,-.128,0],()=>{
     m.lathe([[.087,.347],[.269,.32],[.692,.262],[.834,.263],[1.083,.221]],(i,j)=>j===0?slate:j===2?beam:wall,9);
     spire(m,p,1.109,.339,.344);
     m.rod([0,.911,0],[0,.911,.413],.043,brass);
     m.joint('vanes',[0,.911,.379],()=>{
       for(let i=0;i<4;i++){
         m.at([0,0,0],[0,0,tau*i/4],()=>{
          m.block(0,.402,0,.036,.758,.043,beam,null,.006);
          m.block(.074,.494,0,.131,.543,.012,'fff4c4',null,.003);
          for(let j=0;j<4;j++)m.block(.071,.229+j*.173,0,.169,.023,.023,oak,null,.003);
          m.block(.074,.695,.008,.125,.056,.014,p.dye,null,.003);
         });
       }
       m.rod([0,0,-.05],[0,0,.043],.119,beam);
       m.gem(0,0,.048,.073,.073,gold);
     });
   });
   for(let i=0;i<4;i++){
     m.oval(.317+(i%2)*.152,.182+(i===3?.15:0),.324+Math.floor(i/2)*.145,.112,.097,.107,i%2?'dc6f18':'f9b632',8,4);
   }
 }
 function quarters(m,p){
   base(m,2.702,2.107);
   m.at([.242,.062,-.18],[0,0,0],()=>{
     lodge(m,p,.889,.729,1.04,.811,false);
     gate(m,.303,.729,.749);
     m.oval(0,1.296,.773,.297,.311,.038,p.dark,12);
     m.ring(0,1.298,.823,.239,.024,brass);
     both(s=>{
       m.block(s*.539,.543,.749,.253,.836,.086,p.mid);
       Armory.pine(m,s*.539,.681,.819,.094,gold);
       m.diamond(s*.539,.233,.81,.13,.143,p.dye);
       m.at([0,1.259,.862+.027*s],[0,0,.822*s],()=>{
        m.rod([0,-.479,0],[0,-.157,0],.042,log);
        m.rod([-.146,-.267,0],[.146,-.267,0],.039,gold);
        m.plate([[0,.502],[.067,.341],[.062,-.254],[-.063,-.254],[-.066,.341]],.026,.061,'e7ebedm');
        m.diamond(0,-.247,.065,.071,.086,brass);
       });
     });
   });
   m.at([-.905,0,-.428],[0,.136,0],()=>{
     m.lathe([[0,.416],[.512,.413],[.561,.352],[1.42,.214],[1.504,.294],[1.606,.297]],(i,j)=>j===4?slate:stones[1],8);
     m.lathe([[1.605,.216],[1.613,.218]],ink,8);
     gate(m,.176,.381,.369);
     m.oval(0,.31,.49,.117,.126,.061,'ff7c21!',7,4);
     for(let i=0;i<3;i++)m.rod([.317,.309,.23+i*.18],[.317,1.489+i*.153,.315+i*.18],.034,beam);
     for(let i=0;i<3;i++)m.gem(.317,1.471+i*.153,.315+i*.18,.081,.158,'c1d0e1m');
   });
   for(let i=0;i<3;i++)m.at([-.964+i*.231,.518,.625],[0,-.165*i,.159],()=>Armory.shield(m,p),[.657,.736,.649]);
   banner(m,p,.244,1.805,-.712,.776);
 }
 function barrel(m,x,y,z,r){
   m.at([x,y,z],[0,0,0],()=>{
    m.lathe([[0,r*.879],[r*.344,r],[r*.532,r],[r*1.612,r],[r*1.811,r],[r*2.147,r*.862]],(i,j)=>j===1||j===3?slate:i%2?beam:oak,10);
    m.rod([0,r*2.145,0],[0,r*2.181,0],r*.741,log,10);
   });
 }
 function camp(m,p){
   base(m,2.314,1.919);
   m.at([-.399,.096,-.236],[0,0,0],()=>{lodge(m,p,.569,.524,.842,.533,true);gate(m,.186,.585,.526)});
   // Ore scales and a striped canopy.
   for(const s of [-1,1]){
     m.block(.707+s*.352,.601,.375,.071,1.108,.091,log);
     m.block(.694+s*.391,.644,-.497,.079,1.087,.089,beam);
   }
   for(let j=0;j<5;j++){
     const c=j%2?p.dye:p.silk,x=.689+(j-2)*.19;
     m.block(x,1.107,-.051,.189,.049,1.209,c,[.137,0,0],.009);
     m.plate([[x-.097,1.046],[x+.096,1.046],[x+.087,.898],[x,.847],[x-.087,.898]],.547,.039,c);
   }
   for(let i=0;i<3;i++)barrel(m,.514+i*.188,.176,.167-(i%2)*.279,.171);
   for(let i=0;i<2;i++)barrel(m,-.879+i*.339,.183,.597,.157);
   m.block(.503,.396,.674,.744,.297,.391,beam);
   for(let i=0;i<7;i++)m.gem(.257+(i%3)*.199,.543+.062*(i%2),.674+Math.sin(i)*.085,.142,.147,gold);
   for(const s of [-1,1])m.ring(.503+s*.311,.306,.867,.148,.028,log);
   banner(m,p,-.386,1.431,-.537,.597);
 }
 function tower(m,p){
   base(m,1.18,1.13);
   m.lathe([[.106,.582],[.432,.549],[.551,.45],[1.292,.359],[1.496,.529],[1.606,.563]],
    (i,j)=>j===0||j===3?slate:j===4?brass:j===1?stones[1]:stones[2+(i%3)],8,.5);
   m.lathe([[1.525,.582],[1.601,.591],[1.998,.499]],(i,j)=>j?log:p.dye,8,.5);
   for(let i=0;i<8;i++){
     m.at([0,0,0],[0,tau*i/8,0],()=>{
       m.block(.194,1.843,.478,.082,.596,.084,beam,[.12,0,0]);
       windowPane(m,0,1.814,.516,.197,.259);
       if(i%2===1){
         m.block(0,1.276,.462,.098,.611,.122,log,[.519,0,0]);
         m.gem(0,1.423,.598,.053,.053,gold);
       }else{
         m.block(0,1.133,.412,.238,.577,.037,p.dye);
         m.diamond(0,.874,.434,.116,.133,p.mid);
         Armory.pine(m,0,1.182,.461,.083,p.silk);
       }
     });
   }
   spire(m,p,2.119,.743,.686,8);
   banner(m,p,0,2.859,0,.611);
 }
 // Open flight deck with an elevated compass, signal lanterns and a wind sock.
 function port(m,p){
   base(m,2.794,2.65);
   const deck=['804432','a86738','d59a55'];
   m.lathe([[.162,1.343],[.32,1.315],[.98,1.135],[1.057,1.354],[1.186,1.377]],
     (i,j)=>j===1?(i%2?wall:stones[3]):j===3?beam:slate,12,.5);
   for(let i=0;i<12;i++){
     const a=i*tau/12;
     m.at([0,0,0],[0,a,0],()=>{
       m.block(0,.684,1.198,.106,.97,.149,log,[-.15,0,0]);
       if(i%3===0){
         m.block(0,.654,1.235,.463,.572,.089,p.mid,[-.15,0,0]);
         for(let j=-1;j<2;j++)m.block(j*.126,.715,1.301,.081,.225,.043,lamp,[-.172,0,0]);
       }else{
         m.block(0,.642,1.252,.174,.377,.061,ink,[-.152,0,0]);
         m.block(0,.662,1.289,.101,.284,.032,lamp,[-.152,0,0]);
       }
       m.gem(0,1.132,1.321,.043,.043,gold);
     });
   }
   // Planks sit below the brass compass. The arrows remain readable from above.
   m.lathe([[1.146,1.378],[1.218,1.401],[1.26,1.38]],(i,j)=>j?beam:gold,16);
   for(let i=-6;i<=6;i++){
     const x=i*.198;
     m.block(x,1.26,0,.197,.053,Math.sqrt(1.337**2-(Math.abs(x)+.075)**2)*2,pick(deck,i+6),null,.004);
   }
   m.ring(0,1.308,.088,.973,.033,gold,[tau/4,0,0],30,5);
   m.ring(0,1.306,.088,.826,.021,wall,[tau/4,0,0],30,5);
   for(let i=0;i<4;i++)m.at([0,1.303,.088],[-tau/4,0,i*tau/4],()=>{
     m.plate([[0,1.062],[.126,.712],[0,.458],[-.126,.712]],.037,.039,i?p.dye:gold,.003,.013);
   });
   both(s=>m.at([s*.965,0,.841],[0,0,0],()=>{
     m.rod([0,1.176,0],[0,1.701,0],.096,log,8);
     m.rod([0,1.531,0],[0,1.652,0],.143,brass,8);
     m.gem(0,1.773,0,.114,.189,p.gem);
     m.ring(0,1.796,0,.175,.018,gold,[0,s*.341,.219],12,4);
   }));
   m.at([0,0,-.871],[0,0,0],()=>{
     m.block(0,1.556,0,1.544,.609,.691,wall);
     m.block(0,1.583,.346,1.398,.279,.053,ink);
     for(let i=-3;i<4;i++)m.block(i*.183,1.592,.372,.134,.21,.032,lamp);
     pitched(m,p,.925,.442,1.834,.517,false);
     for(let i=-1;i<2;i++)m.block(i*.718,1.601,.338,.061,.684,.086,log);
   });
   m.joint('compass',[0,1.34,.09],()=>{
     m.lathe([[-.026,.418],[.052,.38],[.108,.254],[.161,.211]],(i,j)=>j===1?p.dye:brass,10);
     m.gem(0,.317,0,.144,.284,p.gem);
     m.ring(0,.327,0,.299,.019,wall,[.7,.07,0],20,5);
     m.ring(0,.327,0,.346,.032,gold,[-.819,.152,.386],20,5);
   });
   const pos=[-.928,0,-.797];
   m.at(pos,[0,0,0],()=>{
     m.rod([0,1.122,0],[0,2.83,0],.057,log,8,.032);
     m.gem(0,2.872,0,.072,.113,gold);
     m.joint('sock',[.043,2.67,0],()=>{
       m.pipe([[0,0,0,.176],[.213,.033,0,.164],[.411,.014,0,.142],[.605,-.026,0,.121],
         [.826,-.039,0,.093],[1.041,-.013,0,.076]],(i,j)=>j%2?wall:p.dye,10);
       m.ring(0,0,0,.174,.02,gold,[0,tau/4,0],12,4);
     });
   });
 }
 function mine(m){
   const ore=['d57717m','f79d21m','ffc237m','ffe67am','fff3bdm'];
   for(let i=0;i<8;i++){
     const a=tau*i/8,r=.47+Math.sin(i*3.36)*.086;
     m.at([Math.sin(a)*r,0,Math.cos(a)*r],[0,a,0],()=>m.oval(0,.066,0,.308,.241+i%3*.083,.297,stones[i%3],6,4,[.16,.317,.167]));
   }
   m.oval(-.041,.391,-.082,.546,.471,.515,'706778',8,5);
   for(let j=0;j<10;j++){
     const a=j*2.719,r=j?.227+j%3*.114:.05;
     m.at([Math.sin(a)*r,.402+Math.cos(j)*.112,Math.cos(a)*r],[Math.cos(a)*.519,a,Math.sin(a)*-.449],()=>{
       const h=.456+.51*(1-r*1.527)+.128*Math.sin(j*5.674);
       m.lathe([[0,.126],[h*.204,.175],[h*.772,.121],[h,.008]],(i,k)=>ore[1+k+(i%2)],5);
     });
   }
   for(let j=0;j<8;j++)m.gem(Math.sin(j*3.72)*.551,.181,Math.cos(j*3.72)*.58,.117,.144,ore[1+j%3]);
 }
 function beacon(m,p){
   m.lathe([[0,.817],[.135,.749],[.172,.636],[.306,.614],[.387,.523],[.42,.487],[.456,.41]],(i,j)=>[slate,stones[3],log,brass,ink,p.dye][j],10);
   for(let i=0;i<4;i++)m.at([0,0,0],[0,tau*i/4+.762,0],()=>{
     m.pipe([[0,.246,.426,.105],[0,.583,.354,.086],[0,.763,.377,.091],[0,.914,.469,.006]],brass,6);
     m.gem(0,.737,.416,.063,.091,p.gem);
     m.diamond(0,.252,.642,.122,.147,p.light);
   });
   m.joint('crystal',[0,1.099,0],()=>{
     m.oval(0,0,0,.251,.49,.251,p.gem,5,4);
     m.ring(0,0,0,.385,.026,gold,[1.097,0,.151],24,5);
     m.ring(0,0,0,.421,.014,p.silk,[-1.097,0,.151],24,5);
     for(let i=0;i<3;i++)m.gem(Math.sin(i*tau/3)*.397,.113,Math.cos(i*tau/3)*.397,.057,.13,p.light);
   });
 }
 function pose(obj,t,phase=0){
   const bones=obj.poseMap;
   if(bones?.compass)bones.compass.rotation.y=.8*t+phase;
   if(bones?.sock){
     bones.sock.rotation.z=.081+.083*Math.sin(t*2.61+phase);
     bones.sock.rotation.y=.118+.27*Math.sin(t*1.293+phase);
   }
   if(bones?.flag)bones.flag.rotation.y=Math.sin(t*3.6+phase)*.28+.104;
   if(bones?.vanes)bones.vanes.rotation.z=.272-t*.79;
   if(bones?.crystal){
    bones.crystal.rotation.y=t*1.27;
    bones.crystal.position.y=1.103+Math.sin(t*2.64)*.061;
   }
 }
 const forms={base:hall,barracks:quarters,port,farm:mill,camp,tower,mine,beacon};
 const heights={base:4.24,camp:2.084,port:2.98,barracks:2.612,farm:1.672,tower:3.592,mine:1.377,beacon:1.71};
 function scaffolding(side){
   const m=new Sculpt(),p=teams[side];
   for(const d of [-1,1]){
     for(const a of [-1,1])m.block(.496*d,.436,.474*a,.053,.941,.052,'5c3521');
     for(const y of [.265,.666]){
       m.block(.506*d,y,0,.041,.043,1.103,'bd7841');
       m.block(0,y,.487*d,1.066,.061,.052,'8b512e');
     }
     m.block(0,.372,d*.517,1.215,.046,.038,'ecb064',[0,0,.592*d]);
     // Team cloth remains readable before the first painted roof tile is laid.
     for(const a of [-1,1])m.block(.496*d,.847,.474*a,.061,.149,.062,p.dye,null,0);
     m.at([0,0,d*.548],[0,d===1?0:Math.PI,0],()=>{
       m.plate([[-.126,.717],[.126,.717],[.101,.321],[0,.231],[-.107,.321]],0,.029,p.dark,.002,.003);
       m.plate([[-.12,.711],[.12,.711],[.101,.378],[0,.286],[-.101,.378]],.012,.021,p.dye,.002,.003);
       m.plate([[-.106,.654],[.104,.654],[.103,.622],[-.103,.622]],.023,.01,gold,.001,.002);
       Armory.pine(m,0,.494,.028,.074,p.silk);
     });
   }
   return m.baked().geometry;
 }
 // A solid grows from its own footing. Collapsing the vertices of a later
 // part to one point hides it in both the WebGL and the software rasterizer.
 // Keep the finished mesh immutable: many buildings can use the same kit.
 const courses=new WeakMap(),sites=new WeakMap();
 class Structure extends Sculpt {
   starts=[];
   skin(...a){
     if(!this.panel)this.starts.push(this.xyz.length);
     super.skin(...a);
   }
   plate(...a){
     this.starts.push(this.xyz.length);
     this.panel=true;super.plate(...a);this.panel=false;
   }
   baked(){
     const out=super.baked(),g=out.geometry,p=g.attributes.position.array;
     const h=g.boundingBox.max.y;
     const ranges=[];
     for(let i=0;i<this.starts.length;i++){
       const a=this.starts[i],b=this.starts[i+1]??p.length;
       if(a===b)continue;
       let low=Infinity,high=-Infinity;
       for(let j=a+1;j<b;j+=3){
         low=Math.min(low,p[j]);high=Math.max(high,p[j]);
       }
       // Moving details such as the mill sails need a supporting wall.
       const moving=g.attributes.skinIndex?.getX(a/3);
       const begin=moving?.946:Math.max(0,low/h*.92);
       const end=moving?.986:Math.max(begin+.027,high/h*.92);
       ranges.push({a,b,low,high,begin,end});
     }
     courses.set(g,ranges);return out;
   }
 }
 // Only interpolate labour that was actually visible. In a live match the
 // next observation may not exist yet, or the site may have left sight.
 function progress(site,spec,phase,next){
   if(!site.left)return 1;
   const later=phase&&!site.remembered&&next?.find(b=>b.id===site.id);
   const gain=later&&!later.remembered&&later.left<site.left?site.left-later.left:0;
   return 1-(site.left-gain*phase)/spec.build;
 }
 function construct(model,fraction){
   let site=sites.get(model);
   if(fraction>=1){
     if(site){
       model.geometry.dispose();model.geometry=site.original;sites.delete(model);
     }
     return;
   }
   if(!site){
     const original=model.geometry,parts=courses.get(original);
     if(!parts)return;
     site={original,parts};
     model.geometry=original.clone();sites.set(model,site);
   }
   if(site.at===fraction)return;
   const p=model.geometry.attributes.position,src=site.original.attributes.position.array;
   for(const {a,b,low,high,begin,end} of site.parts){
     if(fraction<=begin){
       if(site.at===undefined||site.at>begin)p.array.fill(0,a,b);
     }else if(fraction>=end){
       if(site.at<end)p.array.set(src.subarray(a,b),a);
     }else{
       const u=(fraction-begin)/(end-begin);
       // A linear lift puts the caps of every growing solid on exactly
       // the same plane. Raise uprights slightly ahead of shallow courses.
       const ease=high-low>.3?.5:-.6;
       let floor=low,scale=u+ease*u*(1-u);
       // Bed the lowest course in the slope while it is rising.
       if(a===0&&low<0&&high>low){
         const depth=high-low;
         floor-=.08*(1-u*u);
         const top=low+depth*u+Math.min(.074,depth*.62)*(1-u)**1.5;
         scale=(top-floor)/depth;
       }
       for(let i=a;i<b;i+=3){
         p.array[i]=src[i];p.array[i+2]=src[i+2];
         p.array[i+1]=floor+(src[i+1]-low)*scale;
       }
     }
   }
   site.at=fraction;p.needsUpdate=true;
 }
 function build(k,side,tier=1){
   const m=k==='base'||k==='mine'||k==='beacon'?new Sculpt():new Structure();
   forms[k](m,teams[side]||teams[2],tier);
   return m.baked();
 }
 return {build,pose,heights,construct,scaffolding,progress};
})();
