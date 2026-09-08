import type { IChapter } from './types'

const VFX_EXPLOSION_CODE = `// 游戏特效：爆炸效果 —— 粒子 + 闪光 + 屏幕震动
// ============================================================
// 【总览】本代码演示 8.1 节的核心知识点：游戏特效的「分层结构」。
// 一个爆炸被拆成 4 层叠加，每层只负责一件事（对应正文「分层解构」）：
//   第 1 层：中心闪光球（Flash）—— 爆发瞬间的过曝感
//   第 2 层：粒子群（Sparks）—— 球形发散的火星，带重力下坠
//   第 3 层：地面烟雾环（Shockwave）—— 沿地面扩散的冲击波
//   第 4 层：屏幕震动（Camera Shake）—— 相机随机偏移制造力量感
// 特效的本质是「骗眼睛」：不模拟物理，只做美术化的时间轴动画。
// ============================================================
const scene = new THREE.Scene() // 场景：Three.js 三大件之一，容纳所有物体
scene.background = new THREE.Color(0x080611) // 深紫黑背景 —— 加法混合需要深底才亮
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100) // 透视相机（FOV 60°，宽高比 1）
camera.position.set(0, 1.5, 6) // 相机在斜上方，能同时看到地面环和粒子上升
camera.lookAt(0, 0.5, 0) // 看向爆炸中心稍高处
const renderer = new THREE.WebGLRenderer({ antialias: true }) // WebGL 渲染器，开启抗锯齿
renderer.setPixelRatio(window.devicePixelRatio) // 适配高分屏（Retina），否则画面发虚

// 粒子系统 ——「结构数组（SoA）」数据布局：所有粒子的同一属性放一个连续数组
// 好处：对 CPU 缓存友好；position/color 数组直接作为 GPU 顶点缓冲，改动即可上屏
const MAX_PARTICLES = 500 // 对象池容量：预分配上限，运行期不再 new，避免 GC 卡顿
const positions = new Float32Array(MAX_PARTICLES * 3) // 每粒子 3 个 float（x/y/z）
const colors = new Float32Array(MAX_PARTICLES * 3) // 逐粒子顶点色（vertexColors）
const sizes = new Float32Array(MAX_PARTICLES) // 每粒子 1 个 float（尺寸）
const velocities = new Float32Array(MAX_PARTICLES * 3) // 速度（CPU 侧物理数据，不上 GPU）
const lifes = new Float32Array(MAX_PARTICLES) // 剩余寿命（秒），<=0 视为死亡回收

const pGeo = new THREE.BufferGeometry() // 粒子几何体：只是属性的容器（Points 无顶点索引需求）
pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3)) // 位置属性挂到 GPU
pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3)) // 颜色属性挂到 GPU
pGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1)) // 尺寸属性挂到 GPU

// 粒子材质：一次 draw call 画完所有 500 个粒子（draw call 是性能关键）
const pMat = new THREE.PointsMaterial({
  size: 0.15, // 基础点大小（世界单位）
  vertexColors: true, // 启用逐粒子颜色 —— 温度渐变（白黄/橙/红）靠它
  transparent: true, // 开启透明通道
  opacity: 1, // 整体不透明度（逐粒子透明需 ShaderMaterial，本例用颜色变暗近似）
  blending: THREE.AdditiveBlending, // 加法混合：dst + src，越叠越亮 = 「发光感」的来源
  sizeAttenuation: true, // 远小近大，保留空间透视感
  depthWrite: false, // 半透明发光粒子必开：不写深度，避免出现黑块排序错误
})

const particles = new THREE.Points(pGeo, pMat) // Points：粒子系统的渲染载体
scene.add(particles) // 加入场景

// 中心闪光球 —— 第 1 层：爆发瞬间的「过曝感」
const flash = new THREE.Mesh(
  new THREE.SphereGeometry(0.8, 32, 32), // 小半径高细分：闪光要「小而极亮」
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }) // 初始 opacity=0 隐藏，触发时点亮
)
scene.add(flash)

// 烟雾环 —— 第 3 层：沿地面扩散的冲击波环（用 RingGeometry 平放模拟）
const smoke = new THREE.Mesh(
  new THREE.RingGeometry(0.1, 0.5, 32), // 内外半径构成的扁平环
  new THREE.MeshBasicMaterial({ color: 0x6644aa, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }) // 双面渲染 + 加法混合
)
smoke.rotation.x = -Math.PI / 2 // 绕 X 轴转 90°，让环平躺在地面
scene.add(smoke)

// 爆炸时间线控制：特效是「美术化的时间轴动画」，一切随 explosionTime 推进
let explosionTime = 0 // 自本次爆炸起经过的时间（秒）
let isExploding = true // 是否处于爆炸演出中
const particleAlive = new Array(MAX_PARTICLES).fill(false) // 对象池的「活跃标记」：死粒子只是标记 false，不销毁

function triggerExplosion() { // 触发（重置）一次完整爆炸演出
  explosionTime = 0 // 时间归零，各层动画从起点重新播放
  isExploding = true // 进入演出状态
  flash.material.opacity = 1 // 第 1 层：闪光球点亮到最亮（后续按曲线衰减）
  
  const count = Math.floor(PARAMS?.particleCount ?? 200) // 读取参数：本次激活的粒子数（PARAMS 由宿主注入，可能不存在故用 ??）
  for (let i = 0; i < MAX_PARTICLES; i++) { // 遍历整个池子：前 count 个激活，其余标死
    if (i < count) {
      particleAlive[i] = true // 标记该槽位为活跃
      positions[i * 3] = 0 // 出生点：爆心 x
      positions[i * 3 + 1] = 0.3 // 出生点：略高于地面 y
      positions[i * 3 + 2] = 0 // 出生点：爆心 z
      // 球形发散速度 —— 用球坐标采样一个「均匀朝向四面八方」的方向
      const theta = Math.random() * Math.PI * 2 // 水平角 [0, 2π) 均匀采样
      const phi = Math.acos(2 * Math.random() - 1) * 0.7 // 主要向上
      // ↑ acos(2u-1) 是球面均匀采样技巧（直接 u*π 会在两极堆积）；
      //   乘 0.7 压窄俯仰角，让爆炸「偏向上半球」—— 真实地面爆炸就是半球的
      const speed = 1.5 + Math.random() * 3 // 随机初速度 [1.5, 4.5]：速度差异形成层次感
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed // vx = 球坐标 -> 直角坐标
      velocities[i * 3 + 1] = Math.cos(phi) * speed + 1 // vy：+1 整体上抬，模拟爆炸上升气流
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed // vz
      lifes[i] = 0.8 + Math.random() * 0.6 // 随机寿命：粒子先后消散，避免「整齐地一起消失」
      // 颜色从白 → 黄 → 橙 → 红 渐变（温度梯度：人眼把这套色解读为「热」）
      const temp = Math.random() // 用随机数把三种温度混在一起，视觉层次更「富」
      const c = new THREE.Color() // 临时颜色对象（复用一个，避免循环里多建对象）
      if (temp < 0.3) c.setHSL(0.15, 1, 0.9) // 白黄 —— 30% 概率，最亮（最热）
      else if (temp < 0.6) c.setHSL(0.08, 1, 0.6) // 橙 —— 30% 概率
      else c.setHSL(0.02, 1, 0.5) // 红 —— 40% 概率，最暗（最冷）
      colors[i * 3] = c.r // 写入顶点色 R
      colors[i * 3 + 1] = c.g // 写入顶点色 G
      colors[i * 3 + 2] = c.b // 写入顶点色 B
      sizes[i] = 0.1 + Math.random() * 0.15 // 随机初始尺寸
    } else {
      particleAlive[i] = false // 超出本次数量的粒子标记死亡
      positions[i * 3 + 1] = -999 // 移出视野：比动态收缩 drawRange 更简单的隐藏手段
    }
  }
  pGeo.attributes.position.needsUpdate = true // 通知 GPU：position 数组已改，需重新上传
  pGeo.attributes.color.needsUpdate = true // 同上：颜色数组
  pGeo.attributes.size.needsUpdate = true // 同上：尺寸数组
}

// 地面网格：提供空间参照，否则看不出粒子在「往上飞」
const grid = new THREE.GridHelper(12, 12, 0x2a1f4d, 0x1a1330) // 12x12 深紫色网格（低调不抢戏）
scene.add(grid)

let t = 0 // 全局时间累计（本 demo 中暂未参与动画，备用）
let shakeOffset = new THREE.Vector3() // 屏幕震动的偏移量（只改相机，不动场景物体，成本≈0）

function animate() { // 渲染循环：每帧推进时间轴并渲染
  requestAnimationFrame(animate) // 浏览器下一帧再次调度自己（约 60fps）
  const dt = 0.016 // 固定时间步长：教学代码用固定值换取确定性（正式项目用 clock.getDelta）
  t += dt // 累计时间
  
  if (isExploding) { // 演出中：按时间轴驱动四层效果
    explosionTime += dt // 推进爆炸时间线
    
    // 更新粒子 —— 第 2 层：积分 + 生命周期
    const gravity = -3 // 重力加速度（负值向下）：让火星飞散后自然下坠
    const posArr = pGeo.attributes.position.array // 直接取引用，避免循环里重复取属性
    for (let i = 0; i < MAX_PARTICLES; i++) { // 遍历池子（跳过死亡槽位）
      if (!particleAlive[i]) continue // 对象池：只更新活跃粒子
      lifes[i] -= dt // 寿命流逝
      if (lifes[i] <= 0) { // 死亡判定
        particleAlive[i] = false // 标记死亡回池（不销毁，等下次爆炸复用）
        posArr[i * 3 + 1] = -999 // 移出视野隐藏
        continue
      }
      // 重力 —— 半隐式欧拉：先用加速度更新速度……
      velocities[i * 3 + 1] += gravity * dt // 只在 y 方向施加重力（vy += g·dt）
      // 位置更新 —— ……再用新速度更新位置（pos += v·dt）
      posArr[i * 3] += velocities[i * 3] * dt // x 积分
      posArr[i * 3 + 1] += velocities[i * 3 + 1] * dt // y 积分
      posArr[i * 3 + 2] += velocities[i * 3 + 2] * dt // z 积分
      // 大小随生命减小：剩余寿命越短粒子越小，形成「消散」感（随机项加一点闪烁）
      sizes[i] = (0.05 + Math.random() * 0.02) + lifes[i] * 0.2
    }
    pGeo.attributes.position.needsUpdate = true // 上传新位置到 GPU（忘写 = 粒子不动）
    pGeo.attributes.size.needsUpdate = true // 上传新尺寸
    
    // 闪光快速衰减 —— 亮度线性降、体积线性增，两条曲线交叉出「先刺眼后弥漫」
    const flashIntensity = PARAMS?.flashIntensity ?? 1.5 // 参数：闪光初始亮度
    flash.material.opacity = Math.max(0, flashIntensity - explosionTime * 5) // opacity = max(0, I - 5t)：约 0.2~0.3 秒滑到 0（爆发必须短促）
    flash.scale.setScalar(1 + explosionTime * 2) // 闪光球线性膨胀（模拟冲击波体积扩张）
    
    // 烟雾环扩散 —— 用 0→1 的进度比插值缩放与透明度
    const smokeProg = Math.min(1, explosionTime / 1.5) // 1.5 秒内从 0 到 1（Clamp 到 1）
    smoke.scale.setScalar(0.5 + smokeProg * 6) // 半径从 0.5 膨胀到 6.5：冲击波沿地面扩散
    smoke.material.opacity = (1 - smokeProg) * 0.6 // 透明度随进度衰减到 0：扩散即消散
    
    // 屏幕震动 —— 第 4 层：相机随机偏移，幅度随时间快速收敛
    const shakeAmount = PARAMS?.shake ?? 0.15 // 参数：震动峰值幅度
    const shakeFactor = Math.max(0, 1 - explosionTime * 3) * shakeAmount // 衰减包络：max(0, 1 - 3t)，开始猛、0.33 秒内归零
    shakeOffset.x = (Math.random() - 0.5) * shakeFactor // x 随机偏移 [-factor/2, +factor/2]
    shakeOffset.y = (Math.random() - 0.5) * shakeFactor // y 随机偏移
    camera.position.set(0 + shakeOffset.x, 1.5 + shakeOffset.y, 6) // 基准位 + 偏移：只动相机不动场景，零成本力量感
    
    // 自动循环（5 秒后再爆一次）
    if (explosionTime > 3.5 && lifes.reduce((a,b)=>a+b,0) < 0.1) { // 爆了 3.5 秒且所有粒子寿命总和 < 0.1（都死透了）才重触发
      triggerExplosion() // 重新播放一次爆炸，方便观察
    }
  }
  
  renderer.render(scene, camera) // 输出一帧到屏幕
}

function applyParams() { // 参数变化回调（宿主参数变动时调用）
  // 参数在触发时使用 —— particleCount/flashIntensity/shake 都在 triggerExplosion 或 animate 内每帧读取，这里无需处理
}
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调：宿主环境提供 onParamChange 才挂接（沙箱里可能不存在，先 typeof 判断防错）

// 点击触发 —— 交互反馈：随时可以手动再来一次爆炸
renderer.domElement.addEventListener('click', triggerExplosion) // 点击画布 => 重播爆炸时间轴

// 自动第一次爆炸 —— 页面加载 0.5 秒后自动演出，无需用户操作
setTimeout(triggerExplosion, 500)

function resize() { // 自适应窗口：保持画布始终为正方形并居中
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 取视口短边 - 40px 边距，保证画布完整可见
  renderer.setSize(s, s) // 设置渲染尺寸（正方形）
  camera.aspect = 1 // 宽高比固定为 1（与正方形画布一致）
  camera.updateProjectionMatrix() // 修改 aspect/fov 后必须调用，否则透视失真
}
window.addEventListener('resize', resize) // 窗口尺寸变化时重新适配

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#080611'
document.body.style.cursor = 'pointer'
resize()
animate()
`.trim()

