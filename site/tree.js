import * as THREE from "./vendor/three.module.min.js";

const canvas = document.getElementById("scene");
const btnMorph = document.getElementById("btn-morph");
const btnGesture = document.getElementById("btn-gesture");
const btnMusic = document.getElementById("btn-music");
const photoUpload = document.getElementById("photo-upload");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const hintText = document.getElementById("hint-text");
const camPreview = document.getElementById("cam-preview");
const photoModal = document.getElementById("photo-modal");
const modalImg = document.getElementById("modal-img");
const modalCaption = document.getElementById("modal-caption");
const modalClose = document.getElementById("modal-close");

// Renderer & Scene (graceful fallback if WebGL is unavailable)
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
} catch {
  hintText.textContent = "当前浏览器未开启 WebGL 3D 加速，请尝试使用系统自带浏览器（Safari / Chrome）打开。";
  statusText.textContent = "WebGL 不可用";
  throw new Error("WebGL unavailable");
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x070b14, 0.038);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 1.3, 10.6);

const root = new THREE.Group();
scene.add(root);

// Glow sprite texture for soft glowing particles
function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,244,210,0.85)");
  g.addColorStop(0.65, "rgba(255,210,130,0.22)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glowTex = makeGlowTexture();

// 1. Tree Particles (3200 particles morphing between conical Christmas tree & starry galaxy)
const COUNT = 3200;
const treePos = new Float32Array(COUNT * 3);
const galaxyPos = new Float32Array(COUNT * 3);
const curPos = new Float32Array(COUNT * 3);
const colors = new Float32Array(COUNT * 3);

const palette = [
  new THREE.Color("#2D9C6A"), // pine emerald
  new THREE.Color("#1E7A50"), // deep fir
  new THREE.Color("#F3CE78"), // warm champagne gold
  new THREE.Color("#FFE8B0"), // starlight white-gold
  new THREE.Color("#D94E5A"), // berry crimson ornament
];

for (let i = 0; i < COUNT; i++) {
  const t = i / COUNT;
  // Spiral cone for Christmas tree
  const height = t * 6.8 - 2.9; // -2.9 to +3.9
  const radiusBase = (1 - t) * 2.55;
  const angle = t * Math.PI * 26 + (Math.random() - 0.5) * 0.6;
  const jitterR = radiusBase * (0.72 + Math.random() * 0.34);
  const tx = Math.cos(angle) * jitterR;
  const tz = Math.sin(angle) * jitterR;
  const ty = height + (Math.random() - 0.5) * 0.16;

  treePos[i * 3] = tx;
  treePos[i * 3 + 1] = ty;
  treePos[i * 3 + 2] = tz;

  // Galaxy sphere/ring burst
  const u = Math.random();
  const v = Math.random();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const rad = 3.2 + Math.random() * 5.2;
  galaxyPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
  galaxyPos[i * 3 + 1] = rad * Math.cos(phi) * 0.68 + 0.4;
  galaxyPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

  curPos[i * 3] = tx;
  curPos[i * 3 + 1] = ty;
  curPos[i * 3 + 2] = tz;

  // Color distribution: mostly pine + golden ribbon + crimson accents
  let col;
  const r = Math.random();
  if (i % 11 === 0 || r < 0.28) col = palette[2];
  else if (r < 0.38) col = palette[3];
  else if (r < 0.46) col = palette[4];
  else col = r < 0.72 ? palette[0] : palette[1];
  colors[i * 3] = col.r;
  colors[i * 3 + 1] = col.g;
  colors[i * 3 + 2] = col.b;
}

const treeGeo = new THREE.BufferGeometry();
treeGeo.setAttribute("position", new THREE.BufferAttribute(curPos, 3));
treeGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

const treeMat = new THREE.PointsMaterial({
  size: 0.16,
  map: glowTex,
  vertexColors: true,
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const treePoints = new THREE.Points(treeGeo, treeMat);
root.add(treePoints);

// 2. Top Star
const starGroup = new THREE.Group();
const starCore = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.32, 0),
  new THREE.MeshBasicMaterial({ color: 0xffe69c })
);
const starSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: glowTex, color: 0xffd573, transparent: true, blending: THREE.AdditiveBlending })
);
starSprite.scale.set(2.1, 2.1, 1);
starGroup.add(starCore, starSprite);
starGroup.position.set(0, 4.15, 0);
root.add(starGroup);

