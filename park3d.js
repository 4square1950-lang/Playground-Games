import * as THREE from './three.module.js';

export const PARK_BOUNDS={minX:-9.6,maxX:47.6,minZ:-12.6,maxZ:40.6};

function overlapsFootprint(item,x,z,radius) {
  const dx=Math.max(0,Math.abs(item.x-x)-item.rx),dz=Math.max(0,Math.abs(item.z-z)-item.rz);
  return dx*dx+dz*dz<radius*radius;
}

export function parkBlocked(colliders,x,z,y,radius=.29,height=1.72) {
  return colliders.some((item)=>{
    if(y>=item.top || y+height<=item.base)return false;
    return overlapsFootprint(item,x,z,radius);
  });
}

export function parkVertical(colliders, x, z, current, next, radius=.29, height=1.72) {
  if(next<=current){
    let floor=0;
    for(const item of colliders){
      if(item.top>floor&&item.top<=current+.015&&item.top>=next&&overlapsFootprint(item,x,z,radius))floor=item.top;
    }
    if(next<=floor)return {y:floor,grounded:true,hit:true};
  }else{
    let ceiling=next;
    for(const item of colliders){
      const underside=item.base-height;
      if(underside>=current-.015&&underside<ceiling&&overlapsFootprint(item,x,z,radius))ceiling=underside;
    }
    if(ceiling<next)return {y:Math.max(current,ceiling),grounded:false,hit:true};
  }
  return {y:next,grounded:false,hit:false};
}

export function walkPark(colliders,x,z,dx,dz,y,radius=.29) {
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
  let hitX=false,hitZ=false;
  for(let i=0;i<steps;i++){
    const nextX=x+dx/steps,nextZ=z+dz/steps;
    if(nextX>=PARK_BOUNDS.minX+radius&&nextX<=PARK_BOUNDS.maxX-radius&&!parkBlocked(colliders,nextX,z,y,radius)) x=nextX;
    else hitX=true;
    if(nextZ>=PARK_BOUNDS.minZ+radius&&nextZ<=PARK_BOUNDS.maxZ-radius&&!parkBlocked(colliders,x,nextZ,y,radius)) z=nextZ;
    else hitZ=true;
  }
  return {x,z,hitX,hitZ};
}

