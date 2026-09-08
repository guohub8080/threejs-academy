import type { IChapter } from './types'

// ============================================================
// 2.1 场景、相机、渲染器（原 demoCode 原样搬运）
// ============================================================
const SCENE_CAMERA_CODE = `// ============================================================
// 总览：本示例演示 Three.js「三大件」——Scene / Camera / Renderer。
// 对应知识点（2.1 节）：
//   1. Scene 是舞台：所有 Mesh/Light/Helper 必须 add 进场景才可见
//   2. PerspectiveCamera 四参数（fov/aspect/near/far）决定视锥体
//   3. WebGLRenderer 负责把场景绘制到 canvas；setPixelRatio 告诉它
//      CSS 像素与物理像素的比例，保证高清屏不糊
//   4. PARAMS/applyParams/onParamChange 是演示工具的参数联动机制：
//      参数变化 -> onParamChange 回调 -> applyParams 读取 PARAMS 应用到场景
// ============================================================

// ---------- 1. Scene：创建场景（舞台），并设置背景色 ----------
const scene = new THREE.Scene()
// 背景色用深色，模拟代码编辑器/3D 画布的深色环境（与 UI 主题一致）
scene.background = new THREE.Color(0x0b0f1a)

// ---------- 2. Camera：透视相机 ----------
// 四参数含义：
//   fov=60    垂直视野角（度），60 接近人眼，画面自然不易畸变
//   aspect=1  宽高比 = 画布宽/高；本演示是正方形画布所以恒为 1
//   near=0.1  近裁面距离：比这更近的物体被裁掉；太小会引发深度精度问题
//   far=100   远裁面距离：比这更远的物体被裁掉；far/near 比值不宜过大
//             （否则 z-fighting），100/0.1=1000 是安全上限内的常用取值
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
// 相机放在 (3,2,5)：第一象限斜上方，距离约 6，能同时看到三个物体
// （Three.js 相机默认看向 -Z，摆到正 Z 侧即可拍到原点附近的物体）
camera.position.set(3, 2, 5)

// ---------- 3. Renderer：渲染器（放映机） ----------
// antialias:true 开启 MSAA 抗锯齿——必须在构造时指定，事后不可改
const renderer = new THREE.WebGLRenderer({ antialias: true })
// 像素比 = 物理像素 / CSS 像素。设为 devicePixelRatio 后：
// drawingBuffer 尺寸 = setSize 的 CSS 尺寸 × dpr，Retina 屏上不发虚
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 4. 往场景里添加物体（Mesh = 几何体 + 材质） ----------
// 立方体：1x1x1 的盒子
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  // MeshStandardMaterial 是 PBR 材质：
  //   metalness 金属度（0 塑料 / 1 金属）、roughness 粗糙度（0 镜面 / 1 哑光）
  new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.3, roughness: 0.5 })
)
// 注意：不 add 进 scene 的物体不会被渲染（还在“后台”）
scene.add(cube)

// 球体：半径 0.6，(32,32) 为经/纬分段数——越大越圆，顶点越多
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.6, 32, 32),
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.7, roughness: 0.2 })
)
// x=-1.8：摆在立方体左侧约 2 个单位，避免互相遮挡
sphere.position.set(-1.8, 0, 0)
scene.add(sphere)

// 环面结：主半径 0.5、管径 0.15，(64,16) 为分段——高金属度下反光更明显
const torus = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.5, 0.15, 64, 16),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.2 })
)
// x=1.8, y=0.3：右侧预览并略微抬高，突出金属高光效果
torus.position.set(1.8, 0.3, 0)
scene.add(torus)

// ---------- 5. 辅助对象：帮助建立空间感 ----------
// 网格辅助线 —— 参数：(尺寸, 分格数, 中心线色, 普通线色)
// 默认躺在 XZ 平面（地面），体现「Y 向上」的坐标约定
const grid = new THREE.GridHelper(10, 10, 0x334155, 0x1e293b)
scene.add(grid)

// 坐标轴 —— 参数为轴长；红=X 绿=Y 蓝=Z（Three.js 是右手系）
const axes = new THREE.AxesHelper(2)
scene.add(axes)

// ---------- 6. 光照：Standard 材质必须有光才可见 ----------
// 环境光 0.4：均匀照亮所有面，提供底亮度，避免暗面死黑
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
// 平行光 1.2：模拟太阳光，产生方向性明暗，制造立体感
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
// 光源位置决定照射方向（指向原点），(4,5,3) 从右上前方打光
dir.position.set(4, 5, 3)
scene.add(dir)

// ---------- 7. 可调参数（与主演示参数联动） ----------
// rotSpeed 旋转速度 / showGrid 是否显示辅助线 / fov 相机视野
let rotSpeed = 1
let showGrid = true
let fov = 55

// applyParams：把参数的最新值（全局 PARAMS 对象）应用到场景
// 机制：参数变化时宿主页会调用这里注册的回调，实现“改参数立刻生效”
function applyParams() {
  // ?? 表示「若 PARAMS 中没有该键则用默认值」，保证代码独立运行也不报错
  if (typeof PARAMS !== 'undefined') {
    rotSpeed = PARAMS.rotSpeed ?? 1
    showGrid = (PARAMS.isGridVisible ?? true) // 参数是 0~1 数值，转成布尔
    fov = PARAMS.fov ?? 55
    camera.fov = fov
    // 关键手势：修改 fov/aspect 等投影参数后必须手动更新投影矩阵，
    // 否则画面不变（新手最高频 bug）
    camera.updateProjectionMatrix()
    // visible=false 的物体直接跳过渲染，几乎零开销
    grid.visible = showGrid
    axes.visible = showGrid
  }
}
// 初始化时先应用一次，保证首帧就与参数默认值一致
applyParams()
// 向宿主页注册回调：之后每次参数变动都会重新执行 applyParams
if (typeof onParamChange === 'function') onParamChange(applyParams)

// ---------- 8. 渲染循环 ----------
// requestAnimationFrame 由浏览器按刷新率调度（通常 60fps），
// 在每帧回调里改一点状态再 render 一帧，就形成连续动画
function animate() {
  requestAnimationFrame(animate) // 请求下一帧，形成循环
  // 每帧累加一点旋转角；0.01 rad/帧 × 60fps ≈ 每秒转 0.6 弧度，视觉舒适
  cube.rotation.y += 0.01 * rotSpeed
  sphere.rotation.y -= 0.015 * rotSpeed // 负号 = 反向旋转，增加对比
  torus.rotation.x += 0.01 * rotSpeed
  torus.rotation.y += 0.01 * rotSpeed
  // render 只画「调用瞬间」的一帧：Scene 提供“画什么”，Camera 提供“从哪看”
  renderer.render(scene, camera)
}

// ---------- 9. 自适应：窗口变化时重设画布与相机 ----------
function resize() {
  // 取窗口短边 -40（留出页边距），保证正方形画布在任意窗口都完整显示
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  // setSize 设定画布 CSS 尺寸；内部会乘 pixelRatio 得到实际缓冲尺寸
  renderer.setSize(s, s)
  camera.aspect = 1 // 正方形画布宽高比为 1（真实项目应写 s/s 即 w/h）
  camera.updateProjectionMatrix() // aspect 变了，同样要手动更新矩阵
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
// 2.2 几何体与材质（原 demoCode 原样搬运）
// ============================================================
const GEOMETRY_MATERIAL_CODE = `// ============================================================
// 总览：本示例演示 Mesh = Geometry(形状) + Material(外观) 的正交分离。
// 对应知识点（2.2 节）：
//   1. 第一行：5 种几何体共用 1 个材质 —— 验证“几何体只管形状”
//   2. 第二行：1 个球体几何体配 5 种材质 —— 验证“材质只管外观”，
//      同时直观对比 Basic/Lambert/Phong/Standard/Normal 五种着色策略
//   3. 共享实例的意义：同一份顶点缓冲 / 材质在 GPU 中只存一份，省内存
// ============================================================

// ---------- 三大件（与 2.1 相同的套路） ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// fov=55 接近人眼；相机放 (0,2,8)——稍高、较远，能同时看清上下两排物体
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 2, 8)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 行 1：不同几何体，统一材质 ----------
// 只 new 一个材质实例：第一排 5 个 Mesh 共用它，GPU 中材质只占一份内存；
// 且改 mat.color 一处，5 个物体同时变色（可在编辑器里试试）
const mat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.5, roughness: 0.3 })
// 依次是：盒子 / 球 / 圆锥 / 圆柱 / 圆环
// 圆周分段 32/64：兼顾圆滑度与顶点数量（性能与画质的第一处权衡）
const shapes = [
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.SphereGeometry(0.6, 32, 32),
  new THREE.ConeGeometry(0.6, 1.2, 32), // 底半径 0.6、高 1.2
  new THREE.CylinderGeometry(0.5, 0.5, 1.2, 32), // 上=下半径 → 圆柱
  new THREE.TorusGeometry(0.6, 0.2, 16, 64), // 主半径 0.6、管径 0.2
]

