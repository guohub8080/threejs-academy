import type { IInlineDemo } from './index'

// ============================================================
// 第8章内嵌 demo（正文 ```demo 块引用）
// 原则：比右栏主演示更小、更聚焦 —— 只演示当前段落讲的那个概念。
// 沙箱规范：全局 THREE、正方形画布（内嵌更小：短边 - 120）、
// body flex 居中 #0b0f1a、rAF 循环、resize 监听、中文注释。
// ============================================================

// ---- 8.1 加法混合 vs 普通混合（左右对照） ----
const ADDITIVE_BLEND_CODE = `// 加法混合 vs 普通混合 —— 左右对照实验
// ============================================================
// 只演示一件事：blending 参数如何改变「发光感」。
// 左边一组面片用 NormalBlending（普通 alpha 叠加），
// 右边一组用 AdditiveBlending（dst + src，越叠越亮）。
// 两组使用完全相同的贴图、数量、动画 —— 唯一差别是混合模式。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深色底：加法混合的最佳舞台
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 5)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 程序化光斑纹理（径向渐变，边缘透明到 0）
function makeGlow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  g.addColorStop(0, 'rgba(120,200,255,1)') // 中心亮青
  g.addColorStop(0.4, 'rgba(60,120,255,0.6)') // 中间过渡
  g.addColorStop(1, 'rgba(0,0,0,0)') // 边缘完全透明 —— 防止「方片感」
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
const tex = makeGlow()

// 两组面片：x=-1.2 普通混合，x=+1.2 加法混合
function makeStack(x, blending) {
  const group = new THREE.Group()
  for (let i = 0; i < 6; i++) { // 6 张面片略微错开重叠
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0.5,
        blending, // ★ 试着改这里：把传入的 blending 换成另一种，对比观察
        depthWrite: false, // 半透明面片不写深度，避免排序黑块
      }),
    )
    m.position.set((i - 2.5) * 0.12, Math.sin(i * 2.1) * 0.1, i * 0.01) // 轻微错位 => 重叠区
    group.add(m)
  }
  group.position.x = x
  scene.add(group)
  return group
}
const normalStack = makeStack(-1.3, THREE.NormalBlending) // 左：普通混合
const additiveStack = makeStack(1.3, THREE.AdditiveBlending) // 右：加法混合

// 文字标签（用 Canvas 画中文标签贴在两组下方）
function makeLabel(text, x) {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 64
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#8fa3c8'
  ctx.font = '28px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(text, 128, 40)
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }))
  sp.position.set(x, -1.1, 0)
  sp.scale.set(2, 0.5, 1)
  scene.add(sp)
}
makeLabel('NormalBlending', -1.3)
makeLabel('AdditiveBlending', 1.3)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  // 两组做完全相同的呼吸动画 => 差异只可能来自混合模式
  const s = 0.8 + Math.sin(t * 2) * 0.25
  normalStack.scale.setScalar(s)
  additiveStack.scale.setScalar(s)
  renderer.render(scene, camera)
}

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
`.trim()

// ---- 8.1 屏幕震动最小例子 ----
const CAMERA_SHAKE_CODE = `// 屏幕震动（Camera Shake）—— 最小可运行例子
// ============================================================
// 只演示一件事：只动相机、不动场景，用「衰减包络 × 随机偏移」
// 制造力量感。点击画布触发一次震动。
// 核心：shakeFactor = max(0, 1 - t * 3)，开始猛、0.33 秒归零。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
const BASE_POS = new THREE.Vector3(3.5, 2.5, 5) // 相机基准位（震动围绕它偏移）
camera.position.copy(BASE_POS)
camera.lookAt(0, 0.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 一个静止的场景：立方体 + 地面网格（场景本身永远不动）
scene.add(new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x4a6fa5, roughness: 0.5 }),
))
scene.add(new THREE.GridHelper(8, 8, 0x2a3a55, 0x1a2537))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

let shakeTime = 99 // 距震动开始经过的时间（初始很大 = 不震）
const SHAKE_AMOUNT = 0.35 // ★ 试着改这里：震动幅度（超过 0.5 容易晕）
renderer.domElement.addEventListener('click', () => { shakeTime = 0 }) // 点击触发
renderer.domElement.style.cursor = 'pointer'

function animate() {
  requestAnimationFrame(animate)
  shakeTime += 0.016
  // 衰减包络：max(0, 1 - 3t) —— 开始 1，0.33 秒内线性滑到 0
  const factor = Math.max(0, 1 - shakeTime * 3) * SHAKE_AMOUNT
  // 随机偏移：每帧在 [-factor/2, +factor/2] 内抖动（只改相机，成本≈0）
  camera.position.set(
    BASE_POS.x + (Math.random() - 0.5) * factor,
    BASE_POS.y + (Math.random() - 0.5) * factor,
    BASE_POS.z,
  )
  camera.lookAt(0, 0.5, 0) // 注视点不动 => 视角「晃」而不是「飘」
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
// 加载 1 秒后自动震一次，无需操作
setTimeout(() => { shakeTime = 0 }, 1000)
animate()
`.trim()

