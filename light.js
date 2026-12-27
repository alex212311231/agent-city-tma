// The skyline and motion mark are generated shapes. Telemetry only affects the
// illuminated arc and the speed of the wave, never the displayed percentages.
(() => {
 'use strict'
 const city = document.getElementById('hub-sky')
 function skyline(canvas) {
  const scale=Math.min(2,window.devicePixelRatio||1)
  const w=Math.ceil(canvas.clientWidth),h=Math.ceil(canvas.clientHeight)
  if(!w||!h)return
  canvas.width=w*scale;canvas.height=h*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  let seed=931;const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const sky=c.createLinearGradient(0,0,0,h)
  ;['#312975','#9861be','#ff9080','#ffbe7b','#313061'].forEach((col,i)=>sky.addColorStop([0,.33,.62,.78,1][i],col))
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  const sunX=w*.72,sunY=h*.49
  const glow=c.createRadialGradient(sunX,sunY,5,sunX,sunY,h*1.55)
  glow.addColorStop(0,'#ffd688cc');glow.addColorStop(.32,'#ffb16e7a');glow.addColorStop(1,'#ff6c7d00')
  c.fillStyle=glow;c.fillRect(0,0,w,h)
  function fill(color,x,y,a,b){c.fillStyle=color;c.fillRect(x,y,a,b)}
  const circle=(x,y,r,k)=>{c.fillStyle=k;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  for(let i=0;i<60;i++)circle(rand()*w,rand()*h*.46,.2+rand()*.65,'#ffe9ccbb')
  circle(sunX,sunY,h*.183,'#ffefc7')
  for(let i=0;i<17;i++)fill('#fff2d06b',rand()*w,h*(.05+rand()*.49),h*(.1+rand()*.37),.45)
  function hill(color,y,amp,phase){
   c.fillStyle=color;c.beginPath();c.moveTo(0,h)
   for(let x=0;x<w+10;x+=5)c.lineTo(x,h*(y+amp*(Math.sin(x*.022+phase)+.32*Math.sin(x*.11)+.16*rand())))
   c.lineTo(w,h);c.fill()
  }
  hill('#844a8363',.552,.056,1);hill('#47407f85',.635,.075,2.1)
  for(let layer=0;layer<3;layer++){
   let x=0
   while(x<w){
    const wid=h*(.035+rand()*.124)*(1+layer*.39)
    const high= h*(.12+rand()*(.32-.047*layer)+.24*Math.exp(-((x/w-.58)**2)/.002)+.14*Math.sin(x*.029+layer*7)**2)*(.73+.15*layer)
    const y=h-high
    const front=['#644985','#423970','#231f50'][layer], side=['#493d7488','#272355','#121536'][layer]
    fill(front,x,y,wid,h-y);fill(side,x,y,wid*.42,h-y)
    fill('#e491a7aa',x+wid*.92,y,.8,h-y)
    if(rand()>.58){
     fill(front,x+wid*.15,y-4,wid*.67,4)
     fill(side,x+wid*.42,y-h*.13,1,h*.14)
     circle(x+wid*.43,y-h*.13,1,'#ffc397')
    }
    for(let i=x+1.6;i<x+wid-1;i+=3.4)for(let j=y+2;j<h;j+=4){
     if(rand()>.46)fill(rand()>.42?'#ffc49a':'#a698ee',i,j,1.2,1.8)
    }
    x+=wid*(.9+.3*rand())
   }
  }
  const tower=(x,y,u,color)=>{
   fill(color,x-u,y,2*u,h-y);fill('#473469',x,y,u,h-y);fill('#ffab87',x+u-1,y,1,h-y)
   fill(color,x-u*.67,y-u,1.34*u,u);fill(color,x-.55,y-2.37*u,1.1,u*2);circle(x,y-2.37*u,1,'#fff2bf')
   for(let i=y+3;i<h-1;i+=3.5)fill(i%5>3?'#fd9473':'#9e7bc9',x-u+.9,i,2*u-2.2,.65)
  }
  tower(w*.573,h*.32,h*.092,'#24244e');tower(w*.52,h*.53,h*.077,'#31305a')
  tower(w*.84,h*.41,h*.069,'#3c3257')
  for(let i=0;i<3;i++){c.beginPath();c.moveTo(-2,h*(.95+i*.015));c.bezierCurveTo(w*.37,h*.63,w*.6,h*1.24,w+4,h*(.57+i*.02));c.strokeStyle=['#121332','#fd8b88','#352356'][i];c.lineWidth=[7,1.1,2.2][i];c.stroke()}
 }
 if(city){new ResizeObserver(()=>skyline(city)).observe(city)}
 const tau=Math.PI*2
 function start(canvas) {
  const c=canvas.getContext('2d'),less=matchMedia('(prefers-reduced-motion: reduce)')
  let last=-900,now=.3,inView=false,queue,wide=false,px=0,py=0,rad=0,gradient,gleam,grid=[],tick=0
  function resize(){
    let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return
    wide=w>=450
    const dpi=Math.min(1.7,devicePixelRatio||1,1450/w)
    canvas.width=w*dpi;canvas.height=h*dpi
    c.setTransform(dpi,0,0,dpi,0,0)
    px=w*.5;py=h*.5;rad=Math.min(w*.385,h*.412)
    gradient=c.createLinearGradient(px-rad,py-rad*.29,px+rad,py+rad*.18)
    ;['#67dbff','#6369ff','#ba98ff','#746dff','#3edbee'].forEach((s,i)=>gradient.addColorStop(i/4,s))
    gleam=c.createRadialGradient(px,py,0,px,py,rad*1.5)
    gleam.addColorStop(0,'#5b61f158');gleam.addColorStop(.49,'#494cda29');gleam.addColorStop(1,'#5048e300')
    grid=Array.from({length:wide?170:98},(_,i)=>[Math.cos(i*7.7),Math.sin(i*7.7),(.72+(i*53%117)/119)*rad])
    draw()
  }
  function draw(){
   if(!rad||document.hidden)return
   const r=rad, t=now, p=Number(canvas.dataset.part), live=canvas.dataset.active==='yes'
   c.clearRect(0,0,px*2,py*2);c.fillStyle=gleam;c.fillRect(0,0,px*2,py*2)
   c.save();c.translate(px,py)
   c.fillStyle='#beeeff'
   for(let i=0;i<grid.length;i++){
    const [x,y,a]=grid[i]
    c.globalAlpha=.41+.28*Math.sin(i+3*t)
    const j=i%13===0?1.7:.9
    c.fillRect(a*x+Math.sin(i+t)*3,a*y+Math.cos(i+t)*3,j,j)
   }
   c.globalAlpha=1;c.strokeStyle='#8c9ffd45';c.lineWidth=.6
   c.setLineDash([1,4]);c.beginPath();c.arc(0,0,r*1.061,0,tau);c.stroke();c.setLineDash([])
   c.rotate(-.43+.148*Math.sin(t*.8))
   c.globalCompositeOperation='lighter'
   const n=wide?66:44,steps=wide?138:95
   for(let j=0;j<n;j++){
    const a=tau*j/n,ca=Math.cos(a),sa=Math.sin(a)
    c.beginPath()
    for(let i=0;i<=steps;i++){
     const v=tau*i/steps,offset=Math.sin(3*v+1.16*t),twist=v*2+t*.72+offset*.53
     const z=ca*Math.sin(twist)+sa*Math.cos(twist)
     const depth=ca*Math.cos(twist)-sa*Math.sin(twist)
     const rho=.718+.092*offset+.053*Math.sin(v*2-.647*t)+depth*(.257+.046*offset)
     const x=r*(rho*Math.cos(v)*1.023+.051*Math.sin(v*3+t))
     const y=r*(rho*Math.sin(v)*.77+z*.213+.067*Math.sin(v*2+t))
     if(i===0)c.moveTo(x,y);else c.lineTo(x,y)
    }
    c.globalAlpha=.28+.38*(.5+.5*ca);c.strokeStyle=gradient;c.lineWidth=wide?.83:.68;c.stroke()
   }
   c.globalCompositeOperation='source-over';c.globalAlpha=1;c.restore()
   c.save();c.translate(px,py)
   if(live&&p>0){c.beginPath();c.arc(0,0,r*1.06,-tau/4,-tau/4+tau*p);c.strokeStyle='#8dfbef';c.lineWidth=2;c.stroke()}
   const a=t*.45-.9
   c.fillStyle='#ddfdff';c.shadowColor='#88bbff';c.shadowBlur=9
   c.beginPath();c.arc(Math.cos(a)*r*1.06,Math.sin(a)*r*1.06,Math.max(1.7,r*.015),0,tau);c.fill()
   const s=r*(.158+.008*Math.sin(2.2*t))
   c.rotate(.05*Math.sin(t));c.shadowBlur=s*.73;c.beginPath();c.moveTo(0,-s)
   for(let i=0;i<4;i++){c.bezierCurveTo(.12*s,-.3*s,.33*s,-.14*s,s,0);c.rotate(Math.PI/2)}
   c.fill();c.restore()
  }
  function loop(ms) {
    if(!inView||document.hidden||less.matches){queue=0;return}
    const elapsed=ms-last
    if(elapsed>=(wide?42:55)){
      last=ms;now+=Math.min(85,elapsed)*(canvas.dataset.active==='yes'?.00085:.00052)
      draw()
    }
    queue=requestAnimationFrame(loop)
  }
  const resume=()=>{if(inView&&!document.hidden){draw();if(!queue&&!less.matches)queue=requestAnimationFrame(loop)}}
  const ro=new ResizeObserver(resize);ro.observe(canvas)
  const io=new IntersectionObserver(([e])=>{inView=e.isIntersecting;resume()});io.observe(canvas)
  less.addEventListener?.('change',resume);document.addEventListener('visibilitychange',resume)
  resize()
 }
 window.hubLight=start
})()
