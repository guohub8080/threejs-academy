import type { IChapter } from './types'

// 5.1 动画与交互底层原理（原 ANIMATION_CODE 原样搬运）
const ANIMATION_CODE = `// ============================================================
// 【总览】动画与交互底层原理（对应 5.1 节）
// 本代码把本章三大知识点的最小内核全部演示一遍：
//   ① requestAnimationFrame 驱动的"更新 + 渲染"主循环
//   ② 手写轨道控制：用球坐标 (radius, theta, phi) 约束相机位置，
//      揭示 OrbitControls 背后的数学本质
//   ③ 射线拾取：鼠标像素 → NDC → 世界射线 → 命中判定（悬停高亮）
// ============================================================

// ---------- 基础三件套：Scene + Camera + Renderer ----------
const scene = new THREE.Scene()                       // 场景图根节点，所有物体的容器
scene.background = new THREE.Color(0x0b0f1a)          // 深色背景，与页面底色一致
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100) // 透视相机：fov=60°，近裁剪 0.1 / 远裁剪 100
camera.position.set(4, 3, 5)                          // 初始位置（后面会被球坐标覆盖）
const renderer = new THREE.WebGLRenderer({ antialias: true }) // WebGL 渲染器，开抗锯齿
renderer.setPixelRatio(window.devicePixelRatio)       // 匹配设备像素比，高分屏不发虚
renderer.setClearColor(0x0b0f1a)                      // 清屏色 = 每帧"擦黑板"的颜色

// ---------- 简单轨道控制（手写版，理解背后的球坐标变换） ----------
// 思路：把相机约束在以 target 为球心、radius 为半径的球面上，
// 球面上任一点由 (radius r, 水平角 θ, 垂直角 φ) 唯一确定 —— 球坐标系。
let isDragging = false
let prevX = 0, prevY = 0                              // 上一帧鼠标位置，用于算位移增量
let theta = 0.6, phi = 0.9  // 水平/垂直角
let radius = 6                                        // 相机到目标的距离（缩放就是改它）
const target = new THREE.Vector3(0, 0, 0)             // 轨道中心（注视点）

// 由球坐标反算相机世界坐标（标准球坐标公式）：
//   x = target.x + r·sin(φ)·sin(θ)
//   y = target.y + r·cos(φ)      ← φ=0 在正上方，φ=π 在正下方
//   z = target.z + r·sin(φ)·cos(θ)
function updateCamera() {
  camera.position.x = target.x + radius * Math.sin(phi) * Math.sin(theta)
  camera.position.y = target.y + radius * Math.cos(phi)
  camera.position.z = target.z + radius * Math.sin(phi) * Math.cos(theta)
  camera.lookAt(target)                               // 让相机始终注视轨道中心
}
updateCamera()                                        // 初始化时先摆好机位

// ---------- 拖拽 / 滚轮交互：修改 θ/φ/r 三个球坐标量 ----------
const canvas = renderer.domElement
canvas.style.cursor = 'grab'                          // 抓手光标暗示"可拖拽"
canvas.addEventListener('mousedown', e => {           // 按下：进入拖拽态（挂在 canvas 上）
  isDragging = true
  prevX = e.clientX                                   // 记录起点，供 mousemove 算增量
  prevY = e.clientY
  canvas.style.cursor = 'grabbing'
})
// 松手监听挂 window：鼠标可能拖出画布外才松开，挂 canvas 会"漏接"
window.addEventListener('mouseup', () => { isDragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!isDragging) return                             // 未拖拽时不处理
  const dx = e.clientX - prevX                        // 本帧位移增量
  const dy = e.clientY - prevY
  theta -= dx * 0.01                                  // 水平拖动 → 改 θ（沿球面经线滑动）
  // 垂直拖动 → 改 φ，并用 clamp 夹在 (0.1, π-0.1)：
  // 越过极点（φ<0 或 φ>π）相机上下翻转、θ 方向突然反向，手感极差
  phi = Math.max(0.1, Math.min(Math.PI - 0.1, phi - dy * 0.01))
  prevX = e.clientX                                   // 更新参考点，下一帧继续算增量
  prevY = e.clientY
  updateCamera()                                      // 状态变了 → 重算相机（交互只改数据，不直接画）
})
canvas.addEventListener('wheel', e => {               // 滚轮：沿半径推近/拉远
  e.preventDefault()                                  // 阻止页面滚动；需要 passive:false 才允许
  radius = Math.max(2, Math.min(15, radius + e.deltaY * 0.01)) // clamp 在 [2,15] 防止穿模/飞太远
  updateCamera()
}, { passive: false })                                // 声明非 passive，preventDefault 才生效

// ---------- 场景内容：几个浮动的几何体 ----------
const objects = []                                    // 待拾取物体列表（只放"可交互"的，灯光网格不进来）
const colors = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0x8b5cf6]
const geos = [                                        // 5 种几何体的工厂函数，按需创建
  () => new THREE.BoxGeometry(0.8, 0.8, 0.8),
  () => new THREE.SphereGeometry(0.5, 32, 32),
  () => new THREE.ConeGeometry(0.5, 1, 32),
  () => new THREE.TorusGeometry(0.5, 0.15, 12, 48),
  () => new THREE.OctahedronGeometry(0.6),
]

for (let i = 0; i < 5; i++) {
  const mesh = new THREE.Mesh(
    geos[i](),
    new THREE.MeshStandardMaterial({ color: colors[i], metalness: 0.4, roughness: 0.4 })
  )
  const angle = (i / 5) * Math.PI * 2                 // 第 i 个物体的圆心角 = i/5 × 2π，均匀分布
  mesh.position.set(Math.cos(angle) * 1.8, 0, Math.sin(angle) * 1.8) // 圆周上一点 = (cosθ, sinθ)·半径
  // 把"动画参数"存进 userData —— 数据驱动动画：每物体的基准高度/速度/相位不同
  mesh.userData.baseY = Math.sin(i * 1.2) * 0.3       // 浮动基准高度（错落感）
  mesh.userData.speed = 0.8 + i * 0.2                 // 浮动角频率（各不相同）
  mesh.userData.offset = i * 0.7                      // 相位差（波浪般错开）
  mesh.userData.origColor = colors[i]                 // 记住原色，恢复高亮时可用
  scene.add(mesh)
  objects.push(mesh)                                  // 同时登记进拾取列表
}

// 中心大球
const center = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.8, 1),
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.8, roughness: 0.2, wireframe: false })
)
scene.add(center)

// 网格辅助
const grid = new THREE.GridHelper(8, 16, 0x1e293b, 0x1e293b) // 地面网格：提供空间参照
scene.add(grid)

scene.add(new THREE.AmbientLight(0xffffff, 0.35))     // 环境光：垫底亮度，无方向
const dir = new THREE.DirectionalLight(0xffffff, 1.2) // 平行光：产生明暗立体感
dir.position.set(5, 6, 4)                             // 光源方向由位置指向原点决定
scene.add(dir)

// ---------- 射线拾取 —— 鼠标悬停变色 ----------
// 交互方向：鼠标输入 → 改场景状态（emissive 自发光色）→ 下一帧渲染自然反映
const raycaster = new THREE.Raycaster()               // 射线投射器：origin + direction
const mouse = new THREE.Vector2()                     // 存放 NDC 坐标（不是像素坐标！）
let hovered = null                                   // 当前悬停物体（状态机要成对维护：进入/离开）

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect()         // 画布可能在页面中偏移，必须用画布自己的矩形
  // 像素 → NDC（[-1,1] 标准化设备坐标）换算：
  //   x：先归一化到 [0,1]（除以画布宽），再 ×2-1 映射到 [-1,1]
  //   y：同理但取负 —— 屏幕 y 向下增长，NDC y 向上增长，方向相反！
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(mouse, camera)              // 一步完成逆投影：NDC → 世界空间射线
  const hits = raycaster.intersectObjects(objects)    // 与列表内物体求交，返回按距离升序的交点数组
  // 状态机·离开分支：之前有悬停，但现在没命中（或命中的换人了）→ 复原它
  if (hovered && (!hits.length || hits[0].object !== hovered)) {
    hovered.material.emissive.setHex(0x000000)        // 自发光归零 = 取消高亮
    hovered = null
  }
  // 状态机·进入分支：hits[0] 是离相机最近的命中（用户"看到被点到"的那个）
  if (hits.length && hits[0].object !== hovered) {
    hovered = hits[0].object
    hovered.material.emissive.setHex(0x333300)        // 设暗黄自发光 = 悬停高亮
  }
})

// ---------- 可调参数（宿主环境注入的参数机制） ----------
// PARAMS 是外部注入的全局参数对象；applyParams 把它同步到局部变量，
// onParamChange 注册回调 —— 参数一动宿主就重新调用 applyParams。
let t = 0                                              // 累计时间（秒，手动累加）
let animSpeed = 1                                      // 动画速度倍率
let floatHeight = 0.4                                  // 浮动幅度
let autoRotate = false                                 // 视角自动旋转开关
let autoAngle = 0                                      // 自动旋转累计角

function applyParams() {
  if (typeof PARAMS !== 'undefined') {                // 防御：独立运行时无 PARAMS 也不报错
    animSpeed = PARAMS.animSpeed ?? 1                  // ?? 空值合并：参数缺失时用默认
    floatHeight = PARAMS.floatHeight ?? 0.4
    autoRotate = (PARAMS.isAutoRotate ?? false)        // 参数给 0/1，转成布尔
  }
}
applyParams()                                          // 初次同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册"参数变化即刷新"回调

// ---------- 主循环：更新状态 → 渲染 → 下一帧 ----------
function animate() {
  requestAnimationFrame(animate)                       // 请求下一帧（浏览器绘制前回调，隐藏时自动暂停）
  t += 0.016 * animSpeed                               // 按"假设 60fps"累加时间（5.5 节会改成真实 dt）
  objects.forEach((mesh, i) => {
    // 位置是"绝对计算"而非 += 累加：y = baseY + sin(t·speed + offset)·amp
    // 用各自相位 offset 错开 → 五个物体形成波浪浮动；绝对式天然不累积误差
    mesh.position.y = mesh.userData.baseY + Math.sin(t * mesh.userData.speed + mesh.userData.offset) * floatHeight
    mesh.rotation.y += 0.01 * animSpeed                // 自转（增量式：每帧加固定小角度）
    mesh.rotation.x += 0.005 * animSpeed
  })
  center.rotation.y += 0.008 * animSpeed               // 中心大球慢速双轴自转
  center.rotation.z += 0.005 * animSpeed
  
  if (autoRotate) {                                    // 开启自动环绕：θ 随时间推进，相机绕圈
    autoAngle += 0.005 * animSpeed
    theta = autoAngle
    updateCamera()                                     // 球坐标变了 → 重算相机位置
  }
  
  renderer.render(scene, camera)                       // 渲染当前帧（矩阵级联更新在这内部自动发生）
}

// ---------- 自适应尺寸：保持正方形画布 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 取窗口短边，留边距
  renderer.setSize(s, s)                               // 重设画布像素尺寸
  camera.aspect = 1                                    // 正方形 → 宽高比恒为 1
  camera.updateProjectionMatrix()                      // 改 aspect/fov 后必须重算投影矩阵
}
window.addEventListener('resize', resize)

// ---------- 页面挂载（demo 独立运行时的简单布局） ----------
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()                                              // 启动主循环
`.trim()

