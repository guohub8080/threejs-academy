import type { IChapter } from './types'

// ============================================================
// 3.1 光照类型详解 —— 原代码搬运自 curriculum.ts LIGHTING_CODE
// ============================================================
const LIGHTING_CODE = `// ============================================================
// 【总览】光照类型对比演示
// 本代码对应 3.1 节：在同一场景中同时点亮四种光源，直观对比
// 它们向 Phong/PBR 光照公式提供"方向 + 衰减"的不同方式：
//   - AmbientLight   环境光：无方向、无衰减，只给一个基础亮度（阴天漫射光）
//   - PointLight     点光源：从一点向四周发散，强度按距离平方衰减（灯泡）
//   - SpotLight      聚光灯：锥形范围照射，有角度与边缘羽化（手电筒/舞台灯）
//   - DirectionalLight 平行光：光线完全平行、不衰减，模拟太阳
// 同时开启 shadowMap，为 3.5 节的阴影专题做铺垫。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)  // 深空灰背景，与页面主题一致，凸显光源颜色
// 透视相机：FOV 55° 略广便于同时看到绕圈的点光源；aspect=1 因为画布保持正方形
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 2.5, 7)  // 稍微俯视，能看到地面上的阴影与光斑
const renderer = new THREE.WebGLRenderer({ antialias: true })  // 抗锯齿：球的轮廓更平滑
renderer.setPixelRatio(window.devicePixelRatio)  // 匹配设备像素比，高分屏不发虚
renderer.shadowMap.enabled = true  // 阴影总开关之一：渲染器层面启用阴影贴图

// 中央球体：受光主体，用 PBR 材质展示金属对点/聚光灯高光的反应
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.2, 64, 64),  // 64x64 分段足够圆滑，肉眼看不到棱角
  // metalness 0.8：接近纯金属，颜色主要进入反射项（F0 由 albedo 决定）
  // roughness 0.2：较光滑，点光源移动时能看到清晰移动的高光斑
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.2 })
)
sphere.castShadow = true  // 球向地面投射阴影
sphere.position.y = 0.5   // 抬高一点，避免球底与地面穿插导致阴影发糊
scene.add(sphere)

// 地面：接收阴影与光斑的"幕布"
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10),  // 10x10 的平面足以承接所有光源的光斑
  // roughness 0.8：粗糙地面把光斑漫反射成柔和的渐变，便于观察光的衰减范围
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
)
ground.rotation.x = -Math.PI / 2  // PlaneGeometry 默认竖立在 XY 平面，旋转 -90° 变成水平地面
ground.receiveShadow = true  // 地面接收球投下的阴影
scene.add(ground)

// 环境光（基础亮度）：无方向、无位置，均匀提亮所有面
// 强度只给 0.2 —— 太高会压掉明暗对比，画面发灰失去立体感
const ambient = new THREE.AmbientLight(0xffffff, 0.2)
scene.add(ambient)

// 点光源 —— 从一点向四周发散（像灯泡）
// 参数：颜色橙色 / 强度 40（因平方衰减必须给大数）/ distance 10（10 单位外光衰减到 0）
// decay 保持默认值 2（物理正确的平方反比衰减）
const point = new THREE.PointLight(0xff6b35, 40, 10)
point.position.set(-2.5, 2, 1.5)  // 稍高的位置让光斑呈椭圆形铺在地面
point.castShadow = true  // 点光源开阴影成本高（要拍 6 个方向的立方体阴影），演示用
scene.add(point)

// 点光源可视化小球：用 MeshBasicMaterial（不受光照）做"灯泡"，
// 永远显示光源的真实颜色，这是调试光源位置的常用技巧
const pointHelper = new THREE.Mesh(
  new THREE.SphereGeometry(0.1, 16, 16),  // 0.1 半径的小球，16 段即可（很小，无需高细分）
  new THREE.MeshBasicMaterial({ color: 0xff6b35 })  // Basic 材质自发光观感，代表灯泡本体
)
pointHelper.position.copy(point.position)  // 与光源位置同步
scene.add(pointHelper)

// 聚光灯 —— 锥形照射范围
// 参数依次：颜色蓝色 / 强度 60（同样因衰减取大值）/ distance 12 /
//   angle = Math.PI/6（锥角 30°，典型聚光范围）/ penumbra 0.3（边缘羽化 30%，避免硬边假）
const spot = new THREE.SpotLight(0x3b82f6, 60, 12, Math.PI / 6, 0.3)
spot.position.set(2.5, 4, 1)   // 从右上方打下
spot.target.position.set(0, 0, 0)  // 照射目标点：场景中心（决定锥体朝向）
spot.castShadow = true
scene.add(spot)
scene.add(spot.target)  // 【关键】target 必须加入场景，否则其位置更新不生效，灯会"不亮/不转"

// 聚光灯可视化小球（同上，调试用）
const spotHelper = new THREE.Mesh(
  new THREE.SphereGeometry(0.1, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
)
spotHelper.position.copy(spot.position)
scene.add(spotHelper)

// 平行光 —— 模拟太阳：光线平行、无衰减
// 强度 0.5 即可：平行光不走距离衰减，1 左右就相当于正午强度，这里只做背光补光
const dir = new THREE.DirectionalLight(0xffffff, 0.5)
dir.position.set(0, 5, -3)  // position 只决定照射方向（指向 target 原点），不影响强度
dir.castShadow = true
scene.add(dir)

// ---------- 动画状态与参数区机制 ----------
let t = 0                    // 全局时间累积量，驱动所有周期运动
let animSpeed = 1            // 动画速度倍率（由滑块控制）
let ambientIntensity = 0.2   // 缓存各光源强度，滑块变化时写回
let pointIntensity = 40
let spotIntensity = 60

// applyParams：从 PARAMS（滑块面板注入的全局对象）读取参数并应用到场景
// 机制：沙箱在每次滑块变动时调用此回调，实现"改参数 → 场景实时更新"
function applyParams() {
  if (typeof PARAMS !== 'undefined') {  // 防御：独立运行（无面板）时跳过
    animSpeed = PARAMS.animSpeed ?? 1           // ?? 提供默认值，滑块未定义时回退
    ambientIntensity = PARAMS.ambient ?? 0.2
    pointIntensity = PARAMS.pointLight ?? 40
    spotIntensity = PARAMS.spotLight ?? 60
    ambient.intensity = ambientIntensity  // 立即写入光源强度
    point.intensity = pointIntensity
    spot.intensity = spotIntensity
  }
}
applyParams()  // 初始化时先执行一次，让面板默认值生效
if (typeof onParamChange === 'function') onParamChange(applyParams)  // 注册回调：之后每次滑块变动都会重新调用 applyParams

// 渲染循环：requestAnimationFrame 按显示器刷新率（通常 60fps）调度下一帧，
// 每帧更新动画状态并调用 renderer.render 完成一次完整渲染
function animate() {
  requestAnimationFrame(animate)
  t += 0.01 * animSpeed  // 时间步长 0.01：60fps 下约 10 秒转一圈，速度适中
  // 点光源绕圈：cos/sin 参数方程画半径 2.5 的圆，z 方向 +1.5 让圆心偏向相机侧
  point.position.x = Math.cos(t) * 2.5
  point.position.z = Math.sin(t) * 2.5 + 1.5
  pointHelper.position.copy(point.position)  // 可视化小球跟随光源
  // 聚光灯轻微摆动：频率 0.7（比点光源慢），营造"舞台灯扫动"的感觉
  spot.position.x = Math.sin(t * 0.7) * 2.5
  spotHelper.position.copy(spot.position)
  sphere.rotation.y += 0.005 * animSpeed  // 球缓慢自转，让金属高光在表面流动
  renderer.render(scene, camera)  // 本帧渲染：光照/阴影/材质全部在此计算
}

// resize：窗口尺寸变化时重设渲染器大小并更新相机投影矩阵
// 取宽高较小值 - 40 保持正方形画布（演示页布局约定），因此 aspect 恒为 1
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)  // 重设画布尺寸（会重置视口）
  camera.aspect = 1
  camera.updateProjectionMatrix()  // 【必须】aspect 变化后手动刷新投影矩阵才生效
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)  // 把 WebGL 画布挂载到页面
document.body.style.margin = '0'   // 清除默认边距
document.body.style.display = 'flex'       // flex 布局用于水平居中
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'  // 垂直居中
document.body.style.background = '#0b0f1a' // 页面背景与场景背景同色，无缝观感
resize()
animate()  // 启动渲染循环
`.trim()