// ---- 8.2 单粒子重力抛物线 ----
const SINGLE_PARTICLE_CODE = `// 单粒子 + 重力 —— 抛物线与半隐式欧拉的最小例子
// ============================================================
// 粒子系统剥到只剩 1 个粒子：位置、速度、重力积分。
// 每帧只做两行物理（先速度后位置 = 半隐式欧拉），
// 拖尾用轨迹历史点画线，让抛物线形状一目了然。
// 点击画布：以随机角度重新发射。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 2.5, 8)
camera.lookAt(0, 1.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.GridHelper(10, 10, 0x24344d, 0x18243a)) // 地面参照

// —— 这就是这个「粒子系统」的全部状态 ——
const pos = new THREE.Vector3(-3, 0.2, 0) // 位置
const vel = new THREE.Vector3() // 速度
const GRAVITY = -9.8 // ★ 试着改这里：重力加速度（调到 -2 看月球抛物线）
const SPEED = 6 // ★ 试着改这里：初速度大小（高度 ≈ v·sinθ/g，速度翻倍高度翻四倍）

// 单粒子渲染：一个发亮小球（用加法混合的 sprite 光斑更有「粒子感」）
const c = document.createElement('canvas')
c.width = c.height = 64
const ctx = c.getContext('2d')
const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
g.addColorStop(0, 'rgba(255,255,255,1)')
g.addColorStop(0.5, 'rgba(255,170,60,0.8)')
g.addColorStop(1, 'rgba(0,0,0,0)')
ctx.fillStyle = g
ctx.fillRect(0, 0, 64, 64)
const dot = new THREE.Sprite(new THREE.SpriteMaterial({
  map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
}))
dot.scale.set(0.6, 0.6, 1)
scene.add(dot)

// 轨迹拖尾：保存最近 120 个历史点，每帧重建 BufferGeometry 的位置
const TRAIL = 120
const trailPos = new Float32Array(TRAIL * 3)
const trailGeo = new THREE.BufferGeometry()
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3))
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0x3a5a8a, transparent: true, opacity: 0.7 }))
scene.add(trail)
let trailLen = 0

function launch() {
  pos.set(-3, 0.2, 0)
  const angle = Math.PI / 4 + (Math.random() - 0.5) * 0.6 // 发射角 45° 附近随机
  vel.set(Math.cos(angle) * SPEED, Math.sin(angle) * SPEED, 0) // 初速度 = 大小 × 方向
  trailLen = 0 // 清空拖尾
}
launch()
renderer.domElement.addEventListener('click', launch) // 点击重发
renderer.domElement.style.cursor = 'pointer'

function animate() {
  requestAnimationFrame(animate)
  const dt = 0.016
  // —— 半隐式欧拉：先更新速度……
  vel.y += GRAVITY * dt
  // —— ……再用「新」速度更新位置（顺序反了能量会漂移）
  pos.addScaledVector(vel, dt)
  if (pos.y < 0.1) { // 落地：反弹一次衰减，再自动重发
    pos.y = 0.1
    vel.y = -vel.y * 0.5
    vel.x *= 0.8
    if (vel.length() < 0.8) launch()
  }
  dot.position.copy(pos)
  // 拖尾：历史点整体后移一格，第 0 格写当前位置（朴素环形队列的写法）
  if (trailLen < TRAIL) trailLen++
  for (let i = trailLen - 1; i > 0; i--) {
    trailPos[i * 3] = trailPos[(i - 1) * 3]
    trailPos[i * 3 + 1] = trailPos[(i - 1) * 3 + 1]
    trailPos[i * 3 + 2] = trailPos[(i - 1) * 3 + 2]
  }
  trailPos[0] = pos.x; trailPos[1] = pos.y; trailPos[2] = pos.z
  trailGeo.setDrawRange(0, trailLen)
  trailGeo.attributes.position.needsUpdate = true // 忘写 = 拖尾不动（经典 bug）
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
`.trim()

