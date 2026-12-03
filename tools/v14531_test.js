#!/usr/bin/env node
// v14.5.31: READ IT ALOUD rhythm-reading check (assessment item + teacher toggle). Deterministic; no recordings needed.
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
let fails=0;const ok=(c,m)=>{if(!c){fails++;console.error('FAIL',m)}else console.log('ok',m)};
const ver=JSON.parse(read('version.json')),eng=read('js/engine.js'),idx=read('index.html'),as=read('js/rooms/assess.js'),ra=read('js/readaloud.js'),art=read('js/art.js');
ok(ver.version==='v14.5.31'&&ver.build==='1794301531','version.json is v14.5.31 / 1794301531');
ok(/BB\.VERSION='v14.5.31'/.test(eng),'BB.VERSION synced');
ok((idx.match(/1794301531/g)||[]).length>=2,'index.html build synced');
ok(/bb-1794301531/.test(read('sw.js')),'sw cache bumped');
ok(/BB\.VERSION\s*=\s*['"]v14.5.31['"]/.test(read('js-legacy/engine.js')),'js-legacy engine version synced');
ok(fs.existsSync(path.join(ROOT,'js-legacy/readaloud.js')),'js-legacy/readaloud.js built');
ok(idx.indexOf("'readaloud.js'")>0&&idx.indexOf("'readaloud.js'")<idx.indexOf("'rooms/assess.js'"),'index loads readaloud.js before rooms/assess.js');
ok(!/MediaRecorder|createMediaStreamDestination|localStorage\.setItem\([^)]*frames/.test(ra),'read-aloud never records or stores audio');
ok(/'Read aloud: '/.test(art)&&/toggleReadAloud/.test(art),'teacher drawer has the Read-aloud check toggle');
ok(/read_beats,read_reasons,read_heard,read_extra,read_vowel_info,read_stars,read_latency_ms/.test(as)&&/rhythm_id,variant_id,read_beats/.test(as),'assess CSV appends read-aloud columns after the existing ones');

/* builder: default deck unchanged; read option swaps the last 2 rhythm matches */
{const start=as.indexOf('const BEAT='),slice=as.slice(start,as.indexOf('/* assessment log'));
 const BB={},{buildAssess,READ_POOL}=new Function('BB',slice+';return {buildAssess,READ_POOL}')(BB);
 ok(READ_POOL.length>=20&&READ_POOL.every(p=>p.seq.every(k=>'qesr'.includes(k))),'read pool = ta / ti-ti / tika-tika / rest only (no ta-a, no whole note)');
 ok(READ_POOL.some(p=>p.seq.includes('s')),'read pool includes tika-tika patterns');
 for(const seed of[1,2,7,99]){const d0=buildAssess(seed),d1=buildAssess(seed,{read:2});
  ok(d0.length===8&&d0.filter(q=>q.kind==='hearPick').length===4&&!d0.some(q=>q.kind==='readAloud'),'seed '+seed+' default deck unchanged');
  ok(JSON.stringify(d0.slice(0,6))===JSON.stringify(d1.slice(0,6)),'seed '+seed+' first 6 checks identical with read-aloud on');
  const rs=d1.filter(q=>q.kind==='readAloud');ok(d1.length===8&&rs.length===2&&d1.filter(q=>q.kind==='hearPick').length===2,'seed '+seed+' read on: 2 matches + 2 read-alouds');
  ok(rs.every(q=>q.bpm===92&&q.countIn===4&&q.seq.every(k=>'qesr'.includes(k))),'seed '+seed+' read cards are 92 BPM with a 4-click count-in');
  ok(rs[1].seq.includes('s'),'seed '+seed+' second read card has tika-tika');
  ok(new Set(d1.filter(q=>q.rhythmId).map(q=>q.rhythmId)).size===4,'seed '+seed+' no repeated rhythm across matches and read cards')}}

/* core on synthetic voiced "syllables" (harmonic tones with formant colour) vs claps (noise bursts) */
const C=require('../js/readaloud.js').Core,SR=48000,spb=60/92,T0=4*spb+.6;
function rnd(s){return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function render(seq,o={}){const r=rnd(7),x=new Float32Array(Math.round((T0+5*spb)*SR));
 const put=(t,kind,dur)=>{const s0=Math.round(t*SR),n=Math.round(dur*SR);for(let i=0;i<n&&s0+i<x.length;i++){const tt=i/SR,env=Math.min(1,tt/.008)*Math.min(1,(dur-tt)/.015);
   let v=0;if(kind==='clap')v=(r()*2-1)*Math.exp(-tt/.02)*.6;else{const f0=220,F1=kind==='a'?850:330,F2=kind==='a'?1250:2400;
    for(let h=1;h*f0<4000;h++){const f=h*f0,g=Math.exp(-Math.pow((f-F1)/180,2))+.6*Math.exp(-Math.pow((f-F2)/250,2))+.04;v+=g*Math.sin(2*Math.PI*f*tt)}v*=.12*env}
   x[s0+i]+=v}};
 for(let i=0;i<4;i++){const t=T0-(4-i)*spb;for(let k=0;k<Math.round(.06*SR);k++)x[Math.round(t*SR)+k]+=.05*Math.sin(2*Math.PI*(i?880:1320)*k/SR)*Math.exp(-k/SR/.02)}
 const E=C.expected(seq,spb),at=E.map((e,j)=>e.t+((o.shift&&o.shift[j])||0));E.forEach((e,j)=>{if(o.drop===j)return;const nx=j<E.length-1?at[j+1]:at[j]+spb;put(T0+at[j],o.clap?'clap':e.vow,Math.min(.25,nx-at[j]-.03))});
 (o.extra||[]).forEach(t=>put(T0+t,'a',.15));for(let i=0;i<x.length;i++)x[i]+=(r()*2-1)*3e-4;return x}
function score(seq,o){const x=render(seq,o),F=new C.Front(SR);for(let i=0;i<x.length;i+=1024)F.feed(x.subarray(i,i+1024),i/SR);
 const tl=C.tickLat(F.frames,[0,1,2,3].map(i=>T0-(4-i)*spb));return{r:C.score(F.frames,{t0:T0,spb,seq,tol:{early:.14,late:.25},lat:tl?tl.lat:0}),tl}}
{const{r,tl}=score(['s','q','q','e'],{});ok(r.okBeats===4&&r.stars===3,'clean tika-tika ta ta ti-ti read: 4/4 beats, 3 stars ('+r.beats.map(b=>b.ok?'G':'R').join('')+')');
 ok(tl&&Math.abs(tl.lat)<.015,'count-in clicks found and self-calibrate latency ~0 ('+(tl?Math.round(tl.lat*1000):'none')+' ms)');
 const six=r.exp.filter(e=>e.tok==='s');ok(six.length===4&&six.every(e=>Math.abs(e.early-.4*spb/4)<1e-9&&Math.abs(e.late-.4*spb/4)<1e-9),'every tika-tika onset uses the tighter ±65 ms sixteenth window');
 ok(r.vowelN>=6&&r.vowelOk/r.vowelN>=.8,'vowel info: AH vs EE colour read on synthetic vowels ('+r.vowelOk+'/'+r.vowelN+')')}
{const{r}=score(['s','q','q','e'],{shift:{1:.10}});ok(!r.beats[0].ok&&r.beats[0].why==='late'&&r.beats.slice(1).every(b=>b.ok),'2nd tika 100 ms late (over half a sixteenth): only beat 1 red ("late")')}
{const{r}=score(['s','q','q','e'],{shift:{1:.04}});ok(r.beats[0].ok,'2nd tika 40 ms late: still inside the sixteenth window')}
{const{r}=score(['q','e','q','q'],{drop:2});ok(!r.beats[1].ok&&r.beats[1].why==='missed'&&r.okBeats===3,'dropped second ti: beat 2 red ("missed")')}
{const{r}=score(['q','q','r','q'],{extra:[2*spb+.1]});ok(!r.beats[2].ok&&r.beats[2].why==='talked in rest','voice in the rest beat: rest red')}
{const{r}=score(['q','q','r','q'],{});ok(r.beats[2].ok&&r.okBeats===4,'silent rest: green')}
{const{r}=score(['q','e','q','e'],{clap:true});ok(r.heard===0&&r.okBeats===0&&r.nonVoice>=3,'claps instead of voice: no syllables counted (nonVoice '+r.nonVoice+')')}
if(fails){console.error(fails+' v14.5.31 test(s) failed');process.exit(1)}
console.log('v14.5.31 tests OK');
