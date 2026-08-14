import type { IInlineDemo } from './index'

// 第一章内嵌 demo（正文 ```demo 块引用）
export const ch01Demos: IInlineDemo[] = [
  {
    id: 'ch01-demo-lin',
    title: '试试改顶点坐标：三角形变形',
    code: `// 最小原生 WebGL 三角形：试着改下面的顶点坐标，看形状怎么变
// 每个顶点 2 个坐标 (x, y)，范围 [-1, 1]（归一化设备坐标）
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)

const gl = canvas.getContext('webgl')

// 顶点着色器：把顶点坐标原样传给裁剪空间
const vs = \`
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
\`

// 片元着色器：所有片元统一输出橙色
const fs = \`
precision mediump float;
void main() {
  gl_FragColor = vec4(0.98, 0.45, 0.15, 1.0);
}
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}

const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// ★ 改这里：三个顶点的 x/y（默认是一个直角三角形）
const vertices = new Float32Array([
  -0.6, -0.5,   // 左下
   0.6, -0.5,   // 右下
   0.0,  0.6,   // 上
])

const buf = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, buf)
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)

const loc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(loc)
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

// 清屏为深空灰后绘制
gl.clearColor(0.043, 0.059, 0.102, 1)
gl.clear(gl.COLOR_BUFFER_BIT)
gl.drawArrays(gl.TRIANGLES, 0, 3)

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
`.trim(),
  },

  // ===== 1.1 渲染管线概述 =====
  {
    id: 'ch01-demo-fragment',
    title: '片元着色器逐像素着色：会流动的同心圆环',
    code: `// 最小 demo：只演示「片元着色器对每个像素执行一次」这一个概念
// 几何体只是一块铺满画布的四边形，所有视觉效果都由片元着色器
// 根据每个像素自己的坐标 (gl_FragCoord) 算出来 —— 没有任何纹理
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

// 顶点着色器：什么都不做，只把四边形铺满裁剪空间
const vs = \`
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
\`

// 片元着色器：这里是全部重点 —— gl_FragCoord 是当前片元的屏幕像素坐标
const fs = \`
precision mediump float;
uniform vec2 u_res;      // 画布尺寸（像素）—— 用于算中心点
uniform float u_time;    // 时间，驱动圆环向外流动
uniform float u_freq;    // ★ 试着改这里：环的密度（每像素多少相位）
void main() {
  vec2 center = u_res * 0.5;                       // 画布中心
  float d = length(gl_FragCoord.xy - center);      // 当前像素到中心的距离
  // 距离越远相位越大 → 同心环；减 time 让环向外"流动"
  float ring = sin(d * u_freq - u_time * 3.0) * 0.5 + 0.5;
  // 在 Three.js 橙与深蓝之间按环相位混色
  vec3 orange = vec3(0.95, 0.45, 0.15);
  vec3 navy = vec3(0.08, 0.15, 0.30);
  gl_FragColor = vec4(mix(navy, orange, ring), 1.0);
}
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// 两 个三角形拼成全屏四边形（这是顶点数据唯一做的事）
const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
const loc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(loc)
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

// uniform 句柄：u_res 传画布尺寸，u_time 每帧更新，u_freq 由面板控制
const resLoc = gl.getUniformLocation(prog, 'u_res')
const timeLoc = gl.getUniformLocation(prog, 'u_time')
const freqLoc = gl.getUniformLocation(prog, 'u_freq')

// ---- 参数支持（沙箱注入 PARAMS / onParamChange）----
let freq = 0.05
function applyParams() {
  if (typeof PARAMS !== 'undefined') freq = PARAMS.freq ?? 5
  // 面板值 5~25 映射成"每 100 像素几条环"的相位系数
  gl.uniform1f(freqLoc, freq / 100)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环：每帧只更新 u_time，几何体一动不动 —— 变的全在片元里
function frame() {
  requestAnimationFrame(frame)
  gl.uniform2f(resLoc, canvas.width, canvas.height)
  gl.uniform1f(timeLoc, performance.now() * 0.001)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'freq', label: '环密度', min: 5, max: 25, step: 0.5, default: 10, group: '圆环' },
    ],
  },
  {
    id: 'ch01-demo-depth',
    title: '深度测试：谁在前谁说了算',
    code: `// 最小 demo：只演示「输出合并阶段的深度测试」这一个概念
// 两个不同深度的正方形：青色的 z=-0.5（离我们远），橙色的 z=+0.5（近）
// 先画近的、后画远的 —— 开启深度测试后，远的依然被正确遮挡
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

const vs = \`
attribute vec2 aPos;
uniform float u_z;                 // 深度由 uniform 传入，两个方块共用几何
varying vec3 v_color;
uniform vec3 u_color;
void main() {
  gl_Position = vec4(aPos, u_z, 1.0);  // z 在 [-1,1] 内才不会被裁掉
  v_color = u_color;
}
\`
const fs = \`
precision mediump float;
varying vec3 v_color;
void main() { gl_FragColor = vec4(v_color, 1.0); }
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// 一个单位正方形（两个三角形），两个方块共用、只换 z 与颜色
const quad = new Float32Array([-0.45, -0.45, 0.45, -0.45, 0.45, 0.45, -0.45, -0.45, 0.45, 0.45, -0.45, 0.45])
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
const loc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(loc)
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

const zLoc = gl.getUniformLocation(prog, 'u_z')
const colorLoc = gl.getUniformLocation(prog, 'u_color')

// 画一个方块：设深度 + 颜色，往右下平移一点，画 6 个顶点
function drawSquare(z, r, g, b, ox, oy) {
  gl.uniform1f(zLoc, z)
  gl.uniform3f(colorLoc, r, g, b)
  // 用 scissor 太复杂，这里直接顶点偏移：重新上传偏移后的四边形
  const off = new Float32Array(quad.length)
  for (let i = 0; i < quad.length; i += 2) {
    off[i] = quad[i] + ox
    off[i + 1] = quad[i + 1] + oy
  }
  gl.bufferData(gl.ARRAY_BUFFER, off, gl.STATIC_DRAW)
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

// ---- 参数支持：深度测试开关（0=关 / 1=开）----
let depthOn = true
function applyParams() {
  if (typeof PARAMS !== 'undefined') depthOn = (PARAMS.isDepthTest ?? true)
  // 开/关深度测试（输出合并阶段的开关）
  if (depthOn) gl.enable(gl.DEPTH_TEST)
  else gl.disable(gl.DEPTH_TEST)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环：故意先画"近"的橙色，再画"远"的青色
// 深度测试开启时青色被正确挡住；关闭时后画的青色盖住橙色（画家算法的错误）
function frame() {
  requestAnimationFrame(frame)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  // 注意：开了深度测试就要连深度缓冲一起清
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  drawSquare(0.5, 0.95, 0.45, 0.15, 0.12, 0.10)   // 橙：z=+0.5 近，先画
  drawSquare(-0.5, 0.20, 0.80, 1.00, -0.12, -0.10) // 青：z=-0.5 远，后画
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'isDepthTest', label: '深度测试', min: 0, max: 1, step: 1, default: true, group: '输出合并' },
    ],
  },

  // ===== 1.2 原生 WebGL 画三角形 =====
  {
    id: 'ch01-demo-clipz',
    title: '亲手把三角形推出裁剪空间',
    code: `// 最小 demo：只演示「裁剪空间 z 范围 [-1,1]」这一个概念
// 三角形的 x/y 固定不动，拖动"顶点深度 z"把整个三角形推近/推远：
// z 超出 [-1,1] 的那一刻三角形被管线直接裁掉 —— 没有相机替你兜底
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

const vs = \`
attribute vec2 aPos;
attribute vec3 aColor;
uniform float u_z;              // 深度作为 uniform，面板滑块直接改它
varying vec3 vColor;
void main() {
  // z 超出 [-1,1] → 整个三角形在裁剪阶段被丢弃（黑屏）
  gl_Position = vec4(aPos, u_z, 1.0);
  vColor = aColor;
}
\`
const fs = \`
precision mediump float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// 交错布局：每顶点 [x, y, r, g, b]
const vertices = new Float32Array([
  -0.6, -0.5, 0.95, 0.45, 0.15,
   0.6, -0.5, 0.20, 0.85, 1.00,
   0.0,  0.6, 0.60, 0.30, 1.00,
])
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
const posLoc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(posLoc)
gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 20, 0)
const colLoc = gl.getAttribLocation(prog, 'aColor')
gl.enableVertexAttribArray(colLoc)
gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 20, 8)

const zLoc = gl.getUniformLocation(prog, 'u_z')

// ---- 参数支持：z 从 -1.5 拖到 1.5，观察 [-1,1] 之外的"消失" ----
function applyParams() {
  if (typeof PARAMS !== 'undefined') gl.uniform1f(zLoc, PARAMS.z ?? 0)
  else gl.uniform1f(zLoc, 0)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function frame() {
  requestAnimationFrame(frame)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'z', label: '顶点深度 z', min: -1.5, max: 1.5, step: 0.05, default: 0, group: '裁剪空间' },
    ],
  },

  // ===== 1.3 顶点属性与缓冲区 =====
  {
    id: 'ch01-demo-stride',
    title: '故意算错 stride：看 GPU 如何读花缓冲区',
    code: `// 最小 demo：只演示「stride/offset 单位是字节」这一个概念
// 顶点数据 [x,y,r,g,b] 每顶点 5 个 float，正确 stride = 5*4 = 20 字节
// 把"步长正确"参数切到 0：故意用 stride=16、颜色 offset=0，
// GPU 会把颜色字节当位置读 —— 三角形立刻碎成乱码，这就是算错 stride 的样子
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

const vs = \`
attribute vec2 aPos;
attribute vec3 aColor;
varying vec3 vColor;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); vColor = aColor; }
\`
const fs = \`
precision mediump float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// 交错数据：3 个顶点 × [x, y, r, g, b]
const vertices = new Float32Array([
  -0.7, -0.5, 0.95, 0.45, 0.15,
   0.7, -0.5, 0.20, 0.85, 1.00,
   0.0,  0.7, 0.35, 1.00, 0.55,
])
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
const posLoc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(posLoc)
const colLoc = gl.getAttribLocation(prog, 'aColor')
gl.enableVertexAttribArray(colLoc)

// ---- 参数支持：1 = 步长正确 / 0 = 故意算错 ----
function applyParams() {
  const correct = typeof PARAMS !== 'undefined' ? (PARAMS.isStrideCorrect ?? true) : true
  if (correct) {
    // 正确：stride = 5 float × 4 字节 = 20；颜色 offset = 2 float × 4 = 8
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 5 * 4, 0)
    gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 5 * 4, 2 * 4)
  } else {
    // ★ 错误示范：忘了乘 4 —— stride=16、颜色 offset=0
    // GPU 读串行了，位置/颜色全乱（这正是最常见的 stride 错误）
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0)
    gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 16, 0)
  }
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function frame() {
  requestAnimationFrame(frame)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'isStrideCorrect', label: '步长是否正确', min: 0, max: 1, step: 1, default: true, group: 'stride' },
    ],
  },

  // ===== 1.4 图元类型与索引绘制 =====
  {
    id: 'ch01-demo-fan',
    title: 'TRIANGLE_FAN：一份顶点画任意正多边形/圆',
    code: `// 最小 demo：只演示「TRIANGLE_FAN 图元」这一个概念
// 顶点表 = 中心点 + 圆周上 n 个点，共 n+1 个顶点画 n-1 个三角形
// 拖动"边数"从 3（三角形）一路拉到 32（近似圆）—— 顶点数据结构完全没变
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

const vs = \`
attribute vec2 aPos;
attribute vec3 aColor;
uniform float u_angle;          // 让整个多边形慢慢转起来
varying vec3 vColor;
void main() {
  float c = cos(u_angle), s = sin(u_angle);
  gl_Position = vec4(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c, 0.0, 1.0);
  vColor = aColor;
}
\`
const fs = \`
precision mediump float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

const posLoc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(posLoc)
const colLoc = gl.getAttribLocation(prog, 'aColor')
gl.enableVertexAttribArray(colLoc)
const buf = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, buf)

// 按当前边数重建 FAN 顶点：中心(灰白) + 圆周 n 点(按角度渐变蓝→青)
function rebuild(slices) {
  const arr = [0, 0, 0.9, 0.9, 0.95]          // 第 0 个顶点：扇心
  for (let i = 0; i < slices; i++) {
    const a = (i / slices) * Math.PI * 2
    arr.push(Math.cos(a) * 0.75, Math.sin(a) * 0.75)
    // 颜色沿圆周从蓝过渡到青，插值后像调色盘
    arr.push(0.15 + 0.15 * i / slices, 0.4 + 0.4 * i / slices, 0.9)
  }
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW)
  // 交错布局 [x,y,r,g,b]：stride=20，颜色 offset=8
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 5 * 4, 0)
  gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 5 * 4, 2 * 4)
  return arr.length / 5                        // 总顶点数 = slices + 1
}

// ---- 参数支持：边数 3~32 ----
let count = rebuild(6)
function applyParams() {
  if (typeof PARAMS !== 'undefined') count = rebuild(Math.round(PARAMS.slices ?? 6))
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

const angleLoc = gl.getUniformLocation(prog, 'u_angle')
let angle = 0

function frame() {
  requestAnimationFrame(frame)
  angle += 0.008
  gl.uniform1f(angleLoc, angle)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  // TRIANGLE_FAN：所有三角形共享第 0 个顶点（扇心）
  gl.drawArrays(gl.TRIANGLE_FAN, 0, count)
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'slices', label: '边数(3=三角形)', min: 3, max: 32, step: 1, default: 6, group: '扇形' },
    ],
  },

  // ===== 1.5 Uniform 与 varying =====
  {
    id: 'ch01-demo-uniform-pulse',
    title: '最小 uniform 动画：CPU 每帧和 GPU 说一次话',
    code: `// 最小 demo：只演示「uniform 是 CPU→GPU 的每帧数据通道」这一个概念
// 顶点数据一次上传后永远不变，动画全靠每帧 uniform1f 广播 u_time，
// 着色器内自己用 sin 算出缩放脉动和颜色呼吸 —— 这就是 Three.js 里
// mat.uniforms.u_time.value = t 的底层原型
const canvas = document.createElement('canvas')
const size = Math.min(window.innerWidth, window.innerHeight) - 120
canvas.width = size
canvas.height = size
document.body.appendChild(canvas)
const gl = canvas.getContext('webgl')

const vs = \`
attribute vec2 aPos;
uniform float u_time;       // ← 唯一的动画来源：CPU 每帧写入
void main() {
  // 缩放因子在 0.75~1.25 之间呼吸 —— 注意：顶点缓冲没变，变的是 uniform
  float scale = 1.0 + sin(u_time * 2.0) * 0.25;
  gl_Position = vec4(aPos * scale, 0.0, 1.0);
}
\`
const fs = \`
precision mediump float;
uniform float u_time;       // 片元端读同一个 uniform：橙↔青来回呼吸
void main() {
  float t = sin(u_time * 2.0) * 0.5 + 0.5;
  vec3 orange = vec3(0.95, 0.45, 0.15);
  vec3 cyan = vec3(0.20, 0.80, 1.00);
  gl_FragColor = vec4(mix(orange, cyan, t), 1.0);
}
\`

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}
const prog = gl.createProgram()
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs))
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs))
gl.linkProgram(prog)
gl.useProgram(prog)

// 一个正三角形（两个着色器共用同一份顶点数据）
const vertices = new Float32Array([
  -0.6, -0.5,
   0.6, -0.5,
   0.0,  0.6,
])
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
const loc = gl.getAttribLocation(prog, 'aPos')
gl.enableVertexAttribArray(loc)
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

const timeLoc = gl.getUniformLocation(prog, 'u_time')

// ---- 参数支持：动画速度 ----
let speed = 1
function applyParams() {
  if (typeof PARAMS !== 'undefined') speed = PARAMS.speed ?? 1
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 渲染循环：唯一的事就是每帧把最新时间写进 uniform
// ★ 试着把 uniform1f 那行挪到循环外（只设一次）—— 动画会立刻冻结
function frame() {
  requestAnimationFrame(frame)
  const t = performance.now() * 0.001
  gl.uniform1f(timeLoc, t * speed)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0.043, 0.059, 0.102, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

window.addEventListener('resize', () => {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  canvas.width = s
  canvas.height = s
})

document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
frame()
`.trim(),
    params: [
      { key: 'speed', label: '动画速度', min: 0, max: 3, step: 0.1, default: 1, group: '动画' },
    ],
  },
]