// ---- 8.2 单粒子生命周期（lifeRatio 驱动外观曲线） ----
const PARTICLE_LIFECYCLE_CODE = `// 粒子生命周期 —— lifeRatio 驱动大小/颜色/透明度曲线
// ============================================================
// 只演示一件事：为什么粒子需要 maxLife ——
// 只有知道总寿命，才能算 lifeRatio = life / maxLife（1→0），
// 用这一个 0~1 的数同时驱动大小、颜色、透明度的变化曲线。
// 一个粒子循环「出生 → 长大 → 变红 → 消失」，周期 2 秒。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 程序化光斑纹理（白心、边缘透明）
const c = document.createElement('canvas')
c.width = c.height = 128
const ctx = c.getContext('2d')
const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
g.addColorStop(0, 'rgba(255,255,255,1)')
g.addColorStop(0.5, 'rgba(255,255,255,0.5)')
g.addColorStop(1, 'rgba(0,0,0,0)')
ctx.fillStyle = g
ctx.fillRect(0, 0, 128, 128)
const tex = new THREE.CanvasTexture(c)

const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
const sp = new THREE.Sprite(mat)
scene.add(sp)

// 生命周期状态：life 从 maxLife 递减到 0，然后重置（循环播放）
const MAX_LIFE = 2 // ★ 试着改这里：总寿命（秒）—— 曲线播放速度随之变化
let life = MAX_LIFE

// 进度条参照：一条线段从满到空，直观展示 lifeRatio
const barGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.5, -1.4, 0), new THREE.Vector3(1.5, -1.4, 0)])
scene.add(new THREE.Line(barGeo, new THREE.LineBasicMaterial({ color: 0x2a3a55 })))
const cursorGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.5, -1.4, 0), new THREE.Vector3(-1.5, -1.28, 0)])
const cursor = new THREE.Line(cursorGeo, new THREE.LineBasicMaterial({ color: 0xff8c3c }))
scene.add(cursor)

const tmpColor = new THREE.Color()
function animate() {
  requestAnimationFrame(animate)
  const dt = 0.016
  life -= dt
  if (life <= 0) life = MAX_LIFE // 死亡 => 立刻重生（真实系统里这里是「回池子」）
  const ratio = life / MAX_LIFE // lifeRatio：1 = 刚出生，0 = 将死

  // 三条外观曲线全部由 ratio 驱动 —— 这就是 maxLife 存在的意义：
  // 大小：先冲大再收缩（快速起手的脉冲曲线）
  const sizePulse = Math.sin(Math.min(1, (1 - ratio) * 3) * Math.PI * 0.5) // 0→1 快速冲峰
  const s = 0.3 + sizePulse * 1.4 * (0.3 + ratio * 0.7)
  sp.scale.set(s, s, 1)
  // 颜色：白黄（热）→ 橙 → 深红（冷）—— 温度梯度
  tmpColor.setHSL(0.13 * ratio, 1, 0.35 + ratio * 0.55) // ★ 试着改这里：0.13→0.6 变成「魔法粒子」
  mat.color.copy(tmpColor)
  // 透明度：随死亡渐隐（加法混合下也可以用「变暗」近似）
  mat.opacity = 0.2 + ratio * 0.8
  // 进度条光标跟随 ratio
  cursor.position.x = -1.5 + (1 - ratio) * 3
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
`.trim()

