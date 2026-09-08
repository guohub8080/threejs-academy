import type { IChapter } from './types'

// ============================================================
// 0.1 坐标系：3D 世界的经纬
// ============================================================
const AXIS_SPACE_CODE = `// ============================================================
// 总览：3D 世界的一切都从"坐标系"开始。
// 对应知识点（0.1 节）：
//   1. Three.js 使用右手系：X 右、Y 上、Z 朝向观察者（屏幕外）
//   2. AxesHelper 颜色约定：X 红、Y 绿、Z 蓝
//   3. 三个彩色小球分别在 X/Y/Z 轴上往返运动，
//      帮助你把"轴的方向"与"颜色"刻进肌肉记忆
// ============================================================

// ---------- 三大件 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// 相机放在第一象限斜上方 (3.2, 2.4, 4.5)：能同时看清三根轴的立体关系
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(3.2, 2.4, 4.5)
camera.lookAt(0, 0, 0) // 看向原点，建立"原点是万物起点"的直觉
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 坐标轴辅助器：长度 3 ----------
// 颜色是硬约定：红=X、绿=Y、蓝=Z，与轴上运动小球的颜色一一对应
const axes = new THREE.AxesHelper(3)
scene.add(axes)

// ---------- 地面网格：默认躺在 XZ 平面，体现"Y 向上"约定 ----------
const grid = new THREE.GridHelper(8, 8, 0x334155, 0x1e293b)
grid.position.y = -0.001 // 略微下沉，避免与 X/Z 轴线深度打架（z-fighting）
scene.add(grid)

// ---------- 三个彩色小球：分别在 X/Y/Z 轴上往返 ----------
// 颜色刻意与轴色一致：红球沿红轴动、绿球沿绿轴动、蓝球沿蓝轴动
function makeTraveler(color) {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 16, 16),
    new THREE.MeshBasicMaterial({ color: color }) // Basic 材质自发光，不受光照影响
  )
  scene.add(ball)
  return ball
}
const xBall = makeTraveler(0xff4444) // X 红
const yBall = makeTraveler(0x44ff44) // Y 绿
const zBall = makeTraveler(0x4488ff) // Z 蓝

// ---------- 原点标记：一个小白点 + 文字标签 ----------
const origin = new THREE.Mesh(
  new THREE.SphereGeometry(0.06, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
)
scene.add(origin)
// 右上角叠加说明文字：直接用 DOM，比 3D 内文字简单可靠
const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#94a3b8;font:12px/1.7 monospace;pointer-events:none'
info.innerHTML =
  'Three.js 右手系<br>X 红(右) &nbsp;Y 绿(上) &nbsp;Z 蓝(屏幕外)<br>伸开右手：X 叉乘 Y = Z'
document.body.appendChild(info)

// ---------- 动画：小球沿各自轴往返 + 相机缓慢自转 ----------
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.02
  // Math.sin(t) 在 -1~1 之间往返 —— 最常用的"往返运动"公式
  // 参数 pointSpeed 控制运动范围（也是往返"幅度"），直接读 PARAMS
  const amp = (PARAMS.pointSpeed ?? 1) * 2.2
  xBall.position.set(Math.sin(t) * amp, 0, 0) // 红球只动 x 分量
  yBall.position.set(0, Math.sin(t) * amp, 0) // 绿球只动 y 分量
  zBall.position.set(0, 0, Math.sin(t) * amp) // 蓝球只动 z 分量
  // 相机绕 Y 轴水平自转：把场景"转着看"，三根轴的相对方向一目了然
  if (PARAMS.isAutoRotate) {
    const r = 5.5
    const a = t * 0.25
    camera.position.set(Math.cos(a) * r, 2.4, Math.sin(a) * r)
    camera.lookAt(0, 0, 0)
  }
  renderer.render(scene, camera)
}

// ---------- 自适应 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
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
`.trim()

// ============================================================
// 0.2 向量：方向与长度
// ============================================================
const VECTOR_CODE = `// ============================================================
// 总览：向量的核心运算 —— 点积与叉积的"可视化实验室"。
// 对应知识点（0.2 节）：
//   1. 两个箭头 A、B（可用参数调角度），实时计算 A·B（点积）与夹角
//   2. 白色箭头 = A×B（叉积结果），始终垂直于 A、B 所在平面
//   3. 点积的符号：同向为正、垂直为零、反向为负 —— 光照的数学根基
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 2.6, 5.2)
camera.lookAt(0, 0.4, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 地面网格：所有向量都从原点出发，网格帮助感知方向
const grid = new THREE.GridHelper(8, 8, 0x334155, 0x1e293b)
scene.add(grid)

// ---------- 三个箭头：A(橙) B(青) 叉积结果(白) ----------
// ArrowHelper(dir, origin, length, color)：dir 必须是单位向量
const arrowA = new THREE.ArrowHelper(
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 2, 0xff6b35, 0.14, 0.08)
const arrowB = new THREE.ArrowHelper(
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 2, 0x22d3ee, 0.14, 0.08)
const arrowC = new THREE.ArrowHelper(
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.6, 0xffffff, 0.14, 0.08)
scene.add(arrowA, arrowB, arrowC)

// A、B 向量本体（长度固定为 2，方向由参数角度决定）
const lenA = 2
const lenB = 2

// ---------- 信息面板：把数学结果实时写在画布上 ----------
const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#cbd5e1;font:13px/1.8 monospace;pointer-events:none;white-space:pre'
document.body.appendChild(info)

// ---------- 动画：读参数角度 -> 更新箭头方向 -> 重算点积/叉积 ----------
function animate() {
  requestAnimationFrame(animate)
  // 参数是"度"，转成弧度再喂给三角函数（Three.js 内部一律用弧度）
  const aA = (PARAMS.angleA * Math.PI) / 180
  const aB = (PARAMS.angleB * Math.PI) / 180
  // A、B 都限制在 XZ 水平面内，便于理解夹角（高级练习：试着加 y 分量）
  const A = new THREE.Vector3(Math.cos(aA), 0, Math.sin(aA)).multiplyScalar(lenA)
  const B = new THREE.Vector3(Math.cos(aB), 0, Math.sin(aB)).multiplyScalar(lenB)

  // 更新箭头方向：setDirection 需要单位向量，故先 clone 再 normalize
  arrowA.setDirection(A.clone().normalize())
  arrowB.setDirection(B.clone().normalize())

  // ★ 点积：A·B = |A||B|cosθ —— 数值上等于"投影长度 × 被投影向量长度"
  const dot = A.dot(B)
  // 夹角：先除以两个模长得到 cosθ，再用反余弦还原角度
  const cos = dot / (A.length() * B.length())
  const deg = (Math.acos(THREE.MathUtils.clamp(cos, -1, 1)) * 180) / Math.PI
  // ★ 叉积：A×B，结果垂直于 A、B 平面，方向由右手定则确定
  const C = new THREE.Vector3().crossVectors(A, B)
  if (C.lengthSq() > 1e-6) {
    arrowC.setDirection(C.clone().normalize())
    // 叉积的模 = 平行四边形面积；|A×B| = |A||B|sinθ
    arrowC.setLength(Math.min(C.length() / (lenA * lenB) * 1.6, 1.6), 0.14, 0.08)
    arrowC.visible = true
  } else {
    arrowC.visible = false // A 与 B 共线时叉积为零向量，画不出来
  }

  // 面板：点积的正负号是最重要的观察点
  info.textContent =
    'A·B 点积 = ' + dot.toFixed(3) + (dot > 0 ? '  (同向夹角<90°)' : dot < 0 ? '  (反向夹角>90°)' : '  (垂直!)') +
    '\\n夹角 θ = ' + deg.toFixed(1) + '°' +
    '\\n|A×B| 叉积模长 = ' + C.length().toFixed(3) + ' (= |A||B|·sinθ)'
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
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
`.trim()