// 3. Background Snow
const SNOW_COUNT = 550;
const snowArr = new Float32Array(SNOW_COUNT * 3);
for (let i = 0; i < SNOW_COUNT; i++) {
  snowArr[i * 3] = (Math.random() - 0.5) * 24;
  snowArr[i * 3 + 1] = Math.random() * 14 - 5;
  snowArr[i * 3 + 2] = (Math.random() - 0.5) * 20;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute("position", new THREE.BufferAttribute(snowArr, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ size: 0.09, map: glowTex, color: 0xdbeafe, transparent: true, opacity: 0.55, depthWrite: false })
);
scene.add(snowPoints);

// 4. Polaroid Photo Ornaments (10 cards — default artistic holiday cards, replaceable by user's own photos!)
const defaultMemories = [
  { title: "雪夜的第一份祝福", sub: "Merry Christmas 2026", bg1: "#183B33", bg2: "#0B1F1B", accent: "#E4C27A" },
  { title: "热红酒与暖黄路灯", sub: "Winter Warmth", bg1: "#4C1D24", bg2: "#1D0B0F", accent: "#F2C683" },
  { title: "隔着山海也想见你", sub: "Across the Miles", bg1: "#1A2B4C", bg2: "#0C1528", accent: "#E9B9A6" },
  { title: "把今年的好运存起来", sub: "2026 Memory", bg1: "#2A3452", bg2: "#12182B", accent: "#F6D98B" },
  { title: "和你一起看的星河", sub: "Starlight Night", bg1: "#1E293B", bg2: "#0B1120", accent: "#93C5FD" },
  { title: "冬日限定小确幸", sub: "Cozy December", bg1: "#3F2A1D", bg2: "#1B120C", accent: "#F5C97B" },
  { title: "新的一年平安喜乐", sub: "Happy New Year", bg1: "#1A3344", bg2: "#0B1822", accent: "#FCD34D" },
  { title: "每一张照片都闪闪发光", sub: "上传你的相册试试", bg1: "#3B1E36", bg2: "#190C18", accent: "#F9A8D4" },
  { title: "岁岁常欢愉", sub: "Best Wishes", bg1: "#1E3A34", bg2: "#0C1B18", accent: "#E4C27A" },
  { title: "ESMORANG 互动实验室", sub: "定制你的专属照片树", bg1: "#1E3A5F", bg2: "#0C1A2E", accent: "#E4C27A" },
];

function renderPolaroidTexture(mem, imgObj = null) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 610;
  const ctx = c.getContext("2d");
  // Paper frame
  ctx.fillStyle = "#FAF7F0";
  ctx.fillRect(0, 0, 512, 610);
  // Inner photo area
  const px = 28, py = 28, pw = 456, ph = 456;
  if (imgObj) {
    const ir = imgObj.width / imgObj.height;
    let sx = 0, sy = 0, sw = imgObj.width, sh = imgObj.height;
    if (ir > 1) { sw = imgObj.height; sx = (imgObj.width - sw) / 2; }
    else { sh = imgObj.width; sy = (imgObj.height - sh) / 2; }
    ctx.drawImage(imgObj, sx, sy, sw, sh, px, py, pw, ph);
  } else {
    const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    g.addColorStop(0, mem.bg1);
    g.addColorStop(1, mem.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);
    // Gold frame line & twinkling stars
    ctx.strokeStyle = mem.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 18, py + 18, pw - 36, ph - 36);
    ctx.fillStyle = mem.accent;
    for (let s = 0; s < 16; s++) {
      const rx = px + 36 + ((s * 97) % (pw - 72));
      const ry = py + 36 + ((s * 61) % (ph - 72));
      ctx.beginPath();
      ctx.arc(rx, ry, (s % 3) + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#FAF7F0";
    ctx.font = "600 34px 'Noto Serif SC', Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(mem.title, 256, 250);
    ctx.fillStyle = mem.accent;
    ctx.font = "500 22px Georgia, serif";
    ctx.fillText(mem.sub, 256, 300);
  }
  // Caption
  ctx.fillStyle = "#262B36";
  ctx.font = "600 26px 'Noto Sans SC', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(mem.title, 256, 556);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, dataUrl: c.toDataURL("image/jpeg", 0.9) };
}