// ---- 8.3 最小两 Pass 后处理 ----
const RT_MIN_PASS_CODE = `// 最小后处理 —— 场景 → RenderTarget → 全屏滤镜
// ============================================================
// 只演示后处理的「骨架」两步（不带任何花哨效果）：
//   Pass 1：场景渲染进一张离屏纹理（WebGLRenderTarget）
//   Pass 2：全屏四边形采样这张纹理，做最简单的滤镜（反色）
// 点击画布在「原图 / 反色」之间切换，理解 RT 是什么。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x101522)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(2.5, 2, 3.5)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 主场景：一个旋转的立方体 + 地面（内容越简单越能看清「滤镜」本身）
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x66ffcc, roughness: 0.4 }),
)
scene.add(cube)
scene.add(new THREE.GridHelper(6, 6, 0x2a3a55, 0x1a2537))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

// Pass 1 的去处：一张住在 GPU 上的「离屏画布」
const rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })

// Pass 2：正交相机 + 2x2 面片 = 铺满屏幕的「滤镜载体」
const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const ppMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: null }, // 输入纹理（约定名，EffectComposer 同款）
    uInvert: { value: 1 }, // 1 = 反色，0 = 原图直通
  },
  vertexShader: \`
    varying vec2 vUv;
    void main() {
      vUv = uv; // 把纹理坐标传给片元阶段
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uInvert;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb; // 采样 Pass 1 的结果
      gl_FragColor = vec4(mix(col, 1.0 - col, uInvert), 1.0); // mix(原色, 反色, 开关)
      // ★ 试着改这里：把 1.0 - col 换成 col.gbr（通道轮换）看效果
    }
  \`,
})
ppScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ppMat))

renderer.domElement.addEventListener('click', () => {
  ppMat.uniforms.uInvert.value = ppMat.uniforms.uInvert.value > 0.5 ? 0 : 1 // 点击切换滤镜
})
renderer.domElement.style.cursor = 'pointer'

function animate() {
  requestAnimationFrame(animate)
  cube.rotation.y += 0.01
  cube.rotation.x += 0.004
  // Pass 1：渲染主场景 → RT（此后整帧画面就是 rt.texture 这张「图」）
  renderer.setRenderTarget(rt)
  renderer.render(scene, camera)
  // Pass 2：恢复输出到屏幕（忘了恢复 = 经典黑屏 bug），画滤镜四边形
  ppMat.uniforms.tDiffuse.value = rt.texture
  renderer.setRenderTarget(null)
  renderer.render(ppScene, ppCamera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
  rt.setSize(s, s) // RT 跟随画布缩放，否则采样错位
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

// ---- 8.4 单球菲涅尔 ----
const FRESNEL_SPHERE_CODE = `// 菲涅尔边缘光 —— 一个球、一个公式的最小例子
// ============================================================
// 只演示菲涅尔本身（没有噪声/扫描线/脉冲）：
//   fresnel = pow(1 - max(dot(N, V), 0), power)
// 中心（正对相机）≈ 0 暗，边缘（擦边视线）≈ 1 亮。
// 拖动画布环绕相机，观察边缘光环始终「贴」在轮廓上。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0, 4)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const mat = new THREE.ShaderMaterial({
  uniforms: {
    uPower: { value: 2.5 }, // 菲涅尔幂次：大 = 细锐边缘线，小 = 宽厚光晕
    uColor: { value: new THREE.Color(0.3, 0.8, 1.0) }, // 边缘光颜色（青蓝）
  },
  vertexShader: \`
    varying vec3 vNormal; // 视图空间法线
    varying vec3 vViewDir; // 视图空间视线方向
    void main() {
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal); // 法线 -> 视图空间（与 V 同空间才能点积）
      vViewDir = normalize(-mvPos.xyz); // 相机在视图空间原点 => 视线 = -片元位置
      gl_Position = projectionMatrix * mvPos;
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uPower;
    uniform vec3 uColor;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      // 菲涅尔（Schlick 近似简化版）：max(...,0) 防背面负值 pow 出 NaN
      float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), uPower);
      gl_FragColor = vec4(uColor * fresnel, 1.0); // 中心黑（0）→ 边缘亮（1）
    }
  \`,
})
scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.2, 48, 48), mat))

// 拖拽环绕相机（球坐标轨道）
let dragging = false, px = 0, py = 0, ry = 0, rx = 0
renderer.domElement.style.cursor = 'grab'
renderer.domElement.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY })
window.addEventListener('mouseup', () => { dragging = false })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  ry += (e.clientX - px) * 0.01
  rx = Math.max(-1.3, Math.min(1.3, rx + (e.clientY - py) * 0.01))
  px = e.clientX; py = e.clientY
})

function animate() {
  requestAnimationFrame(animate)
  if (!dragging) ry += 0.004 // 不拖拽时自动缓慢环绕
  const r = 4
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 0, 0)
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS === 'undefined') return // 沙箱可能未注入 PARAMS
  mat.uniforms.uPower.value = PARAMS.power ?? 2.5 // 滑杆 -> uniform，下一帧生效
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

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
`.trim()

