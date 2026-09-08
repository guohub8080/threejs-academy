import type { IChapter } from './types'

// ===== 第一章 demo 代码（UMD 风格，直接使用全局 THREE，适配 iframe 沙箱） =====

const PIPELINE_CODE = `// ============================================================
// 总览：本 demo 演示「渲染管线」的完整流程 —— 顶点数据经顶点着色器
// 变换、光栅化成片元、片元着色器计算光照、最后写入帧缓冲输出到屏幕。
// 对应本章 1.1 节知识点：管线各阶段的可见效果（几何体=顶点数据、
// 材质=着色器、灯光=片元光照计算的输入、render()=整条管线跑一遍）。
// ============================================================

// 场景图容器：Three.js 用树结构管理所有要渲染的物体
const scene = new THREE.Scene()
// 透视相机：(视场角 60°, 宽高比 1, 近裁剪面 0.1, 远裁剪面 100)
// near/far 决定裁剪空间深度范围 —— 之外的东西会被管线裁掉
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
// 渲染器：封装了 WebGL 上下文的创建与所有 GL 调用
// antialias: true 开启 MSAA 抗锯齿（作用于光栅化阶段）
const renderer = new THREE.WebGLRenderer({ antialias: true })
// 按设备像素比渲染，避免高分屏（Retina）画面发虚
renderer.setPixelRatio(window.devicePixelRatio)

// 创建一个立方体 —— 顶点数据 → 顶点着色器 → 光栅化 → 片元着色器 → 帧缓冲
// BoxGeometry 内部生成 24 个顶点（每面 4 个）+ 36 个索引，本质就是
// BufferGeometry + 顶点缓冲 + 索引缓冲（对应管线的"顶点数据"阶段）
const geo = new THREE.BoxGeometry(1.5, 1.5, 1.5)
// Phong 材质：Three.js 已帮你写好 Phong 光照的顶点/片元着色器，
// color / shininess 会被编译成着色器里的 uniform
const mat = new THREE.MeshPhongMaterial({ color: 0x6366f1, shininess: 100 })
// Mesh = 几何体(形状) + 材质(外观) 的组合，加入场景图才会被渲染
const cube = new THREE.Mesh(geo, mat)
scene.add(cube)

// 线框模式显示 —— 看清顶点组成的三角形
// wireframe: true 让 GPU 画三角形的"边"而不是填充面，
// 你看到的就是图元装配阶段的产物：立方体被切成 12 个三角形
const wireframe = new THREE.Mesh(
  // 比实体略大 0.01，避免线框与实体表面重叠导致深度冲突(z-fighting)
  new THREE.BoxGeometry(1.51, 1.51, 1.51),
  new THREE.MeshBasicMaterial({ color: 0xa5b4fc, wireframe: true })
)
scene.add(wireframe)

// 灯光 —— 片元着色器中参与光照计算
// 环境光：无方向，给所有表面均匀垫一层亮度，避免暗部全黑
const ambient = new THREE.AmbientLight(0xffffff, 0.3)
scene.add(ambient)
// 方向光：模拟平行光（如太阳），position 决定照射方向（指向原点）
const dir = new THREE.DirectionalLight(0xffffff, 1.2)
dir.position.set(3, 3, 3)
scene.add(dir)

// 相机放在第一象限外斜上方，俯视原点处的立方体
camera.position.set(3, 2.5, 4)
// 让相机始终看向原点（生成视图矩阵 lookAt）
camera.lookAt(0, 0, 0)

// ---- 参数支持机制 ----
// demo 沙箱会在运行前注入全局 PARAMS 对象（面板参数当前值），
// 并在用户拖动滑块时调用注册的 onParamChange 回调，实现"改参数即生效"
let rotSpeed = 1     // 旋转速度倍率
let cubeScale = 1    // 立方体边长
let wireVisible = true // 线框是否显示
let shininessVal = 100 // 高光集中度（Phong 镜面反射指数）

// 把面板参数读取出来并应用到场景对象上
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    // ?? 提供默认值：参数缺失时不至于 NaN
    rotSpeed = PARAMS.rotSpeed ?? 1
    cubeScale = PARAMS.cubeSize ?? 1.5
    // 滑块只能输出数字，用 > 0.5 把 0/1 转成布尔开关
    wireVisible = (PARAMS.isWireframe ?? true)
    shininessVal = PARAMS.shininess ?? 100
    // 除以 1.5：把"目标边长"换算成相对初始几何体(1.5)的缩放比
    cube.scale.setScalar(cubeScale / 1.5)
    wireframe.scale.setScalar(cubeScale / 1.5)
    wireframe.visible = wireVisible
    mat.shininess = shininessVal
    // 通知 Three.js 材质参数变了，需要重新编译/上传着色器 uniform
    mat.needsUpdate = true
  }
}
// 立即应用一次初始参数
applyParams()
// 注册回调：之后每次用户拖动滑块都会重新执行 applyParams
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环 —— 每帧重新执行整条渲染管线
// requestAnimationFrame 由浏览器按刷新率(通常 60fps)调度，
// 每帧回调里更新旋转角度再 render，形成连续动画
function animate() {
  requestAnimationFrame(animate)
  // 每帧绕 X / Y 轴各转一点，两个速度不同让旋转更立体
  cube.rotation.x += 0.008 * rotSpeed
  cube.rotation.y += 0.012 * rotSpeed
  // 线框同步实体旋转，保持包裹对齐
  wireframe.rotation.x = cube.rotation.x
  wireframe.rotation.y = cube.rotation.y
  // 关键一行：触发整条管线 —— 上传矩阵 → 顶点变换 → 光栅化 → 光照 → 写帧缓冲
  renderer.render(scene, camera)
}

// 自适应窗口：窗口尺寸变化时重设画布大小
window.addEventListener('resize', () => {
  // 取较短边 - 40 保证正方形画布不超出视口
  const size = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(size, size)
  // 画布保持正方形，宽高比恒为 1
  camera.aspect = 1
  // 修改 aspect/fov 后必须重算投影矩阵才会生效
  camera.updateProjectionMatrix()
})

// 把 WebGL 画布 DOM 挂到页面上并居中显示
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
// 初始尺寸计算（与 resize 回调同一逻辑）
const s = Math.min(window.innerWidth, window.innerHeight) - 40
renderer.setSize(s, s)
// 启动渲染循环
animate()
`.trim()

