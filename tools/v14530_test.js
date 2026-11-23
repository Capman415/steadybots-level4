#!/usr/bin/env node
// v14.5.30: Steady Bots Express restyled as the Level 5 arrival van; gameplay anchors unchanged
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const dl=read('js/rooms/delivery.js'),eng=read('js/engine.js');
const truck=dl.slice(dl.indexOf('  drawTruck('), dl.indexOf('  paintBox('));
let fails=0;const ok=(c,m)=>{if(!c){fails++;console.error('FAIL',m)}else console.log('ok',m)};

const ver=JSON.parse(read('version.json'));
ok(ver.version==='v14.5.30'&&ver.build==='1794301530','version.json is v14.5.30 / 1794301530');
ok(/BB\.VERSION='v14.5.30'/.test(eng),'BB.VERSION synced');
ok((read('index.html').match(/1794301530/g)||[]).length>=2,'index.html build synced');
ok(/bb-1794301530/.test(read('sw.js')),'sw cache bumped');
ok(/BB\.VERSION\s*=\s*['"]v14.5.30['"]/.test(read('js-legacy/engine.js')),'js-legacy engine version synced');

ok(/v14\.5\.30: restyled as the Level 5 arrival van/.test(truck),'drawTruck comment records the arrival-van restyle');
ok(/CREAM=\[/.test(truck)&&/COPPER=\[/.test(truck)&&/STRIPE=\[/.test(truck),'cream / copper / stripe palette is defined');
ok(/DARKWIN=\[/.test(truck),'dark window-band palette is defined');
ok(/open rear door/.test(truck),'rear double-door (open) is drawn');
ok(/round amber \+ red tail-light/.test(truck)||/tail-light stack/.test(truck),'round amber/red tail lights are drawn');
ok(/copper hubs/.test(truck),'chunky tires use copper hubs');
ok(/#f4d0a0/.test(truck)&&/#d08a48/.test(truck),'hub gradient is copper, not chrome');
ok(!/\['#a8eedc','#4fa896','#245e55'\]/.test(truck),'mint cab colour is gone');
ok(!/roundRect\(0,0,480,46,14\)/.test(truck),'red roof header bar is gone');

// gameplay / animation anchors unchanged
ok(/ctx\.roundRect\(0,0,480,240,20\)/.test(truck),'cargo body is still 480×240 at the origin');
ok(/ctx\.moveTo\(480,240\);ctx\.lineTo\(480,96\);ctx\.quadraticCurveTo\(482,74,520,72\);ctx\.lineTo\(600,72\);ctx\.quadraticCurveTo\(640,74,652,130\);ctx\.lineTo\(660,240\)/.test(truck),'cab silhouette is unchanged');
ok(/for\(const wx of\[110,370,570\]\)/.test(truck),'wheel axles stay at x=110, 370, 570');
ok(/ctx\.translate\(wx,246\)/.test(truck)&&/ctx\.rotate\(sp\)/.test(truck),'wheel spin about (wx,246) is unchanged');
ok(/ctx\.arc\(0,0,44,0,7\)/.test(truck),'tire radius stays 44');
ok(/bx=24\+c\*110,by=62\+r\*82/.test(truck)&&/scale\(100\/140,76\/120\)/.test(truck),'cargo box slots and scale are unchanged');
ok(/roundRect\(14,54,452,172,12\)/.test(truck),'cargo opening rect is unchanged');
ok(/BB\.text\('STEADY BOTS EXPRESS',258,24,28,'#fff',\{font:'Rammetto One',stroke:4,maxW:396\}\)/.test(truck),'STEADY BOTS EXPRESS lettering is unchanged (28px, x=258, maxW 396)');
ok(/arc\(462-u\*80,-40-u\*60,10\+u\*24/.test(truck),'drive-off exhaust puff animation is unchanged');
ok(/R\.shadow\(ctx,320,255,380,\.5\)/.test(truck),'contact shadow framing is unchanged');
ok(/drawTruck\(TRK\.x\+dx,TRK\.y,fill,\{spin:end\?Math\.max\(0,k-\(KO_BIG\+4\.6\)\)\*14:0\}\)/.test(dl),'ending drive-off call is unchanged');
ok(/TRK=\{x:1110,y:560\}/.test(dl),'truck stage position is unchanged');
ok(/bx=lerp\(JR\.x,TRK\.x\+74\+c\*110,v\)/.test(dl)&&/by=lerp\(JR\.y-150,TRK\.y\+100\+r\*82/.test(dl),'throw-into-truck landing lanes are unchanged');
ok(/paintBox\(0\)/.test(truck),'cargo still uses paintBox');

if(fails){console.error(fails+' v14.5.30 test(s) failed');process.exit(1)}
console.log('v14.5.30 tests OK');