// ============================================================
// 0.3 矩阵变换（上）：平移/缩放/旋转
// ============================================================
const TRS_CODE = `// ============================================================
// 总览：TRS 三兄弟 —— 平移 / 旋转 / 缩放，以及它们的组合顺序。
// 对应知识点（0.3 节）：
//   1. 三个滑杆分别控制立方体的 T(位置)/R(旋转)/S(缩放)
//   2. 左边的"幽灵立方体"演示：先转后平 ≠ 先平后转（矩阵乘法不可交换）
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(3.4, 2.6, 5)
camera.lookAt(0.8, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(3))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(4, 6, 3)
scene.add(dir)

// ---------- 主角立方体（橙色）：TRS 都由参数直接驱动 ----------
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.5 })
)
scene.add(cube)

// ---------- 幽灵立方体（半透明青色）：用"矩阵手动拼装"做对比 ----------
// 它演示同一个 T 和 R 以不同顺序组合的结果：
//   主立方体:  M = T · R   （Three.js 的默认顺序：先旋转，再平移）
//   幽灵立方体: M' = R · T  （先平移，后旋转 —— 绕原点公转！）
const ghost = new THREE.Mesh(
  cube.geometry,
  new THREE.MeshStandardMaterial({
    color: 0x22d3ee, transparent: true, opacity: 0.45, roughness: 0.5
  })
)
scene.add(ghost)

// ---------- 信息面板 ----------
const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#cbd5e1;font:12px/1.8 monospace;pointer-events:none;white-space:pre'
info.textContent = '橙: M = T·R (先转后平, Three.js 默认)\\n青: M = R·T (先平后转 → 绕原点公转)'
document.body.appendChild(info)

// 每帧重建两个矩阵：亲眼看到"相同分量、不同顺序 → 不同结果"
const T = new THREE.Matrix4() // 平移矩阵
const R = new THREE.Matrix4() // 旋转矩阵
const M = new THREE.Matrix4() // 结果矩阵

function animate() {
  requestAnimationFrame(animate)
  const tx = PARAMS.translate   // 平移量
  const ry = (PARAMS.rotate * Math.PI) / 180 // 绕 Y 旋转角（度→弧度）
  const s = PARAMS.scale        // 均匀缩放

  // 方式一（常规写法）：Three.js 内部就是 T·R·S 组合
  cube.position.set(tx, 0.5, 0)
  cube.rotation.y = ry
  cube.scale.setScalar(s)

  // 方式二（手动矩阵）：makeTranslation / makeRotationY 生成基本矩阵，
  // 再用 multiplyMatrices 相乘。注意相乘顺序就是"作用顺序"，不可交换！
  T.makeTranslation(tx, 0.5, 0)
  R.makeRotationY(ry)
  M.multiplyMatrices(R, T) // 幽灵：先平移(T 靠右先作用)，再旋转
  ghost.matrixAutoUpdate = false // 关闭自动更新，改用我们手动算的 matrix
  ghost.matrix.copy(M)

  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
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
`.trim()

// ============================================================
// 0.4 矩阵变换（下）：MVP 变换链
// ============================================================
const MVP_CODE = `// ============================================================
// 总览：一个顶点从"局部坐标"到"屏幕像素"的完整旅程 = M·V·P 三级矩阵。
// 对应知识点（0.4 节）：
//   1. 主视图：正常渲染（我们已经习惯了"结果"）
//   2. 左下角小视图：把同一场景用"观察空间相机"渲染 —— 相机被搬到原点，
//      亲眼看到 view 矩阵做了什么（世界反向移动）
//   3. CameraHelper 画出视锥体在"世界空间"中的形状
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.autoClear = false // 我们要手动清屏，用双视口画两次

// ---------- 主相机（世界空间中的观察者） ----------
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(4, 3, 5)
camera.lookAt(0, 0, 0)

// ---------- 观察空间相机：固定在原点、看向 -Z ----------
// 用它渲染 = 展示"view 矩阵作用后"的世界：所有物体被反向搬移，
// 相机自己永远在原点 —— 这就是 view 矩阵的本质
const viewCam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
viewCam.position.set(0, 0, 0)
viewCam.lookAt(0, 0, -1)

// ---------- 场景内容：立方体 + 地面 + 坐标轴 ----------
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1.2, 1.2, 1.2),
  new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.5 })
)
cube.position.set(0, 0.6, 0)
scene.add(cube)
scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(2))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(4, 6, 3)
scene.add(dir)

// ---------- 视锥体辅助器：展示主相机的可见范围 ----------
const camHelper = new THREE.CameraHelper(camera)
scene.add(camHelper)

// ---------- 信息面板：打印三级矩阵的关键数字 ----------
const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#94a3b8;font:11px/1.7 monospace;pointer-events:none;white-space:pre'
info.textContent =
  '主视图: 世界空间 (相机在 4,3,5)\\n' +
  '小视图: 观察空间 (相机永远在原点看向 -Z)\\n' +
  '线框金字塔 = 视锥体 (projection 矩阵定义的可见范围)'
document.body.appendChild(info)

function animate() {
  requestAnimationFrame(animate)
  // 立方体缓慢自转，让两个视图的差异更容易观察
  cube.rotation.y += 0.008
  camHelper.visible = !!PARAMS.isFrustum

  // ---------- 双视口渲染 ----------
  renderer.clear() // 手动模式必须自己清屏（清颜色+深度）
  // 视口 1：全画面 —— 世界空间
  renderer.setViewport(0, 0, 1, 1) // 先复位，避免残留归一化视口
  renderer.getDrawingBufferSize(new THREE.Vector2()) // （占位，保持尺寸无关）
  renderer.setViewport(0, 0, renderer.domElement.width / renderer.getPixelRatio(), renderer.domElement.height / renderer.getPixelRatio())
  renderer.render(scene, camera)

  // 视口 2：左下角 40% 大小 —— 观察空间
  // 关键：viewCam 不动，动的是"世界" —— view 矩阵 = camera.matrixWorld 的逆
  if (PARAMS.isViewSpace) {
    const w = (renderer.domElement.width / renderer.getPixelRatio()) * 0.4
    renderer.setViewport(12, 12, w, w)
    renderer.setScissor(12, 12, w, w) // 裁剪出小窗区域
    renderer.setScissorTest(true)
    renderer.clearDepth() // 只清深度，保留小窗底色覆盖前需先清色:
    renderer.clear(true, true, false)
    renderer.render(scene, viewCam)
    renderer.setScissorTest(false)
  }
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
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
`.trim()

