// 3D-кубики поверх листа: вылетают из места нажатия
const SIZE = 52; // радиус кубика в пикселях
let from = { x: innerWidth / 2, y: innerHeight };
addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY }; }, true);

let ready, stone, T, renderer, scene, camera, running = false;
const throws = new Set();

async function init() {
  T = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.domElement.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:10";
  document.body.append(renderer.domElement);
  scene = new T.Scene();
  camera = new T.OrthographicCamera(0, 1, 0, -1, -1000, 1000);
  const sun = new T.DirectionalLight(0xffffff, 2);
  sun.position.set(-1, 1, 2);
  scene.add(sun, new T.AmbientLight(0xffffff, 1));
}

function shape(sides) {
  if (sides === 4) return new T.TetrahedronGeometry(SIZE * 1.2);
  if (sides === 6) return new T.BoxGeometry(SIZE * 1.4, SIZE * 1.4, SIZE * 1.4);
  if (sides === 8) return new T.OctahedronGeometry(SIZE * 1.15);
  if (sides === 12) return new T.DodecahedronGeometry(SIZE);
  if (sides === 20) return new T.IcosahedronGeometry(SIZE);
  return new T.LatheGeometry([new T.Vector2(0, -SIZE), new T.Vector2(SIZE, 0), new T.Vector2(0, SIZE)], 5);
}

// гранит с бордовыми подтёками, рисуется один раз
function granite() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const rnd = (a, b) => a + Math.random() * (b - a);
  const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = "#77757a";
  g.fillRect(0, 0, 256, 256);
  const grain = ["#2b2a2e", "#4a484d", "#9d9a9f", "#c9c5c6", "#6b5f63"];
  for (let i = 0; i < 3500; i++) dot(rnd(0, 256), rnd(0, 256), rnd(0.5, 2.6), grain[i % grain.length]);
  for (let i = 0; i < 9; i++) {
    const color = ["#5c0712", "#7a0c1c", "#43040c"][i % 3];
    let x = i * 29 + rnd(0, 20), y = rnd(-10, 90), w = rnd(4, 9);
    for (let k = 0; k < 4; k++) dot(x + rnd(-12, 12), y + rnd(-6, 6), rnd(5, 13), color); // пятно
    for (const end = y + rnd(50, 170); y < end; y += 3) {
      x += rnd(-1.2, 1.2);
      dot(x, y, w, color);
      w = Math.max(1.8, w * 0.97);
    }
    dot(x, y, w * 1.9, color); // капля на конце
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function label(value) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.font = "bold 72px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 12;
  g.strokeStyle = "#231f20";
  g.fillStyle = "#fff";
  g.strokeText(value, 64, 68);
  g.fillText(value, 64, 68);
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }));
  s.scale.set(64, 64, 1);
  return s;
}

function frame(now) {
  if (renderer.domElement.width !== Math.floor(innerWidth * devicePixelRatio) || renderer.domElement.height !== Math.floor(innerHeight * devicePixelRatio)) {
    renderer.setSize(innerWidth, innerHeight);
    camera.right = innerWidth;
    camera.bottom = -innerHeight;
    camera.updateProjectionMatrix();
  }
  for (const t of throws) {
    const age = now - t.start, p = Math.min(1, age / t.time), ease = 1 - (1 - p) ** 3;
    for (const d of t.dice) {
      const hop = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p);
      d.mesh.position.set(d.x0 + (d.x1 - d.x0) * ease, -(d.y0 + (d.y1 - d.y0) * ease) + hop * 120, 0);
      d.mesh.scale.setScalar(1 + hop * 0.6);
      d.mesh.rotation.set(d.rx * ease + 0.5, d.ry * ease + 0.6, 0);
      d.num.position.set(d.mesh.position.x, d.mesh.position.y, 500);
      d.num.visible = p === 1;
    }
    if (age > t.time + 2200) {
      for (const d of t.dice) {
        scene.remove(d.mesh, d.num);
        d.mesh.geometry.dispose(); d.mesh.material.dispose();
        d.num.material.map.dispose(); d.num.material.dispose();
      }
      throws.delete(t);
    }
  }
  renderer.render(scene, camera);
  running = throws.size > 0;
  if (running) requestAnimationFrame(frame);
}

// list: [[число граней, выпавшее значение], ...]
export async function throwDice(list) {
  const start = { ...from };
  try { await (ready ??= init()); }
  catch { ready = null; return; } // нет WebGL или сети: бросок останется текстом
  const spin = () => (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 8);
  const dice = list.map(([sides, value]) => {
    const mesh = new T.Mesh(shape(sides), new T.MeshStandardMaterial({ map: (stone ??= granite()), flatShading: true, roughness: 0.45 }));
    const num = label(value);
    scene.add(mesh, num);
    return { mesh, num, x0: start.x, y0: start.y, rx: spin(), ry: spin(),
      x1: SIZE * 2 + Math.random() * Math.max(1, innerWidth - SIZE * 4),
      y1: SIZE * 2 + Math.random() * Math.max(1, innerHeight - SIZE * 4) };
  });
  const time = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1300;
  throws.add({ dice, time, start: performance.now() });
  if (!running) { running = true; requestAnimationFrame(frame); }
}
