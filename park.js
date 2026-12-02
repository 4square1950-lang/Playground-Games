import { createParkRenderer } from "./park3d.js";

const $ = (selector) => document.querySelector(selector);
const canvas = $("#park");
const equipment = [
  { name: "Balance bridge", type: "balance", tint: "#c89552", hint: "Hold E until you cross the bridge." },
  { name: "Synchronized swings", type: "swing", tint: "#517d85", hint: "Swing with your partner. Tap E in the gold zone on three different cycles." },
  { name: "Tower steps", type: "climb", tint: "#b97057", hint: "Tap E four times to climb the play tower steps." },
  { name: "Monkey bars", type: "bars", tint: "#517d85", hint: "Hold E and press Space three times to reach across the bars." },
  { name: "Tower slide", type: "slide", tint: "#b97057", hint: "Hold E to climb the ladder and ride the slide." },
  { name: "Crawl tunnel", type: "tunnel", tint: "#677c59", hint: "Hold E to duck and crawl through the tunnel." },
  { name: "Stepping pods", type: "logs", tint: "#977350", hint: "Press Space for three jumps across the logs." },
  { name: "Seesaw", type: "seesaw", tint: "#c89552", hint: "Tap E when the timing bar reaches the gold zone. Hit twice." }
];
const TOUR_TESTING = true;
const COURSE_LAYOUT = 2;
const courses = [
  ["circuit","Park Circuit","A neighborhood playground with a clear route around the central lawn.",120,[0,1,2,3,4,5,6,7],"park","#aac3bf","#728b63","#7d946c","#b0a58a","#4b523e","#6c8049"],
  ["willow","Willow Yard","Walk the willow paths and cross the connected tower bridge.",113,[5,4,7,6,3,2,0,1],"park","#bfcbc0","#749269","#8ba079","#aa9f87","#55584a","#638250"],
  ["quayside","Quayside Playpark","A riverfront run across an open lawn and waterfront stations.",106,[1,3,5,7,2,0,4,6],"water","#b4ced4","#67876f","#7a9a80","#b8ad91","#42616a","#67884e"],
  ["brickworks","Brickworks Commons","A compact play tower connects the steps, bridges, bars, and slide.",101,[6,2,4,0,7,3,1,5],"city","#b3b8b8","#748568","#8d9a76","#b3a38e","#55545c","#708050"],
  ["cedar","Cedar Ridge","The course wraps around a hillside recreation area.",98,[3,5,1,6,2,7,4,0],"ridge","#b5c5c6","#6b8465","#78906b","#ac9c89","#555d50","#656c49"],
  ["marsh","Marsh Boardwalk","Cut across the paths or take the longer route beside the water.",94,[2,6,0,4,1,5,7,3],"water","#c1cbd3","#637e76","#739188","#aa9d7d","#486167","#657a4d"],
  ["foundry","Foundry Green","An evening course below the old factory skyline.",90,[4,0,6,2,5,1,3,7],"city","#c6afa3","#6f826c","#849677","#a59b87","#5c5659","#697a4c","#ffc98b",2.15],
  ["orchard","Orchard Loop","Work through the equipment on two sides of an old orchard.",86,[7,6,5,4,3,2,1,0],"park","#c6c2ac","#77855d","#8f9b6c","#b9aa88","#655847","#7b854d","#ffdaa1",2.4],
  ["overlook","The Overlook","An exposed hilltop run with a demanding qualifying time.",82,[1,7,2,5,0,4,3,6],"ridge","#b6c4cf","#6e8784","#78958c","#aca998","#526768","#5e795e"],
  ["final","Sunset Finals","The last circuit rewards a clean route and well-timed equipment.",78,[4,2,6,0,5,7,3,1],"city","#c4a9a0","#75866e","#8b9478","#bca48a","#605950","#7d875d","#ffc38c",2.4],
].map(([id,name,description,par,order,backdrop,sky,grass,field,path,edge,leaf,sun,light]) =>
  ({id,name,description,par,order,backdrop,sky,grass,field,path,edge,leaf,sun,light}));