const photoMeshes = [];
const photoGeo = new THREE.PlaneGeometry(0.86, 1.02);

defaultMemories.forEach((mem, idx) => {
  const { tex, dataUrl } = renderPolaroidTexture(mem);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(photoGeo, mat);

  // Position on tree
  const frac = 0.14 + (idx / defaultMemories.length) * 0.72;
  const yTree = frac * 5.8 - 2.3;
  const rTree = (1 - frac) * 2.45 + 0.42;
  const aTree = idx * 1.48;
  const pTree = new THREE.Vector3(Math.cos(aTree) * rTree, yTree, Math.sin(aTree) * rTree);

  // Position in galaxy ring (facing outward, easy to click!)
  const aGal = (idx / defaultMemories.length) * Math.PI * 2;
  const rGal = 4.5 + (idx % 2) * 0.85;
  const yGal = (idx % 3 - 1) * 1.25 + 0.5;
  const pGal = new THREE.Vector3(Math.cos(aGal) * rGal, yGal, Math.sin(aGal) * rGal);

  mesh.position.copy(pTree);
  mesh.userData = {
    pTree,
    pGal,
    caption: mem.title,
    dataUrl,
    baseRotY: -aTree + Math.PI / 2,
  };
  root.add(mesh);
  photoMeshes.push(mesh);
});

// State & Morph control
let targetMorph = 0; // 0 = tree, 1 = galaxy burst
let morph = 0;
let targetRotY = 0;
let rotY = 0;
let targetRotX = 0.05;
let rotX = 0.05;
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let dragMoved = false;

function setMorphState(expanded) {
  targetMorph = expanded ? 1 : 0;
  btnMorph.textContent = expanded ? "聚合成圣诞树" : "炸裂成星海照片墙";
  hintText.textContent = expanded
    ? "点任意照片放大查看"
    : "按空格或点下方按钮切换星海";
}

btnMorph.addEventListener("click", () => setMorphState(targetMorph < 0.5));
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !photoModal.classList.contains("is-open")) {
    e.preventDefault();
    setMorphState(targetMorph < 0.5);
  } else if (e.code === "Escape") {
    photoModal.classList.remove("is-open");
  }
});

// Pointer rotation & raycast click on Polaroids
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

canvas.addEventListener("pointerdown", (e) => {
  isDragging = true;
  dragMoved = false;
  dragStart = { x: e.clientX, y: e.clientY };
});
window.addEventListener("pointermove", (e) => {
  if (!isDragging) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (Math.hypot(dx, dy) > 6) dragMoved = true;
  targetRotY += dx * 0.007;
  targetRotX = Math.max(-0.45, Math.min(0.45, targetRotX + dy * 0.004));
  dragStart = { x: e.clientX, y: e.clientY };
});
window.addEventListener("pointerup", (e) => {
  if (isDragging && !dragMoved) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(photoMeshes);
    if (hits.length > 0) {
      const m = hits[0].object;
      modalImg.src = m.userData.dataUrl;
      modalCaption.textContent = m.userData.caption;
      photoModal.classList.add("is-open");
    }
  }
  isDragging = false;
});
canvas.addEventListener("wheel", (e) => {
  camera.position.z = Math.max(6.2, Math.min(15.5, camera.position.z + e.deltaY * 0.006));
}, { passive: true });

modalClose.addEventListener("click", () => photoModal.classList.remove("is-open"));
photoModal.addEventListener("click", (e) => {
  if (e.target === photoModal) photoModal.classList.remove("is-open");
});

