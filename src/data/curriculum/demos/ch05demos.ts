import type { IInlineDemo } from './index'

// 第五章内嵌 demo（正文 ```demo 块引用）
// 原则：只演示当前段落讲的单一概念，比右栏主演示更小、更聚焦
export const ch05Demos: IInlineDemo[] = [
  // ---------- 5.1 ----------
  {
    id: 'ch05-demo-raf-min',
    title: '最小 rAF 动画骨架：更新 + 渲染循环',
    code: `// 最小 requestAnimationFrame 动画：整个循环只有"更新 → 渲染 → 请求下一帧"三步
// 先搭好三件套
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 1.2, 4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 一个立方体 + 两盏灯，仅此而已
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
)
scene.add(cube)
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.1)
dir.position.set(3, 4, 2)
scene.add(dir)

// ---------- 核心三行：rAF 动画骨架 ----------
let t = 0
function animate() {
  requestAnimationFrame(animate)   // ① 请求下一帧（浏览器重绘前回调）
  t += 0.016                       // ② 更新状态（先改数据）
  // ★ 试着改这里：换成 rotation.x / rotation.z，或把 0.01 改大改小
  cube.rotation.y = t * 1.0        //    角度 = f(t)：绝对式写法
  cube.position.y = Math.sin(t * 2) * 0.3  // 顺便上下浮动
  renderer.render(scene, camera)   // ③ 渲染（把数据画出来）
}

// 正方形画布自适应 + 页面挂载
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120 // 内嵌 demo 更小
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
  {
    id: 'ch05-demo-orbit-sphere',
    title: '球坐标相机：拖拽改 θ/φ，滚轮改 r',
    code: `// OrbitControls 的最小内核：把相机约束在球面上，用 (r, θ, φ) 三个数描述位置
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 场景：中心一个环面结 + 地面网格做空间参照
const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.6, 0.2, 120, 16),
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.6, roughness: 0.3 })
)
scene.add(knot)
scene.add(new THREE.GridHelper(10, 20, 0x1e293b, 0x1e293b))
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dl = new THREE.DirectionalLight(0xffffff, 1.2)
dl.position.set(4, 6, 3)
scene.add(dl)

// ---------- 球坐标状态：半径 r、水平角 θ、垂直角 φ ----------
let theta = 0.6   // 水平角（绕 y 轴，从 z 轴量起）
let phi = 1.0     // 垂直角（φ=0 在正上方，φ=π 在正下方）
let radius = 4    // 相机到注视点的距离（滚轮改它）
const target = new THREE.Vector3(0, 0.5, 0)

// 球坐标 → 直角坐标，唯一的核心公式
function updateCamera() {
  camera.position.set(
    target.x + radius * Math.sin(phi) * Math.sin(theta), // x = r·sinφ·sinθ
    target.y + radius * Math.cos(phi),                   // y = r·cosφ
    target.z + radius * Math.sin(phi) * Math.cos(theta)  // z = r·sinφ·cosθ
  )
  camera.lookAt(target)
}
updateCamera()

// 拖拽 = 改 θ/φ；滚轮 = 改 r。交互只改数据，位置由公式算出
const canvas = renderer.domElement
let dragging = false, px = 0, py = 0
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  theta -= (e.clientX - px) * 0.01
  // φ 夹在 (0.05, π-0.05)，防止越过极点翻转。★ 试着改成 (-0.5, π+0.5) 拖到头顶试试！
  phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi - (e.clientY - py) * 0.01))
  px = e.clientX; py = e.clientY
  updateCamera()
})
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  radius = Math.max(1.5, Math.min(12, radius + e.deltaY * 0.01)) // ★ 滚轮灵敏度 0.01
  updateCamera()
}, { passive: false })