const start = { x: 19, z: 27.4 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const keys = new Set();
const defaultSettings = { camera:"follow", shadows:true };
const state = { x:start.x, z:start.z, lift:0, stride:0, time:0, begun:0, running:false,
  stations:new Set(), near:-1, activity:null, view:"home", mode:"single", records:[],
  profile:{name:"Player 1",bio:"",kit:"#c86652",passes:{},training:[],xp:0,coins:0,points:0,found:[]},
  inside:true,
  settings:{...defaultSettings}, vy:0, grounded:true, vx:0, vz:0, course:0, markers:equipment, tour:0, local:null, pausedAt:null };
const savedKey = "playgroundParkCircuit1";
try {
  const saved = JSON.parse(localStorage.getItem(savedKey));
  if (typeof saved?.name === "string") state.profile.name = saved.name;
  if (saved?.profile && typeof saved.profile.name === "string") {
    const profile = saved.profile;
    state.profile = {
      name: profile.name.slice(0,64) || "Player 1",
      handle: typeof profile.handle==="string"?profile.handle.slice(0,64):"",
      mascot: typeof profile.mascot==="string"?profile.mascot:"",
      video: typeof profile.video==="string"?profile.video:"",
      handleChanged: Number(profile.handleChanged)||0,
      bio: typeof profile.bio==="string"?profile.bio.slice(0,1000):"",
      kit: /^#[0-9a-f]{6}$/i.test(profile.kit)?profile.kit:"#c86652",
      passes: profile.passes && typeof profile.passes==="object" ? profile.passes : {},
      training: Array.isArray(profile.training)?profile.training:[],
      xp: Number.isFinite(profile.xp) ? Math.max(0,profile.xp) : 0,
      coins: Math.max(0,Number(profile.coins)||0),
      points: Math.max(0,Number(profile.points)||0),
      found: Array.isArray(profile.found)?profile.found.filter(id=>typeof id==="string"):[],
    };
  }
  if(Array.isArray(saved?.records))state.records=saved.records.filter((row)=>typeof row.name==="string"&&Number.isFinite(row.time)).map((row)=>({
    ...row, park: courses.some(({id})=>id===row.park)?row.park:courses[0].id,
    playerKey: row.playerKey || (row.name===state.profile.name?"profile":row.name.toLocaleLowerCase())
  }));
  if(!saved?.profile)state.profile.xp=state.records.filter((row)=>row.playerKey==="profile"&&row.finished).length*100;
  if(saved?.settings){
    state.settings.camera=["wide","first"].includes(saved.settings.camera)?saved.settings.camera:"follow";
    state.settings.shadows=saved.settings.shadows!==false;
  }
} catch {}
let stage;
try { stage=createParkRenderer(canvas); } catch {
  $("#webglNotice").hidden=false;
  for(const button of document.querySelectorAll("[data-mode],#tourEnter"))button.disabled=true;
}
function saveRun() {
  try { localStorage.setItem(savedKey,JSON.stringify({name:state.profile.name,profile:state.profile,records:state.records,settings:state.settings})); } catch {}
}
const finishedCourse = (course) => Number.isFinite(state.profile.passes[course.id]) && state.profile.passes[course.id] > 0;
const unlocked = (i) => TOUR_TESTING || i===0 || finishedCourse(courses[i-1]);
let markers = state.markers;
const coinLocations=[[19,35],[19,31.6],[19,27],[15.7,27],[22.5,27],[19,24],[18.8,5],[19,1.5]];
function parkCoins(){
  return coinLocations.map(([x,z],index)=>({x,z,id:courses[state.course].id+':'+index}));
}
function paintWallet(){
  $("#parkWallet").textContent=state.profile.coins+" coins · "+state.profile.points+" pts";
}
function collectParkCoins(){
  if(state.lift>1.25)return;
  for(const coin of parkCoins()){
    if(state.profile.found.includes(coin.id)||Math.hypot(coin.x-state.x,coin.z-state.z)>.90)continue;
    state.profile.found.push(coin.id);state.profile.coins+=1;state.profile.points+=25;state.profile.xp+=15;
    paintWallet();saveRun();
    $("#courseStatus").textContent="+1 coin · +25 points";
    window.clearTimeout(coinNotice);
    coinNotice=window.setTimeout(()=>{
      if(state.view==="play")$("#courseStatus").textContent=state.running?"Run in progress":state.inside?"Free roam":"Outside the park";
    },1650);
  }
}
let coinNotice;
function activateCourse(index) {
  const course=courses[index];
  state.course=index;
  const [horizontal,vertical,wing,side] = course.order;
  const x=17+(horizontal%3-1)*3.5, z=13+(vertical%3-1)*2.1;
  const locations=[
    [x-3.5,z,0,1.2], [wing%2?11:28,7+side%3,0,1.8],
    [x,z+3.05,0,1.96], [x-1.7,z-3.25,-1.65,1.1],
    [x+3.0,z,1.68,1.05], [x,z+.16,2.21,1.19],
    [x-7.15,z+.22,-1.45,1.25], [32,21+side%3,0,1.62],
  ];
  markers=equipment.map((station,i)=>{
    const [x,z,ox,oz]=locations[i];
    return {...station,x,z,entryX:x+ox,entryZ:z+oz};
  });
  state.markers=markers;
  stage?.build(course,markers,{x,z});
  $("#courseTitle").textContent=course.name;
  state.stations.clear();
  renderProgress();
}
function runnerName() { return state.local?.players[state.local.index] || state.profile.name; }
function updateModeLabel() {
  $("#runnerDisplay").textContent=runnerName();
  $("#courseMode").textContent=state.mode==="campaign"?"Campaign · Target "+clock(courses[state.course].par)
    :state.mode==="training"?"Training · Free practice":state.mode==="local"?"Local multiplayer · Player "+(1+state.local.index)+" of 2":"Single player · Time trial";
}
function clock(seconds) {
  const cents = Math.floor(Math.max(0, seconds) * 100);
  return Math.floor(cents / 6000) + ":" + String(Math.floor(cents / 100) % 60).padStart(2, "0") + "." + String(cents % 100).padStart(2, "0");
}
function renderProgress() {
  $("#courseProgress").textContent = state.stations.size + " / " + markers.length + " stations";
  [...$("#stations").children].forEach((item, index) => {
    const done = state.stations.has(index);
    item.classList.toggle("done", done);
    item.firstChild.textContent = done ? "✓" : index + 1;
  });
}
for (const [index, station] of markers.entries()) {
  const row = document.createElement("li"), symbol = document.createElement("span");
  symbol.textContent = index + 1;
  row.append(symbol, document.createTextNode(station.name));
  $("#stations").append(row);
}
function resetRunner() {
  state.x=start.x; state.z=start.z; state.lift=0;state.vy=0;state.grounded=true; state.vx=0; state.vz=0;
  state.near=-1;state.activity=null;state.time=0;state.pausedAt=null;state.inside=true;keys.clear();
}
function beginRun() {
  if(!stage || state.running || state.mode==="training" || !state.inside)return;
  resetRunner();
  state.stations.clear();
  state.running=true;
  state.begun=performance.now();
  $("#start").hidden=true; $("#abort").hidden=false;
  $("#courseStatus").textContent="Run in progress";
  $("#courseHint").textContent="Complete all eight stations in any order.";
  renderProgress(); canvas.focus({preventScroll:true});
}
const photoKey = 'park-circuit.credits-stills';
let parkStills = [];
try {
  const saved = JSON.parse(localStorage.getItem(photoKey) || '[]');
  if (Array.isArray(saved)) parkStills = saved.filter((item) => item?.src?.startsWith('data:image/jpeg;base64,'));
} catch {}
function saveParkStill(park) {
  try {
    stage.show(state, 'play', performance.now());
    const copy = document.createElement('canvas');
    copy.width = 720;
    copy.height = Math.round(720 * canvas.height / canvas.width);
    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height);
    const caption = park.name + ' · ' + clock(state.time);
    parkStills = [{ src: copy.toDataURL('image/jpeg', .81), caption, park: park.id }, ...parkStills.filter((item) => item.park !== park.id)].slice(0, 6);
    localStorage.setItem(photoKey, JSON.stringify(parkStills));
  } catch {}
}
function unlockParkCredits() {
  $("#parkCreditsButton").hidden = !courses.every(finishedCourse);
}
function finishRun(completed, showResult = true) {
  if(!state.running)return;
  state.time=( (state.pausedAt ?? performance.now()) - state.begun)/1000;
  const park=courses[state.course], name=runnerName();
  const playerKey=state.mode==="local"&&state.local.index===1 ? "guest:"+name.toLocaleLowerCase() : "profile";
  const record={name,playerKey,park:park.id,mode:state.mode,layout:COURSE_LAYOUT,time:state.time,finished:completed,count:state.stations.size,date:Date.now()};
  state.records.unshift(record);
  state.records.length=Math.min(state.records.length,1000);
  state.running=false;state.activity=null;state.lift=0;state.pausedAt=null;
  if(state.mode==="local") state.local.results.push(record);
  let extra="";
  let qualified=false;
  if(playerKey==="profile" && completed){
    state.profile.xp+=100;
    if(state.mode==="campaign" && state.time<=park.par){
      qualified=true;
      const repeat=finishedCourse(park);
      state.profile.passes[park.id]=Math.min(state.time,state.profile.passes[park.id]||Infinity);
      if(!repeat)state.profile.xp+=200;
      saveParkStill(park);
      unlockParkCredits();
      extra=courses.every(finishedCourse)?"Park Tour complete.":TOUR_TESTING?"Qualified · Result saved.":"Qualified · Next park unlocked.";
    }else if(state.mode==="campaign")extra="Finish within "+clock(park.par)+" to unlock the next park.";
  }
  saveRun();
  $("#start").hidden=false;$("#abort").hidden=true;
  $("#courseStatus").textContent=completed?"Circuit complete":"Run ended";
  $("#courseHint").textContent=completed?"Finish time "+clock(state.time):"Run recorded as unfinished.";
  if(!showResult)return;
  $("#resultsMode").textContent=park.name;
  $("#resultTitle").textContent=completed?"Circuit complete":"Run ended";
  $("#resultDetail").textContent=name+" · "+(completed?clock(state.time):state.stations.size+" / "+markers.length+" stations");
  $("#resultNext").textContent=qualified&&state.course<courses.length-1?"Next park":"Try again";
  $("#resultNext").dataset.action=qualified&&state.course<courses.length-1?"next":"retry";
  if(state.mode==="local"){
    const session=state.local;
    if(session.index===0){
      extra=session.players[1]+" is up next.";
      $("#resultNext").textContent="Pass to "+session.players[1];$("#resultNext").dataset.action="pass";
    }else{
      $("#resultTitle").textContent="Two-player results";
      const contenders=session.results.filter((row)=>row.finished).sort((a,b)=>a.time-b.time);
      $("#resultDetail").textContent=session.results.map((row)=>row.name+" · "+(row.finished?clock(row.time):"DNF")).join(" | ");
      extra=contenders.length ? contenders.length===2&&Math.floor(contenders[0].time*100)===Math.floor(contenders[1].time*100)?"Tie":contenders[0].name+" wins" : "No finishers";
      $("#resultNext").textContent="New round";$("#resultNext").dataset.action="new";
    }
  }
  $("#resultExtra").textContent=extra;
  $("#results").showModal();
}
$("#start").addEventListener("click",beginRun);
$("#abort").addEventListener("click",()=>finishRun(false));
function startStation(index) {
  const station = markers[index];
  state.activity = { index, stage: 0, meter: 0, taps: 0, age: 0, lastCycle: -1 };
  state.x = station.x; state.z = station.z;
  state.lift = 0; state.vy=0;state.grounded=true; state.vx = 0; state.vz = 0;
  $("#courseHint").textContent = station.hint;
}
function completeStation() {
  const index = state.activity.index;
  const station = markers[index];
  state.activity = null; state.lift = 0; state.vy=0;state.grounded=true;
  state.x = station.entryX; state.z = station.entryZ;
  if (state.mode==="training") {
    if (!state.profile.training.includes(station.type)) {
      state.profile.training.push(station.type);state.profile.xp+=25;saveRun();
    }
    state.stations.add(index);renderProgress();
  }
  if (state.running) {
    state.stations.add(index);
    renderProgress();
    if (state.stations.size === markers.length) { finishRun(true); return; }
  }
  $("#courseStatus").textContent = station.name + (state.running ? " complete" : " practiced");
  $("#courseHint").textContent = state.running ? "Choose another station." : state.mode==="training"?"Move to another station and practise its controls.":"Start a timed run to save your result.";
}
function missStation(note) {
  const station=markers[state.activity.index];
  state.activity = null; state.lift = 0; state.vy=0;state.grounded=true;
  state.x=station.entryX;state.z=station.entryZ;
  $("#courseStatus").textContent = "Try again";
  $("#courseHint").textContent = note;
}
function activityKey(code) {
  const current = state.activity;
  if (!current) {
    if (code === "KeyE" && state.near >= 0 && (!state.running || !state.stations.has(state.near))) startStation(state.near);
    else if (code === "Space" && state.grounded) {state.vy=5.25;state.grounded=false;}
    return;
  }
  const station = markers[current.index];
  if (code === "Escape") { missStation("Left the station. Press E to try again."); return; }
  if (station.type === "climb" && code === "KeyE") current.taps += 1;
  if (station.type === "swing" && code === "KeyE") {
    const cycle=Math.floor(current.age*.68);
    if(current.meter>=.58 && current.meter<=.82 && current.lastCycle!==cycle){
      current.lastCycle=cycle;current.taps+=1;
    }
  }
  if (station.type === "logs" && code === "Space" && current.stage <= 0) {
    current.taps += 1; current.stage = .46;
  }
  if (station.type === "bars" && code === "Space" && keys.has("KeyE") && current.stage <= 0) {
    current.taps += 1; current.stage = .35;
  }
  if (station.type === "seesaw" && code === "KeyE") {
    if (current.age > .12 && current.meter >= .58 && current.meter <= .82) { current.taps += 1; current.age = 0; }
    else { current.taps = 0; current.age = 0; }
  }
}