// ---- 8.5 单面片 billboard 对照 ----
const BILLBOARD_ONE_CODE = `// Billboard 最小对照 —— 一个面片转，一个不转
// ============================================================
// 只演示「quaternion.copy(camera.quaternion)」这一行的价值：
// 左边面片每帧对齐相机（永远正面），右边面片固定不动。
// 相机自动环绕 —— 盯住右边：转到侧面时它「变成一条线」。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 程序化光斑纹理（边缘透明 —— billboard 的生命线）
function makeGlow(inner, outer) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  g.addColorStop(0, inner)
  g.addColorStop(0.4, outer)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
function makeQuad(x, tex) {
  const q = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
  q.position.set(x, 1.2, 0)
  scene.add(q)
  return q
}
const billboarding = makeQuad(-1.2, makeGlow('rgba(255,255,255,1)', 'rgba(120,255,190,0.6)')) // 左：会 billboard
const frozen = makeQuad(1.2, makeGlow('rgba(255,255,255,1)', 'rgba(200,120,255,0.6)')) // 右：不 billboard（对照）
frozen.rotation.y = 0.001 // 给一个极小的偏角：正对时差别不大，一转就穿帮

scene.add(new THREE.GridHelper(8, 8, 0x24344d, 0x18243a)) // 地面参照（感知相机在转）

let ry = 0
function animate() {
  requestAnimationFrame(animate)
  ry += 0.008 // 相机自动缓慢环绕
  const r = 4.5
  camera.position.set(Math.sin(ry) * r, 1.2 + 0.3, Math.cos(ry) * r)
  camera.lookAt(0, 1.2, 0)
  // ★ 这一行就是 billboard 的全部秘密：把面片朝向对齐到相机
  //（时机：相机更新之后、render 之前）
  billboarding.quaternion.copy(camera.quaternion)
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
`.trim()

// ---- 8.6 两球碰撞最小例子 ----
const SPHERE_COLLISION_CODE = `// 两球碰撞 —— 检测 + 位置修正 + 冲量反弹的最小例子
// ============================================================
// 只有 2 个球，把 8.6 节的碰撞响应公式剥到最纯：
//   检测：|A - B| < rA + rB（一次距离计算）
//   修正：沿法线各推开重叠量的一半
//   冲量：j = -(1+e)·vN / 2（等质量），只对「正在接近」的对生效
// 点击画布重新对撞。滑杆调弹性系数 e。
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 1, 6)
camera.lookAt(0, 1, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.GridHelper(10, 10, 0x24344d, 0x18243a))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

// 两个球的物理数据（pos/vel）与渲染网格（mesh）分离
function makeBall(x, color) {
  const radius = 0.5
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 32),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.1 }),
  )
  scene.add(mesh)
  return { mesh, radius, pos: new THREE.Vector3(x, 1, 0), vel: new THREE.Vector3() }
}
const A = makeBall(-2.5, 0xff7755) // 橙球
const B = makeBall(2.5, 0x55ccff) // 蓝球
const WALL = 3.5 // 左右墙位置（x = ±3.5）

let impactGlow = 0 // 碰撞瞬间的发光反馈（快速衰减）
function reset() {
  A.pos.set(-2.5, 1, 0); A.vel.set(3, 0, 0) // ★ 试着改这里：初速度（改成 1 看慢速轻碰）
  B.pos.set(2.5, 1, 0); B.vel.set(-2, 0, 0)
}
reset()
renderer.domElement.addEventListener('click', reset) // 点击重撞
renderer.domElement.style.cursor = 'pointer'

const n = new THREE.Vector3(), rel = new THREE.Vector3()
function physicsStep(dt) {
  const e = PARAMS?.restitution ?? 0.9 // 弹性系数：1 = 台球，0.2 = 铅球
  // ① 积分（无重力，纯对撞）
  A.pos.addScaledVector(A.vel, dt)
  B.pos.addScaledVector(B.vel, dt)
  // ② 墙反弹（墙 = 质量无穷大：法线速度取反乘 e）
  if (A.pos.x < -WALL + A.radius) { A.pos.x = -WALL + A.radius; A.vel.x = Math.abs(A.vel.x) * e }
  if (A.pos.x > WALL - A.radius) { A.pos.x = WALL - A.radius; A.vel.x = -Math.abs(A.vel.x) * e }
  if (B.pos.x < -WALL + B.radius) { B.pos.x = -WALL + B.radius; B.vel.x = Math.abs(B.vel.x) * e }
  if (B.pos.x > WALL - B.radius) { B.pos.x = WALL - B.radius; B.vel.x = -Math.abs(B.vel.x) * e }
  // ③ 球球检测：中心距 < 半径和？
  n.subVectors(B.pos, A.pos) // 中心连线 = 碰撞法线方向
  const dist = n.length()
  const minDist = A.radius + B.radius
  if (dist < minDist && dist > 1e-6) {
    n.multiplyScalar(1 / dist) // 归一化 => 单位法线（A 指向 B）
    // 位置修正：各退一半重叠量（防穿透）
    const overlap = (minDist - dist) / 2
    A.pos.addScaledVector(n, -overlap)
    B.pos.addScaledVector(n, overlap)
    // 冲量：只对「正在接近」的对生效（velAlongNormal < 0）
    rel.subVectors(B.vel, A.vel)
    const vN = rel.dot(n)
    if (vN < 0) {
      const j = -(1 + e) * vN / 2 // 等质量：质量项约分为 1/2
      A.vel.addScaledVector(n, -j) // 等大反向 => 动量守恒
      B.vel.addScaledVector(n, j)
      impactGlow = 1 // 碰撞瞬间点亮反馈
    }
  }
}

function animate() {
  requestAnimationFrame(animate)
  physicsStep(0.016)
  // 物理 -> 渲染同步（单向）；碰撞发光指数衰减
  impactGlow *= 0.93
  for (const b of [A, B]) {
    b.mesh.position.copy(b.pos)
    b.mesh.material.emissiveIntensity = 0.1 + impactGlow * 1.2
  }
  renderer.render(scene, camera)
}

function applyParams() { /* restitution 每步直接从 PARAMS 读取，天然实时生效 */ }
if (typeof onParamChange === 'function') onParamChange(applyParams)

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
`.trim()