// 5.2 Object3D 变换与矩阵
const TRANSFORM_MATRIX_CODE = `// ============================================================
// 【总览】Object3D 变换与矩阵（对应 5.2 节）
// 演示 position / rotation / quaternion / scale 如何被"编译"成矩阵：
//   ① 父子层级：父.rotation 改变 → 子.matrixWorld 被级联相乘"传染"，
//      子物体自己的 position 一个字没变却跟着绕圈（旋转木马）
//   ② 四元数增量旋转：每帧绕一根倾斜固定轴微转，轴向永不漂移
//      （对比欧拉角三轴 += 会越转越歪）
//   ③ updateMatrixWorld / getWorldPosition / 四元数↔欧拉角互换的直读实验
// ============================================================

// ---------- 基础三件套 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(5, 4, 6)
camera.lookAt(0, 0.5, 0)                               // 对准场景中心稍高处
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.4))       // 环境光垫底
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2)
dirLight.position.set(4, 6, 3)                         // 光照方向（位置→原点）
scene.add(dirLight)

// 父节点：绕世界 Y 轴旋转的"旋转木马"
// Object3D 是纯"骨架"节点：不可渲染，只携带变换，专用于组级联
const parent = new THREE.Object3D()
scene.add(parent)

// 三个子物体：父转 → 子跟着转（局部变换级联相乘）
// 子.matrixWorld = 父.matrixWorld × 子.matrix（矩阵乘法不满足交换律，顺序固定）
const childColors = [0xef4444, 0xf59e0b, 0x3b82f6]
for (let i = 0; i < 3; i++) {
  const child = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.6, 0.6),
    new THREE.MeshStandardMaterial({ color: childColors[i], metalness: 0.3, roughness: 0.5 })
  )
  const a = (i / 3) * Math.PI * 2                       // 均匀分布的圆心角
  // 注意：这是"局部坐标"，会先乘上父矩阵再变到世界坐标
  // 所以父旋转时，这三个局部点被父矩阵带着绕世界原点转圈
  child.position.set(Math.cos(a) * 2, 0, Math.sin(a) * 2)
  child.rotation.z = 0.5   // 欧拉角（默认 XYZ 顺序）—— 给方块一个侧倾让旋转更可见
  parent.add(child)                                     // add 建立父子关系（子坐标系以父为基准）
}

// 中心参考柱 + 网格
scene.add(new THREE.Mesh(
  new THREE.CylinderGeometry(0.12, 0.12, 1.6, 16),      // 细圆柱作旋转轴参照
  new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 })
))
scene.add(new THREE.GridHelper(10, 20, 0x1e293b, 0x1e293b))

// 用四元数自转的球（对比：quaternion 不受欧拉角万向锁影响）
const quatBall = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35 })
)
// 贴一张条纹贴图效果：用线框外壳让旋转可见
// 光滑球自转肉眼看不出来 → 套一个低分辨率线框壳，顶点稀疏，旋转一目了然
const quatShell = new THREE.Mesh(
  new THREE.SphereGeometry(0.47, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0x14532d, wireframe: true })
)
quatBall.add(quatShell)                                // 壳作为子的 matrixWorld 同样被球带动
quatBall.position.set(0, 1.6, 0)
scene.add(quatBall)

// 绕倾斜轴的四元数：轴向 + 角速度
// 先 normalize：四元数要求旋转轴是单位向量
const spinAxis = new THREE.Vector3(0.3, 1, 0.2).normalize()
const qSpin = new THREE.Quaternion()                   // 复用的"增量四元数"容器（避免每帧 new）

// 参数
let parentSpeed = 1                                    // 父级角速度倍率
let childScale = 1                                     // 子物体局部缩放
let quatSpeed = 1                                      // 四元数自转速度
let showWire = false                                   // 线框显示开关

function applyParams() {                               // 参数机制：从注入的 PARAMS 同步到局部变量
  if (typeof PARAMS !== 'undefined') {
    parentSpeed = PARAMS.parentSpeed ?? 1
    childScale = PARAMS.childScale ?? 1
    quatSpeed = PARAMS.quatSpeed ?? 1
    showWire = (PARAMS.isWireVisible ?? false)            // 0/1 → 布尔
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams) // 参数一动就重新同步

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016

  // ① 欧拉角驱动父节点旋转
  parent.rotation.y += 0.012 * parentSpeed             // 只改父的 rotation.y，三个子物体整体绕圈

  // ② 子物体缩放（局部矩阵 S，与父级 R 相乘后仍保持比例）
  parent.children.forEach(c => c.scale.setScalar(childScale)) // S 写进子自己的局部矩阵，不影响轨道半径

  // ③ 四元数增量旋转：每帧绕固定轴转一小角度，累乘到当前姿态
  // qSpin = [axis·sin(Δθ/2), cos(Δθ/2)]：表达"绕 axis 转 Δθ"的旋转
  qSpin.setFromAxisAngle(spinAxis, 0.03 * quatSpeed)
  // 右乘增量：q_new = q_old × qSpin —— 在物体自身坐标系施加旋转，
  // 轴向固定不漂；若用欧拉角三轴 += 累加，几圈后轴向就"歪"了
  quatBall.quaternion.multiply(qSpin)

  // ④ 演示矩阵直读：把 quatBall 的世界矩阵打印成欧拉角（每 2 秒一次）
  // 用 floor(t%2) 的跳变沿检测（本帧是 0 而上一帧不是）→ 只在整秒瞬间触发一次
  if (Math.floor(t % 2) === 0 && Math.floor((t - 0.016) % 2) !== 0) {
    quatBall.updateMatrixWorld(true) // 手动确保 matrixWorld 最新（渲染外读矩阵前必做，否则可能拿到上帧旧值）
    // 四元数 → 欧拉角：同一姿态的两种表示可以互转
    const e = new THREE.Euler().setFromQuaternion(quatBall.quaternion)
    // getWorldPosition 从 matrixWorld 提取世界坐标（父级没动它，y 恒为 1.6）
    console.log('世界位置:', quatBall.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2)))
    console.log('姿态(欧拉):', [e.x.toFixed(2), e.y.toFixed(2), e.z.toFixed(2)]) // 姿态角会复杂翻滚
  }

  parent.children.forEach(c => {                       // 线框开关：外观属性与变换系统正交互不干扰
    const m = c.material
    m.wireframe = showWire
  })

  renderer.render(scene, camera)                       // 渲染（内部自动 updateMatrixWorld 级联矩阵）
}

function resize() {                                    // 正方形画布自适应（与 5.1 相同机制）
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()                      // aspect 变化后必须重算投影矩阵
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

// 5.3 Raycaster 射线拾取深入
const RAYCASTER_DEEP_CODE = `// ============================================================
// 【总览】Raycaster 射线拾取深入（对应 5.3 节）
// 完整演示"屏幕像素 → NDC → 世界射线 → 交点"的逆变换全链路：
//   ① updatePointer：手工完成像素→NDC 换算（重点：y 取负）
//   ② hover 状态机：进入高亮 / 离开复原（emissive 自发光）
//   ③ 可视化：把不可见的数学实体画出来 —— 青色射线 + 白色交点钉
//   ④ 点击选中（scale 放大）与 raycaster.far 距离裁剪实验
// ============================================================

// ---------- 基础三件套 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 3.2, 7)                         // 略高俯视，便于观察射线走向
camera.lookAt(0, 0.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 4)
scene.add(dl)
scene.add(new THREE.GridHelper(12, 24, 0x1e293b, 0x1e293b)) // 地面网格提供空间参照

// ---------- 一排待拾取的物体 ----------
// 专门的 pickables 数组：只放"可交互"物体（灯光/辅助线不参与拾取），
// 这是拾取性能工程的第一步 —— 不可见/不可点的东西不进求交列表
const pickables = []
const palette = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0x8b5cf6]
const geoList = [                                      // 五种几何体各一（注意：几何体可复用，不必每 mesh 新建）
  new THREE.BoxGeometry(0.9, 0.9, 0.9),
  new THREE.SphereGeometry(0.55, 32, 24),
  new THREE.ConeGeometry(0.55, 1.1, 24),
  new THREE.TorusGeometry(0.5, 0.16, 12, 40),
  new THREE.OctahedronGeometry(0.65),
]
for (let i = 0; i < 5; i++) {
  const mesh = new THREE.Mesh(geoList[i], new THREE.MeshStandardMaterial({
    color: palette[i], metalness: 0.3, roughness: 0.45
  }))
  mesh.position.set(-3 + i * 1.5, 0.7, 0)              // 一字排开，间距 1.5
  mesh.userData.origColor = palette[i]                 // 记住原色备用
  scene.add(mesh)
  pickables.push(mesh)                                 // 登记 = "这个物体可被戳中"
}

// 交点标记：小球钉在命中位置上
const hitMarker = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 12, 12),              // 小白球，直接放在交点世界坐标处
  new THREE.MeshBasicMaterial({ color: 0xffffff })     // Basic 材质：不受光照，永远纯白醒目
)
hitMarker.visible = false                              // 初始隐藏，命中才显示
scene.add(hitMarker)