// Upload user's own photos onto the 3D Polaroids!
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
let nextUploadSlot = 0;
photoUpload.addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []).slice(0, photoMeshes.length);
  if (!files.length) return;
  let accepted = 0;
  let skipped = 0;
  files.forEach((file) => {
    if (!file.type || !file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES) {
      skipped++;
      return;
    }
    accepted++;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        statusText.textContent = "有图片格式无法解析，建议使用 JPG / PNG 照片";
      };
      img.onload = () => {
        const slot = photoMeshes[nextUploadSlot % photoMeshes.length];
        nextUploadSlot++;
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").slice(0, 14) || "专属回忆";
        const { tex, dataUrl } = renderPolaroidTexture({ title: cleanTitle, sub: "" }, img);
        slot.material.map.dispose();
        slot.material.map = tex;
        slot.material.needsUpdate = true;
        slot.userData.caption = cleanTitle;
        slot.userData.dataUrl = dataUrl;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  if (accepted > 0) {
    statusText.textContent = skipped > 0
      ? `已挂上 ${accepted} 张（跳过 ${skipped} 个无效文件）`
      : `已挂上 ${accepted} 张照片`;
  } else {
    statusText.textContent = "请选择 15MB 以内的图片";
  }
  photoUpload.value = "";
});

// Gentle WebAudio Music Box melody (zero external audio file dependency!)
let audioCtx = null;
let musicTimer = null;
let musicOn = false;
const notes = [
  392.0, 440.0, 392.0, 329.63, 392.0, 440.0, 392.0, 329.63,
  587.33, 587.33, 493.88, 523.25, 523.25, 392.0,
  440.0, 440.0, 523.25, 493.88, 440.0, 392.0, 440.0, 392.0, 329.63,
];
let noteIdx = 0;
function playBell(freq) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 1.2);
}
btnMusic.addEventListener("click", () => {
  musicOn = !musicOn;
  btnMusic.textContent = musicOn ? "八音盒旋律：开" : "八音盒旋律：关";
  btnMusic.classList.toggle("is-active", musicOn);
  if (musicOn) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    playBell(notes[noteIdx++ % notes.length]);
    musicTimer = setInterval(() => playBell(notes[noteIdx++ % notes.length]), 520);
  } else {
    clearInterval(musicTimer);
  }
});

// Optional AI Hand Gesture Control (MediaPipe Hands loaded on-demand, local browser only)
let gestureActive = false;
let camStream = null;
let handsInstance = null;

const MEDIAPIPE_HANDS_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240";
const MEDIAPIPE_HANDS_SCRIPT_URL = `${MEDIAPIPE_HANDS_BASE}/hands.js`;
const MEDIAPIPE_HANDS_SCRIPT_SRI = "sha384-oHwoZ9HyKv5ark5VOH+XWdbNfmhYtptAOBuV8plz6mAfXvTA6d8fULuYllWouEK2";

function loadScript(src, { timeoutMs = 12000, integrity = "" } = {}) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      s.remove();
      reject(new Error("Script load timeout"));
    }, timeoutMs);
    s.src = src;
    s.crossOrigin = "anonymous";
    s.referrerPolicy = "no-referrer";
    if (integrity) s.integrity = integrity;
    s.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    s.onerror = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      s.remove();
      reject(err);
    };
    document.head.appendChild(s);
  });
}