export function createParkRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.30;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(47, 1, .15, 200);
  const ambient = new THREE.HemisphereLight(0xc6e2ff, 0x716147, 2.05);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.7);
  sun.position.set(-18, 29, 16);
  sun.target.position.set(19, 0, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left:-26,right:26,top:24,bottom:-24,near:1,far:90});
  sun.shadow.normalBias = .024;
  sun.shadow.bias = -.0003;
  scene.add(sun, sun.target);

  let gates=[],lastGateFrame=0, coins=[];
  let world = new THREE.Group(), stops = [], width = 0, height = 0, zoom = 11, azimuth = .68;
  const materials = new Map(), geometry = new Map();
  let blockers = [], foliage = [], visitors = [];
  const cameraRay = new THREE.Raycaster();
  const vector = new THREE.Vector3(), target = new THREE.Vector3();
  const pose = new THREE.Vector3(), avatarTarget = new THREE.Vector3();
  const mat = (colour) => {
    if (!materials.has(colour)) materials.set(colour, new THREE.MeshStandardMaterial({ color:colour, roughness:.86 }));
    return materials.get(colour);
  };
  const geo = (id, make) => {
    if (!geometry.has(id)) geometry.set(id, make());
    return geometry.get(id);
  };
  function mesh(parent, geo, m, x, y, z, shadows = true) {
    const item = new THREE.Mesh(geo, m);
    item.position.set(x,y,z); item.castShadow = shadows; item.receiveShadow = true; parent.add(item);
    return item;
  }
  function box(parent, m, x,y,z, w,h,d, shadows = true) {
    const item = mesh(parent, geo('box', () => new THREE.BoxGeometry(1,1,1)), m,x,y,z,shadows);
    item.scale.set(w,h,d);
    return item;
  }
  function sphere(parent,m,x,y,z,w,h,d) {
    const item = mesh(parent, geo('sphere', () => new THREE.SphereGeometry(1,20,14)), m,x,y,z);
    item.scale.set(w,h,d);
    return item;
  }
  function rod(parent, m, radius, a, b) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const mid = from.clone().lerp(to,.5);
    const item = mesh(parent, geo('cylinder', () => new THREE.CylinderGeometry(1,1,1,12)), m,mid.x,mid.y,mid.z);
    const delta = to.sub(from);
    item.scale.set(radius, delta.length(), radius);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize());
    return item;
  }
  function makePerson(kit,skinTone,hairTone) {
    const person = new THREE.Group();
    const skin = mat(skinTone), shorts = mat('#203441'), sneakers = mat('#f1ead7');
    const jersey = mesh(person, geo('jersey', () => new THREE.LatheGeometry([
      [0,.68],[.23,.68],[.275,.76],[.27,.91],[.315,1.14],[.299,1.24],[.24,1.30],[.145,1.33],[0,1.34],
    ].map(([x,y])=>new THREE.Vector2(x,y)),28)), kit, 0,0,0);
    jersey.scale.z=.63;
    sphere(person, shorts,0,.74,0,.26,.17,.172);
    rod(person,skin,.093,[0,1.27,0],[0,1.52,0]);
    sphere(person,skin,0,1.59,.019,.214,.245,.188);
    sphere(person,mat(hairTone),0,1.725,-.035,.220,.142,.206);
    for (const side of [-1,1]) {
      sphere(person,skin,side*.20,1.58,.008,.041,.056,.035);
      sphere(person,mat('#24292a'),side*.073,1.615,.184,.027,.021,.014);
      sphere(person,mat('#e6dccc'),side*.069,1.62,.193,.009,.009,.005);
    }
    const legs = [], arms = [];
    for (const side of [-1,1]) {
      const arm = new THREE.Group(), leg = new THREE.Group();
      arm.position.set(side*.28,1.19,0);
      arm.rotation.z=side*.08;
      sphere(arm, kit,0,-.047,0,.105,.147,.104);
      rod(arm,skin,.065,[0,-.12,0],[0,-.42,.038]);
      sphere(arm,skin,0,-.429,.04,.068,.086,.059);
      leg.position.set(side*.125,.73,0);
      rod(leg,shorts,.119,[0,.01,0],[0,-.257,0]);
      rod(leg,skin,.078,[0,-.251,0],[0,-.61,0]);
      sphere(leg,sneakers,0,-.653,.062,.100,.074,.164);
      person.add(arm,leg); arms.push(arm); legs.push(leg);
    }
    return {person,legs,arms};
  }
  const kit = new THREE.MeshStandardMaterial({ color:0xc86652, roughness:.76 });
  const {person:runner,legs,arms}=makePerson(kit,'#b97652','#322423');
  scene.add(runner);

  function collider(x,z,rx,rz,top,base=0){
    blockers.push({x,z,rx,rz,top,base});
  }
  function plant(parent, x,z, size, tone, seed) {
    rod(parent,mat('#776047'),.12*size,[x,0,z],[x,2.5*size,z]);
    const leaves=[tone,'#526f43','#6b7c47'];
    for (let i=0;i<4;i++) {
      const angle=(i+seed)*2.4;
      foliage.push(sphere(parent,mat(leaves[i%leaves.length]),x+Math.sin(angle)*.52*size,
        (2.46+i*.22)*size,z+Math.cos(angle)*.50*size,.92*size,1.09*size,.8*size));
    }
  }

  function stationLabel(parent, number) {
    const asset=document.createElement('canvas'); asset.width=128; asset.height=128;
    const context=asset.getContext('2d');
    context.fillStyle='#183a39'; context.beginPath(); context.arc(64,64,60,0,Math.PI*2); context.fill();
    context.strokeStyle='#f4d48b'; context.lineWidth=6; context.stroke();
    context.fillStyle='#fff4d1'; context.font='900 64px system-ui'; context.textAlign='center'; context.textBaseline='middle';
    context.fillText(String(number),64,62);
    const texture=new THREE.CanvasTexture(asset); texture.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthWrite:false}));
    sprite.position.set(0,3.22,0); sprite.scale.set(.78,.78,1); parent.add(sprite);
    return sprite;
  }

  function buildStation(root, station,index) {
    const group=new THREE.Group();
    group.position.set(station.x,0,station.z);
    root.add(group);
    const wood=mat(station.tint), frame=mat('#31444a'), hardware=mat('#aab3a4');
    box(group,mat(index%2?'#807d6a':'#9a8665'),0,.017,0,5.25,.034,3.6,false);
    const haloMat=new THREE.MeshStandardMaterial({color:0xb29964, roughness:.82});
    const halo=mesh(group,geo('ring',()=>new THREE.RingGeometry(1.08,1.14,36)),haloMat,0,.055,1.16,false);
    halo.rotation.x=-Math.PI/2;
    const bar=(a,b,r=.075,m=frame)=>rod(group,m,r,a,b);
    const block=(x,z,rx,rz,top=2.6,base=0)=>collider(station.x+x,station.z+z,rx,rz,top,base);
    let moving, partner;
    if(station.type==='balance') {
      const bridge=box(group,wood,0,1.86,0,3.96,.15,1.0);
      bridge.rotation.z=.142;
      for(const side of [-1,1]){
        bar([-1.92,2.23,side*.49],[1.92,2.78,side*.49],.041,hardware);
        for(const x of [-1.78,0,1.8]){
          bar([x,1.85+x*.14,side*.49],[x,2.50+x*.14,side*.49],.053);
        }
      }
      for(const x of [-1.47,1.47]){
        box(group,frame,x,.81,0,.19,1.62,.18);block(x,0,.12,.11,1.75);
      }
      block(0,0,1.98,.50,2.0,1.53);
    } else if(station.type==='swing') {
      for(const x of [-1.84,1.84]) for(const z of [-1.12,1.12]) {bar([x,0,z],[x,2.82,0],.09); block(x,z,.12,.12);}
      bar([-2.02,2.82,0],[2.02,2.82,0],.092);
      for(const x of [0,1.05]) {
        const seat=new THREE.Group(); seat.position.set(x,2.79,0); group.add(seat);
        for(const side of [-.25,.25]) rod(seat,hardware,.021,[side,0,0],[side,-2.15,0]);
        box(seat,wood,0,-2.15,0,.62,.10,.45);
        if(!x){
          moving=seat;
        }else{
          const guest=makePerson(mat('#6d8054'),'#825942','#312420');
          guest.person.position.set(0,-2.02,.18);
          guest.person.rotation.y=Math.PI;
          guest.person.scale.setScalar(.91);
          for(const leg of guest.legs)leg.rotation.x=-1.26;
          for(const arm of guest.arms)arm.rotation.x=-.92;
          seat.add(guest.person);partner=seat;
        }
      }
      block(.33,0,1.64,.87,1.16,.37);
    } else if(station.type==='climb') {
      for(let step=0;step<7;step++){
        const y=.31+step*.304,z=1.24-step*.43;
        box(group,wood,0,y-.06,z,1.24,.12,.45);
        block(0,z,.62,.225,y,y-.12);
        if(step%2===0)for(const x of [-.67,.67]){
          bar([x,y-.30,z],[x,y+.57,z],.052);
          block(x,z,.08,.08,y+.57);
        }
      }
      for(const x of [-.67,.67])bar([x,.88,1.32],[x,2.69,-1.41],.049,hardware);
    } else if(station.type==='bars') {
      for(const x of [-1.87,1.87]) for(const z of [-.63,.63]) {bar([x,0,z],[x,2.53,z]); block(x,z,.12,.12,2.64);}
      for(const z of [-.63,.63]) bar([-1.98,2.53,z],[1.98,2.53,z],.065);
      for(let x=-1.65;x<1.78;x+=.47) bar([x,2.57,-.65],[x,2.57,.65],.044,wood);
      block(0,0,1.95,.69,2.63,2.53);
    } else if(station.type==='slide') {
      box(group,frame,-1.41,2.04,0,.76,.17,1.16);
      const slide=box(group,wood,.40,1.23,0,3.58,.12,1.11);
      slide.rotation.z=-.493;
      for(const z of [-.57,.57]) bar([-1.19,2.16,z],[1.99,.42,z],.064,hardware);
      for(let part=0;part<7;part++){
        const t=part/6,y=2.09-t*1.67;
        block(-1.18+t*3.14,0,.27,.56,y+.11,y-.14);
      }
      for(const z of [-.56,.56]){
        bar([1.75,0,z],[1.75,.52,z],.063);
        block(1.75,z,.1,.1,.53);
      }
    } else if(station.type==='tunnel') {
      const tunnel=mesh(group,geo('tunnel',()=>new THREE.CylinderGeometry(.74,.74,3.43,24,1,true)),new THREE.MeshStandardMaterial({color:wood.color,side:THREE.DoubleSide,roughness:.85}),0,.76,0);
      tunnel.rotation.z=Math.PI/2;
      for(const x of [-1.68,-1.12,-.56,0,.56,1.12,1.68]){
        const rib=mesh(group,geo('rib',()=>new THREE.TorusGeometry(.745,.048,8,28)),frame,x,.76,0);
        rib.rotation.y=Math.PI/2;
      }
      block(0,0,1.78,.75,1.52);
    } else if(station.type==='logs') {
      for(let i=0;i<4;i++){
        const x=-1.6+1.05*i, top=.38+(i%2)*.17;
        rod(group,wood,.33,[x,.016,0],[x,top,0]);
        rod(group,mat('#e2b47d'),.27,[x,top,0],[x,top+.011,0]);
        block(x,0,.34,.34,top);
      }
    } else {
      box(group,frame,0,.29,0,.57,.58,.52);
      moving=new THREE.Group();moving.position.y=.66;group.add(moving);
      box(moving,wood,0,0,0,3.85,.15,.29);
      for(const x of [-1.67,1.67]) {box(moving,wood,x,.065,0,.48,.13,.42);bar([x*.71,.55,-.17],[x*.71,.55,.17],.055);}
      block(0,0,.29,.29,.58);
      block(0,0,1.91,.22,1.08,.38);
    }
    halo.position.set(station.entryX-station.x,.055,station.entryZ-station.z);
    const label=stationLabel(group,index+1);label.position.x=station.entryX-station.x;label.position.z=station.entryZ-station.z;
    return {halo,label,moving,partner};
  }

  function build(course, markers, tower) {
    if(world.parent) scene.remove(world);
    world.traverse((item)=>{
      if(item.isSprite){item.material.map?.dispose();item.material.dispose();}
      if(item.isMesh && ![...materials.values()].includes(item.material)) item.material.dispose();
    });
    world = new THREE.Group();
    blockers = [];foliage = [];visitors = [];gates=[];coins=[];lastGateFrame=0;
    scene.add(world);
    scene.background=new THREE.Color(course.sky);
    scene.fog=new THREE.FogExp2(course.sky,.014);
    sun.color.set(course.sun || '#ffe2b8');
    sun.intensity=course.light ?? 2.7;
    box(world,mat(course.grass),19,-.08,15,94,.15,84,false);
    for(const x of [-10,48]){box(world,mat(course.leaf),x,.55,14,.45,1.1,54,false);collider(x,14,.225,27,1.1);}
    for(const z of [-13,41]){box(world,mat(course.leaf),19,.55,z,58,1.1,.45,false);collider(19,z,29,.225,1.1);}
    box(world,mat(course.field),19,-.018,15,39.3,.041,28.8,false);
    for(const [x,z,w,d] of [[19,15,36,3.65],[19,15,3.65,26],[19,2,37,1.1],[19,28,37,1.1]]){
      box(world,mat(course.path),x,.014,z,w,.026,d,false);
    }
    const fence=mat(course.edge);
    const post=(x,z)=>{rod(world,fence,.066,[x,0,z],[x,1.26,z]);collider(x,z,.09,.09,1.26);};
    const rail=(x1,z1,x2,z2)=>{
      for(const y of [.43,1.02])rod(world,fence,.045,[x1,y,z1],[x2,y,z2]);
      collider((x1+x2)/2,(z1+z2)/2,Math.abs(x2-x1)/2+.06,Math.abs(z2-z1)/2+.06,1.20);
    };
    for(const z of [0,30]){
      gates.push(SportVenueDoors.create(THREE,world,{x:19,z,width:4.68,height:1.18,direction:z===0?-1:1,gate:true}));
      for(const [a,b] of [[0,16.65],[21.35,38]]){
        rail(a,z,b,z);
        for(let x=a;x<b;x+=3.35)post(x,z);
        post(b,z);
      }
      for(const x of [16.46,21.55])box(world,fence,x,.76,z,.25,1.52,.25);
    }
    for(const x of [0,38]){
      rail(x,0,x,30);
      for(let z=4;z<30;z+=4)post(x,z);
    }
    const sidewalk=mat('#a7a195'), paving=mat('#a99478'), road=mat('#545d5d');
    for(const z of [-5.9,35.9]){
      box(world,sidewalk,19,.014,z,57,.025,3.6,false);
      box(world,road,19,.005,z+(z>0?4.4:-4.4),57,.021,4.7,false);
      box(world,paving,19,.019,z+(z>0?-3.7:3.7),4.65,.033,6.8,false);
    }
    for(const x of [-8.9,46.9]){
      box(world,sidewalk,x,.015,15,2.65,.031,54,false);
    }
    for(let i=0;i<18;i++){
      const x= -9+(i*13%56), z=i%2?-9.1:40.2;
      if(Math.abs(x-19)<4)continue;
      plant(world,x,z,.80+(i*5%7)*.10,course.leaf,i);
      collider(x,z,.18,.18,5);
    }
    for(const [x,z] of [[4.9,3.9],[33,27.1],[6,26.8],[35.5,4.2],[-6,17],[44,12]]){
      plant(world,x,z,.91,course.leaf,z);
      collider(x,z,.21,.21,3.5);
    }
    for(const [x,z] of [[12,26],[28,26],[3.1,14],[35.5,15],[-4,33],[42,27]]){
      box(world,mat('#927759'),x,.51,z,1.85,.10,.52);
      box(world,mat('#a9865e'),x,.77,z-.23,1.85,.37,.10);
      for(const leg of [-.69,.69])box(world,fence,x+leg,.24,z,.11,.48,.42);
      collider(x,z,.96,.31,.96);
    }
    buildTower(tower,course);
    buildVisitors();
    if(course.backdrop==='city'){
      for(let i=0;i<9;i++){
        const x=-17+i*9, h=5+i*7%11, z=-22+i%3*2;
        box(world,mat(i%2?'#9a8d85':'#7f8d92'),x,h/2,z,6,h,5,false);
        for(let floor=1;floor<h/2;floor++)for(const offset of [-1.7,0,1.7]){
          box(world,mat('#52636c'),x+offset,floor*2,z+2.51,.61,.85,.025,false);
        }
      }
    }
    if(course.backdrop==='water'){
      const pond=mesh(world,geo('water',()=>new THREE.CircleGeometry(1,64)),mat('#508a92'),22,-.009,-13,false);
      pond.scale.set(30,12,1);pond.rotation.x=-Math.PI/2;
    }
    if(course.backdrop==='ridge'){
      for(let i=0;i<7;i++){
        const hill=sphere(world,mat(i%2?'#667373':'#829081'),-20+i*13,-3,-32,16,8+i%3*2.5,13);
        hill.castShadow=false;
      }
    }
    stops=markers.map((marker,index)=>buildStation(world,marker,index));
  }
  function buildTower({x,z},course){
    const steel=mat('#375454'), poles=mat(course.edge), boards=mat('#aa865b'), canopy=mat('#9e634b');
    const post=(dx,dz,h=3.50)=>{
      rod(world,poles,.105,[x+dx,0,z+dz],[x+dx,h,z+dz]);
      collider(x+dx,z+dz,.12,.12,h);
    };
    for(const dx of [-1.42,1.42])for(const dz of [-1.38,1.38])post(dx,dz);
    box(world,boards,x,2.09,z,3.12,.165,3.02);
    collider(x,z,1.56,1.51,2.18,2.005);
    for(const dz of [-1.34,1.34]){
      for(const [lo,hi] of dz>0?[[-1.42,-.69],[.69,1.42]]:[[-1.42,1.42]]){
        rod(world,steel,.048,[x+lo,2.80,z+dz],[x+hi,2.80,z+dz]);
        for(let dx=lo;dx<=hi;dx+=.30)rod(world,steel,.035,[x+dx,2.15,z+dz],[x+dx,2.8,z+dz]);
        collider(x+(lo+hi)/2,z+dz,(hi-lo)/2,.065,2.85,2.15);
      }
    }
    for(const side of [-1,1]){
      const roof=box(world,canopy,x+side*.76,3.66,z,1.7,.11,3.22);
      roof.rotation.z=-side*.30;
      for(const dz of [-1.38,1.38])rod(world,steel,.064,[x+side*1.36,3.43,z+dz],[x,3.91,z+dz]);
    }
    for(const dx of [-3.38,.14]) rod(world,steel,.07,[x+dx,2.60,z-1.26],[x+dx,2.60,z-2.67]);
    const smallSlide=box(world,mat('#a8894f'),x+1.01,1.36,z-2.85,.76,.12,3.05);
    smallSlide.rotation.x=-.57;
    for(let i=0;i<6;i++){
      const t=i/5,y=2.14-t*1.60;
      collider(x+1.01,z-1.52-t*2.71,.40,.30,y+.09,y-.10);
    }
  }

  function buildVisitors(){
    const routes=[
      [[16,37],[19.8,34],[19.8,28.8],[18,26],[13.6,26],[10,24],[9,20],[8.2,23],[13.6,26],[17.8,27.4],[17.8,34],[21.4,36.2],[26,36.6]],
      [[32,33.7],[24,34.4],[20.9,33],[20.9,27.6],[24.5,25.1],[28,24.9],[30,24.8],[29,26.8],[22,27.4],[21,34],[26,35]],
      [[23,-7],[19.7,-4],[19.7,1.3],[23.7,4.2],[28,4.3],[30,3],[31,1.64],[24.7,1.5],[20,-1],[18,-5]],
      [[-4,9],[-4,16],[-4,24],[-3.7,31],[-2.2,34],[6,34.8],[10,35.4],[4,36.1],[-4.2,34],[-5,24],[-5.1,14]],
      [[41,29],[42.4,35],[36,36.9],[28.2,37.4],[25.2,39],[34,39],[42.4,37.7],[43,28],[43,22]],
    ];
    const looks=[['#bb7859','#513326','#594760'],['#865644','#332621','#3c777b'],['#d9a17b','#644735','#a59b56'],['#673f31','#282121','#7a8f62'],['#b88264','#403030','#af694e']];
    visitors=routes.map((route,i)=>{
      const [skin,hair,colour]=looks[i];
      const avatar=makePerson(mat(colour),skin,hair);
      const [x,z]=route[0];avatar.person.position.set(x,0,z);
      avatar.person.scale.setScalar(.84+i*.045);
      world.add(avatar.person);
      return {...avatar,name:["Emery Park","Mika Desai","Casey Brooks","Riley Tan","Jules Nguyen","Sam Vale"][i%6],route,at:1,step:i,speed:2+(i%3)*.22,wait:i*.38};
    });
    const guide=makePerson(mat('#52664c'),'#a96e50','#342720');
    guide.person.position.set(21.2,0,36.7);
    guide.person.rotation.y=-Math.PI/2;
    world.add(guide.person);
    visitors.push({...guide,name:"Sam Vale",line:"Welcome! Try collecting the gold coins on your way through the gate. Start a timed run when you are ready."});
  }
  function visitorFootprints(exclude){
    return visitors.filter((guest)=>guest!==exclude).map(({person})=>({
      x:person.position.x,z:person.position.z,rx:.22,rz:.22,base:0,top:1.65,
    }));
  }
  function tickVisitors(dt,state){
    const occupied={x:state.x,z:state.z,rx:.23,rz:.23,base:state.lift,top:state.lift+1.70};
    for(const guest of visitors){
      if(!guest.route)continue;
      const p=guest.person.position,[x,z]=guest.route[guest.at];
      const dx=x-p.x,dz=z-p.z,dist=Math.hypot(dx,dz);
      let motion=0;
      if(guest.wait>0)guest.wait-=dt;
      else if(dist<.17){guest.at=(guest.at+1)%guest.route.length;if(guest.at%4===0)guest.wait=.8;}
      else{
        const speed=Math.min(guest.speed*dt,dist), ux=dx/dist,uz=dz/dist;
        const obstacles=[...blockers,...visitorFootprints(guest),occupied];
        let next=walkPark(obstacles,p.x,p.z,ux*speed,uz*speed,0,.24);
        if(Math.hypot(next.x-p.x,next.z-p.z)<speed*.20){
          next=walkPark(obstacles,p.x,p.z,(ux*.25-uz*.8)*speed,(uz*.25+ux*.8)*speed,0,.24);
        }
        motion=Math.hypot(next.x-p.x,next.z-p.z);
        if(motion>.001){guest.person.rotation.y=Math.atan2(next.x-p.x,next.z-p.z);p.x=next.x;p.z=next.z;}
        guest.step+=motion*8;
      }
      const swing=Math.sin(guest.step)*Math.min(.45,motion*18);
      for(let i=0;i<2;i++){
        guest.legs[i].rotation.x=swing*(i?1:-1);
        guest.arms[i].rotation.x=swing*(i?-1:1)-.10;
      }
    }
  }
  function setCoins(spots){
    for(const coin of coins){world.remove(coin.mesh);coin.mesh.geometry.dispose();}
    const gold=mat('#edbf59');
    coins=spots.map(({x,z,id})=>{
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.065,24),gold);
      mesh.rotation.z=Math.PI/2;mesh.position.set(x,.70,z);world.add(mesh);
      return {id,mesh};
    });
  }
  function show(state, mode, now) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(w!==width||h!==height){
      width=w;height=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    }
    for(const [index,coin] of coins.entries()){
      coin.mesh.visible=mode==='play'&&!state.profile.found.includes(coin.id);
      coin.mesh.rotation.y=now*.0028+index*.5;
      coin.mesh.position.y=.68+Math.sin(now*.003+index)*.09;
    }
    renderer.shadowMap.enabled=state.settings.shadows;
    kit.color.set(state.studioColor??state.profile.kit);
    runner.visible=mode!=='play'||state.settings.camera!=='first';
    const gateDelta=lastGateFrame?Math.min(.07,(now-lastGateFrame)/1000):0;
    lastGateFrame=now;
    if(mode!=='profile') for(const gate of gates)gate.update([{x:state.x,z:state.z,y:state.lift}],gateDelta);
    runner.position.set(state.x,state.lift,state.z);
    const walking=Math.min(1,Math.hypot(state.vx,state.vz)*.25);
    if(walking>.08)runner.rotation.y=Math.atan2(state.vx,state.vz);
    const current=state.activity;
    const type=current ? state.markers[current.index].type : '';
    if(current)runner.rotation.y=type==='swing'||type==='climb' ? Math.PI : Math.PI/2;
    runner.scale.y=type==='tunnel'?.63:1;
    runner.rotation.x=type==='slide'?-.35:type==='tunnel'?.17:0;
    for(let i=0;i<2;i++){
      const stride=Math.sin(state.stride+i*Math.PI)*walking;
      arms[i].rotation.x=type==='bars'?-2.9:type==='climb'?-1.9+Math.sin(current.age*10+i*Math.PI)*.33:stride*.64-.13;
      legs[i].rotation.x=type==='swing'?-.67:type==='slide'?-.77:-stride*.68;
    }
    for(const [index, item] of stops.entries()){
      const done=state.stations.has(index);
      const active=state.near===index||current?.index===index;
      item.halo.material.color.set(done?'#81d595':active?'#f8d47a':'#b29964');
      item.label.position.y=3.22+(active?Math.sin(now*.004)*.13:0);
      item.label.material.opacity=done?.55:1;
      item.label.material.transparent=true;
      if(item.partner){
        const age=current?.index===index?current.age:now*.001;
        const phase=age*.68*Math.PI*2;
        item.partner.rotation.x=Math.sin(phase)*.56;
        const lag=current?.index===index?.83*(1-Math.min(3,current.taps)/3):.55;
        item.moving.rotation.x=Math.sin(phase+lag)*(current?.index===index?.56:.10);
      }else if(item.moving){
        item.moving.rotation.z=current?.index===index?Math.sin(current.age*4)*.24:.14;
      }
    }
    if(mode==='profile'){
      const spin=.42+Math.sin(now*.00055)*.91;
      runner.rotation.y=spin;
      target.set(state.x,.93,state.z);
      camera.position.set(state.x+.91,1.61,state.z+3.58);
      camera.lookAt(target);
    }else if(mode==='campaign' && state.venueAngle==='entry'){
      target.set(19,1.7,18);
      camera.position.set(19,4.5,33);camera.lookAt(target);
    }else if(mode==='campaign' && state.venueAngle==='course'){
      target.set(17,1.8,15);
      camera.position.set(8,8,22);camera.lookAt(target);
    }else if(mode==='home'||mode==='campaign'){
      const angle=.64+Math.sin(now*.00014)*.28;
      target.set(19,.8,15);
      pose.set(19+Math.sin(angle)*28,18,15+Math.cos(angle)*28);
      camera.position.copy(pose); camera.lookAt(target);
    }else if(mode==='play'&&state.settings.camera==='first'){
      camera.position.set(state.x,state.lift+1.58,state.z);
      target.set(state.x-Math.sin(azimuth)*6,state.lift+1.48,state.z-Math.cos(azimuth)*6);
      camera.lookAt(target);
    }else{
      const overview=state.settings.camera==='wide';
      target.set(state.x,overview?.5:1.15,state.z);
      avatarTarget.set(Math.sin(azimuth)*(overview?zoom+5:zoom),overview?10.2:5.5,Math.cos(azimuth)*(overview?zoom+5:zoom));
      pose.copy(target).add(avatarTarget);
      camera.position.lerp(pose,.22);camera.lookAt(target);
    }
    for(const crown of foliage)crown.visible=true;
    if(mode==='play'){
      const distance=camera.position.distanceTo(target);
      vector.subVectors(camera.position,target).normalize();
      cameraRay.set(target,vector);
      cameraRay.far=distance+.7;
      for(const crown of foliage){
        const largest=Math.max(crown.scale.x,crown.scale.y,crown.scale.z);
        if(crown.position.distanceToSquared(camera.position)<(largest+1)**2){
          crown.visible=false;
          continue;
        }
        const along=pose.subVectors(crown.position,target).dot(vector);
        if(along<.4 || along>distance+largest)continue;
        if(pose.addScaledVector(vector,-along).lengthSq()<(largest+.58)**2 || cameraRay.intersectObject(crown,false).length){
          crown.visible=false;
        }
      }
    }
    renderer.render(scene,camera);
  }
  const walk=(x,z,dx,dz,y)=>{
    const {x:nx,z:nz}=walkPark([...blockers,...visitorFootprints()],x,z,dx,dz,y);
    if(y>1.28)return [nx,nz];
    const blocked=(x,z)=>gates.some(gate=>gate.blocks(x,z,.29));
    const nextX=blocked(nx,z)?x:nx;
    return [nextX,blocked(nextX,nz)?z:nz];
  };
  function nearbyVisitor(x,z){
    let nearest, range=2.6;
    for(const guest of visitors){
      const distance=Math.hypot(guest.person.position.x-x,guest.person.position.z-z);
      if(distance<range){nearest=guest;range=distance;}
    }
    return nearest?{name:nearest.name,line:nearest.line??"You can take the stations in any order. Follow the paths between them to find a quick route."}:null;
  }
  return {build,show,walk,tickVisitors,nearbyVisitor,setCoins,vertical:(x,z,y,next)=>parkVertical(blockers,x,z,y,next),angle:()=>azimuth,faceGate:()=>{azimuth=0;},orbit:dx=>{azimuth-=dx*.008;},zoom:dy=>{zoom=THREE.MathUtils.clamp(zoom+dy*.01,6,16);}};
}
