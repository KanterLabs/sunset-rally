// Seeded artwork keeps the skyline in place as mobile browser chrome changes.
export function night(canvas,cold=false) {
  const w=innerWidth,h=innerHeight,ratio=Math.min(devicePixelRatio,2)
  const ctx=canvas.getContext('2d')
  canvas.width=w*ratio;canvas.height=h*ratio
  ctx.scale(ratio,ratio)
  let seed=421
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const y0=h*.726
  const layer=ctx.createLinearGradient(0,0,0,h)
  const colors=cold?['#040823','#101957','#172779','#50319c','#0c1640','#030822']:
    ['#0d0825','#1d1043','#522086','#bf4299','#210d4a','#0f0926']
  ;[0,.31,.585,.725,.728,1].forEach((t,i)=>layer.addColorStop(t,colors[i]))
  ctx.fillStyle=layer
  ctx.fillRect(0,0,w,h)
  function haze(x,y,r,col) {
    const fill=ctx.createRadialGradient(x,y,0,x,y,r)
    fill.addColorStop(0,col);fill.addColorStop(1,col.slice(0,7)+'00')
    ctx.fillStyle=fill;ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  haze(w*.5,h*.28,h*.6,'#7541ff40')
  for(let i=0;i<w*h/3800;i++) {
    const x=w*rand(),y=h*.68*rand(),size=rand()
    ctx.fillStyle=['#ffffff99','#b5bdffaa','#ffc9fb83','#9086eeb0'][i%4]
    const d=size>.7?2:1
    ctx.fillRect(x,y,d,d)
    if(size>.95 && (Math.abs(x-w/2)>w*.18 || y<h*.1)){
      haze(x,y,10,'#bc94ff76')
      ctx.fillStyle='#fddcff'
      ctx.fillRect(x-4,y,10,1.5);ctx.fillRect(x,y-4,1.5,10)
    }
  }
  for (let i=0;i<3;i++){
    const x=w*[.145,.89,.73][i],y=h*[.29,.255,.08][i],l=Math.min(109,w*.084)
    const line=ctx.createLinearGradient(x,y,x+l,y-l*.48)
    line.addColorStop(0,'#ff96fdcd');line.addColorStop(1,'#ae85ff00')
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+l,y-l*.48);ctx.strokeStyle=line;ctx.lineWidth=1.8;ctx.stroke()
  }
  const scale=Math.max(.48,Math.min(1.5,w/1250,h/780))
  ctx.save()
  ctx.translate(0,y0)
  ctx.scale(scale,scale)
  const wide=w/scale
  for(let k=0;k<3;k++) {
    let x=-9
    const ink=['#66328f','#341963','#170e3c'][k]
    while(x<wide) {
      const height=Math.round((38+rand()*153)*(1-.24*k))
      const width=Math.round(14+rand()*39)
      const top=-height
      ctx.fillStyle=ink
      ctx.fillRect(x,top,width,height)
      if(rand()>.58) {
        ctx.fillRect(x+width*.22,top-10,width*.56,12)
        ctx.fillRect(x+width*.5,top-36,2,32)
        ctx.fillStyle='#ff59b2'
        ctx.fillRect(x+width*.5-1,top-38,4,4)
      }
      ctx.fillStyle=rand()>.6?'#ff66bb88':'#b98bff69'
      for(let a=x+4;a<x+width-5;a+=8) for(let b=top+6;b<-4;b+=8) {
        if(rand()>.65)ctx.fillRect(a,b,4,3)
      }
      x+=width+2
    }
  }
  ctx.restore()
  ctx.save()
  ctx.beginPath();ctx.rect(0,y0,w,h-y0);ctx.clip()
  ctx.strokeStyle=cold?'#575be55c':'#a65afa55'
  ctx.lineWidth=1.3;ctx.beginPath()
  for(let x=-2*w;x<2*w;x+=Math.max(78,w*.08)){
    ctx.moveTo(w*.5+x*.24,y0);ctx.lineTo(w*.5+x,h)
  }
  for(let f=1;f>.04;f*=.72) {
    const y=y0+(h-y0)*f
    ctx.moveTo(0,y);ctx.lineTo(w,y)
  }
  ctx.stroke()
  ctx.restore()
  haze(w*.5,h*.98,w*.46,'#100625cc')
  const shadow=ctx.createLinearGradient(0,y0,0,h)
  shadow.addColorStop(0,'#0e062000');shadow.addColorStop(1,'#0c0621b2')
  ctx.fillStyle=shadow;ctx.fillRect(0,y0,w,h-y0)
}
