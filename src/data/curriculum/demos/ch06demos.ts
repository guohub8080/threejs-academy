import type { IInlineDemo } from './index'
import type { IParamDef } from '../types'

// 单栋楼演示的参数（建筑生成）
const BUILDING_PARAMS: IParamDef[] = [
  { key: 'floors', label: '楼层数', min: 2, max: 20, step: 1, default: 10, group: '建筑' },
  { key: 'litRatio', label: '亮灯比例', min: 0, max: 1, step: 0.05, default: 0.5, group: '窗户' },
]

// 第6章内嵌 demo（正文 ```demo 块引用）
export const ch06Demos: IInlineDemo[] = [
  // ============ 6.1 粒子系统实战 ============
  {
    id: 'ch06-demo-points-scale',
    title: '一个 Points 装下全部粒子：数量翻倍 draw call 仍是 1',
    code: `// 最小例子：无论 100 粒还是 3000 粒，Points 始终只有 1 次 draw call
// 左上角 HUD 实时显示 renderer.info.render.calls（真实引擎统计，不是猜的）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x050810)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 0, 8)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ★ 试着改这里：粒子数量从 100 到 3000，观察 HUD 的 calls 数字变不变
const COUNT = 1000

// 经典三数组：位置 + 颜色，一次性分配（循环内绝不 new，防 GC 卡顿）
const positions = new Float32Array(COUNT * 3)
const colors = new Float32Array(COUNT * 3)
for (let i = 0; i < COUNT; i++) {
  const i3 = i * 3
  // 球面均匀分布（复习：acos 技巧防两极堆积）
  const r = 2 + Math.random() * 2
  const theta = Math.random() * Math.PI * 2
  const phi = Math.acos(2 * Math.random() - 1)
  positions[i3] = r * Math.sin(phi) * Math.cos(theta)
  positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta)
  positions[i3 + 2] = r * Math.cos(phi)
  const c = new THREE.Color().setHSL(0.6 + Math.random() * 0.25, 0.8, 0.6)
  colors[i3] = c.r; colors[i3 + 1] = c.g; colors[i3 + 2] = c.b
}

const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
// vertexColors：让每个粒子用自己数组里的颜色
const mat = new THREE.PointsMaterial({ size: 0.08, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending })

// 关键：一个 Points 对象承载全部粒子 —— 无论 COUNT 多大都只 1 次 draw call
scene.add(new THREE.Points(geo, mat))

// HUD：从 renderer.info 读真实 draw call 数
const hud = document.createElement('div')
hud.style.cssText = 'position:fixed;top:8px;left:8px;font:12px/1.6 monospace;color:#7dd3fc;background:rgba(0,0,0,0.5);padding:4px 8px;border-radius:4px;pointer-events:none;white-space:pre;'

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // 整体缓慢旋转即可看到立体感
  scene.children[0].rotation.y = t * 0.3
  renderer.render(scene, camera)
  hud.textContent = '粒子数: ' + COUNT + '\\ndraw call: ' + renderer.info.render.calls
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
document.body.appendChild(hud)
resize()
animate()
`.trim(),
  },
  {
    id: 'ch06-demo-blending-mode',
    title: '加法混合 vs 普通混合：发光感的灵魂对比',
    code: `// 最小对比实验：左右两团完全相同的粒子，只有混合模式不同
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x050810)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 0, 10)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 造一团"故意密集重叠"的粒子（重叠才能看出混合差异）
function makeCloud(blending) {
  const N = 600
  const pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const i3 = i * 3
    // 高斯式聚拢：小范围随机，粒子大量重叠
    pos[i3] = (Math.random() - 0.5) * 1.6
    pos[i3 + 1] = (Math.random() - 0.5) * 1.6
    pos[i3 + 2] = (Math.random() - 0.5) * 1.6
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  // 两团唯一区别：blending 参数
  const mat = new THREE.PointsMaterial({
    size: 0.25,
    color: 0x66ccff,      // ★ 试着改这里：换成 0xff8844 暖色试试
    transparent: true,
    opacity: 0.5,
    blending,             // 左 Additive（加法）/ 右 Normal（普通 alpha）
    depthWrite: false,    // 粒子不写深度，避免互相遮挡切割
  })
  return new THREE.Points(geo, mat)
}

const left = makeCloud(THREE.AdditiveBlending)
left.position.x = -2.6   // 左边：加法混合
const right = makeCloud(THREE.NormalBlending)
right.position.x = 2.6   // 右边：普通混合
scene.add(left, right)

// 两个文字标签用 sprite 太麻烦？直接用 DOM 叠加最简单
const label = document.createElement('div')
label.style.cssText = 'position:fixed;top:8px;left:0;right:0;text-align:center;font:12px monospace;color:#94a3b8;pointer-events:none;'
label.textContent = '左：AdditiveBlending（发光感）　　右：NormalBlending（普通半透明）'

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.02
  left.rotation.y = t; right.rotation.y = t  // 同步转，保证对比公平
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
document.body.appendChild(label)
resize()
animate()
`.trim(),
  },
  {
    id: 'ch06-demo-sphere-uniform',
    title: '球面均匀分布：acos 技巧前后对比',
    code: `// 左球：phi = random()*PI（两极堆积）　右球：acos(2u-1)（真正均匀）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x050810)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 11)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 生成一壳层粒子球。naive = true 用错误公式，false 用 acos 技巧
function makeShell(naive) {
  const N = 800
  const pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const i3 = i * 3
    const r = 2.2 // 固定半径：只看"表面"分布，问题一目了然
    const theta = Math.random() * Math.PI * 2
    // ★ 对比点就在这一行：
    const phi = naive
      ? Math.random() * Math.PI          // 错误：纬度圈周长不同却等概率采样
      : Math.acos(2 * Math.random() - 1) // 正确：先均匀取余弦再反算
    pos[i3] = r * Math.sin(phi) * Math.cos(theta)
    pos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    pos[i3 + 2] = r * Math.cos(phi)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const mat = new THREE.PointsMaterial({ size: 0.06, color: 0x7dd3fc, transparent: true, opacity: 0.9 })
  return new THREE.Points(geo, mat)
}

const bad = makeShell(true);  bad.position.x = -3
const good = makeShell(false); good.position.x = 3
scene.add(bad, good)

const label = document.createElement('div')
label.style.cssText = 'position:fixed;top:8px;left:0;right:0;text-align:center;font:12px monospace;color:#94a3b8;pointer-events:none;'
label.textContent = '左：random()*PI（两极堆积❌）　　右：acos(2u-1)（均匀✓）'

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.008
  bad.rotation.y = t; good.rotation.y = t // 同步旋转，盯着两极看密度差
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
document.body.appendChild(label)
resize()
animate()
`.trim(),
  },

  // ============ 6.2 性能优化实战 ============
  {
    id: 'ch06-demo-shared-material',
    title: '共享 geometry/material 的最小对比：内存与程序数差异',
    code: `// 最小例子：30 个盒子，对比"每盒独立 new" vs "全局共享一份"
// HUD 显示 renderer.info 里的 programs / geometries（真实引擎账本）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 4, 12)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 1)
dl.position.set(5, 10, 7)
scene.add(dl)

const group = new THREE.Group()
scene.add(group)

// ★ 试着改这里：true = 共享一份 geometry + 一份 material；false = 每个盒子各 new 一份
const SHARED = true

const sharedGeo = new THREE.BoxGeometry(1, 1, 1)
const sharedMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })

for (let i = 0; i < 30; i++) {
  const geo = SHARED ? sharedGeo : new THREE.BoxGeometry(1, 1, 1) // 独立几何体 = 显存翻倍浪费
  const mat = SHARED ? sharedMat : new THREE.MeshStandardMaterial({ color: 0xf59e0b }) // 独立材质同理
  const m = new THREE.Mesh(geo, mat)
  // 摆成 5x6 网格
  m.position.set((i % 5) * 2 - 4, Math.floor(i / 5) * 1.5 - 2, 0)
  m.rotation.y = i * 0.3 // 错开角度，视觉不呆板
  group.add(m)
}

// HUD：renderer.info 是引擎的"资源账本"
// programs = 编译的着色器程序数；geometries = 未释放的几何体数
const hud = document.createElement('div')
hud.style.cssText = 'position:fixed;top:8px;left:8px;font:12px/1.6 monospace;color:#7dd3fc;background:rgba(0,0,0,0.5);padding:4px 8px;border-radius:4px;pointer-events:none;white-space:pre;'

function animate() {
  requestAnimationFrame(animate)
  group.rotation.y += 0.005
  renderer.render(scene, camera)
  hud.textContent =
    '模式: ' + (SHARED ? '共享 geo+mat' : '独立 new 30 份') +
    '\\ndraw call: ' + renderer.info.render.calls + '（两种模式都是 30，见正文说明）' +
    '\\nprograms: ' + renderer.info.programs.length +
    '\\ngeometries: ' + renderer.info.memory.geometries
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
document.body.appendChild(hud)
resize()
animate()
`.trim(),
  },
  {
    id: 'ch06-demo-instanced-grid',
    title: '一行 InstancedMesh：1000 个方块只有 1 次 draw call',
    code: `// InstancedMesh 最小例子：参数控制实例数，HUD 见证 draw call 恒为 1
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300)
camera.position.set(16, 14, 20)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(8, 15, 6)
scene.add(dl)

// 可调参数（由滑杆注入）
let COUNT = 1000 // ★ 代码方式也可以直接改这个数
function applyParams() {
  if (typeof PARAMS !== 'undefined') COUNT = Math.floor(PARAMS.count ?? 1000)
  rebuild()
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

const group = new THREE.Group()
scene.add(group)

function rebuild() {
  // 清理旧实例（谁 new 谁 dispose）
  for (let i = group.children.length - 1; i >= 0; i--) {
    group.remove(group.children[i])
  }
  // 核心 3 行：一个 geometry + 一个 material + 一个 InstancedMesh = 全部方块
  const geo = new THREE.BoxGeometry(1, 1, 1)
  const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })
  const im = new THREE.InstancedMesh(geo, mat, COUNT)
  const dummy = new THREE.Object3D() // 借 Object3D 算矩阵，比手写 compose 直观
  const SIDE = Math.ceil(Math.sqrt(COUNT))
  for (let i = 0; i < COUNT; i++) {
    const x = i % SIDE, z = Math.floor(i / SIDE)
    dummy.position.set(x - SIDE / 2, 0.5 + (x % 3) * 0.4, z - SIDE / 2) // 高度按列波浪起伏
    dummy.scale.set(0.8, 0.5 + (x % 3) * 0.4, 0.8)
    dummy.updateMatrix()          // 把 position/scale 烘进矩阵
    im.setMatrixAt(i, dummy.matrix) // 写入第 i 个实例
  }
  im.instanceMatrix.needsUpdate = true // 改完必须置，否则 GPU 不知道
  group.add(im)
}

const hud = document.createElement('div')
hud.style.cssText = 'position:fixed;top:8px;left:8px;font:12px/1.6 monospace;color:#7dd3fc;background:rgba(0,0,0,0.5);padding:4px 8px;border-radius:4px;pointer-events:none;white-space:pre;'

function animate() {
  requestAnimationFrame(animate)
  group.rotation.y += 0.004
  renderer.render(scene, camera)
  hud.textContent = '实例数: ' + COUNT + '\\ndraw call: ' + renderer.info.render.calls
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
document.body.appendChild(hud)
resize()
animate()
`.trim(),
    params: [
      { key: 'count', label: '实例数量', min: 100, max: 4000, step: 100, default: 1000, group: '规模' },
    ],
  },

  // ============ 6.3 程序化生成 ============
  {
    id: 'ch06-demo-seed-random',
    title: '固定种子随机：同一颗种子 = 同一座"城"',
    code: `// 种子的威力：两次调用 mulberry32(2024) 生成完全相同的方块布局
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
camera.position.set(0, 14, 22)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 1)
dl.position.set(6, 12, 8)
scene.add(dl)

// 固定种子随机数（和正文同一实现）
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const geo = new THREE.BoxGeometry(1, 1, 1)
const matA = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }) // 橙城
const matB = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 }) // 青城

// 用同一颗种子生成一片小方块城。两次调用 → 布局完全一致
// ★ 试着改这里：把 seed 换成 7 或 12345，两座城会一起变成另一个布局
function seedCity(seed, x0, mat) {
  const g = new THREE.Group()
  const rnd = mulberry32(seed)
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x0 + Math.floor(rnd() * 9) - 4, rnd() * 2 + 0.5, Math.floor(rnd() * 9) - 4)
    m.scale.set(0.7, 0.5 + rnd() * 2, 0.7)
    g.add(m)
  }
  return g
}

const cityA = seedCity(2024, -7, matA) // 第一次生成
const cityB = seedCity(2024, 7, matB)  // 第二次生成 —— 一模一样！
scene.add(cityA, cityB)

const label = document.createElement('div')
label.style.cssText = 'position:fixed;top:8px;left:0;right:0;text-align:center;font:12px monospace;color:#94a3b8;pointer-events:none;'
label.textContent = '两次 mulberry32(2024) 生成的城市完全相同 —— 这就是"种子世界"'

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.005
  cityA.rotation.y = t; cityB.rotation.y = t // 同步旋转方便逐个对比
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
document.body.appendChild(label)
resize()
animate()
`.trim(),
  },
  {
    id: 'ch06-demo-single-building',
    title: '单栋程序化建筑：一栋楼 + InstancedMesh 窗户',
    code: `// 城市的最小单元：一栋楼 = 1 个盒子 + 2 个 InstancedMesh（亮窗/暗窗）
// 滑杆调楼层数和亮灯比例，正文大城市的规则在这里逐一对应
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0a0e1a)
scene.fog = new THREE.Fog(0x0a0e1a, 20, 60) // 一行雾效：氛围立刻夜景化
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
camera.position.set(10, 8, 14)
camera.lookAt(0, 4, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0x334466, 0.9))
const sun = new THREE.DirectionalLight(0xffaa66, 1.4)
sun.position.set(-8, 12, 6)
scene.add(sun)

// 楼体：共享一个单位盒子，scale 变形
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x27304a, roughness: 0.7, metalness: 0.2 })
const winOnMat = new THREE.MeshBasicMaterial({ color: 0xffd977 })  // 亮窗：Basic 不受光像灯
const winOffMat = new THREE.MeshBasicMaterial({ color: 0x2a3348 }) // 暗窗

let cfg = { floors: 10, litRatio: 0.5 }
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    cfg.floors = Math.floor(PARAMS.floors ?? 10)
    cfg.litRatio = PARAMS.litRatio ?? 0.5
  }
  rebuild()
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

const group = new THREE.Group()
scene.add(group)
const rnd = (function mulberry32(a) { // 固定种子：调楼层时亮暗模式稳定不闪变
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
})(2024)

function rebuild() {
  for (let i = group.children.length - 1; i >= 0; i--) group.remove(group.children[i])
  const W = 3, D = 3
  const h = cfg.floors * 1.1
  // 楼体：y = h/2 让盒子"坐"在地面
  const body = new THREE.Mesh(boxGeo, bodyMat)
  body.scale.set(W, h, D)
  body.position.y = h / 2
  group.add(body)

  // 窗户：先收集亮/暗两个坐标数组（先收集后渲染）
  const on = [], off = []
  for (let f = 1; f <= cfg.floors; f++) {
    const y = f * 1.1
    for (let s = 0; s < 4; s++) {       // 四个朝面
      for (let k = -1; k <= 1; k += 2) { // 每面 2 扇
        const off1 = k * W * 0.22, off2 = k * D * 0.22
        let p
        if (s === 0) p = [off1, y, D / 2 + 0.02]
        else if (s === 1) p = [off1, y, -D / 2 - 0.02]
        else if (s === 2) p = [W / 2 + 0.02, y, off2]
        else p = [-W / 2 - 0.02, y, off2]
        // ★ 核心规则：litRatio 概率亮灯 —— 夜景的生命感就这一个 if
        if (rnd() < cfg.litRatio) on.push(p); else off.push(p)
      }
    }
  }
  // 亮窗/暗窗各一个 InstancedMesh：几百扇窗 = 2 次 draw call
  const dummy = new THREE.Object3D()
  function instancing(list, mat) {
    if (!list.length) return
    const im = new THREE.InstancedMesh(boxGeo, mat, list.length)
    list.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2])
      dummy.scale.set(0.35, 0.5, 0.06)
      dummy.updateMatrix()
      im.setMatrixAt(i, dummy.matrix)
    })
    group.add(im)
  }
  instancing(on, winOnMat)
  instancing(off, winOffMat)
}

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.004
  // 相机绕楼慢转，像围着楼盘考察
  camera.position.set(Math.cos(t) * 14, 7, Math.sin(t) * 14)
  camera.lookAt(0, cfg.floors * 0.55, 0)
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
    params: BUILDING_PARAMS,
  },
]