export const ch08Demos: IInlineDemo[] = [
  {
    id: 'ch08-demo-additive-blend',
    title: '加法混合 vs 普通混合：同样的面片，换一个 blending 参数，一边是「贴图」一边是「光」',
    code: ADDITIVE_BLEND_CODE,
  },
  {
    id: 'ch08-demo-camera-shake',
    title: '屏幕震动最小例子：只动相机的衰减随机偏移，点击画布触发',
    code: CAMERA_SHAKE_CODE,
  },
  {
    id: 'ch08-demo-single-particle',
    title: '单粒子 + 重力：半隐式欧拉积分画出抛物线，点击重新发射',
    code: SINGLE_PARTICLE_CODE,
  },
  {
    id: 'ch08-demo-particle-lifecycle',
    title: '粒子生命周期：lifeRatio（1→0）同时驱动大小、颜色、透明度三条曲线',
    code: PARTICLE_LIFECYCLE_CODE,
  },
  {
    id: 'ch08-demo-rt-min-pass',
    title: '最小两 Pass 后处理：场景 → RenderTarget → 全屏滤镜，点击切换反色开关',
    code: RT_MIN_PASS_CODE,
  },
  {
    id: 'ch08-demo-fresnel-sphere',
    title: '菲涅尔边缘光：一个球一个公式，拖动画布看边缘光环始终贴着轮廓',
    code: FRESNEL_SPHERE_CODE,
    params: [
      { key: 'power', label: '菲涅尔幂次', min: 0.5, max: 6, step: 0.1, default: 2.5, group: '边缘光' },
    ],
  },
  {
    id: 'ch08-demo-billboard-one',
    title: 'Billboard 最小对照：左面片每帧对齐相机，右面片不转 —— 相机环绕时看谁「变成一条线」',
    code: BILLBOARD_ONE_CODE,
  },
  {
    id: 'ch08-demo-sphere-collision',
    title: '两球碰撞：检测 + 位置修正 + 冲量反弹的完整最小实现，点击重新对撞',
    code: SPHERE_COLLISION_CODE,
    params: [
      { key: 'restitution', label: '弹性系数 e', min: 0.1, max: 1, step: 0.05, default: 0.9, group: '物理' },
    ],
  },
]
