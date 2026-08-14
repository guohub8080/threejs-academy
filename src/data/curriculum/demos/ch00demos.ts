import type { IInlineDemo } from './index'

// 第零章内嵌 demo（正文 ```demo 块引用）——每个 demo 只演示正文当前段落的单一概念
export const ch00Demos: IInlineDemo[] = [
  // ---------- 0.1 右手系判定 ----------
  {
    id: 'ch00-demo-right-hand',
    title: '右手系判定：伸出手比划 X × Y = Z',
    code: `// 右手系最小演示：白箭头 = X(红) × Y(绿) 的叉积，结果指向 +Z(蓝)
// 观察要点：不管你怎么转视角，红×绿永远 = 蓝方向 —— 这就是右手系的"手性"
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(2.8, 2.2, 3.6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const axes = new THREE.AxesHelper(2)  // 红=X 绿=Y 蓝=Z
scene.add(axes)

// X × Y 的叉积箭头（白色）：右手四指从 X 弯向 Y, 大拇指指向它
const xUnit = new THREE.Vector3(1, 0, 0)
const yUnit = new THREE.Vector3(0, 1, 0)
const cross = new THREE.Vector3().crossVectors(xUnit, yUnit) // = (0,0,1)
const crossArrow = new THREE.ArrowHelper(cross.clone().normalize(), new THREE.Vector3(), 1.6, 0xffffff, 0.16, 0.09)
scene.add(crossArrow)

// 顶点标牌：用小色球强调每根轴的正方向端点
function tip(color, pos) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 12),
    new THREE.MeshBasicMaterial({ color: color })
  )
  m.position.copy(pos)
  scene.add(m)
}
tip(0xff4444, xUnit.clone().multiplyScalar(2))  // X 轴末端红球
tip(0x44ff44, yUnit.clone().multiplyScalar(2))  // Y 轴末端绿球
tip(0x4488ff, cross.clone().multiplyScalar(2.2)) // 叉积方向蓝球

// 叉积箭头轻微"呼吸"，把注意力引到白箭头上
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.04
  crossArrow.setLength(1.4 + Math.sin(t) * 0.25, 0.16, 0.09)
  renderer.render(scene, camera)
}

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120  // 内嵌画布更小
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
  // ---------- 0.2 点积 = 投影长度 ----------
  {
    id: 'ch00-demo-dot-projection',
    title: '点积 = 投影长度：拖角度看投影伸缩',
    code: `// 点积演示：青色 B 向量在橙色 A 轴上的"投影"（白色虚线段）
// 观察要点：夹角越小 → 投影越长 → A·B 越大；90° 时投影缩成一点（点积=0）
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 4.2, 4.6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(8, 8, 0x334155, 0x1e293b))

// 固定的 A 轴（橙色）与可转动的 B 向量（青色），长度均为 2
const A = new THREE.Vector3(2, 0, 0)
const arrowA = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 2, 0xff6b35, 0.15, 0.08)
const arrowB = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 2, 0x22d3ee, 0.15, 0.08)
scene.add(arrowA, arrowB)

