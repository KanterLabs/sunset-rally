import { paintLandscape } from './landscape.js'
import { gradient, glow, line, oval, poly, randomSource } from './paint.js'
import { city } from './city.js'
import { palm } from './palms.js'

function hull(g,x,y,s) {
  g.save()
  g.translate(x,y)
  g.scale(s,s)
  poly(g,[-129,-26,-46,-28,-25,-52,36,-47,48,-30,133,-36,84,0,-111,0],'#fcfaf5')
  poly(g,[-25,-44,32,-41,41,-31,-39,-31],'#266d92')
  poly(g,[-120,-12,105,-19,83,0,-111,0],'#234e83')
  poly(g,[-25,-55,14,-55,8,-68,-14,-68],'white')
  line(g,0,-65,0,-95,'white',2)
  for(let i=0;i<3;i++) line(g,-152+i*14,i*4,111-i*31,i*4,'#bcffffb0',3)
  g.restore()
}

function yacht(g,w,rand) {
  g.fillStyle=gradient(g,0,445,[[0,'#1667bd'],[.52,'#4fc6ed'],[1,'#fff5d7']])
  g.fillRect(0,0,w,445)
  for(let i=0;i<14;i++) {
    const x=rand()*w,v=rand()*260+75
    for (let j=-4;j<=4;j++) oval(g,x+j*27,v,55,(5-Math.abs(j))*(rand()*6+3),'#f2ffff68')
  }
  glow(g,w*.69,142,242,'#fff8b4ee')
  oval(g,w*.69,142,62,62,'#fffdeb')
  for(const edge of [0,1]) {
    const dir=edge?-1:1
    const a=edge*w
    poly(g,[a,255,a+dir*.08*w,273,a+dir*.22*w,388,a+dir*.38*w,441,a,445],'#469fac')
    oval(g,a,443,w*.24,19,'#f7ddab')
    for(let i=0;i<45;i++) {
      const t=rand()
      oval(g,a+dir*w*.21*t,439-(1-t)*32,rand()*36+17,rand()*17+7,'#13787f')
    }
    for (let i=0;i<4;i++) {
      const k=(.34-i*.052)*Math.min(1,w/1100)
      palm(g,a+dir*w*(.036+i*.044),436-k*470,dir*k,-51,i,['#775142','#076877','#17988d','#92cd90'])
    }
  }
  g.fillStyle=gradient(g,439,649,[[0,'#377bbc'],[.6,'#23d2d9'],[1,'#c1ffee']])
  g.fillRect(0,439,w,220)
  for(let i=0;i<1050;i++) {
    const x=rand()*w,y=rand()*209+440
    line(g,x,y,x+rand()*77,y,'#d4ffff66',rand()*3)
  }
  glow(g,w*.69,440,186,'#fff8c29a')
  for(let i=0;i<160;i++) {
    const x=w*.69+(rand()+rand()-1)*188,v=441+rand()*121
    oval(g,x,v,rand()*26,1.6,'#fffddfa6')
  }
  hull(g,w*.55,469,.44)
  hull(g,w*.862,494,.9)
  g.fillStyle=gradient(g,613,1000,[[0,'#eaab74'],[1,'#ab6a52']])
  g.fillRect(0,613,w,387)
  for(let i=-28;i<28;i++){
    const x=w*.5+i*42
    line(g,x,614,w*.5+i*99,1000,'#754844',3)
    line(g,x+4,614,w*.5+i*99+7,1000,'#ffc88c',2)
  }
  for(let x=0;x<w;x+=179) {
    line(g,x,523,x+24,615,'#e0ebfc',13)
    line(g,x-5,523,x+19,615,'#8092aa',3)
  }
  for(const y of [523,579,613]) {
    line(g,0,y,w,y,'#476891',y===613?39:13)
    line(g,0,y-3,w,y-3,'#f2ffff',y===613?36:8)
  }
  for(let i=0;i<8;i++) {
    g.beginPath()
    g.arc(w*.07,563,57,i*Math.PI/4,(i+1.02)*Math.PI/4)
    g.strokeStyle=i%2?'#fff4dc':'#f24e2e'
    g.lineWidth=23
    g.stroke()
  }
}

