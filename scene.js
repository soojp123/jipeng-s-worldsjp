import * as T from "./vendor/three.module.min.js";
import { makeStudio } from "./scene-model.js";
import { makeFrost } from "./frost.js";
import { makeSceneMotion } from "./scene-motion.js";

const canvas = document.querySelector("#world");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const status = document.querySelector("#status");
let renderer;

try {
  renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
} catch {
  status.textContent = "此设备无法显示 3D 场景。";
}

if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.19;
  createScene();
}

function createScene() {
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xdaf0ff,0x14263c,2.3));
  const key = new T.DirectionalLight(0xe3f6ff,3.2);
  key.position.set(-5,10,8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.left=-8; key.shadow.camera.right=8;
  key.shadow.camera.top=7; key.shadow.camera.bottom=-7;
  key.shadow.normalBias=.035;
  key.shadow.bias=-.00012;
  scene.add(key);
  const rim = new T.DirectionalLight(0x65bada,2.6);
  rim.position.set(6,4,-7);
  scene.add(rim);
  const fill = new T.DirectionalLight(0x92b4d8,.62);
  fill.position.set(7,3,4);
  scene.add(fill);

  const model = makeStudio(scene);
  const shards = makeFrost(scene);
  const motion = makeSceneMotion(scene,model.planet,shards);
  const camera = new T.PerspectiveCamera(40,1,.1,220);
  const target = new T.Vector3(.14,.18,-.10);
  const initial = new T.Spherical().setFromVector3(new T.Vector3(11.4,8.35,15.55));
  const currentOrbit = initial.clone();
  const desiredOrbit = initial.clone();
  const space = new T.Vector3();
  const fingers = new Map();
  const pointer = new T.Vector2();
  let width, height;
  let fit = 1;
  let heldId = null;
  let lastFrame = 0;
  let cursorMode;

  const computerAnchor = new T.Vector3(-2.55,2.09,-1.69);
  const computerScreen = new T.Vector3();
  function hitComputer(camera, point) {
    computerScreen.copy(computerAnchor).project(camera);
    canvas.dataset.computerPoint = `${computerScreen.x.toFixed(3)},${computerScreen.y.toFixed(3)},${computerScreen.z.toFixed(3)}`;
    return computerScreen.z < 1 && point.distanceTo(computerScreen) < .18;
  }

  const radioAnchor = new T.Vector3(-.62,1.05,1.21);
  const radioScreen = new T.Vector3();
  function hitRadio(camera, point) {
    radioScreen.copy(radioAnchor).project(camera);
    canvas.dataset.radioPoint = `${radioScreen.x.toFixed(3)},${radioScreen.y.toFixed(3)},${radioScreen.z.toFixed(3)}`;
    return radioScreen.z < 1 && point.distanceTo(radioScreen) < .09;
  }

  const probeAnchor = new T.Vector3(1.45,1.38,2.33);
  const probeScreen = new T.Vector3();
  function hitProbeDirect(camera, point) {
    probeScreen.copy(probeAnchor).project(camera);
    canvas.dataset.probePoint = `${probeScreen.x.toFixed(3)},${probeScreen.y.toFixed(3)}`;
    return probeScreen.z < 1 && point.distanceTo(probeScreen) < .13;
  }

  const bookshelfAnchor = new T.Vector3(3.35,1.66,-1.93);
  const bookshelfScreen = new T.Vector3();
  function hitBookshelf(camera, point) {
    bookshelfScreen.copy(bookshelfAnchor).project(camera);
    canvas.dataset.bookshelfPoint = `${bookshelfScreen.x.toFixed(3)},${bookshelfScreen.y.toFixed(3)},${bookshelfScreen.z.toFixed(3)}`;
    return bookshelfScreen.z < 1 && point.distanceTo(bookshelfScreen) < .18;
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    const nextFit = Math.max(1,1.13/camera.aspect);
    currentOrbit.radius *= nextFit/fit;
    desiredOrbit.radius *= nextFit/fit;
    fit = nextFit;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function resetView() {
    desiredOrbit.copy(initial);
    desiredOrbit.radius *= fit;
  }

  function distance(a,b) { return Math.hypot(a.x-b.x,a.y-b.y); }

  function rotate(dx,dy) {
    desiredOrbit.theta = T.MathUtils.clamp(desiredOrbit.theta - dx*.007,-.98,1.46);
    desiredOrbit.phi = T.MathUtils.clamp(desiredOrbit.phi - dy*.006,.51,1.5);
  }
  function zoom(multiplier) {
    desiredOrbit.radius = T.MathUtils.clamp(desiredOrbit.radius*multiplier,9.3*fit,28*fit);
  }

  function readPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
    motion.sample(pointer,performance.now()*.001);
  }

  canvas.addEventListener("pointerdown", event => {
    if (event.button!==0) return;
    readPointer(event);
    if (hitProbeDirect(camera,pointer)) {
      openPortfolio("interaction");
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (fingers.size===1 && motion.grab(camera,pointer)) {
      heldId = event.pointerId;
      return;
    }
    if (hitComputer(camera,pointer)) {
      openPortfolio("resume-cn");
      return;
    }
    if (hitRadio(camera,pointer)) {
      toggleAmbient();
      return;
    }
    if (fingers.size>1 && heldId!==null) {
      motion.release();
      heldId = null;
    }
    if (hitBookshelf(camera,pointer)) {
      openPortfolio("featured");
      return;
    }
  });
  canvas.addEventListener("pointermove", event => {
    const previous = fingers.get(event.pointerId);
    if (event.pointerType==="touch" && !previous) return;
    readPointer(event);
    hitProbeDirect(camera,pointer);
    canvas.dataset.computer = hitComputer(camera,pointer) ? "yes" : "no";
    canvas.dataset.bookshelf = hitBookshelf(camera,pointer) ? "yes" : "no";
    if (!previous) {
      canvas.dataset.radio = hitRadio(camera,pointer) ? "yes" : "no";
      return;
    }
    const current = {x:event.clientX,y:event.clientY};
    fingers.set(event.pointerId,current);
    if (heldId===event.pointerId) {
      motion.drag(camera,pointer);
    } else if (fingers.size===1) {
      rotate(current.x-previous.x,current.y-previous.y);
    } else if (fingers.size===2) {
      const other = [...fingers].find(([id])=>id!==event.pointerId)[1];
      const span = distance(current,other);
      if (span>8) zoom(distance(previous,other)/span);
    }
  });
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
    canvas.addEventListener(type,event=>{
      fingers.delete(event.pointerId);
      if (heldId===event.pointerId) {
        motion.release(type==="pointerup");
        heldId = null;
      }
      if (event.pointerType==="touch" && fingers.size===0) motion.leave();
    });
  }
  canvas.addEventListener("pointerleave",()=>motion.leave());
  window.addEventListener("blur",()=>{
    motion.leave();
    motion.release();
    fingers.clear();
    heldId = null;
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode===1 ? 16 : event.deltaMode===2 ? 130 : 1);
    zoom(Math.exp(T.MathUtils.clamp(delta,-120,120)*.002));
  }, {passive:false});
  canvas.addEventListener("dblclick",()=>resetView());
  canvas.addEventListener("keydown", event => {
    switch (event.key) {
      case "ArrowLeft": rotate(-32,0); break;
      case "ArrowRight": rotate(32,0); break;
      case "ArrowUp": rotate(0,-25); break;
      case "ArrowDown": rotate(0,25); break;
      case "+": case "=": zoom(.88); break;
      case "-": zoom(1.14); break;
      case " ": if (!event.repeat && !reduced.matches) motion.pulse(); break;
      case "Home": resetView(); break;
      default: return;
    }
    event.preventDefault();
  });
  canvas.addEventListener("webglcontextlost", () => {
    status.textContent = "3D 场景已暂停。";
  });

  function render(now) {
    if (!width || !height) return;
    const dt = Math.min((now-lastFrame)*.001,1/30);
    lastFrame = now;
    const damping = reduced.matches ? 1 : 1-Math.exp(-dt*10);
    currentOrbit.radius = T.MathUtils.lerp(currentOrbit.radius,desiredOrbit.radius,damping);
    currentOrbit.theta = T.MathUtils.lerp(currentOrbit.theta,desiredOrbit.theta,damping);
    currentOrbit.phi = T.MathUtils.lerp(currentOrbit.phi,desiredOrbit.phi,damping);
    camera.position.copy(space.setFromSpherical(currentOrbit).add(target));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const hover = motion.update(camera,now*.001,dt,{interactive:true,reduced:reduced.matches});
    const nextCursor = heldId!==null ? "held" : hover ? "probe" : "orbit";
    if (cursorMode!==nextCursor) {
      canvas.dataset.cursor = nextCursor;
      cursorMode = nextCursor;
    }
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(render);
}