// ============================================================
// 3.2 材质类型深度对比 —— 原代码搬运自 curriculum.ts MATERIAL_TYPES_CODE
// ============================================================
const MATERIAL_TYPES_CODE = `// ============================================================
// 【总览】六大材质类型对比演示
// 本代码对应 3.2 节：用控制变量法展示材质谱系的差异 ——
// 同一个球体几何体 + 同一套布光，唯一变量是材质本身，
// 从而把观察到的差异全部归因于"片元着色器算了哪些反射项"：
//   Basic（不算光照）→ Lambert（+漫反射）→ Phong（+高光）→
//   Standard（PBR 物理正确）→ Physical（Standard 超集，含清漆层）→
//   Normal（法线调试器，法线向量映射为 RGB）
// 六个球排成 3x2 网阵，缓慢自转以观察高光随视角的变化。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)  // 深色背景统一视觉
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.5, 7)  // 正面略俯视，六个球都能完整看到
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)  // 适配高分屏

// 共享同一份球体几何体：控制变量——几何完全一致，差异只可能来自材质
// 48x48 分段：圆滑且顶点数适中（6 个球共用，无性能压力）
const geo = new THREE.SphereGeometry(0.8, 48, 48)

// 六种材质，全部使用同一基色 0x10b981（绿色），便于横向对比
const materials = [
  // Basic：完全不受光照，直接输出固有色 —— 场景里它亮度恒定，是个"参照物"
  { name: 'Basic', mat: new THREE.MeshBasicMaterial({ color: 0x10b981 }) },
  // Lambert：只算漫反射（N·L 余弦），哑光质感，无高光
  { name: 'Lambert', mat: new THREE.MeshLambertMaterial({ color: 0x10b981 }) },
  // Phong：漫反射 + 高光；shininess 80 高光较小较锐，偏塑料/半金属感（30 塑料、100+ 金属）
  { name: 'Phong', mat: new THREE.MeshPhongMaterial({ color: 0x10b981, shininess: 80 }) },
  // Standard（PBR）：metalness 0.7 偏金属（颜色进入反射/F0），roughness 0.3 较光滑
  { name: 'Standard', mat: new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.7, roughness: 0.3 }) },
  // Physical：Standard 超集；clearcoat 1.0 完整清漆层（车漆效果），
  // clearcoatRoughness 0.1 清漆本身很光滑，会在主高光之上再叠一层锐利高光
  { name: 'Physical', mat: new THREE.MeshPhysicalMaterial({ color: 0x10b981, metalness: 0.3, roughness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.1 }) },
  // Normal：把法线 (x,y,z) 映射为 RGB，用于调试法线是否正确
  { name: 'Normal', mat: new THREE.MeshNormalMaterial() },
]

// 把六个球排成 3 列 x 2 行的网格
materials.forEach((item, i) => {
  const mesh = new THREE.Mesh(geo, item.mat)  // 共享几何体，仅材质不同
  const col = i % 3                       // 列索引 0~2
  const row = Math.floor(i / 3)           // 行索引 0~1
  // 列间距 2（球径 0.8，留足空隙）；第二行下移 1.8 并整体抬 0.8 保持画面居中
  mesh.position.set((col - 1) * 2, -row * 1.8 + 0.8, 0)
  mesh.userData.name = item.name  // 存入 userData，便于调试时在控制台辨识
  scene.add(mesh)
})

// 布光：环境光 + 主光 + 冷色补光（三点布光法的简化版）
scene.add(new THREE.AmbientLight(0xffffff, 0.3))  // 环境光 0.3 打底，避免暗部死黑
const dir = new THREE.DirectionalLight(0xffffff, 1.2)  // 白色主光（Key）：决定主要明暗
dir.position.set(3, 4, 5)  // 右前上方打光，形成左上高光
scene.add(dir)
const dir2 = new THREE.DirectionalLight(0x60a5fa, 0.4)  // 蓝色弱补光（Fill/背光）
dir2.position.set(-4, 2, -3)  // 从左后方向打——Physical 球的清漆层能捕捉到它的蓝色高光
scene.add(dir2)

// 渲染循环：让球自转 —— 高光位置随视角变化，不转就看不到
// Phong/Standard/Physical 在"高光形态"上的核心差异
function animate() {
  requestAnimationFrame(animate)
  scene.children.forEach(c => {
    // 只旋转球体网格（排除灯光等），通过几何体类型过滤
    if (c.isMesh && c.geometry.type === 'SphereGeometry') c.rotation.y += 0.006  // 0.006/帧：缓慢匀速
  })
  renderer.render(scene, camera)
}

// resize：窗口变化时重设画布。取宽高较小值 - 40 保持正方形，aspect 恒为 1
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()  // aspect 变化后必须手动刷新投影矩阵
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)  // 挂载 WebGL 画布
document.body.style.margin = '0'  // 清除默认边距
document.body.style.display = 'flex'  // 以下三行：让画布在页面居中
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'  // 页面背景与场景同色
resize()
animate()  // 启动渲染循环
`.trim()

// ============================================================
// 3.3 MeshStandardMaterial 与 PBR（新增）
// ============================================================
const PBR_CODE = `// ============================================================
// 【总览】PBR 材质实验室（metalness / roughness / envMapIntensity）
// 本代码对应 3.3 节：用 CanvasTexture 程序化生成一张"假天空"环境贴图
// 赋给 scene.environment，再摆出 4x4 球阵 —— 行 = roughness（上光滑下粗糙），
// 列 = metalness（左非金属右纯金属），构成 PBR 二维参数空间的可视化地图。
// 观察要点：
//   - 金属的亮度主要来自环境反射（拉低 envMapIntensity 时金属先变黑）
//   - roughness 决定"窗户"高光条从清晰（0）到弥散（1）的渐变
//   - F0：非金属固定约 4% 灰，金属用 albedo 作为反射色（右半的橙色金属）
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)  // 深色背景，聚焦球阵
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.2, 6)  // 正面微俯视，4x4 球阵全部入画
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.shadowMap.enabled = true  // 主光投影用（本场景无地面接收，仅备用）

// 程序化生成一张简单的环境贴图：上亮下暗 + 两个"窗户"高光
// 为什么需要它：PBR 金属几乎没有漫反射，没有环境贴图时 metalness=1 的球就是黑的
function makeEnvTexture() {
  const c = document.createElement('canvas')  // 离屏 canvas，不插入 DOM
  c.width = 256; c.height = 128  // 2:1 宽高比 —— 等距柱状（equirectangular）投影的标准比例
  const ctx = c.getContext('2d')
  // 垂直线性渐变模拟天空→地面：上部亮（天空）、下部暗（地面），PBR 会把它当作间接光来源
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, '#5a6a85')   // 顶部：偏亮的天空色
  g.addColorStop(0.5, '#2a3245') // 中部：过渡的地平线色
  g.addColorStop(1, '#0c0f18')   // 底部：接近黑的地面色
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 128)
  // 模拟两扇窗户的亮块，金属反射时会出现清晰高光条
  // 两个白色矩形充当"面光源"：光滑球反射它们时能拉出边界清晰的亮条，
  // roughness 越大亮条越糊 —— 这正是观察粗糙度差异的关键道具
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(40, 20, 30, 40)    // 左侧"窗户"
  ctx.fillRect(180, 20, 30, 40)   // 右侧预览"窗户"
  const tex = new THREE.CanvasTexture(c)  // 把 canvas 升级为 GPU 纹理
  // 声明为等距柱状反射映射：告诉 Three.js 这张 2:1 图代表 360° 环境，
  // 采样时按经纬度展开到球面方向
  tex.mapping = THREE.EquirectangularReflectionMapping
  return tex
}
const envTex = makeEnvTexture()
scene.environment = envTex  // PBR 材质会自动采样它：提供反射内容与整体间接照明

// 4x4 网格球体：行 = roughness，列 = metalness
const geo = new THREE.SphereGeometry(0.55, 48, 48)  // 共享一份几何体；48 段保证高光过渡平滑
const group = new THREE.Group()  // 装入 Group 便于整体旋转（一个 rotation 控制全部 16 球）
for (let m = 0; m < 4; m++) {          // 外层循环：metalness 列 0~3
  for (let r = 0; r < 4; r++) {        // 内层循环：roughness 行 0~3
    const mat = new THREE.MeshStandardMaterial({
      // 左半（m<2）用非金属的橙色（albedo=漫反射色）；右半用中性灰 ——
      // PBR 惯例：金属应使用中性色做反射率，这里右半演示"标准金属观感"
      color: m >= 2 ? 0xc0c5ce : 0xfbbf24,
      metalness: m / 3,    // 0、1/3、2/3、1 四档 —— 除以 3 让索引映射到 0~1 区间
      roughness: r / 3,    // 同上：四档粗糙度
      envMapIntensity: 1,  // 环境反射增益初始为 1（后续由滑块控制）
    })
    const mesh = new THREE.Mesh(geo, mat)
    // x：列间距 1.6；y：行间距 1.4，用 (1.5 - r) 让 roughness=0 在最上行（上光滑下粗糙）
    mesh.position.set((m - 1.5) * 1.6, (1.5 - r) * 1.4, 0)
    group.add(mesh)
  }
}
scene.add(group)

// 补一盏主光，让暗部不至于死黑（纯靠 envMap 时背光面可能过暗）
const key = new THREE.DirectionalLight(0xffffff, 1.5)
key.position.set(4, 6, 4)  // 右前上方：与 envMap 高光条形成两个不同方向的光源层次
key.castShadow = true
scene.add(key)

// ---------- 参数区机制 ----------
let t = 0            // 时间累积量，驱动摆动动画
let envIntensity = 1 // 缓存环境反射强度（滑块可调）
// applyParams：读取滑块面板注入的 PARAMS，把 envMapIntensity 写到每个球的材质上。
// 机制：初始化执行一次 + onParamChange 注册为回调，滑块每次变动都重新应用
function applyParams() {
  if (typeof PARAMS !== 'undefined') {  // 防御：无面板独立运行时跳过
    envIntensity = PARAMS.envIntensity ?? 1  // ?? 回退默认值 1
    group.children.forEach(mesh => {
      mesh.material.envMapIntensity = envIntensity  // 逐个设置：环境反射的整体亮度增益
    })
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)  // 注册滑块回调

// 渲染循环：requestAnimationFrame 按刷新率逐帧调度
function animate() {
  requestAnimationFrame(animate)
  t += 0.005                       // 小步长：摆动非常缓慢，便于观察
  group.rotation.y = Math.sin(t) * 0.5   // 缓慢左右转动，观察反射变化 —— 反射内容随视角改变，静止看不出 roughness 差异
  renderer.render(scene, camera)   // 本帧渲染
}

// resize：宽高较小值 - 40 保持正方形画布，aspect 恒为 1
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()  // 投影参数变化后必须手动刷新
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)  // 挂载画布
document.body.style.margin = '0'  // 清除边距
document.body.style.display = 'flex'  // 以下三行：画布页面居中
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()  // 启动渲染循环
`.trim()