// ============================================================
// 0.5 法线：表面的朝向
// ============================================================
const NORMAL_CODE = `// ============================================================
// 总览：法线 = 垂直于表面方向的单位向量，光照计算的"指南针"。
// 对应知识点（0.5 节）：
//   1. 左球 MeshNormalMaterial：法线直接映射成颜色（调试神器）
//   2. 右球 Lambert + 环绕点光源：明暗完全由 N·L 决定
//   3. 球面外一圈小箭头：法线"长"在表面每个点上，永远朝外
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.6, 6.4)
camera.lookAt(0, 0.4, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 左球：法线颜色球（RGB = 法线 XYZ 方向） ----------
// 鼻尖正对屏幕是紫色(-Z 方向映射蓝)、右边缘偏红、上边缘偏绿 ——
// 每个像素的颜色就是该点法线向量的"颜色编码"
const normalBall = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 48),
  new THREE.MeshNormalMaterial()
)
normalBall.position.set(-1.8, 1, 0)
scene.add(normalBall)

// ---------- 法线箭头圈：在球面上采样一圈点，画朝外的箭头 ----------
const normalArrows = new THREE.Group()
for (let i = 0; i < 12; i++) {
  // 球面参数方程：经度角 phi 绕一圈，纬度取中间偏上
  const phi = (i / 12) * Math.PI * 2
  const theta = Math.PI / 3
  // 球面上一点的坐标，恰好就是该点"单位法线"的方向 —— 球的法线=半径方向
  const n = new THREE.Vector3(
    Math.sin(theta) * Math.cos(phi),
    Math.cos(theta),
    Math.sin(theta) * Math.sin(phi)
  )
  const arrow = new THREE.ArrowHelper(n, n.clone().multiplyScalar(1), 0.5, 0x22d3ee, 0.08, 0.05)
  normalArrows.add(arrow)
}
normalArrows.position.copy(normalBall.position)
scene.add(normalArrows)

// ---------- 右球：Lambert 材质 + 环绕光源，看明暗随法线变化 ----------
const litBall = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 48),
  new THREE.MeshLambertMaterial({ color: 0xf59e0b })
)
litBall.position.set(1.8, 1, 0)
scene.add(litBall)

const light = new THREE.PointLight(0xffffff, 40, 30)
scene.add(light)
const lightHelper = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
)
scene.add(lightHelper)
// 故意不加环境光：让明暗 100% 由 N·L 决定，观察最纯粹

scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))

const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#94a3b8;font:12px/1.7 monospace;pointer-events:none'
info.textContent = '左: 法线颜色球(RGB=法线XYZ)   右: 明暗 = N·L（光源绕转）'
document.body.appendChild(info)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.015
  // 光源绕右球公转；PARAMS.lightHeight 控制环绕平面的高度
  const R = 2.6
  light.position.set(
    1.8 + Math.cos(t) * R,
    PARAMS.lightHeight,
    Math.sin(t) * R
  )
  lightHelper.position.copy(light.position)
  normalArrows.visible = !!PARAMS.isNormalArrows
  normalBall.rotation.y += 0.004 // 缓慢自转，看法线颜色的"流动"
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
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
`.trim()

// ============================================================
// 0.6 投影：从 3D 到 2D 的数学
// ============================================================
const PROJECTION_CODE = `// ============================================================
// 总览：视锥体（Frustum）= projection 矩阵定义的"可见房间"。
// 对应知识点（0.6 节）：
//   1. CameraHelper 画出视锥体的 6 个面（远/近裁面 + 四个侧面）
//   2. 立方体阵列 + 地面：调整 FOV / near / far 看谁被裁掉
//   3. 第二台"上帝视角"相机从高处俯瞰整个视锥体形状
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.autoClear = false

// ---------- 主相机：被观察的对象（它的视锥体会被画出来） ----------
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 20)
camera.position.set(0, 1.2, 5)
camera.lookAt(0, 0, -4)

// ---------- 上帝视角相机：从高处俯瞰，看见视锥体本身 ----------
const godCam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
godCam.position.set(9, 9, 9)
godCam.lookAt(0, 0, -2)

// ---------- 立方体阵列：5x3 网格，沿 -Z 方向铺开 ----------
const cubeGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6)
const matNear = new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.5 })
const matFar = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 })
for (let z = 0; z < 5; z++) {
  for (let x = -1; x <= 1; x++) {
    // 近处(前两排)用橙色，远处用灰色：观察 near/far 裁面裁掉了谁
    const m = new THREE.Mesh(cubeGeo, z < 2 ? matNear : matFar)
    m.position.set(x * 1.4, 0.3, -z * 2.4)
    scene.add(m)
  }
}
scene.add(new THREE.GridHelper(30, 30, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(2))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.1)
dir.position.set(5, 8, 4)
scene.add(dir)

// ---------- 视锥体线框：CameraHelper 实时跟随主相机参数 ----------
const helper = new THREE.CameraHelper(camera)
scene.add(helper)

const info = document.createElement('div')
info.style.cssText =
  'position:fixed;top:10px;left:12px;color:#94a3b8;font:11px/1.7 monospace;pointer-events:none;white-space:pre'
document.body.appendChild(info)

// 每帧把参数应用到主相机（fov/near/far 任一变化都要 updateProjectionMatrix）
function applyParams() {
  camera.fov = PARAMS.fov
  camera.near = PARAMS.near
  camera.far = PARAMS.far
  // ★ 高频坑：改了投影参数必须手动更新，否则画面纹丝不动
  camera.updateProjectionMatrix()
  helper.update() // CameraHelper 不会自动跟随，需手动刷新
}

function animate() {
  requestAnimationFrame(animate)
  applyParams() // 每帧应用，滑杆一动画布立即响应
  camera.position.x = Math.sin(performance.now() * 0.0003) * 2 // 相机左右缓摆
  camera.lookAt(0, 0, -4)
  info.textContent =
    'FOV=' + PARAMS.fov.toFixed(0) + '°  near=' + PARAMS.near.toFixed(1) +
    '  far=' + PARAMS.far.toFixed(0) + '\\n' +
    '提示: 把 far 调小于灰色立方体距离 -> 它们消失; fov 越大视锥越宽'

  // 上帝视角：全屏渲染（主相机的视锥体以线框呈现）
  renderer.clear()
  renderer.setViewport(0, 0, renderer.domElement.width / renderer.getPixelRatio(), renderer.domElement.height / renderer.getPixelRatio())
  renderer.render(scene, godCam)

  // 小视图：主相机视角（即"视锥体内部看到的画面"）
  const w = (renderer.domElement.width / renderer.getPixelRatio()) * 0.34
  renderer.setViewport(12, 12, w, w)
  renderer.setScissor(12, 12, w, w)
  renderer.setScissorTest(true)
  renderer.clear(true, true, false)
  renderer.render(scene, camera)
  renderer.setScissorTest(false)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  godCam.aspect = 1
  camera.updateProjectionMatrix()
  godCam.updateProjectionMatrix()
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
`.trim()