const portfolioClose = document.querySelector("#portfolio-close");
const portfolioPanel = document.querySelector("#portfolio-panel");
const portfolioBackdrop = document.querySelector("#portfolio-backdrop");
const portfolioStage = document.querySelector("#portfolio-stage");
const chatToggle = document.querySelector("#chat-toggle");
const chatToggleTitle = document.querySelector("#chat-toggle-title");
const chatToggleSubtitle = document.querySelector("#chat-toggle-subtitle");
const chatToggleIcon = document.querySelector(".chat-toggle-icon");
const projectNav = document.querySelector("#project-nav");
const projectViewer = document.querySelector("#project-viewer");
const chatLog = document.querySelector("#chat-log");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const chatSend = document.querySelector("#chat-send");
const chatPrompts = document.querySelector("#chat-prompts");

const imageRange = (folder, prefix, count) => Array.from({length: count}, (_, i) =>
  `assets/portfolio/${folder}/${prefix}-${String(i+1).padStart(2,"0")}.jpg`
);

const projects = [
  {
    id:"interaction", title:"MA Interaction Design",
    meta:"LCC · Interaction / Spatial System",
    description:"围绕感知、反馈与空间介入展开的互动设计作品。通过物理信号、视觉语言和可触发行为建立人与环境之间的连接。",
    images:imageRange("lcc-interaction","lcc",15)
  },
  {
    id:"narrative", title:"MA Narrative Environments",
    meta:"LCC · Narrative / Exhibition",
    description:"将叙事、展陈与场景空间结合，以路径、节奏和环境线索组织观众的感知与行动。",
    images:imageRange("narrative","narrative",14)
  },
  {
    id:"cci", title:"CCI Computing",
    meta:"Creative Computing · Archive",
    description:"计算创意、作品原型与视觉实验档案，包含图像、界面和媒介研究成果。",
    images:imageRange("cci","cci",6)
  },
  {
    id:"projects", title:"Independent Projects",
    meta:"Research · Prototyping · Visuals",
    description:"从概念研究到可交互原型的独立项目集合，涵盖影像、界面与公共体验。",
    images:[1,2,3,4].map(i => `assets/portfolio/projects/project-${i}.jpg`)
  },
  {
    id:"ied", title:"IED Portfolio",
    meta:"Information Experience Design",
    description:"信息体验设计作品集 PDF，可在面板内阅读或另行下载查看。",
    pdf:"assets/portfolio/pdfs/ied.pdf"
  },
  {
    id:"rca", title:"RCA Digital Direction",
    meta:"Digital Direction · Application",
    description:"数字方向与作品叙事研究作品集 PDF，可在面板内阅读或另行下载查看。",
    pdf:"assets/portfolio/pdfs/rca-digital-direction.pdf"
  },
  {
    id:"resume-cn", title:"中文简历",
    meta:"中文 · Resume",
    description:"宿济鹏中文简历，可在面板中直接阅读，也可打开或下载原始 DOCX 文件。",
    pdf:"assets/portfolio/resumes/宿济鹏-中文简历.html",
    download:"assets/portfolio/resumes/宿济鹏-中文简历.docx"
  },
  {
    id:"resume-en", title:"English Resume",
    meta:"English · Resume",
    description:"Jipeng Su English resume, available for inline reading or DOCX download.",
    pdf:"assets/portfolio/resumes/jipeng-su-en.html",
    download:"assets/portfolio/resumes/jipeng-su-en.docx"
  },
  {
    id:"featured", title:"Featured Works",
    meta:"Dragon · Transparent Installation · 3D Video",
    description:"龙形雕塑、透明互动装置与动态影像作品合集。",
    images:[`assets/portfolio/featured/images/01-dragon.jpg`,...Array.from({length:16},(_,i)=>`assets/portfolio/featured/images/${String(i+2).padStart(2,"0")}-work.jpg`)],
    video:"assets/portfolio/featured/project.mp4"
  },
];