const VFX_FOUNTAIN_CODE = `// 粒子喷泉 —— 完整粒子系统模拟（带重力、生命周期、对象池）
// ============================================================
// 【总览】本代码演示 8.2 节的核心知识点：从零实现一个完整的粒子系统。
// 对应正文的「三分离」架构：
//   发射器（emitOne + accumulator）：控制粒子怎么「生」—— 锥形喷射
//   更新器（animate 内循环）：控制粒子怎么「活」—— 重力积分 + 寿命衰减
//   渲染器（THREE.Points）：只管「画」—— 一次 draw call 画完全部粒子
// 核心机制：SoA 数据布局、对象池（active 标记复用槽位）、
//           发射速率整数化的 accumulator 累积器模式、半隐式欧拉积分。
// ============================================================
const scene = new THREE.Scene() // 场景容器
scene.background = new THREE.Color(0x0a0a1a) // 深蓝黑背景：加法混合粒子的最佳底色
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100) // 透视相机（FOV 60°）
camera.position.set(4, 3, 5) // 斜上方视角：能同时看清喷泉的高度和锥形轮廓
camera.lookAt(0, 1, 0) // 注视喷泉口上方一点
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 渲染器 + 抗锯齿
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

const MAX_P = 1000 // 对象池容量：预分配 1000 个槽位，运行期零 new —— 防 GC 卡顿
const positions = new Float32Array(MAX_P * 3) // 位置（直接对应 GPU 顶点缓冲）
const colors = new Float32Array(MAX_P * 3) // 逐粒子顶点色
const vels = new Float32Array(MAX_P * 3) // 速度（CPU 侧物理数据）
const lifes = new Float32Array(MAX_P) // 剩余寿命
const maxLifes = new Float32Array(MAX_P) // 初始寿命：用于计算进度比 lifeRatio = life / maxLife
const active = new Array(MAX_P).fill(false) // 对象池活跃标记：false = 空槽可复用

let emitAccumulator = 0 // 发射累积器：解决「每帧应发 1.28 个粒子」的小数问题（见下）

const pGeo = new THREE.BufferGeometry() // 粒子几何体
pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3)) // 位置属性 -> GPU
pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3)) // 颜色属性 -> GPU

const pMat = new THREE.PointsMaterial({ // 粒子材质：所有粒子共享一份，一次 draw call
  size: 0.08, // 基础点大小（世界单位）
  vertexColors: true, // 启用逐粒子颜色（水蓝到白的随机色）
  transparent: true, // 透明通道开启
  opacity: 0.9, // 整体透明度略降，柔化观感
  blending: THREE.AdditiveBlending, // 加法混合：重叠处变亮，模拟水花高光
  depthWrite: false, // 不写深度：半透明粒子避免排序黑块
  sizeAttenuation: true, // 近大远小，保留透视感
})

const pts = new THREE.Points(pGeo, pMat) // 渲染载体：Points 一次画完 1000 个粒子
scene.add(pts)

// 发射器底座 —— 纯装饰：让喷泉看起来「有个出处」
const base = new THREE.Mesh(
  new THREE.CylinderGeometry(0.3, 0.4, 0.2, 16), // 上小下大的圆台
  new THREE.MeshStandardMaterial({ color: 0x2233aa, metalness: 0.5, roughness: 0.5 }) // 金属质感蓝色
)
base.position.y = 0.1 // 抬高半个高度，底面贴地
scene.add(base)

// 网格 + 光照 —— 给底座提供照明与空间参照
const grid = new THREE.GridHelper(10, 10, 0x222244, 0x111122) // 暗色地面网格
scene.add(grid)
scene.add(new THREE.AmbientLight(0xffffff, 0.4)) // 环境光：打底，避免暗部全黑
const dl = new THREE.DirectionalLight(0xffffff, 0.8) // 方向光：制造立体感
dl.position.set(3, 5, 3) // 光从右上前方照来
scene.add(dl)

// 发射一个粒子 —— 发射器：从池子里找一个空槽写入「出生数据」
function emitOne() {
  const baseSpeed = PARAMS?.speed ?? 7 // 参数：初速度（决定喷泉高度 h ≈ v²/2g）
  const life = PARAMS?.lifetime ?? 1.8 // 参数：基础寿命
  for (let i = 0; i < MAX_P; i++) { // 线性扫描找空槽（1000 规模够用；更大用空闲链表）
    if (!active[i]) { // 找到 inactive 槽位 => 复用（对象池思想：不 new、不 delete）
      active[i] = true // 标记为活跃
      positions[i * 3] = (Math.random() - 0.5) * 0.2 // 出生 x：喷口附近随机 ±0.1
      positions[i * 3 + 1] = 0.2 // 出生 y：喷口高度
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.2 // 出生 z：喷口附近随机 ±0.1
      const spread = 0.3 // 锥角控制：水平扩散比例
      vels[i * 3] = (Math.random() - 0.5) * spread * baseSpeed // vx：小水平随机 => 喷泉锥
      vels[i * 3 + 1] = baseSpeed * (0.8 + Math.random() * 0.4) // vy：垂直速度主导（80%~120% 初速）
      vels[i * 3 + 2] = (Math.random() - 0.5) * spread * baseSpeed // vz：小水平随机
      lifes[i] = life * (0.8 + Math.random() * 0.4) // 随机化寿命：粒子先后死去，不整齐
      maxLifes[i] = lifes[i] // 记录初始寿命，供 lifeRatio 计算用
      // 颜色：水蓝到白渐变 —— 色相 0.55~0.65（青蓝），亮度随机提亮模拟水花反光
      const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.1, 0.9, 0.6 + Math.random() * 0.3)
      colors[i * 3] = c.r // 顶点色 R
      colors[i * 3 + 1] = c.g // 顶点色 G
      colors[i * 3 + 2] = c.b // 顶点色 B
      return // 只发一个就返回（调用方用 accumulator 控制数量）
    }
  }
}

let t = 0 // 时间累计
function animate() { // 渲染主循环：发射 -> 更新 -> 渲染
  requestAnimationFrame(animate) // 下一帧继续
  const dt = 0.016 // 固定步长（教学用确定性；正式项目用 clock.getDelta 并设上限）
  t += dt // 时间推进
  
  const gravity = -(PARAMS?.gravity ?? 8) // 参数重力取负：参数为正 => 向下（水）；调负 => 向上飘（火/烟）
  const emissionRate = PARAMS?.emissionRate ?? 80 // 参数：每秒发射数
  
  // 发射 —— accumulator 累积器模式：把「每帧应发 dt*rate 个」的小数累积起来，
  // 够整数 1 个才发 —— 长期平均速率精确等于 emissionRate，且出生时刻均匀分布
  emitAccumulator += dt * emissionRate // 每帧累加应发射数（如 0.016*80 ≈ 1.28）
  while (emitAccumulator >= 1) { // 攒够 1 个就发 1 个
    emitOne() // 从池中取槽位发射
    emitAccumulator -= 1 // 扣除已发射数量
  }
  
  // 更新粒子 —— 更新器：积分 + 寿命 + 外观
  for (let i = 0; i < MAX_P; i++) { // 遍历整个池子
    if (!active[i]) continue // 跳过空槽（对象池）
    lifes[i] -= dt // 寿命流逝
    if (lifes[i] <= 0) { // 死亡判定
      active[i] = false // 标记死亡 => 槽位回池待复用
      positions[i * 3 + 1] = -999 // 移出视野隐藏（比 setDrawRange 简单）
      continue
    }
    // 重力 —— 半隐式欧拉第 1 步：先用加速度更新速度（vy += g·dt）
    vels[i * 3 + 1] += gravity * dt // 只在 y 轴施加重力
    // 位置 —— 半隐式欧拉第 2 步：再用「新」速度更新位置（pos += v·dt）
    // 顺序（先速度后位置）让弹跳系统稳定不发散；反过来（显式欧拉）能量会越积越多
    positions[i * 3] += vels[i * 3] * dt // x 积分
    positions[i * 3 + 1] += vels[i * 3 + 1] * dt // y 积分（抛物线轨迹由此形成）
    positions[i * 3 + 2] += vels[i * 3 + 2] * dt // z 积分
    // 透明度随生命（颜色乘 alpha 感）
    const lifeRatio = lifes[i] / maxLifes[i] // 生命进度比 1→0：驱动大小/颜色/透明度曲线的统一自变量
    colors[i * 3] *= 1 // 简化：用 size 替代（加法混合下「变黑≈变透明」，教学版从简）
  }
  pGeo.attributes.position.needsUpdate = true // 关键：通知 GPU 重新上传位置（忘写 = 粒子不动）
  
  renderer.render(scene, camera) // 输出一帧
}

// 鼠标旋转 —— 简易轨道相机：拖拽改变经纬角，用球坐标反算相机位置
let dragging = false, px = 0, py = 0, ry = 0.8, rx = 0.5 // 拖拽态 / 上次鼠标位 / 经角 ry / 纬角 rx
const canvas = renderer.domElement // 画布 DOM 元素
canvas.style.cursor = 'grab' // 手型光标提示可拖拽
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' }) // 按下：开始拖拽，记录起点
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' }) // 松开（监听在 window：鼠标移出画布也能收到）
window.addEventListener('mousemove', e => { // 移动：拖拽中按位移量旋转
  if (!dragging) return // 未拖拽则忽略
  const dx = e.clientX - px, dy = e.clientY - py // 本帧鼠标位移
  ry += dx * 0.01 // 经角随水平位移变化（0.01 = 灵敏度）
  rx = Math.max(0.1, Math.min(Math.PI / 2 - 0.1, rx + dy * 0.01)) // 纬角钳制在 (0.1, π/2-0.1)：不穿地、不顶视
  px = e.clientX; py = e.clientY // 更新参考点
  const r = 6 // 轨道半径（固定距离环绕）
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r) // 球坐标 -> 直角坐标定位相机
  camera.lookAt(0, 1, 0) // 始终注视喷泉口
})

// 参数变化重置所有粒子
function applyParams() { // 宿主参数变动时回调：让新参数「立刻可见」
  // 让喷泉更快响应：清掉所有粒子重发 —— 直接清场比等旧粒子自然死亡反馈更即时
  for (let i = 0; i < MAX_P; i++) { // 遍历池子
    if (active[i]) { // 只处理活跃粒子
      active[i] = false // 标记死亡回池
      positions[i * 3 + 1] = -999 // 移出视野
    }
  }
  pGeo.attributes.position.needsUpdate = true // 上传清场后的位置
}
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调（typeof 防沙箱无此全局）

function resize() { // 窗口自适应：保持正方形画布
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 40px 边距
  renderer.setSize(s, s) // 应用尺寸
  camera.aspect = 1 // 正方形 => 宽高比 1
  camera.updateProjectionMatrix() // 更新投影矩阵（改 aspect 后必调）
}
window.addEventListener('resize', resize) // 监听窗口变化

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0a0a1a'
resize()
animate()
`.trim()

const POSTPROCESSING_CODE = `// 后处理演示：Bloom + 暗角 + 色差 + 饱和度（纯 shader 模拟）
// ============================================================
// 【总览】本代码演示 8.3 节核心：手写一个「迷你 EffectComposer」。
// 管线分两个 pass：
//   Pass 1：把 3D 场景渲染到离屏纹理 WebGLRenderTarget（场景变成一张「图」）
//   Pass 2：用全屏四边形 + 片元着色器对这张图做滤镜（色差/辉光/饱和度/暗角）再上屏
// 后处理必须「渲染完之后」做：只有整帧躺在一张纹理里，才能以像素为单位
// 访问邻域（Bloom 需要「知道周围像素亮不亮」），物体材质里做不到。
// ============================================================
const scene = new THREE.Scene() // 主场景
scene.background = new THREE.Color(0x050510) // 近黑背景：突出发光体与 Bloom
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100) // 主相机（透视）
camera.position.set(3, 2.5, 4) // 斜上方环视机位
camera.lookAt(0, 0.5, 0) // 注视场景中心
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 渲染器
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// 场景：几个发光几何体 —— emissiveIntensity > 1 保证它们成为 Bloom 的「光源」
const objects = [] // 待动画的物体列表
const colors = [0xff4466, 0x44ffaa, 0x6688ff, 0xffaa33, 0xcc55ff] // 五种高饱和色
for (let i = 0; i < 5; i++) { // 生成 5 个几何体（球/盒/环结轮流）
  const g = i % 3 === 0 ? new THREE.SphereGeometry(0.4, 24, 24) // 0/3 号：球
    : i % 3 === 1 ? new THREE.BoxGeometry(0.7, 0.7, 0.7) // 1/4 号：立方体
    : new THREE.TorusKnotGeometry(0.3, 0.1, 32, 8) // 2 号：环面纽结
  const m = new THREE.MeshStandardMaterial({ // 标准材质 + 强自发光
    color: colors[i], // 基础色
    emissive: colors[i], // 自发光色 = 基础色：不受光照也亮
    emissiveIntensity: 1.5, // 自发光强度 1.5：Bloom 亮度加权的输入
    metalness: 0.5, // 金属度
    roughness: 0.3, // 粗糙度
  })
  const mesh = new THREE.Mesh(g, m) // 网格
  const a = (i / 5) * Math.PI * 2 // 均分圆周的角度
  mesh.position.set(Math.cos(a) * 1.5, 0.5 + Math.sin(i) * 0.3, Math.sin(a) * 1.5) // 沿圆周分布、y 略有错落
  mesh.userData.spin = 0.005 + i * 0.003 // 存每物体自转速度（userData 挂自定义数据）
  scene.add(mesh)
  objects.push(mesh)
}

// 地面 —— 暗色粗糙平面，接住 Bloom 的光晕做对比
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10), // 10x10 平面
  new THREE.MeshStandardMaterial({ color: 0x111122, roughness: 0.9, metalness: 0.1 }) // 深色高粗糙
)
ground.rotation.x = -Math.PI / 2 // 平放（Plane 默认朝 +Z，转 90° 朝上）
scene.add(ground)

// 光照 —— 弱环境光 + 方向光：主要亮度来自材质自发光
scene.add(new THREE.AmbientLight(0xffffff, 0.2)) // 弱环境光
const dl = new THREE.DirectionalLight(0xffffff, 0.6) // 方向光
dl.position.set(3, 5, 3) // 右上前方的光源位
scene.add(dl)

// 后处理用的全屏 shader（简化版：用暗角 + 色差 + 模糊近似 bloom）
const ppScene = new THREE.Scene() // 后处理专用场景：只有一个全屏四边形
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) // 正交相机：直接覆盖 NDC，无透视

const ppMaterial = new THREE.ShaderMaterial({ // 后处理材质：自定义 GLSL
  uniforms: { // uniform = CPU 每帧/每次调参传给 GPU 的全局变量
    tDiffuse: { value: null }, // 输入纹理（Pass 1 的渲染结果；tDiffuse 是 EffectComposer 的约定名）
    uBloom: { value: 1.5 }, // 辉光强度
    uVignette: { value: 0.5 }, // 暗角强度
    uAberration: { value: 0.005 }, // 色差强度（uv 偏移量）
    uSaturation: { value: 1.1 }, // 饱和度（1 = 不变）
    uResolution: { value: new THREE.Vector2(512, 512) }, // 画布分辨率（计算 texel 尺寸用）
  },
  vertexShader: \` // 顶点着色器：只做「铺满屏幕 + 传 uv」两件事
    varying vec2 vUv; // varying：从顶点阶段插值传给片元阶段的纹理坐标
    void main() {
      vUv = uv; // 记录 uv（0~1）供片元采样
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); // 标准变换：本地 -> 裁剪空间
    }
  \`,
  fragmentShader: \` // 片元着色器：对屏幕每个像素执行一遍的「滤镜本体」
    precision highp float; // 高精度浮点（后处理颜色运算需要）
    uniform sampler2D tDiffuse; // 输入：Pass 1 渲染出的场景纹理
    uniform float uBloom; // 辉光强度
    uniform float uVignette; // 暗角强度
    uniform float uAberration; // 色差强度
    uniform float uSaturation; // 饱和度
    uniform vec2 uResolution; // 分辨率
    varying vec2 vUv; // 当前像素的 uv

    vec3 sampleColor(vec2 uv) { // 带色差的采样函数：一次采样返回「错位的 RGB」
      // 色差：RGB 通道偏移 —— 模拟镜头玻璃对不同波长折射率不同
      vec2 offset = (uv - 0.5) * uAberration; // 偏移量随距中心距离增大（真实镜头特性：边缘色差明显）
      float r = texture2D(tDiffuse, uv - offset).r; // 红通道往外扩采样
      float g = texture2D(tDiffuse, uv).g; // 绿通道原位（人眼对绿最敏感，作基准）
      float b = texture2D(tDiffuse, uv + offset).b; // 蓝通道往内收采样
      return vec3(r, g, b); // 拼回一个「边缘彩虹分离」的颜色
    }

    vec3 bloomSample(vec2 uv) { // 简化 bloom：对邻域做盒式模糊
      // 简化 bloom：取周围 8 个样本模糊 + 提亮
      vec2 texel = 1.0 / uResolution * 3.0; // 一个 texel 的 uv 尺寸 ×3：模糊半径（步长）
      vec3 sum = vec3(0.0); // 邻域颜色累加器
      for (int x = -2; x <= 2; x++) { // 5x5 = 25 次采样的双重循环（成本高但效果直观）
        for (int y = -2; y <= 2; y++) {
          vec2 off = vec2(float(x), float(y)) * texel; // 当前采样点偏移
          sum += sampleColor(uv + off); // 累加（采样本身还带色差）
        }
      }
      return sum / 25.0; // 平均 => 盒式滤波结果
    }

    void main() { // 主函数：按 色差 -> 辉光 -> 饱和度 -> 暗角 的顺序叠加效果
      vec3 col = sampleColor(vUv); // ① 基础色（含色差）
      
      // Bloom：提取亮色 + 模糊叠加
      vec3 bloom = bloomSample(vUv); // ② 邻域模糊版场景
      float brightness = dot(col, vec3(0.299, 0.587, 0.114)); // ③ 当前像素亮度（RGB->灰度的加权点积）
      vec3 bloomContrib = bloom * uBloom * 0.6 * brightness; // 亮度加权：只有「本身亮」的像素才吃到光晕（简化版阈值思想）
      col += bloomContrib; // ④ 把光晕加回原色：亮处向周围「溢出」
      
      // 饱和度 —— 转灰度再按比例插值回彩色
      float gray = dot(col, vec3(0.299, 0.587, 0.114)); // 再算一次（加了 bloom 后的）亮度
      col = mix(vec3(gray), col, uSaturation); // mix(灰, 彩色, s)：s=1 不变 / 0 纯灰 / 2 浓艳
      
      // 暗角 —— 离屏幕中心越远越暗：vig = 1 - d² · 强度
      vec2 dist = vUv - 0.5; // 距中心的向量（各分量 ±0.5）
      float vig = 1.0 - dot(dist, dist) * uVignette * 2.5; // dot(d,d)=距离平方：角上最暗，2.5 是调过的增益
      col *= vig; // 整体乘上暗角系数
      
      gl_FragColor = vec4(col, 1.0); // 输出最终颜色（alpha=1 不透明）
    }
  \`,
})
const ppQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ppMaterial) // 2x2 的面片：在正交相机下正好铺满 NDC 全屏
ppScene.add(ppQuad)

// RenderTarget —— 离屏画布：本质是一张住在 GPU 上的纹理
// LinearFilter：双线性过滤，采样之间平滑插值，避免闪烁/锯齿
const rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })

let t = 0 // 时间累计
function animate() { // 渲染循环：每帧「两遍渲染」
  requestAnimationFrame(animate) // 调度下一帧
  t += 0.016 // 时间推进
  
  // 场景动画 —— 让画面动起来，后处理效果更容易观察
  objects.forEach((m, i) => { // 每个发光体
    m.rotation.y += m.userData.spin // 绕 y 自转（速度各不相同）
    m.rotation.x += m.userData.spin * 0.7 // 绕 x 慢速翻滚
    m.position.y = 0.5 + Math.sin(t + i) * 0.2 // 上下浮动（相位错开）
  })
  
  // 渲染到 RT —— Pass 1：场景 -> 离屏纹理（场景只被光栅化这一次）
  renderer.setRenderTarget(rt) // 把输出重定向到 RenderTarget
  renderer.render(scene, camera) // 主场景渲染进 rt.texture
  
  // 后处理 —— Pass 2：全屏四边形采 rt 纹理做滤镜 -> 屏幕
  ppMaterial.uniforms.tDiffuse.value = rt.texture // 把 Pass 1 结果作为输入纹理
  renderer.setRenderTarget(null) // 恢复输出到屏幕（忘了恢复 = 经典黑屏 bug）
  renderer.render(ppScene, ppCamera) // 画全屏四边形，每个像素执行一遍 fragmentShader
}

function applyParams() { // 参数回调：把参数值写入 shader uniforms
  if (typeof PARAMS === 'undefined') return // 沙箱可能未注入 PARAMS，先防错
  ppMaterial.uniforms.uBloom.value = PARAMS.bloom ?? 1.5 // 辉光强度 -> uniform
  ppMaterial.uniforms.uVignette.value = PARAMS.vignette ?? 0.5 // 暗角强度 -> uniform
  ppMaterial.uniforms.uAberration.value = PARAMS.aberration ?? 0.005 // 色差强度 -> uniform
  ppMaterial.uniforms.uSaturation.value = PARAMS.saturation ?? 1.1 // 饱和度 -> uniform
  // uniform 一更新，下一帧立刻生效 —— 这是「shader 参数区」的标准连接方式
}
applyParams() // 初始化时先同步一次默认值
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数变化回调

function resize() { // 窗口自适应：renderer / 相机 / RT / uResolution 四联动
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 边距 => 正方形
  renderer.setSize(s, s) // 画布尺寸
  camera.aspect = 1 // 宽高比 1
  camera.updateProjectionMatrix() // 更新投影
  rt.setSize(s, s) // RT 也要跟着缩放：否则采样错位出现格子纹/闪烁
  ppMaterial.uniforms.uResolution.value.set(s, s) // uResolution 同步：texel 尺寸正确，模糊半径才不漂移
}
window.addEventListener('resize', resize) // 监听窗口变化

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#050510'
resize()
animate()
`.trim()