// ============================================================
// 3.4 贴图系统（新增）：map / normalMap / roughnessMap，CanvasTexture 程序化生成
// ============================================================
const TEXTURE_CODE = `// ============================================================
// 【总览】贴图系统演示（map / normalMap / roughnessMap）
// 本代码对应 3.4 节：不加载任何图片，用 CanvasTexture 程序化生成
// 三张贴图贴到一面墙上，演示"贴图 = 把材质参数从一个数升级为一张图"：
//   - map            RGB   漫反射颜色（棋盘格 + 噪点）
//   - normalMap      RGB   法线扰动（手绘"凸起砖块"的 RGB 编码，不改几何）
//   - roughnessMap   灰度  逐像素粗糙度（左抛光右磨砂的横向渐变）
// 场景用两盏灯 + 移动主光，凸显法线贴图的凹凸感随光向变化。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)  // 深色背景衬托墙面
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1, 4.5)  // 正对墙面，距离 4.5 能看全 4x4 的墙
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---------- 1. 漫反射贴图：棋盘格 + 噪点 ----------
// 每个片元用自己的 UV 坐标来这张图采样 albedo 颜色
function makeColorTexture() {
  const c = document.createElement('canvas')  // 离屏 canvas
  c.width = 512; c.height = 512  // 512 = 2 的幂，保证 mipmap 正常生成、无闪烁
  const ctx = c.getContext('2d')
  const cell = 64  // 每格 64px → 512/64 = 8x8 棋盘格
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      // (x+y) 为偶数取米白、奇数取深灰：经典棋盘格判定式
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e8e2d5' : '#3b4252'
      ctx.fillRect(x * cell, y * cell, cell, cell)  // 逐格填色
    }
  }
  // 随机噪点，让表面不那么"干净"
  // 3000 个 2px 小点、低不透明度 0.15：模拟灰尘颗粒，打破程序化的"完美感"
  for (let i = 0; i < 3000; i++) {
    const v = Math.floor(Math.random() * 60)  // 灰度 0~59 的暗色点
    ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.15)'
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2)  // 随机位置撒点
  }
  const tex = new THREE.CanvasTexture(c)
  // RepeatWrapping：UV 超出 0~1 时贴图平铺重复而非边缘拉伸（后续 repeat 才能生效）
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

// ---------- 2. 法线贴图：把凸起砖块"编码"成 RGB ----------
// 原理：R 通道 = 法线 x 偏移，G = y 偏移，B = 朝向观察者的 z 分量
// 128 是"无偏移"的中点值：>128 偏正向，<128 偏负向；B 恒为 255（朝向观察者）
// 这里手绘每块砖的"边缘坡度"，让平面看起来有凹凸砖缝
function makeNormalTexture() {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 512  // 2 的幂尺寸，mipmap 友好
  const ctx = c.getContext('2d')
  ctx.fillStyle = 'rgb(128,128,255)'  // 平坦表面 = 法线 (0,0,1)，即 R=128 G=128 B=255（淡紫色）
  ctx.fillRect(0, 0, 512, 512)  // 先铺满"平地"
  const bw = 128, bh = 64, gap = 8     // 砖宽/高/缝 —— 512/128=4 列、512/64=8 行，缝宽 8px 是坡度带
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * (bw / 2)  // 砖墙错缝排列：奇数行水平偏移半块砖，更接近真实砌墙
    for (let col = -1; col < 5; col++) {  // 从 -1 开始：错缝后左边缘需要多画一列补齐
      const x = col * bw + offset, y = row * bh
      // 上边缘：法线偏 +y → G 通道变亮（200 > 128），被上方来光照亮
      ctx.fillStyle = 'rgb(128,200,255)'
      ctx.fillRect(x, y, bw, gap)
      // 下边缘：偏 -y → G 变暗（60 < 128），相对陷入阴影
      ctx.fillStyle = 'rgb(128,60,255)'
      ctx.fillRect(x, y + bh - gap, bw, gap)
      // 左边缘：偏 -x → R 变暗（60 < 128）
      ctx.fillStyle = 'rgb(60,128,255)'
      ctx.fillRect(x, y, gap, bh)
      // 上方缘：偏 +x → R 变亮（200 > 128）
      ctx.fillStyle = 'rgb(200,128,255)'
      ctx.fillRect(x + bw - gap, y, gap, bh)
      // 四条坡围出中央的"平顶"——人眼把它解读为一块凸起的砖
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping  // 允许平铺重复
  return tex
}

// ---------- 3. 粗糙度贴图：灰度图，越白越粗糙 ----------
// 注意：roughnessMap 实际只读取 G（绿）通道，灰度图 R=G=B 恰好通用
function makeRoughnessTexture() {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 256  // 2 的幂；粗糙度是低频信息，256 足够
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 256, 0)  // 水平（左→右）线性渐变
  g.addColorStop(0, '#202020')   // 左边光滑（像抛光）——暗 = 低粗糙度
  g.addColorStop(1, '#e0e0e0')   // 上方粗糙（像磨砂）——亮 = 高粗糙度
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

// ---------- 应用三种贴图 ----------
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4),  // PlaneGeometry 自带正确的 uv 属性（normalMap 的前提）
  new THREE.MeshStandardMaterial({
    map: makeColorTexture(),            // 漫反射颜色：棋盘格 + 噪点
    normalMap: makeNormalTexture(),     // 法线扰动：凹凸砖缝（不改变几何顶点）
    roughnessMap: makeRoughnessTexture(), // 逐像素粗糙度：左抛光右磨砂
    roughness: 1,      // 作为 roughnessMap 的乘数：最终值 = map * roughness
                       // 设 1 不是"全粗糙"，而是"完全交给贴图说了算"
    metalness: 0.1,    // 墙面是非金属，接近 0（0.1 留一丝边缘反射避免死板）
    normalScale: new THREE.Vector2(1, 1),  // 法线扰动强度 1：x/y 分量缩放，滑块可调
  })
)
scene.add(wall)

// 左右各放一盏灯，法线凹凸感来自明暗交界
// 暖色主光：强度 2.5 较高（无衰减的平行光，用来在墙面"扫"出清晰高光与阴影边界）
const light1 = new THREE.DirectionalLight(0xfff2e0, 2.5)
light1.position.set(-3, 2, 4)  // 左前方：凹凸的左坡亮、右坡暗，形成浮雕感
scene.add(light1)
// 冷色辅光：从右侧预览弱补光（0.8），让暗部不是纯黑、砖块背光坡仍可辨识
const light2 = new THREE.DirectionalLight(0x60a5fa, 0.8)
light2.position.set(3, 1, 4)
scene.add(light2)
scene.add(new THREE.AmbientLight(0xffffff, 0.15))  // 极弱环境光打底（0.15，太高会抹平凹凸感）

// ---------- 参数区机制 ----------
let normalScale = 1  // 缓存法线强度（滑块可调 0~2）
// applyParams：读取面板 PARAMS 并写入材质的 normalScale —— 控制凹凸的夸张程度
// 机制：初始化执行一次 + 注册为 onParamChange 回调，滑块变动实时生效
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    normalScale = PARAMS.normalScale ?? 1  // ?? 回退默认 1
    wall.material.normalScale.set(normalScale, normalScale)  // x/y 同步设置（y 取负可翻转凹凸方向）
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

let t = 0
// 渲染循环：requestAnimationFrame 按刷新率逐帧调度
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // 光源缓慢左右移动，让法线贴图的凹凸效果随光向变化更明显
  // 凹凸感本质是"明暗随光向的变化"：光扫过时砖的亮坡/暗坡互换，浮雕感最强
  light1.position.x = Math.sin(t) * 4   // 主光在 -4~4 之间往返扫动
  wall.rotation.y = Math.sin(t * 0.3) * 0.15  // 墙面轻微摆动（频率 0.3 更慢），增加视差
  renderer.render(scene, camera)  // 本帧渲染
}

// resize：宽高较小值 - 40 保持正方形画布，aspect 恒为 1
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()  // 投影变化后必须手动刷新
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)  // 挂载画布
document.body.style.margin = '0'  // 清除边距
document.body.style.display = 'flex'  // 以下三行：画布页面居中
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()  // 启动渲染循环
`.trim()

