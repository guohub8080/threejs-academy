import type { IInlineDemo } from './index'

// 第3章内嵌 demo（正文 ```demo 块引用）——每个 demo 只演示正文当前段落的单一概念
export const ch03Demos: IInlineDemo[] = [
  // ---------- 3.1 漫反射：N·L 余弦定律 ----------
  {
    id: 'ch03-demo-lambert-orbit',
    title: '单光源绕球：直观感受 N·L 漫反射',
    code: `// 最小漫反射演示：一盏点光源绕着 Lambert 球转圈
// 观察要点：永远只有"正对光源"的那半球亮 —— 亮度 = N·L（法线与光向的夹角余弦）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 5)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// Lambert 材质：只算漫反射项，没有高光干扰，最适合观察 N·L
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.3, 48, 48),
  new THREE.MeshLambertMaterial({ color: 0x34d399 })
)
scene.add(sphere)

// 唯一的光源：白色点光源（橙色可视化小球标记位置）
const light = new THREE.PointLight(0xffffff, 30, 20)
scene.add(light)
const helper = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xff6b35 })  // Basic 材质 = 自发光的"灯泡"
)
scene.add(helper)
// 注意：这里故意不加 AmbientLight —— 加了环境光，明暗过渡就不纯粹了

// ★ 试着改这里：半径/高度，观察亮区形状如何随光的位置变化
const R = 2.6
const H = 0

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  light.position.set(Math.cos(t) * R, H, Math.sin(t) * R)  // 光源绕球画圆
  helper.position.copy(light.position)
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120  // 内嵌画布更小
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
`.trim(),
  },
  // ---------- 3.1 环境光：暗部提亮与"发灰"代价 ----------
  {
    id: 'ch03-demo-ambient',
    title: '环境光增量实验：从死黑到发灰',
    code: `// 最小环境光演示：一盏平行光照球，用滑块从 0 拉高环境光
// 观察要点：暗部从"死黑"逐渐被提亮，但拉太高后整个球发灰、失去立体感
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 5)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.4, 48, 48),
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6 })
)
scene.add(sphere)

// 唯一的方向光：从右上方打，决定明暗分界
const dir = new THREE.DirectionalLight(0xffffff, 2)
dir.position.set(3, 4, 2)
scene.add(dir)

// 环境光：无方向、无位置，均匀提亮所有面 —— 本 demo 的主角
const ambient = new THREE.AmbientLight(0xffffff, 0)
scene.add(ambient)

// ---------- 参数面板机制：滑块控制环境光强度 ----------
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    ambient.intensity = PARAMS.ambient ?? 0  // ?? 回退默认值
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// ★ 试着改这里：把 ambient 换成蓝色 0x60a5fa，暗部会整体偏冷 —— 补光常用技巧
function animate() {
  requestAnimationFrame(animate)
  sphere.rotation.y += 0.004  // 缓慢自转，让明暗分界在表面流动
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
`.trim(),
    params: [
      { key: 'ambient', label: '环境光强度', min: 0, max: 2, step: 0.05, default: 0, group: '环境光' },
    ],
  },
  // ---------- 3.2 Phong shininess：高光锐利度 ----------
  {
    id: 'ch03-demo-shininess',
    title: 'shininess 三档对比：橡胶 → 塑料 → 金属',
    code: `// 最小高光演示：三个 Phong 球只有 shininess 不同（5 / 40 / 150）
// 观察要点：同一盏灯下，高光从"大而糊"到"小而锐"——这就是 (R·V)^n 里指数 n 的作用
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.5, 6)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const geo = new THREE.SphereGeometry(0.9, 48, 48)  // 共享几何体：控制变量，只改材质
const shininessValues = [5, 40, 150]  // ★ 试着改这里：加一档 1000 感受"镜面高光"
const group = new THREE.Group()
shininessValues.forEach((sv, i) => {
  const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({
    color: 0x10b981,
    shininess: sv,        // 高光指数 n：越大高光越小越锐
    specular: 0x666666,   // 高光颜色（默认 0x111111 很克制，这里调亮便于观察）
  }))
  mesh.position.x = (i - 1) * 2.2  // 排成一行
  group.add(mesh)
})
scene.add(group)

// 单一白色平行光 + 极弱环境光，保证高光形态差异只归因于 shininess
const dir = new THREE.DirectionalLight(0xffffff, 2.5)
dir.position.set(2, 3, 4)
scene.add(dir)
scene.add(new THREE.AmbientLight(0xffffff, 0.1))

function animate() {
  requestAnimationFrame(animate)
  group.rotation.y = Math.sin(performance.now() * 0.0004) * 0.6  // 缓慢左右转：高光随视角流动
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
`.trim(),
  },
  // ---------- 3.3 roughness：微表面离散度 ----------
  {
    id: 'ch03-demo-roughness-row',
    title: 'roughness 0 → 1：高光从锐利到弥散',
    code: `// 最小粗糙度演示：五个 Standard 球只有 roughness 不同（0 / 0.25 / 0.5 / 0.75 / 1）
// 观察要点：同一盏灯的高光斑从"小而亮"逐渐变成"大而散"——微表面法线越来越乱
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.4, 6.5)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const geo = new THREE.SphereGeometry(0.7, 48, 48)
const group = new THREE.Group()
for (let i = 0; i < 5; i++) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0xc0c5ce,   // 中性灰：排除颜色干扰，聚焦高光形态
    metalness: 0,      // 非金属：只看 roughness 单一变量
    roughness: i / 4,  // 0、0.25、0.5、0.75、1 五档
  }))
  mesh.position.x = (i - 2) * 1.7
  group.add(mesh)
}
scene.add(group)

// 单一强平行光制造清晰高光斑
const dir = new THREE.DirectionalLight(0xffffff, 3)
dir.position.set(0, 3, 4)  // ★ 试着改这里：把光挪到侧面 (4,3,0)，转动时高光轨迹完全不同
scene.add(dir)

function animate() {
  requestAnimationFrame(animate)
  group.rotation.y = Math.sin(performance.now() * 0.0004) * 0.7  // 转动让高光扫过每个球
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
`.trim(),
  },
  // ---------- 3.3 metalness：F0 与能量守恒 ----------
  {
    id: 'ch03-demo-metalness',
    title: '拖动 metalness：颜色从漫反射"搬进"反射',
    code: `// 最小金属度演示：单个 Standard 球 + 简易环境贴图，滑块控制 metalness 0 → 1
// 观察要点：拉到 1 时球的橙色不再是"漫反射色"，而是成为反射率 F0 ——
//          暗部变黑（漫反射被移除），反射内容变橙（彩色金属的本色来源）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 程序化"假天空"环境贴图：上亮下暗 + 两个白色"窗户"，金属反射时能拉出高光条
const c = document.createElement('canvas')
c.width = 256; c.height = 128
const ctx = c.getContext('2d')
const g = ctx.createLinearGradient(0, 0, 0, 128)
g.addColorStop(0, '#5a6a85')
g.addColorStop(0.5, '#2a3245')
g.addColorStop(1, '#0c0f18')
ctx.fillStyle = g
ctx.fillRect(0, 0, 256, 128)
ctx.fillStyle = '#ffffff'
ctx.fillRect(40, 20, 30, 40)
ctx.fillRect(180, 20, 30, 40)
const envTex = new THREE.CanvasTexture(c)
envTex.mapping = THREE.EquirectangularReflectionMapping
scene.environment = envTex  // 没有它，metalness=1 的球会几乎全黑

const mat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0, roughness: 0.25 })
const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.4, 48, 48), mat)
scene.add(sphere)

// ---------- 参数面板机制：滑块控制 metalness ----------
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    mat.metalness = PARAMS.metalness ?? 0
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  sphere.rotation.y += 0.003  // 缓慢自转，让"窗户"高光条在表面流动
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
`.trim(),
    params: [
      { key: 'metalness', label: 'metalness 金属度', min: 0, max: 1, step: 0.05, default: 0, group: 'PBR' },
    ],
  },
  // ---------- 3.4 normalMap：只用法线贴图的"骗光照" ----------
  {
    id: 'ch03-demo-normal-only',
    title: '只有一张法线贴图：平面如何"骗"出凹凸',
    code: `// 最小法线贴图演示：纯色平面 + 手绘砖纹 normalMap，光源左右扫动
// 观察要点：几何完全是个平面，但明暗交界让人"看到"凸起的砖 —— 亮度只认被扰动的法线
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 3.5)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 手绘法线贴图：平坦 = rgb(128,128,255)；砖四周画坡（R/G 通道偏移 128）
const c = document.createElement('canvas')
c.width = 256; c.height = 256
const ctx = c.getContext('2d')
ctx.fillStyle = 'rgb(128,128,255)'
ctx.fillRect(0, 0, 256, 256)
const bw = 64, bh = 64, gap = 6
for (let row = 0; row < 4; row++) {
  const offset = (row % 2) * (bw / 2)  // 砖墙错缝
  for (let col = -1; col < 5; col++) {
    const x = col * bw + offset, y = row * bh
    ctx.fillStyle = 'rgb(128,200,255)'; ctx.fillRect(x, y, bw, gap)            // 上坡 G>128
    ctx.fillStyle = 'rgb(128,60,255)';  ctx.fillRect(x, y + bh - gap, bw, gap) // 下坡 G<128
    ctx.fillStyle = 'rgb(60,128,255)';  ctx.fillRect(x, y, gap, bh)            // 左坡 R<128
    ctx.fillStyle = 'rgb(200,128,255)'; ctx.fillRect(x + bw - gap, y, gap, bh) // 右坡 R>128
  }
}
const normalTex = new THREE.CanvasTexture(c)

const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(3.5, 3.5),  // PlaneGeometry 自带正确 uv，normalMap 的前提
  new THREE.MeshStandardMaterial({
    color: 0x8a90a0,        // 纯色 albedo：没有 map，凹凸感全部来自 normalMap
    normalMap: normalTex,
    roughness: 0.7,
  })
)
scene.add(wall)

// 唯一的光：左右扫动 —— 法线贴图的效果依赖"明暗随光向变化"，静止光下几乎不可见
const light = new THREE.DirectionalLight(0xffffff, 2.5)
scene.add(light)
scene.add(new THREE.AmbientLight(0xffffff, 0.1))

// ---------- 参数面板机制：滑块控制法线强度 ----------
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const s = PARAMS.normalScale ?? 1
    wall.material.normalScale.set(s, s)  // y 取负可翻转凹凸方向，试着改成 (s, -s)
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  light.position.set(Math.sin(t) * 3, 2, 3)  // 光在左右 ±3 之间扫动，亮坡/暗坡随之互换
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
`.trim(),
    params: [
      { key: 'normalScale', label: '法线强度', min: 0, max: 2, step: 0.1, default: 1, group: '法线贴图' },
    ],
  },
  // ---------- 3.5 shadow.bias：acne 与 peter-panning 的钢丝 ----------
  {
    id: 'ch03-demo-shadow-bias',
    title: 'bias 走钢丝：条纹粉刺 vs 影子脱脚',
    code: `// 最小 bias 演示：故意用 256x256 的低分辨率阴影贴图放大误差，
// 滑动 bias 从正到负，依次看到：acne 条纹 → 干净阴影 → peter-panning 脱脚
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 2.5, 5)
camera.lookAt(0, 0.4, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

// 地面接收阴影
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.MeshStandardMaterial({ color: 0x27304a, roughness: 0.9 })
)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

// 一个贴地的方块：acne 最容易出现在它的底面和侧面
const box = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.4, 1.4),
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
)
box.position.y = 0.7
box.castShadow = true
box.receiveShadow = true  // 自己也接收 —— acne 就长在"自己照自己"的地方
scene.add(box)

const light = new THREE.DirectionalLight(0xffffff, 2.2)
light.position.set(3, 5, 2)
light.castShadow = true
// 故意压低分辨率：贴图像素越粗，深度比较误差越大，acne 越明显
light.shadow.mapSize.set(256, 256)  // ★ 试着改这里：改成 1024 后 acne 自己就消失大半
light.shadow.camera.left = -5
light.shadow.camera.right = 5
light.shadow.camera.top = 5
light.shadow.camera.bottom = -5
light.shadow.camera.near = 0.5
light.shadow.camera.far = 15
scene.add(light)
scene.add(new THREE.AmbientLight(0xffffff, 0.15))

// ---------- 参数面板机制：滑块控制 bias（正 → 负） ----------
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    light.shadow.bias = PARAMS.bias ?? -0.0005
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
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
`.trim(),
    params: [
      { key: 'bias', label: 'shadow.bias', min: -0.005, max: 0.005, step: 0.0001, default: 0.001, group: '阴影' },
    ],
  },
]