let activeProject = projects[0].id;
let chatBusy = false;
let lastRecommendation = null;

function setMobileChatExpanded(expanded, projectTitle = null) {
  if (!matchMedia("(max-width: 720px)").matches) return;
  portfolioStage.classList.toggle("is-chat-open", expanded);
  chatToggle.setAttribute("aria-expanded", String(expanded));
  chatToggleTitle.textContent = expanded ? "和小边聊聊" : projectTitle ? `小边推荐：${projectTitle}` : "问问小边，发现作品";
  chatToggleSubtitle.textContent = expanded ? "问一句，相关作品会在下方展开" : projectTitle ? "点此继续聊天，作品也在下方" : "点开聊天，作品也会留在这里";
  chatToggleIcon.textContent = expanded ? "−" : "＋";
}

function appendChatMessage(message, sender) {
  const bubble = document.createElement("p");
  bubble.className = `chat-bubble ${sender}-bubble`;
  bubble.textContent = message;
  chatLog.append(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function matchProject(message) {
  const query = message.toLocaleLowerCase();
  const routes = [
    { id:"resume-en", words:["英文简历","english resume","resume","cv"] },
    { id:"resume-cn", words:["中文简历","简历","履历","教育经历"] },
    { id:"ied", words:["ied","information experience","信息体验"] },
    { id:"rca", words:["rca","digital direction","数字方向"] },
    { id:"featured", words:["龙","dragon","透明装置","featured works"] },
    { id:"interaction", words:["互动","交互","interaction","interactive","触发","装置"] },
    { id:"narrative", words:["叙事","展览","展陈","narrative","exhibition"] },
    { id:"cci", words:["编程","计算创意","creative computing","cci","coding"] },
    { id:"projects", words:["独立项目","原型","prototype","research","研究"] },
  ];
  return routes.find(route => route.words.some(word => query.includes(word)))?.id ?? null;
}

function setChatBusy(busy) {
  chatBusy = busy;
  chatSend.disabled = busy;
  chatPrompts.querySelectorAll("button").forEach(button => { button.disabled = busy; });
  projectNav.querySelectorAll("button").forEach(button => { button.disabled = busy; });
}

function sendQuestion(rawMessage, projectId = null) {
  const message = rawMessage.trim();
  if (!message || chatBusy) return;
  appendChatMessage(message, "user");
  chatInput.value = "";

  const typing = document.createElement("p");
  typing.className = "chat-bubble bot-bubble typing-bubble";
  typing.setAttribute("aria-label", "小边正在思考");
  typing.innerHTML = "<i></i><i></i><i></i>";
  chatLog.append(typing);
  chatLog.scrollTop = chatLog.scrollHeight;
  setChatBusy(true);

  window.setTimeout(() => {
    typing.remove();
    const query = message.toLocaleLowerCase();
    let matchedId = projectId ?? matchProject(query);
    let reply;

    if (query.includes("随机") || query.includes("推荐")) {
      const suggestions = ["featured","interaction","narrative","cci","projects"];
      const available = suggestions.filter(id => id !== lastRecommendation);
      matchedId = available[Math.floor(Math.random() * available.length)] ?? suggestions[0];
      lastRecommendation = matchedId;
      const project = projects.find(item => item.id === matchedId);
      reply = `🎲 雷达转了一圈，推荐你看「${project.title}」！${project.description} 我把它放到右边啦。`;
    } else if (matchedId) {
      const project = projects.find(item => item.id === matchedId);
      reply = `找到啦！「${project.title}」${project.description} 作品已经在右边展开，点图片还能查看大图。`;
    } else if (/你好|嗨|hello|^hi\b/.test(query)) {
      reply = "嗨！我的作品雷达已上线 ✨ 可以问我互动设计、叙事空间、创意编程、龙形装置，或者简历。";
    } else if (/你是谁|你叫什么|who are you/.test(query)) {
      reply = "我是小边，济鹏作品集里的边牧向导。虽然不会什么都知道，但找作品我很在行！";
    } else if (/谢谢|thanks|thank you/.test(query)) {
      reply = "不客气！想继续逛就再问我，或者直接点右边的分类按钮。";
    } else {
      reply = "嗯……我的作品雷达没扫到这个关键词 😅 试试问我「有什么互动设计」「带我看看龙的作品」或「我想看简历」。";
    }

    if (matchedId) {
      renderProject(matchedId);
      setMobileChatExpanded(false, projects.find(item => item.id === matchedId).title);
    }
    appendChatMessage(reply, "bot");
    setChatBusy(false);
    chatInput.focus();
  }, 420);
}

function openPortfolio(projectId = null) {
  portfolioBackdrop.hidden = false;
  portfolioPanel.classList.add("is-open");
  portfolioPanel.setAttribute("aria-hidden","false");
  if (projectId) {
    renderProject(projectId);
    setMobileChatExpanded(false, projects.find(item => item.id === projectId)?.title);
  }
  portfolioClose.focus();
}

function closePortfolio() {
  portfolioPanel.classList.remove("is-open");
  portfolioPanel.setAttribute("aria-hidden","true");
  setTimeout(() => { portfolioBackdrop.hidden = true; }, 480);
}

function openLightbox(src, alt) {
  const lightbox = document.createElement("div");
  lightbox.className = "project-lightbox";
  lightbox.innerHTML = `<button type="button" aria-label="关闭大图">关闭</button><img src="${src}" alt="${alt}">`;
  const close = () => lightbox.remove();
  lightbox.querySelector("button").addEventListener("click", close);
  lightbox.addEventListener("click", event => { if (event.target === lightbox) close(); });
  document.body.append(lightbox);
}

function renderProject(id) {
  const project = projects.find(item => item.id === id);
  if (!project) return;
  activeProject = id;
  projectViewer.scrollTop = 0;
  projectNav.querySelectorAll("button").forEach(button => {
    button.classList.toggle("is-active", button.dataset.project === id);
  });
  const intro = `<div class="project-intro"><p class="project-meta">${project.meta}</p><h2>${project.title}</h2><p>${project.description}</p></div>`;
  if (project.pdf) {
    const openLabel = project.download ? "在新标签页打开原文档 ↗" : "在新标签页打开 PDF ↗";
    const download = project.download ? `<a class="pdf-link" href="${project.download}" download>下载原始文件 ↓</a>` : "";
    projectViewer.innerHTML = `${intro}<div class="project-grid is-single"><article class="project-card pdf-card"><iframe src="${project.pdf}" title="${project.title}"></iframe></article><div class="resume-actions"><a class="pdf-link" href="${project.pdf}" target="_blank" rel="noopener">${openLabel}</a>${download}</div></div>`;
    return;
  }
  const videoCard = project.video ? `<figure class="project-card project-video-card"><video src="${project.video}" controls muted playsinline preload="metadata" poster="assets/portfolio/featured/images/01-dragon.jpg"></video><figcaption>Project Video · 01</figcaption></figure>` : "";
  const cards = project.images.map((src, index) => `<figure class="project-card"><button type="button" data-lightbox="${src}" aria-label="查看 ${project.title} 图片 ${index+1}"><img src="${src}" alt="${project.title} · ${index+1}" loading="lazy"></button><figcaption>${String(index+1).padStart(2,"0")}</figcaption></figure>`).join("");
  projectViewer.innerHTML = `${intro}<div class="project-grid">${videoCard}${cards}</div>`;
  projectViewer.querySelectorAll("[data-lightbox]").forEach(button => {
    button.addEventListener("click", () => openLightbox(button.dataset.lightbox, button.querySelector("img").alt));
  });
}

projectNav.innerHTML = projects.map(project => `<button class="project-tab" type="button" data-project="${project.id}">${project.title}</button>`).join("");
projectNav.addEventListener("click", event => {
  const button = event.target.closest("[data-project]");
  if (button) sendQuestion(button.textContent, button.dataset.project);
});
chatToggle.addEventListener("click", () => {
  const expanded = !portfolioStage.classList.contains("is-chat-open");
  setMobileChatExpanded(expanded);
  if (expanded) chatInput.focus();
});
chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendQuestion(chatInput.value);
});
chatPrompts.addEventListener("click", event => {
  const button = event.target.closest("[data-prompt]");
  if (button) sendQuestion(button.dataset.prompt);
});
portfolioClose.addEventListener("click", closePortfolio);
portfolioBackdrop.addEventListener("click", closePortfolio);
window.addEventListener("portfolio-open", () => openPortfolio("interaction"));
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && portfolioPanel.classList.contains("is-open")) closePortfolio();
  const target = event.target;
  const isEditing = target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
  if (!isEditing && event.key.toLowerCase() === "p" && !event.metaKey && !event.ctrlKey) openPortfolio("interaction");
});
renderProject(activeProject);