// 缓慢自转让场景有"活着"的感觉（与相机控制互不干扰）
function animate() {
  requestAnimationFrame(animate)
  knot.rotation.y += 0.005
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
  // ---------- 5.2 ----------
  {
    id: 'ch05-demo-parent-child',
    title: '父转子随：子物体 position 一个字没变却绕圈',
    code: `// 父子级联的最小例：父 Object3D 旋转，子方块的 position 从未改变，却跟着绕圈
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(4, 3, 5)
camera.lookAt(0, 0.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 3)
scene.add(dl)
scene.add(new THREE.GridHelper(10, 20, 0x1e293b, 0x1e293b))

// 父节点：Object3D 是纯"骨架"，本身不可渲染，只携带变换
const parent = new THREE.Object3D()
scene.add(parent)

// 子方块：position 是"相对父级"的局部坐标，设好后再也没动过
const child = new THREE.Mesh(
  new THREE.BoxGeometry(0.5, 0.5, 0.5),
  new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
)
// ★ 试着改这里：改局部 x/z，看轨道半径怎么变（父级旋转不影响它）
child.position.set(2, 0.5, 0)
parent.add(child)

// 轨道轨迹参考圈（不受父级影响，直接挂在 scene 上）
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2, 0.01, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0x334155 })
)
ring.rotation.x = Math.PI / 2
ring.position.y = 0.5
scene.add(ring)

// 中心细柱标出父节点的旋转轴
const axis = new THREE.Mesh(
  new THREE.CylinderGeometry(0.05, 0.05, 1.4, 12),
  new THREE.MeshStandardMaterial({ color: 0x64748b })
)
scene.add(axis)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  // 唯一被驱动的量：父级的 rotation.y。
  // 子方块的 matrixWorld = 父.matrixWorld × 子.matrix，被"传染"着绕圈
  parent.rotation.y = t * 1.2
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
  {
    id: 'ch05-demo-gimbal',
    title: '万向锁：中间轴转 90° 后，第一/三轴转出同样的效果',
    code: `// 欧拉角万向锁最小实验：两个方块中间轴都停在 90°，
// 红的只动 X 轴、蓝的只动 Z 轴 —— 却转出一模一样的效果（丢了一个自由度）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 1.5, 5)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 3)
scene.add(dl)

// 两个贴了"叶片"的方块（叶片让绕轴自转肉眼可见）
function makeBox(color, x, bladeColor) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  )
  box.add(new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.95, 0.06),
    new THREE.MeshBasicMaterial({ color: bladeColor, side: THREE.DoubleSide })
  ))
  box.position.x = x
  scene.add(box)
  return box
}
const red = makeBox(0xef4444, -1.4, 0x7f1d1d)  // 只动 X 轴
const blue = makeBox(0x3b82f6, 1.4, 0x1e3a8a)  // 只动 Z 轴

// 每个方块贴一个标签
function label(text, x) {
  const el = document.createElement('div')
  el.textContent = text
  el.style.cssText = 'position:fixed;font:12px monospace;color:#94a3b8;pointer-events:none'
  el.style.left = 'calc(50% + ' + x + 'px)'
  el.style.top = '10px'
  document.body.appendChild(el)
}

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  // 关键前提：中间轴 Y 转到 ±90°（欧拉角默认 XYZ 顺序，Y 是中间轴）
  // ★ 试着改这里：把 Math.PI / 2 改成 0.5 —— 一旦偏离 90°，两轴立刻恢复差异！
  const lockAngle = Math.PI / 2
  red.rotation.set(t, lockAngle, 0)   // X 轴在转
  blue.rotation.set(0, lockAngle, t)  // Z 轴在转
  // 90° 时两者转出完全相同的运动 → 第一、三轴的旋转平面重合 = 万向锁
  label('red: 只转 X（Y=90°）', -140)
  label('blue: 只转 Z（Y=90°）', 60)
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
  // ---------- 5.3 ----------
  {
    id: 'ch05-demo-ray-hover',
    title: '单物体射线拾取：鼠标悬停高亮的最小实现',
    code: `// Raycaster hover 高亮的最小例：像素 → NDC → 世界射线 → 命中判定
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 1.5, 4.5)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 3)
scene.add(dl)
scene.add(new THREE.GridHelper(10, 20, 0x1e293b, 0x1e293b))

// 待拾取物体：一个环面结（表面复杂，最适合验证拾取精度）
const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.7, 0.22, 140, 20),
  new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.35, metalness: 0.3 })
)
scene.add(knot)

// ---------- 拾取三件套 ----------
const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let hovered = false // 悬停状态（进入/离开要成对处理）

renderer.domElement.addEventListener('pointermove', e => {
  const rect = renderer.domElement.getBoundingClientRect() // 画布可能不铺满窗口
  // 像素 → NDC：x 用 ×2-1；y 方向相反必须取负！★ 试着去掉负号看"镜像"bug
  ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(ndc, camera)                     // NDC → 世界射线
  const hits = raycaster.intersectObjects([knot])          // 只对它求交
  if (hits.length && !hovered) {                           // 进入：点亮自发光
    knot.material.emissive.setHex(0x665500)
    hovered = true
  } else if (!hits.length && hovered) {                    // 离开：必须显式复原！
    knot.material.emissive.setHex(0x000000)
    hovered = false
  }
})

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  knot.rotation.y = t * 0.6  // 缓慢自转：验证"动态物体也能精确拾取"
  knot.rotation.x = t * 0.25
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
  // ---------- 5.4 ----------
  {
    id: 'ch05-demo-easing-inout',
    title: '缓动 In vs Out：两个小球同跑一条赛道',
    code: `// 缓动对比最小例：同样的线性进度 p，一个用 p²（In：慢起快收），一个用 1-(1-p)²（Out：快起慢收）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.8, 6.5)
camera.lookAt(0, 0.6, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 1.0)
dl.position.set(3, 5, 4)
scene.add(dl)
scene.add(new THREE.GridHelper(14, 28, 0x1e293b, 0x1e293b))

// 两条赛道：上 In 下 Out
function makeLane(y, color) {
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(6, 0.04, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 1 })
  )
  track.position.set(0, y, 0)
  scene.add(track)
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 18),
    new THREE.MeshStandardMaterial({ color, roughness: 0.3 })
  )
  ball.position.set(-2.7, y + 0.26, 0) // from = -2.7
  scene.add(ball)
  return ball
}
const inBall = makeLane(1.2, 0xef4444)   // easeIn：蓄力出发
const outBall = makeLane(0.2, 0x22c55e)  // easeOut：刹车站定

