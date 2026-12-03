#!/usr/bin/env node
// v14.5.31: run the read-aloud core on synthetic cases (made by /workspace/readaloud_test/gen.py: Piper syllables on a
// 92 BPM grid + jitter / drops / claps / chatter / reverb / 6-voice groups). Prints an honest per-condition table.
// usage: node tools/readaloud_sim.js [casesDir] [--json out.json] [--grade m]
'use strict';
const fs=require('fs'),path=require('path');
const RA=require('../js/readaloud.js'),C=RA.Core;
const args=process.argv.slice(2),dir=args.find((a,i)=>!a.startsWith('--')&&!(i>0&&args[i-1].startsWith('--')))||'/workspace/readaloud_test/cases';
const gi=args.indexOf('--grade'),band=gi>=0?args[gi+1]:'m',ji=args.indexOf('--json'),jout=ji>=0?args[ji+1]:null;
if(args.includes('--bias'))C.P.BIAS=+args[args.indexOf('--bias')+1];
args.forEach((a,i)=>{if(a==='--set'){const[k,v]=args[i+1].split('=');C.P[k]=+v}});
const sub=args.includes('--subset')?args[args.indexOf('--subset')+1]:'all';
const tolFor=(spb,b)=>b==='k1'?{early:Math.min(.17,spb*.36),late:Math.min(.32,spb*.6)}:b==='m'?{early:Math.min(.14,spb*.32),late:Math.min(.25,spb*.5)}:{early:Math.min(.12,spb*.28),late:Math.min(.18,spb*.4)};
function run(name){const M=JSON.parse(fs.readFileSync(path.join(dir,name+'.json'))),buf=fs.readFileSync(path.join(dir,name+'.f32'));
  const x=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4),F=new C.Front(M.sr),CH=1024;
  for(let i=0;i<x.length;i+=CH)F.feed(x.subarray(i,Math.min(x.length,i+CH)),i/M.sr);
  const tl=C.tickLat(F.frames,[0,1,2,3].map(i=>M.t0-(4-i)*M.spb));if(tl){(TL[M.cond]=TL[M.cond]||[]).push(tl.raw)}else NOTL[M.cond]=(NOTL[M.cond]||0)+1;
  const useTick=args.includes('--ticklat');
  const r=C.score(F.frames,{t0:M.t0,spb:M.spb,seq:M.seq,tol:tolFor(M.spb,band),lat:useTick&&tl?tl.lat:0});
  // ground truth with the scorer's own windows
  const E=r.exp,clap=M.cond==='D_claps';let k=0;const tHit=E.map((e,j)=>{const o=M.offs[j];return!clap&&o!=null&&o>=-e.early&&o<=e.late});
  const restTalk=new Set((M.extras||[]).map(([t])=>Math.floor(t/M.spb)));
  const tBeat=M.seq.map((tok,b)=>tok==='r'?!restTalk.has(b):E.every((e,j)=>e.beat!==b||tHit[j]));
  return{M,r,E,tHit,tBeat}}