// 可视化射线：从相机附近指向命中点的一条线
// 先造两个点（占位），之后每帧把真实端点写进 BufferAttribute
const rayLineGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(), new THREE.Vector3(0, 0, -1)
])
const rayLine = new THREE.Line(
  rayLineGeo,
  new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.6 }) // 半透明青色
)
rayLine.visible = false
scene.add(rayLine)

// ---- 核心：Raycaster ----
const raycaster = new THREE.Raycaster()                // 射线投射器：内部维护 origin + direction
const ndc = new THREE.Vector2()                        // 存放标准化设备坐标（不是像素！）
let hovered = null                                     // 悬停物体（与 selected 是两个独立状态）
let selected = null                                    // 点击选中的物体

// 屏幕像素坐标 → NDC(-1..1) → 相机坐标系中的射线方向
// 渲染是 局部→世界→相机→NDC→屏幕；拾取就是沿原路逆行回去
function updatePointer(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect() // 画布可能不铺满窗口，必须用画布自己的矩形
  // 像素 → NDC 第一步：减去画布偏移、除以画布宽高 → 得到 [0,1]
  // 第二步 ×2-1 → [-1,1]；y 方向注意：屏幕 y 向下、NDC y 向上，所以取负
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1   // x 轴向右为正
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1  // y 轴向上为正（所以取负）
  raycaster.setFromCamera(ndc, camera)                 // 内部：逆投影 × 相机世界矩阵 → 世界射线

  // recursive=false：只检查数组本身，不深入子物体
  const hits = raycaster.intersectObjects(pickables, false)
  // hits 数组按 distance 升序，每个元素含 { object, point, distance, face, uv }

  // 恢复上一个 hover 物体（状态机·离开分支：必须显式复原，否则高亮残留）
  if (hovered && (!hits.length || hits[0].object !== hovered)) {
    hovered.material.emissive.setHex(0x000000)         // 自发光归零 = 取消高亮
    hovered = null
  }
  if (hits.length) {
    hovered = hits[0].object                           // 取最近命中作为悬停对象
    hovered.material.emissive.setHex(0x664400)         // 暗黄自发光 = 悬停高亮
    // hits[0].point 是世界坐标交点；hits[0].distance 是相机到交点的距离
    hitMarker.visible = true
    hitMarker.position.copy(hits[0].point)             // 白钉直接放到交点位置（世界坐标可直接用）
    // 可视化射线：从相机位置到交点
    rayLine.visible = true
    const posAttr = rayLineGeo.attributes.position     // 直接改 Line 的顶点缓冲
    posAttr.setXYZ(0, camera.position.x, camera.position.y, camera.position.z) // 端点0 = 相机位置（射线 origin）
    posAttr.setXYZ(1, hits[0].point.x, hits[0].point.y, hits[0].point.z)       // 端点1 = 命中点
    posAttr.needsUpdate = true                         // 改完 BufferAttribute 必须置脏，GPU 才重传
  } else {
    hitMarker.visible = false                          // 未命中：钉和射线都藏起来
    rayLine.visible = false
  }
}

// pointermove/pointerdown：pointer 事件统一鼠标/触摸/笔，触屏设备也能用
renderer.domElement.addEventListener('pointermove', e => updatePointer(e.clientX, e.clientY))

// 点击选中：再点一次取消
renderer.domElement.addEventListener('pointerdown', e => {
  updatePointer(e.clientX, e.clientY)                  // 复用拾取逻辑：先算出当前悬停的是谁
  if (hovered) {
    selected = selected === hovered ? null : hovered   // 点同一个 = 取消；点新的 = 换选中
    pickables.forEach(m => m.scale.setScalar(1))       // 先全部复位
    if (selected) selected.scale.setScalar(1.35)       // 选中的放大 1.35 倍作视觉标记
  } else {
    selected = null                                    // 点空白处 = 清空选中
    pickables.forEach(m => m.scale.setScalar(1))
  }
})

// 参数：拾取距离限制
function applyParams() {                               // 参数机制：宿主注入 PARAMS，变化时回调刷新
  if (typeof PARAMS !== 'undefined') {
    raycaster.far = PARAMS.pickRange ?? 20             // far：只在距离维度裁剪命中（超远的扎中了也不算）
    const mode = PARAMS.isRayVisible ?? true
    rayLine.material.opacity = mode > 0.5 ? 0.6 : 0    // 开关射线：透明度归 0 相当于隐藏
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  pickables.forEach((m, i) => {
    if (m !== selected) {                              // 选中的物体"定格"，其余继续动
      m.rotation.y += 0.006 + i * 0.002                // 各自不同转速的自转
      m.position.y = 0.7 + Math.sin(t * 1.2 + i) * 0.08 // 相位错开的轻微浮动（绝对式计算）
    }
  })
  renderer.render(scene, camera)
}

function resize() {                                    // 正方形画布自适应（同前两节机制）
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

// 5.4 缓动函数与补间动画
const EASING_TWEEN_CODE = `// ============================================================
// 【总览】缓动函数与补间动画（对应 5.4 节）
// 一场"缓动运动会"：6 条赛道用 6 种 easing 跑同样的赛道，
// 背后示波器把 6 条函数曲线本身画出来 —— 曲线斜率 = 速度。
// 核心补间公式（任何补间库的内核都是这四行）：
//   p = clamp(elapsed / duration)      线性进度
//   e = ease(p)                        缓动后进度（重新分配快慢）
//   value = from + (to - from) * e     按缓动进度插值
// ============================================================

// ---------- 基础三件套 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 3.4, 8.5)
camera.lookAt(0, 1, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.45))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(3, 6, 5)
scene.add(dl)
scene.add(new THREE.GridHelper(14, 28, 0x1e293b, 0x1e293b))

// ---- 手写缓动函数库（输入 t∈[0,1]，输出也是 [0,1] 附近） ----
// 约束：ease(0)=0、ease(1)=1（保证从起点出发、能到终点）；
// 导数 e'(t) = 瞬时速度：平缓=慢、陡峭=快、正负交替=来回振荡
const Ease = {
  // 线性：e=t，导数恒为 1 → 匀速，机械感
  linear: t => t,
  easeInQuad: t => t * t,                                    // 起步慢，越来越快
  // 数学：e=t²，导数 2t 线性增长 → 匀加速，"蓄力感"
  easeOutQuad: t => 1 - (1 - t) * (1 - t),                   // 起步快，缓停
  // 数学：e=1-(1-t)²，导数 2(1-t) 线性递减 → 匀减速，"刹车感"
  // 分段：前半程用 2t²（加速），后半程镜像减速 → 两头慢中间快
  easeInOutQuad: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  easeOutBounce: t => {                                      // 落地弹跳
    // 用 4 段衰减的抛物线拼出"落地→弹起→再落地"，
    // n1=7.5625 与 d1=2.75 是让各段在边界处连续的标准系数
    const n1 = 7.5625, d1 = 2.75
    if (t < 1 / d1) return n1 * t * t                        // 第一段：主落地（冲量最大）
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75   // 第一次反弹，峰值 0.75
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375 // 第二次反弹更小，峰值 0.9375
    return n1 * (t -= 2.625 / d1) * t + 0.984375             // 最后微弹，峰值 0.984375 → 1
  },
  easeOutElastic: t => {                                     // 弹簧回稳
    const c4 = (2 * Math.PI) / 3                             // 周期参数：约 1/3 个振荡周期
    // 2^(-10t)：指数衰减包络（振幅随时间迅速变小）
    // sin((10t-0.75)·c4)：正弦振荡；+1 把中心线抬到 1 附近来回收敛
    // t=0/1 特判保证 ease(0)=0, ease(1)=1（否则会跳变）
    return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1
  },
}
const easeNames = ['linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad', 'easeOutBounce', 'easeOutElastic']

// 6 条赛道，每条一个缓动函数
const lanes = []
const laneColors = [0x94a3b8, 0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0x8b5cf6]
easeNames.forEach((name, i) => {
  const y = 2.6 - i * 0.85                             // 自上而下排列 6 条赛道
  // 赛道线
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(7, 0.04, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 1 })
  )
  track.position.set(0, y, 0)
  scene.add(track)
  // 起点桩 / 终点桩
  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.6, 0.5),
    new THREE.MeshBasicMaterial({ color: 0x334155 })   // Basic 材质：立桩仅作参照，无需光照
  )
  post.position.set(-3.2, y + 0.3, 0)                  // 立在起点 x=-3.2 处
  scene.add(post)
  // 小球
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 18),
    new THREE.MeshStandardMaterial({ color: laneColors[i], roughness: 0.3, metalness: 0.2 })
  )
  ball.position.set(-3, y + 0.26, 0)                   // 出发点 x=-3（from）
  scene.add(ball)
  lanes.push({ name, ball, y, phase: (i * 0.35) % 2.4 }) // phase：错相位出发，避免 6 球同步启动
})

// 曲线图：把 6 条 easing 曲线画在背后的"示波器"上
const graphGroup = new THREE.Group()
graphGroup.position.set(0, 0.02, -2.2)                 // 铺在场景后方地面上
scene.add(graphGroup)
easeNames.forEach((name, i) => {
  const pts = []
  for (let k = 0; k <= 40; k++) {                      // 采样 41 个点：函数可视化够用了
    const x = k / 40                                   // 自变量 x∈[0,1]
    // 映射：x → 横坐标 [-2.4, 2.4]，ease(x) → 高度 [0, 2.4]；z 按行错开避免重叠
    pts.push(new THREE.Vector3(-2.4 + x * 4.8, Ease[name](x) * 2.4 + 0.05, -0.5 + i * 0.22))
  }
  graphGroup.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),     // 点数组 → 折线几何体
    new THREE.LineBasicMaterial({ color: laneColors[i] }) // 曲线颜色与对应赛道小球一致
  ))
})

// 参数
let tweenDuration = 1.6                                // 单程时长（秒）
let loopGap = 0.8                                      // 循环间歇（秒）

function applyParams() {                               // 参数机制：从注入的 PARAMS 同步局部变量
  if (typeof PARAMS !== 'undefined') {
    tweenDuration = PARAMS.duration ?? 1.6
    loopGap = PARAMS.gap ?? 0.8
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// ---- 补间引擎：进度 p = clamp(elapsed / duration)，位置 = from + (to-from)*ease(p) ----
let clockT = 0                                         // 累计时间（秒）
function animate() {
  requestAnimationFrame(animate)
  const dt = 0.016                                     // 每帧时间步（简化处理，未用 Clock）
  clockT += dt
  const cycle = tweenDuration + loopGap                // 一个完整周期 = 单程 + 间歇
  lanes.forEach(lane => {
    let local = (clockT + lane.phase) % cycle   // 每条赛道错相位出发（对周期取模得到本地时间）
    const p = Math.min(local / tweenDuration, 1) // 归一化进度 [0,1]，超出时长则 clamp 到 1（停在终点）
    const eased = Ease[lane.name](p)             // 缓动后的进度：经曲线"重新分配"的百分比
    lane.ball.position.x = -3 + eased * 6        // from=-3, to=+3 插值：x = from + (to-from)·eased
  })
  renderer.render(scene, camera)
}

function resize() {                                    // 正方形画布自适应（机制同前几节）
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

// 5.5 THREE.Clock 与帧率无关动画
const CLOCK_DELTATIME_CODE = `// ============================================================
// 【总览】THREE.Clock 与帧率无关动画（对应 5.5 节）
// 三个方块做对照实验（目标都是"每秒转 spinSpeed 弧度"）：
//   ❌ 红球：每帧固定 +0.0172 —— 假设 60fps，掉帧时明显变慢
//   ✅ 绿球：增量式 rotation += speed * dt（物理/累加型状态适用）
//   ✅ 蓝球：绝对式 angle = elapsed * speed（循环动画/回放适用）
// 再用"模拟卡顿"参数亲手把主线程卡住，看红球当场掉队。
// ============================================================

// ---------- 基础三件套 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 3, 8)
camera.lookAt(0, 1, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(4, 6, 4)
scene.add(dl)
scene.add(new THREE.GridHelper(14, 28, 0x1e293b, 0x1e293b))

// ---- Clock：帧率无关的时间源 ----
// 内部基于 performance.now()（单调高精度），getDelta() 返回距上次调用的秒数
const clock = new THREE.Clock()

// 三个对比球：同样的"每秒转一圈"目标
// 每个方块都贴一片深色"叶片"，让绕 y 轴的自转肉眼可见
const red = new THREE.Mesh(   // ❌ 错误示范：每帧 +0.0172（假设 60fps）
  new THREE.BoxGeometry(0.8, 0.8, 0.8),
  new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
)
red.position.set(-2.4, 0.8, 0)
red.add(new THREE.Mesh(                                // 子网格"叶片"随父方块一起转
  new THREE.BoxGeometry(0.85, 0.85, 0.05),
  new THREE.MeshBasicMaterial({ color: 0x7f1d1d, side: THREE.DoubleSide }) // 双面渲染，转到背面也可见
))
scene.add(red)

const green = new THREE.Mesh( // ✅ delta time：rotation += speed * dt
  new THREE.BoxGeometry(0.8, 0.8, 0.8),
  new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
)
green.position.set(0, 0.8, 0)
green.add(new THREE.Mesh(
  new THREE.BoxGeometry(0.85, 0.85, 0.05),
  new THREE.MeshBasicMaterial({ color: 0x14532d, side: THREE.DoubleSide })
))
scene.add(green)

const blue = new THREE.Mesh(  // ✅ getElapsedTime()：角度 = time * speed（绝对时间法）
  new THREE.BoxGeometry(0.8, 0.8, 0.8),
  new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4 })
)
blue.position.set(2.4, 0.8, 0)
blue.add(new THREE.Mesh(
  new THREE.BoxGeometry(0.85, 0.85, 0.05),
  new THREE.MeshBasicMaterial({ color: 0x1e3a8a, side: THREE.DoubleSide })
))
scene.add(blue)

// 上下浮动的球：速度同样用 dt 缩放（floatAmp 控制幅度）
const floater = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.35, 0.12, 100, 16),    // 环面纽结：形状复杂，旋转最直观
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.3 })
)
floater.position.set(0, 2.2, 0)
scene.add(floater)

