import type { IChapter } from './types'

const PARTICLE_CODE = `// ============================================================
// 【总览】实战项目：2000 粒子"星云"
// 本例综合运用前五章知识：
//   - 第4章 BufferGeometry：手动填充 position/color/size 顶点数组
//   - 第4章 Points：全部粒子只用 1 个对象、1 次 draw call
//   - 第3章 AdditiveBlending：加法混合制造"发光感"
//   - 第5章 动画循环 + 缓动插值：呼吸脉动 + 鼠标跟随旋转
// ============================================================

// ---- 第 1 步：搭建三大件（Scene / Camera / Renderer）----
const scene = new THREE.Scene()
// 深空色背景：越暗越能衬托加法混合产生的"发光"粒子
scene.background = new THREE.Color(0x050810)
// 透视相机：FOV 60°，宽高比 1（正方形画布），近/远裁剪面 0.1~100
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
// 相机后移 8 单位，让半径 2~5 的星云完整进入视野
camera.position.set(0, 0, 8)
const renderer = new THREE.WebGLRenderer({ antialias: true })
// 匹配设备像素比：高分屏（Retina）上粒子边缘不发虚
renderer.setPixelRatio(window.devicePixelRatio)

// 粒子数量：2000 是"效果够看 + 每帧 CPU 更新顶点不卡"的平衡点
// （每帧要遍历全部粒子做脉动计算，数量翻倍 CPU 开销也翻倍）
const COUNT = 2000

// ---- 第 2 步：手动构建粒子数据（BufferGeometry 的本质就是这些数组）----
// 每个粒子 3 个 float（x/y/z），一次性分配，避免循环内 new 触发 GC
const positions = new Float32Array(COUNT * 3) // 顶点位置
const colors = new Float32Array(COUNT * 3)    // 顶点颜色（配合 vertexColors）
const sizes = new Float32Array(COUNT)         // 每粒子尺寸（自定义属性备用）
const velocities = new Float32Array(COUNT * 3) // 预留的速度数组（本例未用于更新）

for (let i = 0; i < COUNT; i++) {
  const i3 = i * 3 // 该粒子在 Float32Array 中的起始下标

  // --- 球形均匀分布（经典技巧）---
  const r = 2 + Math.random() * 3 // 半径 2~5：星云"壳层"厚度
  const theta = Math.random() * Math.PI * 2 // 经度角：0~2π 直接均匀取
  // 关键技巧：先在 [-1,1] 均匀取余弦值再反算角度。
  // 若 phi 直接用 random()*π，粒子会在两极堆积（纬度圈周长不同）；
  // acos(2u-1) 让每单位球面积落点概率相等，才是真正的球面均匀分布。
  const phi = Math.acos(2 * Math.random() - 1)
  // 球坐标 → 直角坐标公式
  positions[i3] = r * Math.sin(phi) * Math.cos(theta)     // x
  positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta) // y
  positions[i3 + 2] = r * Math.cos(phi)                   // z

  // --- 颜色：紫到青的渐变，保证星云色调统一 ---
  const hue = 0.6 + Math.random() * 0.25 // HSL 色相限制在 0.6~0.85（青→紫）
  // HSL 转 RGB：饱和度 0.8 色彩鲜明，亮度 0.6 配合加法混合不过曝
  const color = new THREE.Color().setHSL(hue, 0.8, 0.6)
  colors[i3] = color.r
  colors[i3 + 1] = color.g
  colors[i3 + 2] = color.b

  // 每粒子随机基础尺寸（差异让星云更"碎"更自然）
  sizes[i] = 0.02 + Math.random() * 0.04

  // 初始速度：三轴各取 ±0.005 的微小随机值（预留，本例未消费）
  velocities[i3] = (Math.random() - 0.5) * 0.01
  velocities[i3 + 1] = (Math.random() - 0.5) * 0.01
  velocities[i3 + 2] = (Math.random() - 0.5) * 0.01
}

// ---- 第 3 步：组装 BufferGeometry ----
const geo = new THREE.BufferGeometry()
// 把裸数组包装成 BufferAttribute 挂到几何体上，GPU 才能读取
// 第二个参数 3 = 每个顶点占 3 个 float（itemSize）
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1))

// ---- Points 材质：粒子的"皮肤" ----
const mat = new THREE.PointsMaterial({
  size: 0.08,             // 粒子基础尺寸（世界单位）
  vertexColors: true,     // 启用顶点颜色：每个粒子可用自己的 color
  transparent: true,      // 开启透明：混合模式生效的前提
  opacity: 0.8,           // 整体透明度：略降避免重叠区瞬间过曝
  blending: THREE.AdditiveBlending, // 加法混合：新颜色 = 原颜色 + 粒子颜色，
                                    // 重叠处越叠越亮 → 人眼觉得"在发光"
  sizeAttenuation: true,  // 近大远小：开启后粒子有透视纵深感
})

// 一个 Points 对象承载全部 2000 个粒子 —— 只有 1 次 draw call
const particles = new THREE.Points(geo, mat)
scene.add(particles)

// ---- 第 4 步：中心"恒星" ----
// MeshBasicMaterial 不受光照、永远是纯亮色，配合外围加法混合粒子像发光核心
const core = new THREE.Mesh(
  new THREE.SphereGeometry(0.4, 32, 32), // 半径 0.4，32x32 分段足够圆滑
  new THREE.MeshBasicMaterial({ color: 0xa78bfa })
)
scene.add(core)

// ---- 第 5 步：鼠标交互（第5章知识：NDC 坐标 + 缓动插值）----
const mouse = new THREE.Vector2() // 归一化设备坐标（NDC），范围 [-1, 1]
let targetRotX = 0 // 鼠标期望的旋转角（目标值）
let targetRotY = 0
let rotX = 0, rotY = 0 // 当前实际旋转角（每帧向目标值靠近）

const canvas = renderer.domElement
canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect()
  // 屏幕像素坐标 → NDC：x 映射到 [-1,1]，y 因屏幕坐标向下增长需取反
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  // 鼠标位置映射为期望旋转角（系数 0.5/0.3 控制跟随幅度，垂直方向更小避免翻转感）
  targetRotY = mouse.x * 0.5
  targetRotX = mouse.y * 0.3
})

// ---- 渲染循环：每帧更新数据并重绘 ----
let t = 0 // 全局时间累积量
function animate() {
  requestAnimationFrame(animate) // 下一帧继续调用自身（与浏览器刷新率同步）
  t += 0.008 // 时间步进：决定整体动画速度

  // 缓动插值（lerp）：每帧只追上差距的 3% → 旋转顺滑不生硬
  rotX += (targetRotX - rotX) * 0.03
  rotY += (targetRotY - rotY) * 0.03
  // 粒子云与核心同步旋转，保持整体感
  particles.rotation.x = rotX
  particles.rotation.y = rotY
  core.rotation.x = rotX
  core.rotation.y = rotY

  // ---- 粒子呼吸效果：直接改写 position 数组 ----
  const posAttr = geo.attributes.position
  const arr = posAttr.array // 拿到底层数组引用，在原位修改
  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3
    // 沿法线方向（即粒子到原点方向）微小脉动：
    const x = arr[i3], y = arr[i3 + 1], z = arr[i3 + 2]
    // 求当前点到原点的距离（即径向长度）
    const len = Math.sqrt(x * x + y * y + z * z)
    // 脉动系数：i * 0.01 让波沿粒子序号传播，形成"呼吸"层次感而非齐涨齐缩
    const pulse = 1 + Math.sin(t * 2 + i * 0.01) * 0.05
    // (x/len)*len 就是 x 本身，整体乘 pulse = 沿径向等比缩放
    arr[i3] = (x / len) * len * pulse
    arr[i3 + 1] = (y / len) * len * pulse
    arr[i3 + 2] = (z / len) * len * pulse
  }
  // 关键！改完数组必须置 needsUpdate，否则 GPU 不知道数据变了、画面不动
  posAttr.needsUpdate = true

  // 核心脉动：半径按正弦 ±10% 缩放，与粒子呼吸节奏错开（t*3 vs t*2）
  core.scale.setScalar(1 + Math.sin(t * 3) * 0.1)

  renderer.render(scene, camera) // 本帧渲染
}

// ---- resize 机制：保持正方形画布并居中 ----
function resize() {
  // 取窗口短边 - 40px 边距，保证正方形画布在任何窗口比例下都完整可见
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1 // 画布恒为正方形，宽高比固定为 1
  camera.updateProjectionMatrix() // 改了 aspect 后必须重算投影矩阵
}
window.addEventListener('resize', resize)

// 把画布挂到页面并做基础排版（居中、无默认边距、背景同色）
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#050810'
resize() // 初次尺寸设定
animate() // 启动渲染循环
`.trim()