const ambientToggle = document.querySelector("#ambient-toggle");
const ambientAudio = document.querySelector("#ambient-audio");
let ambientPlaying = false;

if (ambientAudio) {
  ambientAudio.volume = .38;
  ambientAudio.loop = true;
}

function updateAmbientState() {
  document.body.dataset.music = ambientPlaying ? "playing" : "stopped";
  if (ambientToggle) {
    ambientToggle.setAttribute("aria-pressed", String(ambientPlaying));
  }
}

async function toggleAmbient() {
  if (!ambientAudio) return;
  if (ambientPlaying) {
    ambientAudio.pause();
  } else {
    try {
      await ambientAudio.play();
    } catch {
      ambientPlaying = false;
      updateAmbientState();
      return;
    }
  }
  ambientPlaying = !ambientPlaying;
  updateAmbientState();
}

window.toggleAmbient = toggleAmbient;

const snowfall = document.querySelector("#snowfall");

function createSnowfall() {
  if (!snowfall) return;
  const ctx = snowfall.getContext("2d");
  if (!ctx) return;
  let width = 0;
  let height = 0;
  let flakes = [];
  const mouse = { x: innerWidth*.5, y: innerHeight*.5, px: innerWidth*.5, py: innerHeight*.5, vx: 0, vy: 0, active: false };

  function resizeSnow() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    snowfall.width = Math.round(width*ratio);
    snowfall.height = Math.round(height*ratio);
    snowfall.style.width = `${width}px`;
    snowfall.style.height = `${height}px`;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const count = reduced.matches ? 55 : Math.min(210,Math.round(width*height/6500));
    flakes = Array.from({length:count},(_,i)=>({
      x:Math.random()*width,
      y:Math.random()*height,
      r:.8+Math.random()*2.4,
      speed:.35+Math.random()*1.15,
      sway:Math.random()*Math.PI*2,
      drift:(Math.random()-.5)*.18,
      alpha:.28+Math.random()*.58,
      phase:i*.37
    }));
  }

  window.addEventListener("resize",resizeSnow);
  window.addEventListener("pointermove",event=>{
    mouse.vx=mouse.vx*.65+(event.clientX-mouse.x)*.35;
    mouse.vy=mouse.vy*.65+(event.clientY-mouse.y)*.35;
    mouse.px=mouse.x;
    mouse.py=mouse.y;
    mouse.x=event.clientX;
    mouse.y=event.clientY;
    mouse.active=true;
  },{passive:true});
  document.documentElement.addEventListener("pointerleave",()=>{mouse.active=false;});
  resizeSnow();

  let previous = performance.now();
  function drawSnow(now) {
    const dt = Math.min((now-previous)/16.67,2);
    previous = now;
    ctx.clearRect(0,0,width,height);

    const wind = mouse.active ? (mouse.x-width*.5)/(width*.5)*.82 + mouse.vx*.018 : 0;
    for (const flake of flakes) {
      flake.sway += .018*dt;
      flake.y += flake.speed*dt*(reduced.matches ? .18 : 1);
      flake.x += (wind*.9+flake.drift+Math.sin(flake.sway)*.22+mouse.vx*.006)*dt;

      if (mouse.active) {
        const dx=flake.x-mouse.x;
        const dy=flake.y-mouse.y;
        const distance=Math.hypot(dx,dy);
        if (distance<190 && distance>1) {
          const force=(190-distance)/190;
          flake.x += dx/distance*force*3.8*dt + mouse.vx*force*.08*dt;
          flake.y += dy/distance*force*1.2*dt + mouse.vy*force*.08*dt;
        }
      }

      if (flake.y>height+8) { flake.y=-8; flake.x=Math.random()*width; }
      if (flake.x>width+10) flake.x=-10;
      if (flake.x<-10) flake.x=width+10;

      ctx.beginPath();
      ctx.fillStyle=`rgba(225,246,252,${flake.alpha})`;
      ctx.shadowColor="rgba(195,236,246,.55)";
      ctx.shadowBlur=flake.r*2.4;
      ctx.arc(flake.x,flake.y,flake.r,0,Math.PI*2);
      ctx.fill();
    }
    ctx.shadowBlur=0;

    requestAnimationFrame(drawSnow);
  }
  requestAnimationFrame(drawSnow);
}

createSnowfall();

const shelfCTA = document.querySelector("#shelf-cta");
const soundStatus = document.querySelector("#sound-status");
const soundText = document.querySelector("#sound-text");

shelfCTA?.addEventListener("click",()=>openPortfolio("featured"));
soundStatus?.addEventListener("click",()=>window.toggleAmbient?.());

const updateSoundChrome = () => {
  const playing = document.body.dataset.music === "playing";
  soundStatus?.setAttribute("aria-pressed",String(playing));
  if (soundText) soundText.textContent = playing ? "Sound: On" : "Sound: Off";
};

const musicObserver = new MutationObserver(updateSoundChrome);
musicObserver.observe(document.body,{attributes:true,attributeFilter:["data-music"]});
updateSoundChrome();
