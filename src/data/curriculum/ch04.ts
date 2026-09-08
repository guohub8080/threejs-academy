import type { IChapter } from './types'

// 4.1 BufferGeometry 底层原理（原 curriculum.ts 中 BUFFER_GEOMETRY_CODE，原样搬运）
const BUFFER_GEOMETRY_CODE = `// ══════════════════════════════════════════════════════════════
// 总览：本示例演示 BufferGeometry 的底层原理（对应 4.1 节）
// —— 完全不使用内置几何体，手动填写顶点数据拼出一个彩色四面体。
// 核心知识点：
//   1. position（顶点位置）/ color（顶点颜色）两大属性如何用
//      Float32Array + setAttribute 提交给 GPU；
//   2. setIndex 索引绘制：4 个顶点复用出 4 个三角面，省显存；
//   3. computeVertexNormals 自动算法线：对面法线取平均得到平滑棱；
//   4. 顶点颜色在片元间插值，形成渐变——直观理解光栅化插值。
// 画面布局：左侧实体彩色四面体，右侧预览线框 + 黄色顶点小球对照。
// ══════════════════════════════════════════════════════════════

// ── 场景 / 相机 / 渲染器：Three.js 三大件 ──
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深空灰背景，与页面主题一致
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
// 60° 视场角足够展示左右两个物体；宽高比 1（画布为正方形，见 resize）
camera.position.set(0, 0, 5) // 在 +Z 方向 5 单位处正对原点
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 抗锯齿：线框更清晰
renderer.setPixelRatio(window.devicePixelRatio) // 匹配设备像素比，避免高分屏模糊

// ── 核心数据 1：position —— 每 3 个 float 描述一个顶点 (x,y,z) ──
// 左边：手动构建一个四面体 —— 理解顶点、索引、法线
// 取值：顶点 0 放在正上方 (0,1,0)，其余 3 个在 y=-0.5 的平面上
// 且到原点距离近似相等（z 分量 0.7/-1.0 是为了三底点尽量等边）
const positions = new Float32Array([
   0.0,  1.0,  0.0,   // 顶点 0
  -1.0, -0.5,  0.7,   // 顶点 1
   1.0, -0.5,  0.7,   // 顶点 2
   0.0, -0.5, -1.0,   // 顶点 3
])

// ── 核心数据 2：index —— 索引表，每 3 个编号构成一个三角形 ──
// 关键规则：从三角形「外侧」看，三个顶点必须逆时针（正面），
// 否则背面剔除会让这个面"消失"。注意底面 (1,3,2) 的绕序与
// 三个侧面不同——因为从下方看外面时顺序刚好反过来
const indices = [
  0, 1, 2,  // 面 1
  0, 2, 3,  // 面 2
  0, 3, 1,  // 面 3
  1, 3, 2,  // 面 4（底面）
]

// ── 核心数据 3：color —— 顶点颜色 (r,g,b)，取值 0~1 ──
// 四个顶点分别给红/绿/蓝/黄，片元着色器会在三角形内部
// 对三个顶点色做线性插值 → 形成彩虹渐变面
const colors = new Float32Array([
  1.0, 0.3, 0.3,  // 顶点 0 红
  0.3, 1.0, 0.3,  // 顶点 1 绿
  0.3, 0.3, 1.0,  // 顶点 2 蓝
  1.0, 1.0, 0.3,  // 顶点 3 黄
])

// ── 组装 BufferGeometry：把三份数据挂到几何体上 ──
const geo = new THREE.BufferGeometry()
// setAttribute(名称, 属性)：名称必须与着色器中的 attribute 变量名对应；
// 第二个参数 3 = itemSize，即"每 3 个 float 断句为一个顶点"
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)) // 同理，颜色也是 3 分量
// setIndex：启用索引绘制。Three.js 会根据顶点数自动选 Uint16/Uint32
geo.setIndex(indices)
// computeVertexNormals：遍历所有三角形，把每个面的法线累加到其
// 三个顶点上再归一化 → 共享顶点处法线是相邻面法线的平均，
// 因此四面体的棱看起来是"平滑过渡"而非锐利
geo.computeVertexNormals()

// ── 左侧实体网格 ──
const tetra = new THREE.Mesh(
  geo,
  // vertexColors: true 是顶点颜色生效的开关，不开则颜色被忽略；
  // DoubleSide 双面渲染：手写绕序容易出错，双面可避免面被剔除
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5, side: THREE.DoubleSide })
)
tetra.position.x = -1.8 // 放到画面左侧（-X 方向），与线框版错开
scene.add(tetra)

// 上方：线框模式看清楚三角面构成
// WireframeGeometry 会把 geo 的每个三角形拆成 3 条边，
// 以 LineSegments（独立线段对）的方式绘制，展示三角面结构
const wireGeo = new THREE.BufferGeometry()
wireGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3)) // 复用同一份顶点数据
wireGeo.setIndex(indices)
const wire = new THREE.LineSegments(
  new THREE.WireframeGeometry(geo), // 基于已组装的 geo 生成线框几何体
  new THREE.LineBasicMaterial({ color: 0xfbbf24, linewidth: 2 }) // 橙黄色线（linewidth 在多数平台仅支持 1）
)
wire.position.x = 1.8 // 放到画面右侧预览（+X 方向）
scene.add(wire)

// 顶点可视化小球：把 4 个顶点的位置用小球标出来，
// 直观看到"position 数组里的每个三元组 = 空间中的一个点"
for (let i = 0; i < 4; i++) {
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 16, 16), // 半径 0.08 的小球，16×16 段足够圆
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }) // 不受光照的纯色材质，醒目
  )
  // i*3 步进读取 Float32Array 中第 i 个顶点的 x/y/z；
  // x 加 1.8 是把小球平移到右侧预览线框版本的位置上
  dot.position.set(
    positions[i * 3] + 1.8,
    positions[i * 3 + 1],
    positions[i * 3 + 2]
  )
  scene.add(dot)
}

// ── 光照：环境光打底 + 方向光造立体感 ──
scene.add(new THREE.AmbientLight(0xffffff, 0.4)) // 环境光 0.4：保证暗面不至于全黑
const dir = new THREE.DirectionalLight(0xffffff, 1.2) // 主方向光 1.2：强度较高以突出明暗对比
dir.position.set(3, 4, 5) // 从右上前方向照射，是常用的"三点布光"主光方位
scene.add(dir)

// ── 渲染循环：requestAnimationFrame 按屏幕刷新率逐帧回调 ──
let t = 0
function animate() {
  requestAnimationFrame(animate) // 把自己排入下一帧，形成循环
  t += 0.008 // 每帧累加 0.008：约 2 秒转 1 弧度，速度适中
  tetra.rotation.y = t   // 左侧实体：绕 Y 轴匀速旋转
  tetra.rotation.x = t * 0.6 // X 轴稍慢（0.6 倍），让姿态更立体
  wire.rotation.y = t    // 右侧预览线框：与实体同步旋转，便于对照
  wire.rotation.x = t * 0.6
  scene.children.forEach(c => {
    if (c.isMesh && c.geometry.type === 'SphereGeometry' && c.position.x > 0) {
      const idx = scene.children.indexOf(c) - 3
      const ang = t
      const r = 1.8
      // 保持相对位置不动（父级是 scene，手动旋转）
    }
  })
  renderer.render(scene, camera) // 每帧把当前场景状态绘制到画布
}

// ── 自适应尺寸：取窗口短边 - 40 保持正方形画布 ──
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1 // 画布恒为正方形，宽高比固定为 1
  camera.updateProjectionMatrix() // 修改 aspect 后必须重算投影矩阵
}
window.addEventListener('resize', resize)

// 挂载画布并居中，背景色与场景一致形成整体感
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// 4.2 顶点数据解剖：position / normal / uv / index
const VERTEX_ATTRS_CODE = `// ══════════════════════════════════════════════════════════════
// 总览：本示例把内置 SphereGeometry"解剖"开（对应 4.2 节），
// 观察 position / normal / uv / index 四大顶点属性各自的作用。
// 核心知识点：
//   1. 用程序化 Canvas 棋盘格贴图观察 UV 分布与极点畸变；
//   2. 四种显示模式对照：贴图 / 法线着色器 / UV 棋盘格 / 线框；
//   3. 段数（segments）如何决定顶点数据规模（信息面板实时统计）；
//   4. PARAMS / applyParams / onParamChange 参数联动机制。
// ══════════════════════════════════════════════════════════════

// ── 场景 / 相机 / 渲染器 ──
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深空灰背景
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 1.2, 4.2) // 略微俯视（y=1.2），能同时看到球顶与赤道
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 抗锯齿
renderer.setPixelRatio(window.devicePixelRatio) // 适配高分屏