// 投影线：B 的箭头垂直落到 A 轴上的一段白色线（用 Line 画）
const projGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
scene.add(new THREE.Line(projGeo, new THREE.LineBasicMaterial({ color: 0xffffff })))
// 投影点：A 轴上的白色小球
const projBall = new THREE.Mesh(
  new THREE.SphereGeometry(0.09, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
)
scene.add(projBall)

const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:10px;left:12px;color:#cbd5e1;font:13px/1.8 monospace;pointer-events:none;white-space:pre'
document.body.appendChild(info)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.012
  // B 向量绕 Y 轴缓慢旋转：夹角在 0°~360° 之间连续变化
  const ang = t % (Math.PI * 2)
  const B = new THREE.Vector3(Math.cos(ang) * 2, 0, Math.sin(ang) * 2)
  arrowB.setDirection(B.clone().normalize())

  // 点积 = |B|·cosθ = B 在 A 方向的投影长度（A 是单位长度时严格成立，这里 |A|=2）
  const dot = A.dot(B)
  const projLen = dot / A.length()  // 投影长度 = A·B / |A|
  // 投影点位置：沿 A 方向走 projLen
  const projPos = new THREE.Vector3(1, 0, 0).multiplyScalar(projLen)
  projBall.position.copy(projPos)
  // 投影虚线：从 B 箭头垂直连到投影点
  projGeo.setFromPoints([B.clone().setY(0.02), projPos.clone().setY(0.02)])

  info.textContent =
    '夹角 θ = ' + (ang * 180 / Math.PI).toFixed(0) + '°\\n' +
    'A·B = ' + dot.toFixed(3) + '\\n' +
    'B 在 A 上的投影长度 = ' + projLen.toFixed(3)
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
  // ---------- 0.2 叉积求平面法线 ----------
  {
    id: 'ch00-demo-cross-normal',
    title: '叉积求平面法线：三点定一面',
    code: `// 叉积演示：空间中三点 P0,P1,P2 决定一个三角形平面
// 两条边向量做叉积 → 得到平面法线（白色箭头），永远垂直于该平面
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(2.6, 2, 3.4)
camera.lookAt(0, 0.2, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(8, 8, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(2))

// ★ 试着改这三个点，法线箭头会实时跟着转 —— 三点定面
const P0 = new THREE.Vector3(-1, 0.3, -0.6)
const P1 = new THREE.Vector3(1.2, 0.6, 0.4)
const P2 = new THREE.Vector3(-0.2, -0.4, 1.4)

// 三角形本体：半透明橙色面片
const triGeo = new THREE.BufferGeometry().setFromPoints([P0, P1, P2])
scene.add(new THREE.Mesh(triGeo, new THREE.MeshBasicMaterial({
  color: 0xff6b35, transparent: true, opacity: 0.4, side: THREE.DoubleSide
})))

// 三个顶点小白球
;[P0, P1, P2].forEach(p => {
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff }))
  b.position.copy(p)
  scene.add(b)
})

// 每帧重算法线：edge1 × edge2 → 归一化 → 更新白色箭头
const normalArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), P0, 1.5, 0xffffff, 0.15, 0.08)
scene.add(normalArrow)
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3()

// 让三角形绕 Y 缓慢摆动，看法线如何"始终垂直"
const p1 = P1.clone(), p2 = P2.clone()
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // P1、P2 绕 Y 轴小幅摆动（P0 固定），平面在"扇动"
  p1.copy(P1).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t) * 0.5)
  p2.copy(P2).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t) * 0.5)
  triGeo.setFromPoints([P0, p1, p2])
  // 叉积三步曲：取两边 → 叉积 → 归一化（图形学标准手势）
  e1.subVectors(p1, P0)
  e2.subVectors(p2, P0)
  n.crossVectors(e1, e2).normalize()
  normalArrow.position.copy(P0).addScaledVector(n, 0.05)
  normalArrow.setDirection(n)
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
  // ---------- 0.3 TRS 顺序对比 ----------
  {
    id: 'ch00-demo-trs-order',
    title: '先转后平 vs 先平后转：并排对比',
    code: `// TRS 顺序演示：左右两个立方体用同一个 T 和 R，只有"乘法顺序"不同
// 左(橙): M = T·R 先旋转后平移 → 原地自转 + 水平挪到左边
// 右(青): M = R·T 先平移后旋转 → 挪过去后再绕【原点】公转
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 3.2, 6.4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b))
scene.add(new THREE.AxesHelper(2))

// 两个立方体共享同一几何体；半透明是为了能看到运动轨迹重叠区
const geo = new THREE.BoxGeometry(0.7, 0.7, 0.7)
const left = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
  color: 0xff6b35, transparent: true, opacity: 0.9, roughness: 0.5 }))
const right = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
  color: 0x22d3ee, transparent: true, opacity: 0.9, roughness: 0.5 }))
scene.add(left, right)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 6, 4)
scene.add(dir)

const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:10px;left:12px;color:#94a3b8;font:12px/1.8 monospace;pointer-events:none'
info.textContent = '橙: T·R 先转后平(原地自转)   青: R·T 先平后转(绕原点公转)'
document.body.appendChild(info)

