'use strict';
// All motion is sampled from replay time. The same tick produces the same
// attack, spell and fall after a seek or a change of playback speed.
const PineSignals=(()=>{
 const {sin,cos,max,min,abs,floor,PI}=Math,{tau,teams}=Forge;
 const clamp=t=>min(1,max(0,t));
 const ranged=k=>k==='bow'||k==='sage'||k==='base'||k==='tower'||PineFlight.air(k);
 function position(u,tick){
   const f=u.walk?max(0,u.walk-tick%1)/u.span:0;
   return [u.x+.5+(f?(u.fromX-u.x)*f:0),u.y+.5+(f?(u.fromY-u.y)*f:0)];
 }
 function timeline(frames,rules){
   const buckets=new Map(),poses=new WeakMap();
   const wrap=a=>Math.atan2(sin(a),cos(a));
   // Keep a continuous heading and stride clock for each visible track.
   // One small cubic rounds corners between cell centres. All samples use
   // simulation time, so pausing, jumping and streaming give identical poses.
   function key(u,prev,aim,i,sites){
     const [x,z]=position(u,i),moving=!!u.walk;
     const vx=moving?(u.x-u.fromX)/u.span:0,vz=moving?(u.y-u.fromY)/u.span:0;
     const prior=poses.get(prev);
     let p=prior?.point;
     if(p&&Math.hypot(x-p.x,z-p.z)>1.4)p=null; // recall or a new contact
     const fx=vx||vz?vx:aim?aim.x-u.x:0,fz=vx||vz?vz:aim?aim.y-u.y:0;
     const desired=fx||fz?Math.atan2(fx,fz):p?.yaw??(u.side===2?u.id*1.449:u.side===1?-1.935:1.206);
     const yaw=p?p.yaw+min(.695,max(-.695,wrap(desired-p.yaw)*.54)):desired;
     const walk=clamp((p?.walk||0)+(moving?.36:-.4));
     const speed=Math.hypot(vx,vz)*(rules?.types[u.kind].step||u.span||1);
     const rate=moving?min(1.06,speed)*PineMotion.cadence[u.kind]/10:0;
     const k={x,z,vx,vz,dx:p?(vx+p.vx)*.5:vx,dz:p?(vz+p.vz)*.5:vz,yaw,walk,rate,cycles:p?p.cycles+p.rate:0};
     // Store only the neighbouring points. A visible actor retained for
     // an effect must not keep its entire future track alive.
     if(PineFlight.air(u.kind)){
       const turn=p?min(.381,max(-.381,(p.yaw-yaw)*.884)):0;
       k.bank=(p?.bank||0)*.661+turn*.339;
       const target=PineFlight.lift(u.kind,x,z,sites,rules.types);
       k.altitude=p?Math.max(target,p.altitude-.128):target;
     }
     if(p)prior.next=k;
     poses.set(u,{point:k});
   }
   function motion(u,tick){
     const {point:p,next:q}=poses.get(u),f=tick%1;
     if(!q)return p;
     const t=f*f*(3-2*f),linear=(a,b)=>a+(b-a)*f;
     const blend=(a,b,da,db)=>a+(b-a)*t+f*(1-f)*(da*(1-f)-db*f);
     return {x:blend(p.x,q.x,p.dx,q.dx),
       z:blend(p.z,q.z,p.dz,q.dz),
       walk:linear(p.walk,q.walk),yaw:linear(p.yaw,q.yaw),cycles:linear(p.cycles,q.cycles),bank:linear(p.bank||0,q.bank||0),
       altitude:linear(p.altitude||0,q.altitude||0)};
   }
   // Include the last physical hit location even when the camera has culled
   // the model, or a lethal impact removes it from the next frame.
   function contact(u){
     const p=poses.get(u)?.point,k=u.kind;
     if(p)return {x:p.x,z:p.z,h:(p.altitude||0)+PineUnits.actors[k]*PineMotion.offsets[k]*.595};
     const scale=k==='tower'?.779:k==='farm'?.877:1;
     return {x:u.x+.5,z:u.y+.5,h:((PineTowns.heights[k]||1.44)+(u.tier===2?.556:0))*scale*.49};
   }
   function add(event,before,after){
     for(let j=floor((event.tick-before)/10);j<=floor((event.tick+after)/10);j++){
       if(!buckets.has(j))buckets.set(j,[]);
       buckets.get(j).push(event);
     }
   }
   const list=s=>[...s.units,...s.creeps,...s.buildings];
   // When a plot is reused, finish the old collapse at the first occupied
   // frame. Store the cut on the event so that seeking and live play agree.
   const ruins=[],radius=u=>rules?.types?.[u.kind]?.r||0;
   let prev=new Map(),cursor=0;
   function extend(){
    while(cursor<frames.length){
     const i=cursor++,f=frames[i],current=new Map(list(f).map(u=>[u.id,u]));
     const targets=new Map(f.hits);
     for(const u of [...f.units,...f.creeps]){
       const [op,id]=u.order||[];
       const aim=current.get(targets.get(u.id))||
         (op==='mine'?f.mines.find(m=>m.id===id):['attack','repair','build'].includes(op)?current.get(id):null);
       key(u,prev.get(u.id),aim,i,f.buildings);
     }
     for(const [from,to] of f.hits){
       const a=prev.get(from),b=prev.get(to);
       if(!a||!b||a.remembered||b.remembered)continue;
       const shot=ranged(a.kind);
       const end=shot?contact(current.get(to)||b):null;
       add({type:'hit',tick:i,release:i-(shot?2.69:0),shot,a,b,end},8,8);
     }
     for(const e of f.effects||[])if(e.tick===i)add({type:'spell',...e},5,14);
     for(const u of prev.values()){
       if(current.has(u.id)||u.remembered||f.lost?.includes(u.id))continue;
       const e={type:'fall',u,tick:i,until:i+6.9};
       add(e,0,7);
       if(u.left!==undefined)ruins.push(e);
     }
     for(let j=ruins.length-1;j>=0;j--){
       const e=ruins[j],a=e.u;
       if(i<e.until&&f.buildings.some(b=>!b.remembered&&
          max(abs(a.x-b.x),abs(a.y-b.y))<=radius(a)+radius(b)))e.until=i;
       if(i>=e.until)ruins.splice(j,1);
     }
     prev=current;
    }
   }
   extend();
   let oldest=-1;
   return tick=>{
     extend();
     // Live matches explicitly release old observation frames. Recordings
     // keep theirs, so every effect stays seekable in either direction.
     if(tick>40&&frames[floor(tick)-40]===null){
       while(oldest<floor(tick/10)-2)buckets.delete(oldest++);
     }
     const events=[],fallen=[],actions=new Map(),hurt=new Map(),cast=new Map();
     for(const e of buckets.get(floor(tick/10))||[]){
       const age=tick-e.tick;
       if(e.type==='fall'){
         if(age>=0&&tick<e.until){fallen.push(e);events.push(e)}
       }else if(e.type==='hit'){
         const k=e.a.kind,period=k==='giant'?10.3:k==='rider'?7.4:8.514;
         const phase=.48+(tick-e.release)/period;
         if(phase>=0&&phase<1)actions.set(e.a.id,{phase,target:e.b,end:e.end});
         if(age>=0&&age<3.6)hurt.set(e.b.id,age/3.6);
         if(age>=-3.3&&age<5.4)events.push(e);
       }else{
         if(age>=-4.8&&age<5.2){
           actions.set(e.id,{phase:(age+4.8)*.1,target:e});
           cast.set(e.id,Math.sin(PI*(age+4.8)*.1));
         }
         if(age>=-1.6&&age<13.5)events.push(e);
       }
     }
     return {events,fallen,actions,hurt,cast,motion};
   };
 }
 function overlay(canvas,lens){
   const c=document.createElement('canvas');
   c.className='pine-hud';c.setAttribute('aria-hidden','true');
   Object.assign(c.style,{position:'absolute',inset:'0',pointerEvents:'none',width:'100%',height:'100%',imageRendering:'auto'});
   canvas.after(c);
   const g=c.getContext('2d');
   let W,H,tick,unit;
   function project(x,z,rise=0){
     const [u,v]=lens.project(x,z,rise);
     return [u*W,v*H];
   }
   function line(points,color,w,close=false,fill=null){
     if(points.length<2)return;
     g.beginPath();g.moveTo(...points[0]);
     for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
     if(close)g.closePath();
     if(fill){g.fillStyle=fill;g.fill()}
     g.strokeStyle=color;g.lineWidth=w;g.stroke();
   }
   function disk(x,y,r,c){
     g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
   }
   function glow(x,y,r,c){
     if(r<=0)return;
     const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,c);f.addColorStop(1,c.slice(0,7)+'00');
     disk(x,y,r,f);
   }
   function spark(x,y,s,c){
     line([[x-s,y],[x-s*.24,y-s*.204],[x,y-1.36*s],[x+s*.167,y-s*.153],[x+s,y],
       [x+s*.17,y+s*.17],[x,y+s*1.37],[x-s*.16,y+s*.21]],c,.37,true,c);
   }
   function sparks(x,y,z,u,size,c,count){
     for(let j=0;j<count;j++){
       const a=j*2.393+.161,r=size*(.32+abs(sin(j*11))*.72)*u;
       const [px,py]=project(x+cos(a)*r,z+sin(a)*r,y+(-u*u+u)*size*(1.26+cos(j)));
       spark(px,py,max(.6,(1-u)*unit*size*(.032+.044*abs(sin(j)))),j%2?c:'#fff5bd');
     }
   }
   // Vary the size and spread along each trajectory. Use event time and a
   // stable seed so scrubbing reproduces the same flame and smoke.
   function exhaust(path,q,fire,seed){
     const count=unit<28?5:13,head=clamp(q);
     const length=fire?.517:.42;
     for(let i=count;i>=0;i--){
       const f=i/count,at=q-f*length;
       if(at<0||at>head)continue;
       const [x,y]=path(at),a=seed*.271+i*2.399+q*3.71;
       const spread=unit*f*(fire?.165:.08),r=max(1.25,unit*(fire?.154:.078));
       const dx=cos(a)*spread,dy=sin(a)*spread-unit*f*f*(fire?.097:.134);
       g.globalAlpha=1-f;
       glow(x+dx,y+dy,r*(1.45+1.14*abs(sin(a*3.19))),fire?'#ff4b10ee':'#543740b9');
       if(fire){
         const [tx,ty]=path(max(0,at-.118-.073*sin(a)));
         const vx=x-tx,vy=y-ty,span=Math.hypot(vx,vy)||1;
         const side=r*(.72-.55*f)/span;
         const px=x+dx*.73,py=y+dy*.73;
         const edge=[tx+dx*1.56,ty+dy*1.56];
         g.globalAlpha=(1-f)**.75;
         const color=i%2?'#ff5b0d':'#ffad25';
         line([[px,py],[px-vx*.2-vy*side,py-vy*.2+vx*side],edge,
           [px-vx*.28+vy*side,py-vy*.28-vx*side]],color,.37,true,color);
         if(i%3===1)disk(x+dx*1.857,y+dy*1.857,max(.75,r*.151),'#fff8a8');
       }
     }
     g.globalAlpha=1;
   }
   function shot(e,t,items){
     const k=e.a.kind,fire=k==='drake',bomb=k==='whale',wind=k==='kite';
     const target=items.find(p=>p.u.id===e.b.id);
     const x=target?.x??e.end?.x??e.b.x+.5,z=target?.z??e.end?.z??e.b.y+.5;
     const h=target?target.h+target.size*(target.u.left!=null?.49:.595):e.end?.h??.704;
     const [bx,by]=project(x,z,h);
     if(bx<-W*.5||bx>W*1.5||by<-H||by>H*2)return;
     const magic=k==='sage',color=magic||wind?'#85eefc':fire?'#ff8134':'#ffcf66';
     if(e.shot&&(t<0||(fire||bomb)&&t<1.39)){
       const q=1+t/2.69;
       if(q<0)return;
       const shooter=items.find(p=>p.u.id===e.a.id);
       const sx=shooter?.x??e.a.x+.5,sz=shooter?.z??e.a.y+.5;
       const start=shooter&&PineFlight.air(k)?shooter.h+(bomb?.591:wind?.861:1.164):
         k==='base'?2.03:k==='tower'?1.873:magic?1.569:.924;
       const muzzle=min(.65,(fire?.921:bomb?.841:wind?.48:.217)/max(.001,Math.hypot(x-sx,z-sz)));
       const path=p=>project(x+(sx-x)*(1-muzzle)*(1-p),z+(sz-z)*(1-muzzle)*(1-p),
          h+(start-h)*(1-p)+(bomb?2.306:fire||wind?.24:magic?.973:1.324)*p*(1-p));
       const [a,b]=path(clamp(q)),[d,f]=path(clamp(q-.154));
       if(fire||bomb){
         exhaust(path,q,fire,e.a.id);
         if(q<1){
           if(q<.491){
             const [px,py]=path(0);
             glow(px,py,unit*(bomb?.656:.447)*(1-q),'#ffbc57ff');
             if(bomb)disk(px,py,max(1,unit*.128*(1-q)),'#fff4b1');
           }
           glow(a,b,max(7,unit*(bomb?.283:.491)),'#ff681af7');
           line([path(max(0,q-.103)),[a,b]],'#ffe28e',max(1.39,unit*(fire?.044:.039)));
           disk(a,b,max(2,unit*.091),bomb?'#39283a':'#fffadb');
           if(bomb)disk(a-unit*.025,b-unit*.039,max(.74,unit*.031),'#ffac59');
         }
       }else if(magic||wind){
         if(wind){
           for(const s of [-1,1]){
             const track=[];
             for(let i=0;i<=9;i++){
               const shift=i*.036,offset=s*unit*.064*sin(shift*9.697);
               const [x,y]=path(max(0,q-shift));
               track.push([x+offset*cos(shift*12+q*4),y+offset*sin(shift*12+q*4)]);
             }
             line(track,'#abfffab9',max(.86,unit*.017));
           }
         }
         line([path(max(0,q-.251)),[d,f],[a,b]],'#82fff581',max(1.51,unit*.043));
         glow(a,b,max(5,unit*.364),'#22d9ffb5');
         spark(a,b,max(3,unit*.113),'#eeffff');
       }else{
         line([[d,f],[a,b]],'#633118',max(2.291,unit*.057));
         line([[d,f],[a,b]],'#ffd785',max(1.14,unit*.021));
         disk(a,b,max(1.45,unit*.035),'#fffee8');
       }
     }
     if(!e.shot&&t>-.972&&t<1.253){
       const u=(t+.972)/2.225;
       const sweep=[],a=Math.atan2(e.b.y-e.a.y,e.b.x-e.a.x);
       const r=k==='vanguard'||k==='giant'?1.252:.903;
       for(let i=0;i<=8;i++){
         const p=max(0,u-i*.059),ang=a+1.006-p*1.892;
         sweep.push(project(e.a.x+.5+r*cos(ang),e.a.y+.5+r*sin(ang),1.216-p*.899));
       }
       g.globalAlpha=sin(PI*u);
       line(sweep,k==='vanguard'?'#3ae3ff8f':'#ffde929f',max(3,unit*.132));
       line(sweep,'#ffffe4',max(1,unit*.039));g.globalAlpha=1;
     }
     if(t<0)return;
     const u=t/5.4;
     g.globalAlpha=1-u;
     glow(bx,by,max(5,unit*(.44+u*.22)),magic?'#aeefffcc':'#fff0bbce');
     if(u<.54)spark(bx,by,max(2,unit*.209)*(1-u),'#fffae7');
     if(fire||bomb){
       const r=(fire?1.13:1.48)*Math.sqrt(u);
       for(let j=0;j<8;j++){
         const d=r*(.183+.297*abs(sin(j*3.18+1.02))),ang=j*2.398+e.a.id;
         const [px,py]=project(x+cos(ang)*d,z+sin(ang)*d,h*.86+u*u*(.78+.38*cos(ang)));
         const size=unit*(.122+.164*abs(cos(ang)))*sin(PI*Math.sqrt(u));
         if(size>0)glow(px,py,size*1.74,bomb?'#654146c9':'#ff6422c4');
       }
       glow(bx,by,unit*(.486+.963*u),'#ff5622e0');
       ring(x,z,r,'#ffd061c2',max(1.3,unit*.046)*(1-u),0,tau,'#ff802330',fire?.161:h*.846);
       sparks(x,h,z,u,1.379,color,14);
     }else sparks(x,h,z,u,.679,color,7);
     g.globalAlpha=1;
   }
   function ring(x,z,r,c,width,start=0,end=tau,fill=null,h=.043){
     const points=[];
     for(let i=0;i<=40;i++){
       const a=start+(end-start)*i/40;
       points.push(project(x+r*cos(a),z+r*sin(a),h));
     }
     line(points,c,width,end-start>=tau-.001,fill);
   }
   function spell(e,rules,t){
     const active=e.skill==='sanctuary'&&t>=13;
     const x=e.x+.5,z=e.y+.5,s=rules.spells?.[e.skill],r=s?.radius||2;
     const heal=e.skill==='mend'||e.skill==='sanctuary',thunder=e.skill==='storm';
     const c=heal?'#89ffcf':thunder?'#94e6ff':'#ffdc8e';
     const a=tick*.056,q=clamp(t/13.5),power=active?.36:(1-q*q)*clamp((t+1.6)/1.776);
     g.globalAlpha=power;
     const [X,Y]=project(x,z,.161);
     const rad=r*(active?1:.35+.65*Math.sqrt(min(1,q*3.7)));
     ring(x,z,rad,c,max(1.3,unit*.041),0,tau,c+'22');
     for(let i=0;i<6;i++){
       const b=tau*i/6+(active?a*.425:a);
       ring(x,z,rad*.895,c+'de',max(1.1,unit*.018),b,b+.653);
       const [u,v]=project(x+cos(b)*rad,z+sin(b)*rad,.087);
       spark(u,v,max(2,unit*.113),c);
     }
     if(!active){
       glow(X,Y,rad*unit*.837,c+'44');
       if(heal){
         for(let j=0;j<16;j++){
           const step=(q+j*.736)%1,b=j*2.374,p=rad*(.416+.487*abs(sin(j*33)));
           const [u,v]=project(x+cos(b)*p,z+sin(b)*p,step*2.066);
           g.globalAlpha=sin(step*PI)*power;
           line([[u,v],[u,v+step*unit*.889]],'#a5fadd73',max(1,unit*.02));
           spark(u,v,max(1,unit*.094),'#defff0');
         }
       }else if(thunder){
         for(let j=0;j<4;j++){
           const b=j*2.243,radius=rad*(j===0?0:.537);
           const [u,v]=project(x+cos(b)*radius,z+sin(b)*radius,.12);
           const bolts=Array.from({length:10},(_,i)=>[u+unit*((i?sin(j*9+i*72+floor(t*1.59))*.287:0)+i*.105),v-i*unit*.739]);
           line(bolts,'#56dfff77',max(5,unit*.253));line(bolts,'#e3ffff',max(2,unit*.074));
           glow(u,v,unit*1.26,'#6edcffad');
         }
       }else sparks(x,.23,z,q,2.121,c,24);
     }
     g.globalAlpha=1;
   }
   function portal(p){
     const t=tick-p.tick,q=clamp(t/(p.end-p.tick||1));
     const arrive=tick>=p.end,c=teams[p.side].ui;
     if(arrive&&p.outcome!=='arrived')return;
     const x=(arrive?p.toX:p.x)+.5,z=(arrive?p.toY:p.y)+.5;
     const a=tick*.18,r=2.1;
     g.globalAlpha=arrive?clamp(1-(tick-p.end)/10):.83;
     ring(x,z,r,c,2.38,0,tau,c+'23');
     ring(x,z,r*.939,'#ffeca6',2.76,-PI/2,-PI/2+q*tau);
     for(let i=0;i<12;i++){
       const b=a+i*tau/12,xx=x+r*cos(b),zz=z+r*sin(b);
       const [X,Y]=project(xx,zz,.05);
       line([[X,Y],project(xx,zz,1.382*q)],c+'a6',max(1,unit*.069));
       spark(X,Y,max(2,unit*.089),'#ffe7be');
     }
     g.globalAlpha=1;
   }
   function labels(list,rules){
     const far=unit<19,boxes=[];
     const mark=(x,y,w,h,f,c)=>{
       g.fillStyle='#0a1822e8';g.fillRect(x-1,y-1,w+2,h+2);
       g.fillStyle=c;g.fillRect(x,y,Math.ceil(w*clamp(f)),h);
     };
     const heads=list.filter(p=>PineUnits.actors[p.k]);
     // Reserve screen space for faces, then place hero bars before smaller ones.
     for(const {u,k,x,y,top,side} of list){
       const spec=rules.types[k]||{},color=teams[side].ui,hero=!!u.level;
       if(x<-28||x>W+28)continue;
       if(k==='beacon'){
         const progress=u.progress/rules.vision.beacon.ticks;
         if(u.contested||progress>0)mark(x-13,top-4,26,3,progress,teams[u.taking]?.ui||'#ffdf81');
         if(!far)spark(x,top-6,3.1,color);
         continue;
       }
       if(k==='mine'||u.remembered||u.hp==null)continue;
       const hp=u.hp/(u.maxHp||spec.hp);
       if(!hero&&!u.left&&(far&&PineUnits.actors[k]||!u.training&&!u.upgrade&&hp>=1)){
         if(!far||side===2||k==='worker')continue;
         if(spec.air){line([[x-4,y+1],[x,y-3],[x+4,y+1],[x,y]],'#101d2f',1,true,color);continue}
         const r=spec.r!=null?3.057:1.921;
         disk(x,y,r+.943,'#102831c2');disk(x,y,r,color);continue;
       }
       if(side===2&&far||far&&!hero&&!u.left)continue;
       const w=Math.round(hero?min(51,max(21,unit*.853)):min(spec.r?69:36,max(13,unit*(spec.r?1.606:.61))));
       let a=Math.round(x-w/2),b=Math.round(max(6,top-(hero?9:3)));
       if(b>H+15||y<0)continue;
       const h=hero?4:far?2:3;
       const initial=b;
       for(let pass=0;pass<3;pass++){
         const prev=b;
         if(!far)for(const p of heads){
           if(p.u===u||abs(p.x-x)>w*.5+unit*.189)continue;
           if(b>p.top-8&&b<p.top+(p.y-p.top)*.362)b=p.top-10;
         }
         for(const q of boxes)if(abs(q.x-x)<(w+q.w)/2+10&&abs(q.y-b)<11)b=q.y-13;
         if(b===prev)break;
       }
       b=max(5,Math.round(b));
       if(!hero&&initial-b>unit*.621)continue;
       if(initial-b>9)line([[x,b+6],[x,initial]],'#dcdcc2a1',1);
       boxes.push({x,y:b,w});
       if(hero){
         const r=far?6:8,mid=b+(u.maxMana?4:1);
         g.fillStyle='#142435';g.strokeStyle='#ffd687';g.lineWidth=1.25;
         g.beginPath();g.arc(a-r-1,mid,r,0,tau);g.fill();g.stroke();
         g.fillStyle='#ffe8b2';g.font='bold '+(far?9:11)+'px Arial';g.textAlign='center';
         g.fillText(u.level,a-r-1,mid+3.66);
         if(u.maxMana)mark(a,b+h+1,w,3,u.mana/u.maxMana,'#558ffd');
         if(u.shield)mark(a,b-3,w,1,1,'#cbfff5');
       }
       mark(a,b,w,h,hp,color);
       if(u.left||u.training||u.upgrade){
         const f=u.left?u.left/spec.build:u.upgrade?u.upgrade/rules.upgrade.time:
           u.training.left/rules.types[u.training.kind].train;
         mark(a,b+h+1,w,2,1-f,'#ffe195');
       }
     }
   }
   function draw(time,frame,state,rules,items,dpr,clean=false){
     if(c.width!==canvas.width||c.height!==canvas.height){c.width=canvas.width;c.height=canvas.height}
     W=c.width/dpr;H=c.height/dpr;unit=W/lens.projection.span;tick=time;
     g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
     g.lineJoin='round';g.lineCap='round';
     for(const e of state.events){
       const age=time-e.tick;
       if(e.type==='hit'){if(!state.arrows?.has(e))shot(e,age,items)}
       else if(e.type==='spell')spell(e,rules,age);
       else if(e.type==='fall'){
         const q=age/7;
         g.globalAlpha=(1-q)*.887;
         sparks(e.u.x+.5,.135,e.u.y+.5,q,e.u.order?.994:1.923,'#ddae6f',13);
         g.globalAlpha=1;
       }
     }
     for(const e of frame.effects||[])if(e.skill==='sanctuary'&&time-e.tick>=13.5)spell(e,rules,time-e.tick);
     for(const p of frame.portals||[])portal(p);
     const marks=[];
     for(const {u,k,x,z,h,size,side} of items){
       const [X,Y]=project(x,z,h);
       if(Y<-5||Y>H+unit*4)continue;
       const top=project(x,z,h+size*(PineFlight.air(k)?1.217:1))[1];
       if(u.level){
         const a=time*.101+u.id;
         for(let i=0;i<3;i++){
           const b=a+i*2.094,j=(time*.087+i*.387)%1;
           const [px,py]=project(x+cos(b)*.714,z+sin(b)*.714,j*.689);
           g.globalAlpha=sin(j*PI);spark(px,py,max(1.16,unit*.032),'#ffe19a');
         }
         g.globalAlpha=1;
       }
       if(k==='worker'&&u.work&&!u.walk&&unit>=28){
         const phase=(time*.143+u.id*.483)%1;
         const target=frame.mines.find(m=>m.id===u.order?.[1]);
         if(target&&phase>.487)sparks(target.x+.5,.781,target.y+.5,(phase-.487)*1.949,.671,'#ffcb4e',4);
       }
       if(u.walk&&!PineFlight.air(k)&&frame.terrain[u.y]?.[u.x]==='~'&&unit>=21)ring(x,z,.303+(time*.091%1)*.361,'#cef8ff9c',1.16);
       marks.push({u,k,x:X,y:Y,top,side});
     }
     if(!clean)labels(marks.sort((a,b)=>Number(!!b.u.level)-Number(!!a.u.level)||a.top-b.top),rules);
   }
   return {draw,dispose:()=>c.remove()};
 }
 return {position,timeline,overlay};
})();