// 状态显示（渲染在画布里）
const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:8px;left:10px;font:12px monospace;color:#94a3b8;pointer-events:none;white-space:pre' // pre 保留换行；pointer-events 穿透不挡交互

// 模拟掉帧：每帧用 setTimeout 故意阻塞一段时间
let fakeLagMs = 0                                      // 每帧人为阻塞的毫秒数
let spinSpeed = 1        // 弧度/秒
let floatAmp = 0.5                                     // 浮动幅度

function applyParams() {                               // 参数机制：从注入的 PARAMS 同步局部变量
  if (typeof PARAMS !== 'undefined') {
    fakeLagMs = PARAMS.fakeLag ?? 0
    spinSpeed = PARAMS.spinSpeed ?? 1
    floatAmp = PARAMS.floatAmp ?? 0.5
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// dt 平滑值（用于显示）
let smoothDt = 1 / 60                                  // 指数滑动平均的初值 = 60fps 的帧间隔
let frameCount = 0                                     // 帧计数器（节流刷新文字用）

function animate() {
  requestAnimationFrame(animate)

  // 模拟卡顿：阻塞主线程（真实场景里可能是物理计算/加载/GC）
  // 忙等：性能上极差，但能精确制造"这一帧耗时 X ms"的效果
  if (fakeLagMs > 0) {
    const start = performance.now()
    while (performance.now() - start < fakeLagMs) { /* 忙等 */ }
  }

  const dt = Math.min(clock.getDelta(), 0.1) // 防止切后台回来 dt 巨大，clamp 到 100ms
  // ↑ getDelta 有副作用（推进内部计时），一帧只能调一次！
  //   Math.min(..., 0.1)：后台 10 秒回来 dt=10 会瞬移，clamp 是标准防御
  const elapsed = clock.elapsedTime          // getDelta() 顺带维护的累计时间
  smoothDt += (dt - smoothDt) * 0.05         // 指数滑动平均（低通滤波）：0.05 权重平滑掉单帧抖动
  frameCount++

  // ❌ 红球：固定步长，掉帧时明显变慢
  red.rotation.y += 0.0172 * spinSpeed                 // 隐含假设"一帧 16.7ms"：30fps 转速直接减半

  // ✅ 绿球：dt 缩放，任何帧率下每秒都是 spinSpeed 弧度
  green.rotation.y += spinSpeed * dt                   // 增量 = 速度 × 真实经过时间（s = v·t）

  // ✅ 蓝球：绝对时间，角度 = f(t)，与帧率彻底无关（还便于暂停/回放）
  blue.rotation.y = elapsed * spinSpeed                // 直接算出"现在应该是多少"，零累积误差

  // 浮动球：正弦位置动画，频率与幅度都基于真实时间
  // sin(elapsed·2π·0.5)：频率 0.5Hz 的标准正弦 → 绝对式（方法 B）写法
  floater.position.y = 2.2 + Math.sin(elapsed * 2 * Math.PI * 0.5) * floatAmp
  floater.rotation.x += 0.8 * dt                       // 自转同样用 dt 缩放
  floater.rotation.z += 0.5 * dt

  if (frameCount % 20 === 0) {                         // 每 20 帧刷新一次文字（每帧刷会疯狂跳变没法读）
    info.textContent =
      'fps(近似): ' + (1 / smoothDt).toFixed(0).padStart(3) + // fps ≈ 1 / 平滑帧间隔
      '  dt: ' + (smoothDt * 1000).toFixed(1) + 'ms' +        // 平均帧耗时（毫秒）
      '  模拟卡顿: ' + fakeLagMs + 'ms\\n' +
      '红(每帧固定+0.017) ❌  绿(dt缩放) ✅  蓝(绝对时间) ✅'
  }

  renderer.render(scene, camera)
}

function resize() {                                    // 正方形画布自适应（机制同前几节）
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)
document.body.appendChild(info)                        // 状态文字也挂到页面上（固定在左上角）
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

export const ch05: IChapter = {
  id: 'ch05',
  title: '第五章：动画与交互',
  description: 'requestAnimationFrame、轨道控制、射线拾取',
  icon: 'Play',
  sections: [
    {
      id: 'ch05-sec01',
      title: '5.1 动画与交互底层原理',
      chapterId: 'ch05',
      content: `## 一、概念直觉：动画到底是怎么回事

先建立一个直觉：**屏幕上的动画 = 一连串静止画面快速切换的错觉**。电影是每秒 24 张胶片，浏览器里的 3D 动画通常是每秒 60 张（60 fps）—— 意味着你的程序每 16.7 毫秒就要完成一次「更新状态 + 重新渲染」。

所以一个 Three.js 动画程序的结构永远是这个循环：

\`\`\`text
┌─────────────────────────────────────┐
│  requestAnimationFrame(animate)     │
│            ↓                        │
│  ① 更新：mesh.rotation.y += ...     │
│  ② 渲染：renderer.render(...)       │
│  ③ 浏览器绘制到屏幕 → 回到 ①        │
└─────────────────────────────────────┘
\`\`\`text

「交互」则是反过来的方向：用户输入（鼠标/键盘/滚轮）→ 改变场景状态（相机角度、物体位置、材质颜色）→ 下一帧渲染自然反映出来。**交互不直接"画"任何东西，它只是改数据**。

## 二、底层原理

### 2.1 requestAnimationFrame 的机制

为什么不用 \`setInterval(fn, 16)\`？三个关键理由：

1. **与浏览器绘制节拍同步**：rAF 的回调在浏览器下一次「重绘之前」执行，\`setInterval\` 的时机和绘制不同步，容易产生「撕裂」和丢帧。
2. **页面隐藏时自动暂停**：切到别的标签页，rAF 停止调用，省电省 CPU；\`setInterval\` 会在后台继续跑，回来时状态可能已经"飞了"。
3. **自动适配高刷屏**：120Hz 的屏幕上 rAF 每秒会被调用约 120 次，\`setInterval\` 永远是固定次数。

> 💡 **小贴士**：rAF 回调的第一个参数是高精度时间戳（毫秒）。规范做法是 \`requestAnimationFrame(t => ...)\`，用两次回调的时间差（delta time）来驱动运动 —— 5.5 节会专门展开。

先用一个最小的 rAF 骨架感受一下「更新 → 渲染 → 请求下一帧」这三步循环：

\`\`\`demo
ch05-demo-raf-min
\`\`\`

### 2.2 手写轨道控制：球坐标的秘密

OrbitControls 的本质，是把相机位置约束在一个**以 target 为中心的球面**上。球面上任何一个点只需要三个数描述：半径 r、水平角 θ（theta）、垂直角 φ（phi）—— 这就是**球坐标系**。

\`\`\`text
            y (phi=0)
            ↑
            ●  ← 相机在球面上
          / |
        /   | r·sin(phi)   ← 到 y 轴的"裙边半径"
      /     |
    ●───────┴────────→ z
   θ 从 z 轴量起，绕 y 转圈

x = r·sin(φ)·sin(θ)
y = r·cos(φ)         ← φ=0 在正上方，φ=π 在正下方
z = r·sin(φ)·cos(θ)
\`\`\`text

三种鼠标操作对应得非常干净：

- **左键拖拽** → θ += dx、φ += dy（相机沿球面滑动）
- **滚轮** → r 缩放（沿半径推近/拉远）
- **右键平移** → target 在屏幕平面内移动（球心平移，r/θ/φ 不变）

注意 demo 代码里这行：\`phi = Math.max(0.1, Math.min(Math.PI - 0.1, phi - dy * 0.01))\` —— 把 φ 夹在 (0.1, π-0.1)。如果不夹，φ 越过 0 或 π 时相机会"翻转"，θ 方向突然反向，手感极差（真实 OrbitControls 内部也做了同样限制）。

亲手拖一拖这个球坐标相机 —— 全部交互只是改 θ/φ/r 三个数：

\`\`\`demo
ch05-demo-orbit-sphere
\`\`\`

### 2.3 射线拾取：从屏幕像素到 3D 射线

「鼠标点中了哪个 3D 物体」看似神秘，其实是一次标准的坐标逆变换：

\`\`\`text
屏幕像素 (px, py)
   ↓  除以画布宽高，映射到 [-1, 1]（NDC 标准化设备坐标）
NDC (nx, ny)   ← y 要取反！屏幕 y 向下，NDC y 向上
   ↓  逆投影：乘投影矩阵的逆
相机空间中的一条射线（起点 0，方向 d）
   ↓  乘相机的世界矩阵（含位置和朝向）
世界空间射线：origin = camera.position, direction = d
\`\`\`text

然后拿这条射线与场景中每个物体的三角形做**射线-三角形相交测试**（Möller–Trumbore 算法：解一个小线性方程组，判断交点是否同时在三角形三条边内侧）。所有命中按距离排序，\`hits[0]\` 就是离相机最近的 —— 也就是用户"看到被点到"的那个。

Three.js 把整套流程封装成两行：

\`\`\`js
raycaster.setFromCamera(ndc, camera)          // 屏幕坐标 → 世界射线
const hits = raycaster.intersectObjects(list) // 射线 → 交点数组（按距离排序）
\`\`\`text

5.3 节会带你看 \`hits\` 里到底有什么、以及怎么可视化这条射线。

## 三、核心 API 速查

| API | 参数 | 说明 |
|-----|------|------|
| \`requestAnimationFrame(fn)\` | 回调函数 | 下一帧重绘前调用 fn；返回 id 可 \`cancelAnimationFrame\` |
| \`THREE.Raycaster\` | — | 射线投射器，\`origin\`（起点）+ \`direction\`（单位方向）|
| \`raycaster.setFromCamera(ndc, camera)\` | Vector2 + Camera | 由屏幕 NDC 坐标反推世界射线 |
| \`raycaster.intersectObjects(objs, recursive)\` | 物体数组，是否递归子级 | 返回交点数组：\`{ object, point, distance, face, uv }\` |
| \`camera.lookAt(target)\` | Vector3 | 让相机对准目标点（内部构建旋转矩阵）|
| \`OrbitControls\`（官方扩展）| camera + domElement | 生产环境直接用它，别重复造轮子 |

## 四、主演示代码逐段讲解

对照主演示里的 demo，把代码切成五块来看：

1. **轨道控制块**（\`isDragging / theta / phi / radius\`）：\`mousedown\` 记录起点，\`mousemove\` 里用位移增量改 θ/φ，\`wheel\` 改 r，最后统一调 \`updateCamera()\` 用球坐标公式重算相机位置 —— 这就是 OrbitControls 的最小内核。
2. **场景搭建块**：5 个不同几何体沿圆周分布（\`cos/sin\` 算位置），每个都把自己的"动画参数"存进 \`userData\`（基准高度、速度、相位差）—— **数据驱动动画**，比写 5 个 if 优雅得多。
3. **拾取块**：\`mousemove\` 里先算 NDC（注意 y 取负的注释），\`intersectObjects(objects)\` 拿命中列表，手动维护 \`hovered\` 状态：离开时把 \`emissive\` 归零，进入时设为暗黄 —— 悬停高亮就这几行。
4. **参数块**（\`applyParams\`）：演示了参数如何注入代码 —— 从全局 \`PARAMS\` 读值赋给局部变量，\`onParamChange\` 注册回调，参数一动就重新执行。
5. **主循环块**：\`t\` 累加时间，\`position.y = baseY + sin(t·speed + offset)·amp\` —— 五个物体用不同相位错开，形成波浪般的浮动。**注意这里位置是"绝对计算"而非"+= 累加"，天然不会累积误差。**

## 五、常见坑与排障

- **拾取永远不命中**：99% 是 NDC 的 y 没取负，或者忘了除以画布尺寸而是用了窗口尺寸（画布不铺满时两者不同）。demo 里用 \`getBoundingClientRect()\` 就是为了处理画布偏移。
- **拖拽时整个页面跟着滚动**：\`wheel\` 监听要加 \`{ passive: false }\` 才允许 \`preventDefault()\`。
- **改了 rotation 却没反应**：相机没有 \`lookAt(target)\`，或者改的是本地变量而不是 mesh 属性。
- **鼠标事件失效**：监听挂在了 \`window\` 上却想阻止画布外触发，或反过来 —— \`mouseup\` 挂 window（松手可能在画布外）、\`mousedown\` 挂 canvas，demo 里就是这么分工的。
- **悬停高亮"粘住"不消失**：只处理了"命中"分支，没处理"移出"分支 —— 状态机要成对维护（demo 中 \`hovered\` 的恢复逻辑）。

## 六、练习与实验

> 🎯 **练习 1**：把 \`updateCamera\` 里 \`phi\` 的限制从 \`0.1\` 改成 \`-0.5\`，拖到头顶越过极点，感受 θ 方向"反向"的诡异手感，理解极角限制的必要性。
>
> 🎯 **练习 2**：给拾取加"点击选中"：监听 \`click\`，命中时把物体 \`scale.setScalar(1.3)\`，再点一次还原。（5.3 节有完整答案。）
>
> 🎯 **练习 3**：把 \`animSpeed\` 参数拉到 0，观察 \`t\` 停止累加、所有动画冻结 —— 然后思考：为什么 \`rotation.y += 0.01 * animSpeed\` 在 30fps 的设备上会转得比 60fps 慢一半？带着这个问题进入 5.5 节。`,
      demoCode: ANIMATION_CODE,
      params: [
        { key: 'animSpeed', label: '动画速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'floatHeight', label: '浮动幅度', min: 0, max: 1.5, step: 0.05, default: 0.4, group: '动画' },
        { key: 'isAutoRotate', label: '自动旋转视角', min: 0, max: 1, step: 1, default: false, group: '相机' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch05-sec02',
      title: '5.2 Object3D 变换与矩阵',
      chapterId: 'ch05',
      content: `## 一、概念直觉：每个物体都随身带着一个矩阵

你在 Three.js 里写的 \`mesh.position.set(1, 0, 2)\`、\`mesh.rotation.y = 0.5\`、\`mesh.scale.setScalar(2)\`，从来不会直接进 GPU。它们的真正去向是：Three.js 每帧把这些"友好的人类单位"**编译成一个 4×4 矩阵**，顶点着色器里一行 \`gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0)\` 就把顶点变到屏幕上。

直觉版理解：

- \`position / rotation / scale\`（还有 \`quaternion\`）是**你写给人看的**，叫"分解变换"（decomposed transform）
- \`object.matrix\` 是**编译产物**，叫"局部矩阵"（相对父级）
- \`object.matrixWorld\` 是**最终产物**：局部矩阵一路乘到根，物体在世界里的最终姿态

\`\`\`text
父.matrixWorld      子.matrix          →  子.matrixWorld
(父在世界中的姿态) × (子在父中的姿态)    =  (子在世界中的姿态)
\`\`\`text

上方 demo 里的"旋转木马"就是最直观的实验：父节点旋转，子物体明明自己的 \`position\` 一个字没变，却跟着绕圈 —— 因为它的 \`matrixWorld\` 被父矩阵"传染"了。

先用最小的父子级联例子验证这一点：

\`\`\`demo
ch05-demo-parent-child
\`\`\`

## 二、底层原理

### 2.1 为什么是 4×4 而不是 3×3？

3×3 矩阵能表达旋转和缩放（线性变换），但**表达不了平移**。图形学的解法是加一个维度（齐次坐标）：把点 \`(x,y,z)\` 写成 \`(x,y,z,1)\`，平移就藏进第四列：

\`\`\`text
            [ R R R  Tx ]
point_out = [ R R R  Ty ] · point_in     R = 3×3 旋转缩放块
            [ R R R  Tz ]                T = 平移
            [ 0 0 0   1 ]
\`\`\`text

于是 **T（平移）、R（旋转）、S（缩放）三种变换统一成同一种运算：矩阵乘法**，任意复杂的层级变换只是不停地相乘而已。

### 2.2 matrix 的合成顺序：TRS

Three.js 每帧执行 \`object.updateMatrix()\`，等价于：

\`\`\`js
matrix = T · R · S      // 先缩放，再旋转，最后平移（作用于顶点时从右往左）
\`\`\`text

顺序不可交换！先转 45° 再沿 x 平移 3，和先平移 3 再转 45°，结果完全不同。矩阵乘法不满足交换律，这是 3D 变换无数"灵异现象"的根源。

### 2.3 updateMatrixWorld：脏标记与级联更新

场景是一棵树（scene 是根）。每帧渲染前，Three.js 从根往下执行：

\`\`\`text
伪代码：
updateMatrixWorld(force):
  if 自身的 position/rotation/scale 变过 或 force:
      self.updateMatrix()            // 重算 T·R·S → matrix
  if matrix 变了 或 父的 matrixWorld 变了:
      self.matrixWorld = 父.matrixWorld × self.matrix
  for child in children:
      child.updateMatrixWorld()
\`\`\`text

关键是**脏标记优化**：静止的物体不会重算矩阵，改动只沿被"污染"的子树传播。你在渲染**之外**的代码里（比如拾取回调、物理计算中）想读 \`matrixWorld\`，最好先手动 \`obj.updateMatrixWorld(true)\` —— 因为上一帧渲染时算的值可能已经过期。

### 2.4 欧拉角 vs 四元数

- \`rotation\`（Euler）：三个角度，直观、好写，但有两个痛点 —— ① 顺序相关（默认 \`XYZ\`，换顺序结果不同）；② **万向锁**：当中间轴转到 ±90° 时，第一、三轴的旋转平面重合，丢掉一个自由度。
- \`quaternion\`（Quaternion）：四个数 \`(x,y,z,w)\` 的四维单位向量，表达"绕轴 n 转 θ"：\`q = [n·sin(θ/2), cos(θ/2)]\`。可平滑插值（slerp）、无万向锁、级联旋转只是四元数相乘。

两者在 Three.js 里是**同一份数据的两个视图**：改 \`rotation\` 会自动同步 \`quaternion\`，反之亦然，不用手动同步。

> 💡 **小贴士**：连续旋转（比如陀螺仪、飞行器姿态）优先用四元数 —— demo 里绿色的球就是用 \`q.multiply(setFromAxisAngle(axis, Δangle))\` 每帧绕一根**倾斜固定轴**自转，如果用欧拉角 \`rotation.x += ...\` 三个轴交替累加，转几圈后轴向就"漂"了。

万向锁到底长什么样？看这个最小实验 —— 中间轴停在 90° 时，另外两轴转出了完全相同的运动：

\`\`\`demo
ch05-demo-gimbal
\`\`\`

## 三、核心 API 速查

| 属性 / 方法 | 类型 | 说明 |
|-------------|------|------|
| \`position\` | Vector3 | 局部平移（相对父级）|
| \`rotation\` | Euler | 局部欧拉角（弧度！默认 XYZ 顺序）|
| \`quaternion\` | Quaternion | 局部旋转的四元数视图，与 rotation 自动同步 |
| \`scale\` | Vector3 | 局部缩放 |
| \`updateMatrix()\` | — | 由 TRS 重算 \`matrix\` |
| \`updateMatrixWorld(force?)\` | — | 级联重算 \`matrixWorld\`（渲染前自动调用）|
| \`matrixAutoUpdate\` | boolean | 默认 true；设 false 可手动控制矩阵（性能优化用）|
| \`attach(child)\` | — | 把 child 移入本物体但**保持世界变换不变**（重新计算局部矩阵）|
| \`getWorldPosition(v)\` | — | 从 matrixWorld 提取世界坐标（内部会确保矩阵最新）|

## 四、主演示代码逐段讲解

1. **父子层级**：\`parent\`（Object3D，本身不可渲染的纯"骨架"节点）每帧 \`rotation.y += ...\`，三个子方块沿圆周分布。拖动"子物体缩放"参数，子物体变大，但绕圈的轨道不变 —— S 只写进自己的局部矩阵。
2. **四元数自转球**：\`qSpin.setFromAxisAngle(spinAxis, 0.03)\` 造出一个"绕倾斜轴转 0.03 弧度"的增量四元数，\`quatBall.quaternion.multiply(qSpin)\` 把增量**右乘**到当前姿态上（在物体自身坐标系里施加增量，轴向始终不漂）。外面套的线框壳是为了让球面旋转肉眼可见。
3. **矩阵直读**：每 2 秒调一次 \`updateMatrixWorld(true)\`，把四元数转回欧拉角和世界坐标打印到控制台 —— 你会看到世界 y 恒为 1.6（父级没动它），姿态角则复杂地翻滚。这就是"同一姿态、两种表示"。
4. **线框切换参数**：演示材质的 \`wireframe\` 开关如何与变换系统正交 —— 外观与变换互不干扰。

## 五、常见坑与排障

- **加了子物体后位置"错乱"**：\`add\` 之后子物体的 position 是**相对父级**的。想"带着当前世界位置投靠新父级"，用 \`newParent.attach(child)\` 而不是 \`newParent.add(child)\`。
- **读 matrixWorld 拿到旧值**：拾取/物理代码里在渲染前读，先 \`updateMatrixWorld(true)\`。
- **rotation 里的数字"看起来是角度"**：Three.js 全部用**弧度**，\`Math.PI / 4\` 才是 45°。
- **缩放为 0 后物体消失且拾取报错**：scale 为 0 时局部矩阵不可逆，射线求交的逆变换会出问题；缩放请保持非零。
- **旋转动画"越转越歪"**：欧拉角三轴同时 \`+=\` 的经典翻车，换四元数增量（见 demo 写法）。

## 六、练习与实验

> 🎯 **练习 1**：把 \`parent\` 的 \`rotation.y\` 改成 \`rotation.x\`，观察子物体绕水平轴翻转 —— 注意经过正下方时 \`GridHelper\` 穿模，理解"父级旋转带动整棵子树"。
>
> 🎯 **练习 2**：把 \`spinAxis\` 改成 \`(0, 1, 0)\`（正上方），对比倾斜轴版本，观察线框壳的旋转轨迹差异。
>
> 🎯 **练习 3**：在 \`animate\` 里加一行 \`parent.position.x = Math.sin(t) * 1.5\`，验证"祖父级平移同样级联到孙子辈"—— 这就是用层级矩阵搭机械臂/太阳系的原理。`,
      demoCode: TRANSFORM_MATRIX_CODE,
      params: [
        { key: 'parentSpeed', label: '父级转速', min: 0, max: 3, step: 0.1, default: 1, group: '层级' },
        { key: 'childScale', label: '子物体缩放', min: 0.3, max: 2, step: 0.05, default: 1, group: '层级' },
        { key: 'quatSpeed', label: '四元数自转速度', min: 0, max: 3, step: 0.1, default: 1, group: '四元数' },
        { key: 'isWireVisible', label: '显示线框', min: 0, max: 1, step: 1, default: false, group: '显示' },
      ],
      initialCamera: { position: [5, 4, 6], target: [0, 0.5, 0] },
      difficulty: 3,
      estimatedMinutes: 28,
    },
    {
      id: 'ch05-sec03',
      title: '5.3 Raycaster 射线拾取深入',
      chapterId: 'ch05',
      content: `## 一、概念直觉：往屏幕里"戳"一根无限长的针

拾取的直觉模型：把鼠标位置想象成从你的眼睛（相机）出发、穿过鼠标像素点、射向场景深处的一根**无限长的针**。针扎到了哪些物体的表面、第一个扎到的是谁 —— 这就是拾取的全部。

之所以需要一整节"深入"，是因为从"鼠标像素"到"世界射线"中间隔着三次坐标变换，任何一步出错都会让拾取**永远差一点或完全不命中**。上方 demo 把这根针和命中点直接画在了场景里：移动鼠标，青色射线 + 白色小钉 = 你正在"戳"的位置，所见即所得。

先看拾取的最小形态 —— 单个物体 + hover 高亮，核心只有事件回调里那几行：

\`\`\`demo
ch05-demo-ray-hover
\`\`\`

## 二、底层原理

### 2.1 三级坐标变换（正着看是渲染，反着看是拾取）

渲染时顶点走过的路：**局部 → 世界 → 相机 → 裁剪(NDC) → 屏幕像素**。拾取就是把屏幕像素沿原路"逆行"回去：

\`\`\`text
屏幕 (px, py)                    像素，原点左上，y 向下
   │ ① 减去画布偏移，除以画布宽高，×2-1 / ×-2+1
   ▼
NDC (nx, ny) ∈ [-1, 1]           方形坐标系，原点中心，y 向上
   │ ② 乘 projectionMatrixInverse（逆投影）
   ▼
相机空间方向 (x, y, -1)          透视相机永远朝 -z 看
   │ ③ 乘 matrixWorld 的旋转部分（不动原点，因为相机就是原点）
   ▼
世界空间射线 origin=camera.position, direction=d（归一化）
\`\`\`text

第 ① 步的两个细节是高频翻车点：

- **y 必须取反**：屏幕 y 向下增长，NDC y 向上增长，方向相反；
- **除的是画布尺寸不是窗口尺寸**：画布若不铺满窗口（demo 里就是居中的方形画布），用 \`innerWidth\` 会算出错误的 NDC。正确姿势是 \`renderer.domElement.getBoundingClientRect()\`。

### 2.2 射线-三角形相交：Möller–Trumbore 一瞥

世界射线有了，怎么判断它扎没扎中某个三角形？industry 标准是 Möller–Trumbore 算法，本质是解这个方程：

\`\`\`text
origin + t·d = (1-u-v)·V0 + u·V1 + v·V2

t：沿射线走了多远（t>0 且 t<far 才算命中）
u,v：重心坐标，需满足 u≥0, v≥0, u+v≤1（点在三角形内）
\`\`\`text

6 个未知数 6 个方程，用克拉默法则化成一个 3×3 行列式，约 20 次乘加就能判定一个三角形。一个 32 段的球有上千个三角形，Raycaster 会先做**包围球快速剔除**（射线连球都没碰到就跳过全部三角形），再逐三角形精测 —— 所以拾取几千个低模物体在 CPU 上也跑得动。

### 2.3 hits 数组里有什么

\`intersectObjects\` 返回的每个交点对象都值得认识：

| 字段 | 含义 | 典型用途 |
|------|------|---------|
| \`object\` | 被扎中的 mesh | 高亮 / 选中 / 换材质 |
| \`point\` | 世界坐标交点（Vector3）| 放置标记、生成特效 |
| \`distance\` | 相机到交点的距离 | 取最近的、做"射程"判定 |
| \`face\` | 命中的三角形（a/b/c 顶点索引 + 法线）| 命中面高亮、贴花 |
| \`uv\` | 交点在贴图上的坐标 | "点了贴图哪个位置"（3D 物体上的 UI）|

### 2.4 性能工程：分层拾取

场景有 10000 个物体时逐个测试太慢，标准做法是**不可见的东西不参与拾取**：维护一个专门的 \`pickables\` 数组（demo 就这么干的），只放"可交互"的物体；或用 \`raycaster.layers\` 配合物体的 \`layers\` 做位掩码分组。另外 \`recursive\` 参数决定是否深入子级 —— 精确控制它能少走很多弯路。

## 三、核心 API 速查

| API | 说明 |
|-----|------|
| \`new THREE.Raycaster()\` | near/far 默认 0/Infinity；可设置裁剪范围 |
| \`raycaster.setFromCamera(ndcVec2, camera)\` | 一步完成逆投影，得到 origin/direction |
| \`raycaster.set(origin, direction)\` | 手动指定射线（direction 必须归一化）|
| \`intersectObjects(objs, recursive=false)\` | 对象数组 → 按距离升序的交点数组 |
| \`raycaster.far / near\` | 距离裁剪，demo 用它做了"拾取范围"参数 |
| \`raycaster.layers\` | 与物体 layers 按位与，分组拾取 |

## 四、主演示代码逐段讲解

1. **updatePointer 函数**：完整的三步变换教学实现 —— \`getBoundingClientRect\` 拿画布真实区域 → 手算 NDC（重点看 y 的取负）→ \`setFromCamera\`。绝大多数场景你只需要这一段。
2. **hover 状态机**：维护 \`hovered\`，移出时复位 \`emissive\`，进入时点亮。注意"上一个物体"必须显式恢复，否则高亮会残留（5.1 节埋的坑在这里给了完整答案）。
3. **可视化射线与交点钉**：命中时把 \`hits[0].point\` 抄给白球钉，把 \`camera.position → point\` 两点写进 Line 的 BufferAttribute —— 直接把不可见的数学实体画出来，是调试拾取的杀手锏。
4. **点击选中**：\`pointerdown\` 里复用 \`updatePointer\`，命中则 \`scale\` 放大标记选中，再次点击取消 —— "选中"与"悬停"是两个独立状态，别混在一个变量里。
5. **far 参数实验**：把"拾取距离"参数拉小，远处物体射线依然画到它身上但不再命中 —— near/far 是在**距离维度上裁剪**拾取结果。

> 💡 **小贴士**：用 \`pointermove/pointerdown\` 而不是 \`mousemove/mousedown\`，触屏设备上鼠标事件不触发，pointer 事件统一了鼠标/触摸/笔。

## 五、常见坑与排障

- **永远拾取不到**：y 没取负；用窗口尺寸而非画布尺寸算 NDC；物体不在传入 \`intersectObjects\` 的数组里（\`scene.children\` 里混着灯光和辅助线时尤其注意）。
- **拾取到了但位置怪**：画布被 CSS 缩放过（\`getBoundingClientRect\` 给的是显示尺寸，与 drawing buffer 不一致时先除以显示尺寸得到 NDC，不要混用）。
- **只想拾取"看得见的"却被透明物体挡住**：透明物体也在求交。给它设 \`raycast = () => {}\`（对，可以直接覆盖掉方法）或移出 pickables。
- **Points/Line 拾取不灵**：它们有专门的阈值参数 \`raycaster.params.Points.threshold\`，默认很小，点小了根本扎不中。
- **拖拽相机和点击拾取互相干扰**：区分"点击"与"拖拽"—— 记录 \`pointerdown\` 位置，\`pointerup\` 时位移小于阈值（如 5px）才算点击。

## 六、练习与实验

> 🎯 **练习 1**：把 demo 中 \`ndc.y\` 的负号去掉，移动鼠标观察拾取点永远关于水平中线上下镜像 —— 亲手复现这个最经典的 bug，以后 3 秒定位。
>
> 🎯 **练习 2**：把"拾取距离"参数逐步调小，观察物体在多远处"失联"，对照画布顶部场景布局理解 far 的含义。
>
> 🎯 **练习 3**：进阶 —— 交点 \`uv\` 字段可以用来做"在 3D 物体表面贴标记"：命中时用 \`hits[0].uv\` 在一张 CanvasTexture 上画个小圆点再 \`needsUpdate = true\`，你就做出了 3D 白板。`,
      demoCode: RAYCASTER_DEEP_CODE,
      params: [
        { key: 'pickRange', label: '拾取距离 far', min: 2, max: 30, step: 0.5, default: 20, group: '拾取' },
        { key: 'isRayVisible', label: '显示射线', min: 0, max: 1, step: 1, default: true, group: '显示' },
      ],
      initialCamera: { position: [0, 3.2, 7], target: [0, 0.5, 0] },
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch05-sec04',
      title: '5.4 缓动函数与补间动画',
      chapterId: 'ch05',
      content: `## 一、概念直觉：匀速运动为什么"没有灵魂"

把一个方块从 A 匀速移到 B，人眼立刻识别出"这是机器"。真实世界的物体有惯性：起步要加速、停止要减速、落下会弹起、挂着的牌子会晃两下才停。**缓动函数（easing）就是给"进度百分比"重新分配快慢的数学手法** —— 一行函数，让动画从"机械"变"自然"。

上方 demo 是一个"缓动运动会"：6 条赛道用 6 种缓动函数跑同样的 100 米，背后还把每条函数的曲线画成了示波器波形。看一眼球的速度节奏，再对照曲线形状，缓动的直觉就建立了。

## 二、底层原理

### 2.1 补间（Tween）的通用公式

所有补间动画都收敛到一个公式：

\`\`\`text
p  = clamp(elapsed / duration, 0, 1)     // 线性进度：走了任务的百分之几
e  = ease(p)                              // 缓动进度：经曲线"重新分配"的百分比
value = from + (to - from) * e            // 按缓动进度插值
\`\`\`text

注意 \`ease\` 的定义域和值域通常都是 [0,1]，且保证 \`ease(0)=0, ease(1)=1\`（否则物体到不了终点；bounce/elastic 中途会超出 [0,1]，那是有意的"过冲"）。

把 In 和 Out 拆开单独看，两条赛道的对比最直观：

\`\`\`demo
ch05-demo-easing-inout
\`\`\`

\`\`\`text
线性:    e=p          ████████████████ 匀速
easeIn:  e=p²           ▁▁▁▂▂▃▅▇▇███ 慢起快收（蓄力感）
easeOut: e=1-(1-p)²     ███▇▅▃▂▂▁▁▁▁▁ 快起慢收（刹车感）
easeInOut               ▁▂▂▃▅▅▇▇▅▅▃▂▂▁ 两头慢中间快（电梯感）
easeOutBounce           ██▇▇█▆▆▅▃▃▂▂▁▁ 落地弹跳
easeOutElastic          █▇█▆█▇▅▆▅▆▅▅▅▅ 弹簧回稳
\`\`\`text

### 2.2 导数即速度：曲线形状 = 运动质感

\`ease(p)\` 对时间的导数就是瞬时速度。easeInQuad 是抛物线 \`p²\`，导数 \`2p\` 线性增长 —— 速度匀加速，所以"像在蓄力"。easeOutElastic 的导数正负交替 —— 物体反复超调又拉回，像弹簧衰减振荡。**读缓动曲线不用背公式，看斜率：平缓=慢，陡峭=快，正负交替=来回振荡。**

### 2.3 不只是位置

补间可以插值任何数值属性：颜色（RGB 各自分量和插值后再合成）、透明度、相机的 fov、粒子的 size、甚至 \`quaternion.slerp\`（旋转专用球面插值，避免欧拉角插值的怪路径）。通用套路完全一样 —— 把"属性"换成"from→to"再乘 \`e\`。

> 💡 **小贴士**：旋转插值别用 \`lerp\` 硬混欧拉角，用 \`Quaternion.slerp(qa, qb, e)\`，否则物体会沿诡异的路径翻滚。

## 三、常用缓动函数速查

| 函数 | 公式（Out 版） | 质感 | 典型用途 |
|------|----------------|------|---------|
| \`linear\` | p | 机械 | 进度条、数据可视化 |
| \`easeInQuad\` | p² | 蓄力 | 出发、发射、蓄力攻击 |
| \`easeOutQuad\` | 1-(1-p)² | 刹车 | 到达、菜单弹出 |
| \`easeInOutQuad\` | 分段抛物线 | 平稳 | 页面转场、相机移动 |
| \`easeOutBounce\` | 分段抛物线反弹 | 落地 | 掉落物、落地音效配合 |
| \`easeOutElastic\` | 2^(-10p)·sin(...)+1 | 弹簧 | 弹窗、Q 弹 UI、果冻效果 |

（Cubic/Quart/Quint 是把幂次换成 ³/⁴/⁵，势头更猛；Back 是先反向"蓄力"再冲过终点。）

## 四、主演示代码逐段讲解

1. **Ease 函数库**：六种缓动手写实现，每个只有一两行。重点看 \`easeOutBounce\` 的分段 —— 它用两三个衰减的抛物线拼出"落地-弹起-再落地"；\`easeOutElastic\` 里 \`Math.pow(2, -10 * t)\` 是指数衰减包络，\`sin\` 提供振荡。**这些函数纯数学、无状态，可以直接抄去任何项目。**
2. **补间引擎**（animate 里的四行）：\`local = (clockT + phase) % cycle\` 让每条赛道错相位出发；\`p = min(local/duration, 1)\` 归一化进度；\`eased = Ease[name](p)\`；\`ball.x = -3 + eased * 6\`。**任何补间库（GSAP/Tween.js）内核都是这四行。**
3. **曲线示波器**：初始化时对每个函数采样 41 个点，\`x∈[0,1]\` 映射为横坐标、\`ease(x)\` 映射为高度，用 \`Line + BufferGeometry.setFromPoints\` 画出曲线本体 —— 数学函数可视化本身就只要几行 Three.js。
4. **参数**：\`duration\`（单程时长）和 \`gap\`（回程间歇）两个参数。把 duration 拉到 0.4s，bounce 和 elastic 的差异被压缩得几乎看不见；拉到 3s，每种性格纤毫毕现 —— **缓动的质感需要足够的时长才能展开**。

## 五、常见坑与排障

- **物体停在半路**：\`ease\` 函数写错了边界（\`ease(1)\` 不等于 1），或 \`p\` 没 clamp 导致 duration 外的帧继续用脏值插值。
- **动画"跳变一下"才开始**：忘了 \`ease(0)=0\` 的约束（比如 elastic 没处理 t=0 特判）。
- **反向播放很怪**：倒放不该用 \`ease(1-e)\`（那是另一种函数），应该用 easeIn/easeOut 互换 —— 倒放的 easeOutQuad 才是"加速离开"。
- **补间期间用户又触发一次**：经典竞态 —— 新补间应从**当前值**出发（记录 \`from = value 当前值\`），否则物体会瞬移回旧起点再出发。库叫 "from-to 覆盖"，手写时记得用当前值做 from。
- **每帧 new 一个对象做插值**：\`Vector3.lerpVectors\` 复用目标向量，别每帧分配，GC 会让动画周期性卡顿。

## 六、练习与实验

> 🎯 **练习 1**：给 Ease 加一个 \`easeOutBack\`：\`1 + 2.7·(p-1)³ + 1.7·(p-1)²\`，加进数组看它"冲过终点再回弹"的过冲手感。
>
> 🎯 **练习 2**：把补间目标从 \`position.x\` 换成 \`scale\`（\`scale = 0.5 + eased * 1.5\`），体会"同一公式插不同属性"。
>
> 🎯 **练习 3**：把 \`ball.position.x\` 的插值改成对 \`material.color\` 做 RGB lerp（\`color.r = 0.2 + eased * 0.8\`...），你就理解了 UI 库里"颜色过渡动画"的原理。`,
      demoCode: EASING_TWEEN_CODE,
      params: [
        { key: 'duration', label: '单程时长(秒)', min: 0.3, max: 4, step: 0.1, default: 1.6, group: '补间' },
        { key: 'gap', label: '回程间歇(秒)', min: 0, max: 2, step: 0.1, default: 0.8, group: '补间' },
      ],
      initialCamera: { position: [0, 3.4, 8.5], target: [0, 1, 0] },
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch05-sec05',
      title: '5.5 THREE.Clock 与帧率无关动画',
      chapterId: 'ch05',
      content: `## 一、概念直觉：帧不是尺子，秒才是

\`mesh.rotation.y += 0.01\` 这行代码藏着一个隐含假设：**"每一帧都一样长"**。60fps 的设备上一帧 16.7ms，30fps 的设备上一帧 33ms —— 同样的 \`+= 0.01\`，30fps 的机器上物体转速直接减半。掉帧的瞬间动画还会"忽快忽慢"，像劣质播放器。

帧率无关（frame-rate independent）动画的核心思想只有一句话：**别用"帧"当单位，用"秒"当单位**。物体的角速度定义成"弧度/秒"，每帧的增量 = 速度 × 这一帧真实经过的秒数（delta time）。这就是物理里 \`s = v·t\` 最朴素的应用。

上方 demo 用三个方块做对照实验：红球用错误写法、绿球用 delta time、蓝球用绝对时间，你还可以用"模拟卡顿"参数亲手把主线程卡出半秒，看红球当场掉队。

先用最小对照感受一遍「固定步长 vs dt」的差异（点击画布开关模拟卡顿）：

\`\`\`demo
ch05-demo-dt-vs-fixed
\`\`\`

## 二、底层原理

### 2.1 delta time 与绝对时间两种流派

\`\`\`text
方法 A：增量式（dt）
  dt = clock.getDelta()          // 距上次调用过了几秒
  angle += speed * dt            // 速度 × 时间 = 增量
  适用：物理模拟、累加型状态（位置、能量）

方法 B：绝对式（elapsed）
  t = clock.elapsedTime          // 从启动到现在的总秒数
  angle = t * speed              // 角度 = f(t)，直接算出"现在应该是多少"
  适用：循环动画（sin 波动、轨道）、回放/暂停（t 可任意跳）
\`\`\`text

A 灵活但误差会累积（每帧浮点误差叠亿万帧）；B 零累积误差，还能"时间倒流"做回放，但要求状态能写成时间的**纯函数** \`state = f(t)\` —— 5.1 节的浮动动画就是这种写法。实践中混合使用：轨道用 B，物理积分用 A。

### 2.2 THREE.Clock 源码级理解

Clock 非常薄，核心就三个数：

\`\`\`text
伪代码：
getDelta():
  diff = now() - oldTime        // performance.now()，毫秒精度
  oldTime = now()
  elapsedTime += diff           // 顺带维护累计时间
  return diff / 1000            // 返回秒
\`\`\`text

要点：\`getDelta()\` 是**有副作用的** —— 每调用一次就把 oldTime 推进到当前。**一帧里只能调一次**，调两次第二次返回 0（时间被第一次"吃掉了"）。\`autoStart\` 保证首次调用前自动 \`start()\`；页面切后台 rAF 暂停期间时间仍在流逝，所以回来后第一帧的 dt 会巨大。

### 2.3 dt 炸弹与 clamp

切后台 10 秒回来，dt = 10。物理积分 \`pos += v * 10\` 会让物体瞬间穿越场景（tunneling），缓动动画直接跳到终点。标准防御是 **clamp**：

\`\`\`js
const dt = Math.min(clock.getDelta(), 0.1)   // 最多当作 100ms
\`\`\`text

demo 代码里就有这一行。更讲究的物理引擎会用**固定步长积分**（fixed timestep，把大 dt 切成多个 1/60 的小步逐个模拟），这里按下不表。

### 2.4 为什么不用 Date.now()

\`Date.now()\` 只有毫秒精度且系统时间可回拨（NTP 校时），动画会出现"时间倒流"。\`performance.now()\`（Clock 内部用的）从页面加载起单调递增，微秒级精度 —— 任何计时都应该用它。

## 三、核心 API 速查

| API | 返回 | 说明 |
|-----|------|------|
| \`new THREE.Clock(autoStart=true)\` | — | 创建时钟 |
| \`clock.getDelta()\` | 秒（float）| 距上次 getDelta 的时间；**每帧只调一次** |
| \`clock.elapsedTime\` | 秒 | 累计时间（getDelta 顺带更新，也可直接读）|
| \`clock.getElapsedTime()\` | 秒 | 返回累计时间（同样推进内部计时，与 getDelta 互斥使用）|
| \`clock.start() / stop()\` | — | 重置 / 暂停计时 |
| \`performance.now()\` | 毫秒 | 浏览器原生单调高精度时钟 |
| rAF 回调参数 \`t\` | 毫秒 | \`requestAnimationFrame(t => ...)\`，两帧 t 相减也可得 dt |

## 四、主演示代码逐段讲解

1. **三个对照球**：红球 \`rotation.y += 0.0172\`（0.0172 ≈ 2π/60/6，即假设 60fps 时约每秒转一圈）；绿球 \`+= spinSpeed * dt\`；蓝球 \`= elapsed * spinSpeed\`。不卡顿时三者同步 —— 把"模拟卡顿"拉到 20ms+，红球肉眼可见变慢，绿蓝纹丝不动。**这就是本章最重要的 30 秒实验。**
2. **模拟卡顿**：用 \`performance.now()\` 忙等阻塞主线程 —— 真实项目里"卡顿"来自物理计算、资源加载、GC，这里用忙等精确复现它，让你在任何设备上都能看到帧率差异的影响。
3. **dt clamp**：\`Math.min(clock.getDelta(), 0.1)\`，切到别的标签页几十秒再回来，物体不会瞬移。
4. **FPS 显示**：\`smoothDt += (dt - smoothDt) * 0.05\` 是指数滑动平均（低通滤波），平滑掉单帧抖动 —— 每帧直接显示 \`1/dt\` 会疯狂跳变没法读。这个小技巧也来自"时间平滑"思想。
5. **浮动球**：\`y = 2.2 + sin(elapsed * π) * amp\`，用绝对时间的正弦浮动（方法 B），频率精确 0.5Hz，与帧率彻底无关。

> 💡 **小贴士**：R3F 里你常用的 \`useFrame((state, delta) => ...)\`，那个 \`delta\` 就是 Clock 的 getDelta() —— 学完这节你就知道它的分量了。

## 五、常见坑与排障

- **一帧里调了两次 getDelta()**：第二次返回 0，动画速度变成一半。如果多处需要时间，调一次存到局部变量传递，或分别用 getDelta / getElapsedTime 分工。
- **动画在低配机/高分屏上变慢**：全篇检搜 \`+= 0.0x\` 固定步长写法，全部改成 \`* dt\`。
- **切后台回来物体飞出场景**：忘了 clamp dt（或物理步长没固定）。
- **时钟越走越不准**：用增量式累加自己维护时间，浮点误差 + 掉帧误差叠加；直接用 \`clock.elapsedTime\` 即可。
- **rAF 回调参数和 performance.now 混用出错**：两者基准可能不同（页面导航开始 vs 加载开始），求差必须同源。

## 六、练习与实验

> 🎯 **练习 1**：把"模拟卡顿"参数从 0 拉到 60ms（约等效 15fps），盯着三个球 10 秒，然后回答：红球慢了多少？绿蓝为什么完全同步？
>
> 🎯 **练习 2**：把红球也改成正确写法，但故意**去掉 dt 的 clamp**，切到别的标签页 30 秒再回来，观察红球"瞬移"（提示：需要在 iframe 外的完整页面里试）。
>
> 🎯 **练习 3**：给绿球加一个"暂停"按钮思路：设 \`paused\` 标志，暂停时不累加 rotation 但 Clock 继续走 —— 再想想为什么蓝球（绝对时间式）做暂停要用 \`elapsed - pausedDuration\` 补偿。两种流派在暂停需求上的差异值得体会。`,
      demoCode: CLOCK_DELTATIME_CODE,
      params: [
        { key: 'fakeLag', label: '模拟卡顿(ms)', min: 0, max: 60, step: 5, default: 0, group: '实验' },
        { key: 'spinSpeed', label: '转速(弧度/秒)', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'floatAmp', label: '浮动幅度', min: 0, max: 1.2, step: 0.05, default: 0.5, group: '动画' },
      ],
      initialCamera: { position: [0, 3, 8], target: [0, 1, 0] },
      difficulty: 2,
      estimatedMinutes: 22,
    },
  ],
}