shapes.forEach((geo, i) => {
  // 几何体 + 共享材质组合成 Mesh
  const mesh = new THREE.Mesh(geo, mat)
  // (i-2)*1.6：i=0..4 → x 偏移 -3.2..+3.2，沿 X 轴等距排开一行的常用技巧
  // y=1.5 放上半行
  mesh.position.set((i - 2) * 1.6, 1.5, 0)
  // userData 是 Object3D 自带的“用户数据袋”：给每个 mesh 存各自的转速，
  // 动画循环里统一读取，不必为每个物体写专门变量
  // 0.008 + i*0.002：越靠右转速越快，形成视觉节奏
  mesh.userData.spinY = 0.008 + i * 0.002
  scene.add(mesh)
})

// ---------- 行 2：同一几何体，不同材质 ----------
// 5 个球共用同一个 SphereGeometry 实例：顶点数据只上传 GPU 一次
// 分段升到 (48,48) 是因为这一行要特写材质差异，球面需要更平滑
const sphereGeo = new THREE.SphereGeometry(0.6, 48, 48)
const materials = [
  new THREE.MeshBasicMaterial({ color: 0xef4444 }),               // 不受光：颜色直出，画面“死平”
  new THREE.MeshLambertMaterial({ color: 0xef4444 }),            // 漫反射：只有环境光+漫反射，无高光
  new THREE.MeshPhongMaterial({ color: 0xef4444, shininess: 100 }), // 漫反+高光：shininess 越大高光越小越锐
  new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.6, roughness: 0.3 }), // PBR：物理光照，现代默认
  new THREE.MeshNormalMaterial(),  // 法线颜色：法线向量映射为 RGB，调试神器
]
materials.forEach((m, i) => {
  const mesh = new THREE.Mesh(sphereGeo, m)
  // 与第一行同样的等距排布技巧；y=-1.2 放下半行
  mesh.position.set((i - 2) * 1.6, -1.2, 0)
  scene.add(mesh)
})

// ---------- 光照：让 Lambert/Phong/Standard 之间的差异可见 ----------
// 注意 Basic 球不受任何光影响——这正是它的定义
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4) // 右上前方打光，让明暗面分布清晰
scene.add(dir)

// ---------- 渲染循环 ----------
function animate() {
  requestAnimationFrame(animate) // 请求下一帧
  // 遍历场景直接子节点，读取 userData 中存的各自转速统一驱动旋转
  // （比逐个写变量更通用——加新物体只需设置 userData.spinY）
  scene.children.forEach(child => {
    if (child.userData.spinY) child.rotation.y += child.userData.spinY
  })
  renderer.render(scene, camera) // 渲染当前帧
}

// ---------- 自适应（与 2.1 相同的套路） ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边-40 保证正方形完整
  renderer.setSize(s, s)
  camera.aspect = 1 // 正方形画布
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
// 2.3 场景图与父子变换
// ============================================================
const SCENE_GRAPH_CODE = `// ============================================================
// 总览：本示例演示「场景图（Scene Graph）与父子变换」——层级矩阵的威力。
// 对应知识点（2.3 节）：
//   1. Scene 内部是一棵树：Object3D 可互为父子，子节点变换相对父节点
//   2. “绕父节点公转” = 父节点是一个 Group 并旋转它，子物体偏离中心摆放
//   3. 世界矩阵 = 各层局部矩阵逐层相乘，渲染前 Three.js 自动递归更新
// 用迷你太阳系演示三层嵌套：太阳 → 轨道组 → 行星 → 卫星轨道 → 卫星
// ============================================================

// ---------- 三大件 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// fov=50 略窄于人眼，透视畸变小，适合观察轨道结构
// 相机 (4,3,6)：斜上方俯视角度，能同时看清轨道平面与倾角变化
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(4, 3, 6)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 辅助：地面网格 + 坐标轴，帮助定位各天体的相对位置
const grid = new THREE.GridHelper(12, 12, 0x334155, 0x1e293b) // 12 单位、12 格，比 2.1 大以容纳轨道
scene.add(grid)
const axes = new THREE.AxesHelper(2)
scene.add(axes)

// 场景光照
scene.add(new THREE.AmbientLight(0xffffff, 0.4)) // 底亮度
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(4, 6, 3) // 右上前方打光
scene.add(dir)

// ===== 构建层级：太阳系模型 =====
// 太阳（父节点）：emissive 自发光让暗面也有暖色，模拟发光天体
const sun = new THREE.Mesh(
  new THREE.SphereGeometry(0.9, 32, 32), // 半径 0.9，全场最大
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x7c2d12, roughness: 0.6 })
)
scene.add(sun)

// 行星轨道组：一个“空的变换容器”（Group 不产生 draw call，零成本）
// 旋转这个组，子物体（行星）就绕父节点原点公转——无需任何三角函数
const orbit1 = new THREE.Group()
orbit1.rotation.x = 0 // 轨道倾角可调（初始 0，由下方 tilt 参数控制）
scene.add(orbit1)

const planet1 = new THREE.Mesh(
  new THREE.SphereGeometry(0.35, 24, 24), // 行星比太阳小
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.4, roughness: 0.3 })
)
planet1.position.set(2.2, 0, 0) // 只需设置相对父节点（轨道组）的位置：偏离中心 2.2，旋转父组即成公转半径
orbit1.add(planet1) // 注意 add 到的是 orbit1 而不是 scene——挂进子树

// 行星 1 的卫星：孙节点，跟着行星一起公转 + 自转
// 再套一层 Group：卫星轨道的旋转独立于行星自转，互不干扰
const moonOrbit = new THREE.Group()
planet1.add(moonOrbit) // 挂在行星下 → 卫星世界位置 = 太阳系各层矩阵连乘
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 16, 16), // 卫星最小，分段也最低（省顶点）
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 }) // 高粗糙度 = 石头质感
)
moon.position.set(0.6, 0, 0) // 相对行星 0.6——是相对行星而非世界原点！
moonOrbit.add(moon)

// 第二颗行星：带倾斜的自转轴演示
const orbit2 = new THREE.Group()
scene.add(orbit2)
const planet2 = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.3, roughness: 0.5 })
)
planet2.position.set(-3.2, 0, 0) // 负 x：与行星 1 分居太阳两侧，视觉平衡
planet2.rotation.z = Math.PI / 6 // 自转轴倾斜 30°（子节点自己的旋转，不影响父节点）
orbit2.add(planet2)
// 给行星 2 加一圈环（子物体跟随行星变换）
// 环挂在 planet2 下 → 自动跟随行星公转 + 倾斜，无需额外代码
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(0.75, 0.04, 8, 48), // 主半径略大于行星半径 0.45
  new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.6, roughness: 0.3 })
)
ring.rotation.x = Math.PI / 2 // Torus 默认立在 XY 平面，旋转 90° 变成“躺着的环”
planet2.add(ring)

// 可调参数：轨道速度、自转速度、轨道倾角（参数联动）
let orbitSpeed = 1
let spinSpeed = 1
let tilt = 0

// applyParams：读取参数最新值并应用到场景（参数变化时由宿主页回调）
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    orbitSpeed = PARAMS.orbitSpeed ?? 1
    spinSpeed = PARAMS.spinSpeed ?? 1
    tilt = PARAMS.tilt ?? 0
    // 倾角直接旋转“轨道组”本身——一次改动影响整棵子树（行星、卫星、环全部跟随）
    orbit1.rotation.z = (tilt * Math.PI) / 180 // 度转弧度
    orbit2.rotation.z = -(tilt * Math.PI) / 180 / 2 // 行星 2 反向且减半，两轨道形成交叉对比
  }
}
applyParams() // 首帧先同步一次默认值
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---------- 渲染循环 ----------
function animate() {
  requestAnimationFrame(animate) // 请求下一帧
  // 只旋转“组”，所有子物体自动跟随 —— 这就是场景图的威力
  // 注意各速度差的层次感：公转慢（0.008）、卫星轨道快（0.03）
  orbit1.rotation.y += 0.008 * orbitSpeed
  orbit2.rotation.y -= 0.006 * orbitSpeed // 负号：两行星反向公转
  moonOrbit.rotation.y += 0.03 * orbitSpeed // 卫星绕行星转得最快（开普勒直觉）
  // 自转（子物体自身的 rotation，只影响自己及其子树，不影响父节点）
  sun.rotation.y += 0.003 * spinSpeed
  planet1.rotation.y += 0.02 * spinSpeed
  planet2.rotation.y += 0.015 * spinSpeed
  renderer.render(scene, camera)
}

// ---------- 自适应 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边-40 保持正方形完整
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
// 2.4 透视相机 vs 正交相机
// ============================================================
const CAMERA_TYPES_CODE = `// ============================================================
// 总览：本示例演示「透视相机 vs 正交相机」——同一场景的两种投影。
// 对应知识点（2.4 节）：
//   1. PerspectiveCamera：有透视除法（w 除法），近大远小
//   2. OrthographicCamera：无 w 除法，物体大小与距离无关
//   3. 两种相机的“缩放”方式完全不同：透视改 fov / 移动位置；
//      正交改可视长方体的 left/right/top/bottom 边界
//   4. 渲染时把相机作为参数传给 renderer.render —— 换相机即换画面
// ============================================================