// 用程序化 Canvas 贴图观察 UV：棋盘格 + 编号色块
// 为什么用棋盘格：格子是均匀的空间标尺，UV 疏密/畸变会直接
// 反映为格子的大小与形状变化，比肉眼观察颜色敏感得多
function makeCheckerTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 256 // 256×256 足够清晰，且开销小
  const ctx = cv.getContext('2d')
  const n = 8 // 8×8 = 64 个格子：数量适中，畸变一眼可辨
  const cell = 256 / n // 每格 32px
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // (x+y) 奇偶交替上色，形成经典棋盘格
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e2e8f0' : '#334155'
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  const tex = new THREE.CanvasTexture(cv) // 把 canvas 包装成纹理
  tex.wrapS = THREE.RepeatWrapping // 水平方向平铺：UV 超出 0~1 时重复而非钳制
  tex.wrapT = THREE.RepeatWrapping // 垂直方向同理
  return tex
}
const checker = makeCheckerTexture()

// 参数支持：切换显示的顶点属性模式
// mode: 0=正常贴图, 1=看法线着色, 2=看 UV 网格密度, 3=线框解剖
let mode = 0
let seg = 16 // 段数：决定球面细分程度，直接影响顶点数量

// ── 四种材质对应四种"解剖视角" ──
const mat = new THREE.MeshStandardMaterial({ map: checker, roughness: 0.6, metalness: 0.1 }) // 受光贴图：正常视角
const normalMat = new THREE.MeshNormalMaterial() // 法线着色器：法线 → 颜色彩虹渐变
const uvMat = new THREE.MeshBasicMaterial({ map: checker, wireframe: false }) // 不受光纯贴图：单独观察 UV
const wireMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true }) // 线框：直接看到三角面构成

// 球体：宽段 seg × 高段 seg/2（球是回转体，高方向只需一半段数）
let sphere = new THREE.Mesh(new THREE.SphereGeometry(1.1, seg, Math.max(4, Math.floor(seg / 2))), mat)
scene.add(sphere)

// 地面网格帮助观察空间关系
const grid = new THREE.GridHelper(8, 16, 0x1e293b, 0x1e293b) // 8 单位见方、16×16 格，颜色低调不抢焦点
grid.position.y = -1.6 // 放在球下方，提供空间参照
scene.add(grid)

// ── 光照：环境光 + 方向光 ──
scene.add(new THREE.AmbientLight(0xffffff, 0.5)) // 环境光打底
const dir = new THREE.DirectionalLight(0xffffff, 1.1) // 主方向光
dir.position.set(3, 4, 5) // 右上前方照射
scene.add(dir)

// ── 参数联动机制 ──
// 机制说明：宿主环境会把 UI 滑块值写进全局 PARAMS 对象，并调用
// onParamChange 注册的回调。applyParams 每次读取最新 PARAMS，
// 差量更新场景（只重建变化的部分），避免不必要的开销
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    mode = Math.round(PARAMS.mode ?? 0) // 读取显示模式（?? 0 表示缺省用 0）
    const newSeg = Math.round(PARAMS.segments ?? 16) // 读取段数
    if (newSeg !== seg) {
      seg = newSeg
      // 重建几何体：段数决定了顶点数据的规模
      // 先 dispose 释放旧几何体的 GPU 显存，防止泄漏
      sphere.geometry.dispose()
      // 高段取 seg/2（下限 4）：回转体高度方向无需与经线同密度
      sphere.geometry = new THREE.SphereGeometry(1.1, seg, Math.max(4, Math.floor(seg / 2)))
    }
    // 根据 mode 切换材质，四种视角对照观察同一份顶点数据
    sphere.material =
      mode === 0 ? mat :
      mode === 1 ? normalMat :
      mode === 2 ? uvMat :
      wireMat
  }
}
applyParams() // 首次执行，同步初始参数
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册：参数变化时自动回调

// 在页面上打印当前几何体的顶点统计，直观看到数据规模
const info = document.createElement('div')
// 固定在左上角的半透明等宽字面板，pointer-events:none 不挡交互
info.style.cssText = 'position:fixed;top:8px;left:8px;color:#94a3b8;font:12px/1.6 monospace;background:rgba(11,15,26,.7);padding:6px 10px;border:1px solid #1e293b;border-radius:4px;pointer-events:none'
document.body.appendChild(info)

// 统计面板：读取 BufferGeometry 的 attribute / index 元数据
// 印证两个规律：① position/normal/uv 的 count 恒相等（行对齐）；
// ② index.count 一定是 3 的倍数（每三角形 3 个索引）
function updateInfo() {
  const g = sphere.geometry
  const pos = g.getAttribute('position') // 顶点位置属性
  const idx = g.getIndex() // 索引（可能为 null = 非索引绘制）
  info.innerHTML =
    'position: ' + pos.count + ' 顶点 × 3 float = ' + pos.count * 3 + ' 个数<br>' +
    'normal: ' + (g.getAttribute('normal') ? g.getAttribute('normal').count : 0) + ' 顶点<br>' +
    'uv: ' + (g.getAttribute('uv') ? g.getAttribute('uv').count : 0) + ' 顶点 × 2 float<br>' +
    'index: ' + (idx ? idx.count + ' 个索引' : '无（非索引绘制）') + '<br>' +
    '三角形数: ' + (idx ? idx.count / 3 : pos.count / 3) // 索引数 ÷ 3
}
updateInfo()

// ── 渲染循环 ──
let t = 0
function animate() {
  requestAnimationFrame(animate) // 下一帧继续调用自身
  t += 0.006 // 缓慢自转，方便从各角度观察表面
  sphere.rotation.y = t
  renderer.render(scene, camera)
}

