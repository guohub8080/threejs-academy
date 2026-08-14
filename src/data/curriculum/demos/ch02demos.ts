import type { IInlineDemo } from './index'

// 第二章内嵌 demo（正文 ```demo 块引用）
// 原则：每个 demo 只演示正文当前段落讲的「单一概念」，
// 比右栏主演示更小、更聚焦，配合「★ 试着改这里」引导动手。
export const ch02Demos: IInlineDemo[] = [
  // ============================================================
  // 2.1 内嵌 demo 1：只改 fov —— 观察"广角拉远 / 长焦推近"
  // ============================================================
  {
    id: 'ch02-demo-fov',
    title: '只动 fov：广角与长焦的区别（记得 updateProjectionMatrix）',
    params: [
      { key: 'fov', label: 'fov 视野角(°)', min: 15, max: 100, step: 5, default: 55, group: '相机' },
    ],
    code: `// 本 demo 只演示一件事：fov（垂直视野角）如何影响画面。
// 相机位置完全不动——画面变化 100% 来自 fov。
// 核心手势：改完 camera.fov 必须调用 updateProjectionMatrix()，
// 把这行注释掉试试，滑杆就"失灵"了（新手最高频 bug）。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)

// 相机固定在 (0, 1.5, 5)，始终不动
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 1.5, 5)
camera.lookAt(0, 0.5, 0)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 地面网格 + 一排立方体：网格线的透视收敛对 fov 最敏感
scene.add(new THREE.GridHelper(20, 20, 0x334155, 0x1e293b))
for (let i = -2; i <= 2; i++) {
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.8, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.4 })
  )
  cube.position.set(i * 1.6, 0.4, 0)
  scene.add(cube)
}
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// ★ 试着改这里：把 55 改成 25（长焦）或 95（广角），再点"运行"
let fov = 55

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    fov = PARAMS.fov ?? 55
    camera.fov = fov
    // 关键：改投影参数后必须手动更新投影矩阵，否则画面不变
    camera.updateProjectionMatrix()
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
animate()`.trim(),
  },

  // ============================================================
  // 2.1 内嵌 demo 2：scene.add —— 不上台的演员看不见
  // ============================================================
  {
    id: 'ch02-demo-sceneadd',
    title: '没被 scene.add 的物体就是"还在后台"',
    code: `// 本 demo 只演示一件事：Mesh 必须 scene.add() 才会被渲染。
// 场景里有两个球，但只有一个被 add——另一个永远不可见。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.5, 4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// 球 A：会被 add 进场景 → 可见
const sphereA = new THREE.Mesh(
  new THREE.SphereGeometry(0.6, 32, 32),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
)
sphereA.position.set(-1, 0.6, 0)
scene.add(sphereA) // ← 上舞台

// 球 B：创建了但从未 add → 渲染器根本不知道它的存在
const sphereB = new THREE.Mesh(
  new THREE.SphereGeometry(0.6, 32, 32),
  new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.4 })
)
sphereB.position.set(1, 0.6, 0)
// ★ 试着改这里：把下一行的注释去掉，球 B 立刻出现在舞台上
// scene.add(sphereB)

function animate() {
  requestAnimationFrame(animate)
  sphereA.rotation.y += 0.02 // 旋转只对"可见与否"做对照，不影响结论
  sphereB.rotation.y += 0.02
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
animate()`.trim(),
  },

  // ============================================================
  // 2.2 内嵌 demo 1：分段数 = 圆滑度（性能与画质的第一处权衡）
  // ============================================================
  {
    id: 'ch02-demo-segments',
    title: '球的分段数：8 段是多面体，48 段才圆',
    params: [
      { key: 'segments', label: '圆周分段数', min: 4, max: 48, step: 4, default: 32, group: '几何体' },
    ],
    code: `// 本 demo 只演示一件事：SphereGeometry 的分段数参数。
// 用 MeshNormalMaterial（法线着色）——面的朝向直接变成颜色，
// 低分段下的"起棱感"看得一清二楚，也顺便认识这个调试神器。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.5, 3)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 法线材质不需要光照（法线直接映射为 RGB），非常适合观察分段
const material = new THREE.MeshNormalMaterial()
// ★ 试着改这里：初始分段 (8, 6) —— 一个明显的"多面球"
let sphere = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), material)
scene.add(sphere)

// 重建几何体：换分段数就是换一整套顶点缓冲区
function rebuild(segments) {
  scene.remove(sphere)
  sphere.geometry.dispose() // 旧几何体的 GPU 缓冲要手动释放，防止泄漏
  sphere.geometry = new THREE.SphereGeometry(0.9, segments, Math.max(4, Math.round(segments / 2)))
  scene.add(sphere)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    rebuild(Math.round(PARAMS.segments ?? 32))
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  sphere.rotation.y += 0.01 // 慢转，让每个面的颜色变化可见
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
animate()`.trim(),
  },

  // ============================================================
  // 2.2 内嵌 demo 2：PBR 双参数 metalness / roughness
  // ============================================================
  {
    id: 'ch02-demo-pbr',
    title: 'PBR 两旋钮：metalness 与 roughness 如何改变高光',
    params: [
      { key: 'metalness', label: '金属度 metalness', min: 0, max: 1, step: 0.05, default: 0.2, group: 'PBR' },
      { key: 'roughness', label: '粗糙度 roughness', min: 0, max: 1, step: 0.05, default: 0.4, group: 'PBR' },
    ],
    code: `// 本 demo 只演示 MeshStandardMaterial 的两个核心 PBR 参数：
//   metalness —— 0 是塑料/绝缘体，1 是金属（颜色变成"反射色"）
//   roughness —— 0 是镜面（高光小而锐），1 是哑光（高光大而糊）
// 一颗球 + 一盏强光，把注意力全部留给高光的变化。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0.4, 3.2)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ★ 试着改这里：baseColor 换成 0x22d3ee（青色）再观察金属态的差异
const mat = new THREE.MeshStandardMaterial({
  color: 0xf59e0b,
  metalness: 0.2,
  roughness: 0.4,
})
const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 48), mat)
scene.add(sphere)

scene.add(new THREE.AmbientLight(0xffffff, 0.15)) // 底亮度压低，突出高光
const dir = new THREE.DirectionalLight(0xffffff, 2.0)
dir.position.set(3, 4, 2) // 右上前方一盏强光，高光落在球面右上部
scene.add(dir)

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    // metalness/roughness 是"可直接热改"的材质属性，改完立即生效
    mat.metalness = PARAMS.metalness ?? 0.2
    mat.roughness = PARAMS.roughness ?? 0.4
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  sphere.rotation.y += 0.005 // 慢转：让高光在球面上缓缓移动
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
animate()`.trim(),
  },

  // ============================================================
  // 2.3 内嵌 demo：父节点旋转 → 整棵子树跟随
  // ============================================================
  {
    id: 'ch02-demo-parent-child',
    title: '旋转父 Group = 子物体绕父节点公转（零三角函数）',
    params: [
      { key: 'speed', label: '父节点转速', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
    ],
    code: `// 本 demo 只演示一件事：父节点（Group）旋转时，子节点整体跟随。
// 左侧橙色立方体挂在旋转的 Group 下 → 自动"公转"；
// 右侧青色立方体直接挂在 scene 下 → 纹丝不动（对照组）。
// 一行三角函数都没写。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 3, 6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(2))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// ---- 父子组：Group 是"空的变换容器"，本身不可见 ----
const pivot = new THREE.Group() // 父节点：放在原点
scene.add(pivot)

const child = new THREE.Mesh(
  new THREE.BoxGeometry(0.5, 0.5, 0.5),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
)
// ★ 试着改这里：局部坐标是"相对父节点"的——改成 (1.5, 1, 0) 轨道就抬高了
child.position.set(1.5, 0.5, 0)
pivot.add(child) // 挂进子树：从此跟随 pivot 的一切变换

// 一个小标记球标出父节点原点（Group 本身没有形状）
const origin = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
)
scene.add(origin)

// ---- 对照组：不进 Group，直接挂 scene → 不受 pivot 影响 ----
const lone = new THREE.Mesh(
  new THREE.BoxGeometry(0.5, 0.5, 0.5),
  new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.4 })
)
lone.position.set(-1.5, 0.5, 0)
scene.add(lone)

let speed = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') speed = PARAMS.speed ?? 1
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  // 只旋转父节点 pivot，子立方体自动绕原点转圈——这就是层级矩阵的威力
  pivot.rotation.y += 0.02 * speed
  child.rotation.y += 0.05 // 子节点自转独立于公转（自己的局部旋转）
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
animate()`.trim(),
  },

  // ============================================================
  // 2.4 内嵌 demo：正交相机——移动位置不改变大小
  // ============================================================
  {
    id: 'ch02-demo-ortho-zoom',
    title: '正交相机：相机前后移动，物体大小不变；缩放靠 zoom',
    params: [
      { key: 'zoom', label: 'camera.zoom', min: 0.5, max: 3, step: 0.1, default: 1, group: '相机' },
      { key: 'isCameraMoving', label: '相机前后移动', min: 0, max: 1, step: 1, default: true, group: '相机' },
    ],
    code: `// 本 demo 只演示正交相机的两个特性：
//   1. 相机沿视线方向前后移动（move 开关打开时相机一直在前后游走），
//      物体在屏幕上的大小【完全不变】——没有近大远小；
//   2. 正交相机的"缩放"靠 zoom（等价于缩小可视长方体），不靠移动位置。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(20, 20, 0x334155, 0x1e293b))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// 一排等大立方体沿 Z 排开：正交下它们的轮廓始终一样大
for (let i = 0; i < 4; i++) {
  const c = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.4 })
  )
  c.position.set(0, 0.5, -i * 2.5)
  scene.add(c)
}

// 正交相机：可视长方体宽高各 6，near/far 给足余量（前后游走时不裁掉场景）
const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 100)
camera.position.set(4, 3, 8)
camera.lookAt(0, 0.5, -4)

let zoom = 1
let move = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    zoom = PARAMS.zoom ?? 1
    move = (PARAMS.isCameraMoving ?? true)
    camera.zoom = zoom
    // zoom 也是投影参数——改完必须手动更新矩阵（和 fov 同一条铁律）
    camera.updateProjectionMatrix()
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  if (move) {
    // 相机 z 在 5~12 之间往返游走。
    // ★ 盯住立方体轮廓：透视相机会因此明显近大远小，正交相机纹丝不动
    camera.position.z = 8.5 + Math.sin(performance.now() * 0.001) * 3.5
    camera.lookAt(0, 0.5, -4)
  }
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  // 正交相机没有 aspect，但 left/right 边界要随画布比例同步（本例恒为正方形）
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
animate()`.trim(),
  },

  // ============================================================
  // 2.5 内嵌 demo：pixelRatio —— 同一画布不同像素比
  // ============================================================
  {
    id: 'ch02-demo-pixelratio',
    title: '像素比滑杆：0.5 糊成马赛克，2 锐利如刀',
    params: [
      { key: 'pixelRatio', label: '像素比 pixelRatio', min: 0.5, max: 3, step: 0.25, default: 1, group: '渲染' },
    ],
    code: `// 本 demo 只演示 setPixelRatio：CSS 尺寸不变，
// 实际像素数 = CSS 尺寸 × pixelRatio。
// 一个旋转的线框八面体是"最灵敏试纸"——低像素比下细线最先糊。
// 顺带在画布上实时打印当前 drawingBuffer 尺寸，眼见为实。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0, 3.2)
const renderer = new THREE.WebGLRenderer({ antialias: true })

// ★ 试着改这里：初始像素比。对比滑杆 0.5 与 2 的线框清晰度
renderer.setPixelRatio(1)

// 线框八面体：细线 + 高对比青色，锯齿/颗粒感最明显
const octa = new THREE.Mesh(
  new THREE.OctahedronGeometry(1.1),
  new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true })
)
scene.add(octa)
// 实心内核提供参照：轮廓锯齿看外框，内部平滑度看球
const core = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 32, 32),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.3 })
)
scene.add(core)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.4)
dir.position.set(3, 4, 5)
scene.add(dir)

// 左上角信息条：实时显示 CSS 尺寸 / 缓冲尺寸 / 像素比
const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:8px;left:10px;color:#7dd3fc;font:12px/1.6 monospace;white-space:pre'
document.body.appendChild(info)

function updateInfo(css) {
  info.textContent =
    'CSS: ' + css + 'x' + css +
    '  buffer: ' + renderer.domElement.width + 'x' + renderer.domElement.height +
    '  (ratio ' + renderer.getPixelRatio().toFixed(2) + ')'
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    // setPixelRatio 可以随时改（不像 antialias 只能构造时定）
    renderer.setPixelRatio(PARAMS.pixelRatio ?? 1)
    const css = Math.min(window.innerWidth, window.innerHeight) - 120
    // 改 ratio 后要重新 setSize 让缓冲尺寸 = CSS × ratio 生效
    renderer.setSize(css, css)
    updateInfo(css)
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  octa.rotation.y += 0.012
  octa.rotation.x += 0.004
  core.rotation.y -= 0.008
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
  updateInfo(s)
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()`.trim(),
  },

  // ============================================================
  // 2.6 内嵌 demo 1：aspect 不同步 → 画面拉伸（bug 复现器）
  // ============================================================
  {
    id: 'ch02-demo-aspect-stretch',
    title: '复现"resize 后画面拉伸"：aspect 与画布比例不一致时',
    params: [
      { key: 'isAspectSynced', label: '同步 aspect', min: 0, max: 1, step: 1, default: true, group: '相机' },
      { key: 'canvasRatio', label: '画布宽高比', min: 0.5, max: 2, step: 0.1, default: 1, group: '画布' },
    ],
    code: `// 本 demo 是一个"bug 复现器"：只演示 camera.aspect 与画布比例的关系。
// 一个球 + 一圈环，天生圆滚滚——任何拉伸都会立刻露馅。
// 把"同步 aspect"关掉（或手动改画布比例），看球被压扁/拉长。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.6, 3.4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 球 + 赤道环：圆形参照物，拉伸一眼可见
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.8, 48, 48),
  new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.4, roughness: 0.3 })
)
scene.add(sphere)
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(1.1, 0.03, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0xf59e0b })
)
scene.add(ring)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.3)
dir.position.set(3, 4, 5)
scene.add(dir)

let syncAspect = true
let canvasRatio = 1

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    syncAspect = PARAMS.isAspectSynced ?? true
    canvasRatio = PARAMS.canvasRatio ?? 1
    layout()
  }
}

// layout：同时更新画布尺寸与相机 aspect——同步与否就在这里分岔
function layout() {
  const base = Math.min(window.innerWidth, window.innerHeight) - 120
  const w = Math.round(base * canvasRatio)
  const h = base
  renderer.setSize(w, h)
  // ★ 关键行：aspect 必须等于"画布宽/高"。关掉同步开关就是常见 bug 本尊
  camera.aspect = syncAspect ? w / h : 1 // 关闭时按正方形渲染非正方形画布（复现拉伸 bug）
  camera.updateProjectionMatrix()
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function animate() {
  requestAnimationFrame(animate)
  sphere.rotation.y += 0.006
  ring.rotation.x = Math.PI / 2 // 环躺平在赤道面
  renderer.render(scene, camera)
}

function resize() {
  layout() // 窗口变化时走同一套"画布 + aspect"同步逻辑，照抄即可
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()`.trim(),
  },

  // ============================================================
  // 2.6 内嵌 demo 2：最小双视口分屏（左透视 / 右正交）
  // ============================================================
  {
    id: 'ch02-demo-viewport-split',
    title: '最小双视口：一块画布，左透视右正交各画一半',
    params: [
      { key: 'isSplitView', label: '左右分屏', min: 0, max: 1, step: 1, default: true, group: '视口' },
    ],
    code: `// 本 demo 是"多视口"的最小实现：两个视口、各一台相机。
// 三个核心 API：setViewport（画到哪）+ setScissor（裁剪范围）
//              + setScissorTest(true)（防止互相污染）。
// 右栏主演示是三分屏，这里刻意压缩到两块，看懂最简结构。

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1.2, 1.2, 1.2),
  new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.4, roughness: 0.35 })
)
scene.add(cube)
scene.add(new THREE.GridHelper(8, 8, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(1.5))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// 两台相机：左边透视（有纵深），右边正交（比例精确）
const persp = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
persp.position.set(2.5, 2, 3.5)
persp.lookAt(0, 0.5, 0)
const ortho = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 20)
ortho.position.set(0, 4, 6)
ortho.lookAt(0, 0.5, 0)

let split = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') split = PARAMS.isSplitView ?? true
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 画一个视口：相机 + 画布上的矩形（原点在左下角，y 向上！）
function renderView(cam, x, y, w, h) {
  renderer.setViewport(x, y, w, h)
  renderer.setScissor(x, y, w, h)
  renderer.setScissorTest(true)
  // 每个视口的相机 aspect 必须按各自矩形更新，否则画面被拉伸
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  renderer.render(scene, cam)
}

function animate() {
  requestAnimationFrame(animate)
  cube.rotation.y += 0.01
  cube.rotation.x += 0.004
  // 注意：视口坐标是 CSS 像素；domElement.width 是物理像素，要除回 ratio
  const w = renderer.domElement.width / renderer.getPixelRatio()
  const h = renderer.domElement.height / renderer.getPixelRatio()
  if (split < 0.5) {
    renderView(persp, 0, 0, w, h) // 整屏：只用透视相机
  } else {
    // 左右各半：右半的 x 从 w/2 开始（y=0 是"左下角"而非左上角）
    renderView(persp, 0, 0, w / 2, h)
    renderView(ortho, w / 2, 0, w / 2, h)
  }
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()`.trim(),
  },
]