const SHIELD_CODE = `// 能量盾特效 —— 菲涅尔 + 噪声扫描 + 脉冲
// ============================================================
// 【总览】本代码演示 8.4 节核心：用 ShaderMaterial 实现科幻能量盾。
// 五层配方（对应正文）：
//   1. 球体几何 —— 包裹目标的透明罩
//   2. 菲涅尔边缘光 —— Schlick 近似 F = (1 - cosθ)^p，边缘亮中心透明
//   3. 噪声扰动 —— 3D value noise 打破完美几何感，让边缘「能量流动」
//   4. 扫描线 —— 沿 Y 轴循环移动的亮带（「系统运行中」的暗示）
//   5. 脉冲 + 加法混合 —— 亮度呼吸；AdditiveBlending 下黑色=无影响，
//      天然解决「透明盾挡视线」的矛盾
// ============================================================
const scene = new THREE.Scene() // 场景
scene.background = new THREE.Color(0x0a0615) // 深紫黑背景
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100) // 透视相机
camera.position.set(0, 0.5, 4) // 正面偏上机位
camera.lookAt(0, 0, 0) // 注视盾心
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 渲染器
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// 被护盾包裹的物体（几个几何体当「内部物体」）—— 用于验证「盾不挡视线」
const innerGroup = new THREE.Group() // 内部物体编组（便于整体旋转）
const core = new THREE.Mesh( // 中心核：二十面体（低多边形科幻感）
  new THREE.IcosahedronGeometry(0.7, 1), // 半径 0.7，细分 1
  new THREE.MeshStandardMaterial({ color: 0x4488ff, metalness: 0.6, roughness: 0.4, flatShading: true }) // 平面着色：凸显多边形棱角
)
innerGroup.add(core)

for (let i = 0; i < 4; i++) { // 4 颗环绕的八面体「卫星」
  const s = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.25, 0), // 小八面体
    new THREE.MeshStandardMaterial({ color: 0xff66aa, metalness: 0.7, roughness: 0.3, flatShading: true }) // 粉色金属
  )
  const a = (i / 4) * Math.PI * 2 // 均分圆周
  s.position.set(Math.cos(a) * 1.1, Math.sin(i) * 0.3, Math.sin(a) * 1.1) // 绕核分布
  s.userData.spin = 0.01 + i * 0.005 // 各自的自转速度
  innerGroup.add(s)
}
scene.add(innerGroup)

// 能量盾 —— ShaderMaterial：本例主角，全自定义 GLSL
const shieldMat = new THREE.ShaderMaterial({
  uniforms: { // CPU -> GPU 的参数通道（参数实时改这些值）
    uTime: { value: 0 }, // 时间（驱动噪声流动/扫描线/脉冲）
    uFresnelPower: { value: 2.5 }, // 菲涅尔幂次：越大边缘光越细锐
    uPulseSpeed: { value: 1.0 }, // 呼吸脉冲频率
    uScanSpeed: { value: 2.0 }, // 扫描线移动速度
    uNoiseAmount: { value: 0.3 }, // 边缘噪声扰动强度
  },
  vertexShader: \` // 顶点着色器：准备好片元阶段需要的几何信息（varying 插值传递）
    varying vec3 vNormal; // 视图空间法线
    varying vec3 vViewDir; // 视图空间视线方向
    varying vec3 vWorldPos; // 世界坐标（噪声采样用）
    varying vec2 vUv; // 纹理坐标
    void main() {
      vUv = uv; // 传 uv（本例主 shader 未直接用，留作扩展）
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0); // 顶点变换到视图空间（相机在原点）
      vNormal = normalize(normalMatrix * normal); // 法线 -> 视图空间：N 与 V 必须同空间点积才有意义
      vViewDir = normalize(-mvPos.xyz); // 视线 = -片元位置：相机在视图空间原点，指向片元取负即指向相机
      vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz; // 顶点 -> 世界坐标（噪声「贴」在球面上用）
      gl_Position = projectionMatrix * mvPos; // 视图空间 -> 裁剪空间（标准输出）
    }
  \`,
  fragmentShader: \` // 片元着色器：菲涅尔 + 噪声 + 扫描 + 脉冲 -> 颜色与透明度
    precision highp float; // 高精度浮点
    uniform float uTime; // 时间
    uniform float uFresnelPower; // 菲涅尔幂次
    uniform float uPulseSpeed; // 脉冲速度
    uniform float uScanSpeed; // 扫描速度
    uniform float uNoiseAmount; // 噪声强度
    varying vec3 vNormal; // 视图空间法线（顶点阶段传入）
    varying vec3 vViewDir; // 视线方向
    varying vec3 vWorldPos; // 世界坐标
    varying vec2 vUv; // uv

    // 简易噪声 —— hash：把格点坐标映射为 [0,1) 伪随机数
    float hash(vec3 p) {
      // 经典手法：大系数点积 + sin + fract —— 输入微变则输出剧变
      return fract(sin(dot(p, vec3(12.9898, 78.233, 45.543))) * 43758.5453);
    }
    // noise：三线性插值 value noise —— 格点随机值 + 平滑插值
    float noise(vec3 p) {
      vec3 i = floor(p); // 格点整数坐标
      vec3 f = fract(p); // 格内小数部分 [0,1)
      f = f * f * (3.0 - 2.0 * f); // smoothstep 曲线：把线性插值变平滑（C1 连续）
      // 8 个角点的 hash 值
      float n000 = hash(i);
      float n100 = hash(i + vec3(1,0,0));
      float n010 = hash(i + vec3(0,1,0));
      float n110 = hash(i + vec3(1,1,0));
      float n001 = hash(i + vec3(0,0,1));
      float n101 = hash(i + vec3(1,0,1));
      float n011 = hash(i + vec3(0,1,1));
      float n111 = hash(i + vec3(1,1,1));
      // 三线性插值：先沿 x 轴 4 次……
      float nx00 = mix(n000, n100, f.x);
      float nx10 = mix(n010, n110, f.x);
      float nx01 = mix(n001, n101, f.x);
      float nx11 = mix(n011, n111, f.x);
      // ……再沿 y 轴 2 次……
      float nxy0 = mix(nx00, nx10, f.y);
      float nxy1 = mix(nx01, nx11, f.y);
      return mix(nxy0, nxy1, f.z); // ……最后沿 z 轴 1 次 => 连续 3D 噪声
    }

    void main() { // 主函数：计算盾面的每个像素
      vec3 normal = normalize(vNormal); // 归一化法线（插值后长度可能不为 1）
      vec3 viewDir = normalize(vViewDir); // 归一化视线
      
      // 菲涅尔 —— Schlick 近似的简化版（忽略 F0 项）：
      // F = (1 - max(dot(N,V),0))^p
      // 中心处 dot(N,V)≈1 => F≈0（暗/透明）；边缘处 dot(N,V)≈0 => F≈1（亮）
      // max(...,0) 防止背面法线出现负值 => pow 出 NaN
      float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), uFresnelPower);
      
      // 噪声扰动边缘 —— 用「世界坐标×3 + 时间偏移」采样：
      // 世界坐标采样 => 噪声固定在球面上跟着物体走；加 uTime => 能量流动
      float n = noise(vWorldPos * 3.0 + vec3(0.0, uTime * uScanSpeed * 0.3, 0.0));
      fresnel += (n - 0.5) * uNoiseAmount * 0.8; // 噪声值 [0,1] 居中到 [-0.5,0.5] 再加权扰动
      fresnel = clamp(fresnel, 0.0, 1.0); // 扰动后可能越界，钳回 [0,1]
      
      // 扫描线（沿 Y 轴移动的亮带）
      float scanY = fract(uTime * uScanSpeed * 0.3) * 2.0 - 1.0; // 扫描带当前 y 位置：fract 循环 [0,1) -> 映射到 [-1,1]
      float scan = 1.0 - abs(vWorldPos.y - scanY) * 3.0; // 距扫描带越近越亮：线性衰减，3.0 控制带宽
      scan = max(0.0, scan); // 负值截断 => 得到一条有限宽度的亮带
      
      // 脉冲 —— 0.5 + 0.5·sin(t·ω)：把 [-1,1] 的 sin 映射到 [0,1] 的呼吸曲线
      float pulse = 0.5 + 0.5 * sin(uTime * uPulseSpeed * 2.0);
      
      // 颜色：青色能量盾 —— 基础色（暗青）到亮色（近白青）按强度插值
      vec3 baseCol = vec3(0.2, 0.6, 1.0); // 基础青蓝
      vec3 brightCol = vec3(0.8, 0.95, 1.0); // 峰值亮色（偏白）
      
      // 三项叠加：fresnel 为主体 + 扫描带贡献 0.5 + 脉冲贡献 0.2
      // 「多个弱效果相加」是特效 shader 的通用设计模式
      float intensity = fresnel + scan * 0.5 + pulse * 0.2;
      vec3 col = mix(baseCol, brightCol, intensity * 0.7); // 越亮越偏白
      float alpha = clamp(intensity * 0.9, 0.0, 1.0); // 强度直接决定透明度：中心≈全透
      
      gl_FragColor = vec4(col, alpha); // 输出（配合加法混合，黑色区域=完全不影响画面）
    }
  \`,
  transparent: true, // 半透明三件套之一：开启透明渲染队列
  blending: THREE.AdditiveBlending, // 加法混合：颜色直接叠上画面，盾中心输出黑≈完全透明
  side: THREE.DoubleSide, // 双面渲染：相机转到盾内部时仍可见
  depthWrite: false, // 不写深度：不挡内部物体的深度测试
})

const shield = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 48), shieldMat) // 盾本体：半径 1.6 高细分球
scene.add(shield)

// 背景星 —— 200 颗球面均匀分布的星点，提供旋转参照物
const starGeo = new THREE.BufferGeometry()
const starPos = new Float32Array(200 * 3) // 200 星 × xyz
for (let i = 0; i < 200; i++) {
  const r = 8 + Math.random() * 4 // 半径 8~12 的外壳
  const th = Math.random() * Math.PI * 2 // 水平角均匀采样
  const ph = Math.acos(2 * Math.random() - 1) // acos(2u-1)：球面均匀采样（避免两极堆积）
  starPos[i * 3] = r * Math.sin(ph) * Math.cos(th) // 球坐标 -> x
  starPos[i * 3 + 1] = r * Math.cos(ph) // -> y
  starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) // -> z
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3)) // 位置挂 GPU
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.6 })) // 小白点
scene.add(stars)

// 光照 —— 给内部物体（核 + 卫星）照明；盾本身是 unlit 的 ShaderMaterial 不受影响
scene.add(new THREE.AmbientLight(0xffffff, 0.4)) // 环境光
const dl = new THREE.DirectionalLight(0xffffff, 0.8) // 方向光
dl.position.set(3, 4, 3) // 右上前方
scene.add(dl)

let t = 0 // 时间累计
function animate() { // 渲染循环
  requestAnimationFrame(animate) // 调度下一帧
  t += 0.016 // 时间推进
  shieldMat.uniforms.uTime.value = t // 把时间喂给 shader：驱动噪声/扫描/脉冲
  innerGroup.rotation.y += 0.005 // 内部编组缓慢自转（展示盾透明性）
  innerGroup.rotation.x += 0.003 // 慢速俯仰
  innerGroup.children.forEach(c => { // 每颗卫星自转
    if (c.userData?.spin) c.rotation.y += c.userData.spin // 有 spin 数据才转
  })
  stars.rotation.y += 0.001 // 星空极慢旋转（增加空间运动感）
  renderer.render(scene, camera) // 输出一帧
}

// 鼠标旋转护盾视角 —— 简易轨道相机（球坐标定位）
let dragging = false, px = 0, py = 0, ry = 0, rx = 0.2 // 拖拽态 / 上次坐标 / 经角 / 纬角
const canvas = renderer.domElement // 画布
canvas.style.cursor = 'grab' // 手型光标
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' }) // 按下开始拖拽
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' }) // 松开（挂 window 防漏）
window.addEventListener('mousemove', e => { // 拖拽移动
  if (!dragging) return // 非拖拽忽略
  const dx = e.clientX - px, dy = e.clientY - py // 位移量
  ry += dx * 0.01 // 经角
  rx = Math.max(-1, Math.min(1, rx + dy * 0.01)) // 纬角钳制 [-1, 1]：可微俯瞰但不穿极点
  px = e.clientX; py = e.clientY // 更新参考点
  const r = 4 // 轨道半径（在盾外）
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 0.5, Math.cos(ry) * Math.cos(rx) * r) // 球坐标定位
  camera.lookAt(0, 0, 0) // 注视盾心
})

function applyParams() { // 参数回调：参数 -> uniforms，下一帧即生效
  if (typeof PARAMS === 'undefined') return // 沙箱防错
  shieldMat.uniforms.uFresnelPower.value = PARAMS.fresnelPower ?? 2.5 // 菲涅尔幂次（大=细锐边缘线）
  shieldMat.uniforms.uPulseSpeed.value = PARAMS.pulseSpeed ?? 1.0 // 脉冲频率
  shieldMat.uniforms.uScanSpeed.value = PARAMS.scanSpeed ?? 2.0 // 扫描速度
  shieldMat.uniforms.uNoiseAmount.value = PARAMS.noiseAmount ?? 0.3 // 噪声扰动量
}
applyParams() // 初始同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

function resize() { // 窗口自适应（正方形画布）
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 边距
  renderer.setSize(s, s) // 应用尺寸
  camera.aspect = 1 // 宽高比 1
  camera.updateProjectionMatrix() // 更新投影矩阵
}
window.addEventListener('resize', resize) // 监听 resize

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0a0615'
resize()
animate()
`.trim()