// ── 自适应尺寸：窗口短边 - 40，保持正方形画布 ──
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 改 aspect 后重算投影矩阵
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// 4.3 UV 坐标与贴图映射
const UV_MAPPING_CODE = `// ══════════════════════════════════════════════════════════════
// 总览：本示例演示 UV 坐标与贴图映射（对应 4.3 节）。
// 核心知识点：
//   1. UV 是逐顶点属性：u 沿图水平（0→1 左到右），v 垂直（0 下→1 上）；
//   2. 四色测试图 + 四角 UV 标注：排查贴图方向的标准手法；
//   3. texture.repeat 平铺（配合 RepeatWrapping）与 offset 偏移；
//   4. 不同几何体（盒/球/环/柱）内置的 UV 展开策略差异。
// 可调参数：shape 形体 / repeat 平铺次数 / uOffset UV 横向偏移。
// ══════════════════════════════════════════════════════════════

// ── 场景 / 相机 / 渲染器 ──
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深空灰背景
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(0, 0.6, 4) // 轻微俯视，距物体 4 单位
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 制作一张带标注的 UV 测试图：四角四色 + 网格 + 文字
// 为什么这样设计：四角颜色与 UV 角点一一对应，一旦某个面
// 的红色出现在"右下"，立即判定该面 UV 上下翻转
function makeUVTestTexture() {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 512 // 512²：保证角落文字清晰可读
  const ctx = cv.getContext('2d')
  // 四角四色，用于判断 UV 方向
  const g1 = ctx.createLinearGradient(0, 0, 512, 512)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 512, 512) // 先铺深色底
  // 注意：canvas 的 y 轴向下，而 UV 的 v 轴向上——
  // Three.js 默认 flipY=true 会翻转图片，所以 canvas "上" = UV v=1
  ctx.fillStyle = '#ef4444'; ctx.fillRect(0, 0, 256, 256)       // 左上 → UV(0,1)
  ctx.fillStyle = '#22d3ee'; ctx.fillRect(256, 0, 256, 256)     // 右上 → UV(1,1)
  ctx.fillStyle = '#fbbf24'; ctx.fillRect(0, 256, 256, 256)     // 左下 → UV(0,0)
  ctx.fillStyle = '#4ade80'; ctx.fillRect(256, 256, 256, 256)   // 右下 → UV(1,0)
  // 网格线：8 等分（每 64px 一条），用于观察 repeat 平铺份数
  ctx.strokeStyle = 'rgba(255,255,255,.35)'
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, 512); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(512, i * 64); ctx.stroke()
  }
  // 角落标注：直接把 UV 坐标写在对应角上，肉眼即可对照
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 28px monospace'
  ctx.fillText('UV(0,1)', 16, 40)
  ctx.fillText('UV(1,1)', 380, 40)
  ctx.fillText('UV(0,0)', 16, 500)
  ctx.fillText('UV(1,0)', 380, 500)
  const tex = new THREE.CanvasTexture(cv) // canvas → 纹理
  return tex
}
const uvTex = makeUVTestTexture()

// 平铺控制：repeat > 1 时 Wrap 模式接管
let repeat = 1 // 平铺次数（uv 乘以 repeat 再采样）
let rotU = 0 // UV 横向偏移量
let shape = 0 // 当前形体编号（0 盒 / 1 球 / 2 环 / 3 柱）

const mat = new THREE.MeshStandardMaterial({ map: uvTex, roughness: 0.55, metalness: 0.05 }) // 受光贴图材质

// 工厂函数：按 shape 生成不同几何体，切换时可对比 UV 策略
function makeGeometry() {
  if (shape === 0) return new THREE.BoxGeometry(1.6, 1.6, 1.6) // 盒：六面各自独立 0~1
  if (shape === 1) return new THREE.SphereGeometry(1.1, 48, 32) // 球：经纬展开，48×32 段足够光滑
  if (shape === 2) return new THREE.TorusGeometry(0.95, 0.4, 32, 48) // 环：主半径 0.95 + 管半径 0.4
  return new THREE.CylinderGeometry(0.9, 0.9, 1.7, 48, 1) // 柱：侧面卷纸展开 + 圆形顶底
}
let mesh = new THREE.Mesh(makeGeometry(), mat)
scene.add(mesh)

// 半透明小面板：展示当前 repeat 值
const info = document.createElement('div')
// 固定左上角、不挡交互（pointer-events:none）
info.style.cssText = 'position:fixed;top:8px;left:8px;color:#94a3b8;font:12px/1.6 monospace;background:rgba(11,15,26,.7);padding:6px 10px;border:1px solid #1e293b;border-radius:4px;pointer-events:none'
document.body.appendChild(info)

// ── 参数联动：宿主 UI 把滑块值写入全局 PARAMS 并触发回调 ──
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const newRepeat = PARAMS.repeat ?? 1 // 平铺次数
    const newShape = Math.round(PARAMS.shape ?? 0) // 形体编号
    rotU = PARAMS.uOffset ?? 0 // UV 横向偏移
    // 用容差 1e-4 判断变化：repeat 是浮点滑块，避免精度抖动反复更新
    if (Math.abs(newRepeat - repeat) > 1e-4) {
      repeat = newRepeat
      uvTex.repeat.set(repeat, repeat) // uv × repeat 后采样 → 图平铺 repeat×repeat 份
      uvTex.needsUpdate = true // 纹理参数变更后通知 GPU 重新上传
    }
    if (newShape !== shape) {
      shape = newShape
      mesh.geometry.dispose() // 释放旧几何体显存
      mesh.geometry = makeGeometry() // 换新几何体（uv 属性随之替换）
    }
    uvTex.offset.set(rotU, 0) // UV 整体横向平移 rotU（0~1 一整张图的距离）
    // 信息面板实时显示当前纹理变换状态
    info.innerHTML = 'texture.repeat = (' + repeat.toFixed(1) + ', ' + repeat.toFixed(1) + ')<br>' +
      'texture.offset.x = ' + rotU.toFixed(2) + '<br>' +
      'wrapS/wrapT = RepeatWrapping'
  }
}
applyParams() // 首次同步参数
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数变化回调

// ── 光照 ──
scene.add(new THREE.AmbientLight(0xffffff, 0.5)) // 环境光打底
const dir = new THREE.DirectionalLight(0xffffff, 1.1) // 主方向光
dir.position.set(3, 4, 5) // 右上前方向
scene.add(dir)

// ── 渲染循环 ──
let t = 0
function animate() {
  requestAnimationFrame(animate) // 逐帧回调形成循环
  t += 0.006 // 缓慢自转展示各面
  mesh.rotation.y = t
  mesh.rotation.x = Math.sin(t * 0.6) * 0.25 // X 轴小幅摆动（±0.25 rad），露出顶/底面
  renderer.render(scene, camera)
}

// ── 自适应尺寸：窗口短边 - 40 的正方形画布 ──
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 更新投影矩阵
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// 4.4 手写自定义 BufferGeometry
const CUSTOM_GEOMETRY_CODE = `// ══════════════════════════════════════════════════════════════
// 总览：本示例从零手写一个带锐利棱边的三棱柱（对应 4.4 节），
// position / normal / uv / index 四大属性全部手工填写。
// 核心知识点：
//   1. 顶点拆分：锐利棱边必须拆顶点（每棱 2 个顶点、法线各朝一侧）；
//   2. pushVert「顶点表 + 编号」组织法：自定义几何体的通用骨架；
//   3. 索引绕序规则：从法线正方向看必须逆时针，否则被背面剔除；
//   4. 手写法线 vs flatShading 平面着色的对照实验；
//   5. 棋盘格贴图验证 UV 展开是否正确。
// ══════════════════════════════════════════════════════════════

// ── 场景 / 相机 / 渲染器 ──
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深空灰背景
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
camera.position.set(2.6, 2.2, 4.4) // 斜上方视角：能同时看到顶面与多个侧面
camera.lookAt(0, 0, 0) // 相机注视原点（三棱柱中心）
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ── 第 1 步：设计顶点表 ──────────────────────────────
// 三棱柱：2 个三角形底/顶面 + 3 个矩形侧面（每个矩形 = 2 个三角形）
// 关键点：要得到「锐利棱边」的光照，棱上的顶点必须拆分（每条棱 2 个顶点，法线各朝一侧）
const H = 1.4   // 半高：棱柱总高 2×1.4=2.8，比例适中便于观察
const R = 1.0   // 底面外接圆半径：顶点放在圆周上，改一处即可整体缩放底面
// 三角形三个角（顶面 / 底面各 3 个顶点）
const angle0 = Math.PI / 2 // 起始角 90°：让一个角正对 +X 方向，姿态端正
const tri = [0, 1, 2].map(i => {
  // 均分圆周：i × 2π/3 = 120°间隔，得到等边三角形的三个角
  const a = angle0 + (i * 2 * Math.PI) / 3
  return [Math.cos(a) * R, Math.sin(a) * R] // 返回 [x, z] 平面坐标
})

// 四条平行数组：分别收集顶点位置 / 法线 / UV / 索引
const positions = []
const normals = []
const uvs = []
const indices = []

// pushVert 辅助函数：一次压入一个顶点的三组属性，返回顶点编号。
// 「顶点表 + 编号」的写法让索引自动递增，避免手工数编号出错
function pushVert(px, py, pz, nx, ny, nz, u, v) {
  positions.push(px, py, pz)
  normals.push(nx, ny, nz)
  uvs.push(u, v)
  return positions.length / 3 - 1 // 已压入的顶点数 - 1 = 当前编号
}

// ── 第 2 步：顶面（法线朝 +Y）── UV 用整张图
// 法线统一 (0,1,0)；UV：角 0 放在图上方中间 (0.5,1)，角 1/2 在底边两端
const topIdx = []
for (let i = 0; i < 3; i++) topIdx.push(pushVert(tri[i][0], H, tri[i][1], 0, 1, 0, i === 0 ? 0.5 : i === 1 ? 0 : 1, i === 0 ? 1 : 0))
// ── 第 3 步：底面（法线朝 -Y）── 注意绕序反转
// 与顶面 v 翻转（角 0 在 (0.5,0)），法线朝 -Y
const botIdx = []
for (let i = 0; i < 3; i++) botIdx.push(pushVert(tri[i][0], -H, tri[i][1], 0, -1, 0, i === 0 ? 0.5 : i === 1 ? 0 : 1, i === 0 ? 0 : 1))

// 顶/底面索引（逆时针从法线方向看）
// 顶面绕序 (0,2,1)：从 +Y 往下看逆时针；底面 (0,1,2)：从 -Y 往上看逆时针
// —— 两个面法线相反，所以顶点顺序必须"反过来"才能都朝外
indices.push(topIdx[0], topIdx[2], topIdx[1])
indices.push(botIdx[0], botIdx[1], botIdx[2])

// ── 第 4 步：三个侧面，每个面独立顶点（法线 = 面法线）──
// 这就是「顶点拆分」：侧面不复用顶/底面的顶点，棱上每个角
// 都存在两份顶点，分别持有本侧面的法线 → 棱边光照锐利
for (let i = 0; i < 3; i++) {
  const j = (i + 1) % 3 // 下一个角的编号（%3 实现循环回到角 0）
  const ax = tri[i][0], az = tri[i][1] // 当前角坐标
  const bx = tri[j][0], bz = tri[j][1] // 下一角坐标
  // 面法线：边向量 × 上方向
  // 二维叉积技巧：边向量 (ex,ez) 与 +Y 叉积的结果是 (ez, -ex)，
  // 归一化后即得垂直于边、朝向外侧的水平法线
  const ex = bx - ax, ez = bz - az
  let nx = ez, nz = -ex
  const len = Math.hypot(nx, nz) // 求长度用于归一化
  nx /= len; nz /= len // 归一化为单位向量（光照计算要求）

  // 该侧面的 4 个独立顶点：按「上左→上右→下右→下左」排列，
  // UV 依次 (0,1)(1,1)(1,0)(0,0) → 整张贴图恰好铺满这个面不重复
  const a0 = pushVert(ax, H, az, nx, 0, nz, 0, 1)
  const a1 = pushVert(bx, H, bz, nx, 0, nz, 1, 1)
  const a2 = pushVert(bx, -H, bz, nx, 0, nz, 1, 0)
  const a3 = pushVert(ax, -H, az, nx, 0, nz, 0, 0)
  // 两个三角形（逆时针，从外侧看）
  // 对角线切法：a0-a2 连线把矩形分成两半，绕序保证从外面看逆时针
  indices.push(a0, a2, a1)
  indices.push(a0, a3, a2)
}