function updateStation(dt) {
  const act = state.activity;
  const station = markers[act.index];
  act.age += dt; act.stage -= dt;
  const held = keys.has("KeyE");
  switch (station.type) {
    case "balance":
    case "slide":
    case "tunnel":
      if (!held) { missStation("Hold E until you finish."); return; }
      act.meter = Math.min(1, act.meter + dt / (station.type === "slide" ? 2.2 : 2.5));
      state.x = station.x - 1.68 + act.meter * 3.36;
      if (station.type === "slide") {
        state.x = station.x - 1.24 + act.meter * 3.22;
        state.lift = 2.13 - act.meter*1.75;
      }
      if (station.type === "balance") state.lift = 1.6 + act.meter*.52;
      if (act.meter >= 1) completeStation();
      break;
    case "swing": {
      act.meter=(act.age*.68)%1;
      const lag=.83*(1-Math.min(3,act.taps)/3);
      const angle=Math.sin(act.age*.68*Math.PI*2+lag)*.56;
      state.lift=.62+(1-Math.cos(angle))*2.15;
      state.z=station.z-Math.sin(angle)*2.15;
      if(act.taps>=3)completeStation();
      break;
    }
    case "climb":
      act.meter = clamp(act.taps / 4, 0, 1);
      state.z=station.z+1.42-act.meter*2.72;
      state.lift = act.meter * 2.12;
      if (act.taps >= 4) completeStation();
      break;
    case "logs":
    case "bars": {
      if (station.type === "bars" && !held) { missStation("Keep holding E as you move along the bars."); return; }
      const duration = station.type === "bars" ? .35 : .46;
      const phase = 1 - Math.max(0, act.stage) / duration;
      act.meter = clamp((act.taps - (1 - phase)) / 3, 0, 1);
      state.x = station.x - 1.7 + act.meter * 3.4;
      state.lift = (station.type === "bars" ? 1.25 : .3) + (act.stage > 0 ? Math.sin(phase * Math.PI) * .72 : 0);
      if (act.taps >= 3 && act.stage <= 0) completeStation();
      break;
    }
    case "seesaw":
      act.meter = (act.age * .73) % 1;
      state.lift = .4 + Math.sin(act.age * 4) * .25;
      if (act.taps >= 2) completeStation();
      break;
  }
}

