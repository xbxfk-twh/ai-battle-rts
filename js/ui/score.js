'use strict';

// "Across the Pines" • 64 bars in 6/8. Each cell is an eighth note.
// '-' holds, '.' breathes. Lowercase changes octave, x/X are B flats.
function createPineScore(context,output) {
  const eighth=60/84/3;
  const notes={a:57,x:58,C:60,D:62,E:64,F:65,G:67,A:69,X:70,B:71,c:72,d:74,e:76,f:77};
  // Bass, fifth, then open voicings for the lute and bowed strings.
  const chord={
    d:[38,45,50,57,62,65,69], c:[36,43,48,55,60,64,67],
    g:[43,50,55,59,62,67,71], f:[41,48,53,57,60,65,69],
    a:[45,52,52,57,60,64,69], b:[34,41,50,53,58,62,65],
    m:[43,50,55,58,62,67,70]
  };
  const phrases=[
    ['dcgdfcad','D-A-GF E--.CD G--BAG F-E-D- A--cAF G-E-CD E-A-GE D---.A'],
    ['dcgdfgad','d--A-G c--GE- G-B-dc A---.F F-A-cA B--AGD E-A-GE D----.'],
    ['fcgdbfga','F--A-c G--E-- D-GBAG A--F-D F--.DF A--cAF G-B-A- E---.A'],
    ['gfcdbfca','B--dBG A-GF-- G-c-ed A--d-- d-c-XG A--F-D E-G-EC a---.C'],
    ['dabfmdca','D--FED E--C-a x-DF-A F--.CD G--XAG A-F-D- C-E-GF E---.a'],
    ['bfgdmbca','x-D-FG A--cAF G--B-d A--F-- X-A-GD F-D-x- C-G-EC a---.C'],
    ['dcgdfcga','D-A-GF E--G-c B-G-dc A---.F F-A-cA e--dcG B--AGD E--.EA'],
    ['dcgdfcad','d--fed e-c-G- d--BAG A---.D F-A-cA G--E-C E--AGE D----.']
  ].map(([bass,line])=>[bass,line.split(' ')]);
  const picking=['2.43.5','3.54.3','2435.4','2.54.3','234.54','3.45.4','2534.3','2.4...'];
  let seed=1977;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {sin,exp,PI}=Math;

  // Generate a handful of short instrument samples only on first use.
  // The upper partials of the plucked strings decay ahead of the body.
  function instruments() {
    const rate=18000;
    function sample(length,fn) {
      const buf=context.createBuffer(1,Math.ceil(length*rate),rate), data=buf.getChannelData(0);
      let air=0;
      for(let i=0;i<data.length;i++) {
        const t=i/rate;
        air+=.43*(rand()*2-1-air);
        data[i]=fn(t,t*2*PI,air)*Math.min(1,(data.length-i)/400);
      }
      return buf;
    }
    const lute=sample(1.8,(t,p,r)=>{
      const a=p*293.665, k=exp(-2.65*t);
      return k*(.64*sin(a)+.26*sin(a*1.004)+k*(.6*sin(2*a)+.44*sin(3.001*a)+
        .24*sin(4.006*a))+k*k*(.21*sin(5.011*a)+.14*sin(7.022*a)+.08*sin(8.03*a)))+
        (.49*r+.165*sin(10.07*a)+.093*sin(13.12*a))*exp(-52*t);
    });
    const pipe=sample(1.9,(t,p,r)=>{
      const a=p*440+.23*sin(p*5.3)*Math.min(1,t*4)+.47*exp(-28*t);
      return (.84*sin(a)+.24*sin(2*a)+.13*sin(3*a)+.053*sin(4*a)+r*(.027+.12*exp(-14*t)))*
        (1+.035*sin(p*4.8));
    });
    const bow=sample(3,(t,p,r)=>{
      const a=p*220+.16*sin(p*5.3), b=p*220.9+.14*sin(p*4.6);
      return .63*sin(a)+.35*sin(b)+.32*sin(2*b)+.19*sin(3*a)+.115*sin(4*b)+
        .07*sin(5*a)+.045*sin(6*b)+.04*r;
    });
    const drum=sample(.79,(t,p,r)=>{
      const a=p*83-7*exp(-31*t);
      return exp(-7*t)*(.84*sin(a)+.37*sin(1.54*a)+.23*sin(2.14*a))+
        exp(-19*t)*(.22*sin(3.45*a)+.2*sin(5.16*a)+.54*r);
    });
    let prev=0;
    const brush=sample(.42,(t,p,r)=>{
      const hit=(r-prev)*exp(-19*t);
      prev=r;
      return hit;
    });
    const bell=sample(2.3,(t,p)=>{
      const a=p*587.33;
      return .8*sin(a)*exp(-2.2*t)+.23*sin(2.01*a)*exp(-4*t)+.19*sin(4.12*a)*exp(-8*t);
    });
    // A short, diffuse stereo room. No external impulse or feedback loop.
    const room=context.createBuffer(2,Math.floor(context.sampleRate*1.45),context.sampleRate);
    for(let ch=0;ch<2;ch++) {
      const data=room.getChannelData(ch);
      let air=0;
      for(let i=Math.floor(context.sampleRate*.016);i<data.length;i++) {
        air+=.24*(rand()*2-1-air);
        data[i]=air*exp(-4.4*i/context.sampleRate);
      }
    }
    return {lute,pipe,bow,drum,bell,brush,room};
  }

  let bank, active, energy=0;
  function intensity(value) {
    const level=Math.min(1,Math.max(0,Number(value)||0));
    if(energy===level||(level>0&&level<1&&Math.abs(level-energy)<.01)) return;
    energy=level;
    if(active) active.battle.gain.setTargetAtTime(level,context.currentTime,.46);
  }
  function start() {
    if(active||context.state==='closed') return;
    if(!bank) bank=instruments();
    const gate=context.createGain(), mix=context.createGain(), battle=context.createGain();
    const hall=context.createConvolver(), wet=context.createGain();
    hall.buffer=bank.room;
    wet.gain.value=.42;
    battle.gain.value=energy;
    battle.connect(mix);
    mix.connect(hall);
    hall.connect(wet);
    wet.connect(gate);
    mix.connect(gate);
    gate.connect(output);
    const sources=new Set();
    const session=active={gate,battle,sources};
    function pan(position,target=mix) {
      if(!context.createStereoPanner) return target;
      const node=context.createStereoPanner();
      node.pan.value=position;
      node.connect(target);
      return node;
    }
    const left=pan(-.35), right=pan(.32), centre=pan(0), reed=pan(.09), flank=pan(.24,battle);
    function note(sample,bus,pitch,t,vol,attack,length,tail) {
      const src=context.createBufferSource(), env=context.createGain();
      const rate=2**(pitch/12);
      src.buffer=sample;
      src.playbackRate.value=rate;
      src.connect(env);
      env.connect(bus);
      const g=env.gain;
      g.setValueAtTime(0,t);
      g.linearRampToValueAtTime(vol*(.92+.14*rand()),t+attack);
      if(length) {
        const end=t+length;
        g.linearRampToValueAtTime(vol*.84,end);
        g.setTargetAtTime(0,end,tail/5);
      }
      sources.add(src);
      src.onended=()=>{
        sources.delete(src);
        src.disconnect();
        env.disconnect();
        if(!sources.size&&session!==active) gate.disconnect();
      };
      src.start(t);
      if(length) src.stop(t+length+tail);
    }

    function playBar(bar,t) {
      const section=bar>>3, j=bar%8;
      const [harmony,melody]=phrases[section], line=melody[j], h=chord[harmony[j]];
      const soft=section===2||section===4, last=j===7, rise=section===3||section===6;
      const pick=picking[last?7:(j+section*3)%7];
      const at=i=>t+i*eighth+rand()*.011;
      // A low drone and a gently staggered pair of viols.
      note(bank.bow,centre,h[0]-57,t,.097,.095,(last?4.6:5.8)*eighth,.56);
      for(let k=0;k<2;k++) {
        const tone=h[3+k];
        note(bank.bow,k?left:right,tone-57,at(k*.09),soft?.041:.047,.215,(last?4.35:5.6)*eighth,.56);
      }
      for(let i=0;i<6;i++) {
        if(pick[i]!=='.') {
          const high=i===5||section===1||section===4||section===7;
          note(bank.lute,left,h[pick[i]]-(high?50:62),at(i),i%3?.061:.086,.004);
        }
        if(!notes[line[i]]) continue;
        let span=1;
        while(line[i+span]==='-') span++;
        const key=notes[line[i]], when=at(i), accent=i%3?.91:1;
        if(soft) {
          note(bank.lute,right,key-62,when,.14*accent,.004);
          if(section===4||span>=3)
            note(bank.bow,reed,key-69,when,.089,.072,(span-.1)*eighth,.19);
        } else {
          note(bank.pipe,reed,key-69,when,.129*accent,.038,(span+.04)*eighth,.225);
          if((rise&&i===0)||(i===0&&j%4===3))
            note(bank.bell,right,key-62,when+.014,.066,.007);
        }
      }
      if(!last&&(rise||j%2)) note(bank.lute,right,h[6]-62,at(3.04),.047,.004);
      // The pipe answers in the spaces between lute phrases.
      if(soft&&j%2) {
        const reply=section===2?['Gc','Ad','cA','GE']:['Ac','AF','FD','EC'];
        const pair=reply[j>>1];
        note(bank.pipe,reed,notes[pair[0]]-69,at(2),.066,.062,2*eighth,.25);
        note(bank.pipe,reed,notes[pair[1]]-69,at(4),.057,.047,1.7*eighth,.32);
      }
      // This layer shares the same transport even at zero intensity.
      note(bank.drum,centre,0,t,soft?.034:.068,.003);
      note(bank.drum,battle,-2,t,.161,.003);
      if(!last) {
        note(bank.drum,battle,7,at(3),.151,.002);
        note(bank.brush,flank,0,at(3),.154,.019);
        if(j%4!==0) note(bank.brush,flank,4,at(5),.085,.013);
        if(j%2) note(bank.drum,flank,12,at(4.5),.077,.002);
      } else if(bar!==63) {
        for(const i of [3,4,5,5.5]) note(bank.drum,flank,9,at(i),i===3?.115:.064,.002);
      }
      for(const i of (last?[0,2]:[0,2,3,5]))
        note(bank.lute,flank,h[i%3?1:0]-50,at(i),i%3?.055:.085,.003);
    }

    // Schedule a little ahead on the audio clock, independent of playback fps.
    let index=0, next=context.currentTime+.04;
    function schedule() {
      if(session!==active) return;
      const now=context.currentTime;
      if(next<now) next=now+.025;
      while(next<now+.72) {
        playBar(index,next);
        index=(index+1)%64;
        next+=eighth*6;
      }
    }
    schedule();
    session.timer=setInterval(schedule,220);
  }
  function stop() {
    if(!active) return;
    const {timer,gate,sources}=active;
    active=null;
    clearInterval(timer);
    const t=context.currentTime;
    gate.gain.setTargetAtTime(0,t,.006);
    for(const src of sources) src.stop(t+.04);
    if(!sources.size) gate.disconnect();
  }
  return {start,stop,intensity};
}