const TRIANGLE_CODE = `// ============================================================
// 总览：本 demo 用「原生 WebGL」画一个彩色渐变三角形 —— 不借助
// Three.js，亲手走完管线六步：写着色器 → 编译链接 → 建缓冲区 →
// 绑定属性指针 → 清屏 → drawArrays。对应本章 1.2 节知识点：
// 裁剪空间坐标（无相机无矩阵）、GLSL 着色器、varying 插值出渐变色。
// ============================================================

// 创建画布：取视口较短边 - 40，保证正方形画布完整可见
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 40
canvas.width = size
canvas.height = size
// 获取 WebGL 上下文 —— 之后所有 GL 操作都通过 gl 对象完成（状态机模型）
const gl = canvas.getContext('webgl')

// 顶点着色器：对每个顶点执行一次，计算裁剪空间位置
// 注意：这里没有任何矩阵变换，坐标直接进入裁剪空间
const vsSource = \`
  attribute vec2 a_position;  // attribute：每个顶点各自不同，数据来自缓冲区
  attribute vec3 a_color;
  varying vec3 v_color;       // varying：顶点写、片元读，中间由光栅化自动插值
  void main() {
    // 裁剪空间 x/y/z 都在 [-1,1]：x 向右、y 向上、原点在画布中心
    // z=0 表示深度居中；w=1 是齐次坐标因子（透视除法的基础）
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_color = a_color;        // 把颜色传出，光栅化阶段按重心坐标插值
  }
\`

// 片元着色器：对每个像素执行一次，计算最终颜色
const fsSource = \`
  precision mediump float;    // 精度声明：中精度浮点（移动端必需）
  varying vec3 v_color;       // 名字与类型必须与顶点端一致，否则链接失败
  void main() {
    gl_FragColor = vec4(v_color, 1.0);  // 输出 RGBA，A=1 完全不透明
  }
\`

// 编译着色器：三步固定套路 —— 创建对象 → 装载源码 → 编译
function compileShader(type, src) {
  const sh = gl.createShader(type)   // 按类型创建空着色器对象
  gl.shaderSource(sh, src)           // 把 GLSL 字符串挂到对象上
  gl.compileShader(sh)               // 编译（失败不抛异常，需主动查 COMPILE_STATUS）
  return sh
}
const vs = compileShader(gl.VERTEX_SHADER, vsSource)   // 编译顶点着色器
const fs = compileShader(gl.FRAGMENT_SHADER, fsSource) // 编译片元着色器

// 链接着色程序：类似 C 的"编译→链接"——两个 shader 是目标文件，
// program 是链接出的可执行文件
const program = gl.createProgram()
gl.attachShader(program, vs)  // 挂上顶点着色器
gl.attachShader(program, fs)  // 挂上片元着色器
gl.linkProgram(program)       // 链接（varying 名不一致会在这里失败）
gl.useProgram(program)        // 切换为当前使用的程序（"选中画笔"）

// 顶点数据：位置(x,y) + 颜色(r,g,b) 交错存放在同一个数组里
// 每顶点 5 个 float —— 这就是"交错布局(interleaved)"，1.3 节详讲
const vertices = new Float32Array([
  //  x,    y,   r,   g,   b
   0.0,  0.7,  1.0, 0.3, 0.5,  // 顶点 1：玫红
  -0.7, -0.5,  0.3, 0.7, 1.0,  // 顶点 2：蓝色
   0.7, -0.5,  0.3, 1.0, 0.6,  // 顶点 3：青绿
])

// 创建缓冲区对象（此时还是空的，只是拿到一个显存句柄）
const buffer = gl.createBuffer()
// 绑定到 ARRAY_BUFFER 目标 —— WebGL 是状态机，
// 后续 bufferData/vertexAttribPointer 都作用于"当前绑定"的缓冲
gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
// 把顶点数据从 CPU 内存上传到 GPU 显存
// STATIC_DRAW 提示驱动：数据不会频繁改动，可放显存最优位置
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)

// 步长：每个顶点 5 个 float × 每个 float 4 字节 = 20 字节
// 注意 vertexAttribPointer 的 stride/offset 单位是「字节」而非元素个数！
const stride = 5 * 4
// 查询属性在着色器中的"槽位号"（名字拼错会返回 -1）
const posLoc = gl.getAttribLocation(program, 'a_position')
// 启用该属性槽 —— 不启用的话属性指针不会生效
gl.enableVertexAttribArray(posLoc)
// 教 GPU 读表：从偏移 0 字节起，每次读 2 个 float(x,y)，
// 读完一组前进 stride=20 字节跳到下一个顶点
gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, stride, 0)

const colLoc = gl.getAttribLocation(program, 'a_color')
gl.enableVertexAttribArray(colLoc)
// 颜色属性：偏移 2*4=8 字节 —— 先跳过 x,y 两个 float，再读 3 个 float(r,g,b)
gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, stride, 2 * 4)

// 清屏 + 绘制
// 设置视口：把裁剪空间 [-1,1] 映射到整个画布
gl.viewport(0, 0, canvas.width, canvas.height)
// 设定清屏颜色（深蓝底，RGBA）—— 只是设定，尚未执行
gl.clearColor(0.04, 0.06, 0.10, 1.0)
// 真正用清屏颜色填满帧缓冲（COLOR_BUFFER_BIT 指颜色缓冲）
gl.clear(gl.COLOR_BUFFER_BIT)
// 按下"启动键"：从第 0 个顶点起取 3 个，组装成三角形并光栅化绘制
gl.drawArrays(gl.TRIANGLES, 0, 3)

// 把画布挂到页面上并居中（纯展示样式，与渲染无关）
document.body.appendChild(canvas)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
document.body.style.minHeight = '100vh'
`.trim()

// 1.3 顶点属性与缓冲区：交错布局 vs 分离布局
const BUFFER_CODE = `// ============================================================
// 总览：本 demo 演示「顶点属性与缓冲区」的两种数据组织方式 ——
// 交错布局（一个缓冲区装 [x,y,r,g,b]，靠 stride/offset 切分）vs
// 分离布局（位置、颜色各一个缓冲区，stride=0 紧密排列）。
// 对应本章 1.3 节知识点：stride/offset 的字节计算、
// vertexAttribPointer 记录的是"调用那一刻绑定的缓冲区"。
// 切换布局参数画面完全一样 —— 数据组织方式不同，着色器读到的一致。
// ============================================================

// 创建画布与 WebGL 上下文（与 1.2 节相同的初始化套路）
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 40
canvas.width = size
canvas.height = size
const gl = canvas.getContext('webgl')

// ---- 着色器：位置 2 个 float，颜色 3 个 float，来自同一个交错缓冲区 ----
const vsSource = \`
  attribute vec2 a_position;  // 位置属性：每顶点 2 个 float
  attribute vec3 a_color;     // 颜色属性：每顶点 3 个 float
  varying vec3 v_color;       // 传给片元着色器，光栅化时自动插值
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);  // 直接输出裁剪空间坐标
    v_color = a_color;
  }
\`
const fsSource = \`
  precision mediump float;    // 片元着色器必须声明浮点精度
  varying vec3 v_color;
  void main() { gl_FragColor = vec4(v_color, 1.0); }
\`

// 编译着色器：createShader → shaderSource → compileShader 三步套路
function compileShader(type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  return sh
}
// 创建 program，把编译好的两个着色器链接成可执行程序并启用
const program = gl.createProgram()
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vsSource))
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fsSource))
gl.linkProgram(program)
gl.useProgram(program)

// ---- 交错顶点数据：每个顶点 [x, y, r, g, b] 连续存放 ----
// 拖动下方 "布局模式" 参数：
//   1 = 交错布局（一个缓冲区，stride = 20 字节）
//   2 = 分离布局（两个缓冲区，各自 stride = 0）
let useInterleaved = true

// 交错数组：3 个顶点 × 5 个 float 连续排列
const interleaved = new Float32Array([
  //   x,    y,    r,    g,    b
   -0.75,  0.65, 1.00, 0.45, 0.20,
    0.75,  0.65, 0.20, 0.85, 1.00,
    0.00, -0.75, 0.95, 0.25, 0.55,
])

// 分离布局：同样的数据，拆成两个独立数组
// 位置数组：3 个顶点 × 2 个 float（x,y 交替）
const positions = new Float32Array([-0.75, 0.65, 0.75, 0.65, 0.0, -0.75])
// 颜色数组：3 个顶点 × 3 个 float（r,g,b 交替）
const colors = new Float32Array([1.0, 0.45, 0.2, 0.2, 0.85, 1.0, 0.95, 0.25, 0.55])

// 三个缓冲区各自创建并上传：bindBuffer 选中 → bufferData 上传
// 注意每次上传前都要重新 bind —— 状态机里 bufferData 作用于当前绑定
const interBuffer = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, interBuffer)
gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW)

const posBuffer = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer)
gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)

const colBuffer = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, colBuffer)
gl.bufferData(gl.ARRAY_BUFFER, colors, gl.STATIC_DRAW)

// 查询属性槽位并启用（两种布局复用同一对属性）
const posLoc = gl.getAttribLocation(program, 'a_position')
const colLoc = gl.getAttribLocation(program, 'a_color')
gl.enableVertexAttribArray(posLoc)
gl.enableVertexAttribArray(colLoc)

// 每帧根据当前布局模式重新绑定属性指针
// 为什么每帧都要调？因为 vertexAttribPointer 记录的是"调用那一刻
// 绑定的缓冲区"——想在两种布局间切换，就必须重新调用它重设指针
function setupPointers() {
  if (useInterleaved) {
    // 交错：一个缓冲区装全部数据，靠 stride/offset 切分
    gl.bindBuffer(gl.ARRAY_BUFFER, interBuffer)
    const stride = 5 * 4                 // 每顶点 5 个 float = 20 字节
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, stride, 0)        // 偏移 0：先读 x, y
    gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, stride, 2 * 4)    // 偏移 8：跳过 x, y 读 r, g, b
  } else {
    // 分离：两个缓冲区各管一件事，stride = 0（数据紧密排列）
    // stride=0 是语法糖：步长自动等于 size × 类型大小（如 2 float = 8 字节）
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, colBuffer)
    gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 0, 0)
  }
}

// ---- 参数支持：布局模式 + 每帧绕 Z 轴旋转，验证属性指针持续生效 ----
// PARAMS 由沙箱注入；onParamChange 注册滑块变化回调
let rotSpeed = 0
let angle = 0

// 从面板读取参数：布局开关用 < 1.5 把 1/2 两档转成布尔
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    useInterleaved = (PARAMS.layout ?? 1) < 1.5
    rotSpeed = PARAMS.rotSpeed ?? 0
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 用 uniform 把旋转角度传给顶点着色器，动画时也能看到缓冲区数据被反复读取
// getUniformLocation 返回 uniform 句柄（找不到返回 null，静默失效要小心）
const rotLoc = gl.getUniformLocation(program, 'u_angle')
// uniform1f：写入一个 float —— 类型必须与 GLSL 声明严格匹配
gl.uniform1f(rotLoc, 0)

// 渲染循环：每帧更新角度 → 重设属性指针 → 上传 uniform → 清屏 → 绘制
function render() {
  requestAnimationFrame(render)
  angle += rotSpeed * 0.02   // 累加旋转角（0.02 是每帧基础角速度）
  setupPointers()            // 每帧重设指针，保证当前布局模式生效
  gl.uniform1f(rotLoc, angle)  // 把最新角度广播给所有顶点
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.04, 0.06, 0.10, 1.0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)  // 3 个顶点画 1 个三角形
}

// 窗口变化时同步画布尺寸（正方形，取较短边）
window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  canvas.width = s
  canvas.height = s
})

// 画布挂载与居中样式（展示用，与渲染逻辑无关）
document.body.appendChild(canvas)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
document.body.style.minHeight = '100vh'
// 启动渲染循环
render()
`.trim()