// ============================================================
// 3.5 阴影原理（新增）：shadow map、PCFSoft、调参
// ============================================================
const SHADOW_CODE = `// ============================================================
// 【总览】阴影原理演示（Shadow Map 与调参）
// 本代码对应 3.5 节：完整呈现 shadow map 两阶段渲染的启用与调参 ——
//   Pass 1：从光源视角"拍一张深度照片"（shadow map）
//   Pass 2：正常渲染时逐像素比对深度，判断是否被遮挡
// 启用阴影的"三开关"缺一不可：
//   1) renderer.shadowMap.enabled = true（全局总开关）
//   2) light.castShadow = true（让这盏光多渲染一次深度 pass）
//   3) 物体 castShadow / receiveShadow
// 并演示关键参数：mapSize（分辨率）、shadow.camera（取景范围）、
// bias（消阴影 acne）、radius（边缘柔化）。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)  // 深色背景凸显阴影
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 3.5, 7)  // 俯视角度，便于同时看到物体和地面的影子
camera.lookAt(0, 0.5, 0)       // 对准场景中心（三个物体的平均高度附近）
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 第一步：开启渲染器阴影
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap  // 软阴影：多次采样柔化边缘
// PCFSoft = Percentage-Closer Filtering Soft：对阴影贴图多次百分比逼近滤波，
// 边缘柔和自然、性能适中，是大多数场景的默认选择

// 场景：几个几何体 + 接收阴影的地面
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),  // 14x14 的大地面，长影子也不会超出边界
  // roughness 0.9 接近哑光：粗糙表面上的阴影边缘更柔和自然
  new THREE.MeshStandardMaterial({ color: 0x27304a, roughness: 0.9 })
)
ground.rotation.x = -Math.PI / 2  // 平面从竖立转为水平地面
ground.receiveShadow = true  // 开关之三：地面接收阴影
scene.add(ground)

const shapes = []  // 收集三个物体，供动画循环统一访问
// 方块：同时 cast + receive —— 它既向地面投影，自己的暗面也接收别处投来的影子
const box = new THREE.Mesh(
  new THREE.BoxGeometry(1.2, 1.2, 1.2),
  // roughness 0.4：非金属哑光材质（metalness 默认 0），阴影在其表面清晰可见
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4 })
)
box.position.set(-2, 0.6, 0)  // y=0.6 = 半个边长，正好坐在地面上
box.castShadow = true
box.receiveShadow = true
scene.add(box)
shapes.push(box)

// 球体：动画中会上下浮动，用于演示"影子随物体离地高度变化"
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.7, 48, 48),
  // roughness 0.3 + metalness 0.3：略带反射的哑光材质，暗面层次更丰富
  new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.3, metalness: 0.3 })
)
sphere.position.set(0, 0.7, 0)  // y=0.7 = 半径，初始贴地
sphere.castShadow = true
scene.add(sphere)
shapes.push(sphere)

// 环面纽结：形状复杂，是检验阴影质量（细节处是否糊/出现 acne）的最佳试金石
const torus = new THREE.Mesh(
  // 128x24 分段：表面足够平滑，自转时影子形状变化明显
  new THREE.TorusKnotGeometry(0.45, 0.16, 128, 24),
  // metalness 0.6 + roughness 0.25：偏金属的光滑表面，暗部与高光对比强
  new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.25, metalness: 0.6 })
)
torus.position.set(2, 0.8, 0)  // y=0.8 略高于地面，投影有分离感
torus.castShadow = true
scene.add(torus)
shapes.push(torus)

// 第二步：光源开启 castShadow 并调节 shadow camera
// 平行光（模拟太阳）：强度 2.2 偏亮，保证被照面的亮度与阴影形成足够反差
const light = new THREE.DirectionalLight(0xfff4e6, 2.2)
light.position.set(4, 6, 3)  // 初始位置在右后上方（动画中会绕圈）
light.castShadow = true  // 开关之二：这盏灯参与"拍深度照"（每盏投影的光多一次渲染 pass）
// —— 关键调参区 ——
// mapSize：阴影贴图分辨率，越大越清晰、越耗显存
// 1024 比默认 512 清晰一档；改成 256/128 能立刻看到锯齿马赛克
light.shadow.mapSize.set(1024, 1024)
// camera：决定阴影"拍摄范围"，范围越大每个像素分到的精度越低
// ±6 的取景框刚好罩住 14 宽地面上的三个物体与影子；收紧它能显著提高阴影精度
light.shadow.camera.left = -6
light.shadow.camera.right = 6
light.shadow.camera.top = 6
light.shadow.camera.bottom = -6
// near/far：深度裁剪面。收紧到 0.5~20（默认 far=500）能提高深度比较的相对精度
light.shadow.camera.near = 0.5
light.shadow.camera.far = 20
// bias：抵消 shadow map 精度误差，消掉"阴影 acne"条纹
// 负值让深度判断向"不在阴影"偏移：太小消不掉条纹，太大影子会"脱脚"（peter-panning）
light.shadow.bias = -0.0005
// radius：仅对 PCFSoft 有一定柔化作用
light.shadow.radius = 4
scene.add(light)

scene.add(new THREE.AmbientLight(0xffffff, 0.25))  // 弱环境光：真实阴影不是纯黑（有反弹光），0.25 让影子保留层次

// 参数区：滑块控制光源的角度偏移与高度
let lightAngle = 0.7  // 角度偏移（弧度），叠加在动画相位上
let lightHeight = 6   // 光源高度：越低影子越长越硬（正午 vs 黄昏）
// applyParams：从面板 PARAMS 读取滑块值缓存到局部变量
// 机制：初始化执行一次 + onParamChange 注册回调，滑块变动后下一帧即生效
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    lightAngle = PARAMS.lightAngle ?? 0.7   // ?? 回退默认值
    lightHeight = PARAMS.lightHeight ?? 6
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)  // 注册滑块回调

let t = 0
// 渲染循环：requestAnimationFrame 按刷新率逐帧调度
function animate() {
  requestAnimationFrame(animate)
  t += 0.008  // 时间步长：约 13 秒绕一圈，慢速便于观察
  // 光源绕场景转动，观察阴影方向和长度的变化
  // 半径 5 的水平圆 + lightHeight 高度：影子永远背向光源拉伸，直观展示"阴影 = 光的缺席"
  light.position.set(Math.cos(t + lightAngle) * 5, lightHeight, Math.sin(t + lightAngle) * 5)
  shapes[1].position.y = 0.7 + Math.sin(t * 2) * 0.25   // 球上下浮动 —— 离地越远影子越大越淡
  shapes[2].rotation.y += 0.01   // 环面纽结双轴自转，影子形状随之扭曲变化
  shapes[2].rotation.x += 0.006
  renderer.render(scene, camera)  // 本帧渲染（含两阶段阴影计算）
}

// resize：宽高较小值 - 40 保持正方形画布，aspect 恒为 1
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()  // 投影参数变化后必须手动刷新
}
window.addEventListener('resize', resize)

document.body.appendChild(renderer.domElement)  // 挂载画布
document.body.style.margin = '0'  // 清除边距
document.body.style.display = 'flex'  // 以下三行：画布页面居中
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()  // 启动渲染循环
`.trim()