// ---------- 场景与渲染器（本例重点在相机，故场景从简） ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 网格与坐标轴：网格线的透视收敛是区分两种投影最直观的线索
const grid = new THREE.GridHelper(20, 20, 0x334155, 0x1e293b) // 20 单位大网格，延伸感强
scene.add(grid)
scene.add(new THREE.AxesHelper(2))

scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(4, 6, 3)
scene.add(dir)

// ===== 场景：一排越来越远的立方体（透视大小的关键线索）=====
// 6 个完全等大的立方体沿 -Z 排开：
// 透视下越远越小；正交下全部一样大——一眼看出投影差异
const cubes = []
for (let i = 0; i < 6; i++) {
  const c = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      // 色相随 i 递减（0.55→0.25，从蓝到橙），距离越远颜色越暖，便于辨认
      color: new THREE.Color().setHSL(0.55 - i * 0.06, 0.6, 0.55),
      metalness: 0.3,
      roughness: 0.4,
    })
  )
  c.position.set(0, 0.5, -i * 2.5) // 沿 -Z 方向排开，间距 2.5；y=0.5 使立方体坐在网格上
  scene.add(c)
  cubes.push(c)
}
// 远处一面墙，正交相机下更能看出"没有透视收敛"
// （透视下墙近大远小边缘会“收拢”；正交下它就是一个纯粹的矩形）
const wall = new THREE.Mesh(
  new THREE.BoxGeometry(14, 5, 0.2), // 又宽又扁的薄板
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
)
wall.position.set(0, 2.5, -16) // 放在最后一颗立方体（z=-12.5）更远处，充当背景标尺
scene.add(wall)

// ===== 两台相机：同位置、同朝向，只差投影方式 =====
// 透视：fov=50, aspect=1, near=0.1, far=100（与 2.1 相同的取值理由）
const persp = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
// 正交：(-5,5,5,-5,0.1,100) 即 left/right/top/bottom/near/far
// 可视区域是长方体：宽 10 × 高 10 × 深 100，物体不随距离缩小
const ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
// 两台相机放在完全相同的位置并看向同一目标——排除视角干扰，
// 让画面的差异 100% 来自“投影方式”本身
function placeCameras() {
  persp.position.set(5, 4, 8) // 斜上方机位
  ortho.position.set(5, 4, 8)
  persp.lookAt(0, 1, -6) // 看向立方体队列的中段
  ortho.lookAt(0, 1, -6)
}
placeCameras()

// 参数（参数联动）：0=透视 1=正交；正交视野半径；透视 fov
let camMode = 0
let orthoSize = 5
let perspFov = 50

// applyParams：把参数值应用到两台相机的投影参数
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    camMode = PARAMS.isOrthographic ?? false
    orthoSize = PARAMS.orthoSize ?? 5
    perspFov = PARAMS.perspFov ?? 50
    // 透视的“变焦” = 改 fov：fov 越小越长焦（视野窄、物体显大）
    persp.fov = perspFov
    // 正交相机的"缩放"= 上下视野半径（left/right 随 aspect 推导）
    // orthoSize 越小可视长方体越小 → 物体显大（等价于“推近镜头”）
    const aspect = 1 // 正方形画布
    ortho.top = orthoSize
    ortho.bottom = -orthoSize
    ortho.left = -orthoSize * aspect
    ortho.right = orthoSize * aspect
    // 改完投影参数必须手动更新矩阵（两台都要，因为都在用）
    persp.updateProjectionMatrix()
    ortho.updateProjectionMatrix()
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---------- 渲染循环 ----------
function animate() {
  requestAnimationFrame(animate) // 请求下一帧
  // 让立方体轻微上下浮动，提供运动视差线索
  // （透视下远近物体的浮动幅度/相位差在屏幕上不同，正交下完全一样）
  const t = performance.now() * 0.001 // 毫秒转秒
  cubes.forEach((c, i) => {
    // 基准 0.5 + 正弦 ±0.15；i 作相位差，形成波浪接力
    c.position.y = 0.5 + Math.sin(t * 2 + i) * 0.15
  })
  // 同一场景、同一渲染器，只是换了相机 —— 投影方式决定画面
  // render 的第二个参数就是相机：这是 Three.js 相机与渲染器解耦的直接体现
  renderer.render(scene, camMode < 0.5 ? persp : ortho)
}

// ---------- 自适应：两台相机的状态都要同步 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  // 透视：更新 aspect
  persp.aspect = 1
  persp.updateProjectionMatrix()
  // 正交：按 orthoSize 重设四边界（left/right 随 aspect 推导，忘同步是常见坑）
  ortho.left = -orthoSize
  ortho.right = orthoSize
  ortho.top = orthoSize
  ortho.bottom = -orthoSize
  ortho.updateProjectionMatrix()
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
// 2.5 渲染器参数与像素比
// ============================================================
const RENDERER_PARAMS_CODE = `// ============================================================
// 总览：本示例演示「渲染器参数与像素比」——画质与性能的博弈。
// 对应知识点（2.5 节）：
//   1. 画布有两层尺寸：CSS 尺寸（setSize 设定）与像素尺寸
//      （= CSS 尺寸 × pixelRatio，即 drawingBuffer）
//   2. setPixelRatio 可随时修改（不像 antialias 只能构造时定），
//      参数实时改变它，直观感受清晰度与开销的变化
//   3. 像素量 ∝ dpr²：dpr 从 2 降到 1，片元着色量变 1/4——最便宜的性能旋钮
// ============================================================

// ---------- 三大件 ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// fov=45 略窄：主体是单个环面结，窄视野减少边缘畸变
// 相机 (0,0,4)：正对物体的正面机位，让锯齿出现在轮廓边缘便于观察
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0, 4)
// antialias:true —— MSAA 抗锯齿，注意它是 WebGL context 的创建参数，
// 构造之后无法再改；想事后开启只能重建渲染器或走后处理（FXAA 等）
const renderer = new THREE.WebGLRenderer({ antialias: true })
// 初始按设备像素比渲染（高清屏清晰）；稍后由参数动态覆盖，便于对比
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 场景内容：专为“暴露锯齿”设计 ----------
// 一个能清楚看出锯齿的物体：倾斜的高对比环面结 + 细线框球
// 高金属度(0.85) + 低粗糙度(0.25)：强反光边缘对比度高，锯齿最明显
// 分段 (128,24) 很高：曲线越细长，边缘锯齿越密集
const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.9, 0.28, 128, 24),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 })
)
scene.add(knot)

// 细网格球壳：抗锯齿效果的最灵敏"试纸"
// wireframe 细线 + 半透明(0.35)：低像素比下最先出现“颗粒感/闪烁”
const wireBall = new THREE.Mesh(
  new THREE.SphereGeometry(1.6, 24, 16), // 半径大于环面结，包在外侧
  new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.35 })
)
scene.add(wireBall)

scene.add(new THREE.AmbientLight(0xffffff, 0.35)) // 底亮度略低，突出高光
const dir = new THREE.DirectionalLight(0xffffff, 1.4) // 主光略强，强化明暗对比
dir.position.set(3, 4, 5)
scene.add(dir)

// 参数（参数联动）：像素比、旋转速度
let pixelRatio = 1 // 记录当前已应用的像素比，避免每帧重复调用 setPixelRatio
let rotSpeed = 1

// applyParams：读取参数值；重点是实时改变像素比
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    rotSpeed = PARAMS.rotSpeed ?? 1
    const pr = PARAMS.pixelRatio ?? 1
    // 只有值真正变化才调用 setPixelRatio——它会引起缓冲重建，
    // 每帧无脑调用会白白浪费性能（幂等保护）
    if (pr !== pixelRatio) {
      pixelRatio = pr
      renderer.setPixelRatio(pr) // 核心体验点：实时改变像素比
      // 内部效果：drawingBuffer = CSS 尺寸 × pr；pr 越大越清晰、开销越大
    }
  }
}
applyParams() // 首帧同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---------- 渲染循环 ----------
function animate() {
  requestAnimationFrame(animate) // 请求下一帧
  // 双轴旋转让环面结不断变换姿态——锯齿在不同角度的边缘上轮流出现
  knot.rotation.y += 0.01 * rotSpeed
  knot.rotation.x += 0.004 * rotSpeed // x 轴慢一些，主要绕 y 转
  wireBall.rotation.y -= 0.003 * rotSpeed // 线框球反向慢转，作为参照
  renderer.render(scene, camera)
}

// ---------- 自适应 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 正方形画布
  renderer.setSize(s, s) // setSize 定 CSS 尺寸；内部自动乘当前 pixelRatio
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
// 2.6 窗口自适应与视口管理
// ============================================================
const VIEWPORT_CODE = `// ============================================================
// 总览：本示例演示「窗口自适应与视口管理」——单画布多视口分屏。
// 对应知识点（2.6 节）：
//   1. resize 的完整清单：setSize / setPixelRatio / 各相机 aspect 更新
//   2. 多视口核心 API：setViewport（NDC→屏幕的映射区域）
//      + setScissor/setScissorTest（裁剪矩形，防止视口互相污染）
//   3. 同一 scene + 三个 camera，一次 animate 里多次 render——
//      每次渲染前切换 viewport/scissor，即可实现“3D 编辑器”式分屏
// ============================================================