const BILLBOARD_CODE = `// 公告板（Billboard）与 Sprite —— 让面片永远面向相机
// ============================================================
// 【总览】本代码演示 8.5 节核心：让 2D 面片在 3D 世界以假乱真的三种路径。
//   路径一：THREE.Sprite —— 引擎内置公告板，自动面向相机（12 个光斑精灵）
//   路径二：手动 billboard —— 普通面片每帧 quaternion.copy(camera.quaternion)
//          数学本质：物体朝向 = 相机旋转的逆，两者抵消 => 屏幕投影恒定
//   对照组：一个「不转」的普通面片 —— 相机环绕时侧看成一条线（穿帮）
// 纹理零依赖：用 2D Canvas 程序化画径向渐变光斑（CanvasTexture）。
// ============================================================
const scene = new THREE.Scene() // 场景
scene.background = new THREE.Color(0x080c14) // 深蓝黑背景
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100) // 透视相机
camera.position.set(0, 2, 7) // 初始机位（animate 里会被自动环绕覆盖）
camera.lookAt(0, 1, 0) // 注视场景中部
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 渲染器
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// ---- 程序化生成一张柔和光斑纹理（CanvasTexture，不依赖外部图片）----
function makeGlowTexture(inner, outer) { // 工厂函数：中心色 + 过渡色 => 一张光斑纹理
  const c = document.createElement('canvas') // 离屏 2D 画布
  c.width = c.height = 128 // 128x128 足够（加法混合下不需要高分辨率）
  const ctx = c.getContext('2d') // 2D 绘图上下文
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62) // 径向渐变：内圈半径 4 -> 外圈 62（略小于画布）
  g.addColorStop(0, inner)   // 中心亮色
  g.addColorStop(0.4, outer) // 中间过渡色
  g.addColorStop(1, 'rgba(0,0,0,0)') // 边缘完全透明 —— 关键！否则看到一张张「方片纸」
  ctx.fillStyle = g // 填充样式设为渐变
  ctx.fillRect(0, 0, 128, 128) // 铺满整个画布
  const tex = new THREE.CanvasTexture(c) // 把 Canvas 包装成 GPU 纹理
  return tex // 返回可用的纹理
}

// ---- 方法一：THREE.Sprite（Three.js 内置公告板）----
// Sprite 永远面向相机，且大小自动按距离缩放（sizeAttenuation）
const spriteGroup = new THREE.Group() // 精灵编组（便于统一管理）
const spritePalette = [ // 三种配色的调色板：程序化纹理的好处 —— 参数即风格
  makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,140,60,0.6)'), // 橙色光斑
  makeGlowTexture('rgba(255,255,255,1)', 'rgba(60,180,255,0.6)'), // 蓝色光斑
  makeGlowTexture('rgba(255,255,255,1)', 'rgba(160,80,255,0.6)'), // 紫色光斑
]
const sprites = [] // 精灵引用列表（animate 里驱动漂浮）
for (let i = 0; i < 12; i++) { // 沿圆周放 12 个精灵
  const mat = new THREE.SpriteMaterial({ // Sprite 专用材质
    map: spritePalette[i % 3], // 轮流使用三种光斑
    transparent: true, // 透明开启
    blending: THREE.AdditiveBlending, // 加法混合：黑色部分=完全透明，光斑融入场景
    depthWrite: false, // 不写深度：多光斑交叠不出现排序黑块
  })
  const sp = new THREE.Sprite(mat) // 创建精灵（自动 billboard，无需任何代码）
  const a = (i / 12) * Math.PI * 2 // 均分圆周
  sp.position.set(Math.cos(a) * 2.5, 0.6 + (i % 4) * 0.5, Math.sin(a) * 2.5) // 圆周分布、高度错落
  const s = 0.5 + Math.random() * 0.4 // 随机大小
  sp.scale.set(s, s, 1) // Sprite 用 scale 控制大小（z 分量无用）
  sp.userData.baseY = sp.position.y // 记住基准高度（漂浮动画围绕它上下）
  sp.userData.phase = Math.random() * Math.PI * 2 // 随机相位：各精灵不同步浮动
  spriteGroup.add(sp)
  sprites.push(sp)
}
scene.add(spriteGroup)

// ---- 方法二：手动 Billboard（普通面片每帧拷贝相机朝向）----
// 一个「水晶柱」顶端的光环面片，每帧 quaternion.copy(camera.quaternion)
const pillar = new THREE.Mesh( // 手动 billboard 的「载体」：一根水晶柱
  new THREE.CylinderGeometry(0.15, 0.25, 2.2, 12), // 细高圆台
  new THREE.MeshStandardMaterial({ color: 0x2a3a55, metalness: 0.7, roughness: 0.35 }) // 金属质感
)
pillar.position.set(0, 1.1, 0) // 底面贴地（高 2.2 的一半）
scene.add(pillar)

const boardTex = makeGlowTexture('rgba(255,255,255,0.95)', 'rgba(120,255,190,0.55)') // 绿色光环贴图
const boardMat = new THREE.MeshBasicMaterial({ // 面片材质（unlit：光斑不需要受光）
  map: boardTex, // 光斑纹理
  transparent: true, // 透明
  blending: THREE.AdditiveBlending, // 加法混合
  depthWrite: false, // 不写深度
  side: THREE.DoubleSide, // 双面：billboard 后某些角度可能看到背面
})
const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), boardMat) // 1.6m 见方的面片
board.position.set(0, 2.5, 0) // 柱顶端
scene.add(board)

// 对照组：一个「不转」的普通面片（倾斜放置，转相机时能看到它侧面变扁）
const flatMat = boardMat.clone() // 克隆材质（避免改 opacity 时互相影响）
flatMat.color = new THREE.Color(0.8, 0.5, 1.0) // 染成紫色以示区别
const flat = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), flatMat) // 略小的面片
flat.position.set(2.2, 2.5, 0) // 放在 billboard 旁边
flat.rotation.y = Math.PI / 5 // 故意不正对相机
scene.add(flat)

// 地面 + 光照 —— 空间参照与水晶柱照明
scene.add(new THREE.GridHelper(12, 12, 0x1d2a40, 0x121a2a)) // 暗色网格
scene.add(new THREE.AmbientLight(0xffffff, 0.35)) // 环境光
const dl = new THREE.DirectionalLight(0xffffff, 0.8) // 方向光
dl.position.set(3, 6, 4) // 右上前方
scene.add(dl)

let t = 0 // 时间累计
let billboardEnabled = true // true = 手动 billboard 生效
function animate() { // 渲染循环
  requestAnimationFrame(animate) // 下一帧
  t += 0.016 // 时间推进

  // 相机自动缓慢环绕，方便观察「永远面向相机」的效果
  if (!dragging) { // 用户没在拖拽时才自动转（拖拽优先）
    ry += 0.0025 // 缓慢增加经角
    updateCamera() // 按新的经纬角重摆相机
  }

  // Sprite 上下漂浮（Sprite 的 position 就是中心点，缩放通过 scale 控制）
  sprites.forEach(sp => { // 每个精灵绕基准高度正弦漂浮
    sp.position.y = sp.userData.baseY + Math.sin(t * 1.5 + sp.userData.phase) * 0.15 // sin 漂浮：相位随机 => 不同步
  })

  // 手动 billboard：每帧把面片朝向对齐到相机 —— 这就是公告板的全部秘密
  // 原理：物体最终朝向 = 模型旋转 × 相机旋转；copy 相机的四元数正好抵消相机旋转，
  // 面片在屏幕上的投影恒定不变。注意时机：相机更新之后、render 之前。
  if (billboardEnabled) { // 开关打开时
    board.quaternion.copy(camera.quaternion) // 对齐到相机朝向（一行完成球形 billboard）
  }

  renderer.render(scene, camera) // 输出一帧
}

// 鼠标拖拽旋转相机（松手后恢复自动环绕）
let dragging = false, px = 0, py = 0, ry = 0.4, rx = 0.25 // 拖拽态 / 上次坐标 / 经角 / 纬角
const canvas = renderer.domElement // 画布
canvas.style.cursor = 'grab' // 手型光标
function updateCamera() { // 按当前经纬角把相机摆到轨道上（球坐标）
  const r = 7 // 轨道半径
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r) // 球坐标 -> 位置
  camera.lookAt(0, 1.2, 0) // 注视场景中部
}
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' }) // 按下：暂停自动环绕
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' }) // 松开：恢复自动环绕
window.addEventListener('mousemove', e => { // 拖拽移动：手动改经纬角
  if (!dragging) return // 非拖拽忽略
  ry += (e.clientX - px) * 0.01 // 经角随水平位移
  rx = Math.max(0.05, Math.min(1.2, rx + (e.clientY - py) * 0.01)) // 纬角钳制 (0.05, 1.2)：不穿地不顶视
  px = e.clientX; py = e.clientY // 更新参考点
  updateCamera() // 立即应用新机位
})

// 点击画布：切换手动 billboard 的开/关，直观对比
canvas.addEventListener('click', () => { // 点击切换
  billboardEnabled = !billboardEnabled // 开关翻转
  if (!billboardEnabled) board.rotation.set(0.3, Math.PI / 4, 0) // 随便歪一个角度 // 关闭后给面片一个固定歪斜姿态，展示「不 billboard」的穿帮
})

function applyParams() { // 参数回调：参数 -> 精灵与面片
  if (typeof PARAMS === 'undefined') return // 沙箱防错
  // sprite 大小整体缩放：读参数
  const scale = PARAMS.spriteScale ?? 1 // 参数：整体缩放系数
  sprites.forEach((sp, i) => { // 重设每个精灵大小
    const s = (0.5 + ((i * 37) % 10) / 25) * scale // 用 i 的散列代替 random：参数变化后尺寸稳定可复现
    sp.scale.set(s, s, 1) // 应用新尺寸
  })
  // 透明度
  const op = PARAMS.opacity ?? 0.9 // 参数：透明度
  sprites.forEach(sp => { sp.material.opacity = op }) // 精灵逐个设置
  boardMat.opacity = op // 手动 billboard 面片同步
  // 手动 billboard 开关（0.5 为阈值）
  billboardEnabled = PARAMS.isBillboard ?? true // 布尔开关
}
applyParams() // 初始同步
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

function resize() { // 窗口自适应（正方形画布）
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 边距
  renderer.setSize(s, s) // 应用尺寸
  camera.aspect = 1 // 宽高比 1
  camera.updateProjectionMatrix() // 更新投影
}
window.addEventListener('resize', resize) // 监听 resize

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#080c14'
document.body.style.cursor = 'grab'
resize()
animate()
`.trim()

const PHYSICS_BOUNCE_CODE = `// 碰撞检测与简单物理 —— 球体相交 + AABB 边界 + 重力弹跳
// ============================================================
// 【总览】本代码演示 8.6 节核心：不用物理引擎手写刚体弹跳模拟。
// 物理循环三步骨架（对应正文）：
//   ① 积分：半隐式欧拉（先 vel += g·dt，再 pos += vel·dt）
//   ② 检测：球 vs 球（距离比较）+ 球 vs AABB 墙（逐轴范围判断）
//   ③ 响应：位置修正（分开重叠）+ 冲量反弹（等质量 j = -(1+e)·vN/2）
// 帧率无关性：固定步长 FIXED_DT + accumulator 累积器（Unity fixedUpdate 同款机制）。
// 物理数据（pos/vel）与渲染对象（mesh）彻底分离，每步末尾同步一次。
// ============================================================
const scene = new THREE.Scene() // 场景
scene.background = new THREE.Color(0x0a0e16) // 深蓝黑背景
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200) // 透视相机（远裁剪 200 容纳整个箱子）
camera.position.set(7, 5, 9) // 斜上方俯瞰机位
camera.lookAt(0, 1.5, 0) // 注视箱体中部
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 渲染器
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// ---- 场地：一个方形边界（墙），用线框表示 AABB ----
const BOUND = 3 // 半边长：墙位于 x/z = ±3（轴对齐包围盒因此得名 AABB）
const boxGeo = new THREE.BoxGeometry(BOUND * 2, 4, BOUND * 2) // 6x4x6 的方盒（仅用来生成边线）
const walls = new THREE.LineSegments( // 用「只有棱线」的线框直观展示碰撞边界
  new THREE.EdgesGeometry(boxGeo), // 提取几何体的 12 条棱
  new THREE.LineBasicMaterial({ color: 0x3a5a8a }) // 暗蓝色线
)
walls.position.y = 2 // 抬高半个高度：盒底贴地
scene.add(walls)
scene.add(new THREE.GridHelper(BOUND * 2, 10, 0x22304a, 0x161f33)) // 地面网格
scene.add(new THREE.AmbientLight(0xffffff, 0.4)) // 环境光
const dl = new THREE.DirectionalLight(0xffffff, 0.9) // 方向光
dl.position.set(5, 8, 5) // 右上前方
scene.add(dl)

// ---- 球体数据：位置 / 速度 / 半径（结构化的「物理数据」与渲染网格分离）----
// 关键原则：不要拿 mesh.position 当物理状态 —— 渲染插值/特效偏移都会污染物理
const BALL_COUNT = 14 // 球数（两两检测 91 对/步，O(n²) 在此规模毫无压力）
const balls = [] // 物理实体列表
const palette = [0xff7755, 0x55ccff, 0xffdd55, 0xaa77ff, 0x66ffaa] // 五色循环
for (let i = 0; i < BALL_COUNT; i++) { // 初始化每个球
  const r = 0.25 + Math.random() * 0.3 // 随机半径 [0.25, 0.55]
  const mesh = new THREE.Mesh( // 渲染网格（只读展示，不当物理状态）
    new THREE.SphereGeometry(r, 24, 24), // 与物理半径一致的球
    new THREE.MeshStandardMaterial({
      color: palette[i % palette.length], // 基础色（五色轮换）
      metalness: 0.3, roughness: 0.4, // 中等金属度/粗糙度
      emissive: palette[i % palette.length], emissiveIntensity: 0.15, // 自发光底 0.15：碰撞时会通过提升 emissiveIntensity 发光反馈
    })
  )
  scene.add(mesh)
  balls.push({ // 物理实体 = 渲染对象 + 物理数据
    mesh, radius: r, // 网格 + 碰撞半径
    pos: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4), // 随机初始位置（空中散开）
    vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 2, (Math.random() - 0.5) * 6), // 随机初速度（有水平分量 => 开局就互相碰撞）
  })
}

// 碰撞计数显示（撞击时闪烁的文字提示用小球发光代替）
let impactGlow = 0 // 碰撞发光强度 [0,1]：碰撞时 +0.4，每帧 ×0.94 指数衰减

// ---- 物理更新（固定步长，比每帧可变 dt 更稳定）----
const FIXED_DT = 1 / 60 // 固定物理步长：60Hz；帧率波动不影响物理结果（确定性）
let accumulator = 0 // 时间累积器：把真实帧间隔攒起来，够一步走一步
let lastTime = performance.now() // 上一帧时间戳（performance.now 精度高于 Date.now）

function physicsStep() { // 一个物理步：积分 -> 边界碰撞 -> 球球碰撞
  const gravity = PARAMS?.gravity ?? 12 // 参数：重力加速度 g
  const restitution = PARAMS?.restitution ?? 0.75 // 参数：弹性系数 e（0=铅球，1=完全弹性）
  const radiusScale = PARAMS?.ballSize ?? 1 // 参数：整体缩放（碰撞半径随之同步 —— 碰撞体与渲染体同步的最小示例）

  for (const b of balls) { // 逐球积分与边界处理
    // 1. 积分：重力加速度 → 速度 → 位置（半隐式欧拉）
    // 顺序是「先速度后位置」：对称欧拉在弹跳系统中能量守恒好；
    // 反过来（显式欧拉）能量会越积越多，球会越弹越高
    b.vel.y -= gravity * FIXED_DT // 速度积分：vy -= g·dt（重力只作用于 y）
    b.pos.addScaledVector(b.vel, FIXED_DT) // 位置积分：pos += vel·dt（一行完成三轴）

    // 2. 地板碰撞（AABB 的一个面）：位置钳制 + 法线速度反弹
    if (b.pos.y - b.radius < 0) { // 球底低于地面 => 穿透
      b.pos.y = b.radius // 位置钳制：直接抬回贴地（最简单的穿透修正）
      if (b.vel.y < 0) b.vel.y = -b.vel.y * restitution // 只在向下时反弹：vy' = -vy·e（墙/地板=质量无穷大，法线速度取反乘 e）
      // 水平摩擦：每次落地削一点切向速度
      b.vel.x *= 0.985 // x 摩擦：能量耗散让世界静下来
      b.vel.z *= 0.985 // z 摩擦：同上
      // 反弹速度太小就贴地静止，避免无限抖动
      if (Math.abs(b.vel.y) < 0.3) b.vel.y = 0 // 静止阈值：微小弹跳归零（防浮点误差抖动）
    }

    // 3. 四面墙碰撞（AABB 边界）—— 逐轴独立处理：钳制位置 + 法线速度取反乘 e
    const lim = BOUND - b.radius // 考虑球心到墙面的有效界限（墙位 - 半径）
    if (b.pos.x > lim) { b.pos.x = lim; b.vel.x = -Math.abs(b.vel.x) * restitution } // +X 墙：钳回并确保速度朝 -X
    if (b.pos.x < -lim) { b.pos.x = -lim; b.vel.x = Math.abs(b.vel.x) * restitution } // -X 墙：钳回并确保速度朝 +X
    if (b.pos.z > lim) { b.pos.z = lim; b.vel.z = -Math.abs(b.vel.z) * restitution } // +Z 墙
    if (b.pos.z < -lim) { b.pos.z = -lim; b.vel.z = Math.abs(b.vel.z) * restitution } // -Z 墙

    // 4. 同步渲染网格 —— 物理算完统一写回 mesh（单向：物理 -> 渲染）
    b.mesh.position.copy(b.pos) // 网格位置 = 物理位置
    b.mesh.scale.setScalar(radiusScale) // 网格缩放 = 参数尺寸
    // 有效半径也随缩放变化（用于球球碰撞）
    b.effR = b.radius * radiusScale // effR = 基础半径 × 缩放：碰撞体跟随视觉尺寸
  }

  // 5. 球与球碰撞：两两检测（O(n²)，小规模够用）
  for (let i = 0; i < balls.length; i++) { // 每个球……
    for (let j = i + 1; j < balls.length; j++) { // ……只与「后面的」配对（避免重复 & 自碰）
      const A = balls[i], B = balls[j] // 碰撞对
      const d = new THREE.Vector3().subVectors(B.pos, A.pos) // 中心连线向量（也是碰撞法线方向）
      const dist = d.length() // 中心距
      const minDist = (A.effR ?? A.radius) + (B.effR ?? B.radius) // 恰好接触的距离 = 两半径之和
      if (dist < minDist && dist > 1e-6) { // 重叠 = 相撞；dist>1e-6 防完全重合时 normalize 出 NaN
        // 分离：把两个球沿碰撞法线推开一半重叠量
        const n = d.multiplyScalar(1 / dist) // 单位法线 // 归一化 => 从 A 指向 B 的单位向量
        const overlap = (minDist - dist) / 2 // 重叠量的一半：各退一半（等质量对称修正）
        A.pos.addScaledVector(n, -overlap) // A 沿 -n 退回
        B.pos.addScaledVector(n, overlap) // B 沿 +n 推出
        // 冲量：等质量弹性碰撞，交换法线速度分量
        const relVel = new THREE.Vector3().subVectors(B.vel, A.vel) // 相对速度（B 相对 A）
        const velAlongNormal = relVel.dot(n) // 相对速度在法线上的投影：<0 表示正在互相接近
        if (velAlongNormal < 0) { // 只对「正在接近」的对施冲量（已分离的不再施，防抖）
          // 冲量公式（等质量，质量项约分为 1/2）：
          // j = -(1 + e) · vN / 2，e 为弹性系数 —— e=1 完全弹性（法线速度交换），e=0 完全非弹性（一起走）
          const impulse = -(1 + restitution) * velAlongNormal / 2 // 冲量大小
          A.vel.addScaledVector(n, -impulse) // A 沿 -n 获得冲量
          B.vel.addScaledVector(n, impulse) // B 沿 +n 获得冲量（动量守恒：等大反向）
          impactGlow = Math.min(1, impactGlow + 0.4) // 碰撞反馈：发光强度 +0.4（封顶 1）
        }
      }
    }
  }
}

// 点击：给所有球一个向上的随机冲量（「拍一下箱子」）
renderer.domElement.addEventListener('click', () => { // 点击画布
  balls.forEach(b => { // 给每个球直接加速度 —— 这是「瞬时冲量」而非「力」
    b.vel.y += 6 + Math.random() * 4 // 向上踢 [6,10]：游戏里的击退/跳跃就是一次性改速度
    b.vel.x += (Math.random() - 0.5) * 4 // 随机水平扰动
    b.vel.z += (Math.random() - 0.5) * 4 // 随机水平扰动
  })
})

let t = 0 // 时间累计（本例未参与动画，备用）
function animate() { // 渲染循环：物理以固定步长推进，渲染每帧一次
  requestAnimationFrame(animate) // 调度下一帧
  const now = performance.now() // 当前高精度时间戳
  accumulator += Math.min((now - lastTime) / 1000, 0.1) // 防止切后台回来暴走 // 帧间隔（秒）累加进累积器，钳制上限 0.1s 防一口气模拟几百步
  lastTime = now // 更新时间戳

  // 固定步长累积器：保证物理稳定
  while (accumulator >= FIXED_DT) { // 攒够一个固定步长就走一步物理
    physicsStep() // 物理永远以 1/60 步进（确定且稳定）
    accumulator -= FIXED_DT // 消耗掉已模拟的时间
  }
  t += 0.016 // 时间推进

  // 碰撞发光缓慢衰减 —— ×0.94/帧 ≈ 指数衰减，形成「碰撞瞬间亮、随后熄灭」的反馈
  impactGlow *= 0.94 // 衰减发光
  balls.forEach(b => { b.mesh.material.emissiveIntensity = 0.15 + impactGlow * 0.8 }) // 底 0.15 + 碰撞增量 0.8：特效与物理联动

  renderer.render(scene, camera) // 输出一帧
}

function applyParams() { // 参数回调（参数变化时调用）
  if (typeof PARAMS === 'undefined') return // 沙箱防错
  // gravity / restitution / ballSize 每步直接读取，无需额外处理 —— physicsStep 每步都从 PARAMS 取值，天然实时生效
}
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// 鼠标拖拽旋转视角 —— 简易轨道相机
let dragging = false, px = 0, py = 0, ry = 0.65, rx = 0.4 // 拖拽态 / 上次坐标 / 经角 / 纬角
const canvas = renderer.domElement // 画布
canvas.style.cursor = 'grab' // 手型光标
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' }) // 按下开始拖拽
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' }) // 松开（挂 window 防漏）
window.addEventListener('mousemove', e => { // 拖拽移动
  if (!dragging) return // 非拖拽忽略
  ry += (e.clientX - px) * 0.01 // 经角随水平位移
  rx = Math.max(0.05, Math.min(1.4, rx + (e.clientY - py) * 0.01)) // 纬角钳制 (0.05, 1.4)：不穿地、可较高俯角
  px = e.clientX; py = e.clientY // 更新参考点
  const r = 11 // 轨道半径（箱外）
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r) // 球坐标定位
  camera.lookAt(0, 1.5, 0) // 注视箱体中部
})

function resize() { // 窗口自适应（正方形画布）
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边 - 边距
  renderer.setSize(s, s) // 应用尺寸
  camera.aspect = 1 // 宽高比 1
  camera.updateProjectionMatrix() // 更新投影
}
window.addEventListener('resize', resize) // 监听 resize

document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0a0e16'
resize()
animate()
`.trim()

