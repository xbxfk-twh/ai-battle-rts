'use strict';
// The gallery and the match instantiate the very same geometry and skeletons.
const PineGallery=(()=>{
 const T=THREE,{tau}=Forge;
 const cast=['vanguard','sage','kite','drake','whale','guard','bow','rider','giant','worker','wolf','bear'];
 const sites=['base','port','barracks','farm','tower','camp','mine','beacon'];
 const lore={
   kite:['空军  ·  侦察截击','Air  ·  Interceptor','风鸢先看见敌人。让它沿敌军侧翼巡逻，截击落单的烬翼，或从主城上空飞过，找到后方矿场。','The white wings scout ahead. Patrol a flank to catch a lone Emberwing or fly over the keep to find the mines behind it.'],
   drake:['空军  ·  对地溅射','Air  ·  Splash damage','颈下的火囊在俯冲前亮起。朝挤在一起的弓手喷火，随后退回风鸢身后。它无法还击空中目标。','Emberwings dive at clustered ground troops. Flame spills onto adjacent foes. Pull back behind your Windkites if an interceptor arrives.'],
   whale:['空军  ·  攻城','Air  ·  Siege','升到二本后，空港能放飞云鲸。吊舱底下的重炮只瞄准建筑。让它贴着山脊绕向敌人最后一座农舍。','Upgrade the keep to launch a Cloudwhale. Its underslung cannon only hits structures. Slip past the fighting and find the last farm.'],
   port:['空港  ·  训练','Town  ·  Skyport','看风向袋，圆台就是起飞点。风鸢和烬翼开局就能训练，升级主城后解锁云鲸。可将集结点放在屋顶上。','A brass compass marks the flight deck. Train Windkites and Emberwings immediately, then upgrade your keep for Cloudwhales. Rally above rooftops.'],
   vanguard:['英雄  ·  近战','Hero  ·  Melee','白鬃在队伍最前方。巨剑劈开密集的前排，雷陨追击退入后方的弓手。','A white mane at the head of the line. Cleave through a tight front, then call down a storm on the archers behind.'],
   sage:['英雄  ·  支援','Hero  ·  Support','月环悬在长发后，法杖上的星球指向伤员。她能为前线疗伤，也能撑起保护全队的星界。','A halo of moons and a moving orrery. She heals the wounded and shelters her companions inside Sanctuary.'],
   guard:['步兵  ·  拦截','Infantry  ·  Intercept','窄剑配鸢盾，盾上刻着家乡的冷杉。让近卫守在两翼，拦住冲向弓手的骑兵。','A fir tree marks each kite shield. Cover the flanks and cut off riders before they reach the archers.'],
   bow:['步兵  ·  远射','Infantry  ·  Ranged','绿兜帽下露出一缕赤发，背后的箭羽比斗篷更醒目。依托林地，在近卫身后攒射。','A green hood, a curl of red hair and bright fletching. Fire from cover behind a line of guards.'],
   rider:['骑兵  ·  追击','Cavalry  ·  Pursuit','盔顶的长翎和马披一起起伏。带着骑枪绕过盾墙，截击弓手和落单的工人。','A high plume above a chestnut mount. Ride around the shields and intercept exposed archers and workers.'],
   giant:['步兵  ·  攻城','Infantry  ·  Siege','铜环束起长须，熔炉里取出的重锤仍有余火。给他开一条靠近城墙的路。','Copper bands bind his beard and embers glow in the hammer. Clear a path to the enemy walls.'],
   worker:['后勤  ·  建造','Economy  ·  Builder','矿灯照亮背篓里的金块。工人负责采集、施工和维修，每趟往返都影响下一支部队何时出门。','A brass lamp and a basket of ore. Workers gather, build and repair. Every trip counts toward the next recruit.'],
   wolf:['野兽  ·  巡猎','Wildlife  ·  Predator','银背狼竖起耳朵，露出白色獠牙。穿过它的领地时，别让工人走在最前面。','Ears pricked, fangs bared. Keep workers out of the lead when crossing wolf territory.'],
   bear:['野兽  ·  领地','Wildlife  ·  Territorial','低矮的耳朵藏在厚毛里。棕熊挥爪很慢，但独行的斥候很难扛住第二次。','Small ears under a heavy coat. A slow but formidable opponent for an isolated scout.'],
   base:['城防  ·  中枢','Town  ·  Command','尖顶下的大厅招募工人与英雄。升级主城后，前庭加盖双塔，第二位英雄即可出战。','Recruit workers and heroes here. Upgrade to a twin-turreted citadel to field a second hero.'],
   farm:['后勤  ·  人口','Economy  ·  Supply','风车旁有一小片南瓜地。农舍完工后，部队可以招募更多成员。','A windmill and a patch of pumpkins. Finish the farm to raise the supply cap.'],
   camp:['后勤  ·  采矿','Economy  ·  Mining','装满金块的小车停在棚前。在新矿点旁建一座矿站，可以缩短工人往返的路程。','Ore carts wait outside the awning. Build near a new deposit to shorten each supply run.'],
   barracks:['军备  ·  训练','Town  ·  Recruitment','交叉双剑下是训练场，烟囱旁堆着刚修好的盾牌。这里训练四类常规战士。','Crossed blades mark the training grounds. The forge outfits all four regular troop types.'],
   tower:['城防  ·  远射','Town  ·  Defense','箭塔从高处守望周围的林地。把它立在矿区前，掩护工人回程。','A high firing platform for guarding a mine or the return trip home.'],
   mine:['资源  ·  金矿','Resource  ·  Gold','金色矿脉伸出灰岩。矿金耗尽后，原地会留下一片碎石。','Bright seams of ore rise from the granite. Only rubble remains once the mine runs dry.'],
   beacon:['中立  ·  视野','Neutral  ·  Vision','星石悬浮在铜环中央。占领烽火台，可以看清周围敌军的动向。','A suspended stone turns in brass rings. Capture the beacon to spot movement nearby.']
 };
 function plinth(){
   const m=new Forge.Sculpt(),core=new T.Group(),rim='af783dm';
   m.lathe([[-.641,1.221],[-.553,1.435],[-.462,1.493],[-.432,1.49],[-.383,1.386],[-.196,1.396],
     [-.163,1.463],[-.108,1.482],[-.084,1.472],[-.063,1.398],[-.028,1.366]],
     (_,i)=>['101922','273340',rim,'53616b','203040','435062','1c2637','d79b48m','443844','444e57'][i],48);
   for(let j=0;j<24;j++){
     m.at([0,0,0],[0,j*tau/24,0],()=>{
       m.diamond(0,-.303,1.397,.057,.074,rim,.019);
       if(j%3===0)m.diamond(0,-.308,1.424,.031,.05,'56ddd0!',.016);
       m.block(0,-.058,1.247,.318,.111,.267,j%2?'50555a':'47525b',null,.017);
     });
   }
   m.lathe([[-.062,1.135],[-.004,1.127]],'3b454d',40);
   for(const r of [1.082,1.009])m.ring(0,-.001,0,r,.009,rim,[-tau/4,0,0],64);
   core.add(Forge.create(m.baked()));
   const items=[],random=PineGrove.rng(37);
   for(let i=0;i<54;i++){
     const a=tau*random(),r=.948+random()*.365;
     if(Math.cos(a)>.842)continue;
     items.push([i%10===0?5:i%3===0?8:7,Math.sin(a)*r,-.009,Math.cos(a)*r,i%10===0?.268:.51+random()*.69,a,.73]);
   }
   items.push([10,-.951,.009,.735,.733,.328],[10,1.158,.01,.27,.857,.197]);
   PineGrove.scatter(core,items);
   const mat=new T.MeshBasicMaterial({color:0x092335,map:PineStudio.spot,depthWrite:false,transparent:true,opacity:.77});
   const blob=new T.Mesh(new T.PlaneGeometry(1.857,1.174),mat);
   blob.rotation.x=-tau/4;blob.position.y=.01;core.add(blob);
   return core;
 }
 function fireflies(){
   const pos=[],color=[],rng=PineGrove.rng(31);
   for(let i=0;i<105;i++){
    pos.push((rng()-.5)*8,rng()*5-.89,rng()*-3.2-.1);
    color.push(...(i%3===0?[.24,.814,1]:[.991,.704,.226]));
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('color',new T.Float32BufferAttribute(color,3));
   return new T.Points(g,new T.PointsMaterial({vertexColors:true,size:5,map:PineStudio.spot,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
 }
 function mount(){
   const dialog=document.createElement('dialog');
   dialog.className='sculpture';
   dialog.setAttribute('aria-labelledby','pg-name');
   document.body.append(dialog);
   const $=s=>dialog.querySelector(s);
   dialog.innerHTML=`
    <div class="pg-room">
     <div class="pg-window">
      <canvas class="pg-bg" aria-hidden="true"></canvas>
      <canvas class="pg-scene" aria-label="3D"></canvas>
      <div class="pg-cam"><button data-spin>⟳</button><button data-near>+</button><button data-far>−</button></div>
      <small class="pg-hint"></small>
     </div>
     <div class="pg-page">
       <span class="pg-title"></span>
       <h2 id="pg-name"></h2>
       <p class="pg-tag"></p>
       <p class="pg-story"></p>
       <div class="pg-stats"></div>
       <div class="pg-actions"></div>
       <div class="pg-variants"></div>
     </div>
     <div class="pg-list"><div class="pg-group"></div><div class="pg-cast"></div></div>
     <button class="pg-exit" data-exit>×</button>
    </div>`;
   const canvas=$('.pg-scene'),r=PineStudio.device(canvas),scene=new T.Scene();
   const camera=new T.OrthographicCamera(-2,2,2,-2,.01,50);
   r.shadowMap.enabled=true;
   PineStudio.lights(scene,1024);
   const base=plinth(),fire=fireflies(),pivot=new T.Group();
   scene.add(pivot,fire);pivot.add(base);
   const pointers=new Map();
   let model,kind,side,tier,english,rules,onClose,arr,mode,spinning,paused;
   let last=0,t=0,frame,yaw,angle,zoom;
   const text=(zh,en)=>english?en:zh;
   const title=k=>PineCodex.names[k][Number(english)];
   function show(now){
     if(!dialog.open)return;
     const delta=Math.min(.06,(now-(last||now))/1e3);
     last=now;
     if(!paused)t+=delta;
     if(spinning&&!pointers.size)yaw+=delta*.48;
     const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2,1450/Math.max(rect.width,rect.height,1));
     const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
     if(w!==canvas.width||h!==canvas.height){r.setSize(w,h,false);drawValley($('.pg-bg'),true)}
     const {middle,...view}=PineLens.miniature(kind,mode,w/h,yaw,zoom);
     Object.assign(camera,view);
     camera.updateProjectionMatrix();
     camera.position.set(0,middle+Math.sin(angle)*11,Math.cos(angle)*11);
     camera.lookAt(0,middle,0);
     pivot.rotation.y=yaw;
     fire.position.y=Math.sin(t*.321)*.32;fire.rotation.y=Math.sin(t*.137)*.194;
     if(PineUnits.actors[kind]){
       const strike=mode===2?(t%1.84)/1.156:mode===3?(t%2.821)/1.818:-2;
       const active=strike>=0&&strike<1;
       PineMotion.pose(model,kind,t,mode===1?1:0,active?strike:-2,false,
         active&&mode===3?Math.sin(strike*Math.PI):0,mode===1);
     }else PineTowns.pose(model,t);
     r.render(scene,camera);
     frame=requestAnimationFrame(show);
   }
   const item=(attr,label,pressed)=>'<button '+attr+(pressed==null?'':' aria-pressed="'+pressed+'"')+'>'+label+'</button>';
   function options(){
     const a=rules.types[kind]||{},unit=!!PineUnits.actors[kind];
     const acts=[a.air?text('悬停','Hover'):text('待机','Idle'),a.air?text('飞行','Fly'):text('行走','Walk'),kind==='worker'?text('采矿','Mine'):text('攻击','Attack')];
     if(a.hero)acts.push(text('施法','Cast'));
     $('.pg-actions').innerHTML=(unit?acts.map((s,i)=>item('data-act="'+i+'"',s,mode===i)).join(''):'')+
       item('data-pause',paused?text('继续','Play'):text('定格','Pause'),paused);
     const neutral=PineStudio.sideFor(kind,0)===2;
     $('.pg-variants').innerHTML=(neutral?'':item('data-side="0"',text('蓝方','Blue'),!side)+item('data-side="1"',text('红方','Red'),side===1))+
        (kind==='base'?item('data-tier',tier===1?text('升级主城','Upgrade'):text('回到一级','Downgrade'),tier===2):'');
     $('[data-spin]').setAttribute('aria-pressed',spinning);
   }
   function refresh(){
     PineStudio.disposeActor(model);
     model=PineStudio.make(kind,side,tier);pivot.add(model);
     model.scale.setScalar(PineLens.pedestalScale(kind,tier));
     const spec=rules.types[kind]||{},info=lore[kind],n=arr.indexOf(kind)+1;
     $('#pg-name').textContent=title(kind)+(kind==='base'&&tier===2?' Ⅱ':'');
     $('.pg-title').textContent=text('松谷前线　/　模型展厅','PINEFRONT   /   MINIATURES')+'　'+String(n).padStart(2,'0');
     $('.pg-tag').textContent=info[Number(english)];
     $('.pg-story').textContent=info[2+Number(english)];
     const stats=[[text('生命','HP'),spec.hp],[text('攻击','ATK'),spec.dmg],[text('射程','RNG'),spec.range],
       [text('人口','POP'),spec.pop??(spec.supply?'+'+spec.supply:null)],[text('造价','GOLD'),spec.cost||spec.bounty],
       [text('建造','TIME'),spec.build&&spec.build/Pine.HZ+'s']];
     $('.pg-stats').innerHTML=stats.filter(p=>p[1]).slice(0,5).map(([s,v])=>'<span>'+s+'<b>'+v+'</b></span>').join('');
     for(const btn of dialog.querySelectorAll('[data-actor]'))btn.setAttribute('aria-pressed',btn.dataset.actor===kind);
     options();
   }
   function choose(k){
     if(!arr.includes(k))return;
     kind=k;mode=0;paused=spinning=false;tier=1;t=0;zoom=1;
     yaw={kite:.636,drake:.691,whale:.989,port:-.479,giant:-.386,bow:-.599,wolf:.811,bear:.776,rider:1.093}[kind]??.442;
     angle=PineFlight.air(k)?.479:PineUnits.actors[k]?.184:.414;
     refresh();
   }
   function list(sitesOnly){
     arr=(sitesOnly?sites:cast).filter(k=>rules.types[k]||k==='mine'||k==='beacon'&&rules.vision);
     $('.pg-group').innerHTML=item('data-group="0"',text('兵种','Units'),!sitesOnly)+item('data-group="1"',text('建筑','Sites'),sitesOnly);
     $('.pg-cast').innerHTML=arr.map(k=>'<button data-actor="'+k+'" aria-label="'+title(k)+'" title="'+title(k)+'"><canvas width="112" height="112"></canvas><span>'+title(k)+'</span></button>').join('');
     for(const btn of dialog.querySelectorAll('[data-actor]'))PineStudio.icon(btn.firstChild,btn.dataset.actor,side);
   }
   function select(k){
     choose(k);
     $('[aria-pressed="true"][data-actor]')?.scrollIntoView({block:'nearest',inline:'nearest'});
   }
   function magnify(ratio){zoom=Math.max(.805,Math.min(1.94,zoom*ratio))}
   canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0016))};
   canvas.onpointerdown=e=>{
     pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);
     spinning=false;options();
   };
   canvas.onpointermove=e=>{
     const p=pointers.get(e.pointerId);
     if(!p)return;
     if(pointers.size===1){
       yaw+=(e.clientX-p[0])*.014;
       angle=Math.min(1.241,Math.max(-.013,angle+(e.clientY-p[1])*.006));
     }else if(pointers.size===2){
       const q=[...pointers.values()].find(v=>v!==p);
       const distance=(x,y)=>Math.max(8,Math.hypot(x-q[0],y-q[1]));
       magnify(distance(e.clientX,e.clientY)/distance(...p));
     }
     p[0]=e.clientX;p[1]=e.clientY;
   };
   canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
   dialog.onclick=e=>{
     if(e.target===dialog)return dialog.close();
     const d=e.target.closest('button')?.dataset;
     if(!d)return;
     if('exit' in d)return dialog.close();
     if(d.group!=null){list(d.group==='1');select(arr[0]);return}
     if(d.actor)return select(d.actor);
     if(d.side!=null){side=Number(d.side);list(sites.includes(kind));return refresh()}
     if('tier' in d){tier=3-tier;return refresh()}
     if(d.act!=null){mode=Number(d.act);t=0;paused=false}
     if('pause' in d)paused=!paused;
     if('spin' in d)spinning=!spinning;
     if('near' in d)magnify(1.18);
     if('far' in d)magnify(1/1.18);
     options();
   };
   dialog.onkeydown=e=>{
     e.stopPropagation();
     if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
       e.preventDefault();
       select(arr[(arr.indexOf(kind)+(e.key==='ArrowLeft'?-1:1)+arr.length)%arr.length]);
     }
   };
   dialog.onclose=()=>{
     cancelAnimationFrame(frame);PineStudio.disposeActor(model);model=null;pointers.clear();
     document.documentElement.classList.remove('pg-active');onClose?.();
   };
   return config=>{
     if(dialog.open)return;
     ({onClose,rules}=config);
     english=!!config.english;side=config.side===1?1:0;
     const named=config.kind,first=rules.types.vanguard?'vanguard':'guard';
     list(sites.includes(named));
     choose(arr.includes(named)?named:arr.includes(first)?first:arr[0]);
     if(kind==='base'&&config.tier===2){tier=2;refresh()}
     $('.pg-hint').textContent=matchMedia('(pointer:coarse)').matches?
       text('拖动旋转　·　双指缩放','Drag to rotate   ·   Pinch to zoom'):
       text('拖动旋转　·　滚轮缩放　·　← → 切换','Drag to rotate   ·   Scroll to zoom   ·   ← → Browse');
     for(const [selector,s] of [['spin',text('自动旋转','Rotate')],['near',text('放大','Zoom in')],['far',text('缩小','Zoom out')],['exit',text('关闭','Close')]]){
       const b=$('[data-'+selector+']');b.title=s;b.setAttribute('aria-label',s);
     }
     document.documentElement.classList.add('pg-active');
     dialog.showModal();last=0;show(performance.now());
   };
 }
 document.addEventListener('keydown',event=>{
   if(event.defaultPrevented||event.repeat||event.altKey||event.ctrlKey||event.metaKey||
      event.key.toLowerCase()!=='g'||event.target.closest('dialog,#workshop,#debrief,.sound-panel,select,textarea,input:not([type=range]),[contenteditable]'))return;
   const button=document.getElementById('models');
   if(button&&!button.disabled&&!button.closest('[hidden]')){event.preventDefault();button.click()}
 });
 let launch;
 function open(config){(launch??=mount())(config)}
 return {open,plinth,fireflies};
})();
