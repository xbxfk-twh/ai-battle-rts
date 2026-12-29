'use strict';

// Replay sound is entirely downstream of the simulation. Positions are tiles
// in both viewers. Music never passes through a positional gain or panner.
const PineAudio=(()=>{
  const sight=typeof module==='undefined'?Pine.Sight:require('../core/sight.js');
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function spatial(p,camera) {
    const {x,y,w,h}=camera;
    // Match screen-space panning to the actual lens, including free orbit.
    const [u,v]=camera.project ? camera.project(p.x+.5,p.y+.5,flight[p.kind]?2.2:.7)
      : [(p.x+.5-x)/w,(p.y+.5-y)/h];
    const dx=2*u-1, dy=2*v-1;
    const r=Math.hypot(dx,dy);
    // Leave a soft border beyond the viewport, not a hard cut at its edge.
    const altitude=.55+.45*Math.min(1,28/w);
    return {gain:altitude*clamp((2.15-r)/.7,0,1)/(1+.95*r*r),pan:clamp(dx*.8,-1,1)};
  }
  const attacks={wolf:'beast',bear:'beast',giant:'heavy',rider:'heavy',
    base:'bow',tower:'bow',bow:'bow',sage:'bow',kite:'dart',drake:'flare',whale:'siege'};
  const flight={kite:'feather',drake:'feather',whale:'engine'};
  // Priority, relative gain, minimum interval in real seconds.
  const cues={
    storm:[6,.88,.36],cleave:[6,.86,.28],mend:[6,.7,.45],sanctuary:[6,.74,.5],
    beacon:[5,.59,.65],recall:[6,.72,.52],arrival:[6,.78,.42],
    collapse:[5,.84,.38],level:[5,.72,.66],ready:[4,.55,.65],
    sword:[3,.6,.115],heavy:[3,.72,.18],bow:[3,.53,.145],beast:[3,.64,.24],
    recruit:[2,.44,.52],hammer:[2,.42,.26],mine:[2,.34,.32],gold:[2,.28,.62],
    dart:[3,.5,.19],flare:[4,.61,.35],siege:[5,.83,.51],
    launch:[3,.46,.67],feather:[1,.22,.48],engine:[1,.23,.77],
    step:[1,.21,.29],hoof:[1,.36,.245]
  };
  function events(prev,s,emit) {
    const old=new Map([...prev.units,...prev.buildings,...prev.creeps].map(u=>[u.id,u]));
    for (const e of s.effects||[]) if (e.tick===s.tick && Object.hasOwn(cues,e.skill)) emit(e.skill,e);
    for(const [i,f] of (s.beacons||[]).entries())
      if(f.progress!=null&&f.owner>=0&&prev.beacons[i].owner!==f.owner)emit('beacon',f);
    for(const p of s.portals||[]) {
      if(p.tick===s.tick)emit('recall',p);
      if(p.end===s.tick&&p.outcome==='arrived'&&(!s.lights||sight.sees(s.lights,{x:p.toX,y:p.toY})))
        emit('arrival',{id:p.id,x:p.toX,y:p.toY});
    }
    for (const [from,to] of s.hits) {
      const a=old.get(from), b=old.get(to);
      if (!a||!b) continue;
      const name=attacks[a.kind]||'sword';
      emit(name,name==='bow'||name==='dart'?a:b);
    }
    for (const u of s.units) {
      const was=old.get(u.id);
      if (!was) { if (!u.contact&&u.kind!=='worker') emit(flight[u.kind]?'launch':'recruit',u); continue; }
      if (u.level>was.level) emit('level',u);
      if (u.kind==='worker') {
        if (was.cargo && !u.cargo) emit('gold',u);
        if (!was.cargo && u.cargo) emit('mine',u);
      } else if (was.x!==u.x || was.y!==u.y) emit(flight[u.kind]||(u.kind==='rider'?'hoof':'step'),u);
    }
    for (const b of s.buildings) {
      const was=old.get(b.id);
      old.delete(b.id);
      if (!was||was.remembered||b.remembered) continue;
      if (was.left&&!b.left || b.tier>was.tier) emit('ready',b);
      else if (was.left>b.left || b.hp>was.hp) emit('hammer',b);
    }
    for (const b of prev.buildings) if (old.has(b.id)&&!b.remembered) emit('collapse',b);
  }

  function mixer(ctx) {
    const fx=ctx.createGain(), music=ctx.createGain(), master=ctx.createGain();
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-7;
    limiter.knee.value=4;
    limiter.ratio.value=16;
    limiter.attack.value=.002;
    limiter.release.value=.18;
    master.gain.value=.82;
    fx.gain.value=music.gain.value=0;
    fx.connect(limiter); music.connect(limiter); limiter.connect(master); master.connect(ctx.destination);
    const sample=createPineFoley(ctx), score=createPineScore(ctx,music);
    const voices=new Set(), cooldown=new Map();
    let heat=0, last=0, ending=null;
    const smooth=(param,v)=>param.setTargetAtTime(v,ctx.currentTime,.018);
    function play(name,variant,point,level,camera) {
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      const pan=point && ctx.createStereoPanner?.();
      const pos=point?spatial(point,camera):{gain:1};
      source.buffer=sample(name,variant);
      gain.gain.value=level*pos.gain;
      source.connect(gain);
      if (pan) {
        pan.pan.value=pos.pan;
        gain.connect(pan); pan.connect(fx);
      } else gain.connect(fx);
      const v={source,gain,pan,point,level};
      voices.add(v);
      source.onended=()=>{
        voices.delete(v);
        source.disconnect(); gain.disconnect(); pan?.disconnect();
        if (ending===v) { ending=null; suspend(); }
      };
      source.start();
      return v;
    }
    function clear() {
      ending=null;
      cooldown.clear();
      for (const v of voices) {
        v.gain.gain.setTargetAtTime(0,ctx.currentTime,.004);
        v.source.stop(ctx.currentTime+.02);
      }
      voices.clear();
    }
    function position(camera) {
      for (const v of voices) if (v.point) {
        const {gain,pan}=spatial(v.point,camera);
        smooth(v.gain.gain,v.level*gain);
        if (v.pan) smooth(v.pan.pan,pan);
      }
    }
    function advance(frames,from,to,camera,audible,speed) {
      const now=ctx.currentTime, best=new Map();
      const rush=Math.max(1,Math.sqrt(speed/2));
      // Decay uses wall-clock time, so 16x doesn't speed up the score.
      heat*=Math.exp(-(now-last)/3);
      last=now;
      for (let i=from+1;i<=to;i++) {
        const frame=frames[i];
        const cast=frame.effects?.some(e=>e.tick===frame.tick);
        heat=Math.min(1,heat+frame.hits.length*.066+(cast ? .26 : 0));
        if (!audible) continue;
        events(frames[i-1],frame,(name,p)=>{
          const [priority,level,interval]=cues[name];
          if (now<(cooldown.get(name)||0) || (priority===1 && speed>4)) return;
          const {gain}=spatial(p,camera);
          if (gain<.06 || (priority===1 && (camera.w>44 || gain<.38))) return;
          const weight=(priority+1)*gain;
          if (weight>(best.get(name)?.weight||0)) {
            const volume=priority<=2?level/rush:level;
            best.set(name,{name,p,level:volume,weight,interval:interval*rush,variant:(p.id+i)%3});
          }
        });
      }
      score.intensity(heat);
      let budget=speed>4?2:3;
      for (const cue of [...best.values()].sort((a,b)=>b.weight-a.weight)) {
        if (voices.size>=12 || !budget--) break;
        const {name,p,level,interval,variant}=cue;
        play(name,variant,p,level,camera);
        cooldown.set(name,now+interval);
      }
    }
    function suspend() { ctx.suspend().catch(()=>{}); }
    function sync(running,fxVolume,musicVolume,finish) {
      smooth(fx.gain,fxVolume**2);
      smooth(music.gain,musicVolume**2);
      if (!running || !fxVolume || ending) clear();
      if (!musicVolume || finish) score.stop();
      else if (running) score.start();
      if (finish && fxVolume && ctx.state==='running') ending=play('victory',0,null,.68);
      else if (!running || !(fxVolume || musicVolume)) suspend();
      else if (ctx.state!=='closed') ctx.resume().catch(()=>{});
    }
    function seek() {
      heat=0;
      score.intensity(0);
      if (ending) suspend();
      clear();
    }
    return {sync,position,advance,seek};
  }

  function mount(root,seek) {
    const storage='pinefront.audio.v1';
    const channels=['fx','music'], defaults=[80,65];
    let saved;
    try { saved=JSON.parse(localStorage.getItem(storage)); } catch {}
    const settings=channels.map((id,i)=>{
      const value=saved?.[id]?.volume;
      return {id,volume:Number.isFinite(value)?clamp(value,0,100):defaults[i],on:saved?.[id]?.on!==false};
    });
    let enabled=false, remember=!!saved?.enabled, running=false, english=false;
    let ctx,bus,previous=-1,away=false,scrubbing=false;
    const Context=window.AudioContext||window.webkitAudioContext;
    let supported=!!(Context && window.createPineFoley && window.createPineScore);
    root.innerHTML=`
      <button type="button" class="sound-toggle">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M2 9h4l6-5v16l-6-5H2z"/>
        <path class="silent" d="m16 9 6 6m-6 0 6-6"/><path class="audible" d="M16 9q3 3 0 6m3-9q6 6 0 12"/></svg>
        <span></span></button>
      <button type="button" class="sound-options" aria-expanded="false" aria-controls="sound-panel">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10 5-5 5 5"/></svg></button>
      <div class="sound-panel" id="sound-panel" role="group" hidden></div>`;
    const toggle=root.querySelector('.sound-toggle'), options=root.querySelector('.sound-options');
    const panel=root.querySelector('.sound-panel'), caption=toggle.querySelector('span');
    function store() {
      try { localStorage.setItem(storage,JSON.stringify({enabled:remember,fx:settings[0],music:settings[1]})); } catch {}
    }
    const t=(zh,en)=>english?en:zh;
    const hasVolume=()=>settings.some(s=>s.on && s.volume);
    const current=()=>running && !document.hidden && !away;
    function refresh() {
      const on=supported && enabled && hasVolume();
      const label=!supported?t('浏览器不支持音频','Audio unavailable'):
        on?t('静音','Mute'):t('开启声音','Enable audio');
      toggle.disabled=options.disabled=!supported;
      toggle.title=label+(supported?' (M)':'');
      toggle.setAttribute('aria-label',label);
      toggle.setAttribute('aria-pressed',on);
      caption.textContent=on?t('关闭声音','Mute'):t('开启声音','Unmute');
      options.title=t('声音设置','Audio settings');
      options.setAttribute('aria-label',options.title);
      panel.setAttribute('aria-label',options.title);
      for (const [i,s] of settings.entries()) {
        const name=i?t('配乐','Music'):t('音效','Effects');
        const {check,range,out,text}=rows[i];
        text.textContent=name;
        check.checked=s.on && s.volume>0;
        check.setAttribute('aria-label',name);
        range.value=s.volume;
        range.setAttribute('aria-label',name+t('音量',' volume'));
        range.setAttribute('aria-valuetext',s.volume+'%');
        out.textContent=s.volume+'%';
      }
    }
    function sync(finish=false) {
      if (!bus) return;
      const [fx,music]=settings.map(s=>enabled && s.on?s.volume/100:0);
      bus.sync(current(),fx,music,finish && !document.hidden && !away && !scrubbing);
    }
    // Only allocate an AudioContext inside a gesture. Remembered opt-in is
    // restored on an interaction with the player, never on page load.
    function activate(value) {
      if (value && !bus && supported) {
        try { ctx=new Context(); bus=mixer(ctx); }
        catch { supported=false; ctx?.close().catch(()=>{}); }
      }
      enabled=remember=!!(value && bus);
      sync();
      refresh();
      store();
    }
    const rows=settings.map((s,i)=>{
      const row=document.createElement('div');
      row.innerHTML='<label><input type="checkbox"><span></span></label>'+
        '<input type="range" min="0" max="100" step="1"><span></span>';
      panel.append(row);
      const check=row.querySelector('input'), range=row.querySelector('input[type=range]');
      check.onchange=()=>{
        s.on=check.checked;
        if (s.on && !s.volume) s.volume=defaults[i];
        activate(s.on || enabled && hasVolume());
      };
      range.oninput=()=>{
        s.volume=Number(range.value);
        s.on=s.volume>0;
        activate(s.on || enabled && hasVolume());
      };
      return {check,range,out:row.lastElementChild,text:row.querySelector('label span')};
    });
    function open(value) {
      panel.hidden=!value;
      options.setAttribute('aria-expanded',value);
    }
    toggle.onclick=()=>{
      if (!hasVolume()) { settings[0].on=true; settings[0].volume||=defaults[0]; }
      activate(!enabled);
    };
    options.onclick=()=>open(panel.hidden);
    // The player may still draw forward frames between successive input
    // events while dragging. Don't audition those intermediate positions.
    seek.addEventListener('pointerdown',()=>{ scrubbing=true; bus?.seek(); });
    const release=()=>{ scrubbing=false; };
    window.addEventListener('pointerup',release);
    window.addEventListener('pointercancel',release);
    window.addEventListener('blur',release);
    document.addEventListener('pointerdown',e=>{ if (!root.contains(e.target)) open(false); });
    root.addEventListener('focusout',e=>{ if (e.relatedTarget && !root.contains(e.relatedTarget)) open(false); });
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && !panel.hidden) {
        open(false);
        options.focus();
        e.preventDefault();
      }
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat ||
          e.target.closest('select,textarea,input:not([type=range]),[contenteditable]')) return;
      if (e.key.toLowerCase()==='m') { e.preventDefault(); toggle.click(); }
    });
    document.addEventListener('click',e=>{
      if (remember && !enabled && e.isTrusted && e.target.closest('#toggle,#play,#highlight,#skill,#clash,#spells,#focus,canvas,#seek,#scrub'))
        activate(true);
    },true);
    document.addEventListener('visibilitychange',()=>sync());
    window.addEventListener('pagehide',()=>{ away=true; sync(); });
    window.addEventListener('pageshow',()=>{ away=false; sync(); });
    refresh();
    return {
      language(value) { english=value; refresh(); },
      play(value,finish=false) {
        if (value===running && !finish) return;
        running=value;
        sync(finish);
      },
      frame(frames,time,camera,continuous,speed=1) {
        const n=Math.floor(time), from=previous;
        previous=n;
        if (!bus || scrubbing) return;
        if (!continuous || from<0 || n<from || n-from>40) {
          if (n!==from) bus.seek();
          return;
        }
        if (!enabled || !current() || ctx.state!=='running') return;
        bus.position(camera);
        if (n>from) bus.advance(frames,from,n,camera,settings[0].on,speed);
      }
    };
  }
  return {mount,spatial,events};
})();
if (typeof module!=='undefined') module.exports=PineAudio;