// ── 第 5 步：组装 BufferGeometry ─────────────────────
const geo = new THREE.BufferGeometry()
// 三次 setAttribute + setIndex：普通数组转 Float32Array 后挂载；
// 注意这里【不调用 computeVertexNormals()】——我们精心设计的
// 锐利法线会被自动计算的"平均法线"抹平，棱会变圆
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3)) // itemSize=3：每 3 个数一个顶点
geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3))
geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)) // itemSize=2：每 2 个数一个 UV
geo.setIndex(indices) // 索引绘制：顶点被多个三角形复用

// 棋盘格贴图验证 UV 展开是否合理
// 若某面 uv 写错（超范围/重复），格子数量与形状立刻异常
function makeChecker() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128 // 128² 小图足够，性能开销可忽略
  const ctx = cv.getContext('2d')
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    // 4×4 = 16 格：格数少而清晰，方便逐面数格子验证
    ctx.fillStyle = (x + y) % 2 === 0 ? '#e2e8f0' : '#475569'
    ctx.fillRect(x * 32, y * 32, 32, 32)
  }
  return new THREE.CanvasTexture(cv)
}

// 两套材质做对照实验：平滑着色（用手写法线）vs 平面着色（GPU 算面法线）
let flatShade = 0 // 0 = 平滑着色（默认），1 = flatShading
const matSmooth = new THREE.MeshStandardMaterial({ map: makeChecker(), roughness: 0.5, metalness: 0.15 })
// flatShading: true：让 GPU 忽略顶点法线，用三角形面法线着色
const matFlat = new THREE.MeshStandardMaterial({ map: makeChecker(), roughness: 0.5, metalness: 0.15, flatShading: true })
const prism = new THREE.Mesh(geo, matSmooth)
scene.add(prism)

// 顶点小球 + 索引线框，看清楚顶点拆分
// 黄色小球逐个标出所有顶点位置——数一数：6（顶底）+ 12（侧面）
// = 18 个顶点，远多于理论最少的 6 个，正是"拆分"的证据
const vertGroup = new THREE.Group() // 用 Group 打包，便于整体旋转/显隐
for (let i = 0; i < positions.length / 3; i++) {
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 8), // 半径 0.05 小球，8 段即可（小到看不出棱）
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  )
  dot.position.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]) // i*3 步进读顶点坐标
  vertGroup.add(dot)
}
scene.add(vertGroup)
// 线框：半透明青色，展示三角形划分而不遮挡棋盘格
const wire = new THREE.LineSegments(
  new THREE.WireframeGeometry(geo),
  new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 })
)
scene.add(wire)

// ── 参数联动：读取宿主 UI 写入的 PARAMS ──
let showVerts = 1 // 是否显示顶点小球与线框（调试用）
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    flatShade = Math.round(PARAMS.isFlatShading ?? false) // 着色模式
    showVerts = Math.round(PARAMS.isVerticesVisible ?? true) // 调试可视化开关
    prism.material = flatShade === 1 ? matFlat : matSmooth // 切换着色材质
    vertGroup.visible = showVerts === 1 // 顶点小球显隐
    wire.visible = showVerts === 1 // 线框显隐
  }
}
applyParams() // 首次同步
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ── 光照 ──
scene.add(new THREE.AmbientLight(0xffffff, 0.45)) // 环境光
const dir = new THREE.DirectionalLight(0xffffff, 1.2) // 主方向光：强度较高以突出棱边明暗
dir.position.set(3, 4, 5)
scene.add(dir)

// ── 渲染循环：三个对象同步旋转，保持空间对齐 ──
let t = 0
function animate() {
  requestAnimationFrame(animate) // 逐帧回调
  t += 0.007 // 自转角速度
  prism.rotation.y = t
  wire.rotation.y = t // 线框与本体同轴旋转才能持续重叠
  vertGroup.rotation.y = t // 顶点小球组同理
  renderer.render(scene, camera)
}

// ── 自适应尺寸：窗口短边 - 40 的正方形画布 ──
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// 4.5 参数曲线与 Lathe / Extrude / Tube 几何体
const PARAM_CURVES_CODE = `// ══════════════════════════════════════════════════════════════
// 总览：本示例演示三个参数化造型几何体（对应 4.5 节）：
//   1. LatheGeometry —— 给二维轮廓，绕 Y 轴旋转成型（花瓶）；
//   2. TubeGeometry  —— 沿 CatmullRomCurve3 曲线放管（三叶结）；
//   3. ExtrudeGeometry —— 二维 Shape 沿 Z 轴挤出（五角星）。
// 核心知识点：曲线参数化求值（getPoint/getPoints）、轮廓点 →
// 回转体的映射、管道的 tubularSegments/radialSegments、
// 挤出的 depth 与 bevel 倒角族参数。
// 可调参数：spin 旋转速度 / scale 整体缩放。
// ══════════════════════════════════════════════════════════════

// ── 场景 / 相机 / 渲染器 ──
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深空灰背景
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100)
camera.position.set(0, 1.2, 6) // 三个物体横向排开，z=6 才能全部纳入视野
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const orange = 0xf59e0b // 主题橙：花瓶
const cyan = 0x38bdf8 // 辅助青：管道

// ── 曲线可视化：把 CatmullRomCurve3 的采样点画成细线 ──
// setFromPoints：把点数组直接转成 position 属性，画折线最省事
function makeCurveLine(points, color) {
  const g = new THREE.BufferGeometry().setFromPoints(points)
  return new THREE.Line(g, new THREE.LineBasicMaterial({ color }))
}

// ── 形体 1：LatheGeometry —— 旋转成型（花瓶）──
// 轮廓点：Vector2 数组（x=半径，y=高度），要求从下到上排列
const profile = []
for (let i = 0; i <= 12; i++) {
  const t = i / 12 // 归一化参数 t ∈ [0,1]，13 个点（含两端）
  // 花瓶轮廓：半径随高度变化（正弦调制 + 底部收紧）
  // sin(πt) 是主鼓包（腹部），sin(3πt) 叠加三次起伏做瓶颈修饰
  const r = 0.45 + 0.55 * Math.sin(t * Math.PI) + 0.25 * Math.sin(t * Math.PI * 3)
  // Math.max(0.12, ...) 防止半径过小甚至为负（负半径会翻转法线）
  // y 范围 t*2.4-1.2 ∈ [-1.2, 1.2]：花瓶总高 2.4，居中于原点
  profile.push(new THREE.Vector2(Math.max(0.12, r * 0.9), t * 2.4 - 1.2))
}
// 48 个环向段：旋转一周分 48 步采样，足够圆滑
const lathe = new THREE.Mesh(
  new THREE.LatheGeometry(profile, 48),
  // DoubleSide：轮廓法线方向难保证时双面渲染兜底（如瓶口内壁）
  new THREE.MeshStandardMaterial({ color: orange, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide })
)
lathe.position.x = -2.4 // 放画面左侧
scene.add(lathe)
// 轮廓线可视化：把二维轮廓抬到 z=1.35（花瓶表面之外），
// 展示"旋转前的原型曲线"——想象它绕中轴转一圈就是花瓶
const profileLine = makeCurveLine(
  profile.map(p => new THREE.Vector3(p.x, p.y, 0)), // Vector2 → Vector3
  0x94a3b8 // 中性灰，低调不抢主体
)
profileLine.position.x = -2.4
profileLine.position.z = 1.35
scene.add(profileLine)

// ── 形体 2：TubeGeometry —— 沿曲线的管道（三叶结）──
// CatmullRomCurve3：穿过所有控制点的平滑样条曲线，
// 第二个参数 true 表示首尾闭合（闭合曲线）
const tubeCurve = new THREE.CatmullRomCurve3(
  Array.from({ length: 200 }, (_, i) => {
    const t = (i / 200) * Math.PI * 2 // t ∈ [0, 2π)，均匀采样 200 点
    // 三叶结参数方程
    const r = 1.0 + 0.35 * Math.cos(3 * t) // cos(3t)：三个"瓣"，起伏幅度 0.35
    return new THREE.Vector3(
      r * Math.cos(t),
      0.35 * Math.sin(3 * t),
      r * Math.sin(t)
    )
  }),
  true
)
const tube = new THREE.Mesh(
  // 参数：曲线 / 沿曲线 200 段（够顺滑）/ 管半径 0.09 / 截面 12 边（近圆）/ 闭合
  new THREE.TubeGeometry(tubeCurve, 200, 0.09, 12, true),
  new THREE.MeshStandardMaterial({ color: cyan, roughness: 0.3, metalness: 0.4 })
)
tube.position.x = 2.4 // 放画面右侧预览
scene.add(tube)
// 中心曲线可视化：管子的"骨架"，管就是它的加粗版本
const centerLine = makeCurveLine(tubeCurve.getPoints(200), 0xe2e8f0) // getPoints(200)：采样 200 个点连折线
centerLine.position.x = 2.4
scene.add(centerLine)

// ── 形体 3：ExtrudeGeometry —— 二维轮廓挤出（星形）──
// Shape：平面多边形轮廓，moveTo/lineTo 勾勒路径
const star = new THREE.Shape()
const spikes = 5 // 五角星：5 个尖角
for (let i = 0; i < spikes * 2; i++) {
  // 外/内半径交替（0.9/0.38）：奇偶顶点构成锯齿轮廓
  const r = i % 2 === 0 ? 0.9 : 0.38
  // 起始角 -π/2：让第一个尖角朝正上方，姿态端正
  const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2
  const x = Math.cos(a) * r
  const y = Math.sin(a) * r
  if (i === 0) star.moveTo(x, y) // 第一点用 moveTo 落笔
  else star.lineTo(x, y) // 其余用 lineTo 连线
}
star.closePath() // 闭合路径：不闭合会被判定为空形状
const extrude = new THREE.Mesh(
  new THREE.ExtrudeGeometry(star, {
    depth: 0.5,          // 挤出厚度：沿 +Z 从 0 拉到 0.5
    bevelEnabled: true,  // 倒角，让边缘不生硬
    bevelThickness: 0.08, // 倒角沿深度方向的厚度
    bevelSize: 0.06,     // 倒角在轮廓平面上的外扩量
    bevelSegments: 3,    // 倒角细分段数：3 段已有明显高光层次
  }),
  new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.45, metalness: 0.2 })
)
scene.add(extrude) // 居中，无平移

// ── 参数联动：spin 控制转速、scale 控制整体缩放 ──
let spin = 1
let scaleAll = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    spin = PARAMS.spin ?? 1 // 旋转速度倍率
    scaleAll = PARAMS.scale ?? 1 // 整体缩放倍率
    // 五个对象同步缩放（含两条可视化曲线），保持空间关系一致
    lathe.scale.setScalar(scaleAll)
    tube.scale.setScalar(scaleAll)
    extrude.scale.setScalar(scaleAll)
    profileLine.scale.setScalar(scaleAll)
    centerLine.scale.setScalar(scaleAll)
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数变化回调

// ── 光照：主光 + 冷色补光，突出金属质感与倒角高光 ──
scene.add(new THREE.AmbientLight(0xffffff, 0.45)) // 环境光打底
const dir = new THREE.DirectionalLight(0xffffff, 1.2) // 主光：暖白，右上前
dir.position.set(3, 5, 4)
scene.add(dir)
const fill = new THREE.DirectionalLight(0x88aaff, 0.4) // 补光：冷蓝色，从主光对侧照亮暗部
fill.position.set(-4, 2, -3)
scene.add(fill)

// ── 渲染循环 ──
let t = 0
function animate() {
  requestAnimationFrame(animate) // 逐帧回调
  t += 0.008 * spin // 基础角速度 0.008 × spin 倍率：滑块实时改变转速
  lathe.rotation.y = t // 花瓶匀速自转（回转体，旋转展示轮廓）
  tube.rotation.y = t * 0.8 // 管道稍慢，节奏错开
  extrude.rotation.y = -t // 星形反向旋转
  extrude.rotation.x = Math.sin(t * 0.5) * 0.3 // 星形 X 轴摆动 ±0.3 rad，露出挤出的厚度与倒角
  profileLine.rotation.y = t // 轮廓线与花瓶同步转，保持对照关系
  renderer.render(scene, camera)
}

// ── 自适应尺寸：窗口短边 - 40 的正方形画布 ──
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

export const ch04: IChapter = {
  id: 'ch04',
  title: '第四章：几何体深入',
  description: 'BufferGeometry 原理与自定义几何体',
  icon: 'Shapes',
  sections: [
    {
      id: 'ch04-sec01',
      title: '4.1 BufferGeometry 底层原理',
      chapterId: 'ch04',
      content: `## 什么是 BufferGeometry？