// 1.4 图元类型与索引绘制
const DRAW_ELEMENTS_CODE = `// ============================================================
// 总览：本 demo 演示「图元类型与索引绘制」—— 只存 4 个顶点，
// 用 6 个索引（两个三角形复用同一批顶点）画出一个正方形；
// 并可切换 TRIANGLES / LINES / POINTS 三种图元类型观察差异。
// 对应本章 1.4 节知识点：drawElements 与 ELEMENT_ARRAY_BUFFER、
// 索引类型 UNSIGNED_SHORT、图元装配阶段、绕向（逆时针为正面）。
// ============================================================

// 画布与 WebGL 上下文初始化（同前两节的固定套路）
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 40
canvas.width = size
canvas.height = size
const gl = canvas.getContext('webgl')

// 顶点着色器：用 uniform 传入的旋转角做 2D 旋转矩阵变换
const vsSource = \`
  attribute vec2 a_position;
  attribute vec3 a_color;
  varying vec3 v_color;
  uniform float u_angle;      // 旋转角（弧度），CPU 每帧更新
  uniform float u_pointSize;  // 点大小（像素）—— gl_PointSize 只在 POINTS 图元下生效
  void main() {
    // 预计算 cos/sin，构造 2D 旋转矩阵的四个元素
    float c = cos(u_angle), s = sin(u_angle);
    // 标准 2D 旋转公式：新x = x·cosθ - y·sinθ，新y = x·sinθ + y·cosθ
    vec2 p = vec2(a_position.x * c - a_position.y * s,
                  a_position.x * s + a_position.y * c);
    gl_Position = vec4(p, 0.0, 1.0);
    gl_PointSize = u_pointSize;  // 注意：点大小在顶点着色器里设置，JS 侧没有 gl.pointSize 这个函数
    v_color = a_color;
  }
\`
const fsSource = \`
  precision mediump float;
  varying vec3 v_color;
  void main() { gl_FragColor = vec4(v_color, 1.0); }
\`

// 编译着色器三步：创建 → 装源码 → 编译
function compileShader(type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  return sh
}
// 链接成 program 并启用
const program = gl.createProgram()
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vsSource))
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fsSource))
gl.linkProgram(program)
gl.useProgram(program)

// ---- 正方形只有 4 个顶点，但两个三角形需要 6 个顶点 ----
// 顶点表：只存 4 份，重复数据为零
// 每顶点仍是 5 个 float 的交错布局 [x, y, r, g, b]
const vertices = new Float32Array([
  //   x,    y,    r,    g,    b
   -0.65,  0.65, 1.00, 0.55, 0.20,   // 0 号顶点：左上（橙）
    0.65,  0.65, 0.25, 0.80, 1.00,   // 1 号顶点：右上（青）
   -0.65, -0.65, 0.60, 0.30, 1.00,   // 2 号顶点：左下（蓝紫）
    0.65, -0.65, 0.35, 1.00, 0.55,   // 3 号顶点：右下（绿）
])

// 索引表：两个三角形复用同一批顶点
// 三角形 A：0 → 1 → 2；三角形 B：2 → 1 → 3（注意绕向都是逆时针）
// 逆时针(CCW)是 WebGL 默认的"正面"绕向 —— 开背面剔除时写错会消失
const indices = new Uint16Array([
  0, 1, 2,
  2, 1, 3,
])

// 顶点缓冲（ARRAY_BUFFER）：上传顶点数据到显存
const vbo = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)

// 索引缓冲（ELEMENT_ARRAY_BUFFER）—— 注意绑定目标不同！
// 索引必须放在 ELEMENT_ARRAY_BUFFER，drawElements 才能读到
const ibo = gl.createBuffer()
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)

// 交错布局步长：5 个 float × 4 字节 = 20 字节（单位是字节！）
const stride = 5 * 4
// 位置属性：偏移 0，每次读 2 个 float
const posLoc = gl.getAttribLocation(program, 'a_position')
gl.enableVertexAttribArray(posLoc)
gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, stride, 0)
// 颜色属性：偏移 2*4=8 字节（跳过 x,y），每次读 3 个 float
const colLoc = gl.getAttribLocation(program, 'a_color')
gl.enableVertexAttribArray(colLoc)
gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, stride, 2 * 4)

// ---- 参数支持：mode 1=TRIANGLES 2=LINES(线框) 3=POINTS；rotSpeed 控制旋转 ----
// PARAMS/onParamChange 由 demo 沙箱注入
let mode = gl.TRIANGLES
let rotSpeed = 0.5
let angle = 0
// 查询旋转角 uniform 的句柄（一次查询，反复使用）
const angleLoc = gl.getUniformLocation(program, 'u_angle')
// 点大小 uniform 句柄：WebGL 没有 gl.pointSize() 函数，大小在顶点着色器里由 gl_PointSize 输出
const pointSizeLoc = gl.getUniformLocation(program, 'u_pointSize')

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    // 用区间比较把 1/2/3 三档滑块值映射到图元枚举
    const m = PARAMS.mode ?? 1
    mode = m < 1.5 ? gl.TRIANGLES : (m < 2.5 ? gl.LINES : gl.POINTS)
    rotSpeed = PARAMS.rotSpeed ?? 0.5
    // 点大小只影响 POINTS 模式：通过 uniform 传给顶点着色器的 gl_PointSize
    gl.uniform1f(pointSizeLoc, PARAMS.pointSize ?? 10)
  }
}
// 启动时应用一次；之后滑块变化由 onParamChange 回调重新触发
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环：更新旋转角 → 上传 uniform → 按当前图元类型绘制
function render() {
  requestAnimationFrame(render)
  angle += rotSpeed * 0.02    // 每帧累加旋转角（0.02 为基础角速度）
  gl.uniform1f(angleLoc, angle)  // 广播最新角度给所有顶点
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.04, 0.06, 0.10, 1.0)
  gl.clear(gl.COLOR_BUFFER_BIT)

  if (mode === gl.LINES) {
    // 线框：把索引按"边"重新组织，正方形 4 条边 + 1 条对角线 = 5 条线段
    // gl.LINES 每 2 个索引成一条线，组织方式与 TRIANGLES 不同，
    // 所以要单独准备一份"边索引表"
    const edgeIndices = new Uint16Array([0, 1, 1, 3, 3, 2, 2, 0, 0, 3])
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    // 临时把边索引上传到索引缓冲
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, edgeIndices, gl.STATIC_DRAW)
    // 画 10 个索引 = 5 条线段；UNSIGNED_SHORT 对应 Uint16Array 索引类型
    gl.drawElements(gl.LINES, 10, gl.UNSIGNED_SHORT, 0)
    // 恢复三角形索引，供下次切换回 TRIANGLES 使用
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  } else {
    // TRIANGLES/POINTS 共用顶点索引：6 个索引 = 2 个三角形
    gl.drawElements(mode, 6, gl.UNSIGNED_SHORT, 0)
  }
}

// 窗口变化时同步画布尺寸（正方形，取较短边 - 40）
window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  canvas.width = s
  canvas.height = s
})

// 画布挂载与居中样式（展示用）
document.body.appendChild(canvas)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
document.body.style.minHeight = '100vh'
// 启动渲染循环
render()
`.trim()

