import type { IInlineDemo } from './index'

// 第4章内嵌 demo（正文 ```demo 块引用）
export const ch04Demos: IInlineDemo[] = [
  {
    id: 'ch04-demo-index-reuse',
    title: '非索引 6 顶点 vs 索引 4 顶点：同一个四边形面的两种存法',
    code: `// ══════════════════════════════════════════════════════════════
// 最小对比实验：用「非索引」和「索引」两种方式各画一个
// 由两个三角形组成的四边形面。画面完全一样，但顶点数据差一半。
// 信息面板实时打印两份数据的规模，眼见为实。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 3.6)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 四边形的 4 个角（左下/右下/右上/左上，逆时针）
const corners = [
  -0.9, -0.9, 0,
   0.9, -0.9, 0,
   0.9,  0.9, 0,
  -0.9,  0.9, 0,
]

// ── 方式 A：非索引 —— 两个三角形各带 3 个顶点，共 6 个 ──
// v0、v2 这两个对角顶点被完整地存了两遍（数据重复！）
const geoA = new THREE.BufferGeometry()
geoA.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
  corners[0], corners[1], corners[2],   // 三角形 1：v0 v1 v2
  corners[3], corners[4], corners[5],
  corners[6], corners[7], corners[8],
  corners[0], corners[1], corners[2],   // 三角形 2：v0 v2 v3（v0、v2 重复）
  corners[6], corners[7], corners[8],
  corners[9], corners[10], corners[11],
]), 3))
geoA.computeVertexNormals() // 自动算法线（演示重点不在光照）

// ── 方式 B：索引 —— 4 个顶点 + 6 个索引，编号复用 ──
// 顶点数据只存一份，三角形靠「编号表」引用顶点
const geoB = new THREE.BufferGeometry()
geoB.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3))
geoB.setIndex([0, 1, 2, 0, 2, 3]) // 两个三角形：0-1-2 和 0-2-3
geoB.computeVertexNormals()

// 左右各放一个，材质相同
const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.2 })
const meshA = new THREE.Mesh(geoA, mat)
meshA.position.x = -1.5
scene.add(meshA)
const meshB = new THREE.Mesh(geoB, mat)
meshB.position.x = 1.5
scene.add(meshB)
// 线框叠加：看清每个面确实都是两个三角形
const wireMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
const wireA = new THREE.Mesh(geoA, wireMat); wireA.position.x = -1.5; scene.add(wireA)
const wireB = new THREE.Mesh(geoB, wireMat); wireB.position.x = 1.5; scene.add(wireB)

// ── 信息面板：对比两份数据规模 ──
const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:8px;left:8px;color:#94a3b8;font:12px/1.7 monospace;background:rgba(11,15,26,.75);padding:6px 10px;border:1px solid #1e293b;border-radius:4px;pointer-events:none'
document.body.appendChild(info)
function updateInfo() {
  const pA = geoA.getAttribute('position')
  const pB = geoB.getAttribute('position')
  info.innerHTML =
    '<b>左：非索引</b><br>' +
    '顶点数: ' + pA.count + '（float 数 ' + pA.count * 3 + '）<br>' +
    '索引: 无<br>' +
    '<b>右：索引</b><br>' +
    '顶点数: ' + pB.count + '（float 数 ' + pB.count * 3 + '）<br>' +
    '索引: ' + geoB.getIndex().count + ' 个（三角形数都是 ' + pA.count / 3 + '）'
}
updateInfo()

scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.1)
dir.position.set(2, 3, 4)
scene.add(dir)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // 轻微摆动让两个面转起来，确认它们渲染结果完全一致
  meshA.rotation.y = Math.sin(t) * 0.6
  meshB.rotation.y = Math.sin(t) * 0.6
  wireA.rotation.y = meshA.rotation.y
  wireB.rotation.y = meshB.rotation.y
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把 geoB.setIndex 里某个三角形的编号顺序倒过来（如 0,2,1），
//   再把 meshA/meshB 的材质加上 side: THREE.DoubleSide 对比——
//   非索引方式改顶点要同步改两处，索引方式只改一个数字，这就是索引的价值。`.trim(),
  },
  {
    id: 'ch04-demo-quad-winding',
    title: '四边形拆两个三角形：绕序写反的那个面被背面剔除了',
    code: `// ══════════════════════════════════════════════════════════════
// 绕序（winding）最小实验：两个相同的四边形面，
// 每个都拆成两个三角形。右侧第二个三角形的绕序故意写反，
// 于是它被 GPU 背面剔除——蓝色线框证明它"存在"，却看不见。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 3.4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 四边形的 4 个角：从 +Z 方向看是逆时针（正面）
const v = [
  -0.9, -0.9, 0,   // 0 左下
   0.9, -0.9, 0,   // 1 右下
   0.9,  0.9, 0,   // 2 右上
  -0.9,  0.9, 0,   // 3 左上
]

// 造一个四边形面：flip 决定第二个三角形的绕序是否写反
function makeQuad(flip) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3))
  if (flip) {
    // 绕序反了：0-3-2 从外面看是顺时针 → 背面 → 被剔除
    g.setIndex([0, 1, 2, 0, 3, 2])
  } else {
    // 正确绕序：两个三角形从外面看都是逆时针
    g.setIndex([0, 1, 2, 0, 2, 3])
  }
  g.computeVertexNormals()
  return g
}

const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
// 左：绕序全部正确；右：第二个三角形故意写反
const good = new THREE.Mesh(makeQuad(false), mat)
good.position.x = -1.5
scene.add(good)
const bad = new THREE.Mesh(makeQuad(true), mat)
bad.position.x = 1.5
scene.add(bad)

// 蓝色线框叠加：证明"消失"的那个三角形数据确实存在
const wireMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
const wireGood = new THREE.Mesh(good.geometry, wireMat); wireGood.position.x = -1.5; scene.add(wireGood)
const wireBad = new THREE.Mesh(bad.geometry, wireMat); wireBad.position.x = 1.5; scene.add(wireBad)

scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.1)
dir.position.set(2, 3, 4)
scene.add(dir)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // 来回摆动：转到背面时整面消失是正常的（正面剔除单个三角形才诡异）
  const ry = Math.sin(t) * 0.5
  good.rotation.y = bad.rotation.y = ry
  wireGood.rotation.y = wireBad.rotation.y = ry
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把 makeQuad(true) 里反写的 [0, 3, 2] 改回 [0, 2, 3]，
//   右侧缺口立刻补上；或给 mat 加 side: THREE.DoubleSide——双面渲染
//   能"治好"绕序错误，但会多花一倍片元，只适合调试兜底。`.trim(),
  },
  {
    id: 'ch04-demo-normal-smooth-flat',
    title: '同一份低段数球：平滑法线 vs 平面着色的对照',
    code: `// ══════════════════════════════════════════════════════════════
// 法线组织方式最小实验：一个只有 12×8 段的低精度球。
// 共享顶点 + 平滑法线 → 看起来圆润；
// flatShading → GPU 直接用三角形面法线 → 露出多面体真面目。
// 面数完全没变，变的只是法线。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.8, 3.4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 低段数球：12 条经线 × 8 条纬线，肉眼可见"不圆"
// 内置 SphereGeometry 顶点共享、法线平滑，所以即使面很少也不显棱
const geo = new THREE.SphereGeometry(1.2, 12, 8)

const matSmooth = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
// flatShading: true → 忽略顶点法线，用屏幕空间导数算面法线
const matFlat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, flatShading: true })
const matWire = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })

const sphere = new THREE.Mesh(geo, matSmooth)
scene.add(sphere)
const wire = new THREE.Mesh(geo, matWire)
wire.scale.setScalar(1.001) // 略微放大避免线框与表面打架（z-fighting）
scene.add(wire)

// ── 参数联动：宿主 UI 把滑块值写进全局 PARAMS ──
let flat = 0
let showWire = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    flat = Math.round(PARAMS.isFlatShading ?? false)
    showWire = Math.round(PARAMS.isWireVisible ?? true)
    sphere.material = flat === 1 ? matFlat : matSmooth
    wire.visible = showWire === 1
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 4, 5)
scene.add(dir)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.008
  sphere.rotation.y = t
  wire.rotation.y = t
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把 SphereGeometry 的段数改成 (48, 32)，
//   再切平面着色——高段数 + flatShading 就是"低多边形风格"的配方；
//   改成 (6, 4) 则能数清楚到底有多少个面片。`.trim(),
    params: [
      { key: 'isFlatShading', label: '平面着色', min: 0, max: 1, step: 1, default: false, group: '着色' },
      { key: 'isWireVisible', label: '显示线框', min: 0, max: 1, step: 1, default: true, group: '调试' },
    ],
  },
  {
    id: 'ch04-demo-uv-offset-scroll',
    title: 'UV 偏移动画：offset 让贴图"流动"起来',
    code: `// ══════════════════════════════════════════════════════════════
// texture.offset 最小实验：一张带箭头的网格贴图贴在平面上，
// 每帧递增 offset.x，贴图便向左"流动"——河流、传送带、
// UI 流光都是这一行代码。几何体的 uv 一个都没改。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 3)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 程序化贴图：深底 + 亮色箭头，箭头方向就是"流向"的可视化
function makeArrowTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 128
  const ctx = cv.getContext('2d')
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = '#334155'
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, 128); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i * 16); ctx.lineTo(256, i * 16); ctx.stroke()
  }
  // 一个指向 +x 的箭头（重复平铺后整排同向）
  ctx.fillStyle = '#f59e0b'
  ctx.beginPath()
  ctx.moveTo(56, 64)
  ctx.lineTo(150, 36)
  ctx.lineTo(150, 92)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(150, 54, 56, 20)
  return new THREE.CanvasTexture(cv)
}
const tex = makeArrowTexture()
// 关键前提：wrap 必须是 RepeatWrapping，offset 超出 0~1 才会循环
tex.wrapS = THREE.RepeatWrapping
tex.wrapT = THREE.RepeatWrapping

// 平面几何体：uv 是内置的 0~1 四角标准展开
const plane = new THREE.Mesh(
  new THREE.PlaneGeometry(3, 1.5),
  new THREE.MeshBasicMaterial({ map: tex }) // 不受光：专注观察贴图本身
)
scene.add(plane)

// ── 参数联动 ──
let speed = 0.5
let repeat = 2
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    speed = PARAMS.speed ?? 0.5     // 流速：负值表示倒流
    repeat = PARAMS.repeat ?? 2     // 平铺份数
    tex.repeat.set(repeat, repeat / 2) // 平面宽高比 2:1，保持格子不变形
    tex.needsUpdate = true
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  // 核心：每帧给 offset.x 加一点，贴图采样整体左移 → 视觉上向左流动
  // 取模 1 只是让数值保持在 0~1，不取模效果也一样（RepeatWrapping 会绕回）
  tex.offset.x = (tex.offset.x + speed * 0.016) % 1
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把 animate 里的 offset.x 换成 offset.y（上下流动），
//   或改成 tex.rotation += ...（旋转流动，注意 rotation 绕贴图中心）；流速拉到负值看倒放。`.trim(),
    params: [
      { key: 'speed', label: '流速(负=倒流)', min: -2, max: 2, step: 0.1, default: 0.5, group: '动画' },
      { key: 'repeat', label: '平铺次数', min: 1, max: 6, step: 1, default: 2, group: '贴图' },
    ],
  },
  {
    id: 'ch04-demo-vertex-split',
    title: '折面实验：共享顶点棱被抹圆 vs 拆分顶点棱锐利',
    code: `// ══════════════════════════════════════════════════════════════
// 顶点拆分最小实验：两个相同的 V 形折面。
// 左：折线上的顶点两面板共享 → computeVertexNormals 取平均
//     → 棱被光照"抹圆"；
// 右：折线上顶点拆成两份、各带本侧法线 → 棱锐利。
// 调整"折角"滑块，差异一目了然。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.6, 3.6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 构造 V 形折面：sharp=false 共享折线顶点（法线平均），true 拆分
function makeFold(angleDeg, sharp) {
  const half = THREE.MathUtils.degToRad(angleDeg) / 2
  const t = Math.tan(half) // 折线两侧的坡度
  // 折面上的一条"纵向采样线"：x 从 -1 到 1，z = -|x| * tan(half)
  const positions = []
  const indices = []
  const N = 8 // 每半边 8 段
  function vert(x, y) {
    positions.push(x, y, -Math.abs(x) * t)
    return positions.length / 3 - 1
  }
  if (!sharp) {
    // 共享版：中间折线上的顶点只建一次，两边的面都引用它
    for (let j = 0; j <= 2; j++) {
      for (let i = 0; i <= N * 2; i++) vert(-1 + (i / (N * 2)) * 2, j - 1)
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < N * 2; i++) {
        const a = j * (N * 2 + 1) + i, b = a + 1, c = a + N * 2 + 1, d = c + 1
        indices.push(a, c, d, a, d, b)
      }
    }
  } else {
    // 拆分版：以 x=0 为界分两半各自建顶点，折线上下各一份
    for (let j = 0; j <= 2; j++) {
      for (let i = 0; i <= N; i++) vert(-1 + (i / N), j - 1)          // 左半（含 x=0）
      for (let i = 1; i <= N; i++) vert(0 + (i / N), j - 1)           // 右半（不含 x=0）
    }
    const W = N + 1 + N // 每行顶点数
    for (let j = 0; j < 2; j++) {
      for (const [s, n] of [[0, N], [N + 1, N - 1]]) {
        for (let i = 0; i < n; i++) {
          const a = j * W + s + i, b = a + 1, c = a + W, d = c + 1
          indices.push(a, c, d, a, d, b)
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3))
  g.setIndex(indices)
  g.computeVertexNormals() // 共享版在这里把棱抹圆；拆分版各算各的
  return g
}

const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.15 })
const smooth = new THREE.Mesh(makeFold(90, false), mat)
smooth.position.x = -1.4
scene.add(smooth)
const sharpMesh = new THREE.Mesh(makeFold(90, true), mat)
sharpMesh.position.x = 1.4
scene.add(sharpMesh)

// ── 参数联动：折角变化时重建两个几何体 ──
let angle = 90
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const a = Math.round(PARAMS.angle ?? 90)
    if (a !== angle) {
      angle = a
      smooth.geometry.dispose()
      sharpMesh.geometry.dispose()
      smooth.geometry = makeFold(angle, false)
      sharpMesh.geometry = makeFold(angle, true)
    }
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.3)
dir.position.set(2, 4, 3)
scene.add(dir)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  const ry = Math.sin(t) * 0.45
  smooth.rotation.y = ry
  sharpMesh.rotation.y = ry
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把折角拉到接近 180（平铺）和接近 20（对折），
//   注意左（共享）版本的棱在任意角度都有一道"假高光带"；
//   再把 makeFold(90, false) 里的 computeVertexNormals 换成
//   手写每顶点法线 (0,1,0)——你会发现"平滑"其实法线说了算。`.trim(),
    params: [
      { key: 'angle', label: '折角(度)', min: 20, max: 170, step: 5, default: 90, group: '几何' },
    ],
  },
  {
    id: 'ch04-demo-lathe-profile',
    title: 'Lathe 成型实验：一条轮廓线绕轴转出一只酒杯',
    code: `// ══════════════════════════════════════════════════════════════
// LatheGeometry 最小实验：画面右侧是 7 个点连成的酒杯轮廓
// （Vector2 数组，x=半径 y=高度，从下到上排列），
// 左侧就是它绕 Y 轴旋转一圈"车"出来的杯身。
// 把环向段数拉到 6 以下，看多边形逼近圆的过程。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.9, 4.4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ★ 试着改这里：轮廓点——就是"车刀"走过的路
// (半径, 高度)：0 底心 → 0.55 底外缘 → 束腰 → 张开的杯口
const profile = [
  new THREE.Vector2(0.0, -1.1),
  new THREE.Vector2(0.55, -1.0),
  new THREE.Vector2(0.5, -0.6),
  new THREE.Vector2(0.16, -0.1),
  new THREE.Vector2(0.13, 0.4),
  new THREE.Vector2(0.42, 0.9),
  new THREE.Vector2(0.48, 1.1),
]

let segments = 48
let lathe = new THREE.Mesh(
  new THREE.LatheGeometry(profile, segments),
  // DoubleSide：杯口内壁等法线难保证的区域兜底
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide })
)
lathe.position.x = -1.3
scene.add(lathe)

// 轮廓原型可视化：一条灰白折线 + 各顶点小黄球，停在旋转"之前"
const lineGeo = new THREE.BufferGeometry().setFromPoints(
  profile.map(p => new THREE.Vector3(p.x, p.y, 0))
)
const profileLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xe2e8f0 }))
profileLine.position.x = 1.3
scene.add(profileLine)
const dotGroup = new THREE.Group()
for (const p of profile) {
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  )
  dot.position.set(p.x, p.y, 0)
  dotGroup.add(dot)
}
dotGroup.position.x = 1.3
scene.add(dotGroup)

// ── 参数联动：环向段数变化时重建 Lathe ──
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const s = Math.round(PARAMS.segments ?? 48)
    if (s !== segments) {
      segments = s
      lathe.geometry.dispose()
      lathe.geometry = new THREE.LatheGeometry(profile, segments)
    }
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 4, 5)
scene.add(dir)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.008
  lathe.rotation.y = t // 转起来的就是"车床加工"的抽象重现
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 再试着把某个轮廓点的半径改成负数（如 -0.2）——半径翻到
//   轴另一侧会导致法线翻转、表面"内外颠倒"，这正是讲义里
//   "x 必须 ≥ 0"的原因。`.trim(),
    params: [
      { key: 'segments', label: '环向段数', min: 3, max: 64, step: 1, default: 48, group: '几何' },
    ],
  },
  {
    id: 'ch04-demo-extrude-bevel',
    title: '倒角对比：同一个五角星，无倒角像纸片、有倒角有厚度',
    code: `// ══════════════════════════════════════════════════════════════
// ExtrudeGeometry 倒角最小实验：两个相同的五角星并排，
// 左边 bevelEnabled: false（纸片感），右边开启倒角（边缘
// 能接住高光）。拖动"倒角大小"滑块实时重建，差异立现。
// ══════════════════════════════════════════════════════════════

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.4, 4.6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 用极坐标生成五角星轮廓：外/内半径交替形成锯齿
function makeStarShape() {
  const shape = new THREE.Shape()
  const spikes = 5 // ★ 试着改这里：6 变六角星、3 变三角"齿轮"
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 0.85 : 0.36
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

let bevelSize = 0.06
// 造挤出星形：bevel 控制是否开启倒角
function makeStar(bevel) {
  const g = new THREE.ExtrudeGeometry(makeStarShape(), {
    depth: 0.4,
    bevelEnabled: bevel,          // 左星关闭、右星开启
    bevelThickness: 0.1,          // 倒角沿深度方向的厚度
    bevelSize: bevelSize,         // 倒角在轮廓上的外扩量（滑块控制）
    bevelSegments: 3,             // 倒角细分：3 段已有明显高光层次
  })
  g.center() // 几何体居中（等效于把挤出深度平移一半）
  return g
}

const mat = new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.4, metalness: 0.25 })
const starFlat = new THREE.Mesh(makeStar(false), mat)
starFlat.position.x = -1.5
scene.add(starFlat)
const starBevel = new THREE.Mesh(makeStar(true), mat)
starBevel.position.x = 1.5
scene.add(starBevel)

// ── 参数联动：倒角大小变化时重建右星 ──
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const b = PARAMS.bevel ?? 0.06
    if (Math.abs(b - bevelSize) > 1e-4) {
      bevelSize = b
      starBevel.geometry.dispose()
      starBevel.geometry = makeStar(true) // 左星不动，作为对照
    }
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 主光 + 冷补光：专门照亮倒角边缘的高光
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.3)
dir.position.set(3, 5, 4)
scene.add(dir)
const fill = new THREE.DirectionalLight(0x88aaff, 0.5)
fill.position.set(-4, 1, -3)
scene.add(fill)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.008
  const ry = Math.sin(t) * 0.7
  starFlat.rotation.y = ry
  starBevel.rotation.y = ry
  starFlat.rotation.x = 0.3
  starBevel.rotation.x = 0.3
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()

// ★ 试着改这里：把左星也换成 makeStar(true)，再分别调 depth
//   和 bevelThickness 体会"厚度"与"倒角"是两个独立维度；
//   把 bevelSize 拉满超过内半径，星角会自相交出破面——倒角不能大于轮廓细节。`.trim(),
    params: [
      { key: 'bevel', label: '倒角大小', min: 0.01, max: 0.15, step: 0.01, default: 0.06, group: '挤出' },
    ],
  },
]
