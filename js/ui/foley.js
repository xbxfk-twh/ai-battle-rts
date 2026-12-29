'use strict';

// Original mono samples, synthesized once per variation. Web Audio handles
// resampling and the caller owns timing, attenuation and spatialization.
function createPineFoley(context) {
  const rate=24000, tau=2*Math.PI/rate, cache=new Map();
  const seconds={sword:.34,bow:.32,heavy:.52,hoof:.24,step:.21,beast:.49,
    dart:.33,flare:.741,siege:1.03,feather:.43,engine:.815,launch:.843,
    mine:.35,hammer:.34,gold:.42,ready:.7,collapse:1.06,level:.97,recruit:.54,
    cleave:.71,storm:1.24,mend:1.21,sanctuary:1.56,beacon:1.17,recall:1.21,arrival:.96,victory:1.95};

  // One band-limited cycle for the reed calls and the final brass fanfare.
  const reed=Float32Array.from({length:2048},(_,i)=>{
    const phase=i*2*Math.PI/2048;
    return Math.sin(phase)+.51*Math.sin(phase*2)+.28*Math.sin(phase*3)+.17*Math.sin(phase*5);
  });
  return function sample(name,variant=0) {
    if (!Object.hasOwn(seconds,name)) throw new RangeError('Unknown Pinefront sound: '+name);
    const v=(Math.trunc(variant)%3+3)%3||0, key=name+v;
    if (cache.has(key)) return cache.get(key);
    const frames=Math.round(rate*seconds[name]), buffer=context.createBuffer(1,frames,rate);
    const out=buffer.getChannelData(0);
    let seed=7919;
    for (const c of key) seed=Math.imul(seed^c.charCodeAt(0),16777619);
    function random() {
      seed^=seed<<13; seed^=seed>>>17; seed^=seed<<5;
      return (seed>>>0)/4294967296;
    }
    const pitch=[1,.951,1.054][v];
    const start=t=>Math.round(t*rate);

    // A damped resonator. Short non-harmonic modes give wood, metal and
    // stone different timbres without running an oscillator per partial.
    function ring(t,f,g,d,rise=.001) {
      const a=start(t), n=Math.min(start(d),frames-a), attack=Math.max(1,start(rise));
      const r=Math.exp(-5.7/(d*rate)), k=2*r*Math.cos(f*tau), rr=r*r;
      let prev=0, cur=g*Math.sin(f*tau);
      for (let i=0;i<n;i++) {
        out[a+i]+=cur*(i<attack?i/attack:1);
        const next=k*cur-rr*prev;
        prev=cur; cur=next;
      }
    }
    function modes(t,f,g,d,ratios) {
      for (let i=0;i<ratios.length;i++) {
        ring(t+.0004*i,f*ratios[i],g/(1+.6*i),d/(1+.23*i));
      }
    }
    // Resonant filtered noise. The centre frequency moves independently
    // of its envelope, from a short scrape to a full gust of wind.
    function rush(t,from,to,g,d,rise=.002,q=.72) {
      const a=start(t), n=Math.min(start(d),frames-a), attack=start(rise);
      const fall=Math.exp(-5/Math.max(1,start(d)-attack));
      const df=(to-from)*tau/n;
      let lo=0, band=0, f=from*tau, amp=g;
      for (let i=0;i<n;i++,f+=df) {
        lo+=f*band;
        band+=f*(random()*2-1-lo-q*band);
        out[a+i]+=band*(i<attack?g*i/attack:amp);
        if (i>=attack) amp*=fall;
      }
    }
    function fall(t,f,g,d) {
      const a=start(t), n=Math.min(start(d),frames-a);
      const fade=Math.exp(-5/n), bend=Math.exp(-22/n);
      let phase=0, sweep=2.7*f*tau;
      for (let i=0;i<n;i++) {
        phase+=f*tau+sweep;
        sweep*=bend;
        out[a+i]+=g*Math.sin(phase)*Math.min(1,i/33);
        g*=fade;
      }
    }
    function pluck(t,f,g,d) {
      const delay=new Float32Array(Math.round(rate/f)), a=start(t);
      for (let i=0;i<delay.length;i++) delay[i]=random()*2-1;
      const loss=Math.exp(-4/(d*f));
      for (let i=0;i<Math.min(start(d),frames-a);i++) {
        const j=i%delay.length;
        out[a+i]+=g*delay[j]*Math.min(1,i/48);
        delay[j]=loss*(delay[j]+delay[(j+1)%delay.length])*.5;
      }
    }
    function growl(t,base,d) {
      // Jittered glottal pulses through two broad vocal resonances.
      const a=start(t), n=start(d);
      let phase=0, lo=0, band=0, lo2=0, band2=0, jitter=0;
      for (let i=0;i<n;i++) {
        const x=i/n, shape=Math.sin(Math.PI*x), tremolo=Math.sin(17*tau*i);
        jitter+=.09*(random()-.5-jitter);
        phase+=(base+39*shape+10*tremolo+85*jitter)/rate;
        if (phase>=1) phase--;
        const source=(phase<.22?1:-.27)+.45*(random()-.5);
        const f=(340+195*shape)*tau;
        lo+=f*band;
        band+=f*(source-lo-.29*band);
        lo2+=.31*band2;
        band2+=.31*(source-lo2-.39*band2);
        out[a+i]+=(.7*band+.25*band2+lo*.32)*shape*(1+.22*tremolo);
      }
    }
    function steel(t,f,g,d) {
      modes(t,f,g,d,[1,1.49,2.11,3.03,3.78]);
      ring(t,f*1.018,g*.56,d*.82);
      rush(t,3200,1250,g*1.9,.062);
    }
    function wood(t,f,g) {
      modes(t,f,g,.104,[1,1.74,2.83,4.3]);
      rush(t,1750,760,g*.93,.073);
      fall(t,f*.36,g*.58,.102);
    }
    function rubble(t,d,g,count) {
      for (let i=0;i<count;i++) {
        const x=random(), at=t+d*x, freq=250+random()*1850;
        const gain=g*(1-x*.83)*(.55+random());
        ring(at,freq,gain,.028+.063*random());
        rush(at,2100,830,gain,.06);
      }
    }
    // The little bells and reed calls use the score's D Dorian palette.
    const D=293.665, F=349.228, A=440, C=523.251, E=659.255;
    function bell(t,f,g,d) {
      modes(t,f,g,d,[1,2.006,3.08,4.21]);
      ring(t+.003,f*1.004,g*.42,d*.84,.006);
    }
    function horn(t,f,g,d) {
      const a=start(t), n=Math.min(start(d),frames-a);
      let phase=0;
      for (let i=0;i<n;i++) {
        const x=i/n;
        phase+=f*2048/rate*(1-.034*Math.max(0,1-12*x)+.003*Math.sin(i*5*tau));
        const env=Math.min(1,i/330,(n-1-i)/950)*(1-.44*x);
        out[a+i]+=g*env*reed[(phase|0)&2047];
      }
    }

    switch (name) {
      case 'sword':
        rush(0,970,3150,.54,.115,.036);
        steel(.041,1130*pitch,.61,.28);
        steel(.05,805/pitch,.38,.18);
        fall(.042,205,.58,.137);
        break;
      case 'bow':
        pluck(0,191*pitch,.8,.214);
        modes(.008,258*pitch,.26,.22,[1,2,3.04]);
        rush(.018,3700,830,.71,.284,.047,.5);
        rush(.045,1660,510,.48,.205,.048,.28);
        break;
      case 'dart':
        // A sprung barb and a thin hiss, short enough for repeated passes.
        rush(0,1920,3400,.83,.076,.009,.69);
        ring(.002,1283*pitch,.39,.146);
        pluck(.009,448/pitch,.47,.136);
        rush(.029,2850,790,.76,.264,.034,.43);
        ring(.047,1502*pitch,.32,.244);
        break;
      case 'flare':
        // A breath of fire that breaks up into individual embers.
        rush(0,1410,122,.86,.49,.053,.64);
        rush(.017,608,118,1.91,.68,.059,.76);
        fall(.042,98*pitch,.74,.385);
        rush(.105,3260,1320,.34,.507,.048);
        for(let i=0;i<37;i++){
          const x=random();
          rush(.118+x*.519,3440,1460,(1-x*.86)*.306,.017+.07*random());
        }
        break;
      case 'siege':
        // Iron hitting stone. Keep a midrange crack for small speakers.
        steel(0,568*pitch,.33,.301);
        fall(.006,79*pitch,1.993,.579);
        rush(.009,2460,405,1.29,.26,.004);
        rush(.014,427,90,3.25,.885,.061,.83);
        fall(.063,48*pitch,1.55,.851);
        for(let i=0;i<12;i++){
          const x=random();
          rush(.084+x*.583,1440,355,(1-x*.54)*.482,.148,.005);
        }
        wood(.082,255*pitch,.34);
        wood(.245,119/pitch,.261);
        rush(.156,187,76,2.15,.84,.132);
        break;
      case 'feather':
        rush(0,640,182,1.32,.367,.072,.86);
        rush(.007,2350,562,.35,.228,.049);
        rush(.184,272,842,.61,.231,.057,.95);
        break;
      case 'engine':
        for(let i=0;i<6;i++){
          const at=i*.094/pitch, g=1-Math.abs(i-2.36)*.31;
          rush(at,366,97,g,.245,.025);
          ring(at,107*pitch,g*.387,.218,.024);
        }
        rush(.013,719,193,.267,.774,.204);
        break;
      case 'launch':
        wood(.002,470*pitch,.38);
        rush(0,197,1955,.55,.786,.268,.49);
        rush(.122,651,189,1.11,.648,.124);
        ring(.063,745*pitch,.39,.568);
        ring(.083,1657*pitch,.14,.508);
        break;
      case 'heavy':
        rush(0,450,1360,.8,.139,.037);
        fall(.048,62*pitch,1.47,.46);
        wood(.05,229/pitch,.87);
        steel(.062,627*pitch,.23,.24);
        rush(.056,370,77,2.36,.415,.016);
        rubble(.092,.23,.21,10);
        break;
      case 'hoof':
        wood(0,481*pitch,.8);
        wood(.068+random()*.032,352/pitch,.95);
        rush(.033,580,245,.93,.18,.023);
        break;
      case 'step':
        rush(0,834,330,1.12,.145,.011);
        rush(.011,3220,1120,.4,.122,.013);
        fall(.008,99*pitch,.52,.124);
        rush(.063+random()*.03,1490,471,.77,.115,.009);
        rubble(.012,.09,.13,6);
        break;
      case 'beast':
        rush(0,749,290,1.15,.238,.021);
        growl(.009,[83,59,98][v],.36+.04*random());
        rush(.186,1620,382,.34,.29,.058);
        break;
      case 'mine':
        wood(0,596*pitch,.57);
        modes(.009,1585*pitch,.72,.307,[1,1.37,1.92,2.94]);
        rubble(.021,.213,.31,9);
        break;
      case 'hammer':
        wood(0,307*pitch,1);
        wood(.131+random()*.029,376/pitch,.75);
        ring(.003,1290*pitch,.33,.171);
        rush(.114,460,240,.73,.186,.046);
        break;
      case 'gold':
        bell(0,[A*2,D*2,C*2][v],.73,.208);
        bell(.062+v*.006,E*2,.57,.305);
        ring(.108,C*2,.13,.105);
        break;
      case 'beacon':
        // Two open fifths above a short watch-horn call.
        horn(0,D/2,.52,.38);
        horn(.225,A/2,.5,.67);
        bell(.255,A,.38,.77);
        bell(.442,D*2,.29,.66);
        break;
      case 'recall':
        rush(0,266,1970,.68,1.11,.57,.5);
        [D,A,E*2,A*2,D*4].forEach((f,i)=>bell(.04+i*.102,f,.34,.65));
        break;
      case 'arrival':
        rush(0,2500,290,.82,.52,.012,.6);
        fall(.015,112*pitch,.83,.43);
        [D*2,A,D].forEach((f,i)=>bell(.03+i*.077,f,.38,.64));
        break;
      case 'ready':
        wood(0,375*pitch,.56);
        [D,A,D*2].forEach((f,i)=>bell(.034+i*(.088+v*.004),f,.56,.454));
        break;
      case 'collapse':
        for (let i=0;i<4;i++) {
          const t=i*.094+random()*.025;
          wood(t,340-53*i,.75);
          fall(t,92-13*i,1,.42);
        }
        rush(.039,640,90,2.8,.944,.264);
        rubble(.023,.91,.57,34);
        break;
      case 'level':
        [D,F,A,C,D*2,A*2,D*4].forEach((f,i)=>bell(.011+i*(.061+v*.002),f,.53,.47));
        rush(0,368,1930,.36,.79,.337);
        break;
      case 'recruit':
        wood(0,293*pitch,.43);
        horn(.016,[A/2,D,E/2][v],.39,.112);
        horn(.152,[D,A,A][v],.37,.272);
        ring(.154,D/2,.25,.35);
        rush(0,1131,681,.38,.176);
        break;
      case 'cleave':
        rush(0,350,3300,.89,.229,.083,.49);
        rush(.063,1960,140,1.27,.37,.057);
        steel(.116,739*pitch,.46,.42);
        fall(.112,84*pitch,1.62,.518);
        fall(.152,53,1.12,.41);
        rubble(.174,.35,.26,12);
        break;
      case 'storm':
        rush(0,1540,3290,.51,.173,.076);
        for (let i=0;i<4;i++) {
          const t=.079+i*(.04+random()*.038);
          rush(t,3680,1540,1.52-i*.23,.106);
          fall(t,113-i*17,.97,.39);
        }
        rush(.09,332,45,4.4,1.02,.095,.57);
        rush(.301,135,69,4.2,.85,.105,.46);
        break;
      case 'mend':
        [D*2,A*2,E,D*4,A*2,E*2,D*4].forEach((f,i)=>{
          const t=.029+i*.078+random()*.026;
          bell(t,f,.29,.499);
          pluck(t,f*.5,.38,.223);
        });
        rush(0,430,2360,.68,.96,.245);
        break;
      case 'sanctuary':
        [D/2,D,A,D*2,E].forEach((f,i)=>{
          ring(.02+i*.041,f,.66,1.31,.18);
          ring(.02+i*.04,f*1.009,.4,1.18,.19);
        });
        rush(0,2690,235,.87,1.14,.206);
        [A*2,E*2,D*4].forEach((f,i)=>bell(.195+i*.057+random()*.017,f,.39,.86));
        break;
      case 'victory': {
        const beat=60/84, pulse=beat/3;
        [[D,F,A,D*2],[A/2,D,A,D*2],[D,E/2,F,D*2]][v].forEach((f,i)=>{
          const t=i*pulse;
          horn(t,f,.45,i===3 ? .733 : pulse*.86);
          horn(t+.009,f/2,.31,i===3 ? .805 : pulse*.93);
          rush(t,1980,620,.39,.144);
        });
        fall(.001,87*pitch,.9,.36);
        fall(beat,72*pitch,1.01,.47);
        horn(beat,A,.26,.732);
        bell(beat,D*4,.44,1.13);
        bell(beat+pulse,D,.27,.859);
        break;
      }
    }
    // Roll off DC and the harshest highs, then taper both ends. Keep most
    // of the dynamic range for the mixer's gain and distance controls.
    let input=0, hp=0, smooth=0, peak=0, energy=0;
    for (let i=0;i<frames;i++) {
      const x=out[i];
      hp=x-input+.992*hp;
      input=x;
      smooth+=.68*(hp-smooth);
      const y=smooth*Math.min(1,i/26,(frames-1-i)/360);
      out[i]=y;
      peak=Math.max(peak,Math.abs(y));
      energy+=y*y;
    }
    const rms=Math.sqrt(energy/frames);
    const knee=Math.min(2.5,Math.max(0,peak/(rms*6)-1));
    const gain=(.746-.013*v)*(1+knee);
    for (let i=0;i<frames;i++) out[i]=gain*out[i]/(peak+knee*Math.abs(out[i]));
    cache.set(key,buffer);
    return buffer;
  };
}
