import {gradient,glow,line,oval,poly} from './paint.js'

function skyline(g,w,y,rand,rain) {
  const colors=rain ? ['#4891a6','#325c80','#263b66','#182345'] : ['#985190','#58377d','#2a245a','#130e3b']
  for (let layer=0;layer<4;layer++) {
    const tint=colors[layer]
    for (let x=-4;x<w;) {
      const length=18+rand()*64+layer*9
      const h=rand()*(135+Math.abs(x/w-.69)*170)+110-layer*24
      const top=y-h
      g.fillStyle=tint
      g.fillRect(x,top,length,h)
      g.fillRect(x+.12*length,top-9,length*.52,14)
      if (rand()>.59) {
        line(g,x+length*.25,top,x+length*.25,top-42,tint,2)
        oval(g,x+length*.25,top-42,2,2,'#ff7fab')
      }
      const light=rain?['#adfbfc','#ffad85','#56ede3']:['#ff79be','#ffb594','#70ddff']
      const lit=light[Math.floor(rand()*3)]
      g.fillStyle='#090f323d'
      g.fillRect(x,top,length*.18,h)
      if (layer>0) {
        for(let v=top+6;v<y-5;v+=10) {
          const size=rand()>.85?length-9:4
          for(let u=x+6;u<x+length-6;u+=size+4) {
            if (rand()>.47) continue
            g.fillStyle=lit+(rand()>.8?'df':'69')
            g.fillRect(u,v,size,3)
          }
        }
        if (rand()>.58) {
          g.fillStyle=lit
          g.fillRect(x,top+1,length,2)
          glow(g,x+length/2,top,length,lit+'40',.32)
        }
      }
      x+=length+rand()*4
    }
  }
}

function tower(g,x,y,k) {
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  glow(g,0,-210,150,'#ff267678',1.62)
  for (const d of [-1,1]) {
    poly(g,[0,-375,8*d,-310,26*d,-143,76*d,0,50*d,0,14*d,-130], '#e43558')
    for(let i=0;i<14;i++) {
      const t=i/14,u=t*t*55+4
      line(g,-u*d,-322+23*i,u*d,-299+i*23,i%4===0?'#fff2d4':'#fb6561',2)
      line(g,-u*d,-322+23*i,u*d,-322+i*23,'#ffad74',2)
    }
    line(g,d*6,-320,d*22,-155,'#fff9b7',4)
    line(g,d*22,-155,d*67,-2,'#ff9260',5)
  }
  line(g,0,-422,0,-311,'#ff805e',5)
  for (const [v,len] of [[-315,30],[-211,53],[-153,78]]) {
    g.fillStyle='#2a1b4a'
    g.fillRect(-len/2,v,len,13)
    line(g,-len/2,v,len/2,v,'#ff7694',4)
    line(g,-len/2,v+9,len/2,v+9,'#ffdda0',3)
  }
  for(let i=0;i<5;i++)line(g,0,-412+i*21,0,-402+i*21,'#fffcca',4)
  glow(g,0,-422,25,'#ff2f60')
  oval(g,0,-422,3,3,'white')
  g.restore()
}

function roof(g,w,y,rand) {
  g.fillStyle=gradient(g,y,1000,[[0,'#503063'],[.16,'#38205b'],[1,'#0d1033']])
  g.fillRect(0,y,w,1000-y)
  for(let i=-12;i<=12;i++) {
    line(g,w/2+i*105,y,w/2+i*255,1000,'#070d29',3)
    line(g,w/2+i*105+2,y,w/2+i*255+3,1000,'#7c64b566',2)
  }
  glow(g,w*.69,y,w*.29,'#ff399362',2)
  glow(g,w*.19,y,w*.21,'#1eddfa61',2)
  for(let v=y;v<1000;v+=25+(v-y)*.38) {
    line(g,0,v,w,v,'#130b2b',5)
    line(g,0,v+2,w,v+2,'#c593ea6c',1.8)
  }
  for(let i=0;i<160;i++) {
    const x=rand()*w, v=y+rand()*355
    line(g,x,v,x+rand()*150,v,'#ffbfff1e',1)
  }
  for(let x=0;x<w;x+=123) {
    poly(g,[x,y-84,x+124,y-84,x+124,y,x,y],'#4973b736')
    g.fillStyle='#130e2b'
    g.fillRect(x,y-89,8,90)
  }
  for(const v of [y-88,y-9]) {
    line(g,0,v,w,v,'#150f31',16)
    line(g,0,v-4,w,v-4,'#ff4f9a',3)
    line(g,0,v+5,w,v+5,'#0aaec2',2)
  }
  line(g,0,y+17,w,y+17,'#f3539c',4)
}