const PERF_CODE = `// ============================================================
// 【总览】性能优化实验台：draw call、geometry/material 复用、InstancedMesh
// 本例是第六章"性能优化"核心演示，对应本章知识点：
//   - draw call 是性能第一关键词：N 个 Mesh = N 次 draw call
//   - 共享 geometry/material：同一份 BoxGeometry/材质可被无限复用
//   - InstancedMesh + setMatrixAt：把 N 次绘制压成 1 次 draw call
//   - mulberry32 固定种子随机：切换渲染方式时布局不变，对比才公平
// HUD 实时显示 FPS / 对象数 / draw call 数，用数据验证结论
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// 雾效：远处方块融入背景色，弱化实验台边缘、聚焦主体
scene.fog = new THREE.Fog(0x0b0f1a, 20, 60) // 近 20 开始起雾，60 完全雾化

// 相机：远平面 200 足够容纳整个方块城
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200)
camera.position.set(24, 18, 30) // 斜上方俯视，能同时看清布局与立体感
camera.lookAt(0, 0, 0)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏下边缘更清晰

// ---- 灯光：环境光打底 + 平行光塑形（Standard 材质必需光照）----
scene.add(new THREE.AmbientLight(0xffffff, 0.35)) // 环境光：保证背光面不死黑
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(10, 20, 8) // 光源方向决定明暗分界，斜射更有立体感
scene.add(dir)

// 所有方块挂在 cityGroup 下，方便整体旋转 / 整体清空重建
const cityGroup = new THREE.Group()
scene.add(cityGroup)

// 共享的 geometry —— 全部方块复用同一个 BoxGeometry（只占一份显存）
const sharedGeo = new THREE.BoxGeometry(1, 1, 1)

// ---- FPS/draw call 统计 HUD：普通 DOM 元素叠加在画布上 ----
// pointer-events:none 让 HUD 不挡住鼠标；white-space:pre 支持 \\n 换行
const hud = document.createElement('div')
hud.style.cssText = 'position:fixed;top:8px;left:8px;font:12px/1.6 monospace;color:#7dd3fc;background:rgba(0,0,0,0.5);padding:4px 8px;border-radius:4px;pointer-events:none;white-space:pre;'

let drawCallMeshes = 0 // 当前模式下"方块产生的网格 draw call 数"，用于 HUD 展示
// 记录当前共享材质，重建时用于区分"要释放的独立材质"（共享的不重复 dispose）
let activeSharedMat = null

// 可调参数（默认值）—— 由主演示参数通过 PARAMS 注入覆盖
let cfg = {
  count: 1500,        // 方块数量：1500 已能看出普通 Mesh 与实例化的 FPS 差距
  sharedMat: true,    // 是否共享材质（false = 每个方块独立材质）
  instancing: true,   // 是否用 InstancedMesh 实例化渲染
  rotate: 0.2,        // 旋转速度
}

// 重建场景：参数变化时调用（先清理旧对象，再按新参数重建）
function rebuild() {
  // 清空旧对象（并释放独立材质，避免显存泄漏）。
  // 倒序遍历：边遍历边 remove 不影响未处理元素的下标
  for (let i = cityGroup.children.length - 1; i >= 0; i--) {
    const obj = cityGroup.children[i]
    // 只 dispose 独立材质；共享材质由下方统一释放，避免重复 dispose
    if (obj.material && obj.material !== activeSharedMat) obj.material.dispose()
    cityGroup.remove(obj)
  }
  if (activeSharedMat) activeSharedMat.dispose() // "谁 new 谁 dispose"

  // 每次重建都新建共享材质，并更新引用记录
  const sharedMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6, metalness: 0.1 })
  activeSharedMat = sharedMat

  if (cfg.instancing) {
    // ---- 实例化渲染：1 个 draw call 画完所有方块 ----
    // 构造时指定 geometry/材质/实例数，GPU 一次绘制全部实例
    const im = new THREE.InstancedMesh(sharedGeo, sharedMat, cfg.count)
    const m = new THREE.Matrix4()      // 临时矩阵，写入实例矩阵用
    const dummy = new THREE.Object3D() // 借 Object3D 计算矩阵，比手写 Matrix4.compose 直观
    const rnd = mulberry32(42) // 固定种子，参数变化时布局不乱跳（对比公平的前提）
    for (let i = 0; i < cfg.count; i++) {
      // x/z 用 floor 对齐到整数格 + 0.5 居中；y 在 0.5~4.5 随机（方块半高离地）
      dummy.position.set(
        Math.floor(rnd() * 20) - 10 + 0.5,
        rnd() * 4 + 0.5,
        Math.floor(rnd() * 20) - 10 + 0.5
      )
      dummy.scale.set(0.8, rnd() * 2 + 0.5, 0.8) // 高度 0.5~2.5 随机，错落有致
      dummy.updateMatrix() // 把 position/scale 烘进 matrix（不调用则矩阵过期）
      m.copy(dummy.matrix)   // 复制矩阵
      im.setMatrixAt(i, m)   // 写入第 i 个实例的变换矩阵
    }
    // 与 BufferAttribute 一样：改完实例矩阵必须置 needsUpdate
    im.instanceMatrix.needsUpdate = true
    cityGroup.add(im)
    drawCallMeshes = 1 // 整个方块城只产生 1 次 draw call
  } else {
    // ---- 普通方式：每个方块一个 Mesh = 一个 draw call ----
    // 同样使用固定种子 42：与实例化模式生成完全相同的布局，便于对比
    const rnd = mulberry32(42)
    for (let i = 0; i < cfg.count; i++) {
      // 三元切换共享/独立材质：独立材质演示"每方块 new 一个材质"的浪费
      // （显存占用暴涨，且材质不同导致引擎无法合批）
      const mat = cfg.sharedMat
        ? sharedMat
        : new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }) // 独立材质：浪费
      const mesh = new THREE.Mesh(sharedGeo, mat) // geometry 依然共享（正确做法）
      // 布局公式与实例化分支完全一致（同一随机序列）
      mesh.position.set(
        Math.floor(rnd() * 20) - 10 + 0.5,
        rnd() * 4 + 0.5,
        Math.floor(rnd() * 20) - 10 + 0.5
      )
      mesh.scale.set(0.8, rnd() * 2 + 0.5, 0.8)
      cityGroup.add(mesh)
    }
    drawCallMeshes = cfg.count // N 个 Mesh = N 次 draw call（HUD 会显示巨大数字）
  }
}

// 固定种子随机数（种子相同 → 序列相同，可复现）。
// 用位运算实现 PRNG：比 Math.random() 慢一点，但可复现 —— 程序化生成的基础设施
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0 // 种子自增（|0 强制 32 位整数运算）
    let t = Math.imul(a ^ (a >>> 15), 1 | a) // imul = 32 位乘法（防精度丢失）
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t // 混合位，增大随机性
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 // 映射到 [0,1) 浮点数
  }
}

// ---- 参数机制：沙箱注入的 PARAMS 对象 + onParamChange 回调 ----
// 参数变化 → 沙箱调用 onParamChange 注册的 applyParams → 读取最新 PARAMS → rebuild
function applyParams() {
  if (typeof PARAMS !== 'undefined') { // 沙箱可能未注入参数，需判空保护
    cfg.count = Math.floor(PARAMS.count ?? 1500)      // ?? 提供默认值兜底
    cfg.sharedMat = (PARAMS.isSharedMaterial ?? true)     // 参数是 0/1 数字，转布尔
    cfg.instancing = (PARAMS.isInstancing ?? true)   // 同上
    cfg.rotate = PARAMS.rotate ?? 0.2
    rebuild() // 参数变了就整城重建（规模/材质/渲染方式都属于结构变化）
  }
}
applyParams() // 首次执行：按初始 PARAMS 建城
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- FPS 统计：帧计数法 ----
let frames = 0                       // 本统计窗口内已渲染帧数
let lastTime = performance.now()     // 窗口起点时间（performance.now 精度高于 Date.now）

function animate() {
  requestAnimationFrame(animate) // 每帧自调度，与浏览器刷新率同步
  // 整城绕 Y 轴慢转：cfg.rotate 作倍率，参数可调（0 = 停转方便观察）
  cityGroup.rotation.y += 0.005 * cfg.rotate

  frames++ // 每渲染一帧计 1
  const now = performance.now()
  if (now - lastTime >= 1000) { // 每满 1000ms 结算一次，避免数字疯狂跳动
    const fps = Math.round((frames * 1000) / (now - lastTime)) // 帧数换算为 FPS
    // HUD 文案：FPS、对象数、draw call 数、当前渲染方式一目了然
    hud.textContent =
      'FPS: ' + fps +
      '\\n对象数: ' + cfg.count +
      '\\n网格 draw call: ' + drawCallMeshes +
      '\\n方式: ' + (cfg.instancing ? 'InstancedMesh' : (cfg.sharedMat ? '共享材质 Mesh' : '独立材质 Mesh'))
    frames = 0    // 重置计数器，开启下一个统计窗口
    lastTime = now
  }
  renderer.render(scene, camera)
}

// ---- resize 机制：与粒子例相同的正方形画布策略 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 40px 边距
  renderer.setSize(s, s)
  camera.aspect = 1 // 恒为正方形画布
  camera.updateProjectionMatrix() // aspect 变化后必须重算投影矩阵
}
window.addEventListener('resize', resize)

// 挂载画布 + 居中排版 + 挂载 HUD 统计面板
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
document.body.appendChild(hud) // HUD 叠加在画布左上角（position:fixed）
resize() // 初次设定尺寸
animate() // 启动渲染循环
`.trim()