export const ch03: IChapter = {
  id: 'ch03',
  title: '第三章：光照与材质',
  description: '从 Phong 模型到 PBR 物理渲染',
  icon: 'Sun',
  sections: [
    {
      id: 'ch03-sec01',
      title: '3.1 光照类型详解',
      chapterId: 'ch03',
      content: `## 概念直觉：光从哪里来，照到哪里去

闭上眼睛想象一个真实的房间：天花板的灯泡把光洒向四面八方，窗外的阳光以近乎平行的光线斜射进来，阴天时天空本身像一块巨大的柔光罩把整个房间均匀提亮。Three.js 的四种光源，正是对这四种物理发光方式的数学抽象。理解光照的第一步不是背 API，而是建立一个直觉：**任何一个画面里的亮度，都可以分解成"哪些光、从哪个方向、以什么衰减规律到达了这个表面"**。

而这一切最终都要落到一个公式上。1975 年裴祥文（Bui Tuong Phong）提出的 Phong 光照模型告诉我们，物体表面某一点的亮度由三部分组成：

\`\`\`text
最终颜色 = 环境光项(Ambient) + 漫反射项(Diffuse) + 高光项(Specular)
\`\`\`text

- **Ambient（环境光项）**：\`Ia × Ka\`，一个常数底色，模拟间接反射光的总量
- **Diffuse（漫反射项）**：\`Ip × Kd × max(0, N·L)\`，N 是表面法线，L 是指向光源的单位向量。法线越正对光源，N·L 越接近 1，表面越亮——这就是"入射角决定亮度"的 Lambert 余弦定律
- **Specular（高光项）**：\`Ip × Ks × max(0, R·V)^n\`，R 是反射向量，V 是指向相机的向量，指数 n（对应 \`shininess\`）控制高光的"锐利程度"

这三大项在 GPU 片元着色器里逐像素计算。以 Three.js 内置的 Lambert 逻辑为例，其 GLSL 核心大致是：

\`\`\`glsl
// 漫反射：光的能量按入射角的余弦投影到表面上
vec3 irradiance = dot(normalize(lightDir), normal);
float diffuseTerm = max(irradiance, 0.0);
vec3 color = lightColor * baseColor * diffuseTerm;
\`\`\`text

四种光源的区别，本质上是它们向这个公式提供 \`lightDir\`（方向）和衰减因子的方式不同。

先动手感受一下漫反射项：下面这个最小 demo 里只有一盏点光源绕着 Lambert 球转，观察"亮区永远跟着光走"：

\`\`\`demo
ch03-demo-lambert-orbit
\`\`\`

## 四大光源逐一剖析

### 1. AmbientLight（环境光）

- **特点**：均匀照亮场景中所有物体的所有面，没有方向、没有位置
- **不会产生阴影**——阴影来自"某方向的光被挡住"，而环境光没有方向
- **用途**：提供基础亮度，避免暗部全黑；类比阴天的漫射光
- ⚠️ 它是个"作弊"项：真实世界里暗部不是均匀灰，而是有颜色的反弹光。环境光开太高会让画面发灰、失去立体感

下面这个实验只留一盏平行光，拖动滑块从 0 拉高环境光强度，亲眼看"死黑 → 有层次 → 发灰"的全过程：

\`\`\`demo
ch03-demo-ambient
\`\`\`

### 2. DirectionalLight（平行光）

- **特点**：光线完全平行，等价于光源位于无限远处
- **有方向，能产生阴影**
- **用途**：模拟太阳光。太阳距地球 1.5 亿公里，到达地面时光线几乎平行，这正是平行光的物理原型
- 它的 \`position\` **只决定照射方向**（从 position 指向 target），不影响强度——把它从 (0,5,0) 挪到 (0,500,0)，画面亮度不变

### 3. PointLight（点光源）

- **特点**：从一个点向四周均匀发散，像灯泡
- **强度随距离平方衰减**：物理正确的衰减是 \`intensity / distance²\`（平方反比定律，跟声音、引力一样）。Three.js 中由 \`decay\`（默认 2）和 \`distance\` 共同控制
- 这就是为什么上方 demo 里 PointLight 的 intensity 是 40 这么大的数——按物理衰减，不拉开强度到不了几米外

### 4. SpotLight（聚光灯）

- **特点**：锥形照射范围，有方向、有角度、能产生阴影，效果最丰富
- **用途**：手电筒、舞台追光、台灯
- 三个关键参数：\`angle\`（锥角，弧度）、\`penumbra\`（边缘羽化，0 是硬边 1 是完全柔和）、\`distance\`（照射距离/衰减范围）

## API 速查表

| 参数 | 所属光源 | 含义 | 调参直觉 |
|---|---|---|---|
| intensity | 全部 | 光强 | 平行光 1~3；点光源因衰减常需 20~100 |
| color | 全部 | 光色 | 暖光 0xffe0b3、冷光 0x9db8ff 避免死白 |
| distance | Point/Spot | 衰减距离，0 表示不衰减 | 房间灯 10~20 |
| decay | Point/Spot | 衰减指数，默认 2（物理正确） | 设 0 则不衰减，画面更亮但失真 |
| angle | Spot | 锥角（弧度） | Math.PI/6 约 30° |
| penumbra | Spot | 边缘羽化 0~1 | 0.3~0.5 更自然 |
| target | Spot/Dir | 照射目标点 | 别忘了 scene.add(light.target) |

## 主演示代码逐段讲解

1. **场景搭建**：球体 \`castShadow = true\`、地面 \`receiveShadow = true\`、\`renderer.shadowMap.enabled = true\`，三个开关缺一不可，后面 3.5 节会专门展开
2. **三种光同时存在**：环境光打底、橙色点光源绕圈、蓝色聚光灯摆动、白色平行光补背光——真实项目就是这样多光叠加的
3. **可视化小球**：\`MeshBasicMaterial\` 做的 helper 不受光照影响，永远显示光的"真实颜色"，这是调试光源位置的常用技巧
4. **applyParams()**：滑块改变强度时立即写入对应光源，\`onParamChange\` 注册回调让面板实时生效

## 常见坑与排障

- **点光源把场景照得漆黑或死白**：衰减是平方级的，intensity 需要"离谱地大"。排障时先把 decay 设 0 判断是不是衰减问题
- **聚光灯不亮**：九成是忘了 \`scene.add(spot.target)\`，target 不进场景，它的位置更新不生效
- **画面整体发灰没立体感**：环境光强度太高，压掉了明暗对比，试着降到 0.1 以下
- **改了 light.position 没反应**：平行光只看 position 与 target 的连线方向，检查是不是两者一起动

> 💡 **小贴士**：真实项目布光常用"三点布光法"——主光（Key，最强，决定阴影方向）、辅光（Fill，弱，填充暗部）、轮廓光（Back/Rim，从背后打亮边缘，让主体从背景里"跳"出来）。

> 🎯 **练习**：右侧预览场景中橙色的是点光源、蓝色的是聚光灯。(1) 把"环境光强度"拉到 0，观察暗部是否还有层次；(2) 把点光源强度改成 5，看衰减有多快；(3) 修改聚光灯的颜色为 0xff00ff，观察它在地面上与橙色点光叠加出的混色。`,
      demoCode: LIGHTING_CODE,
      params: [
        { key: 'ambient', label: '环境光强度', min: 0, max: 1, step: 0.05, default: 0.2, group: '光照' },
        { key: 'pointLight', label: '点光源强度', min: 0, max: 100, step: 2, default: 40, group: '光照' },
        { key: 'spotLight', label: '聚光灯强度', min: 0, max: 150, step: 5, default: 60, group: '光照' },
        { key: 'animSpeed', label: '动画速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
      ],
      initialCamera: { position: [0, 2.5, 7], target: [0, 0.5, 0] },
      difficulty: 2,
      estimatedMinutes: 22,
    },
    {
      id: 'ch03-sec02',
      title: '3.2 材质类型深度对比',
      chapterId: 'ch03',
      content: `## 概念直觉：材质是"光与表面的约定"

如果说光源回答"光从哪来"，材质回答的就是"光打到表面之后发生什么"。同样一束光打在金属、塑料和石灰墙上，效果完全不同：金属有锐利的高光和清晰的反射，塑料有柔和的亮斑，石灰墙则把光均匀地"揉"进表面。材质（Material）就是这段行为的数学描述——它本质上是一组 uniform 参数 + 一个片元着色器策略，决定光如何被吸收、漫反射、镜面反射。

从底层看，每种材质的区别就是**片元着色器里计算了哪些反射项**：

\`\`\`glsl
// Basic：完全不算光照，直接输出固有色
gl_FragColor = vec4(diffuse, 1.0);

// Lambert：只加漫反射项（N·L 余弦）
float ndl = max(dot(N, L), 0.0);
gl_FragColor = vec4(diffuse * ndl * lightColor, 1.0);

// Phong：再加高光项（R·V 的幂）
vec3 R = reflect(-L, N);
float spec = pow(max(dot(R, V), 0.0), shininess);
gl_FragColor = vec4(diffuse * ndl + specColor * spec, 1.0);
\`\`\`text

越往下，计算量越大，但真实感也越强。理解了这个"渐进叠加"的脉络，六大材质的定位就一目了然了。

## 六大材质谱系

### MeshBasicMaterial —— "不反光"

- 完全不受光照影响，只显示 \`color\` 固有色
- 性能最好（片元着色器几乎什么都不算）
- 适合：UI 元素、调试颜色块、自发光体（配合后期 bloom）
- 代价：没有任何立体感线索，一个纯 Basic 球看起来就是个圆片

### MeshLambertMaterial —— "哑光"

- 只计算**漫反射（Diffuse）**，即 Lambert 余弦定律：入射越正对越亮
- 没有高光项，表面呈哑光质感（纸张、石灰墙、未抛光的陶）
- 性能与真实感的甜点位，早期低配设备首选

### MeshPhongMaterial —— "有高光了"

- **漫反射 + 高光（Specular）**，即完整 Phong 模型
- \`shininess\` 控制高光大小：值越高，高光越小越锐利（金属感）；值越低越发散（塑料感）
- \`specular\` 控制高光颜色，默认 0x111111 很克制，设成白色会得到"湿润"的表面

三个只有 \`shininess\` 不同的 Phong 球排成一排，直观感受指数 n 从"橡胶"到"金属"的高光变化：

\`\`\`demo
ch03-demo-shininess
\`\`\`

### MeshStandardMaterial ⭐ 推荐 —— "物理正确"

- **PBR（Physically Based Rendering）** 材质，基于微表面理论（microfacet theory）
- 直觉理解 \`roughness\`：想象表面由无数微小镜面组成，粗糙度是这些微镜面法线的"离散程度"。粗糙 = 微镜面朝向乱 = 反射光被散射 = 高光变大变模糊；光滑 = 微镜面整齐 = 反射清晰锐利
- 直觉理解 \`metalness\`：金属的电子结构使其吸收入射光后**不带颜色地重新辐射**（反射保留金属本色），而非金属以漫反射为主。金属度趋近 1 时，\`color\` 从"漫反射色"变成"反射率/菲涅尔色"
- 能量守恒（漫反射 + 镜面反射 ≤ 1），参数直观且在不同光照环境下表现一致，是当代实时渲染与所有 DCC 软件（Blender/Substance）的通用标准

### MeshPhysicalMaterial —— "Standard 的超集"

在 Standard 之上增加可独立控制的物理现象：

- \`clearcoat\` / \`clearcoatRoughness\`：清漆层。车漆 = 底层金属色 + 表面一层透明漆，两层各有独立高光
- \`transmission\` + \`ior\` + \`thickness\`：透射与折射，做玻璃、果冻必备
- \`sheen\`：绒面效果，做天鹅绒、布料
- 代价：着色器更复杂，量产移动端慎用

### MeshNormalMaterial —— "调试器"

- 把顶点法线向量 (x,y,z) 直接映射为 RGB 颜色：x→红、y→绿、z→蓝
- 不参与光照，所以**任何看起来"法线不对"的诡异光照问题**，换上它一秒定位：朝 +X 的面应该是偏红，朝 +Y 的面偏绿。如果一片本该平滑的区域呈现出彩色的"斑块"，说明法线没被正确插值或顶点没有正确共享

## 参数速查表

| 材质 | 关键参数 | 默认值 | 直觉 |
|---|---|---|---|
| Phong | shininess | 30 | 30 塑料，100+ 金属，<10 橡胶 |
| Standard | metalness | 0.0 | 0 非金属（塑料/木/石），1 纯金属 |
| Standard | roughness | 1.0 | 0 镜面，0.5 磨砂，1 完全哑光 |
| Physical | clearcoat | 0.0 | 0~1，车漆用 1 |
| Physical | ior | 1.5 | 折射率：水 1.33、玻璃 1.5、钻石 2.4 |
| 全部 | side | FrontSide | 平面需 DoubleSide 否则背面"消失" |
| 全部 | flatShading | false | true 时每个面用统一法线，呈现低多边形块状感 |

## 主演示代码逐段讲解

1. **同一几何体 + 六种材质**：控制变量法——几何体和光照完全一致，唯一变量是材质，这样观察到的差异全部归因于材质本身
2. **双灯布光**：白色主光 (3,4,5) 决定主要明暗；蓝色补光 (-4,2,-3) 从背面打——注意 Basic 球对这两盏灯毫无反应，而 Physical 球的清漆层会捕捉到蓝色高光
3. **旋转的意义**：高光位置随视角变化，不转起来就看不到 Phong/Standard/Physical 在高光形态上的核心差异

## 常见坑与排障

- **Standard 材质一片漆黑/全灰**：metalness=1 且 roughness=1 时，金属 + 全粗糙 = 既无漫反射也无镜面反射，只剩环境光。给金属降 roughness，或提供 envMap
- **Lambert 有高光？**：不会。若看到"高光"，多半是环境反射或过曝的漫反射峰值，检查是否误用了 Phong
- **颜色看起来"脏"**：metalness 取了 0.5 这种中间值——现实中几乎没有半金属物质，PBR 工作流约定 metalness 要么接近 0 要么接近 1，用贴图区分不同区域而不是取中间值
- **Physical 比 Standard 慢很多**：transmission 开启后会触发额外的透明渲染 pass，能关则关

> 💡 **小贴士**：选型速记——要性能选 Lambert，要真实感选 Standard，要玻璃/车漆/布料才上 Physical，调试法线用 Normal，做 UI 用 Basic。

> 🎯 **练习**：右侧预览六个球从左到右依次是 Basic/Lambert/Phong/Standard/Physical/Normal。(1) 盯住 Standard 球，把代码里 metalness 从 0.7 改成 0.0，运行——注意观察绿色"变亮"了，因为非金属恢复了漫反射；(2) 把 Physical 的 clearcoat 改成 0 再运行，它和 Standard 几乎一样了；(3) 把 Phong 的 shininess 改成 5，体会"橡胶感"从何而来。`,
      demoCode: MATERIAL_TYPES_CODE,
      initialCamera: { position: [0, 1.5, 7], target: [0, 0, 0] },
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch03-sec03',
      title: '3.3 MeshStandardMaterial 与 PBR 物理',
      chapterId: 'ch03',
      content: `## 概念直觉：为什么全世界都在用 PBR

打开 Blender、Substance Painter、Unity、Unreal，你会发现它们调材质的参数几乎一模一样：**metalness + roughness**。这不是巧合，而是因为大家共同采用了 PBR（基于物理的渲染）工作流——一套以真实物理量为语言的材质描述体系。它带来的最大好处是**材质与光照环境解耦**：同一个材质在正午阳光下和烛光房间里都表现正确，因为它的参数描述的是表面本身的物理属性（"这是一块磨砂黄铜"），而不是某个特定场景下的外观。

右侧预览用一张程序生成的环境贴图（上亮下暗的天空渐变 + 两扇白色"窗户"）作为 \`scene.environment\`，然后摆出 4×4 的球阵：**横向是 metalness 从 0 到 1，纵向是 roughness 从 0 到 1**。这一张"材质球阵"是所有 PBR 学习者的必经之路——它就是 metalness/roughness 二维参数空间的可视化地图。

## 原理剖析：微表面理论与 BRDF

PBR 的核心是**渲染方程**的实时近似，其中描述表面反射的关键函数叫 **BRDF**（双向反射分布函数）：给定入射方向和观察方向，返回光被反射的比例。Three.js 的 MeshStandardMaterial 实现的是 **Cook-Torrance BRDF**：

\`\`\`text
反射率 = kd · 漫反射项 + ks · 镜面反射项
镜面项 = DFG / (4 (N·L) (N·V))
\`\`\`text

三个因子各有明确的物理含义：

- **D（Distribution，法线分布函数）**：微表面中正好能把光从 L 反射到 V 的比例。roughness 越高，D 的分布越平缓，高光越大越模糊——这就是 GGX 分布干的事
- **F（Fresnel，菲涅尔项）**：掠射角（视线越接近平行于表面）反射越强。最直观的例子：正对湖面看到的是水下的石头，斜看湖面看到的是天空的倒影。所有物质都有这个特性，金属尤其明显
- **G（Geometry，几何遮蔽项）**：微表面之间的自遮挡，粗糙表面上凹陷处的光"进得来出不去"，让粗糙表面在高粗糙度时整体变暗

能量守恒约束（kd + ks ≤ 1）保证了"漫反射与镜面反射此消彼长"：光滑表面上光大多被镜面反射走，剩下的才参与漫反射——这就是为什么金属（几乎全镜面反射）几乎没有漫反射色。

\`\`\`glsl
// Cook-Torrance 镜面项的骨架（简化示意）
vec3 F = fresnelSchlick(F0, V, H);       // F0 由 metalness 插值：非金属 4% / 金属取 albedo
float  D = GGXDistribution(N, H, roughness); // roughness 直接塑造高光形状
float  G = SmithGeometry(N, V, L, roughness);
vec3 specular = (D * G * F) / (4.0 * dot(N,V) * dot(N,L) + 1e-4);
\`\`\`text

其中 **F0**（垂直入射时的反射率）是理解 metalness 的钥匙：非金属的 F0 约 2%~5%（统一取 4%），金属的 F0 高达 60%~100% 且带颜色（金是金黄、铜是橙红）。metalness 参数实际做的事就是在"统一的 4% 灰"和"albedo 颜色作为 F0"之间插值，同时把 albedo 从漫反射项中移除。

先用两个最小实验分别隔离这两个参数。五个只有 roughness 不同的球，看高光如何从锐利变弥散：

\`\`\`demo
ch03-demo-roughness-row
\`\`\`

再拖动单个球的 metalness，看颜色如何从漫反射项"搬进"反射项、暗部如何变黑：

\`\`\`demo
ch03-demo-metalness
\`\`\`

## API 参数表

| 参数 | 范围 | 物理含义 | 视觉效果 |
|---|---|---|---|
| metalness | 0~1 | F0 从 4% 灰插值到 albedo | 1 时颜色进入反射，暗部更黑更"透" |
| roughness | 0~1 | 微表面法线离散度（GGX α=r²） | 0 镜面反射清晰，1 高光大而糊 |
| envMapIntensity | 0~n | 环境贴图采样增益 | 环境反射的整体亮度 |
| color (albedo) | 颜色 | 非金属=漫反射色 / 金属=反射色 | 金属的"本色"来自这里 |
| emissive | 颜色 | 自发光（不经光照直接叠加） | 做灯泡、屏幕、霓虹 |
| flatShading | bool | 关闭法线插值 | 低多边形风格 |

## 主演示代码逐段讲解

1. **makeEnvTexture()**：用 2D Canvas 画一张 256×128 的"假天空"渐变 + 两个白色亮块，再以 \`EquirectangularReflectionMapping\` 映射成环境贴图。两个亮块就是人造"面光源"——金属球反射它们时会拉出清晰的高光条，roughness 越大光条越糊
2. **scene.environment = envTex**：PBR 材质自动采样环境贴图提供反射与间接光，这是让金属"活"起来的最低成本方案
3. **球阵双循环**：外层 metalness、内层 roughness，各除以 3 得到 0、1/3、2/3、1 四档。左半区用灰色（金属该用中性色），右半区用 Three.js 橙演示"彩色金属"
4. **group.rotation.y 缓慢摆动**：反射内容随视角变化，静止时看不出 roughness 差异

## 常见坑与排障

- **金属球全黑**：没有环境贴图且没有强光源时，metalness=1 的球几乎不反射任何东西（没有漫反射兜底）。排障：先给 scene.environment 或加一盏 DirectionalLight
- **画面"油腻发灰"**：metalness 全场 0.5 的典型症状。牢记二值原则：非金属接近 0，金属接近 1
- **roughness=0 还是不够亮**：roughness=0 在数值上会导致 GGX 除零，Three.js 内部有 clamp；真要镜面请用 envMap 或 MeshPhysicalMaterial
- **换环境后材质"变样"**：这不是 bug，恰恰是 PBR 的正确行为——同一块黄铜在不同环境里本来就该看起来不同

> 💡 **小贴士**：记住几个"标定材质"：铜 = color 0xb87333 + metalness 1 + roughness 0.3；塑料 = 任意色 + metalness 0 + roughness 0.4；拉丝金属 = metalness 1 + roughness 0.5；用它们对照球阵找感觉。

> 🎯 **练习**：拖动"环境反射强度"滑块从 0 到 3。(1) 先调到 0，右半的金属球是不是几乎黑了？这证明金属的亮度主要来自反射；(2) 观察最左列（metalness=0）的球在滑块变化时只是轻微变亮——因为非金属主要靠漫反射；(3) 把代码里 \`color\` 的判断条件 \`m >= 2\` 改成 \`m >= 1\`，看看"橙色金属"和"灰色非金属"的交界移动后整体观感的变化。`,
      demoCode: PBR_CODE,
      params: [
        { key: 'envIntensity', label: '环境反射强度', min: 0, max: 3, step: 0.1, default: 1, group: '环境' },
      ],
      initialCamera: { position: [0, 1.2, 6], target: [0, 0, 0] },
      difficulty: 3,
      estimatedMinutes: 25,
    },
    {
      id: 'ch03-sec04',
      title: '3.4 贴图系统：map / normalMap / roughnessMap',
      chapterId: 'ch03',
      content: `## 概念直觉：贴图是"逐像素的材质参数"

一个材质参数只有一个值，但真实世界的表面是不均匀的：砖墙的砖和缝颜色不同、地板有的地方磨损更光滑、橘子皮处处凹凸。**贴图（Texture）的本质，就是把材质的某个参数从"一个数"升级为"一张图"——GPU 在光栅化每个片元时，用 UV 坐标去贴图里采样出该点自己的参数值**。

这就是上一章 BufferGeometry 里 \`uv\` 属性的用武之地：每个顶点携带一个 (u, v) 坐标（都在 0~1 之间），片元着色器在三个顶点的 uv 插值后去贴图上取色。四种最常用的贴图各管一件事：

| 贴图槽 | 通道 | 控制什么 | 视觉效果 |
|---|---|---|---|
| map | RGB | 漫反射颜色 albedo | 砖纹、木纹、logo |
| normalMap | RGB | 表面法线扰动（不改变几何） | 凹凸感、砖缝、橘皮 |
| roughnessMap | 绿通道(G) | 逐像素粗糙度 | 磨损、水渍、指纹 |
| metalnessMap | 蓝通道(B) | 逐像素金属度 | 一半金属一半塑料的表面 |

## 原理剖析：法线贴图为什么能"骗"过光照

法线贴图是三者中最魔法的一个。它不改任何顶点位置，只是告诉片元着色器："这个像素处的法线不是 (0,0,1)，而是偏向左边一点。" 回忆 3.1 节的 Lambert 余弦定律——亮度完全由 \`N·L\` 决定，那么骗过了 N，就骗过了整个光照系统，人眼便"看到"了凹凸。

法线贴图的颜色编码规则是标准化的：

\`\`\`text
R 通道 → 法线 X 偏移（128 = 无偏移，>128 偏 +x，<128 偏 -x）
G 通道 → 法线 Y 偏移（同上）
B 通道 → 法线 Z 分量（几乎恒为 255，即"朝向观察者"）
\`\`\`text

所以平坦表面是 \`rgb(128,128,255)\`——一种独特的淡紫色。法线贴图天生偏紫蓝色，就是这个原因。主演示的 \`makeNormalTexture()\` 手绘了这种编码：砖的上边缘画 G>128（法线偏上、被上方来光照亮），下边缘画 G<128（法线偏下、陷入阴影），左上方缘用 R 通道同理——四条"坡"围出一块块凸起的砖。

把其他贴图全部拿掉、只留一张 normalMap，再让光源左右扫动，就能纯粹地观察"骗过法线 = 骗过光照"：

\`\`\`demo
ch03-demo-normal-only
\`\`\`

切线空间（tangent space）是绕不开的概念：法线贴图里的扰动是相对于"表面局部坐标系"（由法线 N + 切线 T + 副切线 B 构成）表达的，所以同一张法线贴图贴到球上、墙上都能正确工作。Three.js 会从几何体的 uv 属性自动推导切线，这也是为什么**用了 normalMap 的几何体必须有正确的 uv**。

roughnessMap 则朴素得多：灰度图，白=粗糙、黑=光滑，最终粗糙度 = 贴图采样值 × 材质 \`roughness\` 参数。主演示代码画了一张从黑到白的横向渐变，所以墙的左边抛光上方磨砂，同一盏灯扫过时高光从"小而亮"渐变成"大而散"。

## 主演示代码逐段讲解

1. **makeColorTexture()**：Canvas 画棋盘格 + 3000 个随机噪点。\`wrapS/wrapT = RepeatWrapping\` 允许 uv 超出 0~1 时平铺重复
2. **makeNormalTexture()**：核心是那段 RGB 编码逻辑——请对照上面的编码表逐行读：上边 G=200 偏亮、下边 G=60 偏暗、左边 R=60、上方 R=200，这正是"凸起平台四周边坡"的法线分布
3. **makeRoughnessTexture()**：线性渐变灰度图。注意材质上 \`roughness: 1\` 不是"全粗糙"，而是"乘数为 1，完全由贴图说了算"
4. **normalScale.set(x, x)**：法线扰动的强度旋钮，配套滑块可以从 0（关闭凹凸）拉到 2（夸张浮雕）
5. **animate 里的 light1.position.x = sin(t)\*4**：光源左右扫动是展示法线贴图的最佳手法——凹凸感本质是"明暗随光向的变化"，静止光场下法线贴图几乎不可见

## 常见坑与排障

- **法线贴图没效果**：依次检查 (1) 几何体是否有 uv（PlaneGeometry 自带，自定义 BufferGeometry 必须手填）；(2) normalScale 是否为 0；(3) 是否把图贴到了 \`map\` 槽而非 \`normalMap\`
- **凹凸"方向反了"**（砖看起来像凹坑）：这是 OpenGL 与 DirectX 的 Y 轴约定差异，\`normalScale.y = -1\` 翻转即可
- **贴图糊/闪烁**：分辨率不足或没有 mipmaps。CanvasTexture 默认生成 mipmap，但尺寸最好是 2 的幂（256/512/1024）
- **roughnessMap 不生效**：它读的是 G 通道，用纯红色渐变图是没用的
- **重复平铺接缝明显**：设置 \`tex.repeat.set(n, n)\` 前必须先设 RepeatWrapping，否则边缘会拉伸

> 💡 **小贴士**：工作流上贴图不靠手绘，而由 Substance 3D、Blender 烘焙或从 ambientCG、Poly Haven 下载；但理解"法线贴图 = RGB 编码的坡度图"，能让你在贴图出问题时一眼看出是哪一通道的锅。

> 🎯 **练习**：(1) 把"法线强度"滑块拉到 0，墙是不是瞬间变"平"了？再拉到 2 感受夸张浮雕；(2) 在 makeNormalTexture 里把上下边缘的 G 通道数值对调（200↔60），运行后砖块会从"凸起"变"凹陷"——这就是法线方向决定凹凸直觉的最好证明；(3) 把 roughnessMap 的渐变两端对调，观察高光形态左右互换。`,
      demoCode: TEXTURE_CODE,
      params: [
        { key: 'normalScale', label: '法线强度', min: 0, max: 2, step: 0.1, default: 1, group: '法线贴图' },
      ],
      initialCamera: { position: [0, 1, 4.5], target: [0, 0, 0] },
      difficulty: 3,
      estimatedMinutes: 28,
    },
    {
      id: 'ch03-sec05',
      title: '3.5 阴影原理：Shadow Map 与调参',
      chapterId: 'ch03',
      content: `## 概念直觉：阴影是"第二个相机"拍出来的

真实世界里，阴影平凡得让人忽略它的存在；但在渲染管线里，阴影是最"昂贵"的视觉线索之一——它告诉我们物体落在哪、离地面多高、彼此的相对位置。没有阴影的 3D 场景会给人一种"物体悬浮着贴上去"的违和感。

Three.js 的阴影主流方案叫 **Shadow Map（阴影贴图）**，它的思路简单到可以用一句话概括：**"能被光照到的地方就不是阴影"**。具体分两步：

1. **Pass 1 —— 从光源的视角"拍一张深度照片"**：把相机临时挪到光源位置，朝场景渲染一遍，但只记录每个像素的**深度**（离光源多远），存成一张灰度图。这张图叫 shadow map——被挡住的物体背面，其深度不会出现在图里
2. **Pass 2 —— 正常渲染时逐像素比对**：渲染每个片元时，计算"它到光源的距离"，然后去 shadow map 里查"这个方向上最近的可见表面有多远"。如果**我比最近可见表面更远**，说明我背后有东西挡住了光——我在阴影里

\`\`\`glsl
// 阴影判断的骨架逻辑
float myDepth = 片元到光源的距离;
float closestDepth = texture2D(shadowMap, shadowCoord.xy).r; // 光源视角下最近表面
bool inShadow = myDepth > closestDepth + bias;  // 比"最近可见面"远 → 被挡
\`\`\`text

这个方案的精妙之处在于把 O(物体数) 的遮挡问题变成了 O(1) 的贴图查询；代价是 shadow map 分辨率有限——当场景很大而贴图只有 1024² 时，多个片元挤在同一个贴图像素上，判断就会出错，产生出经典的**阴影 acne（条纹状自阴影）**，解决办法就是 bias 参数（给比对加一个容差）。

下面这个实验故意把阴影贴图压到 256×256 放大误差，拖动 bias 滑块从正到负，依次经历"acne 条纹 → 干净阴影 → 影子脱脚"三个阶段：

\`\`\`demo
ch03-demo-shadow-bias
\`\`\`

## 阴影三开关与四种类型

启用阴影必须同时满足三件事，缺一个就全黑无影：

1. \`renderer.shadowMap.enabled = true\` —— 全局总开关
2. \`light.castShadow = true\` —— 让这盏光参与"拍深度照"（每盏开阴影的光都多一次渲染 pass，是阴影的性能成本来源）
3. 物体 \`castShadow = true\`（投射阴影）和/或 \`receiveShadow = true\`（接收阴影）

Three.js 提供四种 shadowMap.type：

| 类型 | 效果 | 性能 |
|---|---|---|
| BasicShadowMap | 硬锯齿边缘，一眼假 | 最快 |
| PCFShadowMap | 对贴图邻近像素采样，边缘略柔 | 快 |
| **PCFSoftShadowMap** | 多次百分比逼近滤波，柔和自然 | 中（最常用） |
| VSMShadowMap | 方差阴影，可模糊，但有漏光 artifact | 中 |

## 关键参数表

| 参数 | 默认值 | 作用 | 调参直觉 |
|---|---|---|---|
| shadow.mapSize | 512×512 | 阴影贴图分辨率 | 锯齿→升到 1024/2048；显存紧张→降 |
| shadow.camera.left/right/top/bottom | ±5 | 阴影相机视野范围 | 范围越大精度越低，只罩住场景即可 |
| shadow.camera.near / far | 0.5 / 500 | 深度裁剪面 | 收紧 near/far 能提高深度精度 |
| shadow.bias | 0 | 深度容差 | 阴影 acne → 设负值如 -0.0005 |
| shadow.normalBias | 0 | 沿法线偏移 | 细长物体上的条纹用它更好 |
| shadow.radius | 1 | 柔化半径 | 仅 PCF/VSM 有效 |

其中 \`shadow.camera\` 的理解要点：**DirectionalLight 的阴影相机是一个正交相机，left/right/top/bottom 就是它的取景框**。取景框里装的东西越多，同样的 1024 像素摊到越大的面积上，阴影就越糊。很多"阴影太糊"的问题，答案不是加 mapSize，而是**把取景框收小到只罩住主角**。

## 主演示代码逐段讲解

1. **三件套**：renderer 开启 + \`PCFSoftShadowMap\`、\`light.castShadow\`、三个几何体 castShadow、地面 receiveShadow——注意方块同时 cast+receive（方块自己的暗面也接收别处投来的影子）
2. **mapSize.set(1024, 1024)**：比默认 512 清晰一档。试着改成 256，立刻能看到锯齿
3. **shadow.camera 六个面**：±6 的取景框刚好罩住三个物体；near 0.5 / far 20 收紧深度范围
4. **bias = -0.0005**：抵消精度误差。可以注释掉它运行一次，观察球和方块底部的"条纹粉刺"
5. **animate 里光源绕圈**：阴影方向实时跟随光源，这是理解"阴影 = 光的缺席"的最直观教材——注意影子的形状是物体的"侧投影"，永远背向光源拉伸

## 常见坑与排障

- **完全没有阴影**：按三开关清单逐项检查；另外 MeshBasicMaterial 的物体不会接收阴影（它根本不算光照）
- **阴影 acne（条纹）**：bias 调负一点（-0.0001 ~ -0.001 之间试）；细几何（细杆、薄板）优先用 normalBias 0.02~0.05
- **阴影" peter-panning"（影子跟物体脚部分离）**：bias 调过头了，往回收一点
- **阴影边缘大块马赛克**：mapSize 太低或 shadow.camera 范围太大。先收范围，再考虑加分辨率
- **PointLight 阴影特别卡**：点光源要向 6 个方向各拍一张深度图（立方体阴影），成本是平行光的 6 倍，移动端慎用
- **影子太黑没层次**：真实阴影不是纯黑的（有环境反弹光）。降低环境光的同时给暗部补一盏不投影的 Fill 光即可

> 💡 **小贴士**：一套稳妥的初始配置——\`PCFSoftShadowMap\` + mapSize 2048 + 取景框贴着主角 + bias -0.0003 + normalBias 0.02，90% 的场景直接可用。

> 🎯 **练习**：(1) 拖动"光源高度"滑块从 6 降到 1.5，观察影子如何变长变硬——正午 vs 黄昏；(2) 把代码里 mapSize 改成 128，运行看看马赛克有多夸张；(3) 把 bias 改成 0，找一找方块底面的条纹 acne；再改成 -0.01 看影子"脱脚"（peter-panning），体会 bias 是在两个 artifact 之间走钢丝。`,
      demoCode: SHADOW_CODE,
      params: [
        { key: 'lightAngle', label: '光源角度', min: -3.14, max: 3.14, step: 0.1, default: 0.7, group: '光源' },
        { key: 'lightHeight', label: '光源高度', min: 1.5, max: 10, step: 0.5, default: 6, group: '光源' },
      ],
      initialCamera: { position: [0, 3.5, 7], target: [0, 0.5, 0] },
      difficulty: 3,
      estimatedMinutes: 25,
    },
  ],
}
