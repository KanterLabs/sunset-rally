import * as THREE from 'three'

// Orthographic view and rotating symmetry let every frame reuse these three
// renders. The rink and live effects also work without a WebGL context.
export function makePieces() {
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if (!context) return []
  const render=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true})
  render.setSize(256,256,false)
  const camera=new THREE.OrthographicCamera(-1.22,1.22,1.22,-1.22,.1,100)
  camera.position.set(0,8,1.62);camera.lookAt(0,.2,0)
  const scene=new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xeef1ff,0x493aa9,1.1))
  for(const [x,y,z,c,intensity] of [[-4,6,-3,0xf4ffff,2.35],[4,2,2,0xbaa8ff,1.45],[1,1,-4,0xffffff,1.86]]) {
    const light=new THREE.DirectionalLight(c,intensity)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const pieces=[]
  for(let i=0;i<3;i++){
    const puck=i===2
    const main=[0x0095df,0xea1049,0xde5800][i],rim=[0x86faff,0xff7f9f,0xffda54][i]
    const models=[]
    const lathe=(profile,color,glow=0)=>{
      const shape=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),80)
      const mat=new THREE.MeshPhongMaterial({color,specular:0xbecaff,shininess:45,emissive:glow})
      const mesh=new THREE.Mesh(shape,mat)
      models.push(mesh);scene.add(mesh)
    }
    lathe([[.89,0],[1,.036],[1,.17],[.985,.23],[.92,.29],[.84,.3],[.76,.24],[0,.24]],main)
    lathe([[1,.055],[1.014,.083],[1.01,.14],[1,.16]],rim,rim)
    lathe([[.945,.28],[.91,.32],[.87,.32],[.83,.298]],rim,rim)
    lathe([[.76,.25],[.72,.27],[.68,.28],[.62,.27],[.5,.27],[0,.25]],0x0c1035)
    if(puck) {
      lathe([[.695,.305],[.68,.309],[.64,.309],[.615,.294]],rim,main)
    }else{
      lathe([[.68,.26],[.62,.33],[.48,.38],[.394,.55],[.405,.73],[.446,.87],[.45,.97],
        [.406,1.075],[.34,1.124],[.272,1.15],[0,1.165]],main)
      lathe([[.452,.88],[.458,.936],[.45,.965]],rim,main)
    }
    render.render(scene,camera)
    const frame=document.createElement('canvas')
    frame.width=frame.height=256
    frame.getContext('2d').drawImage(canvas,0,0)
    pieces.push(frame)
    for (const mesh of models) {
      scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()
    }
  }
  render.dispose()
  render.forceContextLoss()
  return pieces
}