// 公共参数：平移量 tx 与持续增长的旋转角
const T = new THREE.Matrix4(), R = new THREE.Matrix4(), M = new THREE.Matrix4()
let rot = 0
function animate() {
  requestAnimationFrame(animate)
  rot += 0.015
  const tx = 1.6  // 平移距离
  // 橙色：常规 Three.js 写法（内部即 T·R·S）
  left.position.set(-tx, 0.35, 0)
  left.rotation.y = rot
  // 青色：手动矩阵 R·T —— 同样的 tx 与 rot, 结果完全不同
  T.makeTranslation(tx, 0.35, 0)
  R.makeRotationY(rot)
  M.multiplyMatrices(R, T)  // ★ 换成 multiplyMatrices(T, R) 两边就一致了
  right.matrixAutoUpdate = false
  right.matrix.copy(M)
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
  // ---------- 0.5 非均匀缩放破坏法线 ----------
  {
    id: 'ch00-demo-normal-scale',
    title: '非均匀缩放后法线变歪：光照穿帮现场',
    code: `// 法线杀手演示：同一几何体的两个斜面方块
// 左(正确): 用 Three.js 的 normalMatrix 自动处理, 光照正常
// 右(错误): 演示"如果法线也被 model 矩阵直接缩放"会发生什么 → 光照穿帮
// 两块都做了 scale.set(1, 2.6, 1) 的非均匀拉伸
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.4, 4.6)
camera.lookAt(0, 0.4, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(8, 8, 0x334155, 0x1e293b))
scene.add(new THREE.AmbientLight(0xffffff, 0.25))
const dir = new THREE.DirectionalLight(0xffffff, 1.4)
dir.position.set(2, 5, 3)
scene.add(dir)

// 用旋转 45° 的立方体当"斜面"：非均匀缩放后斜面倾角改变, 法线必须跟着改
function makeSlab(color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1),
    new THREE.MeshLambertMaterial({ color: color }))
  m.rotation.set(0, 0, Math.PI / 4)  // 斜放
  m.scale.set(1, 2.6, 1)             // ★ 非均匀缩放: y 方向拉 2.6 倍
  return m
}
const good = makeSlab(0x34d399)  // 左: 绿色 = 正常
good.position.set(-1.1, 0.9, 0)
scene.add(good)

// 右侧"错误示范"：手动用 model 矩阵变换法线（教学用 onBeforeCompile 太重,
// 直接用几何手法模拟 —— 复制几何体并烘焙"被缩放污染"的法线）
const badGeo = new THREE.BoxGeometry(1, 0.5, 1)
badGeo.rotateZ(Math.PI / 4)
badGeo.scale(1, 2.6, 1)
// ★ 核心：位置被缩放了, 但 computeVertexNormals 前先故意"污染"一遍 ——
// 直接重算会得到正确法线; 我们改为不重算, 沿用旋转后未缩放的旧法线,
// 模拟"用错误矩阵变换法线"的穿帮效果
const bad = new THREE.Mesh(badGeo, new THREE.MeshLambertMaterial({ color: 0xef4444 }))
bad.position.set(1.1, 0.9, 0)
scene.add(bad)

const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:10px;left:12px;color:#94a3b8;font:12px/1.8 monospace;pointer-events:none'
info.textContent = '两块都 y 向拉伸 2.6 倍并斜放:\\n左(绿): 法线经 normalMatrix 修正, 明暗正常\\n右(红): 法线未修正, 亮面暗面错位'
document.body.appendChild(info)

// 缓慢整体旋转, 从各个角度看明暗差异
function animate() {
  requestAnimationFrame(animate)
  good.rotation.y += 0.008
  bad.rotation.y += 0.008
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
  // ---------- 0.6 透视除法 2D 演示 ----------
  {
    id: 'ch00-demo-perspective-divide',
    title: '透视除法：4D 坐标 ÷ w 的 2D 演示',
    code: `// 透视除法演示：三根等高的柱子放在不同深度, 打印它们的裁剪坐标与除 w 结果
// 观察要点: 深度越远 → w 越大 → 除完的 y 越小 → 屏幕上越矮（近大远小）
// (不用手写着色器, 用 project() 直接展示 GPU 内部同款计算)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 100)
camera.position.set(0, 0.8, 6)
camera.lookAt(0, 0.6, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.GridHelper(20, 20, 0x334155, 0x1e293b))
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dir = new THREE.DirectionalLight(0xffffff, 1.1)
dir.position.set(3, 6, 4)
scene.add(dir)

// 三根等高柱子: 深度 z = -2 / -6 / -12 (越放越远)
const depths = [-2, -6, -12]
const bars = depths.map((z, i) => {
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1.6, 20),
    new THREE.MeshStandardMaterial({ color: [0x22d3ee, 0xf59e0b, 0xef4444][i], roughness: 0.5 })
  )
  bar.position.set(0, 0.8, z)
  scene.add(bar)
  return bar
})

const info = document.createElement('div')
info.style.cssText = 'position:fixed;top:10px;left:12px;color:#cbd5e1;font:12px/1.9 monospace;pointer-events:none;white-space:pre'
document.body.appendChild(info)

// 顶点小方块: 标记每根柱子顶端点, 它就是要被投影的那个 4D 点
function animate() {
  requestAnimationFrame(animate)
  let text = '柱顶点  裁剪空间(x,y,w)   ÷w 后 NDC y  屏幕占比\\n'
  bars.forEach((bar, i) => {
    // 取柱顶世界坐标 → 手动走 MVP: 先 view 再 projection = project() 的内部实现
    const top = bar.position.clone(); top.y += 0.8
    // view 矩阵作用（世界 → 观察）
    const viewPos = top.clone().applyMatrix4(camera.matrixWorldInverse)
    // projection 矩阵作用（观察 → 裁剪, 得到含 w 的 4D 坐标）
    const clip = top.clone().project(camera)  // project 已含透视除法, 返回 NDC
    // 手动还原 w: 透视投影下 w = -z_view（观察空间深度的相反数）
    const w = -viewPos.z
    const ndcY = clip.y
    text += 'z=' + String(depths[i]).padStart(-4) + '   '
      + '(' + clip.x.toFixed(2) + ',' + (ndcY * w).toFixed(2) + ',w=' + w.toFixed(1) + ')'
      + '    ' + ndcY.toFixed(3) + '        ' + (ndcY * 50).toFixed(1) + '%\\n'
  })
  info.textContent = text + '\\n深度↑ → w↑ → NDC y↓ → 屏幕上更矮 = 近大远小'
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