// ---------- 三大件（这个 camera 只是占位，实际渲染用下方三个机位） ----------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 场景内容：主物体 + 网格 + 坐标轴 ----------
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.4, 1.4), // 略大的立方体，三个视角都容易看清
  new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.4, roughness: 0.35 })
)
scene.add(cube)
const grid = new THREE.GridHelper(10, 10, 0x334155, 0x1e293b)
scene.add(grid)
const axes = new THREE.AxesHelper(1.5)
scene.add(axes)
scene.add(new THREE.AmbientLight(0xffffff, 0.4))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 5, 4)
scene.add(dir)

// ===== 多机位：三台相机共享同一个 scene =====
// 主相机：透视，环绕视角（距离可由参数控制）
const mainCam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
mainCam.position.set(3, 2.5, 4.5) // 初始机位，稍后被 camDist 参数覆盖
mainCam.lookAt(0, 0.5, 0) // 看向立方体中心附近

// 俯视相机：从正上方往下看
const topCam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
topCam.position.set(0, 6, 0.001) // 俯视（避免与 lookAt 方向平行导致 up 向量退化）
// ↑ 关键技巧：若 z 严格为 0，视线方向 (0,-1,0) 与默认 up (0,1,0) 平行，
//   lookAt 矩阵退化（画面翻转发抖）；给 z 一个 0.001 的微偏移即可规避
topCam.lookAt(0, 0, 0)

// 侧视相机：正交投影（无透视畸变，适合观察精确比例/轮廓）
// 可视范围：宽 4 × 高 4 × 深 20，near=0.1 覆盖相机到场景的距离
const sideCam = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 20)
sideCam.position.set(-6, 0.8, 0) // 从左侧看
sideCam.lookAt(0, 0.5, 0)

// 参数（参数联动）：分割模式 0=单视口 1=多视口；主相机距离
let split = 1
let camDist = 5.5

// applyParams：把参数值应用到主相机机位
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    split = PARAMS.isSplitView ?? true
    camDist = PARAMS.camDist ?? 5.5
    // 距离 d 按固定比例 (0.6, 0.5, 0.85) 分配到三个轴：
    // 归一化方向 × 距离 → 拉远/推近时视角角度不变，只改变远近
    const d = camDist
    mainCam.position.set(d * 0.6, d * 0.5, d * 0.85)
    mainCam.lookAt(0, 0.5, 0) // 移动后重新看向目标，保持构图
  }
}
applyParams() // 首帧同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---------- 分视口渲染的核心封装 ----------
// 参数：用哪台相机 + 画布上的矩形区域（left/top/width/height）
function renderView(cam, left, top, width, height) {
  // 核心：setViewport/setScissor 指定"这次 render 只画到画布的哪一块"
  renderer.setViewport(left, top, width, height) // NDC(-1..1) 到该矩形的映射
  renderer.setScissor(left, top, width, height) // 裁剪矩形：矩形外片元直接丢弃
  renderer.setScissorTest(true) // 开启裁剪测试——防止本次绘制污染相邻视口
  // 每个视口宽高比不同，相机 aspect 必须按各自矩形更新，
  // 否则分屏画面被拉伸（分屏最高频 bug）
  cam.aspect = width / height
  cam.updateProjectionMatrix()
  renderer.render(scene, cam) // 只画在该矩形内
}

// ---------- 渲染循环 ----------
function animate() {
  requestAnimationFrame(animate) // 请求下一帧
  cube.rotation.y += 0.008 // 缓慢双轴旋转，让三个视角都有内容可看
  cube.rotation.x += 0.003
  // 注意：视口坐标以"左下角为原点"，单位是 CSS 像素（renderer 内部乘 pixelRatio）
  // domElement.width 是物理像素（= CSS 尺寸 × pixelRatio），必须除回
  // pixelRatio 才是布局像素——多视口计算中最容易踩的坑
  const w = renderer.domElement.width / renderer.getPixelRatio()
  const h = renderer.domElement.height / renderer.getPixelRatio()
  if (split < 0.5) {
    renderView(mainCam, 0, 0, w, h) // 单视口铺满
  } else {
    // 三分屏：左 70% 主视角；右侧预览上下各半，分别给俯视/侧视
    // y 轴向上（左下原点）：topCam 在右上（y=h*0.5），sideCam 在右下（y=0）
    renderView(mainCam, 0, 0, w * 0.7, h)             // 左：主透视视角
    renderView(topCam, w * 0.7, h * 0.5, w * 0.3, h * 0.5) // 右上：俯视
    renderView(sideCam, w * 0.7, 0, w * 0.3, h * 0.5)      // 右下：侧视
  }
}

// ---------- 自适应：一次更新画布与所有相关相机状态 ----------
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 正方形画布
  renderer.setSize(s, s) // CSS + 缓冲尺寸一起更新
  camera.aspect = 1
  camera.updateProjectionMatrix()
  // 注意：三个机位的 aspect 在 renderView 里按各自视口每帧更新，
  // 所以这里无需重复处理（正交边界同理）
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