function shop(g,x,y,flip,scale,text) {
  g.save()
  g.translate(x,y)
  g.scale(scale*flip,scale)
  g.fillStyle='#11192c'
  g.fillRect(-480,-640,480,647)
  g.fillStyle='#253956'
  g.fillRect(-336,-590,332,204)
  for(let j=1;j<6;j++) {
    g.fillStyle=j%2?'#5088a8':'#e5a47c'
    g.fillRect(-j*70,-510,41,81)
  }
  g.fillStyle=gradient(g,-275,0,[[0,'#ea5848'],[.6,'#ffc680'],[1,'#923651']])
  g.fillRect(-430,-244,415,215)
  for(let j=1;j<=9;j++)line(g,-44*j,-250,-44*j,-20,'#2b1a35',7)
  line(g,-426,-168,-19,-168,'#2b1a35',9)
  poly(g,[-456,-341,-3,-341,35,-252,-411,-252],'#492346')
  for (let u=-462;u<6;u+=41)poly(g,[u,-341,u+21,-341,u+56,-252,u+34,-252],'#992d4d')
  line(g,-446,-252,35,-252,'#ff9969',7)
  g.fillStyle='#15213a'
  g.fillRect(-3,-504,77,221)
  g.strokeStyle='#83fff0'
  g.lineWidth=5
  g.strokeRect(1,-500,69,213)
  glow(g,34,-399,112,'#44fcff72',1.23)
  g.translate(35,-479)
  g.scale(flip,1)
  g.font='italic 900 39px sans-serif'
  g.fillStyle='#d0fffd'
  g.textAlign='center'
  for(let i=0;i<text.length;i++)g.fillText(text[i],0,33+i*43)
  g.restore()
}

function street(g,w,y,rand) {
  g.fillStyle=gradient(g,y,1000,[[0,'#335a79'],[.53,'#202850'],[1,'#13162d']])
  g.fillRect(0,y,w,1000-y)
  const colors=['#fc9578','#fd7545','#ff73af','#2ae1d3','#709dff']
  for(let i=0;i<25;i++) {
    const c=colors[Math.floor(rand()*5)]
    const x=rand()*w
    glow(g,x,y+100,rand()*77+15,c+'7e',7)
    for(let j=0;j<70;j++) {
      const u=x+(rand()-.5)*81,v=y+rand()**1.55*510
      line(g,u,v,u+rand()*47,v,c+'7d',1+rand()*2)
    }
  }
  for (const flip of [-1,1]) {
    const center=w*.57
    const point=(u,v)=>center+flip*u*(1+(v-y)/255)
    for (let i=0;i<=7;i++) {
      const a=y+12+i*36+i*i*5
      const b=a+21+i*4
      poly(g,[point(119,a),a,point(130,a),a,point(130,b),b,point(119,b),b],'#eae8e49f')
    }
    const x=flip<0?w*.235:w*.903
    shop(g,x,y+36,-flip,Math.min(1,w/1300),'PING')
  }
  g.strokeStyle='#100e25'
  g.lineWidth=4
  g.beginPath()
  g.moveTo(0,23)
  g.quadraticCurveTo(w*.6,269,w,8)
  g.stroke()
  for(let i=1;i<14;i++){
    const t=i/14,x=w*(1.2*t-.2*t*t),v=23+492*t-507*t*t
    line(g,x,v,x,v+17,'#101533',4)
    glow(g,x,v+31,60,'#f6563599')
    oval(g,x,v+31,13,19,'#ff6644')
    oval(g,x,v+31,9,17,'#ffb762')
    for(let j=0;j<5;j++)line(g,x-11,v+19+j*6,x+11,v+19+j*6,'#af343673',1)
  }
}

export function city(g,w,rain,rand) {
  g.fillStyle=gradient(g,0,524,rain?
    [[0,'#131639'],[.6,'#476487'],[1,'#62d9ce']]:
    [[0,'#130d46'],[.48,'#682579'],[.8,'#ef5798'],[1,'#ff9a82']])
  g.fillRect(0,0,w,1000)
  if (!rain) {
    for(let i=0;i<210;i++) oval(g,rand()*w,rand()*293,rand()*1.7,.95,'#fff7ecab')
    oval(g,w*.577,163,64,64,'#ffddca')
    glow(g,w*.577,163,158,'#ffe4c67c')
    for(let i=0;i<15;i++){
      const y=135+rand()*164
      line(g,w*.48+rand()*90,y,w*.65,y,'#de458d49',rand()*7)
    }
  }
  skyline(g,w,520,rand,rain)
  if (rain) street(g,w,519,rand)
  else {
    tower(g,.73*w,481,Math.min(1,w/837))
    roof(g,w,541,rand)
  }
}