// 1.5 Uniform 与 varying
const UNIFORM_CODE = `// ============================================================
// 总览：本 demo 演示「Uniform 与 varying」两条数据通道 ——
// uniform：CPU 每帧向 GPU 广播全局一致的数据（时间/偏移/颜色）；
// varying：顶点着色器逐顶点写出，光栅化按重心坐标插值给每个片元。
// 对应本章 1.5 节知识点：uniform* 系列上传、varying 插值渐变、
// mix() 在两种颜色之间按插值因子混合。效果是一块会流动的渐变画布。
// ============================================================

// 画布与 WebGL 上下文初始化（与前几节相同的套路）
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 40
canvas.width = size
canvas.height = size
const gl = canvas.getContext('webgl')

// 顶点着色器：u_time / u_colorA / u_colorB 是 uniform（全局一致）
// v_blendFactor 是 varying（每个顶点给一个值，片元阶段自动插值）
const vsSource = \`
  attribute vec2 a_position;
  uniform float u_time;      // 时间（秒）：驱动波形流动
  uniform vec2 u_offset;     // 整体偏移：让渐变缓慢漂移
  varying float v_blendFactor;  // 渐变因子：顶点写出，片元插值
  void main() {
    // y 从 [-1,1] 线性映射到 [0,1]：越靠上越接近 1（渐变方向由此决定）
    v_blendFactor = (a_position.y + 1.0) * 0.5;  // y 越高越接近 1
    vec2 p = a_position + u_offset;   // 应用整体漂移偏移
    // 正弦波起伏：x*3.0 控制横向波数，*0.1 限制振幅为 0.1
    float wobble = sin(u_time * 2.0 + a_position.x * 3.0) * 0.1;
    gl_Position = vec4(p.x, p.y + wobble, 0.0, 1.0);  // 裁剪空间输出
  }
\`

// 片元着色器：根据插值后的 v_blendFactor 在两种颜色之间渐变
const fsSource = \`
  precision mediump float;   // 片元着色器必须声明浮点精度
  uniform vec3 u_colorA;     // 渐变起点色（深蓝）
  uniform vec3 u_colorB;     // 渐变终点色（Three.js 橙）
  uniform float u_mixBias;   // 渐变偏移：整体上下平移渐变带
  varying float v_blendFactor;  // 与顶点端同名同型，接收插值结果
  void main() {
    // 加上偏移后夹取到 [0,1]，保证 mix 因子合法
    float t = clamp(v_blendFactor + u_mixBias, 0.0, 1.0);
    // mix(a,b,t) = a(1-t) + b·t：t=0 纯 A 色，t=1 纯 B 色
    gl_FragColor = vec4(mix(u_colorA, u_colorB, t), 1.0);
  }
\`

// 编译着色器：创建 → 装源码 → 编译
function compileShader(type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  return sh
}
// 链接 program 并设为当前程序
const program = gl.createProgram()
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vsSource))
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fsSource))
gl.linkProgram(program)
gl.useProgram(program)

// 顶点只负责形状：两个三角形拼成一个全屏四边形
// 坐标覆盖整个裁剪空间 [-1,1]，故画面铺满画布；无颜色属性，
// 颜色完全由片元着色器根据插值因子计算（本节重点）
const vertices = new Float32Array([
  -1.0,  1.0,
   1.0,  1.0,
  -1.0, -1.0,
  -1.0, -1.0,
  1.0,  1.0,
  1.0, -1.0,
])
// 创建并上传顶点缓冲（只有位置一种属性，布局最简单）
const vbo = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
// 位置属性指针：每次 2 个 float，紧密排列 → stride=0, offset=0
const posLoc = gl.getAttribLocation(program, 'a_position')
gl.enableVertexAttribArray(posLoc)
gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

// ---- 获取 uniform 位置：必须在 useProgram 之后 ----
// 返回句柄供 uniform* 系列写入；名字拼错/被优化掉会返回 null（静默失效）
const timeLoc = gl.getUniformLocation(program, 'u_time')
const offsetLoc = gl.getUniformLocation(program, 'u_offset')
const colorALoc = gl.getUniformLocation(program, 'u_colorA')
const colorBLoc = gl.getUniformLocation(program, 'u_colorB')
const biasLoc = gl.getUniformLocation(program, 'u_mixBias')

// ---- 参数支持：bias 控制渐变偏移，speed 控制流动速度 ----
// PARAMS/onParamChange 由 demo 沙箱注入
let mixBias = 0
let flowSpeed = 1

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    mixBias = (PARAMS.bias ?? 50) / 100 - 0.5   // 0~100 映射到 -0.5~0.5
    flowSpeed = PARAMS.speed ?? 1
  }
}
// 启动时应用一次初始参数
applyParams()
// 注册滑块变化回调，参数变化时重新读取
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环：每帧更新 uniform → 清屏 → 绘制
function render() {
  requestAnimationFrame(render)
  // performance.now() 毫秒 → 秒（*0.001），得到连续递增的时间
  const time = performance.now() * 0.001

  // 每帧更新 uniform —— 这就是 CPU → GPU 的数据通道
  // uniform1f 写 float；乘 flowSpeed 让"流动速度"参数缩放时间流速
  gl.uniform1f(timeLoc, time * flowSpeed)
  // uniform2f 写 vec2：x/y 各用不同频率的正余弦，形成缓慢的圆形漂移
  gl.uniform2f(offsetLoc, Math.sin(time * 0.7) * 0.15, Math.cos(time * 0.5) * 0.1)
  // uniform3f 写 vec3 颜色（注意分量在 0~1，不是 0~255）
  gl.uniform3f(colorALoc, 0.10, 0.30, 0.55)   // 深蓝
  gl.uniform3f(colorBLoc, 0.95, 0.50, 0.20)   // Three.js 橙
  // 渐变偏移（由面板 bias 滑块算出的 -0.5~0.5）
  gl.uniform1f(biasLoc, mixBias)

  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.04, 0.06, 0.10, 1.0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  // 6 个顶点 = 2 个三角形，铺满全屏；片元着色器负责所有着色
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

// 窗口变化时同步画布尺寸（正方形，取较短边 - 40）
window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  canvas.width = s
  canvas.height = s
})

// 画布挂载与居中样式（展示用）
document.body.appendChild(canvas)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
document.body.style.minHeight = '100vh'
// 启动渲染循环
render()
`.trim()