// 补间引擎：p = 时间进度，e = 缓动进度，位置 = from + (to-from)·e
const DURATION = 1.5, GAP = 0.7, FROM = -2.7, TO = 2.7
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  const local = t % (DURATION + GAP)              // 循环：单程 + 间歇
  const p = Math.min(local / DURATION, 1)         // 线性进度 [0,1]
  // ★ 试着改这里：把平方 2 改成 3（立方）势头更猛；换成 p*p*(3-2*p) 就是平滑插值
  const eIn = p * p                               // easeInQuad
  const eOut = 1 - (1 - p) * (1 - p)              // easeOutQuad
  inBall.position.x = FROM + (TO - FROM) * eIn    // 同一进度，不同性格
  outBall.position.x = FROM + (TO - FROM) * eOut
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
  // ---------- 5.5 ----------
  {
    id: 'ch05-demo-dt-vs-fixed',
    title: '固定步长 vs delta time：点击画面制造卡顿看谁掉队',
    code: `// 帧率无关最小实验：两个球"每秒转一圈"，红球用固定步长，绿球用 dt。
// 点击画布切换"模拟卡顿"，看红球当场掉队
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 2.5, 6)
camera.lookAt(0, 0.6, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 3)
scene.add(dl)
scene.add(new THREE.GridHelper(14, 28, 0x1e293b, 0x1e293b))

// 贴叶片的方块（叶片让自转可见）
function makeBox(color, x, bladeColor) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.8, 0.8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  )
  box.add(new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.85, 0.05),
    new THREE.MeshBasicMaterial({ color: bladeColor, side: THREE.DoubleSide })
  ))
  box.position.set(x, 0.8, 0)
  scene.add(box)
  return box
}
const red = makeBox(0xef4444, -1.5, 0x7f1d1d)   // ❌ 固定步长
const green = makeBox(0x22c55e, 1.5, 0x14532d)  // ✅ dt 缩放

// 点击切换模拟卡顿（忙等阻塞主线程，模拟掉帧）
let fakeLag = false
const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);font:12px monospace;color:#94a3b8;pointer-events:none'
document.body.appendChild(info)
renderer.domElement.addEventListener('pointerdown', () => { fakeLag = !fakeLag })

const SPEED = Math.PI * 2        // 目标角速度：每秒转一圈（2π 弧度/秒）
const clock = new THREE.Clock()  // 帧率无关的时间源

function animate() {
  requestAnimationFrame(animate)
  // ★ 试着改这里：把 30 改成 60（约等效 15fps），红球掉队更明显
  if (fakeLag) {
    const start = performance.now()
    while (performance.now() - start < 30) { /* 忙等 30ms */ }
  }
  const dt = Math.min(clock.getDelta(), 0.1) // clamp 防止切后台回来 dt 巨大
  red.rotation.y += (SPEED / 60)             // ❌ 隐含假设 60fps：掉帧就变慢
  green.rotation.y += SPEED * dt             // ✅ 速度 × 真实经过时间：任何帧率都同步
  info.textContent = fakeLag ? '模拟卡顿：开（点击关闭）' : '模拟卡顿：关（点击开启）'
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
]