function lava(g,w,rand) {
  g.fillStyle=gradient(g,0,612,[[0,'#210e38'],[.42,'#8d2950'],[.69,'#ff5330'],[1,'#ffb235']])
  g.fillRect(0,0,w,1000)
  const x=w*.705,k=Math.min(1,w/1000),y=247
  glow(g,x,y,346,'#ff741ae8')
  for(let j=0;j<2;j++){
    const p=[0,530]
    for(let u=0;u<=w+23;u+=23) p.push(u,388+Math.sin(u/85)*52+rand()*33+j*44)
    p.push(w,531)
    poly(g,p,j?'#5a2241':'#b63c35')
  }
  for(let i=0;i<153;i++) {
    const v=rand(),r=rand()*61+16
    oval(g,x+(rand()-.51)*280*v,y-v*335,r,r, v<.3?'#fa682cc0':v<.58?'#963246b3':'#41214699')
  }
  poly(g,[x-520*k,499,x-203*k,370,x-78*k,246,x+68*k,246,x+221*k,402,x+590*k,513],'#391329')
  glow(g,x,y,148,'#ff4c09')
  for(let i=-4;i<=4;i++) {
    const points=[x+i*15*k,y-3]
    for(let j=1;j<15;j++)points.push(x+(i*(14+j*4.7)+rand()*33)*k,y+j*19)
    for(const [thickness,color] of [[16,'#fb2d135e'],[6,'#ff5710'],[2,'#ffdb47']]) {
      g.beginPath()
      for(let j=0;j<points.length;j+=2)g.lineTo(points[j],points[j+1])
      g.lineWidth=thickness*k
      g.strokeStyle=color
      g.stroke()
    }
  }
  glow(g,x,y,216,'#ff3414',.33)
  glow(g,x,y,123,'#ffcf38',.28)
  oval(g,x,y,72*k,10,'#fff475')
  for(let i=0;i<160;i++) {
    const a=rand()*Math.PI,dist=rand()**2*260
    const u=x+Math.cos(a)*dist, v=y-Math.sin(a)*dist
    line(g,u,v,u+Math.cos(a)*8,v-Math.sin(a)*8,'#ffb33b',rand()*3)
  }
  g.fillStyle=gradient(g,492,1000,[[0,'#ffb230'],[.07,'#ff5724'],[.19,'#b72625'],[1,'#4e1831']])
  g.fillRect(0,492,w,508)
  for(let i=0;i<700;i++){
    const u=w*rand(),v=rand()*105+490
    line(g,u,v,u+rand()*147,v,rand()<.45?'#89153077':'#ffee687a',rand()*5)
  }
  // Offset basalt columns around the playing surface.
  for(let j=0;j<=5;j++)for(let u=-78;u<w+81;u+=134) {
    const cx=u+j%2*67,cy=618+j*84+rand()*7
    const r=70+rand()*5,points=[]
    for(let i=0;i<6;i++){
      const a=(i+.5)*Math.PI/3
      points.push(cx+r*Math.cos(a),cy+52*Math.sin(a))
    }
    poly(g,points,j<1?'#552137':'#2e172c')
    poly(g,[...points.slice(4,10),cx,cy],'#47203b')
    line(g,points[6],points[7],points[8],points[9],'#f3532977',4)
  }
}