export const ch08: IChapter = {
  id: 'ch08',
  title: '第八章：游戏特效原理',
  description: '粒子系统、后处理、技能特效怎么做',
  icon: 'Sparkles',
  sections: [
    {
      id: 'ch08-sec01',
      title: '8.1 游戏特效在做什么',
      chapterId: 'ch08',
      content: `## 本节效果目标

看完这一节，你应该能回答三个问题：**游戏特效（VFX）到底在做什么？它为什么能「骗」过你的眼睛？一个爆炸特效由哪几层结构拼出来的？** 右侧的预览是一个完整的爆炸特效 —— 粒子扩散 + 中心闪光 + 地面烟雾环 + 屏幕震动，你可以用参数调节每一个组成部分，直观感受「每一层拿掉之后爆炸感少了什么」。

## VFX（Visual Effects）是什么？

游戏特效就是游戏里那些「非实体」的视觉效果：爆炸、火焰、闪电、技能、烟雾、魔法阵、BUFF 光环、打击火花……它们不参与物理碰撞（通常也没有碰撞体），但承担了游戏中最重要的职责之一：**反馈**。你放了一个技能，如果没有满屏的光效、震动、粒子，玩家根本感觉不到「我打出了伤害」。

### 特效的本质：骗眼睛

特效的核心只有一件事：**骗眼睛**。让玩家觉得「哇，好酷！」，但实际上都是廉价的小把戏：

- 「火在烧」= 一堆带渐变贴图的面片按噪声路径乱飘
- 「爆炸了」= 一团粒子向外飞 + 一个快速变大的亮球
- 「发光」= 加法混合让颜色叠加超过 1，人眼就自动脑补成「在发光」
- 「有力量感」= 屏幕晃两下

理解这一点非常重要：**特效不是物理模拟，是美术化的时间轴动画**。你不需要真的模拟火焰的流体力学，只需要让结果「看起来像」。

### 常见手段速查

| 手段 | 用途 | 为什么有效 |
|------|------|------------|
| **粒子系统** | 火焰/烟雾/爆炸/魔法粉尘 | 大量小颗粒快速产生「量感」，大脑把一群运动相似的小点识别成整体现象 |
| **加法混合（Additive Blending）** | 发光/能量/爆炸闪光 | \`dst + src\` 叠加变亮，超过 1 就被截断为纯白，人眼觉得「过曝 = 发光」 |
| **贴图序列（Flipbook）** | 爆炸/技能/弹道拖尾 | 预渲染好的序列帧循环播放，性能极好，主机游戏大量使用 |
| **Billboard（公告板）** | 云/烟/火的面片 | 永远面向相机的Quad贴一张图，3D 世界里「偷」2D 的便宜 |
| **后处理 Bloom** | 辉光/模糊 | 让亮的地方「溢出来」染亮周围像素，是「发光感」的最后一环 |
| **屏幕震动（Screen Shake）** | 爆炸/打击感 | 镜头晃动 = 有力量感，几乎零成本提升打击反馈 |

先亲手感受一下「发光感」的第一来源 —— 加法混合。下面这个迷你对照实验里，两组面片用的是**同一张贴图、同样的动画**，唯一的差别是 \`blending\` 参数：

\`\`\`demo
ch08-demo-additive-blend
\`\`\`

### 好特效的三要素：时间轴节奏

动画十二原则里的 Anticipation 同样适用于特效。一个爆炸在时间轴上是这样的：

\`\`\`text
亮度/密度
   ▲        ★ 峰值（爆发）
   │      ╱ ╲
   │     ╱   ╲___
   │    ╱        ╲──── 消散（余韵）
   │___╱  蓄力（前摇）
   └──────────────────────▶ 时间
      0.2s   0.1s    1~2s
\`\`\`text

1. **预备（Anticipation）**：效果出来前有蓄力/前摇 —— 聚气、光环收缩、地面裂纹发光，让玩家产生期待
2. **爆发（Impact）**：峰值时刻，最亮、最大、最快，通常只持续 0.1~0.2 秒 —— 越短促越有冲击力
3. **消散（Fade-out）**：慢慢消失，烟雾、余烬、消散的粒子，留下余韵

新手最常犯的错误就是把爆发做得很长很亮 —— 结果整段都平淡了。**峰值之所以是峰值，是因为它周围都是低的。**

## 分层解构：一个爆炸 = 多个「层」叠加

右侧预览的爆炸其实分了四层，这也是商业引擎（Unity VFX Graph / Unreal Niagara）里组织特效的标准方式 —— **特效是分层的，每层负责一件事**：

\`\`\`text
第 1 层：中心闪光球（Flash）    —— 爆发瞬间的「过曝感」，快速膨胀 + 衰减
第 2 层：粒子群（Sparks）       —— 火星向球形方向飞散，带重力下坠
第 3 层：地面烟雾环（Shockwave）—— 沿地面扩散的冲击波环
第 4 层：屏幕震动（Camera Shake）—— 镜头随机偏移，制造力量感
\`\`\`text

### 关键 API / 参数速查

| API / 参数 | 作用 | 本例中的取值 | 说明 |
|---|---|---|---|
| \`THREE.Points\` | 一次 draw call 渲染全部粒子 | 最多 500 个 | 粒子系统的渲染载体 |
| \`PointsMaterial.blending = THREE.AdditiveBlending\` | 加法混合 | 开启 | 发光感的来源，配合深色背景效果最佳 |
| \`PointsMaterial.depthWrite = false\` | 不写深度 | 开启 | 半透明发光粒子必开，否则会出现「黑块」排序错误 |
| \`PointsMaterial.sizeAttenuation\` | 远小近大 | 开启 | 关掉的话所有粒子等大，像贴片 |
| \`Flash.scale.setScalar(1 + t * 2)\` | 闪光球膨胀 | 线性 | 模拟冲击波的体积扩张 |
| \`opacity = max(0, I - t * 5)\` | 快速衰减 | 0.2 秒内 | 爆发必须短促 |

## 代码逐段讲解

**① 数据布局**：粒子数据全部放在预分配的 \`Float32Array\` 里（position / color / size / velocities / lifes），而不是每个粒子一个 JS 对象 —— 这就是「结构数组（SoA）」思想，对 CPU 缓存友好，也是对象池的物理基础。

**② 球形发散速度**：爆炸粒子最重要的视觉特征是「向四面八方飞」。代码用球坐标采样方向：

\`\`\`js
const theta = Math.random() * Math.PI * 2            // 水平角
const phi = Math.acos(2 * Math.random() - 1) * 0.7   // 俯仰角（压缩后偏向上半球）
vx = sin(phi) * cos(theta) * speed
vy = cos(phi) * speed + 1                            // +1 整体上抬
vz = sin(phi) * sin(theta) * speed
\`\`\`text

\`acos(2u-1)\` 是「球面均匀采样」的标准技巧：如果直接 \`u * PI\` 会在两极堆积。乘 0.7 把 phi 压窄，让爆炸「偏向上方」—— 真实爆炸在地面上是半球的，这是常见的美术修正。

**③ 颜色温度分布**：随机数决定每个粒子的色相 —— 白黄 / 橙 / 红。这不是随便选的：真实火焰的温度梯度就是「白 → 黄 → 橙 → 红」，人眼对这套颜色的解读就是「热」。随机分布让三种温度混在一起，视觉上形成「富」的层次。

**④ 闪光衰减曲线**：\`opacity = max(0, flashIntensity - explosionTime * 5)\` 是线性衰减，0.2~0.3 秒内闪光滑到 0。同时 \`scale\` 在膨胀 —— 亮度降、体积增，两条曲线交叉出「先刺眼后弥漫」的感觉。

**⑤ 屏幕震动**：每帧给相机位置加一个随机偏移，幅度按 \`max(0, 1 - t * 3)\` 衰减 —— 开始猛、0.3 秒内收敛。注意震动只改相机位置，不动场景里任何物体，所以成本几乎为零。

屏幕震动值得单独剥出来玩一次 —— 下面这个最小例子里场景完全静止，只有相机在抖：

\`\`\`demo
ch08-demo-camera-shake
\`\`\`

## 常见坑与排障

- **粒子是黑块/黑边**：忘了 \`depthWrite: false\`，或者贴图边缘不透明。加法混合下黑色（0,0,0）等于「什么都不加」，但黑色不透明像素会写深度挡住后面。
- **爆炸「稀稀拉拉」不密集**：加法混合需要粒子在屏幕上重叠才亮。粒子太少、size 太小都会导致重叠不足 —— 试着把粒子数拉到 500、闪光调高对比。
- **闪光球一出现就把全屏照亮**：闪光半径太大或 opacity 起始值太高。闪光要「小而极亮」，靠 Bloom/加法叠加自然扩散。
- **屏幕震动让玩家晕**：震动幅度超过 0.2 就容易引起不适，且频率不宜过高。业界常用做法是衰减正弦而不是纯随机抖动。
- **改了粒子数没反应**：本例的 particleCount 在 \`triggerExplosion()\` 时才读取。点击画布重新触发一次爆炸即可看到新参数。

> 💡 **小贴士**：把「闪光强度」滑到 0、「震动」滑到 0，再和默认值对比 —— 你会发现爆炸感损失了一大半，哪怕粒子一点没变。这说明**特效的「冲击力」主要来自峰值帧和镜头反馈，而不是粒子数量**。

## 🎯 练习实验

1. 把 \`explosionRadius\` 相关的速度项（\`speed\`）改为 \`3 + Math.random() * 5\`，观察更「炸裂」的扩散；再改回 \`0.5\` 左右，体会「闷爆」和「爆开」的区别。
2. 给粒子颜色全部改成蓝色系（\`setHSL(0.6, 1, ...)\`），你会得到一个「魔法爆炸」—— 同一套代码换个配色就是另一种元素。
3. 挑战：在 \`triggerExplosion\` 里加一个「蓄力」阶段 —— 先让粒子向中心收缩 0.3 秒再爆开（提示：给速度先取反，在 animate 里 0.3 秒后翻转速度符号）。`,
      demoCode: VFX_EXPLOSION_CODE,
      params: [
        { key: 'particleCount', label: '粒子数量', min: 50, max: 500, step: 10, default: 200, group: '粒子' },
        { key: 'explosionRadius', label: '爆炸范围', min: 1, max: 6, step: 0.2, default: 3.5, group: '形态' },
        { key: 'flashIntensity', label: '闪光强度', min: 0, max: 3, step: 0.1, default: 1.5, group: '效果' },
        { key: 'shake', label: '震动强度', min: 0, max: 0.5, step: 0.02, default: 0.15, group: '效果' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch08-sec02',
      title: '8.2 粒子系统详解',
      chapterId: 'ch08',
      content: `## 本节效果目标

上一节我们「用」了一个粒子系统，这一节我们**从零造一个**。右侧预览是一个完整的粒子喷泉 —— 连续发射、受重力、有生命周期、用对象池管理 —— 你要能看懂它的每一行，并且能把它改造成火焰、下雨、魔法粉尘。这是游戏程序员面试的高频题，也是所有特效的骨架。

## 粒子系统的核心数据

把「特效」剥到最简，每个粒子就是一条数据记录（一个 struct）：

\`\`\`js
{
  position: Vector3,  // 当前在哪
  velocity: Vector3,  // 往哪飞、飞多快
  life:     number,   // 剩余生命（秒）
  maxLife:  number,   // 初始生命（用于算 lifeRatio = life / maxLife）
  size:     number,   // 有多大，通常随 lifeRatio 变化
  color:    Color,    // 什么颜色，通常随 lifeRatio 渐变
}
\`\`\`text

注意 \`maxLife\` 的存在：只有知道「总寿命」，才能把剩余生命换算成 0~1 的进度比，进而驱动大小/颜色/透明度的变化曲线 —— 这是粒子「有生命感」的关键。

下面这个迷你 demo 把粒子系统剥到只剩 1 个粒子，循环播放「出生 → 长大 → 变红 → 消失」，底部的进度条就是 lifeRatio 本身：

\`\`\`demo
ch08-demo-particle-lifecycle
\`\`\`

### 三个角色：发射器、更新器、渲染器

一个完整的粒子系统 = **发射器（Emitter）+ 更新器（Updater）+ 渲染器（Renderer）** 三分离：

\`\`\`text
┌────────────┐   每秒 N 个   ┌────────────┐   激活粒子表   ┌────────────┐
│  Emitter   │ ────────────▶ │  数据池     │ ─────────────▶ │  Renderer  │
│ 决定怎么出生 │   复用死槽位   │ (SoA数组)   │  逐个积分更新   │ Points一次性画│
└────────────┘               └────────────┘                └────────────┘
\`\`\`text

- **发射器**控制「生」：每秒多少个（rate）、从哪出来（点/线/面/体）、初速度方向锥、初始大小/颜色/寿命。火焰发射器朝上、喷泉发射器朝上带锥角、爆炸发射器球形全向 —— 换发射器就是换特效。
- **更新器**控制「活」：积分运动方程（重力/风力/阻力）、生命递减、按进度比插值外观。
- **渲染器**只管「画」：Three.js 里就是一个 \`THREE.Points\`，把 position/color 数组塞进 BufferGeometry，一次 draw call 全画完。

### 更新循环：每帧对每个粒子做什么

\`\`\`js
for (每个活粒子 p) {
  p.velocity += acceleration * dt   // ① 力的积分（重力、风力、阻力）
  p.position += p.velocity * dt     // ② 位置积分（半隐式欧拉）
  p.life     -= dt                  // ③ 时间流逝
  ratio       = p.life / p.maxLife  // ④ 生命进度 1→0
  p.size      = sizeCurve(ratio)    // ⑤ 外观曲线：大小
  p.color     = colorGradient(ratio)// ⑥ 外观曲线：颜色
  p.opacity   = fadeCurve(ratio)
  if (p.life <= 0) p.active = false // ⑦ 死亡 → 回收进池子
}
\`\`\`text

①② 的顺序（先更新速度再用新速度更新位置）叫**半隐式欧拉（Symplectic Euler）**，比「先位置后速度」稳定得多 —— 弹跳类粒子尤其明显，能量不会越积越多。

半隐式欧拉 + 重力积分长什么样？把粒子系统剥到只剩 1 个粒子和两行物理 —— 拖尾线就是抛物线本身：

\`\`\`demo
ch08-demo-single-particle
\`\`\`

### 对象池（Object Pool）：为什么不能 new/delete

JavaScript 的 GC 是**不可预测的暂停**。一个特效每秒生灭上百个对象，几百个特效同时跑，GC 就会周期性卡一下 —— 表现为「每几秒掉一帧」。解法就是对象池：

- 启动时预分配好一个大数组（本例 MAX_P = 1000）
- 死掉的粒子只是标记 \`active = false\`，对象不销毁、内存不释放
- 发射新粒子时优先复用 inactive 的槽位

本例的实现是一个线性扫描找空槽。规模大时可换成「空闲链表」：死掉的槽位串成链表，发射时 O(1) 弹出一个 —— 但对 1000 个粒子来说线性扫描完全够用，代码更简单。

### 发射速率的整数化：accumulator 模式

「每秒发 80 个粒子，每帧 16ms」→ 每帧应发 1.28 个。粒子不能发小数个怎么办？经典解法是**累积器**：

\`\`\`js
emitAccumulator += dt * emissionRate  // 每帧累加
while (emitAccumulator >= 1) {        // 够 1 个就发 1 个
  emitOne()
  emitAccumulator -= 1
}
\`\`\`text

这样长期平均速率精确等于 emissionRate，且粒子出生时刻分布均匀，不会出现「一帧喷一团、一帧不喷」。

## 关键 API / 参数速查

| API / 参数 | 作用 | 本例取值 | 调节效果 |
|---|---|---|---|
| \`emissionRate\` | 每秒发射数 | 10~200 | 决定「密度」，配合 size 才是最终的视觉密度 |
| \`lifetime\` | 粒子寿命（秒） | 0.5~4 | 寿命 × 速率 = 同时存活的粒子数，别超过池子容量 |
| \`speed\` | 初速度 | 2~15 | 喷射高度 ≈ v²/(2g)，二次方关系 |
| \`gravity\` | 重力加速度 | -10~20 | 负值 = 粒子向上飘（火焰/烟雾），正值 = 下落（水/碎石） |
| \`BufferAttribute.needsUpdate = true\` | 通知 GPU 数组变了 | 每帧 | 忘写就是「粒子不动」的经典 bug |
| \`positions[i*3+1] = -999\` | 死粒子移出视野 | — | 比动态收缩 drawRange 简单；更好的做法是设置 \`geometry.setDrawRange\` |

## 代码逐段讲解

**① SoA 数据布局**：\`positions / colors / vels / lifes / maxLifes\` 全是平行数组，下标 \`i*3\` 是第 i 个粒子。position 和 color 直接就是 GPU 顶点缓冲的内容，改完置 \`needsUpdate\` 即可上屏。

**② emitOne 的锥形喷射**：水平速度 \`(Math.random() - 0.5) * spread * speed\`，垂直速度占主导 —— 形成「喷泉锥」。把 spread 加大、垂直速度压低，就变成「花洒」；全随机就是「烟」。

**③ 重力符号的妙用**：\`gravity = -(PARAMS?.gravity ?? 8)\`，参数为正时粒子下落（喷泉），调到负值粒子加速上升 —— 同一个系统，正重力是水，负重力是火。烟雾的做法通常是负重力 + 阻力（\`velocity *= 0.98\`）。

**④ 高度公式**：喷泉最高点满足动能全部转为势能 \`h = v² / (2g)\`。初速度 7、重力 8 时理论最高约 3 单位 —— 你可以调 speed 参数验证这个二次方关系（速度翻倍，高度翻四倍）。

**⑤ applyParams 清场**：参数变化时直接清空所有活粒子重新发射，让新参数立刻可见。更优雅的做法是只影响「新出生」的粒子，让过渡更自然。

## 常见坑与排障

- **改了数组画面没变**：99% 是忘了 \`attributes.position.needsUpdate = true\`。BufferAttribute 的数据在 GPU 上，CPU 改了数组要打标记才会重新上传。
- **粒子数量逐渐减少最后消失**：池子满了 —— \`emitOne\` 找不到空槽就静默失败。检查「速率 × 寿命」是否超过 MAX_P，或把找不到槽位的情况打个 console.log。
- **帧率越低粒子飞得越慢**：用了固定 \`dt = 0.016\` 而不是真实帧间隔。教学代码里固定 dt 换取确定性，正式项目请用 \`clock.getDelta()\` 并对 dt 设上限（防止切后台回来粒子瞬移）。
- **加法混合下白色粒子看不清**：加法混合是「越叠越亮」，单层浅色粒子在浅背景上几乎不可见。深色背景 + 高密度重叠才能出效果。
- **透明度渐隐不生效**：\`PointsMaterial\` 的 opacity 是整体的，逐粒子透明需要 vertexColors + ShaderMaterial（把 alpha 塞进第四分量）。本例用「颜色变暗」近似渐隐 —— 加法混合下变黑等于变透明。

> 💡 **小贴士**：把 gravity 参数从 8 慢慢拖到 -4，同一个喷泉会先变成「抛物线水柱」，再变成「上升的蒸汽」。理解了速率/寿命/初速/重力这四个参数，你就能「配置」出 80% 的常见粒子效果 —— 大多数商业引擎的粒子面板就是调这几个数。

## 🎯 练习实验

1. **做一团火焰**：gravity 调到 -3，emissionRate 拉高，lifetime 降到 0.8，speed 调到 3；再把颜色行改成 \`setHSL(0.05 + Math.random() * 0.08, 1, 0.55)\` —— 你会得到一柱火。
2. **下雨**：初速度全部朝下（把 vels[i*3+1] 设为 -speed，水平速度接近 0），lifetime 短，gravity 设 15，颜色改灰蓝、blending 改回 NormalBlending。
3. **加拖尾**：不用真的存历史点 —— 把 \`sizeAttenuation\` 关掉再对比，体会「近大远小」对空间感的影响。
4. 挑战：把线性扫描找空槽改成「空闲链表」，用 \`console.time\` 对比两种实现的 emitOne 耗时。`,
      demoCode: VFX_FOUNTAIN_CODE,
      params: [
        { key: 'gravity', label: '重力', min: -10, max: 20, step: 0.5, default: 8, group: '物理' },
        { key: 'emissionRate', label: '发射速率/秒', min: 10, max: 200, step: 5, default: 80, group: '发射器' },
        { key: 'lifetime', label: '粒子寿命', min: 0.5, max: 4, step: 0.1, default: 1.8, group: '粒子' },
        { key: 'speed', label: '初速度', min: 2, max: 15, step: 0.5, default: 7, group: '粒子' },
      ],
      difficulty: 3,
      estimatedMinutes: 35,
    },
    {
      id: 'ch08-sec03',
      title: '8.3 后处理（Post-processing）',
      chapterId: 'ch08',
      content: `## 本节效果目标

后处理是「游戏画质」的直接来源 —— 同一个场景，加不加后处理观感差一个世代。这一节我们从渲染管线的角度理解后处理**为什么存在、在哪个环节介入**，然后不借助任何现成的 postprocessing 库，用 \`WebGLRenderTarget\` + 一个全屏四边形 + 一个片元着色器，**手写一个迷你 EffectComposer**，一次实现 Bloom、暗角、色差、饱和度四个效果。理解了这个 demo，Three.js 的 EffectComposer / UnrealBloomPass 对你来说就是「帮你做了这些事」的黑盒变白盒。

## 什么是后处理？

后处理就是**场景渲染完之后，再对整张图做一遍滤镜处理**。就像给照片加滤镜，但实时的、每帧都做。

### 为什么必须在「渲染完之后」做？

回想渲染管线：所有 3D 物体经过光栅化变成一帧 2D 像素。Bloom 需要「知道周围像素亮不亮」才能把光晕开 —— 但在光栅化单个三角形时，GPU 看不到其他物体。**只有当整张图都画完、躺在一张纹理里时，「以像素为单位访问邻域」才成为可能**。这就是后处理必须离线（对 RT 纹理）做、不能在物体材质里做的根本原因。

### 管线位置图

\`\`\`text
 3D 场景 ──▶ 顶点/片元着色 ──▶ ┌──────────────┐
                              │ RenderTarget │  ← 场景变成一张「图」
                              └──────┬───────┘
                                     │ 作为 tDiffuse 纹理输入
                              ┌──────▼───────┐
                              │ 全屏Quad +   │  ← Pass 1：色差
                              │ 片元着色器    │      ↓
                              └──────┬───────┘  ← Pass 2：Bloom（可以再串一级 RT）
                                     ↓
                              ┌──────────────┐
                              │   屏幕       │  ← 最终输出
                              └──────────────┘
\`\`\`text

多个后处理效果串联（一个的输出是下一个的输入），叫 **Effect Chain / Effect Stack**。Three.js 的 \`EffectComposer\` 本质就是一个「RT 数组 + Pass 数组」的循环：\`for pass of passes: render(pass, inputRT) → outputRT; swap(input, output)\`。

在动手做四个效果之前，先跑通「两 Pass」的骨架 —— 场景渲染进 RenderTarget，再由全屏四边形采样上屏。点击画布切换反色滤镜，亲眼确认「整帧画面此刻只是一张纹理」：

\`\`\`demo
ch08-demo-rt-min-pass
\`\`\`

## 常见后处理效果速查

| 效果 | 作用 | 原理一句话 | 游戏中的应用 |
|------|------|------------|------------|
| **Bloom（辉光）** | 亮的地方溢出模糊 | 提取亮度 > 阈值的像素 → 多级降采样模糊 → 加回原图 | 魔法/发光/霓虹灯 |
| **Motion Blur** | 运动模糊 | 按速度场对邻域方向性采样平均 | 高速移动/冲刺 |
| **Depth of Field** | 景深模糊 | 按深度图决定每像素模糊半径 | 过场动画/狙击镜 |
| **Vignette（暗角）** | 四角变暗 | \`1 - dist(uv, 0.5)² × 强度\` | 恐怖游戏/受伤状态 |
| **Chromatic Aberration** | 色差 | R/G/B 三通道 uv 各偏移一点 | 故障艺术/传送 |
| **Tone Mapping** | HDR→LDR | reinhard/ACES 曲线压缩高亮 | 全场景颜色管理 |
| **SSAO** | 环境光遮蔽 | 采样周围深度，角落变暗 | 角落阴影更真实 |

## 四个效果的数学，一个 shader 全搞定

**① 色差**：镜头玻璃对不同波长光折射率不同，RGB 采样位置各偏一点：

\`\`\`glsl
vec2 offset = (uv - 0.5) * uAberration;   // 距中心越远偏移越大（真实镜头特性）
r = texture(tDiffuse, uv - offset).r;     // 红往外扩
g = texture(tDiffuse, uv).g;              // 绿不动
b = texture(tDiffuse, uv + offset).b;     // 蓝往内收
\`\`\`text

**② Bloom（简化版）**：真实 Bloom 是「亮度阈值提取 → 若干次降采样模糊 → 若干次升采样 → 叠加」。我们一步做完：取 5×5 邻域平均近似模糊，然后只把「当前像素本身较亮」的部分加回来：

\`\`\`glsl
vec3 blur  = 25 邻域平均(uv);              // 模糊版场景
float lum  = dot(col, vec3(0.299, 0.587, 0.114)); // 亮度
col += blur * uBloom * 0.6 * lum;          // 亮像素才吃到模糊光晕
\`\`\`text

这不是物理正确的 Bloom（会有「亮边缘吃周边颜色」的瑕疵），但 30 行内效果足够。想要真正的 Bloom，思路是：小 RT 降采样多模糊几次 —— 你会在练习里做。

**③ 饱和度**：转灰度再按比例插值回彩色：

\`\`\`glsl
float gray = dot(col, vec3(0.299, 0.587, 0.114));
col = mix(vec3(gray), col, uSaturation);  // 1 = 不变，0 = 纯灰，2 = 浓艳
\`\`\`text

**④ 暗角**：离屏幕中心越远越暗：

\`\`\`glsl
vec2 d = uv - 0.5;
col *= 1.0 - dot(d, d) * uVignette * 2.5;
\`\`\`text

## 关键 API / 参数速查

| API / 参数 | 作用 | 要点 |
|---|---|---|
| \`new THREE.WebGLRenderTarget(w, h)\` | 离屏画布（一张 GPU 纹理） | 尺寸应跟随画布；minFilter/magFilter 设 LinearFilter 避免闪烁 |
| \`renderer.setRenderTarget(rt)\` | 把后续渲染重定向到 RT | 传 \`null\` 恢复渲染到屏幕 —— 忘了恢复是经典黑屏 bug |
| \`OrthographicCamera(-1,1,1,-1,0,1)\` + \`PlaneGeometry(2,2)\` | 全屏四边形 | 不用透视相机，顶点直接铺满 NDC |
| \`uniforms.tDiffuse\` | 上一级的输出纹理 | 约定俗成的名字，EffectComposer 所有 Pass 都用它 |
| \`emissiveIntensity\` | 材质自发光强度 | Bloom 的「光源」来源，本例物体设 1.5 保证超阈值 |

## 代码逐段讲解

**① 渲染两遍**：animate 里先 \`setRenderTarget(rt)\` 渲染主场景 → 再 \`setRenderTarget(null)\` 渲染后处理场景。**每一帧场景只被光栅化一次**（第一遍），第二遍只是画两个三角形采样纹理 —— 这就是后处理的成本模型：每个 Pass = 一次全屏像素遍历。

**② ppScene/ppCamera 的极简**：后处理场景里只有一个 2×2 的 Plane 和一个正交相机，不参与光照 —— 它只是「载体」，让 GPU 对屏幕每个像素执行一遍我们的 fragmentShader。

**③ uniform 与 PARAMS 联动**：\`applyParams()\` 把参数值写进 uniforms，\`onParamChange(applyParams)\` 注册回调 —— 参数变了 uniform 就更新，下一帧立刻生效。这是所有「shader 参数区」的标准连接方式。

**④ resize 三联动**：窗口变化时 renderer、相机 aspect、**rt.setSize 和 uResolution** 都要更新。忘了更新 uResolution 的话 texel 尺寸错误，Bloom 的模糊半径会随窗口缩放漂移。

## 常见坑与排障

- **整个屏幕黑**：最后忘了 \`setRenderTarget(null)\`，后处理画进了 RT 而不是屏幕；或者 tDiffuse 是 null（第一帧就渲染了后处理场景）。
- **Bloom 出现格子纹/闪烁**：RT 尺寸和实际画布不一致导致采样错位；或 minFilter 没设 LinearFilter。降采样模糊时也要保证尺寸是 2 的倍数。
- **色差开大后边缘撕裂感**：uAberration 是 uv 偏移量，0.005 已经很明显，超过 0.02 就是「故障风」效果 —— 要么很小，要么故意夸张，中间态最丑。
- **后处理把 UI 也糊了**：正确做法是先渲染 3D 场景 → 做后处理 → 再渲染 UI 层（另一个不受后处理影响的 Pass）。本例没有 UI 所以不涉及。
- **性能骤降**：25 次纹理采样 × 全屏像素是很贵的。正式项目用「降采样到 1/4 分辨率做模糊再升回来」优化，这也是 UnrealBloomPass 内部的做法。

> 💡 **小贴士**：把 Bloom、Vignette、Aberration 全关（滑到 0），饱和度设 1 —— 然后逐个打开。你会发现：Bloom 贡献「氛围」，Vignette 贡献「聚焦」，Aberration 贡献「镜头感」。游戏「画质选项」里那一排开关，背后就是这条 effect chain 的逐级开关。

## 🎯 练习实验

1. **做灰度/复古滤镜**：在 fragmentShader 里加 \`col = vec3(gray) * vec3(1.1, 0.9, 0.7)\` —— 一行就是一个「怀旧」效果。
2. **像素化**：\`uv = floor(uv * 64.0) / 64.0\` 再采样 —— quantize 屏幕坐标，立刻变成像素风（第九章会正式做）。
3. **两级 RT 串行**：再建一个 rt2，第一遍场景→rt1，第二遍做高斯模糊 rt1→rt2，第三遍把 rt2 做暗角色差上屏 —— 你就手写了一个三 Pass 的 EffectComposer。
4. 挑战：把 Bloom 改成「阈值提取」版：\`vec3 bright = max(col - 0.7, 0.0)\`，只模糊 bright 部分再加回，对比和本例「按亮度加权」版的差异。`,
      demoCode: POSTPROCESSING_CODE,
      params: [
        { key: 'bloom', label: '辉光强度', min: 0, max: 3, step: 0.1, default: 1.5, group: '后处理' },
        { key: 'vignette', label: '暗角强度', min: 0, max: 1, step: 0.05, default: 0.5, group: '后处理' },
        { key: 'aberration', label: '色差强度', min: 0, max: 0.02, step: 0.001, default: 0.005, group: '后处理' },
        { key: 'saturation', label: '饱和度', min: 0, max: 2, step: 0.05, default: 1.1, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch08-sec04',
      title: '8.4 能量盾与菲涅尔效果',
      chapterId: 'ch08',
      content: `## 本节效果目标

科幻游戏里那种「嗡」一下罩在角色外面的六边形/流光能量盾，是菲涅尔效应最经典的应用。这一节我们从光学第一性原理讲清楚**为什么物体边缘会更亮**，把菲涅尔公式逐项推导，然后用一个 ShaderMaterial 实现完整的能量盾：菲涅尔边缘光 + 噪声扰动 + 扫描线 + 呼吸脉冲。学完你还能顺手解锁：卡通描边、水面反射强度、X-Ray 透视 —— 它们全是同一个公式。

## 菲涅尔效应：光学的第一性原理

菲涅尔（Augustin-Jean Fresnel）研究的是：**光从一种介质射到另一种介质表面时，有多少被反射、多少被折射？** 答案取决于入射角：

- 光**垂直射向**玻璃（正对着看）：只有约 4% 被反射 —— 玻璃几乎透明
- 光**擦着表面射入**（掠射角，grazing angle）：接近 100% 被反射 —— 玻璃变成镜子

对观察者来说这意味着：**你正对物体中心时反射弱（看到的是透射/本体的颜色），看物体边缘时反射强（边缘更亮）**。湖面是最直观的例子：低头看脚下的水是透明的，看远处的水面却是反光的镜面。

### 数学形式（Schlick 近似）

真实的菲涅尔方程要解电磁波边界条件，很复杂。图形学用的是 Schlick 1994 的近似：

\`\`\`text
F(θ) = F₀ + (1 - F₀)(1 - cos θ)^exponent

其中：
θ      = 视线与表面法线的夹角
F₀     = 垂直入射时的反射率（材质属性，金属高、绝缘体低）
exponent = 衰减幂次（Schlick 原版是 5，特效里常调 2~8 控制边缘宽窄）
\`\`\`text

特效场景下我们甚至忽略 F₀，直接用：

\`\`\`glsl
float fresnel = pow(1.0 - max(dot(N, V), 0.0), uFresnelPower);
\`\`\`text

- \`N\`：表面法线（指向外）
- \`V\`：从表面指向相机的视线方向
- \`dot(N, V)\`：中心处 ≈ 1（正对）→ fresnel ≈ 0；边缘处 ≈ 0（擦边）→ fresnel ≈ 1

\`\`\`text
         视线 V ──────────▶ 相机
            │  
     dot(N,V)=1           dot(N,V)≈0
     边缘暗 ╲              ╱ 边缘亮
             ╲____________╱
              球体（截面）
\`\`\`text

\`uFresnelPower\` 越大，\`(1-x)^p\` 曲线越「贴着边缘」—— 边缘光越细锐；越小则光晕越宽泛。这是参数里最值得玩的一个参数。

先把公式单独剥出来玩 —— 一个球、一个 \`pow\`，修改参数值从 0.5 拉到 6，看边缘光环从「宽厚的气球」变成「锋利的轮廓线」：

\`\`\`demo
ch08-demo-fresnel-sphere
\`\`\`

## 为什么能量盾要用菲涅尔？

能量盾的本体是一个**空心透明球**。如果整球均匀半透明，看起来就是个肥皂泡，没有「科技感」。加上菲涅尔后：

- 正面几乎完全透明 → 里面的物体清晰可见
- 边缘一圈亮起 → 明确勾勒出「罩子」的轮廓和体积

一个公式同时解决了「不遮挡」和「有存在感」这对矛盾 —— 这就是它成为科幻特效标配的原因。

### 能量盾的五层配方

1. **球体几何**：包裹目标的透明罩（游戏里会用贴角色的简化碰撞体）
2. **菲涅尔边缘光**：核心公式，边缘亮青色
3. **噪声扰动**：给 fresnel 值加上 3D 噪声抖动，让边缘「能量流动」而不是完美圆环 —— 完美的几何感是「廉价 CGI 感」的来源，打破完美 = 高级感
4. **扫描线**：一条沿 Y 轴循环移动的亮带，制造「系统运行中」的暗示
5. **脉冲 + 加法混合**：亮度随时间呼吸，AdditiveBlending 让亮处「发光」

## 关键 API / 参数速查

| API / uniform | 作用 | 本例取值 | 调节感受 |
|---|---|---|---|
| \`uFresnelPower\` | 菲涅尔幂次 | 0.5~5 | 大 = 细锐边缘线，小 = 宽厚光晕 |
| \`uNoiseAmount\` | 边缘噪声强度 | 0~1 | 0 = 完美几何球，1 = 电弧感 |
| \`uScanSpeed\` | 扫描线速度 | 0~5 | 0 = 静止，快 = 警报感 |
| \`uPulseSpeed\` | 呼吸脉冲频率 | 0~3 | 盾「活着」的暗示 |
| \`normalMatrix * normal\` | 法线转到视图空间 | — | 顶点着色器必备：N 和 V 必须在同一空间点积才有意义 |
| \`side: THREE.DoubleSide\` | 双面渲染 | 开 | 相机转到盾内部时仍可见 |
| \`depthWrite: false\` | 不写深度 | 开 | 半透明盾不挡住内部物体的深度测试 |

## 代码逐段讲解

**① 顶点着色器的四个 varying**：本例在视图空间（view space）里做菲涅尔 —— \`vNormal = normalize(normalMatrix * normal)\` 把法线变换到相机空间，\`vViewDir = -mvPos.xyz\`（相机在视图空间原点，所以视线 = -片元位置）。**点积的两项必须在同一坐标系**，这是 shader 新手第一大坑。

**② value noise**：片元里的 \`noise(vec3)\` 是最经典的三线性插值 value noise —— hash 出格点随机值，\`mix\` 三次插值平滑过渡。把 \`vWorldPos * 3.0\` 作为输入：世界坐标采样保证噪声「贴」在球面上跟着物体走（如果用 uv 采样，盾旋转时纹理会滑动）。

**③ 三项叠加出最终强度**：

\`\`\`glsl
float intensity = fresnel + scan * 0.5 + pulse * 0.2;
vec3  col   = mix(baseCol, brightCol, intensity * 0.7);
float alpha = clamp(intensity * 0.9, 0.0, 1.0);
\`\`\`text

fresnel 是主体，scan 加 0.5 的亮带，pulse 给整体呼吸 —— 每项贡献量不同，层级分明。**用加法组合多个弱效果，是特效 shader 的通用设计模式**。

**④ AdditiveBlending 的意义**：输出色直接加到画面上，黑色 = 无影响。所以盾的中心（intensity≈0）输出黑色 ≈ 完全不干扰内部物体的显示，天然解决「透明盾挡视线」。

## 常见坑与排障

- **边缘光位置不对（背面才亮）**：\`dot(N, V)\` 没取 max(…, 0)，背面法线点积为负，pow 出 NaN 或反向。永远 clamp。
- **盾不透明，挡住了里面的物体**：透明三件套 —— \`transparent: true\`、\`depthWrite: false\`、混合模式，缺一不可。
- **噪声看起来在「滑动」而不是流动**：噪声输入用了 uv 或没有加时间项。用**世界坐标 + uTime 偏移**采样，噪声才会「固定在表面上流动」。
- **菲涅尔在物体旋转时闪烁变化**：N 和 V 不同空间（一个是对象空间、一个是世界空间）。要么都去视图空间（本例），要么都用世界空间（\`mat3(modelMatrix) * normal\` 对 \`cameraPosition - worldPos\`）。
- **uFresnelPower 调小后整球发白**：幂次 < 1 时曲线反转，中心也亮。特效用的幂次一般 ≥ 1.5。

> 💡 **小贴士**：把 \`uFresnelPower\` 拉到 5、噪声拉满 —— 你会得到「电弧球」；调回 1.5、噪声归零、扫描线加速 —— 变成「警报护盾」。同一个 shader，参数即风格。另外记住这条公式，第九章卡通描边（Backface 扩边法之外的 Fresnel 描边）、PBR 水面反射强度（反射率按掠射角增强）都是它。

## 🎯 练习实验

1. **卡通描边**：新建一个角色 mesh，用本例 shader，把颜色改成纯黑、\`uFresnelPower\` 设 3 —— 边缘黑线 = 极简 toon outline。
2. **被击中反馈**：加一个 uniform \`uHit\`（0~1），\`intensity += uHit\`，点击画布时置 1 然后每帧衰减 —— 实现「打在盾上闪一下」。
3. **六边形纹理**：用 CanvasTexture 程序化画蜂窝网格，在 fragmentShader 里按 uv 采样叠加 \`step\` 处理 —— 电影级能量盾的标配外观。
4. 挑战：把噪声换成「流动方向场」—— 噪声偏移量按 \`vec3(uTime, 0, 0)\` 移动而不是各向随机，制造「能量沿经线流动」的效果。`,
      demoCode: SHIELD_CODE,
      params: [
        { key: 'fresnelPower', label: '菲涅尔强度', min: 0.5, max: 5, step: 0.1, default: 2.5, group: '边缘光' },
        { key: 'pulseSpeed', label: '脉冲速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'scanSpeed', label: '扫描速度', min: 0, max: 5, step: 0.2, default: 2, group: '动画' },
        { key: 'noiseAmount', label: '噪声扰动', min: 0, max: 1, step: 0.05, default: 0.3, group: '细节' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch08-sec05',
      title: '8.5 公告板与面向相机的精灵（Billboard / Sprite）',
      chapterId: 'ch08',
      content: `## 本节效果目标

3D 世界里的烟、火、光斑、草丛、血条、伤害数字……很多其实是**一张 2D 图片**。它们凭什么在 3D 场景里以假乱真？靠的是**公告板（Billboard）技术：让面片永远正对着相机**。这一节我们从视图矩阵出发理解 billboard 的数学本质，对比 Three.js 的三种实现路径（\`THREE.Sprite\` / 手动 \`quaternion.copy\` / shader billboard），并彻底搞清 \`Sprite\` 与 \`Points\` 的区别。右侧预览：环绕的发光 Sprite 群 + 一个手动 billboard + 一个「不 billboard」的对照面片，相机会自动环绕 —— 盯住对照面片，你会看到它转到侧面时「变成一条线」，而 billboard 始终完整正面朝你。

## 为什么需要 Billboard？

**根本动机：用 2D 的成本骗到 3D 的观感。** 一团烟雾如果建成 3D 模型要几万个面，而一张半透明烟雾贴图 + 一个 quad 就够了 —— 只要它永远面对你，你永远看不到它「没有厚度」的破绽。

\`\`\`text
        相机绕到侧面后：

   Billboard（正确）              普通 Quad（穿帮）
   ┌─────────┐                   │  ← 侧看成一条线
   │  💨烟雾  │  还是完整正面      │     烟雾「消失」了
   └─────────┘                   │
\`\`\`text

## 数学本质：视图矩阵的「逆旋转」

物体最终的朝向 = 模型旋转 × 相机旋转。要让物体**在屏幕上看起来不转**，就要让它的朝向**抵消掉相机的旋转**：

\`\`\`text
世界空间朝向 = 相机旋转的逆
即：mesh.quaternion.copy(camera.quaternion)
\`\`\`text

相机向左转 30°，面片跟着向左转 30° —— 两者互相抵消，面片在屏幕上的投影始终不变。这就是本例手动 billboard 那一行的全部原理，简单到令人发指。

这一行值多少钱？左边面片每帧 \`quaternion.copy(camera.quaternion)\`，上方面片纹丝不动 —— 相机环绕时盯住上方那个：

\`\`\`demo
ch08-demo-billboard-one
\`\`\`

### 三种实现路径对比

| 方式 | 做法 | 优点 | 缺点 / 适用 |
|---|---|---|---|
| **\`THREE.Sprite\`** | 引擎内置，自动面向相机 | 零代码，支持单个 SpriteMaterial（贴图/混合/旋转） | 每个 Sprite 一个 draw call（可合并进 SpriteSheet 缓解）；适合数量少的 UI/光斑/图标 |
| **手动 quaternion** | 每帧 \`mesh.quaternion.copy(camera.quaternion)\` | 用普通 Mesh，可加顶点 shader、可部分轴 billboard | 需要每帧更新；适合需要自定义材质的面片 |
| **Shader billboard** | 顶点着色器里用 \`modelViewMatrix\` 只取平移、丢弃旋转 | GPU 上完成，几十万粒子也一次 draw call | 最「硬核」；GPU 粒子系统 / 草地 / \`(0,0,0)\` 处粒子默认就是这种（gl_PointSize）|

### 柱面 Billboard（Cylindrical Billboard）

完全 billboard 有个副作用：**从正上方俯视时，竖立的牌会「躺倒」**。树、草、角色血条只需要「绕 Y 轴面向相机」，俯视时仍保持竖立 —— 这叫柱面 billboard：

\`\`\`js
// 只对齐 Y 轴旋转：先算相机在物体坐标系下的水平方位角
const dir = new THREE.Vector3().subVectors(camera.position, mesh.position)
mesh.rotation.y = Math.atan2(dir.x, dir.z) // 只绕 Y 转，俯仰保持 0
\`\`\`text

游戏里的草地（总平面视角）、RPG 头顶血条（俯视角也要立着）用的都是柱面版。

## Sprite vs Points：一字之差，本质不同

| | \`THREE.Sprite\` | \`THREE.Points\` |
|---|---|---|
| 形状 | 一个矩形面片（可贴任意贴图，含透明区域） | 一个**方形点**（gl_PointSize 渲染，贴图只能整块缩放） |
| 朝向 | 自动 billboard | 点没有「朝向」概念，天然面向屏幕 |
| 每个的大小/旋转 | 独立 scale、独立 material.rotation | 大小需 shader 控制（\`gl_PointSize\`），旋转困难 |
| draw call | 每个 Sprite 一次 | 全部一次 |
| 典型用途 | 光晕、图标、贴图烟雾、UI 标记 | 海量小粒子（火星、雨滴、星点） |

经验法则：**数量大、形状简单 → Points；数量少、需要不规则贴图 → Sprite**。

## 纹理：程序化光斑（CanvasTexture）

Billboard 的灵魂是贴图。本例不依赖外部图片，用 2D Canvas 画一个径向渐变光斑再包装成 \`CanvasTexture\`：

\`\`\`js
const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
g.addColorStop(0, 'rgba(255,255,255,1)')     // 中心实心
g.addColorStop(0.4, 'rgba(255,140,60,0.6)')  // 中间过渡
g.addColorStop(1, 'rgba(0,0,0,0)')           // 边缘透明 —— billboard 生命线
\`\`\`text

**边缘必须 alpha 渐变到 0**：billboard 是矩形面片，如果贴图四角不透明，你看到的就是一张张「方片纸」而不是光斑。配合 \`AdditiveBlending\`，黑色部分等于完全透明，光斑就能完美融进场景。

## 关键 API / 参数速查

| API / 参数 | 作用 | 要点 |
|---|---|---|
| \`new THREE.Sprite(material)\` | 创建公告板精灵 | position 即中心点；z 分量仍参与深度排序 |
| \`new THREE.SpriteMaterial({ map, blending, rotation })\` | Sprite 专用材质 | \`rotation\` 可让单张图自转（做旋转的星星） |
| \`sprite.scale.set(w, h, 1)\` | 控制大小 | 第三个分量无用；随距离自动近大远小 |
| \`mesh.quaternion.copy(camera.quaternion)\` | 手动 billboard | 放在 render 之前的每帧更新里 |
| \`THREE.CanvasTexture\` | Canvas → 纹理 | 改完 canvas 记得 \`texture.needsUpdate = true\` |
| \`depthWrite: false\` | 半透明必备 | 多个光斑交叠时避免深度冲突黑块 |

## 代码逐段讲解

**① makeGlowTexture 工厂**：一个函数按中心色/过渡色生成光斑纹理，调三次得到三种颜色的调色板 —— 程序化纹理的好处是零资源依赖、参数即风格。

**② Sprite 群**：12 个 Sprite 沿圆周分布、上下浮动（\`sin(t + phase)\`）。注意 Sprite 的动画**只改 position**，朝向完全不用管 —— 引擎替你 billboard 了。

**③ 手动 billboard 对照实验**：水晶柱顶的光环每帧 \`board.quaternion.copy(camera.quaternion)\`；旁边那个紫色的 flat 面片**故意**歪着不做 billboard。相机自动环绕时盯住两者：一个永远圆满，一个周期性地侧成线。**点击画布可以开关手动 billboard**，瞬间理解这一行的价值。

**④ 拖拽与自动环绕并存**：不拖拽时 \`ry += 0.0025\` 自动转；mousedown 置 dragging 后停自动，mousemove 手动控制 —— 展示类 demo 的常用交互模式。

## 常见坑与排障

- **方片感明显（能看出一张张贴图）**：贴图边缘没有 alpha 渐隐，或没有用加法混合。先检查 gradient 的最后一个 colorStop。
- **Sprite 被雾/光照影响变色**：SpriteMaterial 默认受 fog 影响，受光较弱；要纯发光效果用 \`MeshBasicMaterial\` 思路（SpriteMaterial 本身就是 unlit 的，但注意 fog: false）。
- **billboard 了但看着还是歪**：\`quaternion.copy\` 的时机在相机移动之前 —— 必须保证「相机位置/朝向更新完之后、render 之前」这一帧内 copy，顺序错了会滞后一帧（轻微抖动）。
- **Sprite 排序错误闪烁**：半透明物体要按深度排序渲染，Sprite 数量多时偶尔穿插。开 \`depthWrite: false\` + 尽量用加法混合（加法交换律天然免疫排序问题）。
- **俯视时贴地草全部躺倒**：用了球形 billboard，改柱面（只绕 Y 轴对齐）。

> 💡 **小贴士**：伤害飘字、血条、小地图图标这些「世界中的 UI」也全是 billboard：Sprite + \`sizeAttenuation: false\`（SpriteMaterial 没有 this，用 \`material.sizeAttenuation = false\`）可以让它不随距离缩小 —— 屏幕空间大小恒定，这正是 UI 元素需要的。

## 🎯 练习实验

1. **柱面 billboard**：把 \`board.quaternion.copy(camera.quaternion)\` 换成柱面版（\`atan2\` 只转 Y），把相机拉高俯视，观察面片不再「躺倒」。
2. **自转星星**：给 SpriteMaterial 传 \`rotation\`，每帧 \`mat.rotation += 0.02\`，做旋转的四角星闪光。
3. **伤害数字**：Canvas 上画随机数字（\`ctx.fillText\`），做成 CanvasTexture 贴到 Sprite，点击时上浮渐隐 —— 你就写出了 RPG 的伤害飘字。
4. 挑战：给上节的爆炸粒子换成「带光斑贴图的 Sprite」（用 THREE.Sprite 或把贴图给 PointsMaterial 的 map），对比方点粒子与柔光粒子的质感差距。`,
      demoCode: BILLBOARD_CODE,
      params: [
        { key: 'spriteScale', label: '精灵大小', min: 0.4, max: 2.5, step: 0.1, default: 1, group: 'Sprite' },
        { key: 'opacity', label: '透明度', min: 0.1, max: 1, step: 0.05, default: 0.9, group: 'Sprite' },
        { key: 'isBillboard', label: 'Billboard开关', min: 0, max: 1, step: 1, default: true, group: '手动公告板' },
      ],
      initialCamera: { position: [0, 2, 7], target: [0, 1.2, 0] },
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch08-sec06',
      title: '8.6 碰撞检测与简单物理',
      chapterId: 'ch08',
      content: `## 本节效果目标

特效要「落地」，少不了物理：技能击退、爆炸碎片四溅、掉落物弹跳。这一节我们不引入物理引擎，**手写一个刚体弹跳模拟**：球与球碰撞（球体相交检测 + 冲量响应）、球与边界碰撞（AABB 检测）、重力积分（固定时间步长）。右侧预览是一个「弹珠箱」：14 个球在重力下坠落、互相碰撞、撞墙反弹 —— 点击画布给所有球一个向上冲量「拍一下箱子」。学完你能读懂 Matter.js / Cannon.js / Rapier 源码里最基本的那些函数，更重要的是知道**什么情况下根本不需要物理引擎**。

## 物理循环的骨架：积分 → 碰撞检测 → 碰撞响应

每一帧（严格说每个物理步长）做三件事：

\`\`\`text
┌──────────────────────────────────────────────┐
│ ① 积分：vel += g·dt;  pos += vel·dt          │  ← 每个球独立更新
│ ② 检测：找出所有「互相重叠」或「越界」的碰撞对 │  ← 纯几何问题
│ ③ 响应：把重叠分开 + 沿法线反弹速度           │  ← 动量守恒
└──────────────────────────────────────────────┘
\`\`\`text

### ① 积分：半隐式欧拉

\`\`\`js
b.vel.y -= gravity * dt      // 先更新速度
b.pos.addScaledVector(b.vel, dt)  // 再用「新」速度更新位置
\`\`\`text

顺序很重要：先速度后位置（半隐式欧拉）在弹簧/弹跳系统中能量守恒性好；反过来（显式欧拉）能量会越积越多，球会越弹越高。

### ② 检测：两种最基本的几何

**球 vs 球** —— 3D 里最便宜的精确检测，只需一次距离计算：

\`\`\`text
碰撞条件：|posA - posB| < rA + rB
\`\`\`text

不满足时还可以顺手算「分离方向」：\`n = (posB - posA).normalize()\`，就是碰撞法线（从 A 指向 B）。**避免了开方**：比较距离平方 \`dist² < (rA+rB)²\` 即可，大规模优化时用。

**球 vs AABB（轴对齐包围盒）** —— 墙壁、地板、箱子都是 AABB（不做旋转的方盒）。球心到盒面的距离逐轴判断：

\`\`\`js
if (b.pos.y - b.radius < 0) { /* 撞地板 */ }
if (b.pos.x >  lim - b.radius) { /* 撞 +X 墙 */ }
if (b.pos.x < -lim + b.radius) { /* 撞 -X 墙 */ }
\`\`\`text

每个轴独立处理，简单且快。这也是 \`THREE.Box3.intersectsSphere()\` 内部做的事 —— 但游戏循环里自己写逐轴判断更可控（能直接拿到法线做反弹）。

### ③ 响应：位置修正 + 冲量反弹

检测到碰撞后分两步：

**位置修正（防止穿透）**：把两个球沿法线各推开重叠量的一半：

\`\`\`js
const overlap = (minDist - dist) / 2
A.pos -= n * overlap
B.pos += n * overlap
\`\`\`text

**冲量响应（反弹）**：只处理「互相靠近」的对（\`velAlongNormal < 0\`，沿法线的相对速度为负 = 正在接近）。等质量弹性碰撞时，法线速度分量交换；带弹性系数（restitution，符号 e）的版本：

\`\`\`js
const e = restitution              // 0 = 完全非弹性（铅球落地），1 = 完全弹性（台球）
const j = -(1 + e) * velAlongNormal / 2   // 等质量：质量项约分为 1/2
A.vel += -j * n
B.vel += +j * n
\`\`\`text

\`e\` 就是上方「弹性系数」参数：拖到 0.95 是打不死的弹力球，拖到 0.3 是铅块砸地。**墙/地板可以视为质量无穷大的球**：直接把法线速度分量取反乘 e（\`vel.y = -vel.y * e\`），不给出冲量。

整套「检测 → 修正 → 冲量」剥到只有 2 个球是什么样？点击画布让两球重新对撞，拖弹性参数从 1 到 0.2，观察交换速度的「干脆程度」变化：

\`\`\`demo
ch08-demo-sphere-collision
\`\`\`

### 能量耗散：让世界静下来

纯弹性世界永远弹个不停。真实感来自「偷偷拿走能量」：

- **反弹系数 e < 1**：每次碰撞损失法线速度
- **地面摩擦**：落地时 \`vel.x *= 0.985\`，水平速度衰减
- **静止阈值**：\`if (|vel.y| < 0.3) vel.y = 0\` —— 微小弹跳直接归零，否则球会「无限微抖」（浮点误差 + 像素级观察的通病）

## 固定时间步长 + 累积器

用真实帧间隔 dt 做物理有两个问题：帧率波动导致行为不同（60fps 和 144fps 玩家看到不同物理）；帧间隔过大时一帧位移超过球半径，直接「隧穿」穿过地板。标准解法：

\`\`\`js
const FIXED_DT = 1 / 60
accumulator += frameTime
while (accumulator >= FIXED_DT) {
  physicsStep()          // 物理永远以 1/60 步进
  accumulator -= FIXED_DT
}
\`\`\`text

物理以恒定步长演进（确定性、稳定），渲染每帧一次。 accumulator 上限钳制（本例 0.1s）防止切后台回来一口气模拟几百步。商业引擎的 \`fixedUpdate\`（Unity）/ \`physics tick\`（Unreal）就是这个机制。

### O(n²) 与空间划分

本例球球碰撞是双层循环两两检测，复杂度 O(n²)：14 个球 91 次/步没问题，100 个球 4950 次/步开始吃力，1000 个球直接卡死。优化方案是**宽相位（Broad Phase）**先排除明显不可能碰的对：

| 方法 | 思路 | 适用规模 |
|---|---|---|
| 均匀网格（Spatial Hash） | 把空间切成格子，只检测同格/邻格的球 | 几百~几千 |
| 排序扫掠（Sweep & Prune） | 按某轴排序区间，只比较区间重叠的 | 几千 |
| BVH / 八叉树 | 层级包围盒递归剔除 | 上万、静态场景 |

## 关键 API / 参数速查

| API / 参数 | 作用 | 要点 |
|---|---|---|
| \`PARAMS.gravity\` | 重力加速度 | 12 接近地球观感；调小 = 月球漫步 |
| \`PARAMS.restitution\` | 弹性系数 e | 0~1；0.75 是「橡胶球」手感 |
| \`PARAMS.ballSize\` | 球体缩放 | 有效碰撞半径随缩放同步（\`effR\`），这是「碰撞体与渲染体同步」的最小示例 |
| \`Vector3.addScaledVector(v, s)\` | pos += v * s | 积分一行写完，避免临时向量 |
| \`THREE.EdgesGeometry + LineSegments\` | 画方盒线框 | 展示 AABB 边界的标准做法 |
| \`performance.now()\` | 高精度计时 | 驱动 accumulator；比 Date.now 精度高 |

## 代码逐段讲解

**① 渲染与数据分离**：\`balls\` 数组里每个元素持有 \`pos/vel/radius\`（物理数据）和 \`mesh\`（渲染对象）。物理步里只算数据，最后 \`mesh.position.copy(pos)\` 同步一次。**不要把 mesh.position 直接当物理状态用** —— 渲染插值、特效偏移都会污染物理。

**② 物理步 physicsStep**：严格按「积分 → 地板/墙 AABB → 球球冲量」顺序。先做边界再打球球，能减少「球被墙和球同时挤压」的穿透。

**③ 点击冲量**：给所有球加向上随机速度 —— 注意这是直接改 velocity（瞬时冲量），不是力。游戏里的「击退」「跳跃」都是这么实现的：一次性修改速度向量。

**④ 碰撞发光反馈**：\`impactGlow\` 在每次有效碰撞时 +0.4，每帧 ×0.94 衰减，映射到所有球的 \`emissiveIntensity\` —— 一个极廉价的「碰撞强度可视化」，也顺便示范了特效与物理的联动。

## 常见坑与排障

- **球陷进地板/互相穿透抖动**：位置修正量不够或步长太大。把 FIXED_DT 调小（1/120）观察；高速物体需要连续碰撞检测（CCD）或射线扫描，这是高级话题。
- **球贴地后仍微微抖动**：缺「静止阈值」。本例 \`if (|vel.y| < 0.3) vel.y = 0\` 就是干这个的，删掉它看抖动回归。
- **球越弹越高**：显式欧拉（先位置后速度）或 e > 1。检查积分顺序和 restitution 上限。
- **两球重叠时疯狂抖开**：\`velAlongNormal < 0\` 的判断缺失 —— 已经分离的球对又被反复施加冲量。冲量只该作用于「正在接近」的对。
- \`dist\` 接近 0 时 \`normalize()\` 得到 NaN：本例用 \`dist > 1e-6\` 兜底。完全重合的两球随机给个方向分开即可。

> 💡 **小贴士**：什么时候不需要物理引擎？—— 弹道轨迹（直接抛物线公式算位置）、简单拾取（射线检测）、固定轨道运动。什么时候需要？—— 堆叠稳定性（箱子塔）、复杂形状碰撞、关节约束。80% 的游戏特效物理，本节这套 200 行代码就够。

## 🎯 练习实验

1. **弹性对照**：restitution 拉到 0.98 vs 0.3，各拍一次箱子，数球静止下来需要的秒数 —— 你能直观感受 e 对「能量耗散速度」的影响。
2. **月球模式**：gravity 拉到 2，ballSize 拉大，拍一下 —— 大球慢速漂浮互撞，像太空舱里的场景。
3. **加一个斜坡**：用一个旋转的 Plane 接球，你会发现 AABB 墙的方法立刻失效（斜坡不是轴对齐的）—— 这正是需要「球 vs 任意三角面」检测（或物理引擎）的入口。
4. 挑战：把球球碰撞改成「均匀网格」宽相位 —— 空间按 1 单位分格，每个球只和同格 + 26 邻格的球检测，\`console.time\` 对比 100 球时与 O(n²) 的耗时差。`,
      demoCode: PHYSICS_BOUNCE_CODE,
      params: [
        { key: 'gravity', label: '重力', min: 2, max: 25, step: 0.5, default: 12, group: '物理' },
        { key: 'restitution', label: '弹性系数', min: 0.1, max: 0.98, step: 0.02, default: 0.75, group: '物理' },
        { key: 'ballSize', label: '球体大小', min: 0.6, max: 1.6, step: 0.05, default: 1, group: '外观' },
      ],
      initialCamera: { position: [7, 5, 9], target: [0, 1.5, 0] },
      difficulty: 3,
      estimatedMinutes: 32,
    },
  ],
}