export const ch02: IChapter = {
  id: 'ch02',
  title: '第二章：Three.js 核心',
  description: 'Scene、Camera、Renderer 三大件',
  icon: 'Box',
  sections: [
    {
      id: 'ch02-sec01',
      title: '2.1 场景、相机、渲染器',
      chapterId: 'ch02',
      content: `## 概念直觉：舞台、摄像机、放映机

第一次打开 Three.js 项目，你总会看到同样的三行代码：\`new THREE.Scene()\`、\`new THREE.PerspectiveCamera()\`、\`new THREE.WebGLRenderer()\`。这不是模板迷信，而是整个渲染流程的三个不可压缩的角色。用一个剧场类比：

- **Scene（场景）** 是舞台——所有演员（Mesh）、灯光（Light）、道具（Helper）都要被"搬上舞台"（\`scene.add()\`）才存在。没加进 scene 的物体就像还在后台的演员，观众完全看不见。
- **Camera（相机）** 是摄像机——它决定了"从哪个角度、用什么镜头"观察舞台。相机本身不在画面里（默认情况下），但它的一举一动（位置、朝向、焦距）直接决定观众看到什么。
- **Renderer（渲染器）** 是放映机——它读取舞台布置和摄像机画面，把结果实际绘制到一块 \`<canvas>\` 上。没有 render 这一步，一切都只是内存里的数据结构。

这个类比还有一个推论：**三者是解耦的**。同一个 Scene 可以配不同 Camera（正面机位、俯视机位）；同一个 Camera 可以拍摄不同 Scene；Renderer 则不关心内容，只负责"画"。理解这种解耦，后面学多视口、分屏渲染就会非常自然。

先做一个 10 秒小实验，验证"没上台的演员看不见"——下面演示里有两个球，但只有一个被 \`scene.add()\` 了：

\`\`\`demo
ch02-demo-sceneadd
\`\`\`

### 一次 render() 背后发生了什么

回忆第一章的渲染管线。调用 \`renderer.render(scene, camera)\` 时，Three.js 大致做了：

\`\`\`text
scene（树形结构）
   ↓ 遍历场景图，收集可见物体（视锥剔除）
   ↓ 把每个 Mesh 的 geometry/material 数据上传 GPU（有缓存）
camera（投影矩阵 + 视图矩阵）
   ↓ 合成 modelViewMatrix / normalMatrix 等Uniform
WebGL 管线
   ↓ 顶点着色 → 图元装配 → 光栅化 → 片元着色 → 测试混合
canvas（帧缓冲）
\`\`\`text

也就是说：**Scene 提供"画什么"，Camera 提供"从哪看"，Renderer 负责"怎么画"**。三大件的名字就是管线的三个问题的答案。

## 底层原理剖析

### 坐标系：右手系

Three.js 使用**右手直角坐标系**：伸出右手，四指从 X（红，向右）弯向 Y（绿，向上），拇指指向 Z（蓝，**朝向你、朝屏幕外**）。这一点和很多建模软件（Z 朝里）不同，务必记住：**相机默认放在原点、看向 -Z**，所以物体一般摆在 Z 为负或相机移到正 Z 处。

主演示里的 \`AxesHelper\`（红绿蓝三根轴）和 \`GridHelper\`（地面网格）就是帮你建立空间感觉的"尺子"。注意 GridHelper 默认躺在 XZ 平面（地面），这正是"Y 向上"约定的体现。

### 相机矩阵：位置、朝向、投影

相机最终输出两个矩阵：

- **视图矩阵（viewMatrix）**：把世界坐标变换到"相机坐标系"——本质是相机自身世界矩阵的**逆**。相机也是一种 Object3D，有 position/rotation，但渲染时取其逆矩阵。
- **投影矩阵（projectionMatrix）**：把相机坐标系下的点压到裁剪空间（\`x/y ∈ [-1,1]\`），由 fov/aspect/near/far（透视）或 left/right/top/bottom（正交）推导。

GPU 里最终用的 \`gl_Position = projectionMatrix × viewMatrix × modelMatrix × vec4(position,1)\`——第一章手写着色器时你已经见过这三个 uniform。Three.js 的 Camera 类只是帮你把这些矩阵的生成封装了。

### 视锥体：相机的可见范围

透视相机的可见区域是一个**平截头四棱锥（frustum）**：

\`\`\`text
        相机 ▽ (fov 张角)
        /|\\
       / | \\        far 远裁面
      /  |  \\  ──── 远处被裁掉
     /   |   \\
    / near \\   ──── 近处被裁掉
   +--------+
\`\`\`text

near 与 far 之间的物体才可能被渲染。渲染前 Three.js 还会用这个视锥做**剔除（culling）**——完整在视锥外的物体直接跳过绘制，这是重要的性能优化。

fov 是视锥最重要的参数。下面这个极简演示只动 fov（相机位置纹丝不动），修改参数值感受"广角拉远、长焦推近"——顺便试试把 \`updateProjectionMatrix()\` 注释掉会发生什么：

\`\`\`demo
ch02-demo-fov
\`\`\`

## API 逐参数详解

### new THREE.PerspectiveCamera(fov, aspect, near, far)

| 参数 | 类型 | 含义 | 实践建议 |
|---|---|---|---|
| fov | number | 垂直视野角（度）。越大越"广角"，边缘畸变越明显 | 人眼约 50°，游戏常用 60~75 |
| aspect | number | 宽高比 = 画布宽/高。不匹配会导致画面拉伸 | resize 时同步更新 |
| near | number | 近裁面距离。必须 > 0 | 常取 0.1；太大反而穿模 |
| far | number | 远裁面距离 | 别无脑 99999，见下方"深度精度"坑 |

### 常用相机方法

| 方法/属性 | 作用 |
|---|---|
| \`camera.lookAt(x,y,z)\` | 让相机朝向某点（内部用 up 向量计算朝向） |
| \`camera.position.set()\` | 移动相机（相机也是 Object3D） |
| \`camera.updateProjectionMatrix()\` | 修改 fov/aspect 等后**必须手动调用**，否则投影矩阵不更新 |

### WebGLRenderer 常用项

| 调用 | 作用 |
|---|---|
| \`new THREE.WebGLRenderer({ antialias: true })\` | 创建渲染器并开启 MSAA 抗锯齿 |
| \`renderer.setSize(w, h)\` | 设置画布 CSS 尺寸（同时更新 drawingBuffer） |
| \`renderer.setPixelRatio(dpr)\` | 按 devicePixelRatio 放大实际像素，高清屏不糊 |
| \`renderer.render(scene, camera)\` | 渲染一帧。注意：**只渲染调用瞬间的一帧** |

## 代码逐段讲解（对照主演示）

- **第 2~5 行**：创建三大件。注意相机初始位置 \`(3,2,5)\`——放在第一象限斜上方，能同时看到立方体、球、环面结三个物体。
- **GridHelper(10, 10, 主色, 次色)**：尺寸 10、分割 10 格的地面网格，两个颜色分别给中心线和普通线。
- **\`scene.add(物体)\`**：每个 Mesh 都要 add 才可见；Helper 也是场景成员，一样受 add/remove 管理。
- **applyParams()**：参数改 fov 后调用 \`camera.fov = ...\` 紧跟 \`camera.updateProjectionMatrix()\`——这是本章最重要的一对手势：**改投影参数必须手动更新矩阵**。
- **animate 循环**：每帧改一点 rotation，再 render 一帧。requestAnimationFrame 由浏览器按刷新率调度（通常 60fps，高刷屏更高）。

## 常见坑与排障

1. **画面全黑**：九成是以下之一——物体没 \`scene.add\`；相机在物体内部或背对物体；没有任何光源却用了受光材质（MeshStandardMaterial）。先用 MeshBasicMaterial 排除光照问题。
2. **改了 fov/aspect 画面不变**：忘记 \`updateProjectionMatrix()\`。这是新手最高频 bug。
3. **物体被"切掉一块"**：near 裁面太远，或物体超出 far。把 far 临时设为极大值排查。
4. **z-fighting（深度冲突闪烁）**：far/near 比值过大导致深度缓冲精度不足。保持 far/near 在 1000 以内为佳，必要时把 near 调大。
5. **resize 后画面拉伸**：aspect 没有跟随画布尺寸更新。本演示固定正方形画布所以 aspect 恒为 1，真实项目要写成 \`camera.aspect = width / height\`。

## 练习与实验

- 🎯 **练习 1**：把 \`camera.position.set(3, 2, 5)\` 改成 \`(0, 0, 5)\`、\`(0, 5, 0)\`，观察三个物体在画面中的位置变化，体会"相机移动 = 反向移动世界"。
- 🎯 **练习 2**：把 fov 参数拉到 20（长焦）和 100（广角），注意物体大小的变化——fov 越大物体越小、透视畸变越强。试着先猜再验证。
- 🎯 **练习 3**：给 \`camera.position.set(3,2,5)\` 后加一行 \`camera.lookAt(0,0,0)\`，再改成 \`lookAt(torus.position)\`，理解 lookAt 的作用。
- 💡 **小贴士**：开发期永远保留 AxesHelper + GridHelper，等你空间感建立起来、场景变复杂后再移除。它们几乎零开销，却是定位"物体到底去哪了"的利器。`,
      demoCode: SCENE_CAMERA_CODE,
      params: [
        { key: 'fov', label: '相机视野(FOV)', min: 20, max: 100, step: 2, default: 55, group: '相机' },
        { key: 'rotSpeed', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'isGridVisible', label: '显示网格/坐标轴', min: 0, max: 1, step: 1, default: true, group: '辅助' },
      ],
      difficulty: 1,
      estimatedMinutes: 20,
    },
    {
      id: 'ch02-sec02',
      title: '2.2 几何体与材质',
      chapterId: 'ch02',
      content: `## 概念直觉：形状 × 外观 = 可见物体

一个 Mesh 能被看见，靠的是两份完全正交的数据：

- **Geometry（几何体）**：形状——顶点在哪、面怎么连、法线朝哪、UV 怎么贴。纯数学结构，不含任何"看起来如何"的信息。
- **Material（材质）**：外观——什么颜色、反不反光、透不透明、贴什么图。纯光学属性，不含任何"形状"信息。

\`new THREE.Mesh(geometry, material)\` 把两者组合起来，就像雕塑：几何体是泥塑的形体，材质是表面的釉彩。这个分离带来强大的复用能力——主演示正是两个方向的交叉实验：

- **第一行**：5 种不同几何体 × 同 1 个材质——验证"几何体只管形状"；
- **第二行**：同 1 个球体几何体 × 5 种材质——验证"材质只管外观"。

注意第二行 5 个球共用**同一个 SphereGeometry 实例**。GPU 里顶点数据只上传一次，这是重要的省内存技巧；同理第一行也可以共用材质。

## 底层原理剖析

### Geometry 的本质：三块缓冲区

回忆第一章手写的三角形——你直接往 buffer 里塞顶点。Three.js 的 BoxGeometry/SphereGeometry 等内置几何体，本质就是**帮你生成这些 buffer 的工厂函数**：

\`\`\`text
BufferGeometry
 ├── position 属性 (XYZ × N 个顶点)
 ├── normal   属性 (法线，光照计算用)
 ├── uv       属性 (贴图坐标 0~1)
 └── index    (哪些顶点连成三角形，省空间)
\`\`\`text

比如 \`SphereGeometry(0.6, 32, 32)\` 的两个 32 分别是"经度分段数、纬度分段数"——分段越多，球越圆，但顶点越多、越费性能。把它改成 \`(0.6, 8, 6)\` 你会看到一个明显的"多面球"。**所有内置几何体的圆滑程度都是参数化的**，这是性能与画质的第一处权衡点。

不用背数字，亲手拖一下就有感觉——下面这颗"法线着色"的球会随分段数实时重建（法线球顺便帮你预习 \`MeshNormalMaterial\` 这个调试神器）：

\`\`\`demo
ch02-demo-segments
\`\`\`

### 材质的本质：不同的着色策略

材质最终都会被编译成 WebGL 着色器程序。区别在于各材质使用的光照模型复杂度：

\`\`\`text
片元颜色 = ?
Basic   : 颜色本身（EMISSIVE 直出，跳过光照）
Lambert : 环境光 + 漫反射(max(dot(N,L),0))
Phong   : Lambert + 镜面高光(pow(dot(N,H), shininess))
Standard: PBR —— 用金属度/粗糙度做基于物理的能量守恒光照
Normal  : 把法线向量直接映射为 RGB 颜色（调试神器）
\`\`\`text

从上到下：越接近真实物理，消耗的 uniform 和计算越多。右侧预览第二行从左到右正好是这个进化顺序——注意 Basic 球是"死平"的红（完全不受那盏平行光影响），而 Standard 球有柔和的明暗过渡和金属反光。

### 为什么 MeshNormalMaterial 是彩色的？

它把法线向量 \`(x,y,z) ∈ [-1,1]\` 映射为 \`(r,g,b) ∈ [0,1]\`：朝上 (+Y) 的部分偏绿、朝右 (+X) 偏红、朝向你 (+Z) 偏蓝。转动主演示的法线球，观察"色块 = 朝向"。这是排查几何体法线错误（黑面、光照异常）的标配工具。

## API 逐参数详解

### 常用内置几何体构造函数

| 几何体 | 构造参数 | 说明 |
|---|---|---|
| \`BoxGeometry(w,h,d)\` | 宽、高、深 | 可加分段 \`(w,h,d, 2,2,2)\` 变细分配 |
| \`SphereGeometry(r, 纬向分段, 经向分段)\` | 半径、32、32 | 分段低于 16 会明显起棱 |
| \`ConeGeometry(r, h, 分段)\` | 底半径、高、圆周分段 | 底面朝 -Y |
| \`CylinderGeometry(上r, 下r, h, 分段)\` | 半径可不同 → 圆台 | 上=下 时是圆柱 |
| \`TorusGeometry(r, 管, 径向分, 管分)\` | 主半径、管粗细 | 躺在 XY 平面，需旋转落地 |
| \`TorusKnotGeometry(r, 管, 分段)\` | 环形结 | 参数复杂，常直接用默认 |

### 五大材质对比

| 材质 | 光照 | 高光 | 关键参数 | 适用场景 |
|---|---|---|---|---|
| MeshBasicMaterial | ❌ 无 | ❌ | color, wireframe | UI 元素、贴图自发光、调试 |
| MeshLambertMaterial | 漫反射 | ❌ 弱 | color | 性能敏感、哑光物体 |
| MeshPhongMaterial | 漫反射 | ✅ 经典 | shininess（高光锐度） | 塑料、玻璃的廉价方案 |
| MeshStandardMaterial | PBR | ✅ 物理 | metalness, roughness | **现代默认选择** |
| MeshNormalMaterial | 法线着色 | — | flatShading | 调试法线/形状 |

### MeshStandardMaterial 核心参数

| 参数 | 范围 | 效果 |
|---|---|---|
| metalness | 0~1 | 0 = 塑料/绝缘体，1 = 金属（颜色变"反射色"） |
| roughness | 0~1 | 0 = 镜面（高光小而锐），1 = 完全哑光（高光大而糊） |
| color | 十六进制 | 基础 albedo 色 |
| flatShading | bool | 按面着色，低多边形风格 |

metalness 与 roughness 是 PBR 的"两旋钮"，光看表格不够直观——下面一颗球配一盏强光，只动这两个参数，盯着高光看：

\`\`\`demo
ch02-demo-pbr
\`\`\`

## 代码逐段讲解（对照主演示）

- **\`const mat = new THREE.MeshStandardMaterial(...)\`**：一个材质实例被 5 个 Mesh 共用——改一个 \`mat.color\`，第一排 5 个物体同时变色，可自行验证。
- **\`shapes.forEach((geo, i) => ...)\`**：用 \`(i - 2) * 1.6\` 把 5 个物体沿 X 轴等距排开（i=0..4 → 偏移 -2..2），这是排布演示物体的常用小技巧。
- **\`mesh.userData.spinY\`**：Object3D 自带的用户数据袋。animate 循环里统一读取，避免为每个 mesh 写专门变量。
- **\`new THREE.TorusGeometry(0.6, 0.2, 16, 64)\`**：注意 Torus 默认立在 XY 平面（像一面镜子立着），演示里它是"躺着转"的效果来自各向同性旋转，若要落地可加 \`mesh.rotation.x = Math.PI/2\`。
- **光照**：环境光 0.4 提供底亮度，平行光 1.2 制造立体感。把 AmbientLight 临时删掉，Lambert/Phong/Standard 球的暗面会全黑——Basic 球纹丝不动。

## 常见坑与排障

1. **改材质参数没反应**：material 大多数属性可以直接改（\`mat.color.set(0xff0000)\`），但换贴图、改 transparent 等需要 \`mat.needsUpdate = true\` 触发重编译。
2. **物体是黑色/全白**：受光材质（Lambert 及以上）没有光源就是黑；Basic 材质 color 设白色 + 无贴图就是一块纯白。
3. **多个物体共享材质导致"联动变色"**：这是特性不是 bug——想独立就 new 多个材质实例。
4. **几何体分段给太低**：球 \`(<16, <12)\` 会起棱；太高（\`256,256\`）顶点暴涨。演示场景 32~64 足够。
5. **忘记 dispose**：频繁创建 geometry/material（如每帧 new）会泄漏 GPU 内存。长期运行的页面，替换物体时要 \`geometry.dispose(); material.dispose()\`。

## 练习与实验

- 🎯 **练习 1**：把第一行的 \`BoxGeometry(1,1,1)\` 改成 \`TorusKnotGeometry(0.5, 0.15, 64, 16)\`，体会"参数换了、材质照常工作"。
- 🎯 **练习 2**：把第二行的 Phong 球 \`shininess\` 从 100 改成 5，观察高光从"小亮点"变"大片糊光"。
- 🎯 **练习 3**：给共享材质 \`mat\` 加 \`wireframe: true\`，一次让第一排全部变线框——验证共享实例的联动特性。
- 🎯 **练习 4**：把 \`SphereGeometry(0.6, 32, 32)\` 改成 \`(0.6, 8, 6)\`，亲眼看看"分段数 = 圆滑度"。
- 💡 **小贴士**：不确定该选哪种材质时，默认 MeshStandardMaterial——它是最接近真实物理的，且和后期接入 HDR 环境贴图无缝衔接。性能吃紧再降级到 Lambert。`,
      demoCode: GEOMETRY_MATERIAL_CODE,
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch02-sec03',
      title: '2.3 场景图与父子变换',
      chapterId: 'ch02',
      content: `## 概念直觉：物体不是孤立的，而是"挂在"彼此身上

到目前为止我们都用 \`scene.add(mesh)\` 把物体直接挂在场景根节点下。但 Three.js 的 Scene 内部其实是一棵**树（场景图 / Scene Graph）**：任何 Object3D（Mesh、Group、Light、Camera…）都可以作为父节点，其它 Object3D 挂在它下面成为子节点。

最直观的心智模型是**太阳系**：月球不绕太阳转，也不绕地球"绝对空间"转——它挂在地球这个父节点下，跟着地球一起绕太阳。主演示就是一个迷你太阳系：太阳 → 行星 → 卫星三层嵌套，你只需要旋转中间的"轨道组"，卫星就自动走出复杂而正确的轨迹。

\`\`\`text
scene
 ├── sun（自转）
 ├── orbit1（Group：绕 Y 轴公转）
 │    └── planet1（自转）
 │         └── moonOrbit（绕 Y 快速旋转）
 │              └── moon
 └── orbit2（反向公转）
      └── planet2（自转轴倾斜）
           └── ring（环，跟随行星）
\`\`\`text

## 底层原理剖析：矩阵的层级组合

第一章我们说过，物体的世界变换 = 模型矩阵（modelMatrix）。在场景图里，这个矩阵是**逐层相乘**得到的：

\`\`\`text
moon.worldMatrix = scene.matrixWorld × orbit1.matrix
                 × planet1.matrix × moonOrbit.matrix
                 × moon.matrix(自身)
\`\`\`text

Three.js 在每次渲染前会从根节点递归**向下更新**每个节点的 matrixWorld（这就是渲染循环里你没有手写、却一直在发生的事）。因此：

- **移动父节点 = 同时移动整棵子树**（局部坐标不变的子物体整体平移/旋转/缩放）；
- **子节点的 position/rotation 是"相对父节点"的局部值**——moon 的 \`(0.6,0,0)\` 是相对 planet1，而不是相对世界原点。

一个关键推论：**"绕父节点公转"就是"父节点是一个 Group 并旋转它，子物体偏离中心摆放"**。演示中 planet1 放在 \`(2.2,0,0)\`，旋转 orbit1 这个组，planet1 就绕原点转圈——你不需要写任何三角函数。

先把太阳系简化到极致，看清这个机制的最小形态——一个旋转的 Group 带着一个偏心子立方体"公转"，旁边还有一个不在组里的立方体做对照：

\`\`\`demo
ch02-demo-parent-child
\`\`\`

### 局部坐标 vs 世界坐标

- \`mesh.position\` —— 局部坐标（相对父节点）
- \`mesh.getWorldPosition(new THREE.Vector3())\` —— 世界坐标（层层矩阵作用后的结果）
- \`scene.attach(obj)\` vs \`parent.add(obj)\` —— attach 会在换父时**保持世界变换不变**（内部补偿矩阵），add 则直接"带着局部坐标搬家"。做"把物体从 A 组摘出来放到场景里但位置不动"时必用 attach。

## API 速查

| API | 作用 |
|---|---|
| \`new THREE.Group()\` | 空的变换容器，纯粹为了"带一群孩子移动" |
| \`parent.add(child)\` | 挂载子节点（child 从原父节点移除） |
| \`parent.remove(child)\` | 移除 |
| \`obj.children\` | 子节点数组（只读语义，勿直接改） |
| \`obj.getWorldPosition(v)\` | 取世界坐标 |
| \`obj.attach(child)\` | 换父且保持世界变换 |
| \`scene.traverse(cb)\` | 深度遍历整棵子树（批量操作神器） |

## 常见坑

1. **子物体"莫名其妙跟着动"**：它是别人 child。检查 \`scene.traverse(o => console.log(o))\` 或打印 children。
2. **scale 会遗传**：父节点 scale 2、子节点 scale 2 → 世界 scale 4；且非均匀缩放会让子物体的旋转/法线出现剪切变形，父链上慎用非均匀 scale。
3. **每个 Mesh 都该有独立 position**：两个 child 都 position \`(0,0,0)\` 会叠在父节点原点，"看不见的物体"十有八九是坐标叠加问题。
4. **换父后跳变**：用 \`add\` 换父会保留局部坐标导致世界位置突变，要保位置用 \`attach\`。

## 练习与实验

- 🎯 拖动"轨道倾角"参数，观察两颗行星轨道同时倾斜——一次改动影响整棵子树。
- 🎯 把 \`moon.position.set(0.6, 0, 0)\` 改成 \`(0.6, 0.3, 0)\`，看看月球轨迹变成什么样（倾斜的圆锥面）。
- 🎯 新增第三层：给 moon 也加一个 child（小球 \`(0.2,0,0)\`），实现"卫星的卫星"。
- 💡 **小贴士**：Group 是零成本抽象——它不产生 draw call，只持有一个矩阵。大胆用 Group 组织层级，是 Three.js 工程化的第一步。`,
      demoCode: SCENE_GRAPH_CODE,
      params: [
        { key: 'orbitSpeed', label: '公转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'spinSpeed', label: '自转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'tilt', label: '轨道倾角(°)', min: -40, max: 40, step: 5, default: 0, group: '轨道' },
      ],
      difficulty: 2,
      estimatedMinutes: 18,
    },
    {
      id: 'ch02-sec04',
      title: '2.4 透视相机 vs 正交相机',
      chapterId: 'ch02',
      content: `## 概念直觉：镜头决定空间感

Three.js 的相机按投影方式分两大家族：

- **PerspectiveCamera（透视）**：近大远小，平行线在远处汇聚于一点——和人眼、普通相机一致。适合一切"沉浸式"场景。
- **OrthographicCamera（正交）**：物体大小与距离无关，只有角度有关——像工程三视图、像素风游戏（《纪念碑谷》）、CAD 软件。适合"图解式"表达。

主演示用**同一个场景**在两种投影间切换：一排沿 Z 轴排开、大小完全相同的立方体。透视模式下远处的方块明显更小；切到正交模式，所有方块在屏幕上**一样大**——这就是两种投影最本质的区别。

## 底层原理剖析

透视投影用透视除法（w 除法）实现"越远压缩越狠"；正交投影则是一个简单的等比缩放 + 平移，**没有 w 除法**：

\`\`\`text
透视: clip = P_persp × view × pos   (w 分量 = -z，除以 w → 近大远小)
正交: clip = P_ortho × view × pos   (w 恒为 1     → 大小与 z 无关)
\`\`\`text

\`\`\`text
透视相机视锥：              正交相机视域：
   \\      far  /             ┌──────┐ far
    \\    /█   /               │ ████ │
     \\  /█   /                │ ████ │  ← 长方体，不收敛
      \\/____/                 │ ████ │
        near                  └──────┘ near
\`\`\`text

**正交相机没有"离得近看得大"这回事**——它的可视区域是一个长方体（left/right/top/bottom/near/far）。也因此：正交相机"拉远镜头"不是改 position.z，而是**缩小可视长方体**（演示里的"正交视野"参数改的就是这个）。

"移动不改变大小"这句话值得亲眼验证一次。下面这个极简演示里，相机会一直沿视线方向前后游走——盯住立方体轮廓：透视相机会因此近大远小，正交相机纹丝不动。缩放则交给 \`camera.zoom\` 参数：

\`\`\`demo
ch02-demo-ortho-zoom
\`\`\`

### 参数对照

| | PerspectiveCamera | OrthographicCamera |
|---|---|---|
| 构造参数 | fov, aspect, near, far | left, right, top, bottom, near, far |
| 缩放方式 | 改 fov 或移动相机位置 | 改 left/right/top/bottom（或用 \`camera.zoom\`） |
| 远近感 | 有 | 无 |
| 典型用途 | 游戏、可视化、VR | UI/HUD、2.5D、CAD、分镜 |

\`camera.zoom\` 对两种相机都有效（便捷的整体缩放系数），修改后同样要 \`updateProjectionMatrix()\`。

## 常见坑

1. **正交物体"消失"**：OrthographicCamera 的 left/right 常按 aspect 推导，resize 时忘了同步（本演示在 resize 里重设了四边界）。
2. **拿 fov 类比正交缩放**：正交没有 fov，拉远请缩 top/bottom 或调 \`zoom\`。
3. **俯视时相机抖动/翻转**：相机正好位于目标正上方且 up=(0,1,0) 时 lookAt 退化，给 z 一点偏移即可（演示 topCam 用 \`(0,6,0.001)\`）。
4. **两种相机混用忘记切回**：多相机渲染（分屏）时务必每次 render 传对相机。

## 练习与实验

- 🎯 来回切换相机模式，盯着最远的第 6 个立方体：透视下它最小，正交下和第 1 个一样大。
- 🎯 透视模式下把 FOV 滑到 20（长焦，接近正交的观感），再切正交对比——小 fov 透视是正交的"近似"。
- 🎯 把 \`camMode\` 判断反过来（\`camMode < 0.5 ? ortho : persp\`）验证你理解了渲染调用处。
- 💡 **小贴士**：想拍"等距 isometric"风格（纪念碑谷），配方 = OrthographicCamera + 相机放在对角线方向（如 \`(1,1,1)\` 归一化后乘距离）。`,
      demoCode: CAMERA_TYPES_CODE,
      params: [
        { key: 'isOrthographic', label: '正交相机', min: 0, max: 1, step: 1, default: false, group: '相机' },
        { key: 'orthoSize', label: '正交视野半径', min: 2, max: 10, step: 0.5, default: 5, group: '正交' },
        { key: 'perspFov', label: '透视FOV', min: 20, max: 90, step: 5, default: 50, group: '透视' },
      ],
      difficulty: 2,
      estimatedMinutes: 15,
    },
    {
      id: 'ch02-sec05',
      title: '2.5 渲染器参数与像素比',
      chapterId: 'ch02',
      content: `## 概念直觉：画布其实是"两层尺寸"

初学者最常见的困惑：为什么高清屏（Retina）上 Three.js 画面发虚？因为画布有两层尺寸：

- **CSS 尺寸**：画布在页面上占多大（\`renderer.setSize(w,h)\` 设定）；
- **像素尺寸（drawingBuffer）**：实际有多少物理像素 = CSS 尺寸 × **pixelRatio**。

浏览器把 1 个 CSS 像素"当作" 1 个物理像素渲染时，Retina 屏（dpr=2）就有 2×2 的物理像素被同一个颜色填充——于是糊。\`renderer.setPixelRatio(window.devicePixelRatio)\` 让每个物理像素真正参与渲染，画面立刻锐利。

\`\`\`text
CSS 尺寸 300×300, pixelRatio=1  →  缓冲 300×300（Retina 屏上糊）
CSS 尺寸 300×300, pixelRatio=2  →  缓冲 600×600（清晰，但像素量 ×4）
\`\`\`text

两层尺寸的关系，用最小场景亲手验证一遍——画布左上角会实时打印 CSS 尺寸、缓冲尺寸与当前 ratio，三个数字对得清清楚楚：

\`\`\`demo
ch02-demo-pixelratio
\`\`\`

主演示把 pixelRatio 做成了参数：调到 0.5 再调回 2，盯着青色线框球的细线看——它是最灵敏的"抗锯齿试纸"。

## 渲染器常用参数

| 参数/调用 | 说明 |
|---|---|
| \`antialias: true\` | 构造时开启 MSAA 抗锯齿（几何边缘平滑）。**构造后不可改** |
| \`alpha: true\` | 画布透明，可露出页面背景 |
| \`renderer.setPixelRatio(dpr)\` | 像素比。物理像素 = CSS 尺寸 × dpr。可以随时改（演示验证） |
| \`renderer.setSize(w,h,updateStyle)\` | 第三参默认 true 会同步改 CSS；false 只改缓冲 |
| \`renderer.outputColorSpace\` | 输出色彩空间，r152+ 默认 SRGBColorSpace |
| \`renderer.toneMapping\` | 色调映射（NoToneMapping / ACESFilmicToneMapping...），做 PBR 时常用 |

### 性能权衡

像素比是**最便宜的性能旋钮之一**：缓冲像素数 ∝ dpr²。dpr 从 2 降到 1，片元着色量直接变成 1/4。移动端高负荷场景惯用 \`Math.min(devicePixelRatio, 2)\` 封顶。

### 抗锯齿说明

MSAA 只对**几何边缘**锯齿有效，对纹理/高光内部的闪烁（shimmer）无效，那需要 mipmap/各向异性过滤或后处理 AA（FXAA/SMAA）。antialias 必须在构造时决定；想后开只能换渲染器或走后处理。

## 常见坑

1. **画面糊**：忘了 setPixelRatio，或 setSize 传了 CSS 尺寸却被 CSS 再缩放。
2. **改 antialias 没反应**：它是 WebGL context 的创建参数，改了要重建渲染器。
3. **dpr 无脑跟设备**：3x 屏按 3 渲染极耗性能，封顶 2 通常不可辨。
4. **颜色偏白/偏灰**：r150+ 默认色彩管理开启，若手动渲染到纹理或混用旧代码，注意 outputColorSpace 与纹理的 colorSpace 设置。

## 练习与实验

- 🎯 把像素比滑到 0.5，观察线框球边缘"颗粒化"；调回 2 对比锐利度。
- 🎯 在代码里把 \`pixelRatio\` 初值改为 \`window.devicePixelRatio\`，看看你这台设备的实际 dpr。
- 🎯 尝试 \`renderer.setSize(s/2, s/2)\`（不完整恢复），体会 CSS 尺寸与缓冲尺寸的差别。
- 💡 **小贴士**：性能调优的顺序通常是——先降 pixelRatio，再降几何分段，最后才优化着色器。第一项最省事、收益最大。`,
      demoCode: RENDERER_PARAMS_CODE,
      params: [
        { key: 'pixelRatio', label: '像素比(pixelRatio)', min: 0.5, max: 3, step: 0.25, default: 1, group: '渲染' },
        { key: 'rotSpeed', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
      ],
      difficulty: 2,
      estimatedMinutes: 15,
    },
    {
      id: 'ch02-sec06',
      title: '2.6 窗口自适应与视口管理',
      chapterId: 'ch02',
      content: `## 概念直觉：一个画布，多个"取景框"

前几节的 resize 都很简单：画布变了 → \`renderer.setSize\` + \`camera.aspect\` 更新。本节解决两件事：

1. **窗口自适应的标准范式**——任何尺寸变化（窗口缩放、移动端旋转）都正确响应；
2. **视口（Viewport）管理**——一块画布切成几块，每块用不同相机渲染，实现"主视图 + 俯视图 + 侧视图"的分屏监视器效果（3D 编辑器的标配）。

主演示切换"分割模式"即可看到：左侧 70% 是可环绕的主透视视图，右侧预览上下分别是俯视图与正交侧视图——**同一 scene、三个 camera、一次 animate 里三次 render**。

## 底层原理：viewport 与 scissor

WebGL 的帧缓冲有一对"绘制矩形"状态：

- \`gl.viewport(x,y,w,h)\`：本次绘制的坐标映射范围（NDC → 屏幕像素的映射区域）；
- \`scissor test\`：开启后，矩形外的片元直接丢弃——防止新视口的绘制污染相邻视口的画面。

Three.js 对应封装为：

\`\`\`js
renderer.setViewport(x, y, w, h)  // 设置映射区域
renderer.setScissor(x, y, w, h)   // 设置裁剪矩形
renderer.setScissorTest(true)     // 开启裁剪
renderer.render(scene, camA)      // 只画在这块区域
\`\`\`text

**坐标系注意**：viewport 原点在画布**左下角**（WebGL 传统），y 向上——和 DOM 的左上角相反。右侧预览"侧视图放右下"是 y=0，"俯视图放右上"是 y=h/2。

分视口渲染流程：

\`\`\`text
清屏(自动或手动 clear)
for each (camera, rect):
    setViewport(rect) + setScissor(rect)
    camera.aspect = rect.w / rect.h
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
\`\`\`text

每个视口用不同相机时，aspect 必须按各自矩形更新，否则分屏里画面被拉伸。

在跳到上方三分屏主演示之前，先看这个"最小双视口"——一块画布左右各半，左透视右正交，setViewport / setScissor / setScissorTest 三个 API 一次看全：

\`\`\`demo
ch02-demo-viewport-split
\`\`\`

### resize 的完整清单

| 步骤 | 代码 | 为什么 |
|---|---|---|
| 1 | \`renderer.setSize(w, h)\` | 画布 CSS + 缓冲尺寸 |
| 2 | \`renderer.setPixelRatio(dpr)\` | dpr 变化（拖去另一屏）时更新 |
| 3 | \`camera.aspect = w/h\` + updateProjectionMatrix | 每个参与渲染的相机都要 |
| 4 | 自定义相机参数（正交边界等） | 正交 left/right 按 aspect 推导时 |

第 3 步是最容易漏的。下面是一个"bug 复现器"：球和环天生圆滚滚，一旦 aspect 与画布比例不一致，拉伸立刻露馅——关掉"同步 aspect"开关，就是把常见 bug 本尊搬到你眼前：

\`\`\`demo
ch02-demo-aspect-stretch
\`\`\`

## 常见坑

1. **多视口互相覆盖/拖影**：忘记 \`setScissorTest(true)\` 或 scissor 矩形没跟 viewport 同步。
2. **视口位置上下颠倒**：y 坐标以左下为原点，按 DOM 直觉写就会上下颠倒。
3. **分屏画面拉伸**：各视口的相机 aspect 没按各自矩形宽高更新。
4. **移动端 rotate 后空白**：resize 里漏了 setPixelRatio/正交边界更新；本演示的 resize 每次都重设全部相关状态，照抄即可。
5. **用 CSS 拉伸 canvas 代替 setSize**：CSS 缩放画布会糊且坐标系错位，永远用 setSize。

## 练习与实验

- 🎯 切换分割模式参数，对比单视口与三分屏；观察同一帧中立方体的三个视角。
- 🎯 把主视口从 70% 改成 50%（\`w*0.5\`），三个视口比例随你调整。
- 🎯 把 topCam 也换成 OrthographicCamera，做成"三视图"编辑器布局。
- 🎯 拖动"主相机距离"参数，验证参数化相机控制与视口切分互不干扰。
- 💡 **小贴士**：\`renderer.getPixelRatio()\` 在需要用 CSS 像素计算视口时必不可少——\`domElement.width\` 是物理像素，除以 pixelRatio 才是布局像素，演示 renderView 的调用处正是这么做的。`,
      demoCode: VIEWPORT_CODE,
      params: [
        { key: 'isSplitView', label: '三分屏', min: 0, max: 1, step: 1, default: true, group: '视口' },
        { key: 'camDist', label: '主相机距离', min: 3, max: 10, step: 0.5, default: 5.5, group: '相机' },
      ],
      difficulty: 3,
      estimatedMinutes: 18,
    },
  ],
}