function talkToParkVisitor(){
  const guest=stage?.nearbyVisitor(state.x,state.z);
  if(!guest||$("#parkTalk").open)return false;
  $("#parkTalkName").textContent=guest.name;
  $("#parkTalkLine").textContent=guest.line;
  $("#parkTalk").showModal();keys.clear();return true;
}
$("#parkTalkPrompt").addEventListener("click",talkToParkVisitor);
$("#parkTalk").addEventListener("close",()=>canvas.focus({preventScroll:true}));
function bindPress(code) {
  if (keys.has(code)) return;
  keys.add(code);
  if(code==="KeyE"&&state.near<0&&!state.activity&&!state.running&&talkToParkVisitor())return;
  activityKey(code);
}
const controlCodes = new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space","KeyE","Escape"]);
window.addEventListener("keydown", (event) => {
  if (state.view !== "play" || !controlCodes.has(event.code) || document.querySelector("dialog[open]") || event.target.matches?.("input,select,button,textarea")) return;
  if (event.code==="Escape" && !state.activity) { event.preventDefault(); openPause(); return; }
  event.preventDefault(); bindPress(event.code);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());
for (const button of document.querySelectorAll("[data-key]")) {
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault(); button.setPointerCapture(e.pointerId); bindPress(button.dataset.key);
  });
  button.addEventListener("lostpointercapture", () => keys.delete(button.dataset.key));
}

