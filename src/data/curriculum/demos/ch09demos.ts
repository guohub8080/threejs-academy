import type { IInlineDemo } from './index'

// 第9章内嵌 demo（正文 ```demo 块引用）
// 原则：只演示当前段落讲的单一概念，比右栏主演示更小更聚焦。
// 沙箱规范：全局 THREE、正方形画布 min(innerWidth,innerHeight)-120、
// body flex 居中 #0b0f1a、rAF 循环、resize 监听。
export const ch09Demos: IInlineDemo[] = [
  // ===== 9.1 §2.1 连续 Lambert vs floor 分档（双球对比） =====
  {
    id: 'ch09-demo-toon-steps',
    title: '左球连续漫反射、右球 floor 分档——只差一行量化的对比',
    params: [
      { key: 'steps', label: '色阶数', min: 2, max: 8, step: 1, default: 3, group: '量化' },
    ],
    code: `// 最小对比实验：两球共用同一份 shader 和光照方向，
// 唯一区别是 uniform uToon：0=左球连续 Lambert，1=右球 floor 分档。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(0, 0, 5)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 工厂函数：克隆一份材质并设置 uToon 开关
function makeMat(toon) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSteps: { value: 3.0 }, // 色阶数 ★ 试着改这里：2=经典赛璐璐，6=接近连续
      uToon: { value: toon ? 1.0 : 0.0 }, // 量化开关：本 demo 的唯一变量
      uLightDir: { value: new THREE.Vector3(1, 0.6, 0.8).normalize() },
    },
    vertexShader: \`
      varying vec3 vNormal; // 视图空间法线，插值传给片元
      void main() {
        vNormal = normalize(normalMatrix * normal); // 法线变换到视图空间
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    \`,
    fragmentShader: \`
      precision highp float;
      uniform float uSteps;   // 色阶数
      uniform float uToon;    // 0=连续 1=分档
      uniform vec3 uLightDir; // 光照方向
      varying vec3 vNormal;
      void main() {
        vec3 N = normalize(vNormal);      // 插值后长度被破坏，必须重新归一化
        vec3 L = normalize(uLightDir);
        float diff = max(dot(N, L), 0.0); // Lambert：0~1 连续亮度
        // ===== 本 demo 的唯一主角：floor 分档 =====
        // 先乘 uSteps 取整、再除回去：0~1 被打碎成 uSteps+1 个离散亮度
        // max(0.2, ...) 给暗部保底，防止背光面死黑
        float toonDiff = max(0.2, floor(diff * uSteps) / uSteps);
        // uToon 在两份材质实例里分别是 0 和 1——同一份代码，两种风格
        float d = mix(diff, toonDiff, uToon);
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.3) * d, 1.0); // 固有色 x 亮度
      }
    \`,
  })
}

const left = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 48), makeMat(false))
left.position.x = -1.05
scene.add(left) // 左：连续（真实感渐变）
const right = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 48), makeMat(true))
right.position.x = 1.05
scene.add(right) // 右：分档（卡通色阶）

// 滑杆桥接：只写 uniform，无需重建，下一帧立即生效
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  left.material.uniforms.uSteps.value = PARAMS.steps ?? 3
  right.material.uniforms.uSteps.value = PARAMS.steps ?? 3
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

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
;(function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
})()
`.trim(),
  },

  // ===== 9.1 §2.4 背面外扩描边（Inverted Hull）单球 =====
  {
    id: 'ch09-demo-outline-hull',
    title: '背面外扩描边：一个球 + 一个沿法线外推的背面壳',
    params: [
      { key: 'width', label: '描边厚度', min: 0, max: 0.12, step: 0.005, default: 0.04, group: '描边' },
    ],
    code: `// Inverted Hull 最小实现：本体一个球，描边壳 = 同一个几何再画一遍，
// 但 side: THREE.BackSide（只画背面）且顶点沿法线外推 width。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xf5f0e6) // 米白背景，黑描边最清楚
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(2.2, 1.6, 3)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 本体：普通受光材质即可（描边概念与本体着色无关）
const body = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 48),
  new THREE.MeshStandardMaterial({ color: 0xff8866, roughness: 0.8 })
)
scene.add(body)

// 描边壳：极简 ShaderMaterial，核心只有顶点着色器的一行外推
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { uWidth: { value: 0.04 } }, // 外推距离 ★ 试着改这里
  vertexShader: \`
    uniform float uWidth;
    void main() {
      // 核心一行：顶点沿自身法线方向外推，形成比本体大一圈的"壳"
      vec3 pos = position + normal * uWidth;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  \`,
  fragmentShader: \`
    void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); } // 壳输出纯黑
  \`,
  side: THREE.BackSide, // 关键开关：只画背面——本体正面盖住壳的中部，只露轮廓一圈
})
// 壳与本体共用同一几何对象，几何变化自动同步
const hull = new THREE.Mesh(body.geometry, outlineMat)
scene.add(hull)

scene.add(new THREE.AmbientLight(0xffffff, 0.7))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 4, 2)
scene.add(dl)

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  outlineMat.uniforms.uWidth.value = PARAMS.width ?? 0.04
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
document.body.style.background = '#f5f0e6'
resize()
;(function animate() {
  requestAnimationFrame(animate)
  body.rotation.y += 0.004 // 慢转验证描边在轮廓上均匀（球法线均匀所以均匀）
  hull.rotation.y = body.rotation.y // 壳与本体同步转
  renderer.render(scene, camera)
})()
`.trim(),
  },

  // ===== 9.2 §2.1 正交 vs 透视（同一列方块，分屏对比） =====
  {
    id: 'ch09-demo-ortho-vs-persp',
    title: '分屏对比正交/透视：同一列方块，左无近大远小、右有',
    code: `// 用 scissor 分屏同时渲染两个相机：左边正交、右边透视。
// 一列沿 z 方向排开的等大方块，是透视感最敏感的测试场景。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
scene.add(new THREE.AmbientLight(0xffffff, 0.6))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

// 一列等大方块：z 从 -4 排到 +4，间距 2——透视下远处的会明显变小
for (let i = 0; i < 5; i++) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff8844, flatShading: true })
  )
  box.position.set(0, 0, i * 2 - 4)
  scene.add(box)
}

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.setScissorTest(true) // 开剪裁：允许一次只清/画画布的一个矩形区域

// 正交相机：视口 ±2.2 的矩形棱柱，物体大小与距离无关
const ortho = new THREE.OrthographicCamera(-2.2, 2.2, 2.2, -2.2, 0.1, 50)
ortho.position.set(4, 3, 8)
ortho.lookAt(0, 0, 0)
// 透视相机：fov 45°，远小近大
const persp = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
persp.position.set(4, 3, 8)
persp.lookAt(0, 0, 0)

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()

;(function animate() {
  requestAnimationFrame(animate)
  const w = renderer.domElement.width / renderer.devicePixelRatio
  const h = renderer.domElement.height / renderer.devicePixelRatio
  // 左半屏：正交（scissor 定义"允许绘制的矩形"，viewport 定义"投影落点"）
  renderer.setScissor(0, 0, w / 2, h)
  renderer.setViewport(0, 0, w / 2, h)
  renderer.render(scene, ortho)
  // 右半屏：透视
  renderer.setScissor(w / 2, 0, w / 2, h)
  renderer.setViewport(w / 2, 0, w / 2, h)
  renderer.render(scene, persp)
})()
`.trim(),
  },

  // ===== 9.3 §2.1/§2.2 flatShading 开关 + 面数对比 =====
  {
    id: 'ch09-demo-flat-vs-smooth',
    title: '同一个低面数球：flatShading 开/关 + 分段数重建对比',
    params: [
      { key: 'isFlatShading', label: '平面着色', min: 0, max: 1, step: 1, default: true, group: '着色' },
      { key: 'segments', label: '球体分段数', min: 4, max: 24, step: 1, default: 8, group: '几何' },
    ],
    code: `// flatShading 的最小实验：一个球，滑杆切换平滑/平面着色、改分段数。
// 面数越低，"一个三角形 = 一块颜色"越明显——这就是 low poly 的宝石感来源。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(0, 0.5, 4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

scene.add(new THREE.AmbientLight(0xffffff, 0.55))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

let segments = 8 // 当前分段数（滑杆可改，触发重建）
const mat = new THREE.MeshStandardMaterial({
  color: 0x4ecdc4,
  flatShading: true, // ★ 本 demo 主角：false 时法线被插值，球变"光滑"
  roughness: 0.8,
})
let sphere = null

// 重建函数：换分段数 = 换几何。旧几何必须 dispose 回收显存
function build() {
  if (sphere) {
    scene.remove(sphere)
    sphere.geometry.dispose()
  }
  sphere = new THREE.Mesh(new THREE.SphereGeometry(1.2, segments, segments), mat)
  scene.add(sphere)
}
build()

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  // flatShading 是编译期开关：改完必须 needsUpdate 触发 shader 重编译
  const wantFlat = (PARAMS.isFlatShading ?? true)
  if (mat.flatShading !== wantFlat) {
    mat.flatShading = wantFlat
    mat.needsUpdate = true // 不加这行画面不会变——最常见的坑
  }
  const seg = Math.floor(PARAMS.segments ?? 8)
  if (seg !== segments) {
    segments = seg
    build() // 几何变化才重建（变更检测，避免每帧重建）
  }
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
;(function animate() {
  requestAnimationFrame(animate)
  if (sphere) sphere.rotation.y += 0.005 // 慢转：看面块在光照下整块明暗切换
  renderer.render(scene, camera)
})()
`.trim(),
  },

  // ===== 9.4 §2.1 NEAREST vs LINEAR（小 RT 放大对比） =====
  {
    id: 'ch09-demo-nearest-vs-linear',
    title: '同一张低分辨率画面：左 NEAREST 方块颗粒、右 LINEAR 模糊',
    params: [
      { key: 'pixelSize', label: '像素大小', min: 2, max: 16, step: 1, default: 6, group: '像素化' },
    ],
    code: `// 像素化的最小链路：场景画到小 RT -> 放大上屏。
// 左半屏用 NearestFilter（像素风），右半屏 LinearFilter（糊）。
// 两个 RT 内容完全相同，只有过滤方式不同。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1a2e)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(2.5, 2, 3)
camera.lookAt(0, 0.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: false }) // 像素风要关抗锯齿
renderer.setPixelRatio(1)
scene.add(new THREE.AmbientLight(0xffffff, 0.6))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(3, 5, 2)
scene.add(dl)

// 测试场景：高饱和方块 + 条纹——放大后滤波差异一目了然
const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0x9b59b6, 0x2ecc71]
for (let i = 0; i < 5; i++) {
  const b = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5 + i * 0.2, 0.5),
    new THREE.MeshLambertMaterial({ color: palette[i] })
  )
  b.position.set(-1 + i * 0.5, 0.3 + i * 0.1, 0)
  scene.add(b)
}

// 两个 RT：只有过滤器不同。NearestFilter=取最近纹素（方块），LinearFilter=加权平均（糊）
function makeRT(filter) {
  return new THREE.WebGLRenderTarget(64, 64, {
    minFilter: filter,
    magFilter: filter, // magFilter 才是放大上屏时生效的那个
  })
}
const rtNear = makeRT(THREE.NearestFilter)
const rtLin = makeRT(THREE.LinearFilter)

// 后处理骨架：全屏 quad + 正交相机 (-1..1)，只负责把 RT 贴上屏
const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const ppMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rtNear.texture } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'precision highp float; uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0); }',
})
ppScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ppMat))

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  const base = Math.floor(256 / (PARAMS.pixelSize ?? 6)) // RT 越小，放大后颗粒越大
  rtNear.setSize(base, base)
  rtLin.setSize(base, base)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#1a1a2e'
resize()
renderer.setScissorTest(true)

;(function animate() {
  requestAnimationFrame(animate)
  // Pass 1：场景分别画进两个 RT（内容相同）
  renderer.setRenderTarget(rtNear)
  renderer.render(scene, camera)
  renderer.setRenderTarget(rtLin)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)

  // Pass 2：左半屏贴 NEAREST 版，右半屏贴 LINEAR 版
  const w = renderer.domElement.width
  const h = renderer.domElement.height
  ppMat.uniforms.tDiffuse.value = rtNear.texture
  renderer.setScissor(0, 0, w / 2, h)
  renderer.setViewport(0, 0, w / 2, h)
  renderer.render(ppScene, ppCamera)
  ppMat.uniforms.tDiffuse.value = rtLin.texture
  renderer.setScissor(w / 2, 0, w / 2, h)
  renderer.setViewport(w / 2, 0, w / 2, h)
  renderer.render(ppScene, ppCamera)
})()
`.trim(),
  },

  // ===== 9.4 §2.2 调色板量化（渐变条 + steps 滑杆） =====
  {
    id: 'ch09-demo-quantize',
    title: '颜色量化：一条连续渐变被 floor 切成 N 级色阶',
    params: [
      { key: 'steps', label: '量化级数', min: 1, max: 16, step: 1, default: 4, group: '量化' },
    ],
    code: `// 无几何、无光照：一个全屏 quad 的 shader 实验。
// 上半屏画连续渐变，下半屏画量化后的同一条渐变——调色板量化的全部数学。
const renderer = new THREE.WebGLRenderer({ antialias: false })
renderer.setPixelRatio(1)

const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const mat = new THREE.ShaderMaterial({
  uniforms: { uSteps: { value: 4.0 } }, // 量化级数 ★ 试着改：1=两色，16=接近连续
  vertexShader: \`
    varying vec2 vUv; // 0~1 平面坐标（x 即"色相位置"）
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uSteps;
    varying vec2 vUv;
    // quantize：把 0~1 的连续值四舍五入到 1/steps 的整数倍
    vec3 quantize(vec3 col, float steps) {
      return floor(col * steps + 0.5) / steps; // +0.5 即四舍五入（比纯 floor 少半个色阶偏置）
    }
    void main() {
      // 用 x 坐标构造一条测试渐变：蓝 -> 粉
      vec3 grad = mix(vec3(0.15, 0.2, 0.7), vec3(1.0, 0.5, 0.6), vUv.x);
      // 上半屏原色，下半屏量化——vUv.y 是垂直坐标
      vec3 col = vUv.y > 0.5 ? grad : quantize(grad, uSteps);
      // 分界线：中缝画一条细白线方便对照
      if (abs(vUv.y - 0.5) < 0.003) col = vec3(1.0);
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})
ppScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  mat.uniforms.uSteps.value = Math.floor(PARAMS.steps ?? 4)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
;(function animate() {
  requestAnimationFrame(animate)
  renderer.render(ppScene, ppCamera)
})()
`.trim(),
  },

  // ===== 9.5 §2.3 rim 阶梯化（单球 smoothstep/step 对比） =====
  {
    id: 'ch09-demo-rim-steps',
    title: '边缘光单球：pow 菲涅尔信号 + step 阶梯化成硬边光带',
    params: [
      { key: 'power', label: '菲涅尔指数', min: 1, max: 8, step: 0.5, default: 3, group: '信号' },
      { key: 'threshold', label: '卡通阈值', min: 0, max: 1, step: 0.01, default: 0.5, group: '阶梯化' },
    ],
    code: `// 菲涅尔阶梯化的最小例子：一个球、一个 shader。
// 左半球显示平滑 rim（连续渐变），右半球显示 step 阶梯化 rim（硬边光带）。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(0, 0, 4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const mat = new THREE.ShaderMaterial({
  uniforms: {
    uPower: { value: 3.0 },      // 菲涅尔指数：光带宽窄 ★ 试着改 1 和 8 对比
    uThreshold: { value: 0.5 },  // step 切在哪：光带"有/无"的开关位置
  },
  vertexShader: \`
    varying vec3 vNormal;  // 视图空间法线
    varying vec3 vViewDir; // 视图空间视线
    void main() {
      vNormal = normalize(normalMatrix * normal); // 法线 -> 视图空间
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewDir = normalize(-mvPos.xyz); // 视图空间相机在原点：视线 = -位置
      gl_Position = projectionMatrix * mvPos;
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uPower;
    uniform float uThreshold;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);
      // 菲涅尔信号：dot(N,V) 在轮廓边缘趋近 0，1 减它再取幂 -> 边缘递增
      // max 钳制背面负值（pow 负底数未定义，会整球乱亮）
      float fres = pow(1.0 - max(dot(N, V), 0.0), uPower);
      // 平滑版：连续渐变的边缘光（真实感玻璃用）
      vec3 smoothRim = vec3(0.4, 0.8, 1.0) * fres;
      // 卡通版：step 一刀切成有/无，得到一条硬边光带
      vec3 toonRim = vec3(0.4, 0.8, 1.0) * step(uThreshold, fres);
      // 用世界朝向做左右分区：法线 x>0 一侧平滑、x<0 一侧阶梯化，方便对照
      vec3 rim = N.x > 0.0 ? smoothRim : toonRim;
      vec3 col = vec3(0.06, 0.08, 0.14) + rim; // 深底色 + 边缘光
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})
scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.2, 64, 64), mat))

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  mat.uniforms.uPower.value = PARAMS.power ?? 3
  mat.uniforms.uThreshold.value = PARAMS.threshold ?? 0.5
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
;(function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera) // 缓慢拖动代码里的相机 position 也能移动光带
})()
`.trim(),
  },

  // ===== 9.6 §2.4 饱和度 0~2（彩色小球 + 仅饱和度 pass） =====
  {
    id: 'ch09-demo-saturation',
    title: '饱和度单参数实验：0=黑白照片，1=原色，2=超越原色',
    params: [
      { key: 'saturation', label: '饱和度', min: 0, max: 2, step: 0.05, default: 1, group: '调色' },
    ],
    code: `// 五步调色流水线里只保留"饱和度"一步的最小实验。
// 公式：先按 Rec.709 权重算亮度，再把原色与纯灰度插值。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
camera.position.set(0, 1.2, 5)
camera.lookAt(0, 0.6, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 1.1)
dl.position.set(3, 5, 2)
scene.add(dl)

// 四个高饱和球 + 一个白球：观察饱和度参数各自"吃"到谁
const colors = [0xff4444, 0x44dd66, 0x4488ff, 0xffcc33, 0xffffff]
colors.forEach((c, i) => {
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 32, 32),
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })
  )
  s.position.set(-2.4 + i * 1.2, 0.6, 0)
  scene.add(s)
})

// 后处理骨架：RT + 全屏 quad，shader 只做饱和度一步
const rt = new THREE.WebGLRenderTarget(512, 512)
const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const ppMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, uSat: { value: 1.0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: \`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uSat; // 饱和度：0=黑白 1=原色 2=更艳
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      // Rec.709 亮度权重：人眼对绿最敏感（0.7152），顺序不能错
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // 向纯灰度插值：uSat=0 得 vec3(lum) 黑白照；>1 超越原色（颜色彼此远离）
      col = mix(vec3(lum), col, uSat);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0); // 链尾必 clamp
    }
  \`,
})
ppScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ppMat))

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  ppMat.uniforms.uSat.value = PARAMS.saturation ?? 1 // ★ 试着改这里拖到 0 看白球——它几乎不变！
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 120
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
;(function animate() {
  requestAnimationFrame(animate)
  renderer.setRenderTarget(rt) // Pass 1：场景 -> 纹理
  renderer.render(scene, camera)
  renderer.setRenderTarget(null) // Pass 2：纹理 -> 饱和度 shader -> 屏幕
  renderer.render(ppScene, ppCamera)
})()
`.trim(),
  },

  // ===== 9.7 §2.1 单层 value noise 地形（smoothstep 插值） =====
  {
    id: 'ch09-demo-value-noise',
    title: '单层 value noise：格点随机 + smoothstep 插值出连续高度场',
    params: [
      { key: 'freq', label: '噪声频率', min: 1, max: 6, step: 0.5, default: 3, group: '噪声' },
    ],
    code: `// fbm 之前的"地基"实验：只用一层 value noise 位移平面。
// hash 提供随机源，smoothNoise 用 smoothstep 在格点间插值成连续场。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87ceeb)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
camera.position.set(7, 6, 7)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.6))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(4, 8, 3)
scene.add(dl)

// hash：伪随机函数——同输入同输出（确定性是"同参数同地形"的保证）
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453 // 经验魔数放大震荡
  return s - Math.floor(s) // 取小数部分 -> 0~1
}
// value noise：整数格点取随机值，格点间双线性 + smoothstep 插值
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z) // 所在格子
  const xf = x - xi, zf = z - zi              // 格内偏移 0~1
  // smoothstep 权重 t^2(3-2t)：两端导数为 0，过渡比线性插值自然
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi)     // 四个角
  const c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  // 双线性插值展开式
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

let freq = 3 // 噪声频率 ★ 试着改：越大丘陵越密
let mesh = null
const mat = new THREE.MeshStandardMaterial({ color: 0x6fbf5a, flatShading: true, roughness: 0.9 })

function build() {
  if (mesh) {
    scene.remove(mesh)
    mesh.geometry.dispose() // 重建型函数必须回收旧几何
  }
  const geo = new THREE.PlaneGeometry(10, 10, 36, 36)
  geo.rotateX(-Math.PI / 2) // 先躺倒！之后顶点 x/z 才是地面坐标
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const n = smoothNoise(pos.getX(i) * freq * 0.3 + 10, pos.getZ(i) * freq * 0.3 + 10)
    pos.setY(i, (n - 0.5) * 2) // 单层噪声：平滑的"丘陵"，没有小褶皱
  }
  geo.computeVertexNormals()
  mesh = new THREE.Mesh(geo, mat)
  scene.add(mesh)
}
build()

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  const f = PARAMS.freq ?? 3
  if (Math.abs(f - freq) > 0.001) {
    freq = f
    build() // 变更检测后才重建
  }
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
document.body.style.background = '#87ceeb'
resize()
;(function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
})()
`.trim(),
  },

  // ===== 9.7 §2.1 fbm 八度数实验 =====
  {
    id: 'ch09-demo-fbm-octaves',
    title: 'fbm 八度数 1~6：一层层叠出"大起伏 + 小褶皱"的地形层级',
    params: [
      { key: 'octaves', label: '八度数', min: 1, max: 6, step: 1, default: 1, group: 'fbm' },
    ],
    code: `// 在单层噪声之上再叠一层：fbm。滑杆从 1 拉到 6，
// 亲眼看到小褶皱如何一层层"长"到大起伏上。
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87ceeb)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
camera.position.set(7, 6, 7)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
scene.add(new THREE.AmbientLight(0xffffff, 0.6))
const dl = new THREE.DirectionalLight(0xffffff, 0.9)
dl.position.set(4, 8, 3)
scene.add(dl)

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s) // 确定性伪随机 0~1
}
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf) // smoothstep 权重
  const v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi)
  const c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
// fbm：多个"八度"叠加——每层频率翻倍（细节更密）、振幅减半（贡献更小）
function fbm(x, z, octaves) {
  let sum = 0, amp = 1, freq = 1, max = 0
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(x * freq, z * freq) * amp // 本层噪声 x 本层振幅
    max += amp // 累计最大振幅（用于归一化）
    amp *= 0.5  // 下一层振幅减半 ★ 试着改成 0.7 看小褶皱变强
    freq *= 2   // 下一层频率翻倍 ★ 试着改成 3 看褶皱变密
  }
  return sum / max // 归一化回 0~1
}

let octaves = 1 // 当前八度数（滑杆改，触发重建）
let mesh = null
const mat = new THREE.MeshStandardMaterial({ color: 0x8fa876, flatShading: true, roughness: 0.9 })

function build() {
  if (mesh) {
    scene.remove(mesh)
    mesh.geometry.dispose()
  }
  const geo = new THREE.PlaneGeometry(10, 10, 48, 48)
  geo.rotateX(-Math.PI / 2) // 躺倒
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    // 固定基础频率 0.45：只让八度数变，突出"层级叠加"这一件事
    const n = fbm(pos.getX(i) * 0.45 + 10, pos.getZ(i) * 0.45 + 10, octaves)
    pos.setY(i, (n - 0.5) * 2.4)
  }
  geo.computeVertexNormals()
  mesh = new THREE.Mesh(geo, mat)
  scene.add(mesh)
}
build()

function applyParams() {
  if (typeof PARAMS === 'undefined') return
  const o = Math.floor(PARAMS.octaves ?? 1)
  if (o !== octaves) {
    octaves = o
    build()
  }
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
document.body.style.background = '#87ceeb'
resize()
;(function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
})()
`.trim(),
  },
]
