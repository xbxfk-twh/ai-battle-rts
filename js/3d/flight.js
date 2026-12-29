'use strict';

// Three silhouettes for the sky. +Z is forward, the left and right wing
// chains pivot at their shoulders and wrists.
const PineFlight=(()=>{
 const {sin,cos,PI}=Math,{both,tau,tone}=Forge;
 const coal='17213b',ink='19212c',gold='f6c653m',bronze='b46a2cm',light='ffe8a2m',
       brass='db8735m',ivory='fff2cf',white='fff8e5',shade='acc2cc',leather='5e322b';
 const scales={kite:.553,drake:.682,whale:.812};
 const air=k=>Object.hasOwn(scales,k);

 // A bevelled plate in the horizontal plane. Mirroring a polygon is safe:
 // Sculpt.plate orders the rim before it generates the upper and lower faces.
 function vane(m,s,points,y,depth,c,rise=.012){
   m.at([0,y,0],[-PI/2,0,0],()=>m.plate(points.map(([x,z])=>[x*s,-z]),0,depth,c,.006,rise));
 }
 function blade(m,s,a,b,w,y,c){
   const [x,z]=a,[X,Z]=b,r=Math.hypot(X-x,Z-z),u=(X-x)/r,v=(Z-z)/r;
   vane(m,s,[[x,z], [x+u*r*.36-v*w,z+v*r*.36+u*w],
      [X-u*r*.18-v*w*.57,Z-v*r*.18+u*w*.57],[X,Z],
      [X-u*r*.23+v*w*.59,Z-v*r*.23-u*w*.59],[x+u*r*.42+v*w,z+v*r*.42-u*w]],y,.025,c,.022);
 }
 function pivot(m,s,x,y,z,r,p){
   m.rod([s*x,y-.059,z],[s*x,y+.041,z],r,bronze,10);
   m.ring(s*x,y+.051,z,r*.839,.019,gold,[PI/2,0,0],12,4);
   m.gem(s*x,y+.063,z,r*.57,.047,p.gem);
 }
 // The wind kite is a white mask, hooked beak, gilt spars and a forked fan.
 function kite(m,p){
   m.joint('keel',[0,1.34,0],()=>{
     m.pipe([[0,-.02,-.811,.065],[0,.006,-.522,.186,.171],[0,.006,-.059,.312,.322],
       [0,.046,.234,.301,.336],[0,.113,.483,.189,.203]],(i,j)=>i<3||i>9?(j===1?p.mid:p.dark):j===1?shade:ivory,12);
     // Two articulated legs and tucked talons beneath the breast.
     both(s=>{
       m.joint('foot'+s,[s*.134,-.167,-.09],()=>{
         m.oval(0,-.063,-.058,.094,.109,.193,p.dark,7,4,[.416,0,0]);
         m.pipe([[0,-.125,-.112,.043],[0,-.19,-.234,.047],[0,-.246,-.094,.044]],gold,7);
         for(const i of [-1,1])m.pipe([[i*.026,-.238,-.138,.029],[i*.042,-.255,-.034,.026],
           [i*.039,-.208,-.007,.003]],coal,6);
       });
     });
     // Nested, trailing feather fans. The long pair bend when the bird banks.
     m.joint('fan',[0,-.005,-.523],()=>{
       blade(m,1,[0,0],[0,-.738],.148,.014,ivory);
       both(s=>{
         blade(m,s,[.043,0],[.274,-.826],.112,.028,p.light);
         m.joint('ribbon'+s,[s*.097,0,-.022],()=>{
           blade(m,s,[0,0],[.416,-1.008],.108,.047,p.mid);
           blade(m,s,[.222,-.572],[.416,-1.008],.067,.076,gold);
           blade(m,s,[.241,-.612],[.367,-.915],.032,.086,p.dye);
         });
         blade(m,s,[.053,.144],[.106,-.419],.109,.089,p.dye);
       });
     });
     // Segmented primaries with a dark leading edge and luminous hinge.
     both(s=>m.joint('wing'+s,[s*.196,.133,.164],()=>{
       vane(m,s,[[-.047,.122],[.604,.256],[.794,.071],[.546,-.314],[.061,-.471]],.008,.11,p.dark);
       for(let j=0;j<5;j++){
         const x=.031+j*.127;
         blade(m,s,[x,.02],[x+.211,-.702+j*.066],.111,.012+j*.003,j%2?p.dye:p.mid);
       }
       m.pipe([[s*-.059,.026,.112,.136],[s*.365,.061,.142,.105],[s*.719,.042,.164,.066]],gold,7);
       m.joint('wrist'+s,[s*.669,.009,.123],()=>{
         vane(m,s,[[-.066,.089],[.664,.241],[1.106,.127],[.927,-.233],[.322,-.527],[0,-.34]],.021,.076,p.dark);
         m.joint('tips'+s,[s*.317,.011,-.021],()=>{
           for(let j=0;j<7;j++){
             const t=j/6,tip=[.319+t*1.09,-.843+t*t*.989],start=[-.175+t*.325,-.178+.299*t];
             blade(m,s,start,tip,.136,.024+.013*j,j<2?shade:j%2?white:ivory);
             const mark=[start[0]+(tip[0]-start[0])*.611,start[1]+(tip[1]-start[1])*.611];
             blade(m,s,mark,tip,.079,.042+.013*j,j===6?light:j%2?p.dark:p.mid);
           }
         });
         vane(m,s,[[0,.128],[.753,.298],[1.374,.192],[.601,.053],[.123,-.133]],.158,.042,gold);
         vane(m,s,[[.045,.115],[.705,.237],[1.148,.195],[.482,.049],[.146,-.019]],.177,.009,p.dye);
         for(let j=0;j<4;j++)blade(m,s,[.045+j*.124,.077],[.337+j*.199,-.396+j*.088],.109,.136+.006*j,j%2?p.dye:p.light);
         pivot(m,s,.039,.127,.051,.149,p);
       });
       for(let j=0;j<3;j++)blade(m,s,[.012+.123*j,.14],[.196+.174*j,-.399+.051*j],.136,.111+j*.006,white);
       m.oval(s*.126,.129,.034,.206,.111,.257,p.mid,8,4);
       pivot(m,s,.126,.201,.026,.085,p);
     }));
     // Breast yoke and optical rangefinder. Eyebrows make the gaze readable
     // in a 48px portrait, while the cheek locks separate head from wing.
     m.oval(0,.167,.186,.339,.251,.313,(i,j)=>j===1?gold:p.dye,10,5);
     m.diamond(0,-.057,.384,.148,.211,gold,.054);
     m.gem(0,-.046,.449,.068,.117,p.gem);
     m.joint('head',[0,.273,.382],()=>{
       m.oval(0,.109,.139,.246,.244,.286,white,11,7);
       both(s=>{
         for(let j=0;j<3;j++)m.pipe([[s*.128,.111+j*.055,.073,.086],
            [s*(.176+.027*j),.046+j*.112,-.151,.088],[s*(.199+.052*j),.026+j*.149,-.318,.004]],j===2?ivory:shade,6);
         m.oval(s*.162,.126,.322,.086,.085,.052,p.dark,9,5,[0,s*.544,0]);
         m.oval(s*.164,.134,.36,.05,.047,.026,'ffc13f!',8,4,[0,s*.544,0]);
         m.oval(s*.167,.133,.389,.022,.035,.015,ink,7,4);
         m.gem(s*.177,.149,.397,.011,.013,white);
         m.pipe([[s*.048,.154,.405,.03],[s*.169,.221,.354,.055],[s*.321,.288,.076,.001]],gold,6);
         m.rod([s*.204,.114,.157],[s*.279,.114,.157],.084,brass,10);
         m.gem(s*.289,.114,.157,.037,.056,p.gem);
       });
       m.pipe([[0,.249,.333,.064],[0,.341,.145,.116],[0,.387,-.045,.089],[0,.424,-.296,.005]],p.dye,8);
       m.diamond(0,.28,.353,.061,.08,gold);
       m.pipe([[0,.073,.358,.111],[0,.058,.493,.09],[0,-.054,.58,.038],[0,-.132,.564,.004]],
         (i,j)=>j===2?bronze:gold,8);
       m.joint('jaw',[0,-.034,.296],()=>{
         m.pipe([[0,0,0,.084],[0,-.022,.139,.074],[0,-.032,.241,.008]],brass,7);
       });
     });
   });
 }
 // Ember drake. The two outer wing joints carry the membrane and its
 // supporting fingers together. The neck and jaw unfold on a flame attack.
 function drake(m,p){
   const night='271f39',scute='554061',skin='663e52',belly='dc7036',
     horn='f5cd91',ember='ff6721!',core='ffba43!',rim='82373b';
   const spike=(x,y,z,h,r=.067)=>m.pipe([[x,y,z,r],[x,y+h*.624,z-h*.142,r*.611],
     [x,y+h,z-h*.518,.003]],(i,j)=>j?ember:rim,6);
   m.joint('keel',[0,1.416,-.011],()=>{
     m.pipe([[0,-.08,-.641,.132,.147],[0,-.034,-.371,.236,.225],[0,.055,.012,.331,.339],
       [0,.053,.376,.302,.344],[0,.089,.564,.193,.221]],(i,j)=>i<=1||i>=10?belly:i===2||i===9?rim:j%2?scute:night,12);
     for(let i=0;i<6;i++){
       const z=.365-i*.162,h=.331+.019*sin(i*.936)-.034*Math.max(0,i-2);
       m.oval(0,h-.08,z,.251-i*.019,.133,.14,(i,j)=>j===2?rim:night,8,4,[.212,0,0]);
       spike(0,h,z,.116+.103*sin(1.196+i*.584));
     }
     m.joint('tail',[0,-.091,-.525],()=>{
       m.pipe([[0,0,.038,.174],[0,.036,-.285,.131],[0,.063,-.561,.095]],scute,9);
       spike(0,.102,-.196,.122);
       m.joint('lash',[0,.063,-.513],()=>{
         m.pipe([[0,0,.022,.099],[0,.011,-.246,.071],[0,.117,-.687,.028]],night,8);
         m.joint('sting',[0,.081,-.488],()=>{
           both(s=>blade(m,s,[0,.061],[.162,-.387],.066,0,belly));
           m.pipe([[0,0,0,.062],[0,.058,-.176,.086],[0,.206,-.445,.002]],ember,6);
         });
       });
     });
     both(s=>{
       m.joint('foot'+s,[s*.177,-.088,-.242],()=>{
         m.oval(s*.055,-.072,-.049,.122,.196,.146,scute,8,5,[.457,0,s*.283]);
         m.pipe([[s*.061,-.103,-.089,.101],[s*.083,-.218,-.31,.084],[s*.089,-.321,-.195,.063]],night,7);
         for(const i of [-1,0,1])m.pipe([[s*.086+i*.032,-.321,-.201,.034],
           [s*.087+i*.067,-.354,-.116,.027],[s*.091+i*.083,-.303,-.069,.002]],horn,5);
       });
       m.joint('wing'+s,[s*.189,.18,.24],()=>{
         const elbow=[s*.727,.163,-.078],wrist=[s*1.023,.186,.46];
         vane(m,s,[[-.031,.02],[.711,-.016],[.877,-.658],[.414,-.631],[.093,-.864]],-.001,.044,rim);
         for(let j=0;j<3;j++){
           const x=.112+j*.232;
           vane(m,s,[[x,.019],[x+.203,-.206],[x+.094,-.438-j*.059]],.045,.024,j===1?p.light:p.dye);
         }
         m.pipe([[0,0,0,.128],[s*.337,.035,-.16,.123],[...elbow,.098],[...wrist,.085]],night,8);
         m.pipe([[s*.014,.078,.074,.065],[s*.325,.086,-.081,.067],
           [s*.66,.21,-.008,.052],[s*.97,.236,.45,.032]],p.dye,7);
         m.pipe([[...elbow,.073],[s*.811,.29,-.241,.042],[s*.846,.36,-.426,.003]],horn,6);
         m.oval(s*.244,.095,-.037,.232,.136,.224,p.mid,9,4,[.414,.187*s,0]);
         m.ring(s*.239,.204,-.043,.112,.02,gold,[.969,.244*s,0],12,5);
         m.gem(s*.231,.206,-.029,.069,.075,p.gem);
         m.joint('wrist'+s,wrist,()=>{
           // Webs are separate convex lobes with scalloped trailing edges.
           const tips=[[-.126,-1.116],[.371,-1.302],[.845,-1.116],[1.148,-.631],[1.309,-.163]];
           for(let j=0;j<4;j++){
             const a=tips[j],b=tips[j+1],mid=[(a[0]+b[0])*.41,(a[1]+b[1])*.396];
             for(const [c,d] of [[a,mid],[mid,b]]){
               vane(m,s,[[.012,0],c,d],-.012,.038,j%2?belly:'c95136',.042);
               vane(m,s,[[.069,-.125],[c[0]*.716,c[1]*.731],[d[0]*.716,d[1]*.731]],.032,.018,
                 j===3?p.dye:j%2?'ef9140':'ed7143',.018);
             }
           }
           vane(m,s,[[-.361,-.584],[-.016,.027],[.077,-.341],[-.133,-1.169],[-.316,-.867]],-.044,.021,skin);
           for(const [i,[x,z]] of tips.entries()){
             const tx=x*.935,tz=z*.94;
             m.pipe([[0,0,0,.061],[s*x*.435,.003,z*.499,.046],[s*tx,.018,tz,.029],[s*x,.045,z,.003]],
               (a,j)=>j===2?horn:night,6);
           }
           m.pipe([[-s*.134,.009,-.213,.086],[0,.049,.031,.114],
             [s*.601,.061,.016,.09],[s*1.323,.038,-.166,.002]],(i,j)=>i===2?p.light:i>=1&&i<=4?p.dye:p.dark,7);
           m.pipe([[0,0,.023,.077],[s*.105,.109,.168,.047],[s*.261,.171,.281,.002]],horn,6);
           m.gem(s*.09,.144,.046,.061,.043,core);
         });
       });
     });
     m.joint('neck',[0,.036,.401],()=>{
       m.pipe([[0,0,-.079,.226],[0,.156,.162,.203],[0,.327,.238,.172],[0,.411,.414,.161]],
         (i,j)=>i<=1||i>=8?belly:j===1?skin:scute,10);
       m.oval(0,.071,.288,.148,.111,.111,ember,8,5);
       for(let i=0;i<3;i++)spike(0,.202+i*.094,.014+i*.063,.157);
       m.joint('head',[0,.422,.352],()=>{
         m.oval(0,.021,.148,.237,.217,.26,scute,10,6);
         m.oval(0,.022,.351,.183,.13,.231,night,10,5,[-.091,0,0]);
         m.oval(0,.006,.489,.173,.091,.117,scute,10,4);
         both(s=>{
           // A pearl tip on each swept horn, fin, eye, and nostril.
           m.pipe([[.124*s,.109,.113,.091],[s*.208,.218,-.026,.096],[s*.217,.273,-.19,.057],
             [s*.326,.409,-.361,.003]],(i,j)=>j===0?rim:j===1?brass:horn,7);
           m.pipe([[s*.143,-.014,.092,.092],[s*.284,.031,.02,.064],[s*.429,.092,-.153,.006]],belly,7);
           m.pipe([[s*.123,-.075,.114,.071],[s*.306,-.136,-.151,.002]],skin,7);
           m.oval(s*.158,.079,.319,.086,.063,.053,core,9,4,[0,s*.476,s*.324]);
           m.oval(s*.178,.073,.366,.012,.043,.009,ink,7,4);
           m.pipe([[s*.046,.083,.389,.028],[s*.141,.148,.291,.063],[s*.289,.215,.091,.016]],night,7);
           m.oval(s*.094,.052,.561,.033,.031,.031,ink,7,4);
           for(let i=0;i<3;i++)m.rod([s*.133,-.04,.478-i*.103],[s*.121,-.148+i*.019,.493-i*.111],.034,horn,5,.004);
         });
         m.diamond(0,.166,.299,.065,.139,brass);
         m.gem(0,.171,.332,.038,.068,ember);
         m.oval(0,-.074,.272,.13,.067,.115,core,8,5);
         m.joint('jaw',[0,-.072,.105],()=>{
           m.oval(0,-.039,.208,.142,.066,.254,night,9,4);
           m.oval(0,-.002,.211,.126,.042,.227,ember,8,4);
           both(s=>m.rod([s*.087,-.036,.429],[s*.099,.053,.422],.026,horn,5,.004));
         });
       });
     });
   });
 }
 // Cloud whale. The vessel is a ribbed gas envelope above a suspended
 // artillery gondola. Two independent paddle fans and tail fins keep it level.
 function whale(m,p){
   const cloth='ffdfa1',wood='89502d',deck='532e30',plank='ca803d',shadow='19314b';
   m.joint('keel',[0,1.523,.023],()=>{
     const size=[[-1.048,.076],[-.924,.133],[-.729,.287],[-.404,.421],[0,.494],[.451,.496],
          [.793,.431],[1.024,.281],[1.115,.12],[1.138,.041]];
     const paint=(i,j)=>j===1||j===6?brass:j===0||j===7?p.dark:
       i<3||i>12?i%2?white:cloth:i===3||i===12?gold:i%2?p.mid:p.dye;
     m.pipe(size.map(([z,r])=>[0,0,z,r*1.061,r]),paint,16);
     for(const i of [2,4,6]){
       const [z,r]=size[i];
       m.ring(0,0,z,r*1.02,.033,i===4?wood:gold,[0,0,0],20,6);
       if(i===4)m.ring(0,0,z+.014,r*1.044,.012,gold,[0,0,0],20,5);
     }
     m.pipe([[0,.094,-.91,.043],[0,.364,-.55,.061],[0,.523,-.011,.061],
       [0,.523,.446,.067],[0,.427,.793,.056],[0,.174,1.108,.026]],brass,7);
     m.oval(0,.506,.134,.112,.139,.144,gold,10,5);
     m.gem(0,.596,.143,.084,.157,p.gem);
     m.ring(0,.609,.161,.146,.014,light,[0,.327,.231],18,4);
     // Forward cap with clockwork eyes and a banded lower jaw.
     both(s=>{
       m.oval(s*.341,-.044,.911,.092,.106,.041,bronze,10,5,[0,s*.847,0]);
       m.oval(s*.355,-.052,.946,.077,.075,.041,shadow,10,6,[0,s*.847,0]);
       m.gem(s*.386,-.048,.967,.041,.045,p.gem);
       m.pipe([[s*.126,.123,1.089,.019],[s*.317,.089,.96,.041],[s*.47,.094,.706,.022]],gold,7);
       m.pipe([[0,-.119,1.124,.026],[s*.217,-.124,1.064,.021],[s*.38,-.112,.885,.016]],shadow,6);
       // Side keels, small inspection windows and landing brackets.
       for(let j=0;j<4;j++){
         const z=.52-j*.296,x=s*(.532-.111*Math.abs(z-.16));
         m.rod([x*.884,.012,z],[x*1.024,.012,z],.055,bronze,9);
         m.gem(x*1.032,.012,z,.036,.033,'fcd782!');
       }
       for(const z of [-.496,.507]){
         const top=[s*.419,-.114,z],end=[s*.194,-.666,z*.911];
         m.rod(top,end,.019,deck,5);
         m.rod([s*.419,-.093,z],[s*.197,-.657,-z*.781],.011,brass,5);
         m.gem(s*.401,-.211,z,.046,.054,light);
       }
       m.joint('wing'+s,[s*.414,-.069,.436],()=>{
         vane(m,s,[[-.051,.139],[.447,.182],[.731,.026],[.855,-.361],[.524,-.256],[.089,-.192]],.013,.092,gold);
         vane(m,s,[[.016,.12],[.423,.133],[.685,.004],[.789,-.299],[.444,-.212],[.07,-.161]],.044,.044,p.dye);
         blade(m,s,[.046,.086],[.726,-.206],.075,.077,p.silk);
         pivot(m,s,.077,.064,0,.086,p);
       });
       m.rod([s*.263,-.037,-.552],[s*.603,-.132,-.644],.068,wood,7);
       m.joint('drive'+s,[s*.617,-.133,-.615],()=>{
         m.pipe([[0,0,-.303,.049],[0,0,-.19,.109],[0,0,.029,.131],[0,0,.172,.081]],
           (i,j)=>j===1?shadow:gold,9);
         m.ring(0,0,.096,.109,.023,bronze,[0,0,0],14,4);
         m.gem(0,0,.161,.073,.082,p.gem);
         m.ring(0,0,-.179,.317,.022,brass,[0,0,0],20,5);
         m.joint('rotor'+s,[0,0,-.188],()=>{
           for(let j=0;j<4;j++)m.at([0,0,0],[0,.131,tau*j/4],()=>{
             m.plate([[-.031,.013],[.061,.109],[.043,.274],[-.043,.288],[-.057,.171]],.054,.04,j%2?light:plank,.002,.012);
           });
           m.gem(0,0,-.047,.071,.068,gold);
         });
       });
     });
     m.joint('fan',[0,0,-.881],()=>{
       m.pipe([[0,0,0,.122],[0,.034,-.264,.073],[0,.113,-.451,.095]],p.dark,8);
       both(s=>m.joint('ribbon'+s,[0,.099,-.317],()=>{
         vane(m,s,[[0,0],[.394,.101],[.767,-.223],[.389,-.297],[0,-.24]],.037,.086,brass);
         vane(m,s,[[.049,0],[.377,.049],[.68,-.209],[.344,-.253],[.033,-.213]],.071,.041,p.mid);
         blade(m,s,[.066,-.056],[.541,-.172],.06,.093,p.silk);
       }));
       m.pipe([[0,.021,-.113,.072],[0,.297,-.198,.087],[0,.485,-.381,.003]],gold,6);
     });
     m.joint('basket',[0,-.621,.053],()=>{
       m.block(0,-.026,0,.451,.174,1.125,wood,null,.05);
       m.pipe([[0,0,-.641,.038],[0,-.064,-.372,.201,.17],[0,-.069,.364,.223,.189],
         [0,.014,.637,.076]],deck,10);
       both(s=>{
         m.block(s*.214,.006,0,.043,.112,.972,plank);
         for(let j=-2;j<=2;j++)m.gem(s*.246,-.014,j*.181,.029,.041,'ffaf43!');
         m.rod([s*.21,.051,-.451],[s*.21,.051,.451],.022,gold,6);
       });
       m.joint('cannon',[0,-.12,.334],()=>{
         m.pipe([[0,0,-.117,.093],[0,0,.068,.181],[0,0,.283,.15],[0,0,.529,.114],
          [0,0,.551,.173],[0,0,.712,.173]],(i,j)=>j===1||j===3||j===4?brass:shadow,12);
         m.ring(0,0,.712,.143,.026,gold,[0,0,0],14,5);
         m.rod([0,0,.712],[0,0,.72],.122,ink,12);
         m.gem(0,0,.723,.058,.063,'ff813c!');
       });
     });
   });
 }
 const forms={kite,drake,whale};
 function pose(k,t,walk,phase,ready,hit,turn,pos) {
   const swift=k==='kite',heavy=k==='whale';
   const slow=1.786*t+phase,bob=sin(slow);
   if(heavy){
     const roll=.041*sin(slow*.812);
     turn('keel',.068*walk-.117*hit+.022*bob,0,roll);
     pos('keel',0,.085*bob,-.084*hit);
     turn('basket',.076*walk+.03*sin(slow-.605),0,-.75*roll);
     pos('cannon',0,0,.054*ready-.211*hit);
     turn('cannon',.174+.312*ready+.221*hit);
     turn('fan',.101+.129*sin(slow-.752),.119*sin(slow*.731));
     both(s=>{
       turn('rotor'+s,0,0,s*(t*8.548+phase));
       turn('wing'+s,0,s*.126*walk,s*(-.046+.131*sin(slow-.672)));
       turn('ribbon'+s,.114*sin(slow-1.26),0,s*.146);
     });
     return;
   }
   // A fixed clock keeps feather tips and the body in phase across a stop.
   // Gliding spreads the primaries; the lower beat lags at each distal joint.
   const a=t*(swift?7.404:5.336)+phase,glide=(.5+.5*sin(slow*.623))**2;
   const beat=(swift?.463:.387)*(1-.69*walk*glide)*(1-.55*hit);
   const flap=sin(a)*beat;
   turn('keel',.143*walk-.159*ready+.349*hit+.026*bob,0,.043*sin(slow*.826));
   pos('keel',0,.069*bob-flap*.176+.109*ready-.221*hit,-.146*ready+.143*hit);
   turn('head',-.096*walk+.114-.131*ready+.191*hit,.107*sin(.691*slow));
   turn('jaw',swift?.063+hit*.301:.081+ready*.478+hit*.756);
   both(s=>{
     turn('wing'+s,-.119-.186*walk,s*(.059+.136*walk-.171*ready+.234*hit),s*(.234+flap+.231*ready));
     turn('wrist'+s,.058-.114*walk,s*(.038+.121*walk),s*(-.215+.737*beat*sin(a-1.371)));
     turn('foot'+s,.201+.331*walk+.08*bob-.319*hit,0,s*.147);
     if(swift){
       turn('tips'+s,.086*sin(a-.933),s*.132*walk,s*.319*beat*sin(a-1.922));
       turn('ribbon'+s,.08*sin(slow-.711),s*(.036+.071*walk),s*.117);
     }
   });
   if(swift)turn('fan',-.14+.122*bob-.061*walk,.156*sin(slow*.67));
   else{
     turn('neck',-.054*walk-.386*ready+.234*hit,.071*sin(slow*.842));
     turn('tail',.081*sin(slow-.743),.29*sin(slow));
     turn('lash',.136*sin(slow-1.383),.252*sin(slow-.861));
     turn('sting',.137*sin(slow-1.892),.266*sin(slow-1.63));
   }
 }
 // Clearance is sampled from the current frame's visible buildings. Using
 // world centres here also keeps health bars, selection and projectiles aligned.
 const heights={kite:1.367,drake:1.558,whale:1.923};
 function lift(k,x,z,sites,table) {
   let h=heights[k];
   if(!h)return 0;
   for(const b of sites){
     const dx=x-b.x-.5,dz=z-b.y-.5;
     const r2=dx*dx+dz*dz;
     if(r2>34)continue;
     const t=Math.min(1,Math.max(0,(5.81-Math.sqrt(r2))/4.92));
     const tower=b.kind==='tower';
     const roof=PineTowns.heights[b.kind]*(tower?.779:1)+(b.tier===2?.556:0);
     const clearance=(b.left?1-.866*b.left/table[b.kind].build:1)*roof+.157;
     h=Math.max(h,heights[k]+(clearance-heights[k])*t*t*(3-2*t));
   }
   return h;
 }
 return {forms,scales,pose,air,lift};
})();