\`BufferGeometry\` 是 Three.js 中所有几何体的底层表示。它用**类型化数组（TypedArray）** 存储顶点数据，直接上传到 GPU 显存，效率极高。

想要真正理解它，先建立一个直觉：**GPU 不认识"立方体""球"这些概念，它只认识数字流**。Three.js 里所有的 \`BoxGeometry\`、\`SphereGeometry\`，最终都会被转换成一堆 \`Float32Array\`，然后交给渲染管线逐顶点、逐三角形地处理。BufferGeometry 就是这堆数字流的"容器 + 说明书"——容器是数组，说明书是"每几个数表示一个顶点、每个属性有几个分量"。

### 从一个朴素的问题开始

假设你是 GPU，收到这样一串数字：

\`\`\`text
0, 1, 0,  -1, -0.5, 0.7,  1, -0.5, 0.7,  0, -0.5, -1
\`\`\`text

你能画出什么？什么都画不出来——因为你不知道怎么"断句"。BufferGeometry 的 **Attribute** 机制就是断句规则：

- \`new THREE.BufferAttribute(array, 3)\` 表示"每 3 个数描述一个顶点"
- 于是上面 12 个数被断句为 4 个顶点，每顶点一个 (x, y, z)

### 核心概念：Attribute

每个 Attribute 代表一种顶点属性，存储在一个 \`Float32Array\` 中：

- **position** —— 顶点位置 (x, y, z)，每 3 个数一个顶点，决定"形状长什么样"
- **normal** —— 顶点法线 (nx, ny, nz)，用于光照计算，决定"表面朝哪、亮不亮"
- **uv** —— 贴图坐标 (u, v)，每 2 个数一个顶点，决定"图片贴在哪个位置"
- **color** —— 顶点颜色 (r, g, b)，可做顶点级渐变

这些属性在 GPU 内部是**并行的独立缓冲区**。想象一张表格，每一行是一个顶点，每一列是一种属性：

\`\`\`text
顶点编号 | position(x,y,z) | normal(nx,ny,nz) | uv(u,v) | color(r,g,b)
   0     |  0.0, 1.0, 0.0  |   ...            |  ...    |  1.0, 0.3, 0.3
   1     | -1.0,-0.5, 0.7  |   ...            |  ...    |  0.3, 1.0, 0.3
   2     |  1.0,-0.5, 0.7  |   ...            |  ...    |  0.3, 0.3, 1.0
   3     |  0.0,-0.5,-1.0  |   ...            |  ...    |  1.0, 1.0, 0.3
\`\`\`text

顶点着色器处理第 N 个顶点时，会自动从每个缓冲区的第 N 个"槽位"取数据——这就是着色器里 \`attribute vec3 position\` 能直接可用的原因。

### 索引（Index）

如果用索引绘制，同一个顶点可以被多个三角形复用：

- 无索引：6 个顶点 → 2 个三角形（每个三角形 3 个顶点）
- 有索引：4 个顶点 + 6 个索引 → 2 个三角形（共享顶点）

\`\`\`text
非索引方式:  [v0, v1, v2,  v0, v2, v3]     ← v0、v2 数据重复存储
索引方式:    顶点 [v0, v1, v2, v3]
             索引 [ 0,  1,  2,   0,  2,  3] ← 只存编号，复用数据
\`\`\`text

索引的好处：**节省显存 + 顶点着色器调用次数减少**（缓存命中率高）。球体、圆环这类高度共享的几何体，索引化能省下大量显存。注意索引数组一般用 \`Uint16Array\`（顶点数 < 65536）或 \`Uint32Array\`，Three.js 的 \`setIndex()\` 会自动选择合适的类型。

下面这个迷你演示把「非索引 vs 索引」两种方式各画一个四边形面——渲染结果一模一样，但信息面板里的顶点数据规模差了近一半，眼见为实：

\`\`\`demo
ch04-demo-index-reuse
\`\`\`

### setAttribute：现代 API 的正确姿势

Three.js r125 之后移除了老的 \`Geometry\` 类，现在唯一的方式是：

\`\`\`js
const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
geo.setIndex(indices)
geo.computeVertexNormals()
\`\`\`text

- \`setAttribute(name, attribute)\` 把属性挂到几何体上，名字必须与着色器里的 attribute 名对应
- 老教程里的 \`Geometry()\`、\`addAttribute()\`、\`vertices.push()\` 全部废弃，见到就要换掉

### computeVertexNormals 的作用

法线决定光照。手写顶点时通常懒得自己算法线，调用 \`geo.computeVertexNormals()\` 即可：Three.js 会遍历所有三角形，累加每个面的法线到它的三个顶点上再归一化——所以**共享顶点处的法线是相邻面法线的平均**，棱边看起来是"光滑过渡"的。如果你想要锐利的棱（比如立方体的边），就必须把棱上的顶点拆成两份、各算各的法线——这正是内置 \`BoxGeometry\` 有 24 个顶点（每面 4 个，不共享）的原因。

### 上方示例讲解

右侧预览是一个手动构建的彩色四面体（4 个顶点 + 4 个面）：

1. **positions**：四个顶点坐标，一个在顶端，三个构成底部三角
2. **indices**：4 个面 × 3 个索引 = 12 个索引，注意底面 \`(1, 3, 2)\` 的绕序——从外面看必须是逆时针（正面），否则会被背面剔除
3. **colors**：四个顶点分别红绿蓝黄，配合 \`vertexColors: true\`，片元颜色会在顶点间**插值**，形成渐变——这是理解"光栅化插值"最直观的实验
4. 左侧是实体渲染，右侧预览是 \`WireframeGeometry\` 线框 + 黄色顶点小球，4 个小球对应 position 数组里的 4 个顶点

下面这个演示专门复现「三角形消失」的坑：两个相同的四边形面，上方第二个三角形的绕序故意写反——蓝色线框证明数据存在，但正面就是看不见它：

\`\`\`demo
ch04-demo-quad-winding
\`\`\`

### 常见坑与排障

| 症状 | 原因 | 解决 |
|------|------|------|
| 物体一片黑 | 没有法线 / 没开灯 | \`computeVertexNormals()\`，加光源 |
| 三角形"消失" | 绕序顺时针，被背面剔除 | 调整索引顺序，或临时用 \`side: THREE.DoubleSide\` 排查 |
| 报 BufferAttribute 错误 | itemSize 与数据不匹配 | 检查数组长度 = 顶点数 × itemSize |
| 只渲染出部分三角形 | 索引越界 | 索引值必须 < 顶点总数 |
| 顶点颜色不生效 | 材质没开开关 | 材质设 \`vertexColors: true\` |

> 💡 **小贴士**：\`geo.attributes.position.count\` 能随时查看顶点数，\`geo.index.count / 3\` 是三角形数。调试几何体时先打印这两个数，能快速判断数据规模对不对。

> 🔬 **实验**：试着修改 \`positions\` 数组中的顶点坐标，看看四面体形状怎么变；把某个索引三角形的顺序倒过来（如 \`0,2,1\`），观察哪个面消失了。理解「顶点位置决定形状、索引决定连接、绕序决定正反」这三句话。`,
      demoCode: BUFFER_GEOMETRY_CODE,
      difficulty: 3,
      estimatedMinutes: 25,
    },
    {
      id: 'ch04-sec02',
      title: '4.2 顶点数据解剖：position / normal / uv / index',
      chapterId: 'ch04',
      content: `## 把几何体放到解剖台上

上一节我们从零手写了顶点数据；这一节反过来——**把 Three.js 内置几何体"解剖"开**，看看官方是怎么组织 position、normal、uv、index 这四大属性的。理解了它，你就能解释很多"奇怪"的现象：为什么球是光滑的而立方体棱角分明？为什么贴图在球两极会挤成一团？

### 一个顶点到底长什么样

在 GPU 眼里，几何体就是若干条**平行的属性流**。以 3 个顶点为例：

\`\`\`text
position 流:  [x0,y0,z0, x1,y1,z1, x2,y2,z2]   ← itemSize=3
normal 流:    [nx0,ny0,nz0, nx1,ny1,nz1, ...]   ← itemSize=3
uv 流:        [u0,v0, u1,v1, u2,v2, ...]        ← itemSize=2
index 流:     [0,1,2, 1,2,3, ...]               ← 每 3 个一组构成三角形
\`\`\`text

顶点着色器每次处理一个顶点，会从各流的同一"行"取数。这就是为什么**所有属性流的顶点数必须一致**——position 有 100 个顶点，normal、uv 也必须各 100 个。

### 四大属性各自的职责

| 属性 | itemSize | 缺失后果 | 谁消费它 |
|------|----------|----------|----------|
| position | 3 | 无法渲染（黑屏或报错） | 顶点着色器（投影变换）|
| normal | 3 | 光照全黑（受光材质） | 顶点着色器（光照方向计算）|
| uv | 2 | 贴图不显示或报错 | 片元着色器（纹理采样）|
| index | 1 | 非索引绘制，顶点数据膨胀 | GPU 图元装配阶段 |

### 观察顶点数的规律

打开主演示，信息面板实时显示当前几何体的统计数据。试试**调整"段数"滑块**：

- \`SphereGeometry(1.1, 16, 8)\` → 段数越多，顶点越多、面越多、越光滑
- 索引数永远是 3 的倍数（每个三角形 3 个索引）
- position 顶点数 = uv 顶点数 = normal 顶点数（内置几何体保证了一致性）

一个有趣的对照：**球和立方体的"光滑度差异不来自面数，而来自法线组织方式**。球体共享顶点、法线平滑插值，所以低面数看起来也圆润；立方体每个面独立顶点、法线各朝其面，所以永远棱角分明。

亲手做这个实验：下面是一个只有 12×8 段的低精度球，切换"平面着色"开关——面数一个没变，只是让 GPU 改用三角形面法线，圆润的球立刻露出多面体真面目：

\`\`\`demo
ch04-demo-normal-smooth-flat
\`\`\`

### normal 的解剖：法线着色器

Three.js 提供了一个绝佳的解剖工具——\`MeshNormalMaterial\`。它把法线向量直接映射为颜色：

\`\`\`text
R = (normal.x * 0.5 + 0.5)
G = (normal.y * 0.5 + 0.5)
B = (normal.z * 0.5 + 0.5)
\`\`\`text

朝 +X 的面是红的，朝 +Y 是绿的，朝 +Z 是蓝的，负方向则偏暗。切换右侧预览"显示模式"到**法线**，你会看到球面呈现连续的彩虹渐变——这正是法线在表面上连续变化的可视化。如果某块区域颜色突变，说明那里法线有问题（光照也会出错）。

### uv 的解剖：棋盘格

把"显示模式"切到 **UV**，球体贴上了棋盘格。观察几个现象：

1. 赤道附近格子近似正方形——UV 均匀
2. 两极格子被横向压缩成扇形——球面 UV 映射在极点必然畸变（跟世界地图的格陵兰岛放大同理）
3. 经线方向格子大小一致，纬线方向格子从赤道向两极变窄

这些畸变不是 bug，是**球面到平面的拓扑映射必然代价**。做贴图时要提前知道：极点附近贴图会被挤压。

### index 的解剖：数一数三角形

信息面板里"三角形数 = index.count / 3"。对球体还可以验证一个近似公式：\`三角形数 ≈ widthSegments × heightSegments × 2\`。每个"面片"被一条对角线切成两个三角形——这正是所有网格建模的基本手法。

### 常见坑与排障

- **自定义属性流长度不一致**：Three.js 不会替你检查，渲染结果未定义（通常表现为花屏/破面）。写入前打印 \`.count\` 核对
- **改了 position 忘了 \`.needsUpdate = true\`**：BufferAttribute 的数据已上传 GPU，修改 JS 数组后必须设 \`attr.needsUpdate = true\` 才会重新上传
- **动态改几何体**：频繁增删顶点不要复用旧 BufferGeometry，\`dispose()\` 后重建更干净
- **法线着色器彩色的但光照黑**：说明 normal 存在但可能是 0 向量（归一化失败），检查 \`computeVertexNormals()\` 是否在 setIndex **之后**调用——没有索引信息时算法线的面的组成不同

> 💡 **小贴士**：\`console.log(geometry)\` 展开看 attributes 是最高效的调试手段；也可以用 \`geometry.toNonIndexed()\` 把索引几何体展开成纯顶点流，逐三角形观察数据。

> 🎯 **练习**：把段数拉到最低（比如 8），切到法线模式，数一数能看到几种颜色过渡；再把段数拉满，对比法线渐变的连续性。然后思考：要让立方体看起来像球一样光滑，需要怎么改它的数据结构？（提示：共享顶点 + 平均法线）`,
      demoCode: VERTEX_ATTRS_CODE,
      params: [
        { key: 'mode', label: '显示模式(0贴图/1法线/2UV/3线框)', min: 0, max: 3, step: 1, default: 0, group: '显示' },
        { key: 'segments', label: '球体段数', min: 4, max: 48, step: 1, default: 16, group: '几何体' },
      ],
      initialCamera: { position: [0, 1.2, 4.2], target: [0, 0, 0] },
      difficulty: 2,
      estimatedMinutes: 20,
    },
    {
      id: 'ch04-sec03',
      title: '4.3 UV 坐标与贴图映射',
      chapterId: 'ch04',
      content: `## 为什么需要 UV？

3D 模型是立体的，贴图是平面的。**UV 坐标就是"立体表面上的点"与"平面图片上的像素"之间的对应关系**——它回答的问题是：这个顶点应该采样图片的哪个位置？

约定：u 沿图片水平方向（0 左 → 1 右），v 沿垂直方向（**0 下 → 1 上**，注意 Three.js 的 v 轴向上，与屏幕坐标系的 y 向下相反，这是新手最常见的混淆点之一）。

\`\`\`text
图片平面 (uv 空间)                立体表面
┌─────────────┐ (1,1)
│             │     顶点携带 uv 值
│   贴  图    │ ───────────────→  每个三角形在图上
│             │     光栅化时插值   "圈"出一块区域
└─────────────┘ (0,0)             作为自己的颜料
\`\`\`text

### UV 是逐顶点属性

uv 和 position 一样存在 BufferAttribute 里，每顶点 2 个 float。渲染一个三角形时流程是：

1. 顶点着色器把 uv 原样传递给片元（varying）
2. 光栅化阶段对三角形内部的 uv 做**线性插值**
3. 片元着色器用插值后的 uv 去 \`texture2D\` 采样

所以贴图能"贴"在三角形上，本质是逐像素的反查表。

### 用四色测试图理解方向

主演示使用了一张**四色标注测试图**：左上红、右上青、左下黄、右下绿，四角直接写着 UV 坐标。切到立方体（shape=0）观察任意一面：

- 红色出现在左上 → 说明该面顶点 UV 中 (0,1) 映射到了屏幕左上 → 方向正确
- 如果某面红色跑到了右下，说明 UV 上下翻转（常见于自己导出的模型）

这是实际开发中排查贴图方向问题的标准手法——**永远先贴一张四色测试图，方向确认后再换正式贴图**。

### repeat：平铺

纹理坐标不局限于 0~1。\`texture.repeat.set(4, 4)\` 配合 \`wrapS/wrapT = THREE.RepeatWrapping\` 后，uv 乘以 4 再采样，图片平铺 4×4 次。右侧预览**平铺次数**滑块实时演示：

- repeat=1：每个面一张完整图
- repeat=4：砖墙式平铺，UV 网格线变成 4×4
- 关键：repeat 是**纹理对象的属性**，不是几何体的——同一份 uv 数据配不同 repeat 就能换铺法

对应地还有 \`texture.offset\`（UV 整体平移）和 \`texture.rotation\`（UV 旋转），三者组合起来就是一套 UV 变换矩阵。

\`offset\` 最经典的应用是"流动"效果——每帧给 offset.x 加一点，贴图就整体滑动。河流、传送带、UI 流光都是这一招，几何体的 uv 一个都不用改：

\`\`\`demo
ch04-demo-uv-offset-scroll
\`\`\`

### 不同几何体的 UV 策略

切换右侧预览"形体"参数，对比同一个贴图在不同几何体上的表现：

| 几何体 | UV 策略 | 现象 |
|--------|---------|------|
| BoxGeometry | 每个面独立 0~1 | 六面各贴一张完整图，互不影响 |
| SphereGeometry | 经纬展开（等距圆柱投影）| 两极挤压、经线方向均匀 |
| TorusGeometry | 环面参数化 | 内圈格子小外圈格子大（周长不同但 uv 均分）|
| CylinderGeometry | 侧面矩形展开 + 顶底圆形 | 侧面像卷纸摊平，接缝处有 UV 断点 |

重点体会：**UV 是建模时"画"在表面上的，几何体生成器内置了各自的展开策略**。要做复杂模型（人物、建筑）的 UV，需要 Blender 等建模软件的 UV 展开工具，导出时随顶点数据一起带出。

### 常见坑与排障

- **贴图上下颠倒**：多数图片格式 y 向下、UV v 向上。Three.js 默认 \`flipY = true\` 已帮你处理 canvas/图片；如果自己填 uv 数组就要注意 v=0 在底
- **贴图变成拉伸的一条**：uv 全是同一个值（如全是 0）或 repeat 异常。打印 \`geo.attributes.uv\` 抽查几个顶点
- **接缝明显**：球/圆柱在 u=0 与 u=1 处是两个不同顶点，贴图左上方缘不连续就会看到缝——设计贴图时保证左上方缘可拼接
- **修改 repeat 无效**：忘了设置 \`texture.wrapS = texture.wrapT = THREE.RepeatWrapping\`（默认 ClampToEdge，超界会钳制在边缘像素）
- **CanvasTexture 不更新**：重绘 canvas 后需要 \`texture.needsUpdate = true\`

> 💡 **小贴士**：\`texture.colorSpace = THREE.SRGBColorSpace\`（r152+；旧版是 \`encoding = sRGBEncoding\`）必须设置，否则颜色会发白或发暗——它告诉 GPU 这张图是 sRGB 编码，采样前要转线性空间。

> 🎯 **练习**：切到球体，把平铺次数从 1 慢慢拉到 8，观察两极的挤压如何随平铺加剧；再切到圆环，找到 UV 接缝（贴图左上方缘相遇的地方）。最后试着在代码里把 \`repeat.set(repeat, repeat)\` 改成 \`repeat.set(repeat, 1)\`，看纵横平铺不对称的效果。`,
      demoCode: UV_MAPPING_CODE,
      params: [
        { key: 'shape', label: '形体(0盒/1球/2环/3柱)', min: 0, max: 3, step: 1, default: 0, group: '几何体' },
        { key: 'repeat', label: '平铺次数', min: 1, max: 8, step: 0.5, default: 1, group: '贴图' },
        { key: 'uOffset', label: 'UV 横向偏移', min: 0, max: 1, step: 0.05, default: 0, group: '贴图' },
      ],
      difficulty: 2,
      estimatedMinutes: 20,
    },
    {
      id: 'ch04-sec04',
      title: '4.4 自定义几何体：手写一个三棱柱',
      chapterId: 'ch04',
      content: `## 从"能跑"到"能造"

4.1 节我们手写过四面体——那是最简单的情况：4 个顶点随便给，法线交给 \`computeVertexNormals()\`。这一节升级挑战：**手写一个带锐利棱边的三棱柱**，并把 position、normal、uv、index 四个属性全部手工填好。做完这个，你就具备了"不依赖内置几何体，从数学直接造形"的能力。

### 设计先行：画在纸上再写代码

写自定义几何体之前先回答三个问题：

1. **有哪些面？** 三棱柱 = 2 个三角形（顶/底）+ 3 个矩形侧面（每个矩形 = 2 个三角形）
2. **棱边要锐利还是光滑？** 锐利 → 棱上顶点必须**拆分**；光滑 → 顶点可共享
3. **UV 怎么展开？** 顶/底面用整张图，侧面每个面独立 0~1

### 顶点拆分：本节的核心知识点

为什么锐利棱边必须拆顶点？看这个对比：

\`\`\`text
共享顶点（光滑棱）:                拆分顶点（锐利棱）:
      v2                                v2a  v2b
     /|\\                               /    \\
    / | \\                             /      \\
  v0──┼──v1        法线取平均      v0────────v1
   \\ | /          → 棱被"抹圆"      每侧法线独立 → 棱清晰
    \\|/                               每个面自己的顶点
      v3
\`\`\`text

法线是**逐顶点**的属性，光栅化时在三角形内部插值。如果棱上只有一个顶点，它的法线只能是两侧面的折中，光照就会把棱"抹圆"。拆成两个顶点后各自持有本侧面的法线，棱自然锐利。这也解释了为什么内置 \`BoxGeometry\` 有 24 个顶点（6 面 × 4 顶点）而不是理论最少的 8 个。

下面这对 V 形折面把这个原理摆到了台面上：左边折线顶点共享（法线被平均），上方同样形状但折线顶点拆成两份——拖动"折角"滑块，左边的棱永远有一道"假高光带"：

\`\`\`demo
ch04-demo-vertex-split
\`\`\`

### 代码逐段讲解

主演示的完整流程分五步：

**第 1 步：算出三角形三个角的坐标。** 用外接圆参数化：\`angle = π/2 + i × 2π/3\`，\`x = cos(angle) × R\`。把顶点放在圆周上，比手写魔数更易调整（改 R 一处即可缩放底面）。

**第 2 步：写 pushVert 辅助函数。** 每次压入一个顶点的 position/normal/uv 三组数据并返回其编号。这个"顶点表 + 编号"的组织方式是所有自定义几何体的通用骨架，避免手工维护索引号出错。

**第 3 步：顶/底面。** 法线分别是 (0,1,0) 和 (0,-1,0)。注意底面索引绕序反转——**从法线正方向看必须是逆时针**，顶面 \`(0, 2, 1)\` 而底面 \`(0, 1, 2)\`，否则底面会被背面剔除。

**第 4 步：三个侧面。** 对每条棱计算面法线：边向量 × 上方向，归一化后写入该面全部 4 个顶点。每个侧面 4 个顶点独立创建（a0~a3），UV 给 (0,1)(1,1)(1,0)(0,0)——保证贴图在该面完整不重复。

**第 5 步：组装。** 三个 \`setAttribute\` + \`setIndex\`，注意这次**不需要 \`computeVertexNormals()\`**——我们的法线是精心设计过的，自动计算反而会用"平均法线"破坏锐棱。

### flatShading 对照实验

主演示参数里有"着色模式"开关：

- **平滑着色**（默认）：使用我们手写的法线
- **平面着色**（\`flatShading: true\`）：让 GPU 忽略顶点法线，直接用三角形面法线（屏幕空间导数计算）

对比观察：两者在棱边处几乎一样锐利——因为我们的法线本来就按面拆分了。这说明**flatShading 是"代码偷懒的替代品"，手写法线能获得更精细的控制**（比如倒角处部分圆滑部分锐利）。

### UV 验证：棋盘格

贴图用棋盘格，如果某个面的 uv 写错（比如超范围或重复），格子数量和形状会立刻异常——比肉眼看颜色敏感得多。转动物体检查五个面：顶/底各一圈完整格子环绕，侧面每面 2×2 附近的均匀格子。

### 常见坑与排障

- **面消失/朝内**：绕序错了。排查法：临时 \`side: THREE.DoubleSide\`，若显示出来就是绕序问题
- **棱是圆的**：忘了拆顶点，或误调了 \`computeVertexNormals()\`
- **法线算出 NaN**：叉积用了平行向量（长度为 0）后归一化 0/0，检查边向量
- **索引错位**：faces 引用了错误编号，表现为面"穿插飞舞"。用顶点小球（演示里的黄色小球）逐个核对位置
- **性能焦虑**：手写几何体是一次性构建成本，之后 GPU 缓存，运行时零开销，放心造

> 💡 **小贴士**：把 \`positions.length / 3\`（顶点数）和 \`indices.length / 3\`（三角形数）打印出来，与你的设计图核对，是防索引错位的第一道防线。

> 🎯 **练习**：把 \`spikes\`（底面边数概念）从 3 改成 4、5、6——即把三棱柱改造成 N 棱柱，只需修改生成 tri 数组的循环上限；再试着给每条竖棱加"倒角"：在棱两侧各插入一个相距很近的顶点，法线取两侧渐变，观察棱从锐利变柔和的过程。`,
      demoCode: CUSTOM_GEOMETRY_CODE,
      params: [
        { key: 'isFlatShading', label: '平面着色', min: 0, max: 1, step: 1, default: false, group: '着色' },
        { key: 'isVerticesVisible', label: '显示顶点与线框', min: 0, max: 1, step: 1, default: true, group: '调试' },
      ],
      initialCamera: { position: [2.6, 2.2, 4.4], target: [0, 0, 0] },
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch04-sec05',
      title: '4.5 参数曲线与 Lathe / Extrude / Tube 几何体',
      chapterId: 'ch04',
      content: `## 从"顶点级"回到"意图级"

前两节我们深入到顶点级手写数据——那是理解底层的必经之路。但实际工程中，如果每个花瓶都要手填几百个顶点就太低效了。Three.js 提供了一组**参数化造型几何体**：你描述"意图"（一条轮廓线、一条路径、一个截面），它负责生成顶点数据。本节讲三个最重要的：**LatheGeometry（旋转成型）、TubeGeometry（沿曲线放管）、ExtrudeGeometry（沿方向挤出）**——它们共同的输入是**曲线（Curve）**，所以先从曲线讲起。

### 曲线：造型语言的"字母"

Three.js 的曲线体系都以 \`THREE.Curve\` 为基类，核心能力是**参数化求值**：给定 t ∈ [0,1]，返回曲线上的点。

\`\`\`text
t:      0 ────── 0.25 ────── 0.5 ────── 0.75 ────── 1
点:     起点      ...         中点        ...        终点
        curve.getPoint(t) 随时求任意位置
\`\`\`text

常用曲线：

| 曲线类 | 输入 | 特点 | 典型用途 |
|--------|------|------|----------|
| LineCurve3 | 两点 | 直线 | 管道直段 |
| CatmullRomCurve3 | 一串点 | 平滑过每一点 | 有机路径、镜头轨迹 |
| QuadraticBezierCurve3 | 起点+控制点+终点 | 单控制点弯折 | UI 转角、抛物线 |
| CubicBezierCurve3 | 起点+2控制点+终点 | 双控制点 | 字体轮廓、平滑连接 |
| ArcCurve | 圆心+半径+角度 | 圆弧 | 圆形路径 |

\`CatmullRomCurve3\` 接受一组控制点，生成穿过所有点的平滑曲线——右侧预览三叶结管道就是用它把 200 个参数方程采样点串成闭合曲线的（构造函数第二个参数 \`true\` 表示闭合）。

### LatheGeometry：旋转成型（车床）

车床的工作方式：木料固定在转轴上旋转，刀沿轮廓走一刀，车出回转体。\`LatheGeometry\` 一样——**给一条二维轮廓（Vector2 数组，x=半径，y=高度），绕 Y 轴旋转 360°**：

\`\`\`text
      y
      │      ● 轮廓点 (x=r, y=h)
      │    ●
      │  ●│         旋转一周
      │●__│________→ 每个轮廓点画一个圆环
      └───────────── x
                      环与环之间连三角形
\`\`\`text

右侧预览花瓶的轮廓是一段正弦调制的半径函数（\`r = 0.45 + 0.55sin(πt) + 0.25sin(3πt)\`），灰白色细线就是轮廓原型——想象把它绕中轴转一圈就是花瓶。参数 \`segments\` 控制环向精度。

**注意**：轮廓是 Vector2（不是 Vector3），x 必须 ≥ 0；法线方向取决于轮廓点的排列顺序（通常应从下到上），反了会导致法线朝内（\`side: THREE.DoubleSide\` 可临时救急）。适合做：花瓶、酒杯、棋子、灯罩、车轮。

用 7 个轮廓点"车"一只酒杯试试——主演示的灰白折线就是轮廓原型（黄球是轮廓点），把它环向段数拉到 6 以下，还能看到多边形逼近圆的过程：

\`\`\`demo
ch04-demo-lathe-profile
\`\`\`

### TubeGeometry：沿曲线放管

给一条 3D 曲线 + 管半径，生成一根管子。原理是在曲线的每个采样点处构造一个**垂直于曲线的圆截面**（用 Frenet 标架自动计算），再把相邻截面连线成三角形面。

主演示的三叶结用了极坐标参数方程：\`r = 1 + 0.35cos(3t)\`，配上 z 方向的轻微起伏，形成一个有趣的立体结。白色细线是中心曲线——管子就是它的"加粗"版本。

参数：\`TubeGeometry(path, tubularSegments, radius, radialSegments, closed)\`。tubularSegments 沿曲线的段数（影响顺滑度），radialSegments 截面圆的边数（8~16 足够圆）。closed 闭合时首尾自动平滑衔接。适合做：隧道、电线、藤蔓、DNA 链、飞线可视化。

### ExtrudeGeometry：二维轮廓挤出

给一个平面形状（\`THREE.Shape\`），沿 Z 轴拉出厚度——像饼干模具压面团。主演示的五角星先用极坐标生成锯齿轮廓（外半径 0.9 / 内半径 0.38 交替），然后挤出：

\`\`\`js
new THREE.ExtrudeGeometry(shape, {
  depth: 0.5,          // 挤出厚度
  bevelEnabled: true,  // 开启倒角
  bevelThickness: 0.08,// 倒角深度
  bevelSize: 0.06,     // 倒角在轮廓上的扩展
  bevelSegments: 3,    // 倒角细分
})
\`\`\`text

倒角（bevel）是挤出造型的灵魂：没有倒角的棱边像纸片，加了倒角立刻有了"厚度感"，而且边缘能捕捉高光——对比右侧预览紫色的星形边缘亮线。Shape 还支持挖洞（\`shape.holes.push(path)\`），可以做窗框、齿轮。

两个相同的五角星并排对比最直观——左边无倒角、上方开倒角，拖动"倒角大小"滑块实时重建：

\`\`\`demo
ch04-demo-extrude-bevel
\`\`\`

### 三者对比

| | Lathe | Tube | Extrude |
|---|---|---|---|
| 输入 | 2D 轮廓 | 3D 曲线 | 2D Shape |
| 生成方式 | 绕轴旋转 | 沿曲线扫截面 | 沿直线拉厚度 |
| 可做 | 回转体 | 管状物 | 柱状/带厚度平面图形 |
| UV 特点 | u 环向 v 沿轮廓 | u 沿曲线 v 环向 | 面内 0~1，侧面沿深度 |

### 常见坑与排障

- **Lathe 法线朝内**：轮廓点顺序反了，从下往上重排；或临时 \`DoubleSide\`
- **Tube 扭曲/翻转**：曲率突变处理架翻转，增加 tubularSegments 或改用更平滑的控制点
- **Extrude 形状是空的**：Shape 路径没有 closePath，或绕序被判定为洞
- **挤出后 z 厚度居中不好**： Extrude 从 z=0 挤到 z=depth，需要居中时 \`geo.translate(0, 0, -depth / 2)\`
- **曲线采样太疏**：\`getPoints(n)\` 的 n 太小导致折线感，管和 lathe 的 segments 同理
- **性能**：这些几何体都是一次性构建，段数给到位（管 100~200 段）成本可忽略；别在动画循环里反复 new

> 💡 **小贴士**：曲线不止用于造型——\`curve.getPointAt(t)\`（按弧长参数化，匀速）常用于做相机巡游动画；\`curve.getTangentAt(t)\` 返回切线，可用来让物体沿路径"头朝前"飞行。

> 🎯 **练习**：修改花瓶轮廓函数里的 \`(0.45, 0.55, 0.25)\` 三个系数，看看能"车"出什么形状——试着做出酒杯（底部细、口部张开）；把三叶结的 \`cos(3t)\` 改成 \`cos(2t)\` 或 \`cos(5t)\` 观察结数变化；给星形的 spikes 改成 6，并调大 bevelSize 看倒角夸张的效果。`,
      demoCode: PARAM_CURVES_CODE,
      params: [
        { key: 'spin', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'scale', label: '整体缩放', min: 0.5, max: 1.5, step: 0.05, default: 1, group: '动画' },
      ],
      initialCamera: { position: [0, 1.2, 6], target: [0, 0, 0] },
      difficulty: 3,
      estimatedMinutes: 30,
    },
  ],
}