function update(dt, now) {
  if (state.running) state.time = (now - state.begun) / 1000;
  stage?.tickVisitors(dt,state);
  if (state.activity) { updateStation(dt); return; }
  const horizontal = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const vertical = Number(keys.has("KeyS") || keys.has("ArrowDown")) - Number(keys.has("KeyW") || keys.has("ArrowUp"));
  const scale = 7.1 / (Math.hypot(horizontal, vertical) || 1);
  const ease = Math.min(1, dt * 13);
  const yaw=stage?.angle() ?? 0;
  const sine=Math.sin(yaw), cosine=Math.cos(yaw);
  state.vx+=((horizontal*cosine+vertical*sine)*scale-state.vx)*ease;
  state.vz+=((vertical*cosine-horizontal*sine)*scale-state.vz)*ease;
  const movement=stage?.walk(state.x,state.z,state.vx*dt,state.vz*dt,state.lift);
  if(movement){
    const [nextX,nextZ]=movement;
    if(nextX===state.x)state.vx=0;
    if(nextZ===state.z)state.vz=0;
    state.x=nextX;
    state.z=nextZ;
  }
  const inside=state.x>0&&state.x<38&&state.z>0&&state.z<30;
  if(inside!==state.inside){
    state.inside=inside;
    $("#start").disabled=!inside;
    if(!state.running){
      $("#courseStatus").textContent=inside ? "Inside the park" : "Outside the park";
      $("#courseHint").textContent=inside?"Follow the numbered stations or start a run.":"Enter through the open gate to reach the course.";
    }
  }
  const speed=Math.hypot(state.vx,state.vz);
  if (speed > .18) state.stride += speed * dt * 2.1;
  state.vy-=14.5*dt;
  const verticalMove=stage?.vertical(state.x,state.z,state.lift,state.lift+state.vy*dt);
  if(verticalMove){
    state.lift=verticalMove.y;state.grounded=verticalMove.grounded;
    if(verticalMove.hit)state.vy=0;
  }
  let closest = -1, distance = 2.05;
  for (const [index, station] of markers.entries()) {
    if (state.running && state.stations.has(index)) continue;
    const gap=Math.hypot(state.x-station.entryX,state.z-station.entryZ);
    if (gap < distance) { closest = index; distance = gap; }
  }
  collectParkCoins();
  const guest=closest<0&&!state.activity&&!state.running?stage?.nearbyVisitor(state.x,state.z):null;
  const talk=$("#parkTalkPrompt");talk.hidden=!guest;
  if(guest)talk.textContent="Talk to "+guest.name+" · E";
  if (closest === state.near) return;
  state.near = closest;
  if (closest >= 0) $("#courseHint").textContent = "Press E at " + markers[closest].name + ". " + markers[closest].hint;
  else if (state.running) $("#courseHint").textContent = "Choose any remaining station.";
}

let dragging;
canvas.addEventListener("pointerdown", (event)=>{
  if(state.view!=="play")return;
  dragging=event.clientX; canvas.setPointerCapture(event.pointerId);
  canvas.focus({preventScroll:true});
});
canvas.addEventListener("pointermove",(event)=>{
  if(dragging===undefined)return;
  stage?.orbit(event.clientX-dragging);dragging=event.clientX;
});
canvas.addEventListener("lostpointercapture",()=>{dragging=undefined;});
canvas.addEventListener("wheel",(event)=>{
  if(state.view==="play"){event.preventDefault();stage?.zoom(event.deltaY);}
},{passive:false});

function showActivity() {
  const current=state.activity;
  $("#activityHud").hidden=!current;
  if(!current)return;
  const station=markers[current.index];
  const timing=station.type==="swing" || station.type==="seesaw";
  $("#activityTitle").textContent=station.type==="swing"?station.name+" · "+current.taps+" / 3":station.name;
  $("#activityTarget").hidden=!timing;
  const bar=$("#activityMeter");
  bar.classList.toggle("timing",timing);
  bar.style.left=timing?(current.meter*100)+"%":"0";
  bar.style.width=timing?"3px":(current.meter*100)+"%";
}

