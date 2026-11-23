#!/usr/bin/env node
// v14.5.30 offline renders of the restyled Steady Bots Express van (real delivery.js drawTruck).
'use strict';
const fs=require('fs'),path=require('path'),cp=require('child_process');
const CV=require(process.env.CV||'/opt/sand/sand-host/node_modules/@napi-rs/canvas');
const R0=path.join(__dirname,'..');
const OUT=process.argv[2]||'/workspace/previews/v14.5.30';
fs.mkdirSync(path.join(OUT,'before'),{recursive:true});
fs.mkdirSync(path.join(OUT,'after'),{recursive:true});
fs.mkdirSync(path.join(OUT,'final'),{recursive:true});
const W=1920,H=1080,TRK={x:1110,y:560},JR={x:1430,y:540};

function build(src,ctx){
  const BB={t:1.3,lg:(y0,y1,st)=>{const g=ctx.createLinearGradient(0,y0,0,y1);st.forEach((c,i)=>g.addColorStop(i/(st.length-1),c));return g},
    rrect:(x,y,w,h,r,f,s,lw)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(r,h/2,w/2));if(f){ctx.fillStyle=f;ctx.fill()}if(s&&lw){ctx.strokeStyle=s;ctx.lineWidth=lw;ctx.stroke()}},
    text:(t,x,y,sz,col,o={})=>{ctx.save();ctx.font=sz+'px '+(o.font?'"'+o.font+'"':'sans-serif');ctx.textAlign='center';ctx.textBaseline='middle';if(o.stroke){ctx.lineWidth=o.stroke;ctx.strokeStyle=o.strokeCol||'#1a1a1a';ctx.strokeText(t,x,y,o.maxW)}ctx.fillStyle=col;ctx.fillText(t,x,y,o.maxW);ctx.restore()}};
  const R={shadow:(g,x,y,rw,a=.45)=>{g.save();g.translate(x,y);g.scale(1,.16);const gr=g.createRadialGradient(0,0,0,0,0,rw);gr.addColorStop(0,`rgba(10,5,2,${a})`);gr.addColorStop(1,'rgba(10,5,2,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,rw,0,7);g.fill();g.restore()}};
  const grab=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);if(i<0||j<0)return'';return src.slice(i,j)};
  let m=src.slice(src.indexOf('  paintBox(open,lab){'));m=m.slice(0,m.search(/\n  [a-zA-Z]+\(/));
  const cls=grab('  drawTruck(x,y,fill,o={}){','  paintBox(open,lab){')+m+'\n'+(src.includes('  junkVol(')?grab('  junkVol(','  drawJunk(j,t){'):'');
  return new Function('ctx','BB','R','COL','return new (class{'+cls+'})')(ctx,BB,R,{ink:'#19191f'});
}
function write(c,rel){const p=path.join(OUT,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,c.toBuffer('image/png'));console.log('wrote',rel,c.width+'x'+c.height)}
function label(g,t,x,y,col='#fff'){g.fillStyle=col;g.font='32px "Rammetto One"';g.textAlign='left';g.textBaseline='middle';g.lineWidth=6;g.strokeStyle='#111';g.strokeText(t,x,y);g.fillText(t,x,y)}

(async()=>{
  CV.GlobalFonts.registerFromPath(R0+'/assets/RammettoOne-Regular.ttf','Rammetto One');
  CV.GlobalFonts.registerFromPath(R0+'/assets/LilitaOne-Regular.ttf','Lilita One');
  const cur=fs.readFileSync(R0+'/js/rooms/delivery.js','utf8');
  let old='';try{old=cp.execSync('git -C '+R0+' show 1c201b8:js/rooms/delivery.js',{maxBuffer:1e8}).toString()}catch(e){console.warn('no 1c201b8',e.message)}
  const bg=await CV.loadImage(R0+'/assets/v2/dock_bg.jpg');
  const jr=await CV.loadImage(R0+'/assets/jr_a.png');
  const sp=await CV.loadImage(R0+'/assets/sprocket.png');
  let ref=null;
  for(const rp of['/workspace/previews/level5/v2/arrival.jpg','/workspace/beatbots/level5/art/lumen_junction_arrival_raw.jpg']){
    try{ref=await CV.loadImage(rp);break}catch(e){}
  }

  const closeup=(src,fill=6,spin=0)=>{
    const c=CV.createCanvas(1100,620),g=c.getContext('2d');
    g.fillStyle='#2b3140';g.fillRect(0,0,1100,620);
    const M=build(src,g);g.save();g.translate(200,160);g.scale(1.15,1.15);M.drawTruck(0,0,fill,{spin});g.restore();
    return c;
  };

  if(old){
    const b=closeup(old,6,0);write(b,'before/truck_closeup.png');write(b,'final/truck_closeup_before.png');
  }
  const a=closeup(cur,6,0);write(a,'after/truck_closeup.png');write(a,'final/truck_closeup.png');
  const aSpin=closeup(cur,8,2.4);write(aSpin,'after/truck_closeup_spin.png');write(aSpin,'final/truck_closeup_spin.png');

  const scene=(src,f,o,dx,name)=>{
    const c=CV.createCanvas(W,H),g=c.getContext('2d');g.drawImage(bg,0,0,W,H);
    const M=build(src,g);M.drawTruck(TRK.x+dx,TRK.y,f,o);
    if(!dx){const jh=420,jw=jh*jr.width/jr.height;g.drawImage(jr,JR.x-jw/2,JR.y+230-jh-110,jw,jh)}
    const sh=380,sw=sh*sp.width/sp.height;g.drawImage(sp,300-175-sw/2,760+100-sh,sw,sh);
    return c;
  };
  if(old){
    const sb=scene(old,5,{spin:0},0);write(sb,'before/truck_in_scene.png');write(sb,'final/truck_in_scene_before.png');
  }
  const sa=scene(cur,5,{spin:0},0);write(sa,'after/truck_in_scene.png');write(sa,'final/truck_in_scene.png');
  const sd=scene(cur,8,{spin:2.4},520);write(sd,'after/truck_ending_driveoff.png');write(sd,'final/truck_ending_driveoff.png');

  // before vs after closeup strip
  {const c=CV.createCanvas(2000,720),g=c.getContext('2d');g.fillStyle='#1a1e28';g.fillRect(0,0,2000,720);
    if(old){g.drawImage(closeup(old),20,80)}g.drawImage(a,1020,80);
    label(g,'BEFORE v14.5.29',40,40,'#ffe066');label(g,'AFTER v14.5.30',1040,40,'#6ee678');
    write(c,'final/before_after_closeup.png');write(c,'after/before_after_closeup.png');
  }

  // side-by-side with the Level 5 arrival still
  {const c=CV.createCanvas(1920,900),g=c.getContext('2d');g.fillStyle='#0d1520';g.fillRect(0,0,1920,900);
    if(ref){
      // cover-fit the van-ish middle of the 1280x720 still into a 920x720 box
      const dw=920,dh=700,sx=180,sy=180,sw=720,sh=460;
      g.save();g.beginPath();g.roundRect(40,80,dw,dh,16);g.clip();
      g.drawImage(ref,sx,sy,sw,sh,40,80,dw,dh);g.restore();
      g.strokeStyle='#ffe066';g.lineWidth=3;g.beginPath();g.roundRect(40,80,dw,dh,16);g.stroke();
    }
    g.drawImage(a,1000,160);
    label(g,'REFERENCE  (Level 5 arrival still)',50,40,'#ffe066');
    label(g,'LEVEL 4  v14.5.30  (side view, gameplay framing)',1020,40,'#6ee678');
    write(c,'final/reference_side_by_side.png');write(c,'after/reference_side_by_side.png');
  }
})().catch(e=>{console.error(e);process.exit(1)});