// ============================================================
// 章节定义
// ============================================================
export const ch00: IChapter = {
  id: 'ch00',
  title: '第零章：3D 数学基础',
  description: '3D 图形的底层语言：坐标系、向量、矩阵与投影',
  icon: 'Sigma',
  sections: [
    {
      id: 'ch00-sec01',
      title: '0.1 坐标系：3D 世界的经纬',
      chapterId: 'ch00',
      content: `## 为什么从坐标系讲起

在屏幕上看到一个立方体之前，GPU 需要回答一个最基础的问题：**"这个点在哪？"** 答案的载体就是坐标系。整个 3D 图形学，本质上就是**一串坐标系之间的换算**——物体自己的坐标、世界的坐标、相机的坐标、屏幕的坐标。如果坐标系没搞清楚，后面所有的矩阵、向量、投影都会变成玄学。

## 右手系 vs 左手系

要在 3D 空间里确定一个点，需要三根互相垂直的轴。但"垂直"只约束了形状，没约束**朝向**——X 向右、Y 向上时，Z 朝哪？这里有两种选择：

- **右手系**（Three.js / OpenGL / WebGL 采用）：Z 轴**朝向观察者**（屏幕外）
- **左手系**（DirectX 传统 / Unity 采用）：Z 轴**远离观察者**（屏幕里）

\`\`\`text
右手系（Three.js）            左手系（DirectX 传统）

      +Y                            +Y
      |                             |
      |                             |
      +------ +X                    +------ +X
     /                             /
    +Z (朝屏幕外)                 -Z... 实际是 +Z 朝屏幕里
\`\`\`text

**右手定则**是万能判定法：伸出右手，四指从 X 轴弯向 Y 轴（旋转 90°），大拇指指向的就是 Z 轴正方向。Three.js 中即 **X × Y = Z**。

\`\`\`text
💡 记忆口诀：Three.js 里你"看着"物体时，物体在 +Z，你身后也是 +Z。
相机默认看向 -Z——所以物体放在 z=+5、相机在原点，正好入镜。
\`\`\`text

## 一切从原点开始

坐标系的原点 (0, 0, 0) 是万物的参照。一个点 P 的坐标 \`(x, y, z)\` 含义是：**从原点出发，沿 X 走 x 步、沿 Y 走 y 步、沿 Z 走 z 步**。Three.js 里 \`new THREE.Vector3(3, 2, 5)\` 就是这样一个"位移指令"。

- \`x > 0\` 在原点右侧，\`x < 0\` 在左侧
- \`y > 0\` 在原点上方——Three.js 约定 **Y 向上**（地面是 XZ 平面），这与部分引擎的 Z 向上不同
- \`z > 0\` 朝向屏幕外的你

## 五大空间：一个顶点的完整旅程

3D 渲染中，一个顶点的坐标会依次经历 5 个"空间"，每次转换都由一个矩阵完成：

\`\`\`text
局部空间(Local)                世界空间(World)
 物体自己原点 --[model 矩阵]--> 场景统一原点
                                   |
                                   | [view 矩阵 = 相机矩阵的逆]
                                   v
                               观察空间(View/Eye)
                                相机在原点, 看向 -Z
                                   |
                                   | [projection 矩阵]
                                   v
                               裁剪空间(Clip)
                                w 分量登场, 超界即裁
                                   |
                                   | [÷w 透视除法]
                                   v
                               NDC 规范化设备空间
                                x,y,z ∈ [-1,1]
                                   |
                                   | [视口变换 × 分辨率/2]
                                   v
                               屏幕空间(Screen) —— 像素!
\`\`\`text

| 空间 | 原点在哪 | 谁负责转换 |
|---|---|---|
| 局部空间 | 物体自己的锚点 | —— 出发点 |
| 世界空间 | 场景中心 | model 矩阵（物体 position/rotation/scale） |
| 观察空间 | 相机位置 | view 矩阵（\`camera.matrixWorldInverse\`） |
| 裁剪空间 | 视锥体中心 | projection 矩阵（fov/near/far 决定） |
| NDC | 与裁剪空间同 | 除以 w（0.6 节细讲） |

## Three.js 的颜色约定

调试时最常见的辅助器 \`AxesHelper\` 用颜色标记三根轴，**全球统一**：

\`\`\`text
X = 红 (Red)     Y = 绿 (Green)   Z = 蓝 (Blue)
RGB 首字母与 XYZ 首字母一一对应 —— 巧记：XYZ ≈ RGB
\`\`\`text

## 偏航、俯仰、翻滚（yaw / pitch / roll）

描述物体朝向变化时，航空领域给的名词最直观：

- **yaw 偏航**：绕 Y 轴转头（左右看）
- **pitch 俯仰**：绕 X 轴点头（上下看）
- **roll 翻滚**：绕 Z 轴歪头（左右歪）

对应 Three.js 的 \`object.rotation.y / .x / .z\`。注意 Three.js 的欧拉角默认顺序是 \`XYZ\`，旋转顺序不同结果也不同（0.3 节展开）。

## 常见坑

- **把 +Z 当"深度向里"**：从 Unity/DirectX 背景转来的学习者最容易犯。Three.js 里物体想离相机更远，应该用**更小（负）的 z**。
- **Y 向上 vs Z 向上**：一些建模/动画软件（Blender 默认 Z 向上）导出模型时需要 \`up\` 轴转换，否则模型会"躺着"。
- **角度与弧度混淆**：Three.js 内部全用弧度。\`rotation.y = 90\` 不是转 90°！要写 \`THREE.MathUtils.degToRad(90)\` 或 \`Math.PI / 2\`。

💡 **小贴士**：养成随手加 \`AxesHelper\` + \`GridHelper\` 的习惯。空间感不是看会的，是"对着轴比划"会的。

🎯 **练习 1**：把上面演示的相机 \`lookAt\` 目标从原点改为 \`(0, 2, 0)\`，观察三根轴在画面中的位置变化，体会"相机动 = 世界反向动"。
🎯 **练习 2**：让红色小球沿 X 轴运动时叠加 Y 分量（斜线运动），修改 \`xBall.position.set\` 一行即可。`,
      demoCode: AXIS_SPACE_CODE,
      params: [
        { key: 'isAutoRotate', label: '相机自动环绕', min: 0, max: 1, step: 1, default: true, group: '视角' },
        { key: 'pointSpeed', label: '小球运动幅度', min: 0.5, max: 2.5, step: 0.1, default: 1, group: '动画' },
      ],
      initialCamera: { position: [3.2, 2.4, 4.5], target: [0, 0, 0] },
      difficulty: 1,
      estimatedMinutes: 15,
    },
    {
      id: 'ch00-sec02',
      title: '0.2 向量：方向与长度',
      chapterId: 'ch00',
      content: `## 向量是什么

向量（Vector）= **带方向的长度**。它与"点"的区别是心态问题：点描述"在哪里"，向量描述"往哪走、走多远"。数学上两者都写成 \`(x, y, z)\`，所以 Three.js 只需要一个 \`Vector3\` 类就都代表了。

- \`position\` 是点：物体在哪
- \`direction\` 是向量：光往哪照、相机往哪看、力往哪推

## 加减法的几何直觉

\`\`\`text
加法（首尾相接）:  a ---->
                     b ---->
        a+b = ----------->（先走 a 再走 b）

减法（指向被减数）:  b - a = 从 a 的箭头指向 b 的箭头
\`\`\`text

图形学里最高频的减法：**方向 = 目标点 - 自身位置**。

\`\`\`js
const dir = new THREE.Vector3().subVectors(target, object.position)
// 常见用途：让相机/炮口/眼睛对准目标
object.lookAt(target) // 内部第一步就是算 target - position
\`\`\`text

## 模长与归一化

模长 \`|v| = √(x² + y² + z²)\`——勾股定理的 3D 版，就是向量的"长度"。

**归一化**（normalize）= 除以自己的模长，得到**同方向的单位向量**（长度恰好 1）：

\`\`\`js
v.normalize()      // |v| 变成 1，方向不变
// 为什么到处都要归一化？因为"比较方向"时长度是干扰项。
// 光照 N·L、射线检测方向、相机 forward……全部要求单位向量。
\`\`\`text

\`Vector3\` 常用速查：\`length()\` 模长、\`distanceTo(b)\` 两点距离、\`setLength(5)\` 拉长到指定长度、\`lerp(b, 0.5)\` 线性插值（平滑移动的灵魂）。

## 点积：夹角的度量衡

两个向量的点积（dot product）写作 **a·b**，结果是**一个数**：

\`\`\`text
a·b = ax·bx + ay·by + az·bz = |a||b|·cosθ
\`\`\`text

几何直觉：**b 在 a 方向上投影的长度 × |a|**。当 a、b 都是单位向量时，点积就是 cosθ 本身。符号规则是整个图形学最常用的判定：

\`\`\`text
a·b > 0   夹角 < 90°  大致同向
a·b = 0   夹角 = 90°  垂直！(判垂直/判平行光掠过表面)
a·b < 0   夹角 > 90°  大致反向
\`\`\`text

**光照的伏笔**：漫反射亮度 = 法线 N 点乘 光方向 L。正对光源 N·L≈1 全亮，侧对 N·L≈0 全黑，背对为负值会被 clamp 到 0。第 3 章会大量使用，这里先混个脸熟。

**点积还回答"在前还是在后"**：用相机 forward 点乘（目标-相机位置），正数在前方、负数在身后——游戏里"视野内判定"就是它。

## 叉积：垂直的方向

叉积（cross product）写作 **a×b**，结果是**一个新向量**，方向同时垂直于 a 和 b，长度 = |a||b|·sinθ（a、b 围成的平行四边形面积）。

\`\`\`text
叉积坐标公式（助记：交叉相减）:
a×b = (ay·bz - az·by,   az·bx - ax·bz,   ax·by - ay·bx)

右手定则: 四指从 a 弯向 b, 大拇指 = a×b 的方向
重要性质: a×b = -(b×a)  交换顺序方向反转!
\`\`\`text

两大用途：

1. **求平面法线**：三角形三条边任取两条做叉积，得到该面的法线（0.5 节主角）。Three.js 里 \`new THREE.Vector3().crossVectors(edge1, edge2)\`。
2. **判定左右**：\`(b-a)×(c-a)\` 的 y 分量正负，能判断 c 在线段 ab 的左侧还是右侧——碰撞检测、寻路、背面剔除的地基。

**背面剔除的伏笔**：三角形三个顶点按逆时针（从观察者看）排列时，其法线朝向你；顺时针则背对你——GPU 据此丢弃看不见的背面，省一半渲染量。

## Three.js 对应 API

\`\`\`js
const a = new THREE.Vector3(1, 0, 0)
const b = new THREE.Vector3(0, 1, 0)
a.dot(b)                          // 0，垂直
new THREE.Vector3().crossVectors(a, b)  // (0,0,1)，Z 轴
a.angleTo(b)                      // 夹角（弧度）
\`\`\`text

注意 Three.js 的方法大多**原地修改**并返回 this：\`a.sub(b)\` 会改变 a！想要"新结果"用静态式 \`Vector3.subVectors(a, b)\` 或先 \`clone()\`。

## 常见坑

- **忘记归一化**：\`Raycaster.set(origin, direction)\` 的 direction 若不是单位向量，检测距离全部错乱。
- **链式陷阱**：\`a.normalize().multiplyScalar(2)\` 没问题；但 \`a.sub(b).sub(c)\` 是 a-b-c 而非独立结果，读代码时盯紧原对象被谁改了。
- **用距离比较方向**：判断两个方向是否一致应该比较归一化后的点积，而不是比较 \`distanceTo\`。

💡 **小贴士**：点积记"同向为正、垂直为零"，叉积记"右手从 a 抓向 b，拇指是答案"。这两句口诀能覆盖 90% 的使用场景。

🎯 **练习 1**：在演示中把两个角度都调到 90°，验证面板上点积显示 0、叉积箭头最长（sin90°=1）。
🎯 **练习 2**：把 B 向量长度改为 1（lenB=1），观察点积数值变化但夹角不变——体会"|a||b|cosθ"里长度项的作用。`,
      demoCode: VECTOR_CODE,
      params: [
        { key: 'angleA', label: 'A 向量角度(°)', min: 0, max: 360, step: 5, default: 0, group: '向量' },
        { key: 'angleB', label: 'B 向量角度(°)', min: 0, max: 360, step: 5, default: 60, group: '向量' },
      ],
      difficulty: 1,
      estimatedMinutes: 20,
    },
    {
      id: 'ch00-sec03',
      title: '0.3 矩阵变换（上）：平移/缩放/旋转',
      chapterId: 'ch00',
      content: `## 为什么需要矩阵

把一个点 \`(x, y, z)\` 变换到新位置，本质是一个数学函数。图形学选择了**矩阵乘向量**作为统一语言：

\`\`\`text
            [ 1 0 0 tx ]   [ x ]
newPos  =   [ 0 1 0 ty ] × [ y ]
            [ 0 0 1 tz ]   [ z ]
            [ 0 0 0 1  ]   [ 1 ]  ← w=1
\`\`\`text

问题来了：3×3 矩阵乘 3D 向量能表达旋转和缩放，却**表达不了平移**（线性变换必须保持原点不动）。解决方案优雅又粗暴——**加一维**。这就是 4×4 **齐次坐标**（homogeneous）的由来。

## w 分量的意义

4D 齐次向量 \`(x, y, z, w)\` 的真实含义是 3D 点 \`(x/w, y/w, z/w)\`：

- **点**用 w=1 表示：\`(3,2,5,1)\` 就是普通的点 (3,2,5)
- **方向**用 w=0 表示：平移矩阵作用在 w=0 的向量上**不产生平移**——方向当然不该被平移！
- w 还肩负**透视除法**的重任（0.6 节揭晓）

\`\`\`text
平移 T(tx,ty,tz)      缩放 S(sx,sy,sz)     绕 Z 旋转 Rz(θ)
[1 0 0 tx]            [sx 0  0 ]          [cosθ -sinθ 0]
[0 1 0 ty]            [0  sy 0 ]          [sinθ  cosθ 0]
[0 0 1 tz]            [0  0  sz]          [0     0    1]
[0 0 0 1 ]            (对角线缩放, 平凡)     (绕Y/X 同理, 换轴)
\`\`\`text

旋转矩阵看着吓人，其实就是把二维旋转 \`(cosθ, sinθ)\` 铺进对应行列——它保证**向量长度不变**（正交矩阵），只改变方向。

## TRS：Three.js 的默认组合

物体的世界变换 = **T·R·S**（先缩放、再旋转、最后平移）。你在 Three.js 里写：

\`\`\`js
mesh.position.set(2, 0, 0)   // T
mesh.rotation.y = Math.PI/4  // R（内部用四元数存，欧拉只是友好外壳）
mesh.scale.set(2, 1, 1)      // S
// Three.js 每帧自动合成 matrix = T · R · S（matrixAutoUpdate 默认 true）
\`\`\`text

也可以完全手撸矩阵：\`new THREE.Matrix4().makeTranslation(x,y,z)\`、\`makeRotationY(rad)\`、\`makeScale(x,y,z)\`，然后 \`mesh.applyMatrix4(m)\` 或直接写入 \`mesh.matrix\`。

## 顺序不可交换——本节最重要的实验

矩阵乘法**不满足交换律**：**T·R ≠ R·T**。用"先 A 后 B"读法（右边的先作用）：

\`\`\`text
先旋转后平移 T·R:                 先平移后旋转 R·T:
  立方体原地转身                      立方体先挪到 x=2
  再整体搬到 x=2                      再绕【原点】转 → 开始绕圈公转!

  两种结果完全不同! 矩阵作用顺序 = 变换发生顺序
\`\`\`text

几何直觉：**旋转永远绕原点进行**。物体先离远再旋转，就成了"公转"；先旋转（原地自转）再平移，位置不偏不倚。这在层级动画（第 2 章场景图）里天天见：地球绕太阳 = 地球"先平移到轨道半径，再绕太阳公转旋转"。

同样 **R·S ≠ S·R**、**T·S ≠ S·T**：先放大再平移 2 单位，与先平移 2 单位再放大（把位移也放大了），落点不同。

## 与 Three.js / WebGL 的对应

| 数学 | Three.js | WebGL/GLSL |
|---|---|---|
| model 矩阵 | \`mesh.matrixWorld\`（自动 TRS 合成） | \`modelMatrix\` uniform |
| 平移 | \`position\` / \`makeTranslation\` | — |
| 旋转 | \`rotation\`(欧拉) / \`quaternion\` | — |
| 缩放 | \`scale\` / \`makeScale\` | — |
| 矩阵×点 | \`v.applyMatrix4(m)\` | \`m * vec4(pos, 1.0)\` |

## 常见坑

- **改了 matrix 不生效**：\`matrixAutoUpdate\` 默认 true，每帧会用手写的 position/rotation/scale **覆盖**你手动设置的 \`mesh.matrix\`。手动矩阵前先 \`mesh.matrixAutoUpdate = false\`。
- **欧拉角万向节锁**：\`rotation.x/y/z\` 三个角描述朝向存在奇点（两轴重合）。做复杂动画请直接用 \`quaternion\`（第 5 章展开）。
- **旋转单位**：\`makeRotationY(90)\` 是 90 **弧度**（转了 14 圈多）！永远 \`MathUtils.degToRad()\` 伺候。
- **认为 TRS 顺序可调**：Three.js 固定 T·R·S（\`matrix.compose\`），想要别的顺序就得手动乘矩阵。

💡 **小贴士**：读矩阵乘法链永远**从右往左**读——最右边的矩阵最先作用在向量上。这个阅读习惯一旦建立，MVP、骨骼动画、Shadow 矩阵全是同一个故事。

🎯 **练习 1**：在演示中把 translate 拉到 2、rotate 转 45°，观察青色幽灵立方体如何绕原点"甩"出去——它就是 R·T 的牺牲品。
🎯 **练习 2**：把幽灵的矩阵改为 \`M.multiplyMatrices(T, R)\`（与主立方体同序），两个立方体重合——验证 Three.js 默认是"先转后平"。
🎯 **练习 3**：给主立方体 \`scale.set(2, 1, 1)\`（非均匀），提前观察 0.5 节"法线被缩放搞坏"的伏笔。`,
      demoCode: TRS_CODE,
      params: [
        { key: 'translate', label: '平移 X (tx)', min: 0, max: 3, step: 0.1, default: 1.5, group: 'TRS' },
        { key: 'rotate', label: '绕 Y 旋转(°)', min: 0, max: 360, step: 5, default: 0, group: 'TRS' },
        { key: 'scale', label: '均匀缩放', min: 0.3, max: 2, step: 0.1, default: 1, group: 'TRS' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch00-sec04',
      title: '0.4 矩阵变换（下）：MVP 变换链',
      chapterId: 'ch00',
      content: `## 三级矩阵各司其职

上一节的单个矩阵是"单词"，这一节把它们连成"句子"。每个顶点在顶点着色器里都要经历同一句话：

\`\`\`glsl
gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
\`\`\`text

这就是 **MVP 变换链**——3D 图形学的中央车站。

\`\`\`text
                model 矩阵                view 矩阵              projection 矩阵
局部坐标    ─────────────────►    世界坐标   ──────────────►   观察坐标   ──────────────►  裁剪坐标
(物体自己      "物体摆在场景              "整个世界反向          "把视锥体拧成
 的原点)        的哪里/多大/朝哪"           移动,相机回原点"       一个规则立方体"
\`\`\`text

### M —— model：局部 → 世界

物体的 TRS 合成（0.3 节）。多个物体嵌套时（场景图），各层矩阵相乘连乘成 \`matrixWorld\`。**它回答：这个点在场景的哪里？**

### V —— view：世界 → 观察（相机）空间

最容易误解的一步。**相机并不是真的移动到原点**——等价的说法是：**整个世界被反向搬移，让相机恰好落在原点、看向 -Z**。

\`\`\`text
viewMatrix = camera.matrixWorld 的逆矩阵 (inverse)
"相机前进 1 米" ≡ "全世界后退 1 米"
"相机右转 30°" ≡ "全世界左转 30°"
\`\`\`text

求逆是矩阵的"除法"：先正向摆好相机（position + lookAt），再对 \`matrixWorld\` 求逆。Three.js 每帧自动算好存在 \`camera.matrixWorldInverse\` 里。**它回答：这个点在相机的哪个方向、多远？**

### P —— projection：观察 → 裁剪空间

把"相机前方的无限空间"折叠进一个规则范围（本质是把视锥体压成长方体）。透视投影近大远小、正交投影保持平行（0.6 节拆解矩阵内部）。**它回答：这个点还在可见范围内吗？**

## 一个顶点的完整旅程（ASCII 版）

\`\`\`text
   (0.5, 0.5, 0.5)            立部空间顶点 (立方体的一个角)
          │
          │  × modelMatrix        (物体平移了 2, 还转了 45°)
          ▼
   (2.1, 0.5, 1.3)            世界空间 ("它在场景的这里")
          │
          │  × viewMatrix         (相机在 (4,3,5) 看着它)
          ▼
   (-3.2, 0.4, -4.1)          观察空间 ("在相机左前方 4.1 米")
          │
          │  × projectionMatrix
          ▼
   (-1.7, 0.2, -3.9, 4.1)     裁剪空间 ← 注意多了第 4 个数 w!
          │                      (w ≈ 观察空间深度 -z)
          │  ÷ w (透视除法, GPU 自动做)
          ▼
   (-0.41, 0.05, -0.95)       NDC: x,y,z 全部落在 [-1,1] 内 → 可见!
          │
          │  × (屏幕分辨率/2) + 中心
          ▼
   (282, 367)                 屏幕像素坐标 —— 终于可以点亮了
\`\`\`text

## gl_Position 与裁剪

顶点着色器的产出 \`gl_Position\` 是 **4 分量**的裁剪空间坐标 \`(x, y, z, w)\`。GPU 随后做的判定极其简单粗暴：

\`\`\`text
-w ≤ x ≤ +w
-w ≤ y ≤ +w     ← 四个条件全满足才保留
-w ≤ z ≤ +w     (注意是和 w 比, 不是和 1 比!)
否则 → 该顶点在视锥体外, 三角形被裁剪/丢弃
\`\`\`text

这就是"裁剪空间"名字的由来。裁剪**发生在透视除法之前**——先裁后除，顺序不能反（除完再裁会裁错）。

三角形部分在视锥体外时，GPU 会在三角形边上**插值生成新顶点**，把露出的部分切掉——所以你永远不会看到三角形被屏幕边缘"切漏"。

## 与 Three.js 的对应

| 概念 | Three.js 提供 |
|---|---|
| model | \`object.matrixWorld\`（自动维护） |
| view | \`camera.matrixWorldInverse\` |
| projection | \`camera.projectionMatrix\` |
| MVP 合体 | \`renderer.render()\` 内部自动传入着色器 |
| 手动算某点屏幕位置 | \`v.clone().project(camera)\`（返回 NDC 坐标） |

## 常见坑

- **把 view 矩阵当相机的矩阵**：view 是相机矩阵的**逆**。直接用 \`camera.matrixWorld\` 当 view 用，整个世界会"镜像漂移"。
- **z 在 NDC 里是 [-1,1]（WebGL）**而 DirectX 是 [0,1]：跨 API 移植深度相关代码时的高频坑。
- **project() 结果忘记换算**：\`vector.project(camera)\` 得到的是 NDC（-1~1），转屏幕像素还要 \`x*0.5+0.5)\` 再乘宽高，并且 y 要翻转。
- **在顶点着色器里先乘 P 再乘 MV**：顺序写反编译不报错，画面直接报废。永远 \`P * V * M * pos\`。

💡 **小贴士**：调试"物体为什么不见了"时，按 M→V→P 顺序逐级检查：局部坐标对吗？世界坐标对吗（\`getWorldPosition\`）？在相机视野内吗（距离 vs near/far）？三级排查比乱改参数快十倍。

🎯 **练习 1**：打开演示的"观察空间"小视图，注意立方体与网格的朝向——相机永远在原点看向 -Z，是整个世界在动。
🎯 **练习 2**：把 \`camera.far\` 从 100 改成 4，立方体消失——它被远裁面切掉了。这是"物体凭空消失"的第一嫌疑犯。`,
      demoCode: MVP_CODE,
      params: [
        { key: 'isFrustum', label: '显示视锥体线框', min: 0, max: 1, step: 1, default: true, group: '辅助' },
        { key: 'isViewSpace', label: '显示观察空间小视图', min: 0, max: 1, step: 1, default: true, group: '辅助' },
      ],
      difficulty: 3,
      estimatedMinutes: 25,
    },
    {
      id: 'ch00-sec05',
      title: '0.5 法线：表面的朝向',
      chapterId: 'ch00',
      content: `## 法线是什么

法线（normal）= **垂直于表面、长度为 1、朝外**的向量。它"长"在表面的每一个点上，像刺猬的刺，标记着"这一小块表面朝着哪个方向"。

\`\`\`text
        ↑ ↑ ↑          每个点的法线都垂直于该点所在的面
      ↑ | | | ↑        平面: 所有法线平行 (面朝 +Z)
       \\| | |/
        \\↑ ↓/          球面: 法线 = 半径方向, 朝四面八方
         球              (球心的位置 + 表面点 - 球心 = 法线)
\`\`\`text

对三角形来说，法线 = 两条边向量的叉积再归一化（0.2 节的伏笔回收）：

\`\`\`js
const n = new THREE.Vector3()
  .crossVectors(
    new THREE.Vector3().subVectors(v1, v0),  // 边 A
    new THREE.Vector3().subVectors(v2, v0)   // 边 B
  )
  .normalize()  // ★ 必须 normalize, 见下文
\`\`\`text

## 为什么光照需要法线

回忆 0.2 节：点积度量夹角。漫反射的物理直觉是"表面正对光源时接到的光最多"：

\`\`\`text
亮度 = max(0, N · L)
  N: 表面法线(单位向量)   L: 指向光源的方向(单位向量)

N·L = 1    正对光源 → 最亮      N·L = 0.5   斜 60° → 半亮
N·L = 0    掠射     → 全黑      N·L < 0     背对 → 光照不进来, 取 0
\`\`\`text

没有法线，GPU 就无法回答"这块表面朝哪、该亮多少"。所以每个顶点除了位置 \`position\`，几何体还内置了 \`normal\` 属性——\`BufferGeometry\` 里的两大顶点数据流。

**调试神器 MeshNormalMaterial**：把法线向量直接映射成颜色（x→红、y→绿、z→蓝）。看到纯色平面说明法线一致；看到彩色渐变球说明法线朝四面八方。物体形状对不对、法线有没有坏，一眼看穿。

## 归一化的重要性

法线参与的是**点积（夹角）运算**。若法线长度不是 1：

\`\`\`text
N(长度2) · L = 2·cosθ    ← 亮度凭空翻倍!
N(长度0.5) · L = 0.5·cosθ ← 又暗了一半
\`\`\`text

长度污染了本该只由 cosθ 决定的亮度。**插值也会破坏长度**：顶点法线在三角形内插值后不再是单位长度（两个单位向量的平均通常短于 1），所以 GLSL 里常用 \`normalize()\` 在片元着色器里再救一次。

## 非均匀缩放：法线的隐形杀手

对物体应用非均匀缩放（如 x 拉长 2 倍），模型矩阵会作用于**位置**——但如果同样用 model 矩阵变换法线，法线就歪了：

\`\`\`text
           y 拉伸 3 倍前                y 拉伸 3 倍后
       ↗ 法线 45° 朝上            ↗ 法线还是 45°?  错!
      ┌───────┐                   ┌─┐
      │ 斜面  │      ──model──►   │ │  斜面变陡了,
      └───────┘                   └─┘  真实法线更接近竖直,
                                    但"直接用 model 矩阵变换"的结果不变 → 光照穿帮
\`\`\`text

正确的公式是：**法线要用 model 矩阵的逆转置矩阵**（normalMatrix = transpose(inverse(model))）变换：

\`\`\`glsl
// Three.js 内置着色器里都有这一行
vec3 worldNormal = normalize( normalMatrix * normal );
\`\`\`text

这保证了"垂直于表面的向量，变换后依然垂直于变换后的表面"（数学上叫保正交性）。Three.js 把 \`normalMatrix\` 作为内置 uniform 自动传入，日常开发无感——但当你手写着色器、或在 shader 里拿到 modelMatrix 自己变换法线时，坑就来了。

## 顶点法线 vs 面法线

- **平面着色（flat）**：一个三角形一个法线，棱角分明（低多边形风格）
- **平滑着色（smooth）**：相邻三角形共享顶点法线（取相邻面法线平均），球体看着圆润——虽然球是几千个平面三角形拼的

\`geometry.computeVertexNormals()\` 重新计算平滑法线；盒子的棱角则是靠"每面独立顶点、各自法线"实现的。

## 常见坑

- **手写着色器用 modelMatrix 变换法线**：非均匀缩放下光照立刻穿帮。永远用 \`normalMatrix\`。
- **翻转折损**：修改几何体顶点后（如手动缩放 \`position\` 属性）忘记 \`computeVertexNormals()\`，光照一团糟。
- **背面朝外**：模型导入后法线全朝内，光照"负片"。检查建模软件的法线导出选项。
- **normalize 时机**：插值后的法线在片元着色器里再 normalize 一次，成本低收益大。

💡 **小贴士**：遇到"光照不对劲"，第一步切换 \`MeshNormalMaterial\` 看一眼——法线颜色球能立刻分辨"是几何/法线坏了"还是"材质/灯光的问题"。

🎯 **练习 1**：观察演示左球：正对屏幕的部分是什么颜色？对照 RGB=XYZ 的映射，推算"朝 +X 的地方该是红色"。
🎯 **练习 2**：把演示里 \`light.position\` 的 Y 分量（lightHeight）调高，看右球亮区如何从"赤道带"收缩成"北极帽"——这就是 N·L 夹角在变。
🎯 **练习 3**：给右球加 \`litBall.scale.set(2, 1, 1)\`，观察非均匀缩放后光照的不自然。`,
      demoCode: NORMAL_CODE,
      params: [
        { key: 'isNormalArrows', label: '显示法线箭头', min: 0, max: 1, step: 1, default: true, group: '辅助' },
        { key: 'lightHeight', label: '光源高度', min: -2, max: 3, step: 0.2, default: 0.5, group: '光源' },
      ],
      difficulty: 2,
      estimatedMinutes: 20,
    },
    {
      id: 'ch00-sec06',
      title: '0.6 投影：从 3D 到 2D 的数学',
      chapterId: 'ch00',
      content: `## 显示器是 2D 的

3D 场景最终要画在 2D 屏幕上，这一步由**投影矩阵**完成。Two.js 只内置两种：透视投影（近大远小，像人眼）与正交投影（保持平行，像工程图纸）。

## 透视除法：w 的真面目

0.4 节留的悬念：裁剪空间坐标是 4 分量的 \`(x, y, z, w)\`，GPU 会执行：

\`\`\`text
NDC = (x/w, y/w, z/w)     ← 这一步叫"透视除法"
\`\`\`text

透视矩阵的精心设计使 **w 恰好等于顶点在观察空间的深度（-z_view）**。于是：

\`\`\`text
物体离得越远 → z_view 越负 → w 越大 → x/w, y/w 越小 → 画得越小!
             近大远小, 就这么实现
\`\`\`text

一个具体例子：同样高 1 单位的两个物体，一个在 z=-1（w=1），一个在 z=-10（w=10）。裁剪空间里 y 都是 1，除以 w 后分别是 1 和 0.1——**远的物体在屏幕上只有 1/10 高**。透视矩阵没做任何"魔法缩放"，它只是把深度悄悄藏进 w，让后面的除法自然产生近大远小。

正交投影则相反：**w 恒等于 1**，除以 1 等于没除——所以没有近大远小，物体大小与距离无关。这就是两种投影矩阵的唯一本质区别。

\`\`\`text
透视投影矩阵(示意)                正交投影矩阵(示意)
[ ..        0  0 ]              [ ..  0  ..  0 ]
[    ..     0  0 ]              [ 0  ..  ..  0 ]
[ 0  0  ..  .. ]   ← z 行搅出 w  [ 0  0  ..  0 ]  ← w 行恒 [0001]
[ 0  0  -1   0 ]   ← w = -z     [ 0  0   0  1 ]  ← w 恒为 1
\`\`\`text

## 视锥体：六个面围成的可见房间

投影矩阵定义的可见范围是一个**平截头体（frustum）**——被拦腰砍掉尖顶的金字塔：

\`\`\`text
            近裁面(near)            远裁面(far)
        ┌──────┐
        │  ▲   ╱ ┆
        │ 相机 ╱  ┆  ← 这个台形体就是视锥体
        │  ▲  ╱   ┆
        └──────┴───┘
   6 个面: near, far, left, right, top, bottom
   0.4 节的裁剪判定 (-w≤x≤w ...) 正是这 6 个面
\`\`\`text

- **near 近裁面**：比它更近的东西不画（贴脸的墙、相机穿模的物体）
- **far 远裁面**：比它更远的不画（划定战场边界，控制渲染量）
- 四个侧面由 fov 与宽高比决定

\`new THREE.PerspectiveCamera(fov, aspect, near, far)\` 四参数正对应：**fov** 是垂直视野角（度），**aspect** 是宽/高，near/far 是两个裁面的距离。

## FOV 与宽高比

- **fov 越大**：视锥越宽，画面"容纳"越多，但物体更小、边缘畸变越强（广角镜头）
- **fov 越小**：视锥越窄，远处物体被"拉近放大"（长焦/狙击镜）
- **aspect 必须匹配画布宽高比**，否则画面被拉伸压扁——这就是 resize 时要同步 \`camera.aspect\` 的原因

## 深度的附带话题：near/far 与 z-fighting

深度值（NDC 的 z）经过透视除法后**分布极不均匀**——大量精度挤在近处。near 设得越小，远处精度越差，两个相距很远的物体也可能深度"打架"（z-fighting，画面闪烁斑点）。

\`\`\`text
经验法则: far/near 比值控制在 1000 以内
  near=0.1, far=100   ✅ 常用安全组合
  near=0.001, far=100 ❌ 比值 10 万, 远处必闪
\`\`\`text

## 与 Three.js 的对应

\`\`\`js
const cam = new THREE.PerspectiveCamera(55, width/height, 0.1, 100)
cam.fov = 75                     // 改投影参数后
cam.updateProjectionMatrix()     // ★ 必须手动更新, 否则画面不变 (最高频 bug)

// 正交相机: 用 left/right/top/bottom 代替 fov
// new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)

new THREE.CameraHelper(cam)      // 把视锥体画成线框, 调试利器
\`\`\`text

## 常见坑

- **改 fov/aspect/near/far 后忘记 updateProjectionMatrix**：说了三遍系列，初学者必踩。
- **near 设 0**：透视除法 w=0，除零灾难；深度精度也崩溃。永远 > 0（常用 0.1~1）。
- **resize 只改了 renderer 不改 camera.aspect**：画面被拉伸成"哈哈镜"。
- **2D UI 用透视相机**：做 HUD/图表请用正交相机，元素大小不随距离变化才好排版。

💡 **小贴士**：调试相机问题时 \`CameraHelper\` + 一个从远处俯瞰的"上帝相机"双视图是黄金组合——主相机视角看效果，上帝视角看视锥体形状与物体位置关系（本节演示就是这个布局）。

🎯 **练习 1**：把演示的 fov 从 55 拉到 100 再压到 25，注意左下小视图（主相机画面）里物体的缩放，同时观察上帝视角下视锥体的开角变化。
🎯 **练习 2**：把 near 调到 8——近处橙色立方体全部消失；再把 far 调到 15——远处灰色立方体消失。用视锥体线框验证它们确实在"房间"外。
🎯 **练习 3**：把 \`PerspectiveCamera\` 换成 \`OrthographicCamera(-6, 6, 6, -6, 0.1, 50)\`（记得同步改 applyParams），对比远近立方体大小——正交下远近一样大。`,
      demoCode: PROJECTION_CODE,
      params: [
        { key: 'fov', label: '视野角 FOV(°)', min: 20, max: 110, step: 1, default: 55, group: '投影' },
        { key: 'near', label: '近裁面 near', min: 0.1, max: 10, step: 0.1, default: 0.5, group: '投影' },
        { key: 'far', label: '远裁面 far', min: 2, max: 60, step: 1, default: 20, group: '投影' },
      ],
      difficulty: 2,
      estimatedMinutes: 22,
    },
  ],
}