function aggregates(parkId) {
  const results = new Map();
  for(const run of state.records){
    if(parkId&&(parkId!==run.park||run.layout!==COURSE_LAYOUT))continue;
    const key=run.playerKey;
    const row=results.get(key)||{name:key==="profile"?state.profile.name:run.name,key,wins:0,losses:0,best:Infinity,total:0};
    if(run.finished){row.wins+=1;row.best=Math.min(row.best,run.time);row.total+=run.time;}
    else row.losses+=1;
    results.set(key,row);
  }
  if(!results.size)results.set("profile",{name:state.profile.name,key:"profile",wins:0,losses:0,best:Infinity,total:0});
  return [...results.values()];
}
function addRow(host, values) {
  const row = document.createElement("tr");
  for (const value of values) { const cell = document.createElement("td");cell.textContent=value;row.append(cell); }
  host.append(row);
}
function showStats() {
  const people=aggregates(), picker=$("#statsPlayer");
  const previous=picker.value||"profile";
  picker.replaceChildren();
  for (const {name,key} of people) picker.add(new Option(name,key));
  const active=people.find(({key})=>key===previous)||people[0];
  picker.value=active.key;
  const stats=$("#statCards");stats.replaceChildren();
  for(const [name,value] of [["Runs",active.wins+active.losses],["Finishes",active.wins],["Best time",Number.isFinite(active.best)?clock(active.best):"—"],["Average finish",active.wins?clock(active.total/active.wins):"—"]]){
    const row=document.createElement("div"),label=document.createElement("dt"),val=document.createElement("dd");
    label.textContent=name;val.textContent=value;row.append(label,val);stats.append(row);
  }
  const body=$("#runHistory");body.replaceChildren();
  const recent=state.records.filter(({playerKey})=>playerKey===active.key).slice(0,20);
  for(const run of recent)addRow(body,[new Date(run.date).toLocaleDateString(),courses.find(({id})=>run.park===id)?.name || "Park Circuit",run.finished?"Finished":"DNF",run.count+" / "+markers.length,clock(run.time)]);
  if(!recent.length)addRow(body,["—","—","No runs yet","—","—"]);
}
function showStandings(){
  const body=$("#rankRows");body.replaceChildren();
  const rows=aggregates($("#standingsPark").value).filter((row)=>row.wins||row.losses).sort((a,b)=>a.best-b.best||b.wins-a.wins||a.losses-b.losses||a.name.localeCompare(b.name));
  for(const [index,row] of rows.entries())addRow(body,[Number.isFinite(row.best)?index+1:"—",row.name,Number.isFinite(row.best)?clock(row.best):"—",row.wins,row.losses,row.wins*3]);
  if(!rows.length)addRow(body,["—","No recorded runs","—","—","—","—"]);
}
function statCards(host,entries) {
  host.replaceChildren();
  for(const [label,value] of entries){
    const card=document.createElement("div"),term=document.createElement("dt"),data=document.createElement("dd");
    term.textContent=label;data.textContent=value;card.append(term,data);host.append(card);
  }
}
const profileButton=(name,fn)=>{const button=document.createElement("button");button.type="button";button.textContent=name;button.onclick=fn;return button;};
const profileLine=value=>{const line=document.createElement("p");line.textContent=value;return line;};
const parkMascots="🦊 🐼 🐯 🦁 🐸 🐷 🐨 🐰 🐲 🦄 🦉 🐺 🐻 🐧 🦋 🐙 🦕 🐠 🦜 🦩 🐬 🦈 🐢 🦝 🐭 🐱 🐶 🐮 🦅 🐴 🐘 🦔".split(" ");
let pickedMascot="";
const parkDirectory=["Emery Park","Mika Desai","Casey Brooks","Riley Tan","Jules Nguyen","Sam Vale","Avery Singh","Drew Soto"];
function showProfile() {
  const profile=state.profile;
  const xp=profile.xp;
  const level=Math.floor((Math.sqrt(1+8*xp/1000)-1)/2);
  const current=xp-500*level*(level+1), targetXP=(level+1)*1000;
  const ranks=aggregates().find(({key})=>key==="profile");
  const passed=courses.filter(finishedCourse).length;
  $("#profileName").textContent=profile.name;
  $("#profileAvatar").textContent=profile.mascot||profile.name.trim().split(/\s+/).slice(0,2).map((word)=>word[0]?.toUpperCase()).join("");
  $("#profileAvatar").parentElement.style.backgroundColor=profile.kit;
  const handle=$("#profileHandle");handle.replaceChildren();
  if(profile.handle)handle.textContent="@"+profile.handle;
  if(profile.video){const link=document.createElement("a");link.href=profile.video;link.rel="noopener noreferrer";link.target="_blank";link.textContent="YouTube channel";handle.append(" ",link);}
  $("#parkProfileSocial").replaceChildren(SportProfileSocial.create("playground",parkDirectory,profile.name));
  const tabs=$("#parkProfileTabs"), detail=$("#parkProfileDetail"), stats=$("#parkProfileStats");
  const panels={
    Stats:()=>[],
    Items:()=>[profileLine("Completed equipment drills"),...profile.training.map(type=>profileLine(equipment.find(item=>item.type===type)?.name||type))],
    Campaign:()=>[profileLine(passed+" / "+courses.length+" parks qualified"),profileButton("Open Park Tour",()=>go("campaign"))],
    Recordings:()=>parkStills.length?parkStills.map(({src,caption},index)=>{
      const link=document.createElement("a");link.href=src;link.download="park-"+(index+1)+".jpg";link.textContent=caption||"Download course photo "+(index+1);return link;
    }):[profileLine("No course photos saved. Finish a course to capture one.")],
  };
  tabs.replaceChildren(...Object.entries(panels).map(([label,render])=>profileButton(label,()=>{
    for(const tab of tabs.children)tab.setAttribute("aria-pressed",String(tab.textContent===label));
    stats.hidden=label!=="Stats";detail.hidden=label==="Stats";detail.replaceChildren(...render());
  })));
  tabs.firstElementChild.click();
  $("#profileBio").textContent=profile.bio;

  $("#profileXpLabel").textContent="Level "+level+" · "+current+" / "+targetXP+" XP";
  $("#profileXp").value=current;$("#profileXp").max=targetXP;
  statCards($("#profileStats"),[["Runs",(ranks?.wins??0)+(ranks?.losses??0)],["Finishes",ranks?.wins??0],["Tour stops",passed+" / "+courses.length],["Training",profile.training.length+" / "+equipment.length],["Coins",profile.coins],["Exploration points",profile.points],["Total XP",xp]]);
  const trophies=$("#profileTrophies");trophies.replaceChildren();
  for(const [name,earned,condition] of [
    ["First Finish",Boolean(ranks?.wins),"Finish a time trial"],
    ["Tour Debut",passed>0,"Qualify at the first park"],
    ["Halfway",passed>=5,"Qualify at five parks"],
    ["Park Tour Champion",passed===courses.length,"Qualify at every park"],
    ["All-rounder",profile.training.length===equipment.length,"Complete every training station"],
  ]){
    const card=document.createElement("div"), title=document.createElement("b"),detail=document.createElement("small");
    card.classList.toggle("earned",earned); title.textContent=name;detail.textContent=earned?"Earned":condition;
    card.append(title,detail);trophies.append(card);
  }
}
function showTour() {
  const passed=courses.filter(finishedCourse).length;
  $("#tourProgress").textContent=passed+" / "+courses.length+" parks qualified"+(TOUR_TESTING?" · All parks open for testing":"");
  const list=$("#tourStops");list.replaceChildren();
  for(const [index,park] of courses.entries()){
    const item=document.createElement("li"),button=document.createElement("button");
    button.type="button";button.setAttribute("aria-pressed",String(index===state.tour));
    const number=document.createElement("span"),title=document.createElement("b"),status=document.createElement("small");
    number.textContent=String(index+1).padStart(2,"0");title.textContent=park.name;
    status.textContent=finishedCourse(park)?"Qualified":TOUR_TESTING?"Test access":unlocked(index)?"Open":"Locked";
    button.append(number,title,status);
    button.addEventListener("click",()=>{state.tour=index;showTour();list.children[index].firstChild.focus();});
    item.append(button);list.append(item);
  }
  const park=courses[state.tour];
  if(state.course!==state.tour)activateCourse(state.tour);
  $("#tourStopNumber").textContent="Stop "+(1+state.tour)+" / "+courses.length;
  $("#tourTitle").textContent=park.name;$("#tourDesc").textContent=park.description;
  statCards($("#tourDetails"),[["Qualifying time",clock(park.par)],["Personal best",finishedCourse(park)?clock(state.profile.passes[park.id]):"—"]]);
  $("#tourEnter").disabled=!stage||!unlocked(state.tour);
  $("#tourEnter").textContent=unlocked(state.tour)?"Enter park":"Qualify at the previous park";
}
function go(page) {
  if(state.view==="play" && page!=="play" && state.running) return openPause();
  if(page==='credits' && !courses.every(finishedCourse)) return;
  $("#parkCreditsFilm").creditsCleanup?.();
  state.view=page;keys.clear();
  document.body.classList.toggle("park-in-play",page==="play");
  window.scrollTo(0,0);
  for(const section of document.querySelectorAll("[data-page]"))section.hidden=section.dataset.page!==page;
  if(page==="home"){
    $("#heroViewport").prepend(canvas);
    resetRunner();
    if(state.course!==0)activateCourse(0);
  }
  if(page==="play"){$("#playViewport").prepend(canvas);paintWallet();}
  if(page==="profile"){
    resetRunner();$("#profileViewport").prepend(canvas);showProfile();
  }
  if(page==="campaign"){
    resetRunner();$("#tourViewport").prepend(canvas);showTour();
  }
  if(page==="credits") window.bindCreditsRoll($("#parkCreditsFilm"), {
    photos: parkStills, actual: [['Game development', 'Playground Games project'], ['3D rendering', 'Three.js contributors']],
  });
  if(page==="stats")showStats();
  if(page==="standings")showStandings();
  if(page==="settings"){
    $("#cameraSetting").value=state.settings.camera;
    $("#shadowSetting").checked=state.settings.shadows;
  }
}
function openPark(index,mode) {
  if(!stage)return;
  state.mode=mode;
  activateCourse(index);
  resetRunner();
  updateModeLabel();
  $("#courseStatus").textContent=mode==="training"?"Training":"Free roam";
  $("#courseHint").textContent=mode==="training"?"Walk up to any numbered station and press E to practise.":"Explore the park, then start a run when ready.";
  $("#start").hidden=mode==="training";$("#abort").hidden=true;
  stage.faceGate();
  stage.setCoins(parkCoins());
  $("#parkTalkPrompt").hidden=true;
  if(mode==="campaign"){state.x=19;state.z=36.7;state.inside=false;$("#courseStatus").textContent="Outside the park";$("#courseHint").textContent="Walk straight through the open gate to enter the park.";}
  $("#start").disabled=!state.inside;
  go("play");
  canvas.focus({preventScroll:true});
}
function openPause() {
  if($("#pauseMenu").open)return;
  state.pausedAt=performance.now();
  keys.clear();
  $("#pauseMenu").showModal();
}
$("#pauseMenu").addEventListener("close",()=>{
  if(state.pausedAt!==null&&state.running)state.begun+=performance.now()-state.pausedAt;
  state.pausedAt=null;
  if(state.view==="play")canvas.focus({preventScroll:true});
});
$("#pause").addEventListener("click",openPause);
$("#resume").addEventListener("click",()=>$("#pauseMenu").close());
$("#leavePark").addEventListener("click",()=>{
  if(state.running)finishRun(false,false);
  $("#pauseMenu").close();
  go(state.mode==="campaign"?"campaign":"home");
});
$("#resultBack").addEventListener("click",()=>{$("#results").close();go(state.mode==="campaign"?"campaign":"home");});
$("#resultNext").addEventListener("click",()=>{
  const action=$("#resultNext").dataset.action;
  $("#results").close();
  if(action==="next"){state.tour=state.course+1;go("campaign");return;}
  if(action==="pass"){state.local.index=1;updateModeLabel();}
  if(action==="new"){state.local.index=0;state.local.results=[];updateModeLabel();}
  beginRun();
});
$("#results").addEventListener("cancel",(event)=>event.preventDefault());
$("#statsPlayer").addEventListener("change",showStats);
$("#standingsPark").addEventListener("change",showStandings);
for(const course of courses) {
  $("#setupPark").add(new Option(course.name,course.id));
  $("#standingsPark").add(new Option(course.name,course.id));
}
unlockParkCredits();
for(const button of document.querySelectorAll("[data-go]"))button.addEventListener("click",()=>go(button.dataset.go));
for(const button of document.querySelectorAll("[data-mode]"))button.addEventListener("click",()=>{
  state.mode=button.dataset.mode;
  $("#setupTitle").textContent=button.textContent.trim().split("Practise")[0].trim();
  $("#guestLabel").hidden=state.mode!=="local";
  $("#setupHelp").textContent=state.mode==="local"?"Take turns on this device. Fastest finish wins."
    :state.mode==="training"?"Practise all eight types of equipment without the clock.":"Choose a park for a timed run or free roam.";
  go("setup");
});
$("#playSetup").addEventListener("submit",(event)=>{
  event.preventDefault();
  const index=courses.findIndex(({id})=>id===$("#setupPark").value);
  if(index<0)return;
  let guest=$("#guestName").value.trim()||"Player 2";
  if(guest.toLocaleLowerCase()===state.profile.name.toLocaleLowerCase())guest=(guest.slice(0,19)+" (2)");
  state.local=state.mode==="local"?{players:[state.profile.name,guest],index:0,results:[]}:null;
  openPark(index,state.mode);
});
$("#parkVenueAngle").addEventListener("change",(event)=>{ state.venueAngle=event.target.value; });
$("#tourEnter").addEventListener("click",()=>{
  if(!unlocked(state.tour))return;
  state.local=null;openPark(state.tour,"campaign");
});
$("#editProfile").addEventListener("click",()=>{
  pickedMascot=state.profile.mascot||"";
  const options=$("#parkMascots");
  options.replaceChildren(...parkMascots.map((mascot,index)=>{
    const option=profileButton(mascot,()=>{
      pickedMascot=mascot;
      for(const button of options.children)button.setAttribute("aria-pressed",String(button===option));
    });
    option.setAttribute("aria-label","Mascot "+(index+1));
    option.setAttribute("aria-pressed",String(mascot===pickedMascot));return option;
  }));
  $("#parkHandle").value=state.profile.handle||"";
  $("#parkYouTube").value=state.profile.video||"";
  $("#parkIdentityStatus").textContent="";
  $("#profileEditName").value=state.profile.name;$("#profileEditBio").value=state.profile.bio;
  $("#profileEditor").showModal();
});
$("#editCancel").addEventListener("click",()=>$("#profileEditor").close());
$("#profileEditForm").addEventListener("submit",(event)=>{
  event.preventDefault();
  const name=$("#profileEditName").value.trim();
  if(!name)return;
  const handle=$("#parkHandle").value.trim(), video=$("#parkYouTube").value.trim(), status=$("#parkIdentityStatus");
  const previous=state.profile.handle||"";
  if(handle!==previous&&Date.now()-(state.profile.handleChanged||0)<604800000){status.textContent="You can change your username once every seven days.";return;}
  if(video){try{const url=new URL(video);if(url.protocol!=="https:"||!["youtube.com","www.youtube.com"].includes(url.hostname)||!["/@","/channel/"].some(prefix=>url.pathname.startsWith(prefix)))throw Error();}catch{status.textContent="Enter an HTTPS YouTube channel link.";return;}}
  if(handle!==previous)state.profile.handleChanged=Date.now();
  state.profile.handle=handle;state.profile.video=video;state.profile.mascot=pickedMascot;
  state.profile.name=name;state.profile.bio=$("#profileEditBio").value.trim();
  saveRun();$("#profileEditor").close();showProfile();
});
const parkStudio=$("#parkStudio");
$("#openParkStudio").addEventListener("click",()=>{
  parkStudio.returnValue="cancel";
  $("#parkStudioColor").value=state.profile.kit;
  state.studioColor=state.profile.kit;
  parkStudio.showModal();
});
$("#parkStudioColor").addEventListener("input",event=>{state.studioColor=event.target.value;});
parkStudio.addEventListener("close",()=>{
  if(parkStudio.returnValue==="save"){state.profile.kit=$("#parkStudioColor").value;saveRun();showProfile();}
  delete state.studioColor;
});
$("#cameraSetting").addEventListener("change",()=>{state.settings.camera=$("#cameraSetting").value;saveRun();});
$("#shadowSetting").addEventListener("change",()=>{state.settings.shadows=$("#shadowSetting").checked;saveRun();});
$("#resetSettings").addEventListener("click",()=>{state.settings={...defaultSettings};saveRun();go("settings");});

const guide=$("#guideStations");
for(const [index,event] of equipment.entries()){
  const card=document.createElement("article");card.className="record-panel";
  const label=document.createElement("p");label.className="kicker";label.textContent="Station "+(index+1);
  const heading=document.createElement("h2");heading.textContent=event.name;
  const tip=document.createElement("p");tip.textContent=event.hint;
  card.append(label,heading,tip);guide.append(card);
}
activateCourse(0);
state.tour=courses.findIndex((course)=>!finishedCourse(course));
if(state.tour<0)state.tour=courses.length-1;
let before=performance.now();
function frame(now){
  const dt=clamp((now-before)/1000,0,.055);before=now;
  if(state.view==="play"){
    if(state.pausedAt===null&&!$("#results").open)update(dt,now);
    stage?.show(state,"play",now);
    showActivity();
    const value=clock(state.time);if($("#clock").textContent!==value)$("#clock").textContent=value;
  }else if(["home","campaign","profile"].includes(state.view))stage?.show(state,state.view,now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