const names=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).sort().filter(n=>sub==='all'||(parseInt(n,10)%2===(sub==='even'?0:1)));
const S={},TL={},NOTL={};const add=(c,k,v)=>{(S[c]=S[c]||{})[k]=(S[c][k]||0)+v};const errs={};const rows=[];
for(const n of names){const{M,r,E,tHit,tBeat}=run(n),c=M.cond;add(c,'cases',1);
  E.forEach((e,j)=>{add(c,'on',1);if(e.hit===tHit[j])add(c,'onAgree',1);if(tHit[j]){add(c,'tp_den',1);if(e.hit)add(c,'tp',1)}else{add(c,'fp_den',1);if(e.hit)add(c,'fp',1)}
    if(e.lev==='sixteenth'||e.tok==='s'){add(c,'s_on',1);if(e.hit===tHit[j])add(c,'s_agree',1);if(tHit[j]){add(c,'s_tp_den',1);if(e.hit)add(c,'s_tp',1)}}
    if(e.hit&&tHit[j]){(errs[c]=errs[c]||[]).push(e.off-M.offs[j])}
    if(e.hit&&e.heardVow!=null){add(c,'vN',1);if(e.heardVow===e.vow)add(c,'vOk',1)}});
  r.beats.forEach((b,i)=>{add(c,'beats',1);if(b.ok===tBeat[i])add(c,'beatAgree',1)});
  const tp=tBeat.filter(Boolean).length/tBeat.length>=.75,dp=r.frac>=.75;if(tp===dp)add(c,'passAgree',1);if(dp&&!tp)add(c,'falsePass',1);if(!dp&&tp)add(c,'falseFail',1);
  add(c,'extra',r.extra);add(c,'nonVoice',r.nonVoice);
  rows.push({name:n,cond:c,seq:M.seq.join(''),voice:M.voice,kid:M.kid,truthBeats:tBeat.map(b=>b?1:0).join(''),detBeats:r.beats.map(b=>b.ok?1:0).join(''),why:r.beats.map(b=>b.why).join('|'),extra:r.extra})}
const pc=(a,b)=>b?(a=a||0,(100*a/b).toFixed(0)+'%'):'—',ms=a=>{if(!a||!a.length)return'—';const m=a.reduce((s,v)=>s+v,0)/a.length,sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)*(v-m),0)/a.length);return(m*1000).toFixed(0)+'±'+(sd*1000).toFixed(0)};
console.log('grade band',band,'| subset',sub,'| P',JSON.stringify(C.P));
console.log('condition'.padEnd(18),'cases onsetAgree hitRecall falseHit tikaAgree tikaRecall beatAgree passAgree fPass fFail extra/case vowelOk timingErr(ms)');
const tot={};
for(const c of Object.keys(S).sort()){const s=S[c];for(const k in s)tot[k]=(tot[k]||0)+s[k];
  console.log(c.padEnd(18),String(s.cases).padStart(5),pc(s.onAgree,s.on).padStart(10),pc(s.tp,s.tp_den).padStart(9),pc(s.fp,s.fp_den).padStart(8),pc(s.s_agree,s.s_on).padStart(9),pc(s.s_tp,s.s_tp_den).padStart(10),pc(s.beatAgree,s.beats).padStart(9),pc(s.passAgree,s.cases).padStart(9),String(s.falsePass||0).padStart(5),String(s.falseFail||0).padStart(5),(s.extra/s.cases).toFixed(2).padStart(10),pc(s.vOk,s.vN).padStart(7),ms(errs[c]).padStart(12))}
const s=tot;console.log('ALL'.padEnd(18),String(s.cases).padStart(5),pc(s.onAgree,s.on).padStart(10),pc(s.tp,s.tp_den).padStart(9),pc(s.fp,s.fp_den).padStart(8),pc(s.s_agree,s.s_on).padStart(9),pc(s.s_tp,s.s_tp_den).padStart(10),pc(s.beatAgree,s.beats).padStart(9),pc(s.passAgree,s.cases).padStart(9),String(s.falsePass||0).padStart(5),String(s.falseFail||0).padStart(5),(s.extra/s.cases).toFixed(2).padStart(10),pc(s.vOk,s.vN).padStart(7),ms([].concat(...Object.values(errs))).padStart(12));
if(jout)fs.writeFileSync(jout,JSON.stringify({S,rows},null,1));
console.log('count-in click self-calibration (truth = 0 ms): found / mean±sd ms per condition');
for(const c of Object.keys(S).sort()){const a=TL[c]||[];const m=a.reduce((x,y)=>x+y,0)/(a.length||1),sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/(a.length||1));console.log('  '+c.padEnd(18),a.length+'/'+(a.length+(NOTL[c]||0)),(m*1000).toFixed(1)+'±'+(sd*1000).toFixed(1))}