const CITY_CODE = `// ============================================================
// 【总览】程序化生成 3D 小城市：随机 + 规则 = 无限城市
// 本例综合演示第六章程序化生成思路，对应本章知识点：
//   - mulberry32 固定种子随机：一颗种子一座城，可复现可分享
//   - 街区布局规则：格子化街区 + 道路网格 + 中心广场 + CBD 高度衰减
//   - 共享 geometry + scale：全城楼体复用同一个 BoxGeometry
//   - 窗户 InstancedMesh 合批：亮/暗窗各 1 个 draw call 画完几万扇窗
//   - Fog 雾效 + Basic 材质亮窗：夜景氛围的两件法宝
// ============================================================

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0a0e1a)
// 雾效：远处楼宇融入雾色。雾色必须与背景色一致，否则地平线"穿帮"；
// near=30/far=90 恰好盖住城市半径，边缘渐隐不死板
scene.fog = new THREE.Fog(0x0a0e1a, 30, 90)

// 相机：远平面 300 容纳最大规模城市（size 18 时边长约 100）
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300)
camera.position.set(30, 26, 38) // 高位斜视，初始即有航拍感
camera.lookAt(0, 4, 0)          // 注视点略高于地面（y=4），天际线更醒目

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// ---- 灯光：冷色环境光 + 暖色平行光（模拟黄昏/夜景的城市天光）----
// 冷蓝环境光 = 夜空散射；暖橙平行光 = 低角度夕阳/城市光污染
scene.add(new THREE.AmbientLight(0x334466, 0.8))
const sun = new THREE.DirectionalLight(0xffaa66, 1.5)
sun.position.set(-20, 30, 10) // 低角度斜射：楼体侧面被染色，立体感强
scene.add(sun)

// 整座城市挂在一个 Group 下，方便整体清空重建
const city = new THREE.Group()
scene.add(city)

// 固定种子随机数：同一颗种子 → 同一座城市（程序化生成的可复现性）。
// 种子 2024 写死在 rebuild 内部：调参重建时布局不变，只变规模/高度
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0 // 种子自增（|0 保证 32 位整数运算）
    let t = Math.imul(a ^ (a >>> 15), 1 | a) // imul 32 位乘法防精度丢失
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t // 位混合增强随机性
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 // 归一化到 [0,1)
  }
}

// ---- 共享 geometry / material —— 全城几万个窗户面片也不怕 ----
// 楼、窗、道路全用这一个单位盒子，靠 scale 变形，显存只占一份
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const roadMat = new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.9 }) // 沥青路面：高粗糙不反光
const groundMat = new THREE.MeshStandardMaterial({ color: 0x10141f, roughness: 1 }) // 地面：完全哑光
// 建筑材质按色调准备几种，避免每栋楼一个材质
// 4 种是"多样性 vs 合批"的折中：全同太假，每栋一个又拖性能
const buildingMats = []
for (let i = 0; i < 4; i++) {
  buildingMats.push(new THREE.MeshStandardMaterial({
    // 同色相微调亮度/饱和度：楼群统一夜色调，又有细微层次
    color: new THREE.Color().setHSL(0.6 + i * 0.02, 0.15, 0.18 + i * 0.04),
    roughness: 0.7,
    metalness: 0.2,
  }))
}
// 窗户发光材质（MeshBasicMaterial 不受光照，像亮着的灯）。
// 亮窗暖黄 0xffd977 像灯光；暗窗深蓝灰 0x2a3348 像未点灯的玻璃
const windowMat = new THREE.MeshBasicMaterial({ color: 0xffd977 })
const windowOffMat = new THREE.MeshBasicMaterial({ color: 0x2a3348 })

// 生成参数（由主演示参数通过 PARAMS 覆盖）
let cfg = {
  size: 12,        // 城市格子数（size x size 个街区）：12x12=144 街区已是效果/性能甜点
  maxHeight: 14,   // 最高楼高（中心区实际高度，边缘会自动衰减）
  density: 0.8,    // 街区盖楼概率：0.8 密集城区感，0.3 则像郊区
  windows: 1,      // 是否显示窗户（关掉可对比窗户合批的开销）
}

// ---- 重建函数：参数变化时整城推倒重来 ----
function rebuild() {
  // 清理旧城：倒序遍历边 remove，下标不乱
  for (let i = city.children.length - 1; i >= 0; i--) city.remove(city.children[i])

  // 每次重建都用同一颗种子 → 城市布局完全一致，调参只改规模/高度
  const rnd = mulberry32(2024)
  const blockSize = 4     // 每个街区 4 单位
  const roadW = 1.2       // 道路宽度

  // 地面：城市总边长 = 格子数 × (街区宽 + 路宽)，PlaneGeometry 再外扩 20 露出地平线
  const total = cfg.size * (blockSize + roadW)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(total + 20, total + 20), groundMat)
  ground.rotation.x = -Math.PI / 2 // Plane 默认竖直，转 -90° 平铺为地面
  city.add(ground)

  // ---- 窗户策略：先收集位置数组，后用 InstancedMesh 批量渲染 ----
  // 所有亮窗 1 个 draw call，暗窗 1 个 draw call —— 上万扇窗也只有 2 次绘制
  const winPositions = []  // 亮窗坐标列表 [x,y,z]
  const winOffPositions = [] // 暗窗坐标列表
  const buildings = []    // 楼体参数列表（先记录后建 Mesh）

  // ---- 双层循环铺街区：每个格子独立决定"是否盖楼、多高、多胖" ----
  for (let gx = 0; gx < cfg.size; gx++) {
    for (let gz = 0; gz < cfg.size; gz++) {
      // 规则 1：中心街区强制留空做广场（规则优先于随机的例子）
      const isCenter = gx === Math.floor(cfg.size / 2) && gz === Math.floor(cfg.size / 2)
      // 规则 2：非中心格按密度概率盖楼（随机性的来源）
      if (!isCenter && rnd() < cfg.density) {
        // 规则 3：距中心越近楼越高（CBD 效应）。
        // 把格子坐标换算为以城市中心为原点，再归一化到 0~1
        const cx = gx - cfg.size / 2 + 0.5
        const cz = gz - cfg.size / 2 + 0.5
        const distC = Math.sqrt(cx * cx + cz * cz) / (cfg.size / 2) // 0(中心)~1(边缘)
        // 高度上限随距离线性衰减到 30%（×0.7），+2 保证边缘至少有小楼；
        // 中心摩天、边缘平房 → 天际线立刻真实
        const maxH = cfg.maxHeight * (1 - distC * 0.7) + 2

        // 楼高在 [1, 1+maxH] 随机；宽深占街区 55%~90%，留出楼间距
        const h = 1 + rnd() * maxH
        const w = blockSize * (0.55 + rnd() * 0.35)
        const d = blockSize * (0.55 + rnd() * 0.35)
        // 材质从预制的 4 种里随机挑一种（注意 rnd() 调用顺序影响布局）
        buildings.push({ gx, gz, w, h, d, mat: buildingMats[Math.floor(rnd() * 4)] })

        // ---- 计算这栋楼的窗户位置（先收集，不建 Mesh）----
        // 格子索引 → 世界坐标：减 total/2 让城市居中于原点
        const bx = gx * (blockSize + roadW) - total / 2 + blockSize / 2
        const bz = gz * (blockSize + roadW) - total / 2 + blockSize / 2
        const floors = Math.floor(h / 1.2) // 每层按 1.2 单位层高换算楼层数
        for (let f = 1; f <= floors; f++) {
          const fy = f * 1.1 // 该层窗户的 y 高度（层间距 1.1，比层高略小）
          for (let s = 0; s < 4; s++) { // 四个朝面各铺一圈窗
            // 每层每面 2 扇窗：k = -1/+1 在面上左右对称分布
            for (let k = -1; k <= 1; k += 2) {
              const off = k * w * 0.22   // 前后面窗户的横向偏移
              const off2 = k * d * 0.22  // 左右面窗户的纵向偏移
              let px, py = fy, pz
              // ±0.02：窗户沿法线方向略微抬出墙面，防止与墙面 z-fighting 闪烁
              if (s === 0) { px = bx + off; pz = bz + d / 2 + 0.02 }        // 南面
              else if (s === 1) { px = bx + off; pz = bz - d / 2 - 0.02 }   // 北面
              else if (s === 2) { px = bx + w / 2 + 0.02; pz = bz + off2 }  // 东面
              else { px = bx - w / 2 - 0.02; pz = bz + off2 }               // 西面
              // 规则 4：40% 概率亮灯 —— 随机亮/灭是夜景城市的生命感来源
              if (rnd() < 0.4) winPositions.push([px, py, pz])
              else winOffPositions.push([px, py, pz])
            }
          }
        }
      }
    }
  }

  // ---- 楼体：共享 geometry，用 scale 控制长宽高（不复制几何体）----
  for (const b of buildings) {
    const m = new THREE.Mesh(boxGeo, b.mat)
    // y = h/2：单位盒子的几何中心在原点，抬半高让楼"坐"在地面上
    m.position.set(
      b.gx * (blockSize + roadW) - total / 2 + blockSize / 2,
      b.h / 2,
      b.gz * (blockSize + roadW) - total / 2 + blockSize / 2
    )
    m.scale.set(b.w, b.h, b.d) // 1x1x1 盒子缩放成任意长宽高的楼
    city.add(m)
  }

  // ---- 窗户：InstancedMesh 合批（本例性能关键）----
  if (cfg.windows > 0.5 && winPositions.length > 0) {
    // 亮窗：一个 InstancedMesh 装下全部亮窗
    const winOn = new THREE.InstancedMesh(boxGeo, windowMat, winPositions.length)
    const dummy = new THREE.Object3D() // 借 Object3D 计算变换矩阵
    winPositions.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]) // 窗户中心 = 收集时的坐标
      dummy.scale.set(0.35, 0.5, 0.06)     // 薄片状：宽 0.35 高 0.5 厚 0.06
      dummy.updateMatrix() // 烘焙 position/scale 进矩阵
      winOn.setMatrixAt(i, dummy.matrix) // 写入第 i 个实例矩阵
    })
    city.add(winOn)

    // 暗窗：同样的流程，第二个 InstancedMesh（材质不同必须分开合批）
    const winOff = new THREE.InstancedMesh(boxGeo, windowOffMat, winOffPositions.length)
    winOffPositions.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2])
      dummy.scale.set(0.35, 0.5, 0.06)
      dummy.updateMatrix()
      winOff.setMatrixAt(i, dummy.matrix)
    })
    city.add(winOff)
  }

  // ---- 道路：贯穿城市的十字网格（用细长盒子模拟）----
  for (let i = 0; i <= cfg.size; i++) {
    // 第 i 条路的位置：格距累加 - 居中偏移 - 半路宽（落在街区缝隙中央）
    const pos = i * (blockSize + roadW) - total / 2 - roadW / 2
    // 横向道路：沿 X 轴拉长的薄条（长 × 高 0.05 × 宽 roadW）
    const hRoad = new THREE.Mesh(boxGeo, roadMat)
    hRoad.position.set(0, 0.02, pos) // y=0.02 微微抬出地面，防止与地面 z-fighting
    hRoad.scale.set(total + roadW, 0.05, roadW)
    city.add(hRoad)
    // 纵向道路：同样的薄条转 90°（长宽对调）
    const vRoad = new THREE.Mesh(boxGeo, roadMat)
    vRoad.position.set(pos, 0.02, 0)
    vRoad.scale.set(roadW, 0.05, total + roadW)
    city.add(vRoad)
  }
}

// ---- 参数机制：参数变化 → onParamChange 回调 → 重读 PARAMS → rebuild ----
function applyParams() {
  if (typeof PARAMS !== 'undefined') { // 沙箱未注入参数时跳过（保护独立运行）
    cfg.size = Math.floor(PARAMS.size ?? 12)      // ?? 默认值兜底
    cfg.maxHeight = PARAMS.maxHeight ?? 14
    cfg.density = PARAMS.density ?? 0.8
    cfg.windows = PARAMS.isWindowsVisible ?? true
    rebuild() // 规模/密度属于结构变化，必须整城重建
  }
}
applyParams() // 首次建城
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 环绕动画：城市不动、相机绕圈（展示类场景的惯用手法）----
let t = 0 // 相机轨道参数（也是时间）
function animate() {
  requestAnimationFrame(animate) // 每帧自调度
  t += 0.002 // 极慢的角速度：慢慢欣赏，不晕
  // 轨道半径 38 上下浮动 ±4：距离有呼吸感，像无人机在盘旋
  const r = 38 + Math.sin(t * 2) * 4
  // 圆轨道参数方程 x=cos·r, z=sin·r；高度 22 上下 ±5 起伏（与半径波动错拍）
  camera.position.set(Math.cos(t) * r, 22 + Math.sin(t * 3) * 5, Math.sin(t) * r)
  camera.lookAt(0, 4, 0) // 始终注视城市中心略高处
  renderer.render(scene, camera)
}

// ---- resize 机制：正方形画布 + 居中，三个示例统一策略 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 40px 边距
  renderer.setSize(s, s)
  camera.aspect = 1 // 正方形画布宽高比恒为 1
  camera.updateProjectionMatrix() // 投影矩阵随 aspect 更新
}
window.addEventListener('resize', resize)

// 挂载画布并居中排版，背景色与场景一致形成"无缝"观感
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0a0e1a'
resize() // 初次设定尺寸
animate() // 启动环绕动画
`.trim()

