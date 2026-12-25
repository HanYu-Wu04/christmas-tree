import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeSky } from './sky'
import { random } from './random'
import { makeTree, startY } from './tree'
import { makeGallery } from './gallery'

const TAU=Math.PI*2
const fit=(a,b,speed,dt)=>T.MathUtils.damp(a,b,speed,dt)

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky=sky
    this.scene=scene
    this.camera=camera
    this.needsSwap=false
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen?null:readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene,this.sky.camera)
    renderer.clearDepth()
    renderer.render(this.scene,this.camera)
  }
}

function ground() {
  const group=new T.Group()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const gradient=ctx.createRadialGradient(128,128,10,128,128,128)
  gradient.addColorStop(0,'rgba(255,172,85,.49)')
  gradient.addColorStop(.22,'rgba(219,140,75,.36)')
  gradient.addColorStop(.49,'rgba(144,103,78,.28)')
  gradient.addColorStop(.73,'rgba(114,103,92,.1)')
  gradient.addColorStop(1,'rgba(20,20,20,0)')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,256,256)
  const rng=random(1818)
  for(let i=0;i<4300;i++){
    const a=rng()*TAU,r=Math.sqrt(rng())*124,s=.2+rng()*1.75
    ctx.fillStyle=i%5?'rgba(255,224,163,'+((1-r/124)*.29)+')':'rgba(10,25,46,'+((1-r/124)*.24)+')'
    ctx.fillRect(128+Math.cos(a)*r,128+Math.sin(a)*r,s,s*.83)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const glowMaterial=new T.MeshBasicMaterial({map,transparent:true,opacity:1,depthWrite:false,toneMapped:false})
  const glow=new T.Mesh(new T.PlaneGeometry(26,22),glowMaterial)
  glow.rotation.x=-Math.PI/2
  glow.position.y=startY-.42
  glow.renderOrder=-4
  group.add(glow)
  const ringMaterial=new T.MeshBasicMaterial({color:'#ebb278',transparent:true,opacity:.22,depthWrite:false,toneMapped:false,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(6.51,6.55,128),ringMaterial)
  ring.rotation.x=-Math.PI/2
  ring.position.y=startY-.405
  ring.renderOrder=-3
  group.add(ring)
  return { group,glowMaterial,ring,ringMaterial }
}

const snowVertex=`
  uniform float time; uniform float pixels; uniform float reveal;
  attribute float seed; attribute float size;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    p.y=mod(p.y-time*(.36+seed*.77)+32.,28.)-10.;
    p.x+=sin(time*.5+seed*37.+p.y*.32)*(.38+seed*.5);
    p.z+=cos(time*.39+seed*41.)*.53;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vAlpha=smoothstep(3.,11.,-mv.z)*(.24+seed*.61)*smoothstep(-9.5,-6.,p.y)*reveal;
    gl_PointSize=clamp(size*pixels*38./max(2.,-mv.z),1.,12.);
    gl_Position=projectionMatrix*mv;
  }
`
const snowFragment=`
  varying float vAlpha;
  void main(){
    float r=length(gl_PointCoord-.5);
    float a=(1.-smoothstep(.07,.48,r))*vAlpha;
    if(a<.018)discard;
    gl_FragColor=vec4(.63,.81,1.,a);
    #include <colorspace_fragment>
  }
`

function snowfall(lite) {
  const rng=random(4817), points=[], sizes=[], seeds=[]
  for(let i=0;i<(lite?400:1400);i++){
    const angle=rng()*TAU,r=Math.sqrt(rng())*30
    points.push(Math.cos(angle)*r,rng()*28,Math.sin(angle)*r)
    sizes.push(.85+Math.pow(rng(),4)*4.3)
    seeds.push(rng())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
  geo.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const snow=new T.Points(geo,new T.ShaderMaterial({ uniforms:{time:{value:0},pixels:{value:1},reveal:{value:1}},
    vertexShader:snowVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false,toneMapped:false }))
  snow.frustumCulled=false
  return snow
}

export function createWorld(element, options) {
  const { lite, config, hand, audio, onStatus, onGalleryAutoEnd, onGiftClick, onRevealSettled, onRevealComplete }=options
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer=new T.WebGLRenderer({alpha:false,antialias:lite,powerPreference:'high-performance', preserveDrawingBuffer:false})
  renderer.autoClear=false
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  renderer.domElement.setAttribute('role','img')
  renderer.domElement.setAttribute('aria-label','极光与星雪中的三维圣诞树，拖动旋转，滚动缩放')
  element.append(renderer.domElement)
  const scene=new T.Scene()
  scene.fog=new T.Fog('#142b3b',37,72)
  const camera=new T.PerspectiveCamera(40,1,.3,150)
  let initialPosition=false, viewportW=1, viewportH=1, offsetTargetX=0, offsetTargetY=0
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableDamping=!reduce
  controls.dampingFactor=.085
  controls.minDistance=8
  controls.maxDistance=45
  controls.minPolarAngle=.55
  controls.maxPolarAngle=Math.PI*.55
  controls.target.set(0,.74,0)
  const restPosition=new T.Vector3(0,3.45,29.5)
  const restTarget=new T.Vector3(0,.74,0)
  const cinematicPos=new T.Vector3()
  const cinematicTarget=new T.Vector3()
  let positionCurve=null, targetCurve=null
  function buildCurves(ratio) {
    const narrow = ratio < 1 ? T.MathUtils.clamp(1 / Math.max(.48, ratio) * .72, 1, 1.55) : 1
    positionCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, 1.75, 10.6 * narrow),
      new T.Vector3(0.4, 1.35, 9.8 * narrow),
      new T.Vector3(-6.8, -1.65, 14.5 * narrow),
      new T.Vector3(8.6, 0.85, 16.5 * narrow),
      new T.Vector3(3.2, 5.9, 15.2 * narrow),
      new T.Vector3(-4.0, 6.2, 16.8 * narrow),
      restPosition.clone(),
    ], false, 'centripetal', 0.5)
    targetCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, 1.35, 0),
      new T.Vector3(0, 1.0, 0),
      new T.Vector3(0, -2.5, 0),
      new T.Vector3(0, -0.15, 0),
      new T.Vector3(0, 3.8, 0),
      new T.Vector3(0, 5.3, 0),
      restTarget.clone(),
    ], false, 'centripetal', 0.5)
  }
  buildCurves(16 / 9)
  const sky=makeSky(lite)
  const tree=makeTree(lite,config)
  const gallery=makeGallery(reduce,renderer,onGalleryAutoEnd)
  tree.root.add(gallery.root)
  const snow=snowfall(lite)
  const field=ground()
  scene.add(tree.root,snow,field.group)
  scene.add(new T.HemisphereLight('#b0e2f4','#323b36',1.23))
  const cool=new T.DirectionalLight('#a0dfff',1.92)
  cool.position.set(-8,6,-6)
  const warm=new T.DirectionalLight('#ffe1a6',1.90)
  warm.position.set(6,5,9)
  const rim=new T.DirectionalLight('#69cba3',.77)
  rim.position.set(-6,3,7)
  scene.add(cool,warm,rim)
  const generator=new T.PMREMGenerator(renderer)
  const studio=new RoomEnvironment()
  const environment=generator.fromScene(studio,.032)
  scene.environment=environment.texture
  scene.environmentIntensity=.39
  studio.dispose()
  generator.dispose()
  const worldPass=new WorldPass(sky,scene,camera)
  const composer=lite?null:new EffectComposer(renderer)
  const bloom=lite?null:new UnrealBloomPass(new T.Vector2(1,1),.31,.49,.59)
  const output=lite?null:new OutputPass()
  if(composer) {
    composer.addPass(worldPass)
    composer.addPass(bloom)
    composer.addPass(output)
  }
  let mode='tree', forcedBurst=false, revealActive=false, revealSettled=false, cinematicDone=false, frameId=0, prev=null, time=0, revealTime=0, spread=0, floating=0, level=0, pixels=1, burstWidth=1, status='', disposed=false
  const mouse={x:0,y:0,active:false,pinch:false}
  const giftRay=new T.Raycaster()
  const giftHits=[]
  let activePointer=null, pointerStart=null, pointerStartedOnPhoto=false
  const surface=renderer.domElement
  function coordinates(event) {
    const rect=surface.getBoundingClientRect()
    if(!rect.width || !rect.height)return
    mouse.x=(event.clientX-rect.left)/rect.width*2-1
    mouse.y=1-(event.clientY-rect.top)/rect.height*2
    mouse.active=event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom
  }
  function giftAt(x,y) {
    tree.root.updateWorldMatrix(true,true)
    giftRay.setFromCamera(new T.Vector2(x,y),camera)
    giftHits.length=0
    giftRay.intersectObjects(tree.giftTargets,false,giftHits)
    return giftHits.length>0
  }
  const down=event=>{
    if(event.button!==0 || activePointer!==null || (revealActive&&!cinematicDone))return
    activePointer=event.pointerId
    pointerStart={x:event.clientX,y:event.clientY}
    coordinates(event)
    if(event.pointerType==='touch' && gallery.tap(camera,mouse.x,mouse.y)) {
      pointerStartedOnPhoto=true
      mouse.active=false
      return
    }
    pointerStartedOnPhoto=gallery.contains(camera,mouse.x,mouse.y)
    mouse.pinch=true
  }
  const up=event=>{
    if(event.pointerId!==activePointer)return
    coordinates(event)
    const moved=pointerStart?Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y):Infinity
    if(moved<8 && !pointerStartedOnPhoto) {
      if(giftAt(mouse.x,mouse.y))onGiftClick?.()
    }
    activePointer=null
    pointerStart=null
    pointerStartedOnPhoto=false
    mouse.pinch=false
    if(event.pointerType==='touch' || event.type==='pointercancel')mouse.active=false
  }
  const leave=()=>{ mouse.active=false }
  const blur=()=>{ activePointer=null;pointerStart=null;pointerStartedOnPhoto=false;mouse.active=false;mouse.pinch=false }
  surface.addEventListener('pointermove',coordinates)
  surface.addEventListener('pointerleave',leave)
  surface.addEventListener('pointerdown',down)
  window.addEventListener('pointerup',up)
  window.addEventListener('pointercancel',up)
  window.addEventListener('blur',blur)
  function resize() {
    const w=element.clientWidth,h=element.clientHeight
    if(!w||!h)return
    viewportW=w; viewportH=h
    const mobile=w<760, ratio=w/h
    burstWidth=T.MathUtils.clamp(ratio*.81,.43,1)
    pixels=Math.min(lite?1:1.45,window.devicePixelRatio||1)
    renderer.setPixelRatio(pixels)
    renderer.setSize(w,h,false)
    if(composer){composer.setPixelRatio(pixels);composer.setSize(w,h)}
    sky.resize(w,h)
    camera.aspect=ratio
    scene.fog.near=mobile?45:37
    restPosition.set(0,3.45,mobile?Math.min(44,Math.max(40,19.7/ratio)):29.5)
    offsetTargetX=mobile?0:-w*.083
    offsetTargetY=mobile?h*.095:-h*.005
    buildCurves(ratio)
    if(!initialPosition || !revealActive) {
      camera.position.copy(revealActive?restPosition:positionCurve.getPointAt(0))
      camera.lookAt(revealActive?restTarget:targetCurve.getPointAt(0))
      initialPosition=true
    }
    const offsetMix = cinematicDone || !revealActive ? 1 : T.MathUtils.smoothstep(T.MathUtils.clamp((revealTime-0.1)/8.8,0,1), .76, 1)
    camera.setViewOffset(w,h,offsetTargetX*offsetMix,offsetTargetY*offsetMix,w,h)
    camera.updateProjectionMatrix()
    controls.update()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(element)
  resize()

  function finishReveal() {
    cinematicDone=true
    if(!revealSettled){revealSettled=true;onRevealSettled?.()}
    onRevealComplete?.()
    controls.enabled=true
    controls.target.copy(restTarget)
    camera.position.copy(restPosition)
    camera.fov=40
    camera.setViewOffset(viewportW,viewportH,offsetTargetX,offsetTargetY,viewportW,viewportH)
    camera.updateProjectionMatrix()
    camera.lookAt(controls.target)
    controls.update()
    renderer.toneMappingExposure=1.12
    if(bloom)bloom.strength=.31
  }

  function cinematicCamera(progress) {
    // Smooth continuous spline progress: slight ease-in at start and graceful glide-out to landing
    const u = T.MathUtils.clamp(progress * 0.88 + T.MathUtils.smoothstep(progress, 0, 1) * 0.12, 0, 1)
    positionCurve.getPointAt(u, cinematicPos)
    targetCurve.getPointAt(u, cinematicTarget)
    // Gentle organic handheld Steadicam breathing that settles to zero at landing
    const breathe = (1 - T.MathUtils.smoothstep(progress, .75, 1)) * .16
    cinematicPos.x += Math.sin(time * 0.95) * breathe
    cinematicPos.y += Math.sin(time * 0.72 + 0.8) * breathe * 0.7
    camera.position.copy(cinematicPos)
    // Dynamic cinema FOV: intimate lens during close-up & ascent, opening gracefully to 40° wide shot
    camera.fov = T.MathUtils.lerp(35, 40, T.MathUtils.smoothstep(progress, .72, 1)) - Math.sin(T.MathUtils.smoothstep(progress, .1, .75) * Math.PI) * 1.4
    // Blend camera view offset seamlessly from centered reveal into resting hero-text offset
    const offsetMix = T.MathUtils.smoothstep(progress, .76, 1)
    camera.setViewOffset(viewportW, viewportH, offsetTargetX * offsetMix, offsetTargetY * offsetMix, viewportW, viewportH)
    camera.updateProjectionMatrix()
    camera.lookAt(cinematicTarget)
    // Subtle exposure & bloom swells synced to magical beats (snowflake burst, garland ignition, star crown)
    const snowBurst = Math.exp(-Math.pow((progress - .16) / .055, 2))
    const crownBurst = Math.exp(-Math.pow((progress - .76) / .065, 2))
    const ribbonGlow = Math.sin(T.MathUtils.clamp((progress - .18) / .56, 0, 1) * Math.PI)
    renderer.toneMappingExposure = T.MathUtils.lerp(1.02, 1.12, T.MathUtils.smoothstep(progress, 0, .45)) + crownBurst * .03
    if(bloom) {
      bloom.strength = .31 + snowBurst * .07 + ribbonGlow * .04 + crownBurst * .15
    }
    if(progress >= .81 && !revealSettled) {
      revealSettled = true
      onRevealSettled?.()
    }
    if(progress >= .999 && !cinematicDone) {
      finishReveal()
    }
  }

  function tick(now) {
    if(disposed)return
    frameId=requestAnimationFrame(tick)
    const dt=prev===null?1/60:Math.min(.14,Math.max(0,(now-prev)/1000))
    prev=now
    if(!reduce)time+=dt
    if(revealActive && !cinematicDone)revealTime+=dt
    const reveal=reduce||cinematicDone?1:revealActive?T.MathUtils.clamp(revealTime/8.8,0,1):0
    if(revealActive&&!reduce&&!cinematicDone)cinematicCamera(reveal)
    else controls.update()
    const current=hand.current
    const control=current.present && !mouse.pinch
      ? {x:current.x*2-1,y:1-current.y*2,active:current.gesture!=='fist',pinch:current.gesture==='pinch',hand:true}
      : mouse
    const handBurst=current.present && (current.gesture==='pinch'||current.gesture==='open')
    const burst=forcedBurst || mouse.pinch || handBurst
    spread=fit(spread,burst?1:0,burst?7.6:5.9,dt)
    if(burst && spread>.999)spread=1
    if(!burst && spread<.0007)spread=0
    floating=fit(floating,mode==='float'?1:0,2.8,dt)
    level=fit(level,audio.current,6,dt)
    tree.frame({time,dt,spread,burstWidth,floating,audio:level,pixels,reduce,reveal})
    snow.material.uniforms.time.value=time
    snow.material.uniforms.pixels.value=pixels
    snow.material.uniforms.reveal.value=reveal>=.99?1:T.MathUtils.smoothstep(reveal,.04,.38)
    sky.uniforms.time.value=time
    const groundReveal=reveal>=.99?1:T.MathUtils.smoothstep(reveal,.12,.40)
    field.glowMaterial.opacity=groundReveal
    field.ringMaterial.opacity=groundReveal*(.18+Math.sin(time*.8)*.045)
    field.ring.scale.setScalar(.25+.75*groundReveal)
    const hovered=gallery.frame(camera,control,time,dt,tree.root.rotation.y)
    const galleryReveal=reveal>=.99?1:T.MathUtils.smoothstep(reveal,.72,.92)
    gallery.root.visible=galleryReveal>.01
    gallery.root.scale.setScalar(.86+.14*galleryReveal)
    const giftHovered=!hovered && mouse.active && !mouse.pinch && giftAt(mouse.x,mouse.y)
    const next=burst?'burst':hovered?'hover':'idle'
    if(next!==status){status=next;onStatus(next)}
    surface.style.cursor=burst?'grabbing':hovered||giftHovered?'pointer':'grab'
    if(composer)composer.render(dt)
    else {worldPass.renderToScreen=true;worldPass.render(renderer,null,null)}
  }
  frameId=requestAnimationFrame(tick)
  return {
    config: tree.update,
    photos: gallery.update,
    setGalleryAuto: gallery.setAuto,
    galleryNext: gallery.next,
    galleryPrevious: gallery.previous,
    stopGallery: gallery.stopAuto,
    startReveal(){
      if(revealActive)return
      revealActive=true
      revealTime=0
      if(reduce){finishReveal();return}
      controls.enabled=false
      camera.position.copy(positionCurve.getPointAt(0))
      camera.setViewOffset(viewportW,viewportH,0,0,viewportW,viewportH)
      camera.lookAt(targetCurve.getPointAt(0))
      camera.updateProjectionMatrix()
    },
    skipReveal(){
      if(!revealActive || cinematicDone)return
      revealTime=8.8
      finishReveal()
    },
    setBurst(next){ forcedBurst=next },
    setMode(next){ mode=next },
    dispose(){
      disposed=true
      cancelAnimationFrame(frameId)
      observer.disconnect()
      controls.dispose()
      surface.removeEventListener('pointermove',coordinates)
      surface.removeEventListener('pointerleave',leave)
      surface.removeEventListener('pointerdown',down)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointercancel',up)
      window.removeEventListener('blur',blur)
      gallery.dispose()
      sky.dispose()
      environment.dispose()
      scene.traverse(object=>{
        object.geometry?.dispose()
        object.material?.map?.dispose()
        object.material?.dispose()
      })
      bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
