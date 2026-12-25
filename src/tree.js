import * as T from 'three'
import { random } from './random'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2
const startY = -5.5
const height = 13.1
const radius = 5.15
const color = value => new T.Color(value)
const dummy = new T.Object3D()
const up = new T.Vector3(0, 1, 0)

function widthAt(t) { return radius * Math.pow(Math.max(0, 1-t), .82) * (.85+.15*Math.min(1,t*10)) }

function burstTarget(rng) {
  const yaw=rng()*TAU
  const vertical=rng()*2-1
  const reach=Math.pow(rng(),.36)
  const horizontal=Math.sqrt(1-vertical*vertical)*reach
  return new T.Vector3(Math.cos(yaw)*horizontal*22,1.5+vertical*reach*12.9,Math.sin(yaw)*horizontal*13)
}

function treeMaterialShader(material, dissolve, revealFront, options = {}) {
  const { edgeColor = [0.68, 1.0, 0.88], edgeWidth = 0.72, glowStrength = 1.15, swayReveal = false } = options
  material.onBeforeCompile = shader => {
    shader.uniforms.treeDissolve = dissolve
    shader.uniforms.treeRevealY = revealFront
    shader.uniforms.treeEdgeWidth = { value: edgeWidth }
    shader.uniforms.treeEdgeColor = { value: new T.Color(...edgeColor) }
    shader.uniforms.treeGlowStrength = { value: glowStrength }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float treeRevealY;
        varying vec3 vSprigPosition;
        varying vec3 vTreeWorldPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSprigPosition = position;
        vec4 treeWp = modelMatrix * vec4(transformed, 1.0);
        ${swayReveal ? `
        float revealGap = clamp((treeWp.y - (treeRevealY - 1.2)) / 2.2, 0.0, 1.0);
        transformed *= mix(1.0, 0.94, revealGap * 0.6);
        ` : ''}
        vTreeWorldPos = treeWp.xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float treeDissolve;
        uniform float treeRevealY;
        uniform float treeEdgeWidth;
        uniform vec3 treeEdgeColor;
        uniform float treeGlowStrength;
        varying vec3 vSprigPosition;
        varying vec3 vTreeWorldPos;
        float treeNoise(vec3 p) {
          return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float revealJitter = 0.0;
        if (treeRevealY < 11.5) {
          float n = treeNoise(floor(vTreeWorldPos * 3.8)) * 0.48 + sin(vTreeWorldPos.x * 2.7 + vTreeWorldPos.z * 2.3) * 0.22;
          revealJitter = n;
          if (vTreeWorldPos.y > treeRevealY + n) discard;
        }
        if (treeDissolve > 0.0) {
          float threshold = treeNoise(floor(vSprigPosition * 8.0));
          if (threshold < treeDissolve) discard;
        }
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (treeRevealY < 11.5) {
          float distToFront = (treeRevealY + revealJitter) - vTreeWorldPos.y;
          float rim = exp(-max(0.0, distToFront) * (1.0 / max(0.08, treeEdgeWidth)));
          float edgeMask = smoothstep(-0.05, 0.14, distToFront);
          totalEmissiveRadiance += treeEdgeColor * rim * edgeMask * treeGlowStrength;
        }
      `)
  }
  material.customProgramCacheKey = () => `tree-reveal-${glowStrength}-${edgeWidth}-${swayReveal ? 1 : 0}`
}
function needleGeometry(lite) {
  const rng = random(5479)
  const vertices=[], colors=[], wood=[]
  const shades=['#10382d','#204e38','#235641','#142f28','#2b614b','#19503b','#3e715c'].map(color)
  const frosts=['#5d8473','#809d8c','#bacfbf'].map(color)
  const tip = new T.Vector3(), branch = new T.Vector3()
  const stock = new T.CylinderGeometry(.61,1,1,5,1).toNonIndexed()
  const branches = lite ? 17 : 23
  for(let tier=0; tier<branches; tier++) {
    const level=.055+tier/(branches-1)*.917
    const spokes=Math.round(17-level*9)
    for(let j=0; j<spokes; j++) {
      const theta=(j/spokes)*TAU+tier*.83+(rng()-.5)*.30
      const length=widthAt(level)*(.76+.30*rng())
      const y=startY+height*level+(rng()-.5)*.34
      const x=Math.cos(theta), z=Math.sin(theta)
      const lift=(rng()-.41)*.41+.17
      const curl=.54+length*.065
      const curve = new T.CubicBezierCurve3(
        new T.Vector3(x*.12,y,z*.12),
        new T.Vector3(x*length*.40,y-.36,z*length*.40),
        new T.Vector3(x*length*.76,y+lift-curl,z*length*.76),
        new T.Vector3(x*length,y+lift,z*length)
      )
      for(let k=0; k<4; k++) {
        const a=curve.getPoint(k/4), b=curve.getPoint((k+1)/4)
        branch.subVectors(b,a)
        dummy.position.copy(a).lerp(b,.5)
        dummy.quaternion.setFromUnitVectors(up,tip.copy(branch).normalize())
        const thickness=(.027+length*.011)*(1-k*.17)
        dummy.scale.set(thickness,branch.length(),thickness)
        dummy.updateMatrix()
        wood.push(stock.clone().applyMatrix4(dummy.matrix))
      }
      const sprigs=lite?18:35
      for(let k=0;k<sprigs;k++) {
        const u=.08+k/sprigs*.91
        const node=curve.getPoint(u)
        const angle=theta+(k%2?1:-1)*(.29+rng()*1.32)
        const alongX=Math.cos(angle), alongZ=Math.sin(angle)
        const sprigLength=(.10+length*.175)*Math.pow(1-u,.45)*(.64+.61*rng())
        const sprigRise=.14+rng()*.55
        const needles=lite?8:15
        const spruce=shades[Math.floor(rng()*shades.length)]
        const under=rng()<.22
        for(let n=0;n<needles;n++) {
          const v=(n+.4)/needles, spin=n*2.399963+(rng()-.5)*.78
          const xx=node.x+alongX*sprigLength*v
          const zz=node.z+alongZ*sprigLength*v
          const yy=node.y+sprigLength*v*sprigRise
          const slender=(.095+rng()*.17+length*.016)*(1-v*.55)
          const ox=Math.cos(spin)*Math.sin(angle), oz=-Math.cos(spin)*Math.cos(angle)
          const oy=Math.sin(spin)*.78+(under?-.17:.22)
          const blade=.012+rng()*.019
          const blX=Math.sin(angle)*blade, blZ=-Math.cos(angle)*blade
          vertices.push(xx-blX,yy-.007,zz-blZ,xx+blX,yy+.009,zz+blZ,
            xx+(ox+alongX*.40)*slender,yy+oy*slender,zz+(oz+alongZ*.40)*slender)
          const frost=oy>.31 && rng()<.15 && u>.49
          const shade=frost?frosts[Math.floor(rng()*frosts.length)]:spruce
          const value=.52+rng()*.48
          colors.push(spruce.r*.48,spruce.g*.48,spruce.b*.48,
            spruce.r*value,spruce.g*value,spruce.b*value,shade.r*1.15,shade.g*1.15,shade.b*1.15)
        }
      }
    }
  }
  stock.dispose()
  const needles=new T.BufferGeometry()
  needles.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  needles.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  needles.computeVertexNormals()
  const branchesGeo=mergeGeometries(wood)
  wood.forEach(g=>g.dispose())
  return { needles, branches: branchesGeo }
}

const pointVertex=`
  uniform float time;
  uniform float spread;
  uniform float floating;
  uniform float burstWidth;
  uniform float pixels;
  uniform float audio;
  uniform float garland;
  uniform float reveal;
  uniform float revealY;
  uniform float converge;
  attribute vec3 drift;
  attribute vec3 color;
  attribute float seed;
  attribute float size;
  attribute float kind;
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vAlpha;
  void main(){
    float s=seed*6.283185;
    vec3 home=position;
    float normY=clamp((home.y-(${startY.toFixed(2)}))/${height.toFixed(2)},0.,1.);
    float arriveMask=1.;
    float arriveFlare=0.;
    vec3 basePos=home;
    if(garland>.5){
      float d=revealY-home.y;
      arriveMask=smoothstep(-0.35,0.42,d);
      arriveFlare=exp(-max(0.,d)*1.8)*step(-0.25,d)*step(revealY,11.0);
    } else if(converge>0.001){
      float localP=clamp((reveal-(0.10+normY*0.44))/0.34,0.,1.);
      float ease=1.-pow(1.-localP,3.);
      float swirl=(1.-ease)*(2.3+seed*1.8);
      float cs=cos(swirl),sn=sin(swirl);
      vec2 rad=home.xz;
      float lift=(1.-ease)*(1.2+seed*2.2)*(0.45+normY);
      vec3 scattered=vec3(
        (rad.x*cs-rad.y*sn)*(1.18+(1.-ease)*0.75),
        home.y+lift,
        (rad.x*sn+rad.y*cs)*(1.18+(1.-ease)*0.75)
      );
      basePos=mix(scattered,home,ease);
      arriveMask=smoothstep(0.0,0.22,localP)*smoothstep(0.02,0.14,reveal);
      arriveFlare=exp(-pow((localP-0.78)*5.4,2.))*step(reveal,0.99);
    }
    vec3 target=home+drift;
    target.xz*=burstWidth;
    float expansion=mix(floating*.76,1.,spread);
    vec3 p=mix(basePos,target,expansion);
    p+=expansion*vec3(sin(time*.61+s)*.61,cos(time*.48+s)*.56,sin(time*.54+s)*.62);
    float wave=.5+.5*sin(time*(1.3+seed*3.)+s*4.);
    vBurst=smoothstep(0.06,.78,spread);
    float chase=pow(.5+.5*sin(home.y*1.58-time*1.85),3.);
    float sparkle=mix(.67+.68*pow(wave,2.),.93+.21*wave+.23*chase,garland);
    vColor=color*(sparkle+audio*.35+arriveFlare*(garland>.5?0.85:0.48))*(1.+1.38*vBurst);
    vKind=max(kind,arriveFlare*0.5);
    vAlpha=mix(arriveMask,1.,spread);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float sparkSize=size+arriveFlare*(garland>.5?4.2:2.0)+vBurst*(3.8+5.1*seed*seed);
    gl_PointSize=clamp(sparkSize*pixels*35./max(1.,-mv.z)*(1.+audio*.045),1.,94.);
    gl_Position=projectionMatrix*mv;
  }
`
const pointFragment=`
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vAlpha;
  uniform float reveal;
  void main(){
    if(vAlpha<.01)discard;
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    float core=exp(-r*r*mix(44.,16.,vBurst));
    float halo=exp(-r*r*mix(9.,6.4,vBurst))*(1.-smoothstep(.57,1.,r));
    float glint=exp(-abs(p.x)*36.-abs(p.y)*6.)+exp(-abs(p.y)*41.-abs(p.x)*6.);
    float brightness=halo*(.66+.17*vBurst)+core*.82+glint*vKind*.64;
    if(brightness<.015)discard;
    gl_FragColor=vec4(vColor+core*.67,brightness*reveal*vAlpha);
    #include <colorspace_fragment>
  }
`
export function makePoints(rows, garland=false, converge=false) {
  const geometry=new T.BufferGeometry()
  for(const [name,size] of [['position',3],['drift',3],['color',3],['seed',1],['size',1],['kind',1]]) {
    geometry.setAttribute(name,new T.Float32BufferAttribute(rows.flatMap(row=>row[name]),size))
  }
  const uniforms={
    time:{value:0}, spread:{value:0}, floating:{value:0}, burstWidth:{value:1},
    pixels:{value:1}, audio:{value:0}, garland:{value:garland?1:0},
    reveal:{value:1}, revealY:{value:20}, converge:{value:converge?1:0},
  }
  const material=new T.ShaderMaterial({uniforms,vertexShader:pointVertex,fragmentShader:pointFragment,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const points=new T.Points(geometry,material)
  points.frustumCulled=false
  return points
}

function particleRows(count, config) {
  const rng=random(4618)
  const burstRng=random(28749)
  const tints=[config.primary,config.accent,'#fff2d5','#a6defb'].map(color)
  return Array.from({length:count},()=>{
    const t=Math.pow(rng(),1.36)*.99
    const angle=rng()*TAU, r=widthAt(t)*(.55+rng()*.49)
    const y=startY+height*t+(rng()-.5)*.43
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r
    const p=rng(), bright=rng()
    const tint=tints[p<.62?0:p<.80?1:p<.92?2:3].clone().multiplyScalar(.14+bright*.58)
    const target=burstTarget(burstRng)
    return {
      position:[x,y,z],drift:[target.x-x,target.y-y,target.z-z],
      color:tint.toArray(), seed:rng(), size:.72+bright*bright*(bright>.978?11.4:4.5),kind:bright>.989?.62:0,
    }
  })
}

function curveLine(curve, radius, material, segments=96, sides=5) {
  return new T.Mesh(new T.TubeGeometry(curve,segments,radius,sides,false),material)
}

function garland(lite) {
  const group=new T.Group()
  const rng=random(36093)
  function location(t, braid=0) {
    const k=.088+.876*t
    const a=t*TAU*7.15
    const twist=t*TAU*35
    const r=widthAt(k)*1.025+.095+Math.cos(a*2+.8)*.07+Math.cos(twist)*braid
    const y=startY+height*k+Math.sin(a*2+.9)*.115+Math.sin(twist)*braid
    return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
  }
  const makeCurve=braid=>new T.CatmullRomCurve3(Array.from({length:420},(_,i)=>location(i/419,braid)))
  const curve=makeCurve(.034)
  const secondary=makeCurve(-.034)
  const gold=new T.MeshStandardMaterial({color:'#f3ad56',metalness:.64,roughness:.31,emissive:'#ffad48',emissiveIntensity:.79})
  const champagne=new T.MeshStandardMaterial({color:'#dbad72',metalness:.67,roughness:.34,emissive:'#ffd89e',emissiveIntensity:.40})
  const segments=lite?490:720
  group.add(curveLine(curve,.019,gold,segments,5),curveLine(secondary,.012,champagne,segments,5))
  const bulbs=[]
  const colors=['#ffc774','#ffdf9e','#fff0c6','#ff9295','#83ead7'].map(color)
  const count=lite?218:326
  for(let i=0;i<count;i++) {
    const progress=i/(count-1)
    const pos=(i%3===0?secondary:curve).getPointAt(progress)
    const accent=i%11===4 || i%11===8
    const glint=i%23===0
    const tint=colors[glint?2:accent?(i%2?3:4):i%3===0?1:0]
    bulbs.push({position:pos.toArray(),drift:[0,0,0],color:tint.clone().multiplyScalar(glint?1.78:1.39).toArray(),
      seed:rng(),size:glint?21:accent?11.6:8.1+rng()*3.8,kind:glint?.85:accent?.10:0})
  }
  const points=makePoints(bulbs,true)
  group.add(points)
  return { group, points, materials:[gold,champagne] }
}

function star() {
  const group=new T.Group()
  group.position.y=startY+height+.57
  const geom=new T.BufferGeometry()
  const vertices=[], colors=[]
  const rim=color('#ffb453').multiplyScalar(1.52), highlight=color('#fff0bf').multiplyScalar(2.8)
  const center=[0,0,.29], back=[0,0,-.29]
  const tips=Array.from({length:10},(_,i)=>{
    const a=Math.PI/2+i*TAU/10, r=i%2?.425:.985
    return [Math.cos(a)*r,Math.sin(a)*r,0]
  })
  for(let i=0;i<10;i++) {
    const a=tips[i], b=tips[(i+1)%10]
    vertices.push(...center,...a,...b,...back,...b,...a)
    const face=i%2?rim:highlight
    colors.push(...face.toArray(),...highlight.toArray(),...rim.toArray(),
      ...face.toArray(),...rim.toArray(),...highlight.toArray())
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.computeVertexNormals()
  const material=new T.MeshStandardMaterial({color:'#ffd48c',vertexColors:true,emissive:'#ff9d47',emissiveIntensity:.87,
    metalness:.45,roughness:.24,side:T.DoubleSide})
  const mesh=new T.Mesh(geom,material)
  const glow=makePoints([{position:[0,0,.05],drift:[0,0,0],color:color('#ffc77d').multiplyScalar(.86).toArray(),seed:.4,size:104,kind:.74}])
  const lamp=new T.PointLight('#ffc179',13,12,2)
  group.add(mesh,glow,lamp)
  return { group,mesh,glow,lamp,material }
}

function seedInstances(geometry, material, capacity) {
  const mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  return mesh
}

function place(mesh, i, x,y,z,sx,sy,sz, ax=0,ay=0,az=0) {
  dummy.position.set(x,y,z)
  dummy.rotation.set(ax,ay,az)
  dummy.scale.set(sx,sy,sz)
  dummy.updateMatrix()
  mesh.setMatrixAt(i,dummy.matrix)
}

function ornamentMotion(home, rng, lift) {
  const target=burstTarget(rng)
  target.y=Math.max(startY+.3,target.y)
  const axis=new T.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize()
  return {home,target,axis,spin:(.55+rng()*1.9)*(rng()<.5?-1:1),lift}
}

function popEase(t) {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const c1 = 1.9
  const c3 = c1 + 1
  const u = t - 1
  return 1 + c3 * u * u * u + c1 * u * u
}

function animateOrnaments(parts, motion, mode = 'ball') {
  const matrices=parts.map(([mesh,stride=1])=>({mesh,stride,home:mesh.instanceMatrix.array.slice()}))
  const transform=new T.Matrix4(), component=new T.Matrix4()
  const position=new T.Vector3(), translatedOrigin=new T.Vector3(), rotation=new T.Quaternion()
  const scaleVec=new T.Vector3()
  let lastSpread=0, lastWidth=1, lastCount=0, lastReveal=1
  return (count,spread,width,reveal=1)=>{
    if(spread===lastSpread && width===lastWidth && count===lastCount && reveal===lastReveal)return
    if(spread===0 && reveal>=.999) {
      if(lastSpread!==0 || lastReveal<.999)for(const {mesh,home} of matrices) {
        mesh.instanceMatrix.array.set(home)
        mesh.instanceMatrix.needsUpdate=true
      }
    } else if(spread===0 && reveal<.999) {
      for(let i=0;i<count;i++) {
        const {home,spin}=motion[i]
        let local=1, drop=0, twist=0
        if(mode==='box') {
          const delay=(home.x*0.03+home.z*0.03+0.12)*0.18
          local=T.MathUtils.clamp((reveal-(0.18+delay))/0.16,0,1)
          const p=popEase(local)
          drop=(1-Math.min(1,local*1.25))*-0.85
          scaleVec.setScalar(Math.max(0.0001,p))
        } else {
          const k=T.MathUtils.clamp((home.y-startY)/height,0,1)
          const trigger=0.22+k*0.44
          local=T.MathUtils.clamp((reveal-trigger)/0.12,0,1)
          const p=popEase(local)
          twist=(1-local)*spin*0.4
          scaleVec.setScalar(Math.max(0.0001,p))
        }
        rotation.setFromAxisAngle(up,twist)
        translatedOrigin.copy(home).multiply(scaleVec).applyQuaternion(rotation)
        position.set(home.x,home.y+drop,home.z).sub(translatedOrigin)
        transform.compose(position,rotation,scaleVec)
        for(const {mesh,stride,home:rest} of matrices) {
          for(let part=0;part<stride;part++) {
            const instance=i*stride+part
            component.fromArray(rest,instance*16).premultiply(transform)
            mesh.setMatrixAt(instance,component)
          }
        }
      }
      for(const {mesh} of matrices)mesh.instanceMatrix.needsUpdate=true
    } else {
      const rise=Math.sin(spread*Math.PI)
      for(let i=0;i<count;i++) {
        const {home,target,axis,spin,lift}=motion[i]
        position.set(
          T.MathUtils.lerp(home.x,target.x*width,spread),
          T.MathUtils.lerp(home.y,target.y,spread)+rise*lift,
          T.MathUtils.lerp(home.z,target.z*width,spread),
        )
        rotation.setFromAxisAngle(axis,spin*spread)
        translatedOrigin.copy(home).applyQuaternion(rotation)
        transform.makeRotationFromQuaternion(rotation).setPosition(position.sub(translatedOrigin))
        for(const {mesh,stride,home:rest} of matrices) {
          for(let part=0;part<stride;part++) {
            const instance=i*stride+part
            component.fromArray(rest,instance*16).premultiply(transform)
            mesh.setMatrixAt(instance,component)
          }
        }
      }
      for(const {mesh} of matrices)mesh.instanceMatrix.needsUpdate=true
    }
    lastSpread=spread
    lastWidth=width
    lastCount=count
    lastReveal=reveal
  }
}

function decorations(lite) {
  const rng=random(69917)
  const burstRng=random(86147)
  const boxes=new T.Group(), baubles=new T.Group()
  const ballMaterial=new T.MeshPhysicalMaterial({metalness:.74,roughness:.22,clearcoat:.8,clearcoatRoughness:.13,envMapIntensity:1.25})
  const metal=new T.MeshStandardMaterial({color:'#f7bb64',metalness:.79,roughness:.29,envMapIntensity:1.22})
  const wrap=new T.MeshStandardMaterial({roughness:.48,metalness:.37,envMapIntensity:.95})
  const ribbon=new T.MeshStandardMaterial({roughness:.34,metalness:.52,envMapIntensity:1.15})
  const caps=seedInstances(new T.CylinderGeometry(.49,.55,.38,9),metal,600)
  const balls=seedInstances(new T.SphereGeometry(1,lite?9:14,lite?7:10),ballMaterial,600)
  const bands=seedInstances(new T.TorusGeometry(1.005,.026,5,14),metal,600)
  const packageWrap=seedInstances(new T.BoxGeometry(1,1,1),wrap,600)
  const ribbonA=seedInstances(new T.BoxGeometry(1,1,1),ribbon,600)
  const ribbonB=seedInstances(new T.BoxGeometry(1,1,1),ribbon,600)
  const knots=seedInstances(new T.TorusGeometry(.26,.085,6,10),ribbon,1200)
  const hitMaterial=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false})
  const hitBoxes=seedInstances(new T.BoxGeometry(1,1,1),hitMaterial,600)
  const ballRows=[], boxRows=[], ballMotion=[], boxMotion=[]
  for(let i=0;i<600;i++) {
    const k=.112+Math.pow(rng(),1.14)*.79, a=rng()*TAU
    const r=widthAt(k)*(.86+rng()*.16), s=(i<30?.17:.08)+Math.pow(rng(),1.7)*(i<30?.20:.16)
    const [x,y,z]=[Math.cos(a)*r,startY+height*k,Math.sin(a)*r]
    place(balls,i,x,y,z,s,s*(.92+rng()*.15),s)
    place(caps,i,x,y+s*.97,z,s,s,s)
    place(bands,i,x,y,z,s,s,s,Math.PI*.5,0,rng()*.25)
    ballRows.push(rng())
    ballMotion.push(ornamentMotion(new T.Vector3(x,y,z),burstRng,.53))
    const crowd=i%9
    const angle=crowd*TAU/9+(rng()-.5)*(.45+(i%4)*.045)
    const dist=3.4+Math.pow(rng(),.73)*(2.75+(crowd%3)*.49)
    const bx=Math.cos(angle)*dist, bz=Math.sin(angle)*dist
    const size=i<26?.45+rng()*.72:.12+rng()*.36
    const tall=size*(.47+rng()*.62), by=startY-.41+tall*.5+(i%27===0 && i>12?.29:0)
    const rot=rng()*TAU
    place(packageWrap,i,bx,by,bz,size,tall,size,0,rot)
    place(ribbonA,i,bx,by,bz,size*.17,tall*1.017,size*1.014,0,rot)
    place(ribbonB,i,bx,by,bz,size*1.014,tall*1.019,size*.14,0,rot)
    const hitWidth=Math.max(.34,size*1.45), hitHeight=Math.max(.34,tall*1.5)
    place(hitBoxes,i,bx,by,bz,hitWidth,hitHeight,hitWidth,0,rot)
    for(let n=0;n<2;n++){
      const sgn=n?1:-1
      place(knots,i*2+n,bx+Math.cos(rot)*sgn*size*.13,by+tall*.57,
        bz-Math.sin(rot)*sgn*size*.13,size*.66,size*.44,size*.6,Math.PI*.44,0,sgn*.26)
    }
    boxRows.push(rng())
    boxMotion.push(ornamentMotion(new T.Vector3(bx,by,bz),burstRng,1.8))
  }
  boxes.add(packageWrap,ribbonA,ribbonB,knots,hitBoxes)
  baubles.add(balls,caps,bands)
  const animateBalls=animateOrnaments([[balls],[caps],[bands]],ballMotion,'ball')
  const animateBoxes=animateOrnaments([[packageWrap],[ribbonA],[ribbonB],[knots,2],[hitBoxes]],boxMotion,'box')
  function update(config) {
    const gold=color(config.bellColor), cranberry=color('#a22642'), ivory=color('#edf0d7'), glass=color('#387e84')
    const red=color(config.box1), green=color(config.box2), honey=color('#f6c979'), pearl=color('#e5eee0')
    for(let i=0;i<config.bells;i++){
      const k=ballRows[i]
      balls.setColorAt(i,k<.42?gold:k<.68?cranberry:k<.84?ivory:glass)
    }
    for(let i=0;i<config.boxes;i++){
      const k=boxRows[i], tint=k>.86?pearl:k>.49?green:red
      packageWrap.setColorAt(i,tint)
      ribbonA.setColorAt(i,k>.86?red:honey)
      ribbonB.setColorAt(i,k>.86?red:honey)
      knots.setColorAt(i*2,k>.86?red:honey)
      knots.setColorAt(i*2+1,k>.86?red:honey)
    }
    balls.count=caps.count=config.bells
    bands.count=config.bells
    packageWrap.count=ribbonA.count=ribbonB.count=config.boxes
    knots.count=config.boxes*2
    hitBoxes.count=config.boxes
    for(const mesh of [balls,packageWrap,ribbonA,ribbonB,knots]) if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  return { boxes, baubles, giftTargets:[hitBoxes], materials:[ballMaterial,metal,wrap,ribbon], update, frame(spread,width,reveal=1) {
    animateBalls(balls.count,spread,width,reveal)
    animateBoxes(packageWrap.count,spread,width,reveal)
  } }
}

export function ribbonHeadPosition(progress, target, phaseOffset = 0) {
  const k = Math.min(1, Math.max(0, progress))
  const angle = k * TAU * 6.5 + phaseOffset
  const r = widthAt(k * 0.96) * 1.07 + 0.16 * (1 - k * 0.6)
  const y = startY - 0.15 + (height + 0.72) * k
  return target.set(Math.cos(angle) * r, y, Math.sin(angle) * r)
}

function buildCrystalSnowflake() {
  const group = new T.Group()
  const verts = []
  const norms = []
  const colors = []
  const edgeVerts = []
  const icy = color('#7cdcd4')
  const prism = color('#3a8ca8')
  const warm = color('#d4a76a')

  function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, col) {
    verts.push(ax, ay, az, bx, by, bz, cx, cy, cz)
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    for (let i = 0; i < 3; i++) {
      norms.push(nx / len, ny / len, nz / len)
      colors.push(col.r, col.g, col.b)
    }
  }

  function addShard(x0, y0, angle, length, halfW, depth, tint) {
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const px = -dy, py = dx
    const mx = x0 + dx * length * 0.38, my = y0 + dy * length * 0.38
    const tx = x0 + dx * length, ty = y0 + dy * length
    const lx = mx + px * halfW, ly = my + py * halfW
    const rx = mx - px * halfW, ry = my - py * halfW
    const bx = x0 + dx * (length * 0.08), by = y0 + dy * (length * 0.08)
    // Front & back diamond facets
    pushTri(bx, by, depth * 0.35, lx, ly, 0, tx, ty, 0, tint)
    pushTri(bx, by, depth * 0.35, tx, ty, 0, rx, ry, 0, icy)
    pushTri(bx, by, -depth * 0.35, tx, ty, 0, lx, ly, 0, prism)
    pushTri(bx, by, -depth * 0.35, rx, ry, 0, tx, ty, 0, tint)
    edgeVerts.push(x0, y0, 0, tx, ty, 0)
  }

  for (let arm = 0; arm < 6; arm++) {
    const a = arm * TAU / 6
    addShard(0, 0, a, 1.52, 0.095, 0.14, icy)
    for (const [dist, len, w] of [[0.48, 0.34, 0.045], [0.84, 0.42, 0.052], [1.18, 0.28, 0.04]]) {
      const bx = Math.cos(a) * dist, by = Math.sin(a) * dist
      addShard(bx, by, a + 0.72, len, w, 0.09, dist > 0.7 ? warm : prism)
      addShard(bx, by, a - 0.72, len, w, 0.09, dist > 0.7 ? warm : prism)
    }
    const nextA = (arm + 1) * TAU / 6
    const r0 = 0.48
    edgeVerts.push(
      Math.cos(a) * r0, Math.sin(a) * r0, 0.02,
      Math.cos(nextA) * r0, Math.sin(nextA) * r0, 0.02,
      Math.cos(a) * r0, Math.sin(a) * r0, -0.02,
      Math.cos(nextA) * r0, Math.sin(nextA) * r0, -0.02,
    )
  }

  const crystalGeo = new T.BufferGeometry()
  crystalGeo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  crystalGeo.setAttribute('normal', new T.Float32BufferAttribute(norms, 3))
  crystalGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const crystalMat = new T.MeshPhysicalMaterial({
    vertexColors: true,
    color: '#c8f4f0',
    emissive: '#35a9a2',
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const crystalMesh = new T.Mesh(crystalGeo, crystalMat)

  const lineGeo = new T.BufferGeometry()
  lineGeo.setAttribute('position', new T.Float32BufferAttribute(edgeVerts, 3))
  const lineMat = new T.LineBasicMaterial({
    color: '#b8fff3',
    transparent: true,
    opacity: 0.62,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const lines = new T.LineSegments(lineGeo, lineMat)

  const halo = makePoints([
    { position: [0, 0, -0.08], drift: [0, 0, 0], color: color('#7ef0e6').multiplyScalar(0.58).toArray(), seed: 0.35, size: 78, kind: 0.6 },
    { position: [0, 0, -0.12], drift: [0, 0, 0], color: color('#f5c982').multiplyScalar(0.4).toArray(), seed: 0.72, size: 48, kind: 0.3 },
  ])
  group.add(crystalMesh, lines, halo)
  return { group, crystalMat, lineMat, halo }
}

function revealMagic(lite) {
  const group = new T.Group()
  const snowflakeData = buildCrystalSnowflake()
  const snowflake = snowflakeData.group
  snowflake.position.set(0, 1.35, 0)
  group.add(snowflake)

  // Cascading seed burst: when the snowflake dissolves, embers spiral down to light up the snow ring
  const seedRng = random(44219)
  const burstCount = lite ? 180 : 380
  const bPos = [], bDir = [], bSeed = [], bMix = []
  for (let i = 0; i < burstCount; i++) {
    const a = seedRng() * TAU
    const r = 0.08 + Math.pow(seedRng(), 0.7) * 1.45
    bPos.push(Math.cos(a) * r, 1.35 + Math.sin(a) * r, (seedRng() - 0.5) * 0.4)
    const out = 1.6 + seedRng() * 5.1
    const targetAngle = a + (seedRng() < 0.5 ? 1 : -1) * (1.5 + seedRng() * 2.2)
    bDir.push(Math.cos(targetAngle) * out, -(6.3 + seedRng() * 1.4), Math.sin(targetAngle) * out)
    bSeed.push(seedRng())
    bMix.push(seedRng())
  }
  const seedBurstGeo = new T.BufferGeometry()
  seedBurstGeo.setAttribute('position', new T.Float32BufferAttribute(bPos, 3))
  seedBurstGeo.setAttribute('aDir', new T.Float32BufferAttribute(bDir, 3))
  seedBurstGeo.setAttribute('aSeed', new T.Float32BufferAttribute(bSeed, 1))
  seedBurstGeo.setAttribute('aTint', new T.Float32BufferAttribute(bMix, 1))
  const seedBurstMat = new T.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uTime: { value: 0 }, uPixels: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: `
      uniform float uProgress;
      uniform float uTime;
      uniform float uPixels;
      attribute vec3 aDir;
      attribute float aSeed;
      attribute float aTint;
      varying float vAlpha;
      varying float vTint;
      void main(){
        float t = clamp(uProgress * (0.85 + aSeed * 0.45) - aSeed * 0.14, 0.0, 1.0);
        float spreadOut = 1.0 - pow(1.0 - t, 2.2);
        float drop = t * t * (0.85 + 0.15 * sin(t * 3.14));
        float swirl = t * 3.4 * (aSeed > 0.5 ? 1.0 : -1.0);
        float cs = cos(swirl), sn = sin(swirl);
        vec3 d = vec3(aDir.x * cs - aDir.z * sn, 0.0, aDir.x * sn + aDir.z * cs) * spreadOut;
        vec3 p = position + d + vec3(0.0, aDir.y * drop + sin(uTime * 3.0 + aSeed * 18.0) * 0.12 * t, 0.0);
        vAlpha = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.55, 1.0, t));
        vTint = clamp(aTint * 0.55 + t * 0.55, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((3.2 + aSeed * 5.2) * (1.0 - t * 0.35) * uPixels * 36.0 / max(1.0, -mv.z), 1.0, 46.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying float vAlpha;
      varying float vTint;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float core = exp(-r * r * 22.0);
        float halo = exp(-r * r * 6.5) * (1.0 - smoothstep(0.5, 1.0, r));
        float cross = exp(-abs(p.x) * 32.0 - abs(p.y) * 5.0) + exp(-abs(p.y) * 32.0 - abs(p.x) * 5.0);
        float a = (core + halo * 0.6 + cross * 0.35) * vAlpha * uAlpha;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.62, 1.0, 0.94), vec3(1.0, 0.80, 0.42), vTint);
        gl_FragColor = vec4(col + core * 0.6, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const seedBurst = new T.Points(seedBurstGeo, seedBurstMat)
  seedBurst.frustumCulled = false
  seedBurst.visible = false
  group.add(seedBurst)

  // Twin braided luminous comet ribbon wrapping upward around the tree
  const rng = random(97531)
  const perStrand = lite ? 380 : 760
  const positions = [], aProgress = [], aSeed = [], aStrand = []
  const tmp = new T.Vector3()
  for (let strand = 0; strand < 2; strand++) {
    const phase = strand === 0 ? 0 : Math.PI
    for (let index = 0; index < perStrand; index++) {
      const t = index / (perStrand - 1)
      ribbonHeadPosition(t, tmp, phase)
      const jitter = (1 - t * 0.3) * (strand === 0 ? 0.14 : 0.18)
      positions.push(
        tmp.x + (rng() - 0.5) * jitter,
        tmp.y + (rng() - 0.5) * jitter * 0.75,
        tmp.z + (rng() - 0.5) * jitter,
      )
      aProgress.push(t)
      aSeed.push(rng())
      aStrand.push(strand)
    }
  }
  const spiralGeometry = new T.BufferGeometry()
  spiralGeometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  spiralGeometry.setAttribute('aProgress', new T.Float32BufferAttribute(aProgress, 1))
  spiralGeometry.setAttribute('aSeed', new T.Float32BufferAttribute(aSeed, 1))
  spiralGeometry.setAttribute('aStrand', new T.Float32BufferAttribute(aStrand, 1))
  const spiralMaterial = new T.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uTime: { value: 0 }, uPixels: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: `
      uniform float uProgress;
      uniform float uTime;
      uniform float uPixels;
      attribute float aProgress;
      attribute float aSeed;
      attribute float aStrand;
      varying float vAlpha;
      varying float vHead;
      varying float vStrand;
      void main(){
        float behind = uProgress - aProgress;
        float drawn = smoothstep(-0.015, 0.005, behind);
        vHead = exp(-abs(behind) * 32.0) * smoothstep(-0.03, 0.005, behind);
        float trail = 1.0 - smoothstep(0.0, 0.36, max(0.0, behind));
        vAlpha = drawn * (0.06 + 0.94 * max(trail * 0.9, vHead));
        float floatAmt = smoothstep(0.0, 0.35, max(0.0, behind));
        vec3 p = position;
        p.x += sin(uTime * 1.9 + aSeed * 19.0) * (0.03 + floatAmt * 0.24);
        p.z += cos(uTime * 1.6 + aSeed * 16.0) * (0.03 + floatAmt * 0.24);
        p.y += floatAmt * (aSeed * 0.36 - 0.08);
        vStrand = aStrand;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float ptSize = (1.8 + aSeed * 2.2 + vHead * 11.5) * (aStrand < 0.5 ? 1.04 : 0.85);
        gl_PointSize = clamp(ptSize * uPixels * 34.0 / max(1.0, -mv.z), 1.0, 44.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying float vAlpha;
      varying float vHead;
      varying float vStrand;
      void main(){
        if (vAlpha < 0.008) discard;
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float core = exp(-r * r * mix(26.0, 14.0, vHead));
        float halo = exp(-r * r * 6.5) * (1.0 - smoothstep(0.55, 1.0, r));
        float cross = exp(-abs(p.x) * 30.0 - abs(p.y) * 5.0) + exp(-abs(p.y) * 30.0 - abs(p.x) * 5.0);
        float a = (core * 0.88 + halo * 0.44 + cross * (0.16 + vHead * 0.85)) * vAlpha * uAlpha;
        if (a < 0.01) discard;
        vec3 warm = vec3(0.98, 0.76, 0.36);
        vec3 aurora = vec3(0.32, 0.94, 0.80);
        vec3 baseCol = mix(warm, aurora, vStrand * 0.72);
        vec3 col = mix(baseCol, vec3(1.0, 0.92, 0.70), vHead * 0.58);
        gl_FragColor = vec4(col + core * 0.32, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const spiral = new T.Points(spiralGeometry, spiralMaterial)
  spiral.frustumCulled = false
  spiral.visible = false
  group.add(spiral)

  // Golden crown spark burst when the topper star ignites
  const crownRng = random(55107)
  const crownCount = lite ? 100 : 220
  const cPos = [], cDir = [], cSeed = []
  const starY = startY + height + 0.57
  for (let i = 0; i < crownCount; i++) {
    cPos.push(0, starY, 0)
    const theta = crownRng() * TAU
    const phi = Math.acos(crownRng() * 2 - 1)
    const speed = 1.6 + Math.pow(crownRng(), 0.75) * 4.8
    cDir.push(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.cos(phi) * speed * 0.78 + 0.5,
      Math.sin(phi) * Math.sin(theta) * speed,
    )
    cSeed.push(crownRng())
  }
  const crownGeo = new T.BufferGeometry()
  crownGeo.setAttribute('position', new T.Float32BufferAttribute(cPos, 3))
  crownGeo.setAttribute('aDir', new T.Float32BufferAttribute(cDir, 3))
  crownGeo.setAttribute('aSeed', new T.Float32BufferAttribute(cSeed, 1))
  const crownMat = new T.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uPixels: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: `
      uniform float uProgress;
      uniform float uPixels;
      attribute vec3 aDir;
      attribute float aSeed;
      varying float vAlpha;
      varying float vSeed;
      void main(){
        float t = clamp(uProgress * (0.9 + aSeed * 0.25), 0.0, 1.0);
        float ease = 1.0 - pow(1.0 - t, 2.6);
        vec3 p = position + aDir * ease + vec3(0.0, -t * t * 1.45, 0.0);
        vAlpha = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.32, 1.0, t));
        vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((3.0 + aSeed * 6.5) * (1.0 - t * 0.45) * uPixels * 36.0 / max(1.0, -mv.z), 1.0, 52.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying float vAlpha;
      varying float vSeed;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float core = exp(-r * r * 19.0);
        float glint = exp(-abs(p.x) * 30.0 - abs(p.y) * 5.0) + exp(-abs(p.y) * 30.0 - abs(p.x) * 5.0);
        float a = (core + glint * (0.35 + vSeed * 0.6)) * vAlpha * uAlpha;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(1.0, 0.78, 0.36), vec3(1.0, 0.96, 0.80), vSeed);
        gl_FragColor = vec4(col + core * 0.6, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const crownBurst = new T.Points(crownGeo, crownMat)
  crownBurst.frustumCulled = false
  crownBurst.visible = false
  group.add(crownBurst)

  // Persistent soft bokeh firefly motes orbiting gently around the tree for magical depth
  const moteRng = random(71203)
  const moteCount = lite ? 70 : 160
  const mPos = [], mSeed = [], mSize = [], mTint = []
  for (let i = 0; i < moteCount; i++) {
    const a = moteRng() * TAU
    const r = 4.5 + moteRng() * 9.5
    const y = startY - 0.5 + moteRng() * (height + 4.8)
    mPos.push(Math.cos(a) * r, y, Math.sin(a) * r)
    mSeed.push(moteRng())
    mSize.push(3.5 + Math.pow(moteRng(), 2.2) * 14)
    mTint.push(moteRng())
  }
  const moteGeo = new T.BufferGeometry()
  moteGeo.setAttribute('position', new T.Float32BufferAttribute(mPos, 3))
  moteGeo.setAttribute('aSeed', new T.Float32BufferAttribute(mSeed, 1))
  moteGeo.setAttribute('aSize', new T.Float32BufferAttribute(mSize, 1))
  moteGeo.setAttribute('aTint', new T.Float32BufferAttribute(mTint, 1))
  const moteMat = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixels: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      uniform float uPixels;
      attribute float aSeed;
      attribute float aSize;
      attribute float aTint;
      varying float vAlpha;
      varying float vTint;
      void main(){
        float a = uTime * (0.04 + aSeed * 0.08) * (aSeed > 0.5 ? 1.0 : -1.0);
        float cs = cos(a), sn = sin(a);
        vec3 p = position;
        p.xz = vec2(p.x * cs - p.z * sn, p.x * sn + p.z * cs);
        p.y += sin(uTime * (0.35 + aSeed * 0.5) + aSeed * 25.0) * 0.55;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float twinkle = 0.45 + 0.55 * sin(uTime * (0.9 + aSeed * 1.9) + aSeed * 31.0);
        vAlpha = twinkle * smoothstep(2.5, 9.0, -mv.z) * (0.22 + aSeed * 0.46);
        vTint = aTint;
        gl_PointSize = clamp(aSize * uPixels * 32.0 / max(1.0, -mv.z), 1.5, 44.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying float vAlpha;
      varying float vTint;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float soft = exp(-r * r * 5.2) * (1.0 - smoothstep(0.58, 1.0, r));
        float core = exp(-r * r * 28.0) * 0.55;
        float a = (soft * 0.58 + core) * vAlpha * uAlpha;
        if (a < 0.008) discard;
        vec3 col = mix(vec3(1.0, 0.85, 0.56), vec3(0.58, 1.0, 0.90), smoothstep(0.52, 0.88, vTint));
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const motes = new T.Points(moteGeo, moteMat)
  motes.frustumCulled = false
  group.add(motes)

  // Dynamic traveling PointLight illuminating pine needles, ornaments, and gifts as magic climbs
  const ribbonLight = new T.PointLight('#9cf8ea', 0, 9.5, 1.8)
  group.add(ribbonLight)

  return {
    group,
    snowflake,
    snowflakeData,
    seedBurst,
    seedBurstMat,
    spiral,
    spiralMaterial,
    crownBurst,
    crownMat,
    motes,
    moteMat,
    ribbonLight,
  }
}

export function makeTree(lite, config) {
  const tree=new T.Group(), body=new T.Group()
  const branch=needleGeometry(lite)
  const needleMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,envMapIntensity:.72})
  const wood=new T.MeshStandardMaterial({color:'#433327',roughness:.93})
  const branchWood=wood.clone()
  const dissolve={value:0}
  const revealFront={value:20}
  treeMaterialShader(needleMaterial,dissolve,revealFront,{edgeColor:[0.30,0.82,0.62],edgeWidth:0.42,glowStrength:0.38,swayReveal:true})
  treeMaterialShader(branchWood,dissolve,revealFront,{edgeColor:[0.95,0.72,0.36],edgeWidth:0.38,glowStrength:0.35})
  treeMaterialShader(wood,{value:0},revealFront,{edgeColor:[0.95,0.72,0.36],edgeWidth:0.38,glowStrength:0.3})
  const foliage=new T.Group()
  foliage.add(new T.Mesh(branch.branches,branchWood),new T.Mesh(branch.needles,needleMaterial))
  const trunk=new T.Mesh(new T.CylinderGeometry(.13,.28,2.55,9),wood)
  trunk.position.y=startY+.68
  body.add(trunk,foliage)
  const bulbs=garland(lite), topper=star(), jewelry=decorations(lite)
  for(const mat of bulbs.materials) {
    treeMaterialShader(mat,{value:0},revealFront,{edgeColor:[1.0,0.80,0.42],edgeWidth:0.35,glowStrength:0.62})
  }
  const magic=revealMagic(lite)
  const ribbonTarget=new T.Vector3()
  const coolLightColor=new T.Color('#8ff9ec')
  const warmLightColor=new T.Color('#ffcb77')
  body.add(bulbs.group,topper.group,jewelry.baubles,jewelry.boxes)
  tree.add(body,magic.group)
  let particles, previous
  function update(settings) {
    if(!previous || ['particles','primary','accent'].some(key=>previous[key]!==settings[key])) {
      if(particles) {tree.remove(particles);particles.geometry.dispose();particles.material.dispose()}
      particles=makePoints(particleRows(settings.particles,settings),false,true)
      tree.add(particles)
    }
    if(!previous || ['boxes','bells','box1','box2','bellColor'].some(key=>previous[key]!==settings[key])) jewelry.update(settings)
    previous={...settings}
  }
  update(config)
  return {
    root:tree, giftTargets:jewelry.giftTargets, update,
    frame({time,dt,spread,burstWidth,floating,audio,pixels,reduce,reveal=1}) {
      if(!reduce && floating<.05) tree.rotation.y+=dt*(reveal<.99?.075:.12)

      // Act 1: Crystalline 3D snowflake faces the camera gracefully, then spins up and dissolves
      const snowIn = T.MathUtils.smoothstep(reveal, 0.0, 0.05)
      const snowOut = 1 - T.MathUtils.smoothstep(reveal, 0.13, 0.25)
      const snowAlpha = Math.max(0.0, (0.55 + 0.45 * snowIn) * snowOut)
      magic.snowflake.visible = snowAlpha > 0.005
      if (magic.snowflake.visible) {
        const dissolveT = T.MathUtils.clamp((reveal - 0.08) / 0.17, 0, 1)
        const spinBoost = dissolveT * dissolveT * 2.4
        magic.snowflake.scale.setScalar((0.78 + 0.24 * T.MathUtils.smoothstep(reveal, 0, 0.15)) * (1 + (1 - snowOut) * 0.42))
        // Counter-rotate tree.rotation.y so the intricate 6-arm face ALWAYS greets the camera directly!
        magic.snowflake.rotation.set(
          Math.sin(time * 0.7) * 0.14,
          -tree.rotation.y + Math.sin(time * 0.85) * 0.22 + spinBoost * 0.35,
          time * 0.16 + spinBoost,
        )
        magic.snowflake.position.y = 1.35 + Math.sin(time * 1.1) * 0.12 - (1 - snowOut) * 0.55
        magic.snowflakeData.crystalMat.opacity = snowAlpha * 0.84
        magic.snowflakeData.lineMat.opacity = snowAlpha * 0.62
        magic.snowflakeData.halo.material.uniforms.reveal.value = snowAlpha
        magic.snowflakeData.halo.material.uniforms.time.value = time
        magic.snowflakeData.halo.material.uniforms.pixels.value = pixels
      }

      // Cascading snowflake burst embers dropping to the base ring
      const burstP = T.MathUtils.clamp((reveal - 0.11) / 0.24, 0, 1)
      magic.seedBurst.visible = burstP > 0.001 && burstP < 0.999
      if (magic.seedBurst.visible) {
        magic.seedBurstMat.uniforms.uProgress.value = burstP
        magic.seedBurstMat.uniforms.uTime.value = time
        magic.seedBurstMat.uniforms.uPixels.value = pixels
        magic.seedBurstMat.uniforms.uAlpha.value = Math.sin(burstP * Math.PI) * 0.88
      }

      // Act 2 & 3: Twin braided luminous comet ribbon spiraling upward from base to crown
      const spiralP = T.MathUtils.smoothstep(reveal, 0.16, 0.74)
      const spiralFade = 1 - T.MathUtils.smoothstep(reveal, 0.74, 0.92)
      magic.spiral.visible = spiralP > 0.001 && spiralFade > 0.005
      if (magic.spiral.visible) {
        magic.spiralMaterial.uniforms.uProgress.value = spiralP
        magic.spiralMaterial.uniforms.uAlpha.value = Math.min(1, spiralP * 4.5) * spiralFade * 0.88
        magic.spiralMaterial.uniforms.uTime.value = time
        magic.spiralMaterial.uniforms.uPixels.value = pixels
      }

      // Dynamic real PointLight following the magic front through the tree boughs
      if (reveal >= 0.995) {
        magic.ribbonLight.intensity = 0
      } else if (reveal < 0.18) {
        magic.ribbonLight.color.copy(coolLightColor)
        magic.ribbonLight.position.set(0, 1.35, 1.2)
        magic.ribbonLight.intensity = snowAlpha * 8
      } else {
        ribbonHeadPosition(spiralP, ribbonTarget, 0)
        magic.ribbonLight.color.lerpColors(coolLightColor, warmLightColor, T.MathUtils.smoothstep(spiralP, 0.0, 0.35))
        magic.ribbonLight.position.copy(ribbonTarget)
        magic.ribbonLight.intensity = spiralFade * (9.5 + Math.sin(time * 6.0) * 1.6)
      }

      // Rising height-reveal wave synchronizing needles, branches, trunk, garland wires, and bulbs
      const waveY = reveal >= 0.99 ? 20 : T.MathUtils.lerp(startY - 1.2, startY + height + 1.4, T.MathUtils.smoothstep(reveal, 0.14, 0.72))
      revealFront.value = waveY

      // Act 4: Golden spark burst from the newly ignited crown star
      const crownP = T.MathUtils.clamp((reveal - 0.70) / 0.28, 0, 1)
      magic.crownBurst.visible = crownP > 0.001 && crownP < 0.999
      if (magic.crownBurst.visible) {
        magic.crownMat.uniforms.uProgress.value = crownP
        magic.crownMat.uniforms.uPixels.value = pixels
        magic.crownMat.uniforms.uAlpha.value = 0.82
      }

      // Persistent ambient bokeh motes around the tree (richer during reveal, delicate lingering magic)
      magic.moteMat.uniforms.uTime.value = time
      magic.moteMat.uniforms.uPixels.value = pixels
      const moteBase = reveal < 1 ? T.MathUtils.lerp(0.55, 0.82, T.MathUtils.smoothstep(reveal, 0.05, 0.4)) * T.MathUtils.lerp(1.0, 0.42, T.MathUtils.smoothstep(reveal, 0.78, 1.0)) : 0.42
      magic.moteMat.uniforms.uAlpha.value = moteBase * (1 - floating * 0.35)

      // Tree body stays at full grounded scale — organic materialization via shader + height-pop ornaments!
      body.visible = floating < 0.98 && reveal > 0.11
      const size = Math.max(0.001, 1 - floating)
      body.scale.setScalar(size)
      body.position.y = (1 - size) * -0.45
      dissolve.value = T.MathUtils.smoothstep(spread, 0.04, 0.61)
      foliage.visible = dissolve.value < 1
      const crownWidth = 1 + 0.21 * dissolve.value
      foliage.scale.set(crownWidth, 1, crownWidth)
      if (body.visible) jewelry.frame(spread, burstWidth, reveal)

      // Star topper pops open with crisp warm golden bloom when the twin ribbons converge
      const starRaw = T.MathUtils.clamp((reveal - 0.70) / 0.18, 0, 1)
      const starPop = popEase(starRaw)
      const starFlare = Math.exp(-Math.pow((reveal - 0.76) / 0.065, 2))
      topper.mesh.rotation.y = reduce ? 0.07 : Math.sin(time * 0.54) * 0.7
      topper.mesh.rotation.z = reduce ? 0.04 : Math.sin(time * 0.61) * 0.085
      topper.material.emissiveIntensity = 0.87 + starFlare * 0.52
      topper.group.scale.setScalar(Math.max(0.0001, starPop) * (1 + audio * 0.19))
      topper.lamp.intensity = Math.max(0, starRaw) * (13 + starFlare * 6 + audio * 12)

      for (const points of [particles, bulbs.points, topper.glow]) {
        const u = points.material.uniforms
        u.time.value = time; u.pixels.value = pixels; u.audio.value = audio
      }
      particles.material.uniforms.reveal.value = reveal
      particles.material.uniforms.revealY.value = waveY
      bulbs.points.material.uniforms.reveal.value = reveal >= 0.99 ? 1 : T.MathUtils.smoothstep(reveal, 0.13, 0.24)
      bulbs.points.material.uniforms.revealY.value = waveY + 0.2
      topper.glow.material.uniforms.reveal.value = T.MathUtils.smoothstep(reveal, 0.70, 0.80) * (1 + starFlare * 0.18)
      const u = particles.material.uniforms
      u.spread.value = spread; u.floating.value = floating; u.burstWidth.value = burstWidth
    },
  }
}

export { startY, height }