export const ch01: IChapter = {
  id: 'ch01',
  title: '第一章：WebGL 基础',
  description: '从原生 WebGL 理解 GPU 渲染管线本质',
  icon: 'Cpu',
  sections: [
    {
      id: 'ch01-sec01',
      title: '1.1 渲染管线概述',
      chapterId: 'ch01',
      content: `## 什么是渲染管线？

渲染管线（Rendering Pipeline）是 GPU 将 **3D 顶点数据** 转化为 **屏幕像素** 的完整流程。它像一条工厂流水线：每个阶段处理完把结果交给下一个阶段，任何一步卡住或者出错，最终的画面都会出问题。

先用一个生活化的类比建立直觉：想象你要把一张 3D 场景"印刷"到屏幕上——

1. 你先准备一份**零件清单**（顶点数据：位置、颜色、法线……）
2. **排版员**（顶点着色器）把每个零件按相机视角摆到正确的位置
3. **描线员**（图元装配）把零件按顺序连成三角形
4. **填色员**（光栅化 + 片元着色器）把每个三角形内部填满一个个像素
5. 最后**装订成册**（帧缓冲），一次印刷完成

GPU 的强大之处在于：排版员有几千个同时工作，填色员有几千个同时工作。这就是为什么 GPU 特别擅长"对大量数据做同样的运算"。

### 管线全景图

\`\`\`text
 顶点数据          顶点着色器         图元装配/光栅化        片元着色器        输出合并
 (CPU 传入)      (每顶点 1 次)      (三角形→片元)        (每片元 1 次)     (测试+混合)
┌────────┐      ┌──────────┐      ┌──────────────┐      ┌──────────┐     ┌─────────┐
│position│ ───▶ │ 矩阵变换  │ ───▶ │  把三角形切成  │ ───▶ │ 计算颜色  │ ──▶ │ 深度测试 │
│color   │      │ 裁剪空间  │      │  一个个片元    │      │ 光照纹理  │     │ 模板测试 │
│normal  │      │ 坐标输出  │      │  (插值 varying)│     │ 雾/透明度 │     │ Alpha混合│
│uv ...  │      └──────────┘      └──────────────┘      └──────────┘     └────┬────┘
└────────┘                                                                ▼
                                                                        屏幕/帧缓冲
\`\`\`text

#### 各阶段详解

**1. 顶点数据（Vertex Data）**

你在 CPU 侧准备的原始材料，通常以 \`Float32Array\` 的形式通过缓冲区上传到 GPU 显存。每个顶点可以携带多个"属性"（attribute）：位置（vec3）、颜色（vec3）、法线（vec3）、纹理坐标（vec2）……它们如何排布，正是 1.3 节要深入的内容。

**2. 顶点着色器（Vertex Shader）**

一段你写的 GLSL 程序，**对每个顶点执行一次**。它的核心职责是把顶点从"模型空间"变换到"裁剪空间"（一个 2×2×2 的标准立方体范围），伪代码：

\`\`\`glsl
gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
\`\`\`text

这一行就是 Three.js 中物体 position/rotation/scale、相机位置、相机投影参数共同作用的地方。

**3. 图元装配与光栅化（Primitive Assembly & Rasterization）**

顶点着色器处理完后，GPU 把每 3 个顶点组装成一个三角形（图元），然后计算这个三角形覆盖了屏幕上哪些像素，为每个被覆盖的像素生成一个**片元（fragment）**。同时，顶点上携带的 varying 变量（如颜色）会在三角形内部**线性插值**——这就是三角形渐变色的由来。

**4. 片元着色器（Fragment Shader）**

另一段你写的 GLSL 程序，**对每个片元执行一次**，输出最终颜色。光照计算（Phong/PBR）、纹理采样、雾效都在这里发生。注意片元 ≠ 像素：片元还要经过下一阶段的各种测试才可能成为像素。

"对每个片元执行一次"到底是什么感觉？下面这个极小 demo 里，几何体只是一块铺满画布的四边形，流动的同心圆环完全由片元着色器根据**每个像素自己的坐标**算出来——这就是片元着色器的威力：

\`\`\`demo
ch01-demo-fragment
\`\`\`

**5. 输出合并（Output Merger）**

深度测试（谁在前谁在后）、模板测试、Alpha 混合（透明物体）都在这里完成，最终颜色写入帧缓冲（framebuffer），显示到屏幕上。

输出合并阶段最核心的开关就是深度测试。下面这个 demo 故意**先画近处方块、再画远处方块**：开启深度测试时远的被正确遮挡；关掉它，后画的会盖住先画的——这就是没有深度缓冲时"画家算法"的错误：

\`\`\`demo
ch01-demo-depth
\`\`\`

### 关键 API 对照表

| Three.js 概念 | 对应管线阶段 | 底层 WebGL API |
|---|---|---|
| \`BufferGeometry\` | 顶点数据准备 | \`createBuffer\` / \`bufferData\` / \`vertexAttribPointer\` |
| \`Material\` + \`onBeforeCompile\` | 顶点/片元着色器 | \`createShader\` / \`compileShader\` / \`linkProgram\` |
| \`Mesh.position/rotation/scale\` | 顶点着色器的模型矩阵 | \`uniformMatrix4fv\` 传入 uniform |
| \`Camera\` | 视图/投影矩阵 | 同上，也是 uniform |
| \`renderer.render(scene, camera)\` | 整条管线执行 | \`drawArrays\` / \`drawElements\` |
| \`renderer.setClearColor\` | 帧缓冲清屏 | \`clearColor\` / \`clear\` |
| \`WebGLRenderer({ antialias: true })\` | 光栅化阶段抗锯齿 | 创建 context 时的 \`antialias\` 选项（MSAA） |

### 逐段阅读主演示代码

主演示 用 Three.js 渲染一个旋转立方体 + 线框，恰好覆盖了整条管线的可见效果：

- \`new THREE.BoxGeometry(1.5, 1.5, 1.5)\` —— 生成了 24 个顶点（每面 4 个）+ 36 个索引，这就是"顶点数据"阶段。BoxGeometry 内部就是 BufferGeometry + 顶点缓冲 + 索引缓冲。
- \`MeshPhongMaterial\` —— Three.js 已经帮你写好了 Phong 光照的顶点/片元着色器，你传的 \`color\`、\`shininess\` 会被编译成 shader 里的 uniform。
- \`AmbientLight\` / \`DirectionalLight\` —— 灯光数据同样以 uniform 形式进入片元着色器参与光照计算。
- \`renderer.render(scene, camera)\` —— 每调用一次，整条管线从头到尾完整跑一遍：上传矩阵 → 顶点变换 → 光栅化 → 光照 → 写帧缓冲。

### 常见坑与排障

理解管线后，很多"玄学问题"都能定位到具体阶段：

| 症状 | 可能的管线阶段 | 排查方向 |
|---|---|---|
| 物体完全不显示 | 顶点着色器 | 矩阵是否错误？裁剪空间坐标是否超出 [-1,1]？near/far 是否把物体裁掉了？ |
| 画面撕裂/三角形穿插 | 输出合并 | 深度测试是否开启（WebGL 默认需要 \`gl.enable(gl.DEPTH_TEST)\`）？ |
| 颜色不对/全黑 | 片元着色器 | 法线方向是否正确？灯光强度为 0？varying 是否忘记赋值？ |
| 模型边缘锯齿严重 | 光栅化 | 是否开启 MSAA（antialias）？后处理通道可能使其失效 |
| 顶点多时卡顿 | 顶点阶段瓶颈 | 减面 / 合并 draw call / 使用索引绘制复用顶点 |
| 全屏渐变/后处理卡顿 | 片元阶段瓶颈 | 片元着色器越复杂、覆盖像素越多越慢，考虑降分辨率 |

> 💡 **小贴士**：把主演示的"线框显示"打开，你看到的就是图元装配阶段的产物——立方体被切成了 12 个三角形。Three.js 的 \`wireframe: true\` 本质上就是让 GPU 画三角形的边而不是填充面。

### 练习与实验

> 🎯 **练习 1**：把 demo 中 \`BoxGeometry\` 换成 \`THREE.SphereGeometry(1, 8, 6)\`，打开线框，数一数球面被切成了多少个三角形。再换成 \`(1, 32, 24)\` 对比顶点数量的变化——这直接决定顶点阶段的工作量。

> 🎯 **练习 2**：把"高光大小"参数从 1 拉到 200，观察立方体表面高光斑的变化。\`shininess\` 正是 Phong 片元着色器中的一个 uniform：它控制镜面反射项的集中程度。

> 🔬 **实验**：把 \`MeshPhongMaterial\` 换成 \`MeshBasicMaterial\`（不接受光照），画面会变成纯色。因为 Basic 材质的片元着色器里根本没有光照计算——同一个几何体，不同的着色器，结果完全不同。这正是"管线可编程"的含义。

下一节，我们将抛开 Three.js，用 100 多行原生 WebGL 代码亲手画一个三角形，把这条管线的每一环都摸一遍。`,
      demoCode: PIPELINE_CODE,
      params: [
        { key: 'rotSpeed', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
        { key: 'cubeSize', label: '立方体大小', min: 0.5, max: 2.5, step: 0.1, default: 1.5, group: '几何体' },
        { key: 'isWireframe', label: '线框显示', min: 0, max: 1, step: 1, default: true, group: '显示' },
        { key: 'shininess', label: '高光大小', min: 1, max: 200, step: 5, default: 100, group: '材质' },
      ],
      difficulty: 1,
      estimatedMinutes: 20,
    },
    {
      id: 'ch01-sec02',
      title: '1.2 原生 WebGL 画三角形',
      chapterId: 'ch01',
      content: `## 原生 WebGL 有多底层？

用原生 WebGL 画一个彩色三角形，你需要手动完成：

1. **写顶点着色器** —— GLSL 代码，计算每个顶点的裁剪空间坐标
2. **写片元着色器** —— GLSL 代码，计算每个像素的颜色
3. **编译着色器** —— 创建 shader 对象、源码、编译、链接成 program
4. **创建顶点缓冲区** —— 把顶点数据塞进 GPU 显存
5. **绑定属性指针** —— 告诉 GPU 怎么解析缓冲区里的数据
6. **清屏 + 绘制** —— 调用 \`drawArrays\` 触发绘制

Three.js 里一行 \`renderer.render(scene, camera)\` 背后，就是这六件事。

### 概念直觉：WebGL 是一台"需要编程的绘图机"

把 GPU 想象成一台高性能绘图机，但它只认识两样东西：

- **缓冲区（buffer）**：一长串数字，放在显存里，机器不知道数字的含义
- **着色器程序（program）**：你写的两段小程序（顶点 + 片元），告诉机器怎么解读数字、怎么上色

你的工作就是把数字塞进去、把程序装上去、按下启动键（\`drawArrays\`）。

### 底层原理剖析

#### 裁剪空间：没有相机，没有矩阵

原生 WebGL 里**没有任何内置相机**。顶点着色器输出的 \`gl_Position\` 直接就是裁剪空间坐标：x/y/z 都在 [-1, 1] 之间，x 向右、y 向上、原点在画布中心。主演示 中顶点 \`(0, 0.7)\` 就是"中间偏上"。\`vec4(a_position, 0.0, 1.0)\` 中的两个补位：z = 0 表示深度居中，w = 1 是齐次坐标缩放因子（w ≠ 1 时 GPU 会先除以 w，这是透视投影的实现基础）。

Three.js 的 PerspectiveCamera 所做的，本质就是生成一个矩阵，把 3D 世界坐标变换到这个 [-1, 1] 空间——矩阵乘法代替了你手写坐标。

裁剪空间的边界是硬边界，超出即被丢弃。拖动下面 demo 的 z 滑块，亲手把三角形推出 [-1, 1]：

\`\`\`demo
ch01-demo-clipz
\`\`\`

#### GLSL：着色器语言速览

\`\`\`glsl
// 顶点着色器（右例）
attribute vec2 a_position;   // attribute：每个顶点各自不同，来自缓冲区
attribute vec3 a_color;
varying vec3 v_color;        // varying：顶点写、片元读，中间自动插值
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);  // 内置输出：裁剪空间位置
  v_color = a_color;          // 传出颜色，光栅化阶段插值
}

// 片元着色器（右例）
precision mediump float;      // 精度声明（移动端必需）
varying vec3 v_color;         // 类型与名字必须与顶点端一致
void main() {
  gl_FragColor = vec4(v_color, 1.0);  // 内置输出：RGBA 颜色
}
\`\`\`text

三角形内部那渐变的颜色就是 varying 插值的结果：3 个顶点分别是玫红/蓝/青绿，光栅化时每个片元按重心坐标加权混合三个顶点的颜色。

#### 着色器编译流程

\`\`\`text
源码字符串 ──createShader──▶ shader 对象 ──shaderSource──▶ 装载源码
       ──compileShader──▶ 编译 ──┐
                                  ├─attachShader × 2 ──▶ program ──linkProgram──▶ 可执行
\`\`\`text

这与 C 语言的"编译 → 链接"完全同构：顶点/片元着色器是两个"目标文件"，program 是链接出的"可执行文件"，\`useProgram\` 相当于"加载运行"。

### 关键 API 表

| API | 作用 | 易错点 |
|---|---|---|
| \`canvas.getContext('webgl')\` | 获取 WebGL 上下文 | 返回 null 说明浏览器不支持或 context 已创建为 '2d' |
| \`gl.createShader(type)\` | 创建着色器对象 | type 必须是 \`VERTEX_SHADER\` / \`FRAGMENT_SHADER\` |
| \`gl.compileShader(sh)\` | 编译 GLSL 源码 | 编译失败**不会抛异常**，要主动查 \`getShaderParameter(sh, gl.COMPILE_STATUS)\` |
| \`gl.linkProgram(prog)\` | 链接两个着色器 | varying 名字不一致会链接失败 |
| \`gl.createBuffer()\` / \`bufferData\` | 创建并填充显存缓冲 | 必须先 \`bindBuffer\` 指定目标（ARRAY_BUFFER / ELEMENT_ARRAY_BUFFER） |
| \`gl.vertexAttribPointer(...)\` | 告诉 GPU 如何解析缓冲区 | stride/offset 单位是**字节**，不是元素个数 |
| \`gl.drawArrays(mode, first, count)\` | 执行绘制 | count 是顶点数不是三角形数；顺序必须是逆时针（正面） |

### 代码逐段讲解

主演示代码是完整的可运行原生 WebGL 程序，逐段对应流程：

**① 准备画布与上下文** —— \`canvas.getContext('webgl')\` 拿到 \`gl\` 对象，之后所有操作都通过它完成。

**② 着色器源码** —— 两段 GLSL 字符串。注意顶点着色器没有做任何矩阵变换，直接把 2D 坐标塞进裁剪空间。

**③ compileShader + linkProgram** —— 把源码编译、链接成 \`program\`，再 \`useProgram\` 切换为当前程序（同"选中画笔"）。

**④ 顶点数据与交错布局** —— \`vertices\` 数组存储了 3 个顶点，每个顶点包含 5 个值：\`x, y, r, g, b\`。位置和颜色**交替存放在同一个缓冲区**里，这就是**顶点属性**与"交错布局（interleaved）"的概念，1.3 节会专门展开。

**⑤ vertexAttribPointer：教 GPU 读表** —— \`gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, stride, 0)\` 的意思是：

- 从缓冲区偏移 0 字节的位置开始读
- 每次读 2 个 float（即 x, y）
- 每读完一组，前进 \`stride = 5 * 4 = 20\` 字节（跳到下一个顶点的起始位置）

而颜色属性 \`offset = 2 * 4 = 8\` 字节——先跳过 x, y 两个 float 再读 3 个 float。**单位是字节**，一个 float 占 4 字节，这是最常见的计算错误来源。

**⑥ 清屏 + 绘制** —— \`clearColor\` 设定底色，\`clear\` 用底色填满帧缓冲，\`drawArrays(gl.TRIANGLES, 0, 3)\` 告诉 GPU：用缓冲区里从第 0 个开始的 3 个顶点，组装成三角形并绘制。

### 常见坑与排障

- **画不出任何东西（黑屏）**：按顺序检查——context 是否为 null？shader 编译是否成功？program 链接状态？attribute 位置是否为 -1（名字拼错）？顶点坐标是否超出 [-1,1]？
- **颜色显示为纯色**：varying 在顶点端忘了赋值，或顶点/片元两端 varying 声明不一致。
- **三角形"消失了一半"**：WebGL 默认开启背面剔除吗？——默认**关闭**（WebGL1 默认不剔除），但如果开启了 \`gl.enable(gl.CULL_FACE)\`，顶点顺时针绕向的三角形会被当作背面剔除。
- **提示 attribute 未使用被优化**：如果顶点着色器里没用某个 attribute，驱动会把它优化掉，\`getAttribLocation\` 返回 -1，调用 \`enableVertexAttribArray(-1)\` 会报错。

> 💡 **小贴士**：原生 WebGL 的所有"设置"（clearColor、绑定的 buffer、当前 program）都是**全局状态**——设置一次持续生效，直到你改它。这就是所谓"状态机模型"。想看更系统的总结，见本章 1.5 节之后的扩展阅读与后续小节。

### Three.js 帮你做了什么？

学完原生，你会发现 Three.js 的价值：

- 自动编译 shader（你只需要选 material）
- 自动管理 BufferGeometry（你只需要传参数）
- 自动处理矩阵变换（你只需要设 position/rotation/scale）
- 自动设置 attribute 指针、uniform 上传、深度测试……

> 🔬 **实验**：试着把主演示里的顶点位置数据改一改（比如把 \`0.7\` 改成 \`0.2\`），看看三角形怎么变；再改一个顶点的 RGB 值观察渐变变化。这就是「操作顶点数据」的最底层形式——你在直接编辑进入管线的原材料。

不想跳到主演示？下面这个极简版就在正文里——直接改 \`vertices\` 数组里的 6 个数字，三角形立刻变形：

\`\`\`demo
ch01-demo-lin
\`\`\`

> 🎯 **练习**：给 \`vertices\` 增加第 4 个顶点（梯形），并把 \`drawArrays(gl.TRIANGLES, 0, 3)\` 改成 \`drawArrays(gl.TRIANGLE_FAN, 0, 4)\`，看看扇形图元如何把 4 个顶点拆成 2 个三角形。图元类型的系统总结在 1.4 节。`,
      demoCode: TRIANGLE_CODE,
      difficulty: 2,
      estimatedMinutes: 30,
    },
    {
      id: 'ch01-sec03',
      title: '1.3 顶点属性与缓冲区：stride 与 offset',
      chapterId: 'ch01',
      content: `## 缓冲区：GPU 眼中的"一串数字"

上一节我们提到：顶点数据是一个 \`Float32Array\`，通过 \`bufferData\` 上传到 GPU。但对 GPU 来说，缓冲区就是**一段连续的字节**，它并不知道哪里是位置、哪里是颜色。你必须用 \`gl.vertexAttribPointer\` 亲自"教"它如何切分这段数据。

本节深入两个关键参数：**stride（步长）** 与 **offset（偏移）**，以及两种经典的顶点数据组织方式。

### 概念直觉：一栋宿舍楼

把缓冲区想象成一栋宿舍楼：

- 每个顶点住一个"套房"，套房里依次是：卧室（x, y）、客厅（r, g, b）
- **stride** = 一套房的总面积（字节数）——走亲访友时跨一整套房
- **offset** = 从楼门口走到第一个房间门的距离——找位置属性从 0 开始，找颜色属性要先跳过卧室

### 底层原理：内存布局图解

交错布局（interleaved，主演示 默认模式）：

\`\`\`text
字节:    0    4    8   12   16   |  20   24   28   32   36  |  40 ...
       ┌────位置────┬────颜色────┐┌────位置────┬────颜色────┐
       │ x0   y0   │ r0   g0  b0││ x1   y1   │ r1   g1  b1││ ...
       └───────────▲───────────┘└───────────▲────────────┘
     offset=0      │        offset=8 (2*4)  │
  位置属性 ◀───────┘       颜色属性 ◀────────┘
  stride = 5 个 float × 4 字节 = 20 字节（两个属性共用同一个 stride）
\`\`\`text

分离布局（separate，切换参数后）：

\`\`\`text
缓冲区 A（只放位置）: [x0 y0  x1 y1  x2 y2]        stride = 0, offset = 0
缓冲区 B（只放颜色）: [r0 g0 b0  r1 g1 b1 ...]     stride = 0, offset = 0
\`\`\`text

\`stride = 0\` 是一个语法糖，表示"数据紧密排列，步长就等于 size × 类型大小"。

算错 stride 是什么样子？下面这个 demo 默认一切正常，把"步长正确"切到 0——它故意**忘记乘 4**（stride 用 16 而不是 20），GPU 立刻把缓冲区读串行，三角形碎成乱码。黑屏/花屏正是理解 stride 的最好教材：

\`\`\`demo
ch01-demo-stride
\`\`\`

### 两种布局怎么选？

| 维度 | 交错布局 | 分离布局 |
|---|---|---|
| 缓冲区数量 | 1 个（或少数几个） | 每种属性 1 个 |
| 缓存友好度 | 高——一个顶点的所有属性在同一片内存 | 低——GPU 要跳着读多个缓冲区 |
| 动态更新 | 难——改一个属性要重传交错块 | 易——只更新目标属性的缓冲区 |
| Three.js 对应 | \`InterleavedBufferAttribute\` | \`BufferAttribute\`（默认） |
| 典型场景 | 静态模型（大多游戏引擎的选择） | 频繁改动画数据、后期处理 pass |

\`vertexAttribPointer\` 完整签名：

\`\`\`js
gl.vertexAttribPointer(location, size, type, normalized, stride, offset)
//                     ▲属性槽  ▲几个分量  ▲数据类型  ▲是否归一化  ▲步长(字节) ▲起始偏移(字节)
\`\`\`text

### Three.js 中的对应物

Three.js 的 \`BufferGeometry\` 默认用分离布局，属性按名字组织：

\`\`\`js
const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
\`\`\`text

而所有内置几何体（BoxGeometry 等）内部自动帮你完成了"创建缓冲 → 设置指针 → 上传数据"的全过程。你还可以这样查看一个几何体的顶点结构：

\`\`\`js
const geo = new THREE.BoxGeometry(1, 1, 1)
console.log(geo.attributes.position.count)   // 24（每面 4 顶点）
console.log(geo.attributes.normal.count)     // 24
console.log(geo.index.count)                 // 36（12 个三角形 × 3）
\`\`\`text

### 常见坑与排障

- **stride/offset 忘记乘 4**：参数单位是**字节**。\`vertexAttribPointer(loc, 2, gl.FLOAT, false, 5, 2)\` 是错的，正确写法是 \`(loc, 2, gl.FLOAT, false, 5 * 4, 2 * 4)\`。
- **画出的图形"错位、碎片化"**：九成是 stride 或 offset 算错，GPU 把颜色字节当成了位置坐标。
- **换了缓冲区但指针没变**：\`vertexAttribPointer\` 记录的是"**调用那一刻绑定的缓冲区**"。之后重新 \`bindBuffer\` 到别的缓冲，旧的属性指针仍然指向原缓冲——每帧动态切换缓冲时必须重新调用 \`vertexAttribPointer\`（主演示 的 \`setupPointers()\` 每帧都执行，就是这个原因）。
- **颜色出现奇怪的负值/超界**：数据用 \`Int8Array\` / \`Uint8Array\` 存却没设 \`normalized = true\`，0~255 会被当作原始数值参与计算。

> 🔬 **实验**：拖动右侧预览"布局模式"参数在 1（交错）/ 2（分离）之间切换——**画面完全一样**。两种只是数据组织方式不同，最终顶点着色器读到的数据一致。再调大"旋转速度"，确认两种布局下动画都正常。

> 🎯 **练习**：给右侧预览 \`interleaved\` 数组再塞一个属性（如每顶点 1 个 float 的"大小"），把 stride 从 20 改成 24，颜色 offset 改到 8，新属性 offset 设为 20，并在顶点着色器中声明 \`attribute float a_size\`。改错了不要紧——黑屏/花屏正是理解 stride 的最好教材。`,
      demoCode: BUFFER_CODE,
      params: [
        { key: 'layout', label: '布局模式(1交错/2分离)', min: 1, max: 2, step: 1, default: 1, group: '缓冲区' },
        { key: 'rotSpeed', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 0, group: '动画' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch01-sec04',
      title: '1.4 图元类型与索引绘制',
      chapterId: 'ch01',
      content: `## GPU 只会画点、线和三角形

无论多么复杂的模型——一艘飞船、一个角色——在 GPU 眼里都是**一堆三角形**。WebGL 提供的图元（primitive）类型屈指可数：

| 图元类型 | 说明 | 每 n 个顶点产出 |
|---|---|---|
| \`gl.POINTS\` | 独立的点（可设点大小） | 每顶点 1 个点 |
| \`gl.LINES\` | 独立线段 | 每 2 顶点 1 条线 |
| \`gl.LINE_STRIP\` | 折线（首尾相连依次） | n 顶点 n-1 条线 |
| \`gl.LINE_LOOP\` | 闭合折线 | n 顶点 n 条线 |
| \`gl.TRIANGLES\` | 独立三角形（最常用） | 每 3 顶点 1 个三角形 |
| \`gl.TRIANGLE_STRIP\` | 三角带 | n 顶点 n-2 个三角形 |
| \`gl.TRIANGLE_FAN\` | 三角扇（绕第一个顶点） | n 顶点 n-2 个三角形 |

TRIANGLE_STRIP 为什么高效？画 4 个连续三角形只需 6 个顶点（而非 12 个），顶点着色器少执行一半：

\`\`\`text
TRIANGLE_STRIP 顶点 v0 v1 v2 v3 v4 v5：
  (v0,v1,v2) (v2,v1,v3)* (v2,v3,v4) (v4,v3,v5)*   ← * 处 GPU 自动翻转绕向
\`\`\`text

FAN 的妙处在于"所有三角形共享第 0 个顶点"。下面这个 demo 用「中心 + 圆周 n 点」一份顶点表画任意正多边形：拖动边数从 3 一路拉到 32，看着三角形逐渐变成圆——顶点数据的组织方式始终没变：

\`\`\`demo
ch01-demo-fan
\`\`\`

### 索引绘制：解决"顶点复用"问题

画一个正方形需要 2 个三角形 = 6 个顶点，但正方形其实只有 **4 个角**。如果用 \`drawArrays\`，对角线上的 2 个顶点数据要重复存放两份。一个真实角色模型有上万顶点、每个顶点携带位置/法线/UV 共 8+ 个 float，重复浪费的显存和顶点计算是惊人的。

**索引绘制（indexed drawing）** 的思路：顶点表只存一份，另建一张**索引表**记录"第几个三角形用了哪几个顶点编号"：

\`\`\`text
顶点表（4 个顶点，无重复）        索引表（2 个三角形，引用顶点编号）
┌─────────────────┐            ┌──────────────────┐
│ 0: 左上 (x,y,rgb)│            │ 三角形 A: 0, 1, 2 │
│ 1: 右上           │            │ 三角形 B: 2, 1, 3 │
│ 2: 左下           │            └──────────────────┘
│ 3: 右下           │  ◀─── 索引值就是"顶点表下标"
└─────────────────┘
\`\`\`text

对应的 WebGL 调用差异：

| | 数组绘制 | 索引绘制 |
|---|---|---|
| 绘制调用 | \`gl.drawArrays(mode, first, count)\` | \`gl.drawElements(mode, count, indexType, offset)\` |
| 索引存放 | 不需要 | 单独的 \`ELEMENT_ARRAY_BUFFER\` 缓冲 |
| 索引类型 | — | \`UNSIGNED_BYTE\`（≤256 顶点）/ \`UNSIGNED_SHORT\`（≤65536）/ \`UNSIGNED_INT\`（WebGL1 需扩展） |
| Three.js 对应 | 少用 | \`geometry.index\`（内置几何体全是索引绘制） |

Three.js 中你可以直接验证：

\`\`\`js
const geo = new THREE.BoxGeometry(1, 1, 1)
geo.index.count      // 36 = 12 个三角形 × 3 个索引
geo.attributes.position.count  // 24 个顶点（每面 4 个，8 个"角"被拆成 24 份以携带不同法线）
\`\`\`text

注意：BoxGeometry 用了 24 而不是 8 个顶点——因为立方体每个面的法线不同，同一个"角"在 3 个面上需要 3 份不同法线。**属性决定顶点是否可合并**，这是模型制作的常识。

### 绕向（winding order）与背面剔除

WebGL 通过顶点在屏幕上的**绕向**区分正面/背面：默认逆时针（CCW）为正面。开启 \`gl.enable(gl.CULL_FACE)\` 后背面三角形直接被跳过，可省一半片元计算。索引表 \`(0,1,2)\` 与 \`(0,2,1)\` 绕向相反——写错顺序 + 开剔除 = 三角形消失。

### 常见坑与排障

- **drawElements 报 INVALID_OPERATION**：忘了绑定 ELEMENT_ARRAY_BUFFER，或 offset/count 超出索引范围。
- **用 UNSIGNED_SHORT 但顶点超过 65535****（WebGL1）**：索引溢出，需拆分模型或启用 \`OES_element_index_uint\` 扩展。
- **三角形随机消失**：开了背面剔除但绕向混乱（建模软件导出时绕向不统一）。
- **LINES 模式画不出对角线**：\`gl.LINES\` 每 2 个索引成一条线，与 TRIANGLES 的索引组织不同——主演示 线框模式专门为边重新组织了一份 \`edgeIndices\`。

> 🔬 **实验**：右侧预览"绘制模式"参数切换 TRIANGLES / LINES / POINTS 三种图元——同一份顶点缓冲，不同图元类型，完全不同的画面。这正是"图元装配"阶段在发挥作用。

> 🎯 **练习 1**：把右侧预览 \`indices\` 中三角形 B 改为 \`2, 3, 1\`（换一种逆时针写法），确认画面不变——同一绕向下顶点顺序轮换不影响结果。再故意改成 \`1, 2, 3\`（顺时针），想象如果开启了 CULL_FACE 会发生什么。

> 🎯 **练习 2**：把 4 顶点 + 索引的正方形改写成 4 顶点的 \`TRIANGLE_FAN\` 绘制（\`drawArrays(gl.TRIANGLE_FAN, 0, 4)\`，顶点顺序改为 左上→右上→右下→左下），达到同样的画面。什么时候 FAN 比 STRIP 顺手？画圆锥侧面、圆形顶盖时。`,
      demoCode: DRAW_ELEMENTS_CODE,
      params: [
        { key: 'mode', label: '绘制模式(1面/2线/3点)', min: 1, max: 3, step: 1, default: 1, group: '图元' },
        { key: 'rotSpeed', label: '旋转速度', min: 0, max: 3, step: 0.1, default: 0.5, group: '动画' },
        { key: 'pointSize', label: '点大小', min: 2, max: 30, step: 1, default: 10, group: '图元' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch01-sec05',
      title: '1.5 Uniform 与 varying：着色器的数据通道',
      chapterId: 'ch01',
      content: `## 着色器如何拿到数据？

着色器是运行在 GPU 上的程序，它无法访问 JS 变量、无法调用 \`fetch\`。GLSL 中所有外部数据只有三条进入通道，加上一条顶点→片元的内部通道：

| 限定符 | 方向 | 作用域 | 典型用途 |
|---|---|---|---|
| \`attribute\` | 缓冲区 → 顶点着色器 | **每个顶点**不同 | 位置、法线、颜色、UV |
| \`uniform\` | CPU → 顶点/片元着色器 | **一次绘制内**所有顶点/片元共享 | 变换矩阵、时间、灯光参数 |
| \`varying\` | 顶点着色器 → 片元着色器 | 每顶点写入，**片元阶段插值** | 插值颜色、插值法线、插值 UV |
| \`sampler2D\` | CPU → 片元着色器（也属 uniform） | 全局 | 纹理贴图 |

一句话记忆：**attribute 逐顶点变化，uniform 全局一致，varying 越界插值**。

### uniform：CPU 与 GPU 的每帧对话

"uniform（制服）"这个名字的含义是"统一/不变"——在一次 \`drawArrays\`/\`drawElements\` 调用内，它的值对所有顶点和片元都相同。JS 侧的使用套路固定：

\`\`\`js
// 1. 查询位置（返回一个整数句柄，找不到返回 null）
const loc = gl.getUniformLocation(program, 'u_time')
// 2. 写入数据（类型必须严格匹配 GLSL 声明）
gl.uniform1f(loc, 3.14)          // float
gl.uniform2f(loc, 1.0, 2.0)      // vec2
gl.uniform3f(loc, 1, 0, 0)       // vec3（颜色/方向光）
gl.uniform4f(loc, 1, 0, 0, 1)    // vec4
gl.uniformMatrix4fv(loc, false, m) // mat4（模型/视图/投影矩阵，Three.js 内部每帧都在做）
\`\`\`text

注意 \`gl.uniform*\` 影响的是"**当前 useProgram 选中的程序**"，且值会一直保留到下次修改——不必每帧重传不变化的 uniform（但每帧重传也没错，只是多花一点带宽）。

下面这个极小 demo 只做一件事：每帧 \`uniform1f\` 广播一次时间。顶点缓冲一次上传后永远不变，脉动缩放与颜色呼吸全部由着色器内的 \`sin(u_time)\` 算出——这正是 Three.js 里 \`mat.uniforms.u_time.value = t\` 的底层原型：

\`\`\`demo
ch01-demo-uniform-pulse
\`\`\`

Three.js 里你早就用过它，只是被封装了一层：

\`\`\`js
material.color.set(0xff8800)   // → 片元着色器 uniform vec3 diffuse
material.opacity = 0.5         // → uniform float opacity
renderer.render(...)           // → Three.js 自动 uniform3f 上传
\`\`\`text

自定义 \`ShaderMaterial\` 时则直接声明：

\`\`\`js
new THREE.ShaderMaterial({
  uniforms: {
    u_time: { value: 0 },                    // 每帧更新：mat.uniforms.u_time.value = t
    u_color: { value: new THREE.Color(0xff8800) },
  },
  vertexShader: \`...\`, fragmentShader: \`...\`,
})
\`\`\`text

### varying：光栅化器的免费插值

varying 的魔法发生在光栅化阶段：三角形三个顶点各写入一个值后，GPU 为三角形内部每个片元计算**重心坐标加权平均**：

\`\`\`text
顶点 A 输出 v = 1.0        ● A
顶点 B 输出 v = 0.0       / \\
                        / P  \\      P 处 v ≈ (A 的权重)×1.0 + (B 权重)×0 + (C 权重)×0
                       /______\\     权重 = P 相对各顶点的面积占比
                     ● B      ● C   （v 在 P 处 = A 对面的子三角形面积 / 总面积）
                     v = 0     v = 0
\`\`\`text

上一节三角形的渐变色、纹理映射、法线插值出的平滑光照（Phong shading），全部由这条通道实现。

一个高级变体：\`varying\` 默认是 perspective-correct 插值（按屏幕空间修正），保证贴在 3D 表面上的纹理在透视下保持直线——这是 GPU 硬件白送的，手动实现要除以 w。

### 常见坑与排障

- **\`getUniformLocation\` 返回 null**：uniform 名拼错；或该 uniform 在着色器里**声明了但完全没用**，被驱动优化掉了。null 传给 \`gl.uniform*\` 不会报错，只是静默失效——最难查的一类 bug。
- **类型不匹配**：GLSL 声明 \`vec3\` 但 JS 用了 \`uniform4f\` → GL_INVALID_OPERATION，数据不生效。
- **varying 名字/类型不一致**：顶点端 \`v_color\`（vec3）片元端写成 \`v_Color\` 或 vec4 → 链接失败，检查 \`getProgramParameter(program, gl.LINK_STATUS)\`。
- **忘记 useProgram 就设 uniform**：uniform 写进了别的程序（或报 INVALID_OPERATION）。
- **WebGL1 的 varying 数量有限**（一般 ≥8 个 vec4 槽位），声明太多会编译失败；Three.js 内置材质的着色器就为此精打细算。

> 🔬 **实验**：主演示 是一张由 varying 渐变 + uniform 动画驱动的"渐变画布"：拖动"渐变偏移"，观察 \`u_mixBias\`（uniform）如何整体平移由 \`v_blendFactor\`（varying 插值）生成的上下渐变；调大"流动速度"看 \`u_time\` 驱动的波形起伏。两种变量的分工一目了然。

> 🎯 **练习 1**：把片元着色器中的 \`mix(u_colorA, u_colorB, t)\` 改成 \`mix(u_colorB, u_colorA, t)\`，渐变方向反转——体会 uniform 值与 GLSL 逻辑的配合。

> 🎯 **练习 2**：给顶点着色器再加一个 \`uniform vec2 u_repeat\`，让 \`v_blendFactor = fract(a_position.x * u_repeat.x)\`，把渐变变成条纹。完成后你就掌握了"数据可视化着色器"最核心的两招：uniform 控制参数、varying 传几何信息。

> 💡 **小贴士**：学完本节，回头看 Three.js 报错 \`THREE.WebGLProgram: shader error\` 时就不会慌了——那多半是 GLSL 里 uniform/attribute 声明与 JS 侧传入的数据对不上。着色器数据通道这张表，值得贴在手边。`,
      demoCode: UNIFORM_CODE,
      params: [
        { key: 'bias', label: '渐变偏移 (%)', min: 0, max: 100, step: 1, default: 50, group: '渐变' },
        { key: 'speed', label: '流动速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
  ],
}