export const ch06: IChapter = {
  id: 'ch06',
  title: '第六章：实战项目',
  description: '粒子系统：综合运用所有知识',
  icon: 'Sparkles',
  sections: [
    {
      id: 'ch06-sec01',
      title: '6.1 粒子系统实战',
      chapterId: 'ch06',
      content: `## 综合实战：2000 粒子星云

恭喜你走到了实战章节！这一节我们把前面五章学的知识**全部**整合起来，从零做一个可交互的粒子星云。这不是照抄示例 —— 而是像真正做项目一样：先拆目标，再回顾工具箱，然后一步步实现，最后排障与扩展。

### 一、项目目标拆解

拿到"粒子星云"这个需求，先把它翻译成可执行的技术清单：

| 目标 | 技术方案 | 涉及章节 |
|------|---------|---------|
| 2000 个粒子同时渲染且流畅 | 一个 \`BufferGeometry\` + 一个 \`Points\` 对象（1 次 draw call） | 第 4 章 |
| 每个粒子颜色不同 | 顶点颜色 \`vertexColors: true\` + color 属性 | 第 4 章 |
| 粒子"呼吸"脉动 | 每帧改 position 数组 + \`needsUpdate\` | 第 5 章 |
| 整体随鼠标轻微转动 | mousemove 事件 + 缓动插值 | 第 5 章 |
| 发光感 | \`AdditiveBlending\` 加法混合 | 第 3 章 |

> 💡 **小贴士**：做任何 3D 项目的第一步都是这样的"需求 → 技术映射"表。它能帮你确认没有知识盲区，写代码时也不会迷路。

### 二、用到的知识点回顾

**1. BufferGeometry 是粒子的"骨架"**

第四章讲过：几何体的本质是顶点缓冲区。粒子系统里我们不加载模型，而是**手动填数组**：

- \`positions\`：Float32Array，每 3 个数一个粒子坐标
- \`colors\`：Float32Array，每 3 个数一个 RGB
- \`sizes\`：Float32Array，每个粒子一个尺寸

用 \`geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))\` 挂到几何体上，GPU 就能读到。

**2. Points + PointsMaterial 是粒子的"皮肤"**

\`Points\` 是 Three.js 的点渲染模式：不做三角形光栅化，每个顶点直接画成一个方形/圆形色块。\`sizeAttenuation: true\` 让近处的粒子大、远处的粒子小 —— 透视感就来了。

先在正文里做个最小实验 —— 不管粒子是 100 还是 3000，一个 \`Points\` 对象始终只产生 1 次 draw call：

\`\`\`demo
ch06-demo-points-scale
\`\`\`

**3. AdditiveBlending 是"廉价的光"**

加法混合：新像素颜色 = 原颜色 + 粒子颜色。粒子重叠处会越来越亮，接近白色 —— 人眼会觉得"在发光"。一个 \`blending: THREE.AdditiveBlending\` 就搞定，完全不需要贴图和后处理。

眼见为实 —— 下面两团完全相同的粒子，只有混合模式不同：

\`\`\`demo
ch06-demo-blending-mode
\`\`\`

**4. 缓动插值是"顺滑的秘诀"**

第五章交互里学过的公式：

\`\`\`js
current += (target - current) * 0.03
\`\`\`text

鼠标一动，星云不会瞬间转到目标角度，而是每帧追上 3% 的差距 —— 这就是所有"跟手感"的底层公式。

### 三、实现步骤分解

**第 1 步：搭舞台（三大件）**

Scene + PerspectiveCamera + Renderer，背景设成比默认更深的 \`0x050810\`，让发光粒子更突出。

**第 2 步：生成粒子数据（对应代码 for 循环段）**

球形均匀分布有个经典技巧：

\`\`\`js
const theta = Math.random() * Math.PI * 2
const phi = Math.acos(2 * Math.random() - 1)  // 关键！
\`\`\`text

如果 \`phi\` 直接用 \`Math.random() * Math.PI\`，粒子会在两极堆积（因为纬度圆周长不同）。先在 [-1,1] 均匀取余弦值再反算角度，才是真正的球面均匀分布。

两极堆积到底长什么样？左右两球一对比就懂了：

\`\`\`demo
ch06-demo-sphere-uniform
\`\`\`

颜色用 \`setHSL(hue, 0.8, 0.6)\`，hue 限制在 0.6~0.85（青到紫），保证星云色调统一。

**第 3 步：组装 Points（对应 setAttribute 段）**

三个数组分别挂成属性，材质开 \`vertexColors\` + \`AdditiveBlending\`，一个 \`Points\` 装下全部 2000 个粒子。

**第 4 步：中心发光核（对应 core 段）**

一个 \`MeshBasicMaterial\` 球放在中心 —— Basic 材质不受光照，永远纯亮色，配合外围加法混合的粒子，像一颗恒星。

**第 5 步：鼠标交互 + 呼吸动画（对应 animate 段）**

- 鼠标 NDC 坐标 → 目标旋转角 → 缓动跟随
- 每帧对每个粒子沿其到原点方向乘一个 \`1 + sin(t + i * 0.01) * 0.05\` 的脉动系数，波沿粒子序号传播，形成"呼吸"的层次感
- 改完数组记得 \`posAttr.needsUpdate = true\`，否则 GPU 不知道数据变了

### 四、常见坑与排障

| 症状 | 原因 | 解法 |
|------|------|------|
| 粒子是丑方块 | 没有贴图且默认就是方块 | 加圆形贴图 + \`alphaTest\`，或接受方块美学 |
| 改了数组画面不动 | 忘了 \`needsUpdate = true\` | 每次改 \`array\` 后必须设置 |
| 粒子重叠处纯白一片 | 加法混合 + 透明度太高 | 降 \`opacity\` 或粒子密度 |
| 球体两极粒子密集 | phi 分布不均匀 | 用 \`Math.acos(2 * Math.random() - 1)\` |
| 帧率暴跌 | 每帧 new 对象导致 GC | 数组一次性分配，循环内绝不 new（本例的 \`velocities\` 就是预留的） |

### 五、可扩展的练习方向

- **加贴图**：用 canvas 画一个径向渐变圆当粒子贴图（\`CanvasTexture\`），粒子立刻变柔光光斑
- **星系旋臂**：把球面分布改成对数螺旋分布（\`r = a * e^(b*theta)\`），做一个银河
- **冲击波**：监听 click，从点击点向外推开粒子再弹回
- **迁移到 GPU**：把呼吸动画写进顶点着色器（第七章 ShaderMaterial），CPU 一帧只改一个 uniform

> 🎯 **练习**：试着改 COUNT 的值（比如 5000 或 500），看看性能和视觉效果的变化。再试试改 size 的值，体会粒子大小的控制。然后把 \`blending\` 改成 \`NormalBlending\` 对比 —— 你会瞬间理解加法混合为什么是"发光感的灵魂"。`,
      demoCode: PARTICLE_CODE,
      params: [
        { key: 'count', label: '粒子数量', min: 200, max: 5000, step: 100, default: 2000, group: '粒子' },
        { key: 'size', label: '粒子大小', min: 0.02, max: 0.2, step: 0.01, default: 0.08, group: '粒子' },
        { key: 'speed', label: '脉动速度', min: 0.2, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'radius', label: '分布半径', min: 1, max: 6, step: 0.5, default: 3.5, group: '形态' },
      ],
      difficulty: 3,
      estimatedMinutes: 35,
    },
    {
      id: 'ch06-sec02',
      title: '6.2 性能优化实战',
      chapterId: 'ch06',
      content: `## 性能优化实战：从卡顿到丝滑

写 demo 时没人关心性能，但一旦场景里有几千个物体、还要跑在手机上，性能优化就是生死线。这一节我们用一座"方块城"做实验台，亲手对比三种渲染方式的 FPS 差异，理解 **draw call** 这个 3D 性能的第一关键词。

### 一、项目目标拆解

本节要回答三个问题：

| 问题 | 实验方法 |
|------|---------|
| 为什么几千个 Mesh 会卡？ | 对比 1 个 vs N 个 draw call 的 FPS |
| geometry / material 应该怎么管理？ | 对比共享材质 vs 独立材质 |
| 大量相同物体怎么渲染最快？ | 使用 InstancedMesh 实例化渲染 |

主演示里有一个 HUD 实时显示 FPS、对象数、draw call 数 —— **所有结论都由数据说话**，不是背口诀。

### 二、用到的知识点回顾

**1. draw call 是什么（第 1 章）**

CPU 每次命令 GPU"画这个物体"就是一次 draw call。每次调用都有固定开销（状态切换、参数传递）。1000 个 Mesh = 1000 次 draw call，CPU 大量时间花在"下令"而不是"计算"上 —— 这就是卡的根源。GPU 其实闲得很。

**2. 共享 geometry / material（第 4 章）**

- 同一个 \`BoxGeometry\` 可以被无数 Mesh 复用 —— 显存里只有一份顶点数据
- 材质同理：1000 个一模一样的 \`MeshStandardMaterial\` 是纯浪费，还会导致无法合批
- 记住配对纪律：**谁 new，谁 dispose**。重建场景时独立材质要释放，否则显存泄漏

用 30 个盒子做个最小对比 —— 把代码里的 \`SHARED\` 改成 \`false\`，看 HUD 里 \`geometries\` 和 \`programs\` 的账本变化：

\`\`\`demo
ch06-demo-shared-material
\`\`\`

**3. InstancedMesh（本节主角）**

\`InstancedMesh\` 把"同一个几何体画 N 遍，每遍位置/缩放不同"压缩成**一次 draw call**。每个实例的变换矩阵存在 \`instanceMatrix\` 里，GPU 一次性画完。这是渲染森林、人群、建筑群的标准答案。

先看它的最小形态 —— 核心只有 3 行，修改参数值把实例数拉到 4000，draw call 依然是 1：

\`\`\`demo
ch06-demo-instanced-grid
\`\`\`

### 三、实现步骤分解

**第 1 步：搭实验台**

场景 + 灯光 + 一个 \`cityGroup\` 承载所有方块。HUD 用普通 DOM 元素叠加在画布上（\`position: fixed\`），每秒统计一次帧数。

**第 2 步：固定种子随机数（对应 mulberry32 段）**

\`\`\`js
function mulberry32(a) { return function () { /* ... */ } }
const rnd = mulberry32(42)
\`\`\`text

同一颗种子产生同一串随机数 —— 这样切换渲染方式时**方块布局完全一致**，对比才公平。这也是程序化生成的通用技巧（下一节会大量使用）。

**第 3 步：普通 Mesh 模式（对应 else 分支）**

循环创建 \`cfg.count\` 个 Mesh。关键对比项：材质是引用同一个 \`sharedMat\`，还是每次 \`new\` 一个 —— 用主演示参数切换"共享/独立材质"，观察 GPU 内存与合批机会的差异。

**第 4 步：InstancedMesh 模式（对应 if 分支）**

\`\`\`js
const im = new THREE.InstancedMesh(sharedGeo, sharedMat, count)
const dummy = new THREE.Object3D()
dummy.position.set(...); dummy.scale.set(...)
dummy.updateMatrix()
im.setMatrixAt(i, dummy.matrix)
\`\`\`text

借一个 \`Object3D\` 计算矩阵再写入实例矩阵 —— 这是官方推荐的写法，比手写 Matrix4.compose 直观。

**第 5 步：FPS 统计（对应 animate 段）**

每帧 \`frames++\`，每 1000ms 算一次 \`FPS = frames * 1000 / 时间差\`。注意要用 \`performance.now()\` 而不是 \`Date.now()\`，前者精度高且不受系统时间调整影响。

**第 6 步：参数驱动的重建**

\`applyParams()\` 里调用 \`rebuild()\`：先清理旧对象（独立材质要 \`dispose()\`），再按当前参数重建。这样参数一动，实验立刻重来。

### 四、常见坑与排障

| 症状 | 原因 | 解法 |
|------|------|------|
| 切换模式后越来越卡 | 旧 Mesh 没清理，越堆越多 | 重建前遍历 \`dispose()\` 材质并 \`remove\` |
| InstancedMesh 全部挤在原点 | 忘了 \`updateMatrix()\` 或没设 \`instanceMatrix.needsUpdate\` | 每次改实例矩阵后都要设置 |
| FPS 忽高忽低 | 后台标签页干扰 / 浏览器节流 | 用统计窗口平滑，别看单帧 |
| 优化了 draw call 还是慢 | 瓶颈可能在片元数（ fullscreen 透明物体） | 减小画布、关闭无用透明度 |
| 阴影巨卡 | 阴影贴图让 draw call 翻倍 | 静态场景用 \`shadow.autoUpdate = false\` |

> 💡 **小贴士**：优化前先测量！Chrome 打开 DevTools → Rendering → FPS meter，或用 \`renderer.info\`（\`renderer.info.render.calls\` 直接给出 draw call 数）。凭感觉优化往往优化了不重要的地方。

### 五、可扩展的练习方向

- **按需渲染**：把 \`requestAnimationFrame\` 改成"只在有变化时 \`render()\`"（脏标记模式），静态页面功耗骤降 —— 试试用 \`controls.addEventListener('change', render)\` 替代无限循环
- **LOD**：远处物体换成低面数版本（\`THREE.LOD\`）
- **合并几何**：用 \`BufferGeometryUtils.mergeGeometries\` 把静态物体焊成一个几何体
- **压缩纹理与 half precision**：进一步压显存带宽

> 🎯 **练习**：把方块数量拉到 5000，先关掉实例化看 FPS，再打开对比 —— 亲身体会 draw call 从 5000 变成 1 的威力。再试试"独立材质"模式，观察内存占用变化。最后把 \`sharedGeo.dispose()\` 想象成注释掉会发生什么，加深"谁 new 谁 dispose"的记忆。`,
      demoCode: PERF_CODE,
      params: [
        { key: 'count', label: '方块数量', min: 100, max: 5000, step: 100, default: 1500, group: '规模' },
        { key: 'isSharedMaterial', label: '共享材质', min: 0, max: 1, step: 1, default: true, group: '材质' },
        { key: 'isInstancing', label: '实例化', min: 0, max: 1, step: 1, default: true, group: '渲染' },
        { key: 'rotate', label: '旋转速度', min: 0, max: 2, step: 0.1, default: 0.2, group: '动画' },
      ],
      difficulty: 2,
      estimatedMinutes: 30,
    },
    {
      id: 'ch06-sec03',
      title: '6.3 程序化生成 3D 场景：小城市',
      chapterId: 'ch06',
      content: `## 程序化生成：用代码"种"出一座城市

不用任何建模软件、不加载任何模型文件 —— 一颗随机数种子 + 一套规则，就能生成一座夜景小城市。程序化生成（Procedural Generation）是游戏世界的基石（《我的世界》的地形、《无人深空》的星球全是算出来的）。这一节我们从零实现一座带楼宇、道路、随机亮灯窗户的迷你城市。

### 一、项目目标拆解

| 目标 | 技术方案 |
|------|---------|
| 城市网格布局（街区 + 道路） | 双层 for 循环按格子生成，道路用细长盒子 |
| 楼宇随机但"合理" | 固定种子随机 + 规则（离中心越近楼越高，模拟 CBD） |
| 大量窗户不拖垮性能 | 窗户全用 InstancedMesh（两 draw call 画完全城） |
| 夜景氛围 | 冷环境光 + 暖平行光 + 雾（Fog）+ 随机亮暗窗 |
| 可调节可重建 | 参数驱动 \`rebuild()\`，参数变化即刻换一座城 |

> 💡 **小贴士**：程序化生成的核心心法是"**随机 + 规则**"。纯随机是一团噪点，纯规则是阅兵方阵；两者按比例混合，才是"看起来自然"的世界。

### 二、用到的知识点回顾

**1. 固定种子随机数（上一节学过）**

\`mulberry32(2024)\` 每次调用生成同一串"随机"数。好处：调参数重建时城市布局不变（只变规模/高度）；出 bug 时可以精确复现。把 2024 改成任何数字就是一座新城 —— 这就是"种子世界"的原理。

种子的威力直接看 —— 两次 \`mulberry32(2024)\` 生成的"城"逐块一致：

\`\`\`demo
ch06-demo-seed-random
\`\`\`

**2. 共享 geometry + scale（第 4 章）**

所有楼都是同一个 \`BoxGeometry(1,1,1)\`，用 \`scale.set(w, h, d)\` 变出高矮胖瘦。城市里几百栋楼，显存里只有**一份**盒子顶点数据。

**3. InstancedMesh（上一节学过）**

窗户是数量最大的物体（轻松上万）。亮窗一个 InstancedMesh、暗窗一个 InstancedMesh —— 两 draw call 搞定全城窗户。

先不看整座城，把城市拆到最小单元 —— 一栋楼 + 两个 InstancedMesh 窗户，调参数换楼层和亮灯比例：

\`\`\`demo
ch06-demo-single-building
\`\`\`

**4. Fog 雾效（第 3 章氛围）**

\`scene.fog = new THREE.Fog(color, near, far)\`：物体越远越融入雾色。夜景城市加雾后，远处楼宇轮廓模糊、灯火朦胧 —— 一行代码换来巨大氛围提升。注意雾色要和背景色一致，否则地平线会"穿帮"。

**5. MeshBasicMaterial 当发光体（第 3 章）**

亮窗用 Basic 材质：不受光照、永远是纯亮色，配合暗色楼体就像点着灯。不需要真的发光贴图。

### 三、实现步骤分解

**第 1 步：定坐标系与街区尺寸（对应 cfg 段）**

世界单位：每个街区 4 单位宽，街区之间留 1.2 单位道路。\`total = size * (blockSize + roadW)\` 算出城市边长，用于把城市居中到原点。

**第 2 步：双层循环铺街区（对应 rebuild 的 gx/gz 循环）**

每个格子做三个决定：

1. 是否盖楼：\`rnd() < cfg.density\`（密度参数控制）
2. 楼有多高：\`h = 1 + rnd() * maxH\`，其中 \`maxH\` 随离中心距离衰减 ——\`1 - distC * 0.7\`，中心是摩天楼、边缘是平房，天际线立刻真实
3. 中心格子强制留空做广场（规则优先于随机的例子）

**第 3 步：收集窗户位置（对应 floors 循环）**

每栋楼按层数（\`h / 1.2\`）和四个朝面生成窗户坐标：亮窗 push 进 \`winPositions\`，暗窗 push 进 \`winOffPositions\`（\`rnd() < 0.4\` 亮灯）。**先收集、后渲染** —— 不要在循环里边算边建 Mesh。

**第 4 步：批量渲染（对应 InstancedMesh 段）**

楼体：普通 Mesh（几百个，材质只 4 种）。窗户：两个 InstancedMesh（亮/暗），每个窗户是 0.35×0.5 的小薄片，贴在楼面上（法线方向偏移 0.02 防 z-fighting）。

**第 5 步：道路网格（对应 road 循环）**

横向纵向各 \`size + 1\` 条细长盒子，高度 0.05 微微抬出地面。真实道路有路灯、斑马线？那是练习方向里的事。

**第 6 步：环绕相机（对应 animate 段）**

相机沿圆形轨道慢慢转：\`x = cos(t) * r, z = sin(t) * r\`，高度再叠加一个正弦起伏 —— 航拍感。城市本身不旋转、相机转，这是展示类场景的惯用手法。

### 四、常见坑与排障

| 症状 | 原因 | 解法 |
|------|------|------|
| 窗户和墙面打架闪烁 | 两个面共面，深度判断抖动（z-fighting） | 窗户沿法线偏移 0.02 |
| 楼把道路盖住 | 道路高度太低被楼基压住 | 道路 y=0.02 且楼从 y=0 起算 |
| 远处城市边缘生硬截断 | 没开雾 | Fog 色与背景色一致，near/far 盖住城市半径 |
| 重建后旧城残留 | 只 add 没 remove | rebuild 开头倒序遍历 \`city.remove(children[i])\` |
| 全城窗户一个颜色像贴纸 | 亮暗全一样 | 随机亮暗 + 亮窗色温偏暖（0xffd977） |
| 每次调参数城市布局全变 | 每次 rebuild 重新取随机序列 | rnd 在 rebuild **内部**用固定种子创建 |

### 五、可扩展的练习方向

- **公园与河流**：某些格子按规则变绿色平面/蓝色平面，打破均质网格
- **街灯**：沿道路每隔几格放一个 Basic 材质小球 + PointLight（注意灯光数量上限，可只照亮近处）
- **流动车灯**：用一串沿道路移动的发光小方块模拟车流（结合上一章粒子思路）
- **噪声地形替换平地**：第 7 章的 Simplex 噪声让地面起伏，城市建在丘陵上
- **昼夜循环**：用参数或时间驱动太阳颜色/角度/雾色插值

> 🎯 **练习**：把"城市格子数"拉到 18、"最高楼高"拉满，看看帧率还行不行（窗户可是 InstancedMesh，应该很稳）。再把 \`mulberry32(2024)\` 的种子改成任意数字，体会"一颗种子一座城"。最后试试把密度降到 0.3 —— 稀疏的城市像郊区，规则参数对"城市感"的影响比你想的大。`,
      demoCode: CITY_CODE,
      params: [
        { key: 'size', label: '城市格子数', min: 6, max: 18, step: 1, default: 12, group: '规模' },
        { key: 'maxHeight', label: '最高楼高', min: 4, max: 24, step: 1, default: 14, group: '楼宇' },
        { key: 'density', label: '盖楼密度', min: 0.3, max: 1, step: 0.05, default: 0.8, group: '楼宇' },
        { key: 'isWindowsVisible', label: '显示窗户', min: 0, max: 1, step: 1, default: true, group: '细节' },
      ],
      difficulty: 3,
      estimatedMinutes: 35,
    },
  ],
}