function orbit(g,w,rand) {
  g.fillStyle=gradient(g,0,615,[[0,'#080929'],[.62,'#33195a'],[1,'#0a4274']])
  g.fillRect(0,0,w,1000)
  glow(g,w*.52,275,470,'#5d28aecd',.58)
  for(let i=0;i<950;i++){
    const x=w*rand(),v=rand()*585,r=rand()**5*2+.38
    oval(g,x,v,r,r,'#d0edffcb')
    if (r>2.1) {
      line(g,x-6,v,x+6,v,'#f6ffffbd',1)
      line(g,x,v-6,x,v+6,'#f6ffffbd',1)
      glow(g,x,v,17,'#95bdff9b')
    }
  }
  const k=Math.min(1,w/1200)
  g.save()
  g.translate(w*.7,229)
  g.scale(k,k)
  g.rotate(-.28)
  glow(g,0,0,245,'#738bffaa')
  const rings=(from,to)=>{
    for(let i=0;i<34;i++) {
      g.beginPath()
      g.ellipse(0,0,197+2*i,31+i*.35,0,from,to)
      g.strokeStyle=['#cbbaf594','#f2b1ee87','#9283e070'][i%3]
      g.lineWidth=rand()*3.5
      g.stroke()
    }
  }
  rings(Math.PI,Math.PI*2)
  const body=g.createRadialGradient(52,-92,3,49,-72,209)
  for(const [at,color] of [[0,'#e6faff'],[.29,'#85cdff'],[.6,'#7f64d2'],[.93,'#41297a'],[1,'#1b1945']])body.addColorStop(at,color)
  oval(g,0,0,135,135,body)
  g.clip()
  for(let i=0;i<24;i++) {
    const v=rand()*235-126
    line(g,-150,v,150,v,'#f89fff22',rand()*13)
  }
  g.restore()
  g.save()
  g.translate(w*.7,229)
  g.scale(k,k)
  g.rotate(-.28)
  rings(0,Math.PI)
  g.restore()
  const r=1.6*w
  const planet=gradient(g,386,610,[[0,'#efffff'],[.07,'#39cbf9'],[.23,'#3074cc'],[1,'#141a4a']])
  oval(g,w*.4,386+r,r,r,planet)
  for(let i=0;i<61;i++) {
    const x=rand()*w
    oval(g,x,416+Math.pow(x-w*.4,2)/(2*r)+rand()*110,rand()*74+7,rand()*7,'#95f9ff4a')
  }
  for (const sign of [-1,1]) {
    const x=sign===-1?w:0
    line(g,x,590,x+sign*w*.14,-35,'#17122e',86)
    line(g,x,590,x+sign*w*.14,-35,'#504470',44)
    line(g,x,590,x+sign*w*.14,-35,'#8bf4ff',7)
  }
  g.fillStyle=gradient(g,542,1000,[[0,'#222046'],[.48,'#3f3768'],[1,'#0a1230']])
  g.fillRect(0,542,w,458)
  for(let i=-9;i<=9;i++)line(g,w/2+i*95,542,w/2+i*260,1000,'#171336',6)
  for (const v of [542,623,732,899]) {
    line(g,0,v,w,v,'#0b1026',18)
    for(let u=0;u<w;u+=155)line(g,u,v,u+114,v,v===542?'#a5fff2':'#7164b7',4)
  }
  glow(g,w*.55,553,w*.48,'#39dbf744',.3)
}

export function drawArena(canvas,w,h,compact,id) {
  const ratio=Math.min(2,devicePixelRatio,Math.sqrt(3500000/(w*h)))
  canvas.width=Math.round(w*ratio)
  canvas.height=Math.round(h*ratio)
  const g=canvas.getContext('2d')
  const scale=canvas.height/1000,width=canvas.width/scale
  g.scale(scale,scale)
  if (!id) return paintLandscape(g,width,compact)
  const rand=randomSource(418+id)
  if (id===1 || id===5) city(g,width,id===5,rand)
  else if (id===2) yacht(g,width,rand)
  else if (id===3) lava(g,width,rand)
  else orbit(g,width,rand)
  const shade=g.createLinearGradient(0,0,width*.55,0)
  shade.addColorStop(0,'#16093581')
  shade.addColorStop(1,'#16093500')
  g.fillStyle=shade
  g.fillRect(0,0,width,1000)
}