let gestureLoading = false;
async function toggleGesture() {
  if (gestureLoading) return;
  if (gestureActive) {
    gestureActive = false;
    if (camStream) camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
    camPreview.style.display = "none";
    btnGesture.classList.remove("is-active");
    btnGesture.textContent = "开启 AI 手势控制";
    statusDot.classList.remove("is-live");
    statusText.textContent = "已切回触控模式";
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    statusText.textContent = "当前浏览器不支持摄像头";
    return;
  }

  gestureLoading = true;
  btnGesture.disabled = true;
  btnGesture.textContent = "正在加载手势模型…";
  try {
    await loadScript(MEDIAPIPE_HANDS_SCRIPT_URL, { integrity: MEDIAPIPE_HANDS_SCRIPT_SRI });
    camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: "user" } });
    camPreview.srcObject = camStream;
    await camPreview.play();
    camPreview.style.display = "block";

    handsInstance = new window.Hands({
      locateFile: (file) => `${MEDIAPIPE_HANDS_BASE}/${file}`,
    });
    handsInstance.setOptions({ maxNumHands: 1, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
    handsInstance.onResults((results) => {
      if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) return;
      const lm = results.multiHandLandmarks[0];
      const wrist = lm[0];
      const tips = [8, 12, 16, 20];
      let avgDist = 0;
      tips.forEach((idx) => {
        avgDist += Math.hypot(lm[idx].x - wrist.x, lm[idx].y - wrist.y);
      });
      avgDist /= tips.length;
      // Open palm -> burst into starlight photo wall; closed fist -> gather into Christmas tree
      if (avgDist > 0.34) {
        setMorphState(true);
        statusText.textContent = "张手 → 星海";
      } else if (avgDist < 0.22) {
        setMorphState(false);
        statusText.textContent = "握拳 → 圣诞树";
      }
      // Hand horizontal motion subtly steers tree rotation
      targetRotY = (0.5 - wrist.x) * 4.2;
    });

    gestureActive = true;
    btnGesture.classList.add("is-active");
    btnGesture.textContent = "关闭 AI 手势控制";
    statusDot.classList.add("is-live");
    statusText.textContent = "手势已开启：张手散开 · 握拳聚合";

    const pump = async () => {
      if (!gestureActive) return;
      if (camPreview.readyState >= 2) {
        try { await handsInstance.send({ image: camPreview }); } catch {}
      }
      requestAnimationFrame(pump);
    };
    requestAnimationFrame(pump);
  } catch {
    if (camStream) {
      camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
    }
    camPreview.style.display = "none";
    btnGesture.textContent = "开启 AI 手势控制";
    statusText.textContent = "摄像头未授权或加载失败，可继续手动操作";
  } finally {
    gestureLoading = false;
    btnGesture.disabled = false;
  }
}
btnGesture.addEventListener("click", toggleGesture);

// Resize & Animation Loop
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  morph += (targetMorph - morph) * Math.min(1, dt * 3.6);
  if (!isDragging && !gestureActive) {
    targetRotY += dt * (morph > 0.5 ? 0.14 : 0.28);
  }
  rotY += (targetRotY - rotY) * Math.min(1, dt * 5.0);
  rotX += (targetRotX - rotX) * Math.min(1, dt * 5.0);
  root.rotation.y = rotY;
  root.rotation.x = rotX;

  // Interpolate 3200 particles
  const posAttr = treeGeo.attributes.position;
  const arr = posAttr.array;
  for (let i = 0; i < COUNT * 3; i += 3) {
    const swirl = Math.sin(elapsed * 1.1 + i * 0.01) * 0.03 * (0.4 + morph);
    arr[i] = treePos[i] + (galaxyPos[i] - treePos[i]) * morph + swirl;
    arr[i + 1] = treePos[i + 1] + (galaxyPos[i + 1] - treePos[i + 1]) * morph;
    arr[i + 2] = treePos[i + 2] + (galaxyPos[i + 2] - treePos[i + 2]) * morph;
  }
  posAttr.needsUpdate = true;

  // Top star scales gently
  starCore.rotation.y = elapsed * 1.4;
  starGroup.scale.setScalar(1 - morph * 0.55 + Math.sin(elapsed * 3) * 0.05);

  // Photos glide smoothly and face viewer in galaxy mode
  photoMeshes.forEach((m, idx) => {
    m.position.lerpVectors(m.userData.pTree, m.userData.pGal, morph);
    m.position.y += Math.sin(elapsed * 1.4 + idx) * 0.04;
    const sc = 1 + morph * 0.45;
    m.scale.setScalar(sc);
    m.lookAt(camera.position);
  });

  // Snowfall
  const sArr = snowGeo.attributes.position.array;
  for (let i = 0; i < SNOW_COUNT; i++) {
    sArr[i * 3 + 1] -= dt * 0.55;
    if (sArr[i * 3 + 1] < -5.5) sArr[i * 3 + 1] = 8.5;
  }
  snowGeo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
}
animate();
