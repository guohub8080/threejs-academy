import type { IChapter } from './types'

// ==================== 7.1 波浪 ====================
const SHADER_WAVE_CODE = `// ============================================================
// 总览：ShaderMaterial 波浪效果 —— 顶点位移 + 颜色渐变
// 对应知识点（7.1 GLSL 基础与 ShaderMaterial）：
//   1. uniforms 的定义与 JS 侧每帧更新（uTime 驱动动画）
//   2. 顶点着色器：多层正弦波顶点位移，varying 把高度传给片元
//   3. 片元着色器：HSV 渐变着色，波峰加亮
//   4. PARAMS / applyParams / onParamChange —— 参数参数与 uniform 联动
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
// 透视相机：aspect 固定为 1（画布是正方形）
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 4, 6)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
// 按设备像素比渲染，保证高分屏清晰
renderer.setPixelRatio(window.devicePixelRatio)

// 自定义 ShaderMaterial：uniforms + 顶点着色器 + 片元着色器三件套
const waveMaterial = new THREE.ShaderMaterial({
  // uniforms：CPU（JS）→ GPU 的全局参数，每次绘制都会读取最新值
  uniforms: {
    uTime: { value: 0 },        // 动画时钟，每帧在 animate 里递增
    uWaveHeight: { value: 0.8 }, // 波高（振幅），由参数 waveHeight 控制
    uWaveFreq: { value: 2.0 },   // 空间频率，值越大波越密
    uWaveSpeed: { value: 1.2 },  // 时间速度，控制波形流动快慢
    uHueShift: { value: 0.5 },   // 色相偏移，控制整体颜色
  },
  vertexShader: \`
    // ---- 顶点着色器：对每个顶点执行一次 ----
    // uniform：所有顶点共享的只读输入（JS 传入的参数）
    uniform float uTime;
    uniform float uWaveHeight;
    uniform float uWaveFreq;
    uniform float uWaveSpeed;
    // varying：顶点着色器写给片元着色器的变量，光栅化阶段自动插值
    varying float vElevation; // 归一化的波峰高度（0~1），片元用来着色
    varying vec2 vUv;         // 贴图坐标，原样传下去
    void main() {
      vUv = uv;               // uv 是 ShaderMaterial 自动注入的 attribute
      vec3 pos = position;    // 复制一份顶点局部坐标（attribute 只读，不能直接改）
      // 多层正弦波叠加：sin(x * 频率 + t * 速度) * 振幅 是波动效果的基本型
      float wave1 = sin(pos.x * uWaveFreq + uTime * uWaveSpeed) * uWaveHeight;
      // 第二层波：沿 y 方向、频率/速度/振幅都不同，叠加出更自然的起伏
      float wave2 = sin(pos.y * uWaveFreq * 0.8 + uTime * uWaveSpeed * 0.7) * uWaveHeight * 0.5;
      pos.z += wave1 + wave2; // 沿 z（平面法线方向）位移顶点
      // 把总高度压缩到 0~1：(wave1+wave2) 的理论范围约 ±1.5*uWaveHeight
      vElevation = (wave1 + wave2) / (uWaveHeight * 1.5) * 0.5 + 0.5;
      // 经典三段式：局部坐标 → 视图坐标 → 裁剪空间（gl_Position 是顶点着色器必须写的输出）
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  \`,
  fragmentShader: \`
    // ---- 片元着色器：对每个像素执行一次 ----
    uniform float uHueShift;     // 基础色相（参数控制）
    varying float vElevation;    // 插值后的波峰高度（0~1）
    varying vec2 vUv;

    // HSV → RGB 转换：用色相(h)/饱和度(s)/明度(v) 直观地生成渐变色
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0); // 色相六分段的常量
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www); // 把色相折叠成三角波
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y); // 按饱和度混合
    }

    void main() {
      // 色相 = 基础色相 + 高度偏移：越高的地方颜色越偏移
      float hue = uHueShift + vElevation * 0.3;
      // 高度还提升明度（0.6 + ...），形成"低暗高亮"的渐变
      vec3 col = hsv2rgb(vec3(hue, 0.8, 0.6 + vElevation * 0.4));
      // 顶部加亮：平方放大了高值差异，让波峰对比更明显
      col += vElevation * vElevation * 0.5;
      // gl_FragColor：这个像素的最终颜色 RGBA（0~1）
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
  // 平面位移后会倾斜，双面渲染保证背面也可见
  side: THREE.DoubleSide,
})

// 平面 + wireframe：64×64 段 = 4225 个顶点，顶点越密波浪越平滑
const planeGeo = new THREE.PlaneGeometry(6, 6, 64, 64)
const plane = new THREE.Mesh(planeGeo, waveMaterial)
plane.rotation.x = -Math.PI / 3 // 倾斜摆放，便于俯视波浪
scene.add(plane)

// 叠一层半透明线框（共享同一几何体），让网格结构可见
const wire = new THREE.Mesh(
  planeGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.15 })
)
wire.rotation.x = -Math.PI / 3 // 与实体平面保持同一姿态
scene.add(wire)

// 环境光：自定义 shader 没用到它，仅为场景完整性
scene.add(new THREE.AmbientLight(0xffffff, 0.6))

// ---- 渲染循环：每帧更新 uTime 并重绘 ----
let t = 0
function animate() {
  requestAnimationFrame(animate) // 浏览器下一帧继续调用自己
  t += 0.016                    // 约 60fps 下每帧时间增量
  waveMaterial.uniforms.uTime.value = t // 更新 uniform，GPU 下次绘制自动读取
  renderer.render(scene, camera)
}

// 参数同步 + 监听参数变化：
// applyParams 把参数值（PARAMS）写入各 uniform；onParamChange 注册回调，
// 之后用户每拖一次参数，宿主环境就会重新调用 applyParams。
function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    waveMaterial.uniforms.uWaveHeight.value = PARAMS.waveHeight ?? 0.8 // ?? 提供默认值兜底
    waveMaterial.uniforms.uWaveFreq.value = PARAMS.waveFreq ?? 2
    waveMaterial.uniforms.uWaveSpeed.value = PARAMS.waveSpeed ?? 1.2
    waveMaterial.uniforms.uHueShift.value = PARAMS.hueShift ?? 0.5
  }
}
applyParams() // 初始化时先同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 鼠标拖拽旋转视角（简易轨道控制）
let isDragging = false, px = 0, py = 0, ry = 0, rx = -Math.PI / 3
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
// 按下开始拖拽，记录起点坐标
canvas.addEventListener('mousedown', e => { isDragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { isDragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!isDragging) return
  const dx = e.clientX - px, dy = e.clientY - py // 本次鼠标位移量
  ry += dx * 0.01 // 水平位移 → 绕 y 轴旋转
  rx = Math.max(-Math.PI * 0.7, Math.min(0, rx - dy * 0.01)) // 垂直位移 → 绕 x 轴，并夹在安全范围
  px = e.clientX; py = e.clientY
  plane.rotation.set(rx, ry, 0) // 实体与线框同步旋转
  wire.rotation.set(rx, ry, 0)
})

// resize：保持画布为"视口短边 - 40"的正方形，并刷新投影矩阵
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 修改 aspect 后必须调用，否则透视失真
}
window.addEventListener('resize', resize)

// 把画布挂到页面上并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// ==================== 7.2 噪声 ====================
const SHADER_NOISE_CODE = `// ============================================================
// 总览：2D 值噪声 + FBM —— 程序化地形热图
// 对应知识点（7.2 噪声与程序化纹理）：
//   1. hash：把整数坐标映射为"确定性伪随机"值（祖传 sin 哈希）
//   2. noise：格子角点哈希 + smoothstep 双线性插值 → 平滑噪声
//   3. fbm：多倍频叠加，从"棉絮"到"山脉"
//   4. 满屏正交相机 + PlaneGeometry(2,2) 的全屏 shader 骨架
//   5. 高度分段 mix 映射成热图颜色
// ============================================================
const scene = new THREE.Scene()
// 正交相机 (-1..1)：配合下面的 2×2 平面正好铺满视口 —— 全屏特效标准骨架
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

const noiseMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },       // 动画时钟：驱动噪声采样点漂移
    uScale: { value: 3.0 },    // 噪声尺度：越大地形越细密
    uOctaves: { value: 4.0 },  // FBM 层数（用 float，循环里做浮点比较）
    uSpeed: { value: 0.5 },    // 采样窗口漂移速度
    uHeight: { value: 1.2 },   // pow 指数，控制高度对比度
  },
  vertexShader: \`
    // 全屏特效的顶点着色器极简：只负责把 uv 传给片元
    varying vec2 vUv;
    void main() {
      vUv = uv; // 贴图坐标 (0~1)，片元着色器的主要输入
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float; // 高精度：sin 哈希对精度敏感
    uniform float uTime;
    uniform float uScale;
    uniform float uOctaves;
    uniform float uSpeed;
    uniform float uHeight;
    varying vec2 vUv;

    // 2D 随机（哈希）：整数坐标 → 0~1 的确定性伪随机值
    float hash(vec2 p) {
      // dot 把 2D 坐标压成一个数（魔法数 127.1/311.7 充分打散输入）；
      // sin 放大小数差异，43758.5453 相当于"随机种子"；fract 取小数映射到 0~1
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    // 值噪声：格子角点随机值 + 双线性插值，输出平滑的 0~1
    float noise(vec2 p) {
      vec2 i = floor(p); // 所在格子左下角（整数坐标，哈希只在这生效）
      vec2 f = fract(p); // 格子内偏移 (0~1)
      f = f * f * (3.0 - 2.0 * f); // smoothstep 缓动：消除线性插值的"折痕"
      float a = hash(i);                    // 左下角
      float b = hash(i + vec2(1.0, 0.0));   // 右下角
      float c = hash(i + vec2(0.0, 1.0));   // 左上角
      float d = hash(i + vec2(1.0, 1.0));   // 右上角
      // 先沿 x 插值两次，再沿 y 插值一次（双线性插值）
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    // FBM —— 多层噪声叠加：大起伏 + 中起伏 + 细皱纹
    float fbm(vec2 p) {
      float value = 0.0; // 累加结果
      float amp = 0.5;   // 振幅：每层减半（贡献递减）
      float freq = 1.0;  // 频率：每层翻倍（细节递增）
      // WebGL1 要求循环边界是编译期常量，固定写 8 次
      for (int i = 0; i < 8; i++) {
        if (float(i) >= uOctaves) break; // 用浮点比较动态截断层数（标准手法）
        value += amp * noise(p * freq);  // 本层噪声累加
        freq *= 2.0; // 频率翻倍
        amp *= 0.5;  // 振幅减半
      }
      return value;
    }

    // HSV 转 RGB：备用工具函数
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }

    void main() {
      vec2 uv = vUv * uScale;      // 尺度缩放：控制地形细密程度
      uv.y += uTime * uSpeed * 0.1; // 时间让采样窗口向上漂 → 视觉上地形向下流动
      uv.x += sin(uTime * uSpeed * 0.1) * 0.3; // 叠加缓慢左右摆动，避免机械感
      float n = fbm(uv);   // 计算分形噪声高度（约 0~1）
      n = pow(n, uHeight); // 幂运算调对比度：指数 >1 压暗中间调、突出高峰
      // 高度 → 颜色：深蓝 → 青 → 黄 → 橙红（分段 mix，每段内线性过渡）
      vec3 col;
      if (n < 0.3) {
        col = mix(vec3(0.05, 0.1, 0.3), vec3(0.1, 0.3, 0.6), n / 0.3); // 深海 → 浅海
      } else if (n < 0.55) {
        col = mix(vec3(0.1, 0.3, 0.6), vec3(0.1, 0.7, 0.7), (n - 0.3) / 0.25); // 浅海 → 青色
      } else if (n < 0.75) {
        col = mix(vec3(0.1, 0.7, 0.7), vec3(0.9, 0.9, 0.3), (n - 0.55) / 0.2); // 青色 → 黄色（陆地）
      } else {
        col = mix(vec3(0.9, 0.9, 0.3), vec3(0.9, 0.3, 0.1), (n - 0.75) / 0.25); // 黄色 → 橙红（高山）
      }
      gl_FragColor = vec4(col, 1.0); // 输出最终颜色，不透明
    }
  \`,
})

// 满屏四边形：2×2 平面 + 正交相机正好覆盖整个视口
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), noiseMaterial)
scene.add(quad)

// ---- 渲染循环：每帧更新 uTime，噪声采样点随之漂移 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  noiseMaterial.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

// 参数同步：把参数值写入 uniform；参数变化时宿主会重新调用本函数
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  noiseMaterial.uniforms.uScale.value = PARAMS.scale ?? 3
  noiseMaterial.uniforms.uOctaves.value = PARAMS.octaves ?? 4
  noiseMaterial.uniforms.uSpeed.value = PARAMS.speed ?? 0.5
  noiseMaterial.uniforms.uHeight.value = PARAMS.height ?? 1.2
}
applyParams() // 初始同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// resize：保持正方形画布（正交相机无需更新矩阵）
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)

// 挂载画布并居中显示
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a'
resize()
animate()
`.trim()

// ==================== 7.3 火焰 ====================
const SHADER_FIRE_CODE = `// ============================================================
// 总览：Shader 火焰效果 —— 形状函数 × 噪声扰动 × 颜色渐变 × 加法混合
// 对应知识点（7.3 火焰与辉光特效）：
//   1. smoothstep 构造"中间宽上下窄"的火苗软边轮廓
//   2. 两层不同频率的 FBM 噪声撕扯边缘，采样坐标加时间让火焰"向上窜"
//   3. 分段 mix 模拟黑体辐射式渐变（白黄 → 橙红 → 暗红）
//   4. transparent + AdditiveBlending + depthWrite:false 三个配套开关
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x080510)
// 全屏正交相机：2D 后处理式特效骨架
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
renderer.setPixelRatio(window.devicePixelRatio)

const fireMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },        // 动画时钟：驱动噪声流动
    uHeight: { value: 1.6 },    // 火焰有效高度：控制 alpha 渐隐起点
    uNoiseAmp: { value: 0.4 },  // 边缘扰动强度
    uSpeed: { value: 1.2 },     // 火焰窜动速度（时间缩放）
    uIntensity: { value: 1.3 }, // 整体亮度倍率
  },
  vertexShader: \`
    // 全屏特效极简顶点着色器：只传 uv
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uTime;
    uniform float uHeight;
    uniform float uNoiseAmp;
    uniform float uSpeed;
    uniform float uIntensity;
    varying vec2 vUv;

    // 哈希：整数坐标 → 确定性伪随机 0~1
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    // 值噪声：角点哈希 + smoothstep 双线性插值
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f); // smoothstep 缓动，消除格子折痕
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    // 固定 5 层 FBM：火焰不需要地形那么多层，够用且省性能
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5, f = 1.0;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p * f); // 累加本层
        f *= 2.0; a *= 0.5;    // 频率翻倍、振幅减半
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      // 火焰高度方向：底部0, 顶部1
      float y = uv.y;
      
      // 基础火焰形状：中间宽、上下窄
      float width = 0.35 + y * 0.15; // 半宽随高度略变
      // abs(uv.x - 0.5) 是到中轴线的水平距离；smoothstep 判断是否越出半宽，
      // edge0 与 edge1 只差 0.02 → 边缘锐利；1.0 - ... 反转成"轮廓内为 1"
      float shape = 1.0 - smoothstep(width * (1.0 - y * 0.3), width * (1.0 - y * 0.3) + 0.02, abs(uv.x - 0.5));
      
      // 用噪声扰动边缘：两层不同频率叠加，层次感立刻出来
      float t = uTime * uSpeed; // 时间缩放
      // 低频噪声：大幅摆动；y 坐标 + t 让采样窗口下移 → 火焰视觉上向上窜
      float n1 = fbm(vec2(uv.x * 3.0, y * 4.0 + t * 0.8));
      // 高频噪声：细碎抖动；x 坐标 - t 增加横向不规则
      float n2 = fbm(vec2(uv.x * 6.0 - t * 0.5, y * 6.0 + t * 1.2));
      float noiseVal = (n1 + n2 * 0.5) * uNoiseAmp; // 高频权重减半后合并
      
      // 高度方向的 alpha：底部不透明，顶部渐隐
      // 注意 smoothstep 参数反写（edge0=1.0 > edge1=0.2）输出反转：y 越小值越接近 1
      float alpha = shape * smoothstep(1.0, 0.2, y / uHeight) * (0.6 + noiseVal);
      alpha = clamp(alpha, 0.0, 1.0); // 噪声可能把 alpha 顶超 1，必须夹住
      
      // 颜色：底部白黄 → 中间橙红 → 顶部暗红/透明（黑体辐射式分段 mix）
      vec3 col;
      if (y < 0.25) {
        col = mix(vec3(1.0, 1.0, 0.9), vec3(1.0, 0.8, 0.2), y / 0.25); // 白 → 黄
      } else if (y < 0.6) {
        col = mix(vec3(1.0, 0.7, 0.1), vec3(1.0, 0.3, 0.05), (y - 0.25) / 0.35); // 黄 → 橙红
      } else {
        col = mix(vec3(0.9, 0.2, 0.05), vec3(0.5, 0.05, 0.0), (y - 0.6) / 0.4); // 橙红 → 暗红
      }
      
      // 强度 + 加法混合感：亮度乘上 uniform 倍率与噪声调制
      col *= uIntensity * (1.0 + noiseVal * 0.5);
      
      gl_FragColor = vec4(col, alpha); // 输出颜色 + 透明度
    }
  \`,
  // ---- 透明特效三件套，缺一不可 ----
  transparent: true,                    // 开启 alpha 混合
  blending: THREE.AdditiveBlending,     // 加法混合：颜色相加而非覆盖，深色背景上"自带透明"
  depthWrite: false,                    // 不写深度：避免与其他透明物体相交时出现遮挡块
})

// 火焰面片：1.4×1.8 的平面挂在正交相机前
const fire = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), fireMaterial)
fire.position.y = -0.1
scene.add(fire)

// 底部底座光晕：简单圆面 + 加法混合，模拟"火光照亮地面"
// —— 特效不必全在 shader 里，简单部分用普通 Mesh 反而更省
const glow = new THREE.Mesh(
  new THREE.CircleGeometry(0.5, 32),
  new THREE.MeshBasicMaterial({ color: 0xff6600, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending })
)
glow.position.y = -0.8
scene.add(glow)

// ---- 渲染循环：更新 uTime + 底座光晕脉动 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  fireMaterial.uniforms.uTime.value = t
  // 底座脉动：透明度按 sin 波动，模拟火光呼吸感
  glow.material.opacity = 0.35 + Math.sin(t * 3) * 0.1
  renderer.render(scene, camera)
}

// 参数同步：uniform 更新 + 火焰面片的整体缩放（shader 里的 uv 不变，形状照旧工作）
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  fireMaterial.uniforms.uHeight.value = PARAMS.height ?? 1.6
  fireMaterial.uniforms.uNoiseAmp.value = PARAMS.noiseAmp ?? 0.4
  fireMaterial.uniforms.uSpeed.value = PARAMS.speed ?? 1.2
  fireMaterial.uniforms.uIntensity.value = PARAMS.intensity ?? 1.3
  // 同步火焰大小：JS 里缩放平面，把高度参数换算成 y 向缩放（1.6 是默认高度基准）
  fire.scale.set(1, PARAMS.height ? PARAMS.height / 1.6 : 1, 1)
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams) // 参数变化时重调 applyParams

// resize：正方形画布（正交相机无需更新投影矩阵）
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#080510'
resize()
animate()
`.trim()

// ==================== 7.4 Raymarching ====================
const RAYMARCHING_CODE = `// ============================================================
// 总览：Raymarching（光线步进）—— 纯数学公式渲染 SDF 几何体
// 对应知识点（7.4 射线步进）：
//   1. SDF：有符号距离场（球/盒子），返回到表面的最近距离
//   2. smin：平滑并集，三个物体"焊接"成 metaball 式整体
//   3. 主循环 sphere tracing：沿射线按安全距离推进，直到命中/超程
//   4. 梯度法线（中心差分）+ 漫反射/菲涅尔/高光照
//   5. "变换采样点而非物体"实现旋转动画
// ============================================================
const scene = new THREE.Scene()
// 全屏正交相机：所有计算都在片元着色器里完成
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const rmMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },                          // 动画时钟：驱动场景旋转
    uBlend: { value: 0.4 },                       // smin 平滑半径 k，越大融合越"糊"
    uRotateSpeed: { value: 0.5 },                 // 场景旋转速度
    uFresnel: { value: 1.5 },                     // 边缘光（菲涅尔）强度
    uBaseColor: { value: 0.6 },                   // 基色色相（HSV 的 h 分量）
    uResolution: { value: new THREE.Vector2(512, 512) }, // 画布尺寸（vec2 uniform 用 Vector2 传）
  },
  vertexShader: \`
    // 全屏特效极简顶点着色器：只传 uv
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uTime;
    uniform float uBlend;
    uniform float uRotateSpeed;
    uniform float uFresnel;
    uniform float uBaseColor;
    uniform vec2 uResolution;
    varying vec2 vUv;

    // 旋转矩阵：shader 中实现动画的标准思路是"变换采样点"
    mat3 rotY(float a) {
      float s = sin(a), c = cos(a);
      return mat3(c, 0., -s, 0., 1., 0., s, 0., c); // 绕 y 轴旋转
    }
    mat3 rotZ(float a) {
      float s = sin(a), c = cos(a);
      return mat3(c, -s, 0., s, c, 0., 0., 0., 1.); // 绕 z 轴旋转
    }

    // SDF: 球 —— 到球心距离减半径；正数在外、零在表面、负数在内
    float sdSphere(vec3 p, float r) {
      return length(p) - r;
    }
    // SDF: 立方体 —— 经典 iq 公式
    float sdBox(vec3 p, vec3 b) {
      vec3 q = abs(p) - b; // 把问题折叠到第一象限，b 是半边长
      // 外部距离 + 内部距离的组合写法（max/min 分治内外两种情况）
      return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
    }
    // 平滑并集（polynomial smin）：k=0 退化为普通 min（硬边）
    float smin(float a, float b, float k) {
      float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); // 混合因子，过渡带宽度由 k 决定
      return mix(b, a, h) - k * h * (1.0 - h); // 多项式平滑，metaball 融合感来源
    }

    // 场景 SDF：把三个基本体组合成一个整体
    float sceneSDF(vec3 p) {
      float angle = uTime * uRotateSpeed;
      p = rotY(angle) * p;     // 不是转动物体，而是让采样点反向旋转
      p = rotZ(angle * 0.7) * p; // 再叠加一个更慢的 z 轴旋转，运动更自然
      
      float s1 = sdSphere(p - vec3(0.5, 0.0, 0.0), 0.6);  // 右球（先平移到目标位再算距离）
      float s2 = sdSphere(p - vec3(-0.5, 0.0, 0.0), 0.5); // 左球（半径略小）
      float s3 = sdBox(p - vec3(0.0, 0.5, 0.2), vec3(0.35)); // 上方盒子
      
      float d = smin(s1, s2, uBlend); // 两球平滑融合
      d = smin(d, s3, uBlend);        // 再融合盒子 —— 三件"焊接"成光滑整体
      return d;
    }

    // 计算法线（用 SDF 梯度）：表面处距离为 0，梯度的方向就是法线方向
    vec3 calcNormal(vec3 p) {
      float e = 0.001; // 微小偏移量（中心差分步长）
      // 对 x/y/z 各采样两次求偏导，本质是数值求梯度后归一化
      return normalize(vec3(
        sceneSDF(p + vec3(e, 0, 0)) - sceneSDF(p - vec3(e, 0, 0)),
        sceneSDF(p + vec3(0, e, 0)) - sceneSDF(p - vec3(0, e, 0)),
        sceneSDF(p + vec3(0, 0, e)) - sceneSDF(p - vec3(0, 0, e))
      ));
    }

    // HSV → RGB（备用工具）
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }

    void main() {
      vec2 uv = (vUv - 0.5) * 2.0; // uv 从 0~1 映射到 -1~1（屏幕中心为原点）
      
      // 相机：所有像素的射线像扇面一样从 ro 张开
      vec3 ro = vec3(0.0, 0.0, 3.0); // 射线起点（相机位置）
      vec3 rd = normalize(vec3(uv, -1.5)); // 射线方向；-1.5 相当于焦距，改小=广角
      
      // Raymarching 主循环（sphere tracing）
      float t = 0.0;                            // 已沿射线走过的距离
      vec3 col = vec3(0.02, 0.03, 0.06); // 背景色（未命中的默认色）
      float hit = 0.0;                          // 命中标记（1.0=命中）
      vec3 hitNormal;                           // 命中点法线
      
      // 最多 80 步：WebGL1 要求循环上限是编译期常量
      for (int i = 0; i < 80; i++) {
        vec3 p = ro + rd * t; // 当前位置 = 起点 + 方向 × 距离
        float d = sceneSDF(p); // "距离传感器"读数
        if (d < 0.001) {      // 距离足够小 → 视为命中表面
          hit = 1.0;
          hitNormal = calcNormal(p); // 命中处用梯度求法线（额外 6 次 SDF 采样）
          break;
        }
        if (t > 10.0) break; // 走得太远仍未命中 → 放弃，返回背景
        t += d; // 关键：SDF 保证半径 d 的球内无表面，可放心前进"安全距离"
      }
      
      if (hit > 0.5) {
        // 光照：简单漫反射 + 菲涅尔
        vec3 lightDir = normalize(vec3(0.5, 0.8, 1.0)); // 固定方向光
        float diff = max(dot(hitNormal, lightDir), 0.0); // Lambert 漫反射（法线·光向）
        // 菲涅尔：视线越掠过表面边缘越亮（pow 2 控制衰减曲线），乘 uFresnel 调强度
        float fres = pow(1.0 - max(dot(hitNormal, -rd), 0.0), 2.0) * uFresnel;
        
        vec3 baseCol = hsv2rgb(vec3(uBaseColor, 0.7, 0.7)); // 由色相 uniform 生成基色
        // 环境光 0.3 + 漫反射 0.7 调制基色，再叠一层冷色菲涅尔边缘光
        col = baseCol * (0.3 + diff * 0.7) + fres * vec3(0.6, 0.8, 1.0);
        
        // 一点点高光：Blinn-Phong 半程向量法，32 次幂控制光斑大小
        vec3 viewDir = -rd; // 视线方向 = 射线反方向
        vec3 halfDir = normalize(lightDir + viewDir); // 光向与视线的半程向量
        float spec = pow(max(dot(hitNormal, halfDir), 0.0), 32.0);
        col += spec * 0.5; // 高光以 0.5 强度叠加
      } else {
        // 背景：简单渐变 + 一点点雾（纵向渐变，让主体"贴在环境里"）
        col = mix(vec3(0.03, 0.04, 0.08), vec3(0.06, 0.08, 0.15), vUv.y);
      }
      
      gl_FragColor = vec4(col, 1.0); // 输出最终颜色（不透明）
    }
  \`,
})

// 满屏四边形：所有 raymarching 计算都在它的片元着色器中进行
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rmMaterial)
scene.add(quad)

// ---- 渲染循环：每帧更新 uTime 驱动场景旋转 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  rmMaterial.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

// 参数同步：把参数值写入各 uniform（参数变化时宿主会重调本函数）
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  rmMaterial.uniforms.uBlend.value = PARAMS.blend ?? 0.4
  rmMaterial.uniforms.uRotateSpeed.value = PARAMS.rotateSpeed ?? 0.5
  rmMaterial.uniforms.uFresnel.value = PARAMS.fresnel ?? 1.5
  rmMaterial.uniforms.uBaseColor.value = PARAMS.baseColor ?? 0.6
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// resize：正方形画布，同时把新尺寸同步进 uResolution uniform
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  rmMaterial.uniforms.uResolution.value.set(s, s)
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#05060a'
resize()
animate()
`.trim()

// ==================== 7.5 ShaderMaterial vs RawShaderMaterial ====================
const RAW_VS_SM_CODE = `// ============================================================
// 总览：ShaderMaterial vs RawShaderMaterial —— 左右对比同一波动效果
// 对应知识点（7.5 两种材质的区别）：
//   1. 左边 ShaderMaterial：内置声明（position/uv/矩阵）由 Three.js 自动注入
//   2. 上方 RawShaderMaterial：什么也不注入，attribute/uniform/精度全部手写
//   3. 两个材质各自持有独立 uniforms，动画循环与 applyParams 需两边同步
//   4. 除声明方式不同，GLSL 逻辑完全一致 —— 证明注入只影响"写法"
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0.5, 5)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 左边：ShaderMaterial —— Three.js 自动注入 position/uv/projectionMatrix 等内置声明
const smMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },    // 动画时钟
    uAmp: { value: 0.25 },  // 波动振幅（参数 waveAmp 控制）
    uHue: { value: 0.55 },  // 基础色相（参数 hue 控制）
  },
  vertexShader: \`
    // 注意：这里没有声明 attribute vec3 position 和 uniform mat4 projectionMatrix
    // 因为 ShaderMaterial 会在编译前自动把内置声明拼在你的代码前面
    uniform float uTime;
    uniform float uAmp;
    varying float vH;  // 归一化波动量（约 -1~1），传给片元着色
    varying vec2 vUv;
    void main() {
      vUv = uv;          // uv：自动注入的 attribute（贴图坐标）
      vec3 p = position; // position：自动注入的 attribute（顶点局部坐标），只读所以先复制
      p.z += sin(p.x * 3.0 + uTime * 2.0) * uAmp; // 沿 z（法线方向）正弦位移，x*3 是空间频率
      vH = p.z / (uAmp + 0.0001) * 0.25 + 0.5; // 归一化到约 0~1（分母加小量防除零）
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); // 矩阵也由注入提供
    }
  \`,
  fragmentShader: \`
    uniform float uHue;
    varying float vH;
    varying vec2 vUv;
    // HSV → RGB 工具函数
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }
    void main() {
      // 色相 = 基础色相 + 波动量偏移；明度随波动量提升 → 波峰亮波谷暗
      vec3 col = hsv2rgb(vec3(uHue + vH * 0.2, 0.75, 0.55 + vH * 0.35));
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
  side: THREE.DoubleSide, // 平面位移后背面可见，需双面渲染
})

// 上方：RawShaderMaterial —— 什么都不注入，内置 attribute/uniform 必须自己声明
const rawMaterial = new THREE.RawShaderMaterial({
  uniforms: {
    uTime: { value: 0 },   // 与左边逻辑相同，但 uniforms 对象相互独立
    uAmp: { value: 0.25 },
    uHue: { value: 0.55 },
  },
  vertexShader: \`
    precision highp float; // Raw 版顶点着色器：精度也建议手写
    // 这些是 WebGL Program 必需的内置输入，RawShaderMaterial 不会帮你写
    attribute vec3 position;         // 每顶点的局部坐标（从 BufferGeometry 传入）
    attribute vec2 uv;               // 每顶点的贴图坐标
    uniform mat4 projectionMatrix;   // 投影矩阵（Three.js 每帧自动填充值）
    uniform mat4 modelViewMatrix;    // 模型视图矩阵（同上，声明了就有值）
    uniform float uTime;
    uniform float uAmp;
    varying float vH;
    varying vec2 vUv;
    void main() {
      // ---- 以下逻辑与左边 ShaderMaterial 完全一致 ----
      vUv = uv;
      vec3 p = position;
      p.z += sin(p.x * 3.0 + uTime * 2.0) * uAmp; // 正弦顶点位移
      vH = p.z / (uAmp + 0.0001) * 0.25 + 0.5;    // 归一化波动量
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float; // 片元着色器必须手动声明精度，否则部分平台编译失败
    uniform float uHue;
    varying float vH;      // varying 必须与顶点着色器两侧同名同类型
    varying vec2 vUv;
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }
    void main() {
      // 与左边唯一的差别：色相多偏移 0.5，方便肉眼区分左右两块
      vec3 col = hsv2rgb(vec3(uHue + vH * 0.2 + 0.5, 0.75, 0.55 + vH * 0.35));
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
  side: THREE.DoubleSide,
})

// 两块并排的平面，共享同一份几何体（省一份顶点内存）
const geo = new THREE.PlaneGeometry(1.8, 1.8, 48, 48) // 48×48 段保证位移平滑
const left = new THREE.Mesh(geo, smMaterial)
left.position.x = -1.05 // 放在左侧
scene.add(left)
const right = new THREE.Mesh(geo, rawMaterial)
right.position.x = 1.05 // 放在右侧预览
scene.add(right)

// 中间分隔线：细长平面作为视觉分界
const divider = new THREE.Mesh(
  new THREE.PlaneGeometry(0.01, 2.4),
  new THREE.MeshBasicMaterial({ color: 0x333a4a })
)
scene.add(divider)

// ---- 渲染循环：两个材质的 uniforms 相互独立，必须分别更新 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  smMaterial.uniforms.uTime.value = t   // 更新左边的时钟
  rawMaterial.uniforms.uTime.value = t  // 更新主演示里的时钟（保证波形同步）
  renderer.render(scene, camera)
}

// 参数同步：一次读出参数值，同时写入两个材质的 uniforms（左右同步变化）
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  const amp = PARAMS.waveAmp ?? 0.25
  const hue = PARAMS.hue ?? 0.55
  smMaterial.uniforms.uAmp.value = amp
  smMaterial.uniforms.uHue.value = hue
  rawMaterial.uniforms.uAmp.value = amp
  rawMaterial.uniforms.uHue.value = hue
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams) // 参数变化时重调

// resize：保持正方形画布并刷新透视相机的投影矩阵
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 改 aspect 后必须调用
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

// ==================== 7.6 顶点动画 ====================
const VERTEX_ANIM_CODE = `// ============================================================
// 总览：顶点着色器动画 —— 飘动的旗帜（顶点位移 + 解析法线光照）
// 对应知识点（7.6 顶点着色器动画）：
//   1. sin(x*freq + t*speed)*amp 波动基本型 + smoothstep 边界衰减（固定旗杆边）
//   2. 位移后法线失真问题：对位移函数求偏导（解析法线）
//   3. varying 联动片元着色：波动量驱动明暗、uv 条纹辅助观察
//   4. 参数控制光源角度，实时验证法线是否正确
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 0.6, 4.2)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const flagMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },        // 动画时钟
    uAmp: { value: 0.35 },      // 波动振幅（参数 waveAmp）
    uFreq: { value: 2.0 },      // 空间频率：波纹密度（参数 waveFreq）
    uSpeed: { value: 2.0 },     // 时间速度：飘动快慢（参数 waveSpeed）
    uLightAngle: { value: 0.6 },// 光源绕 y 轴角度（参数 lightAngle）
  },
  vertexShader: \`
    uniform float uTime;
    uniform float uAmp;
    uniform float uFreq;
    uniform float uSpeed;
    varying vec3 vNormalW; // 世界空间法线，片元着色器做光照用
    varying vec2 vUv;
    varying float vWave;   // 当前波动量（约 -1~1），片元用来提亮波峰

    void main() {
      vUv = uv;
      vec3 p = position; // 复制顶点局部坐标（attribute 只读）
      // 旗帜固定在左边（x=-1.5），越靠右波动越大 —— 模拟布料固定边
      float factor = smoothstep(-1.5, 1.5, p.x); // 左端 0（不动）→ 右端 1（全幅波动），平滑过渡
      float phase = p.x * uFreq + uTime * uSpeed; // 相位 = 空间频率×位置 + 时间速度×时钟
      float wave = sin(phase) * uAmp * factor;    // 正弦波 × 振幅 × 边界衰减因子
      p.z += wave; // 沿 z（平面法线方向）位移 —— 顶点着色器工作在局部空间
      // 顺便让 y 方向轻微起伏，更像布料（cos 与 sin 相位差 90°，混合更自然）
      p.y += cos(phase * 0.7) * uAmp * 0.15 * factor;

      // 解析法线：对 z = sin(x*f + t) 求偏导 dz/dx
      // sin 的导数是 cos，再乘上振幅/衰减因子/频率（链式法则），得到斜率
      float dzdx = cos(phase) * uAmp * factor * uFreq
                 + sin(phase) * uAmp * (factor == 0.0 ? 0.0 : 1.0) * 0.0;
      // 简化：忽略 factor 的导数项，取主项即可
      vec3 n = normalize(vec3(-dzdx, 0.0, 1.0)); // 斜面法线：坡朝右上走法线左倾，故取负
      vNormalW = normalize(mat3(modelMatrix) * n); // 用模型矩阵（取 3×3）把法线转到世界空间
      vWave = wave / (uAmp + 0.0001); // 归一化波动量到 -1~1（+0.0001 防 uAmp=0 除零）
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); // 位移后的裁剪空间位置
    }
  \`,
  fragmentShader: \`
    uniform float uLightAngle;
    varying vec3 vNormalW;
    varying vec2 vUv;
    varying float vWave;

    void main() {
      // 光照方向由参数控制绕 y 轴的角度
      vec3 lightDir = normalize(vec3(sin(uLightAngle), 0.5, cos(uLightAngle))); // 球坐标写法
      float diff = max(dot(normalize(vNormalW), lightDir), 0.0); // Lambert 漫反射（法线·光向，负值截断）
      // 基础色：Three.js 橙 + 波峰提亮
      vec3 base = vec3(0.95, 0.42, 0.12);
      vec3 col = base * (0.35 + diff * 0.75); // 环境光 0.35 + 漫反射 0.75 调制
      col += vWave * 0.15; // 波峰微亮、波谷微暗 —— 让起伏一眼可见
      // 加几道横向条纹，让布料起伏更明显（调试可视化：fract 造 6 道周期条纹）
      col *= 0.9 + 0.1 * smoothstep(0.45, 0.55, fract(vUv.x * 6.0));
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
  side: THREE.DoubleSide, // 布料两面都可见
})

// 高细分平面 —— 顶点越多，波动越平滑（96×64 段约 6000 顶点）
const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 2, 96, 64), flagMaterial)
scene.add(flag)

// 旗杆：普通圆柱 + PBR 材质，与 shader 无关
const pole = new THREE.Mesh(
  new THREE.CylinderGeometry(0.03, 0.03, 2.6, 12),
  new THREE.MeshStandardMaterial({ color: 0x8892a8, metalness: 0.7, roughness: 0.35 })
)
pole.position.set(-1.55, 0, 0) // 放在旗帜固定边（x=-1.5）附近
scene.add(pole)
// 灯光只为旗杆的 MeshStandardMaterial 服务（自定义 shader 不使用场景灯光）
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 1.2)
dl.position.set(2, 3, 4)
scene.add(dl)

// ---- 渲染循环：每帧更新 uTime，GPU 现算所有顶点位置 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  flagMaterial.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

// 参数同步：参数值 → uniforms（改数值不用重编译 shader，丝般顺滑）
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  flagMaterial.uniforms.uAmp.value = PARAMS.waveAmp ?? 0.35
  flagMaterial.uniforms.uFreq.value = PARAMS.waveFreq ?? 2
  flagMaterial.uniforms.uSpeed.value = PARAMS.waveSpeed ?? 2
  flagMaterial.uniforms.uLightAngle.value = PARAMS.lightAngle ?? 0.6
}
applyParams()
if (typeof onParamChange === 'function') onParamChange(applyParams)

// 鼠标拖拽旋转视角（绕原点的简易轨道相机）
let isDragging = false, px = 0, py = 0, ry = 0, rx = 0
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { isDragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { isDragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!isDragging) return
  ry += (e.clientX - px) * 0.008 // 水平位移 → 方位角
  rx = Math.max(-1.2, Math.min(1.2, rx + (e.clientY - py) * 0.008)) // 垂直位移 → 俯仰角，夹在 ±1.2
  px = e.clientX; py = e.clientY
  // 球坐标反算相机位置（半径 4.2），始终看向原点
  camera.position.set(Math.sin(ry) * 4.2 * Math.cos(rx), 0.6 + Math.sin(rx) * 3, Math.cos(ry) * 4.2 * Math.cos(rx))
  camera.lookAt(0, 0, 0)
})

// resize：正方形画布 + 刷新透视投影矩阵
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

// ==================== 7.7 辉光（Glow） ====================
const GLOW_CODE = `// ============================================================
// 总览：辉光（Glow）特效 —— 一个场景演示三种辉光手法
// 对应知识点（7.7 辉光特效：从光晕到 Bloom）：
//   1. 菲涅尔边缘发光：pow(1-dot(N,V), k) 让球体"边缘自发光"
//   2. 径向渐变光晕：CanvasTexture 画渐变圆 + 多层面片加法混合
//   3. 伪 Bloom：最大、最淡的一层光晕模拟"亮部溢出"的全屏泛光
//   4. 脉动动画：sin(t * pulseSpeed) 让辉光有"呼吸感"
// ============================================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x05070d) // 深色背景：辉光在暗处才明显
// 透视相机：这次是真 3D 场景（球体 + 面片光晕）
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0.4, 4)
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio) // 高分屏适配

// ---- 第一步：用 Canvas 2D 画一张"径向渐变"贴图，作为光晕的资源 ----
// 中心亮、边缘透明 —— 廉价辉光的核心素材，比后处理 Bloom 便宜几个数量级
function createGlowTexture() {
  const size = 256                       // 贴图尺寸：256 足够柔和，且省内存
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  // 径向渐变：圆心最亮，向外平滑衰减到完全透明
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)')    // 中心：纯白（会被材质 color 染色）
  g.addColorStop(0.25, 'rgba(255,230,180,0.6)')   // 内圈：暖黄，快速衰减
  g.addColorStop(0.6, 'rgba(255,170,70,0.2)')     // 中圈：橙色余晖
  g.addColorStop(1.0, 'rgba(255,150,50,0.0)')     // 边缘：完全透明（加法混合下不可见）
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(cv)     // Canvas → 贴图，无需加载任何图片文件
}
const glowTex = createGlowTexture()

// ---- 第二步：三层光晕面片（小而亮 → 大而淡），全部加法混合 ----
// 多层不同大小/透明度的叠加 = 光晕的"体积感"；最大最淡的一层即"伪 Bloom"
const haloLayers = [
  { size: 1.3, opacity: 0.55 }, // 紧贴核心的内层光晕：最亮
  { size: 2.4, opacity: 0.22 }, // 中层扩散光晕
  { size: 4.0, opacity: 0.10 }, // 外层"伪 Bloom"：模拟后处理的全屏泛光溢出
]
const halos = haloLayers.map(cfg => {
  const mat = new THREE.MeshBasicMaterial({
    map: glowTex,                  // 渐变贴图提供"中心亮边缘暗"的分布
    color: 0xffa040,               // 染成暖橙色（贴图是白底的，乘上颜色即可）
    transparent: true,             // 开启 alpha 混合（辉光三开关之一）
    opacity: cfg.opacity,          // 基础透明度：层越大面积越淡
    blending: THREE.AdditiveBlending, // 加法混合：颜色相加，暗背景上"发光"
    depthWrite: false,             // 不写深度：透明层之间不能互相遮挡
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.size, cfg.size), mat)
  mesh.userData.baseOpacity = cfg.opacity // 存基准值，动画时在其上做脉动
  mesh.renderOrder = 2              // 透明物体最后画，避免深度问题
  scene.add(mesh)
  return mesh
})

// ---- 第三步：能量核心球体 —— 菲涅尔 shader 自发光 ----
// 边缘亮、中心暗：视线越掠过球面（正对时 dot 大、边缘 dot 小），辉光越强
const coreMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },            // 动画时钟：驱动球体脉动
    uFresnelPower: { value: 3.0 },  // 菲涅尔指数 k：越大辉光越"缩"向轮廓线
    uIntensity: { value: 1.0 },     // 整体发光强度
  },
  vertexShader: \`
    // 把法线和视线方向都转到视图空间，片元里做点积
    varying vec3 vNormal; // 视图空间法线
    varying vec3 vView;   // 从表面指向相机的方向
    void main() {
      // normalMatrix：法线专用矩阵（非均匀缩放时保证法线方向正确）
      vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0); // 顶点在视图空间的位置
      vView = normalize(-mv.xyz); // 位置取反 = 指向相机的方向（相机在视图空间原点）
      gl_Position = projectionMatrix * mv;
    }
  \`,
  fragmentShader: \`
    uniform float uTime;
    uniform float uFresnelPower;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vView;

    void main() {
      // 菲涅尔核心公式：dot(N,V) 正对为 1、边缘趋近 0
      // 1 - dot → 边缘为 1、中心为 0；pow(...,k) 进一步把亮带压向边缘
      float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), uFresnelPower);
      // 轻微脉动：能量球的"呼吸"（0.9~1.0 波动）
      float pulse = 0.9 + 0.1 * sin(uTime * 2.0);
      // 中心给一点暗红底色（避免球心全黑像空心），边缘叠暖橙菲涅尔光
      vec3 col = vec3(0.12, 0.05, 0.02)
               + fres * vec3(1.0, 0.62, 0.22) * uIntensity * 2.2;
      gl_FragColor = vec4(col * pulse, 1.0); // 球体本身不透明，alpha 恒为 1
    }
  \`,
})
const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 48), coreMaterial)
core.renderOrder = 1 // 先画球体，再画光晕面片
scene.add(core)

// 参数状态：JS 侧缓存参数值（脉动/光晕计算在 JS 里做，只有菲涅尔在 shader 里）
const state = { glowIntensity: 1, glowSize: 1, pulseSpeed: 1.5 }

// ---- 渲染循环：菲涅尔时钟 + 光晕脉动 + 面片始终正对相机（billboard） ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  coreMaterial.uniforms.uTime.value = t // 更新 shader 时钟
  // 脉动系数：sin 在 -1~1 波动，映射到 0.85~1.15 的亮度/大小波动
  const pulse = 1 + Math.sin(t * state.pulseSpeed) * 0.15
  // 三层光晕：透明度 = 基准 × 强度参数 × 脉动；大小 = 基准 × 尺寸参数 × 半个脉动
  halos.forEach((h, i) => {
    h.material.opacity = h.userData.baseOpacity * state.glowIntensity * pulse
    const s = state.glowSize * (1 + (pulse - 1) * 0.5)
    h.scale.set(s, s, 1) // PlaneGeometry 的基准尺寸已含层级差异，这里只做整体缩放
    h.lookAt(camera.position) // billboard：面片始终朝向相机，旋转视角也不会"侧过去"
  })
  renderer.render(scene, camera)
}

// 参数同步：参数值写入 shader uniform 与 JS 状态对象
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  state.glowIntensity = PARAMS.glowIntensity ?? 1   // 光晕整体强度
  state.glowSize = PARAMS.glowSize ?? 1             // 光晕整体大小
  state.pulseSpeed = PARAMS.pulseSpeed ?? 1.5       // 脉动速度
  coreMaterial.uniforms.uFresnelPower.value = PARAMS.fresnelPower ?? 3 // 菲涅尔指数
  coreMaterial.uniforms.uIntensity.value = 0.5 + state.glowIntensity * 0.5 // 球体随强度微调
}
applyParams() // 初始同步一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 参数变化时重调

// 鼠标拖拽旋转视角（绕原点的简易轨道相机）
let isDragging = false, px = 0, py = 0, ry = 0, rx = 0.1
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { isDragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { isDragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!isDragging) return
  ry += (e.clientX - px) * 0.008 // 水平位移 → 方位角
  rx = Math.max(-1.2, Math.min(1.2, rx + (e.clientY - py) * 0.008)) // 垂直位移 → 俯仰角
  px = e.clientX; py = e.clientY
  // 球坐标反算相机位置（半径 4），始终看向原点
  camera.position.set(Math.sin(ry) * 4 * Math.cos(rx), 0.4 + Math.sin(rx) * 3, Math.cos(ry) * 4 * Math.cos(rx))
  camera.lookAt(0, 0, 0)
})

// resize：保持正方形画布 + 刷新透视投影矩阵
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 改 aspect 后必须调用
}
window.addEventListener('resize', resize)

// 挂载画布并居中
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#05070d'
resize()
animate()
`.trim()

export const ch07: IChapter = {
  id: 'ch07',
  title: '第七章：Shader 编程',
  description: 'GLSL 顶点/片元着色器，自定义视觉效果',
  icon: 'Wand2',
  sections: [
    {
      id: 'ch07-sec01',
      title: '7.1 GLSL 基础与 ShaderMaterial',
      chapterId: 'ch07',
      content: `## 一、着色器是什么？先建立直觉

着色器（Shader）是**运行在 GPU 上的小程序**，用 GLSL（OpenGL Shading Language）编写。它和你在 JavaScript 里写的程序有本质区别：JS 是**串行**的 —— 一条一条语句执行；而着色器是**大规模并行**的 —— GPU 上有成千上万个核心，**同一个程序同时对不同的数据执行**。

想象一个工厂流水线：一个工人（CPU 核心）再快，也只能一个一个处理产品；而 GPU 是一万个工人同时上岗，每个工人处理一个像素。这就是为什么着色器里**不能有"上一步影响下一步"的逻辑**（比如"如果左边像素是红色就……"），每个顶点/片元的计算都是独立的。

### 两种着色器

在渲染管线中，着色器有两个关键的"可编程阶段"：

- **顶点着色器（Vertex Shader）**：对**每个顶点**执行一次。输入是顶点的原始数据（位置、法线、UV），输出是它在**裁剪空间**（可粗略理解为屏幕空间）的位置。你可以在这里移动顶点，做出波浪、扭曲、膨胀等形变。
- **片元着色器（Fragment Shader）**：对**每个像素**（严格说是片元）执行一次。输入是光栅化插值后的数据（颜色、UV、法线），输出是这个像素的最终颜色。你可以在这里做贴图采样、光照计算、程序化纹理。

一个 100 万顶点的模型，顶点着色器每帧要执行 100 万次；一个 1920×1080 的画布，片元着色器每帧要执行约 200 万次。JS 里写个 200 万次循环每帧早就卡死了，GPU 却轻松胜任 —— 这就是着色器存在的意义。

## 二、GLSL 语法与原理剖析

### 2.1 变量限定符：GLSL 最重要的概念

GLSL 中声明变量必须带上限定符，它决定了**数据从哪里来、到哪里去**：

\`\`\`glsl
// 顶点着色器中
attribute vec3 position;   // attribute：每个顶点不同的数据（从 BufferGeometry 传入）
uniform mat4 projectionMatrix; // uniform：所有顶点共享的数据（从 JS 传入）
varying vec2 vUv;          // varying：从顶点着色器传给片元着色器，会被插值
\`\`\`text

逐个解释：

| 限定符 | 方向 | 说明 |
|--------|------|------|
| \`attribute\` | CPU → 顶点着色器 | 每个顶点独享：位置、法线、UV、顶点色等 |
| \`uniform\` | CPU → 两种着色器 | 全局共享、每次 draw call 只有一份：时间、矩阵、光源参数 |
| \`varying\` | 顶点着色器 → 片元着色器 | 自动插值：顶点上写的值，到片元里变成平滑过渡的值 |

**varying 插值**是初学者最容易忽视的机制：假设三角形一条边的两个顶点分别输出 \`vColor = 0.0\` 和 \`vColor = 1.0\`，那么片元着色器在这条边中点处拿到的 \`vColor\` 就是 0.5。这就是为什么 3D 模型上三个顶点颜色就能渲染出平滑渐变。

眼见为实 —— 下面这个最小 demo 给三角形的三个顶点各写一种颜色，看看 varying 如何把它们插值成渐变（试着改顶点颜色）：

\`\`\`demo
ch07-demo-varying-tricolor
\`\`\`

### 2.2 向量与矩阵：GLSL 的"原生类型"

GLSL 内置了 \`vec2/vec3/vec4\`（浮点向量）和 \`mat2/mat3/mat4\`（矩阵），以及非常方便的**分量访问（swizzling）**：

\`\`\`glsl
vec4 color = vec4(1.0, 0.5, 0.2, 1.0);
vec3 rgb = color.rgb;   // 取前三分量
vec2 rg = color.rg;     // 任意组合，甚至 color.gr
float sum = color.r + color.g + color.b;
vec3 p = vec3(1.0);
// p 现在是 (1.0, 1.0, 1.0) —— 单值构造会填满所有分量
\`\`\`text

常用内置函数（GPU 有硬件级加速，放心用）：

- 数学：\`sin/cos/pow/abs/floor/fract/mod\`
- 插值与限制：\`mix(a,b,t)\`（线性插值）、\`clamp(x,min,max)\`、\`smoothstep(a,b,x)\`（平滑阶梯，特效神器）
- 几何：\`dot\`（点积）、\`length\`、\`normalize\`、\`reflect\`（反射向量）
- 分量操作：\`min/max\` 对向量也有效

### 2.3 内置变量：输入与输出

WebGL1 环境下（Three.js 默认生成的就是 WebGL1 风格着色器）：

\`\`\`glsl
// ---- 顶点着色器 ----
// 输入（ShaderMaterial 自动注入声明）
attribute vec3 position;      // 顶点局部坐标
attribute vec3 normal;        // 顶点法线
attribute vec2 uv;            // 贴图坐标 (0~1)
uniform mat4 modelViewMatrix; // 模型 × 视图矩阵
uniform mat4 projectionMatrix;// 投影矩阵
// 输出（必须写）
// gl_Position: vec4，裁剪空间位置

void main() {
  // 经典三段式：局部坐标 → 世界/观察坐标 → 裁剪坐标
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}

// ---- 片元着色器 ----
// 输出（必须写）
// gl_FragColor: vec4，这个像素的最终颜色 RGBA（0~1）
void main() {
  gl_FragColor = vec4(1.0, 0.5, 0.2, 1.0);
}
\`\`\`text

注意 \`gl_Position\` 是 \`vec4\` —— 第四个分量 w 用于透视除法，通常写 1.0。而 \`uv\` 的 (0,0) 在左下角，(1,1) 在右上角。

## 三、Three.js 中的 ShaderMaterial：API 与 Uniform 表

\`ShaderMaterial\` 让你写完全自定义的着色器，同时 Three.js 帮你注入了很多有用的东西（声明部分自动拼在代码前面，无需手写）：

| 变量名 | 类型 | 注入位置 | 说明 |
|--------|------|---------|------|
| \`position\` | attribute vec3 | 顶点 | 顶点局部坐标 |
| \`normal\` | attribute vec3 | 顶点 | 顶点法线 |
| \`uv\` | attribute vec2 | 顶点 | 贴图坐标（0~1）|
| \`projectionMatrix\` | uniform mat4 | 顶点+片元 | 投影矩阵 |
| \`modelViewMatrix\` | uniform mat4 | 顶点+片元 | 模型视图矩阵 |
| \`modelMatrix\` / \`viewMatrix\` | uniform mat4 | 顶点+片元 | 分开的模型/视图矩阵 |
| \`cameraPosition\` | uniform vec3 | 顶点+片元 | 相机世界坐标 |
| \`gl_Position\` | vec4（输出） | 顶点 | 裁剪空间位置 |
| \`gl_FragColor\` | vec4（输出） | 片元 | 最终颜色 |

Uniform 从 JS 侧传入时的类型对照：

| GLSL 类型 | JS 传值方式 |
|-----------|------------|
| \`float\` | \`{ value: 1.0 }\`（数字）|
| \`vec2 / vec3 / vec4\` | \`{ value: new THREE.Vector2/3/4(...) }\` |
| \`mat4\` | \`{ value: new THREE.Matrix4() }\` |
| \`sampler2D\`（贴图）| \`{ value: new THREE.Texture(canvasOrImage) }\` |
| 颜色数组 | \`{ value: [c1, c2] }\`（对应 \`uniform vec3 colors[2]\`）|

更新 uniform 只需：\`material.uniforms.uTime.value = t\`，GPU 每次绘制自动读取最新值。

先用一个最小的全屏 demo 体会"uniform 改一个数、整屏颜色实时变"—— 修改参数值就是在改 uniform，shader 本身不需要重新编译：

\`\`\`demo
ch07-demo-uniform-mix
\`\`\`

## 四、右侧预览示例代码逐段讲解

主演示的波浪效果完整展示了"顶点位移 + 颜色渐变"这一最经典的 shader 组合：

**1) uniforms 定义（JS 侧）**：声明了 5 个 uniform —— 时间 \`uTime\` 和 4 个可调参数。命名加 \`u\` 前缀是社区惯例，避免和内置变量撞名。

**2) 顶点着色器核心**：

\`\`\`glsl
vec3 pos = position;                    // 复制一份，别直接改 position
float wave1 = sin(pos.x * uWaveFreq + uTime * uWaveSpeed) * uWaveHeight;
float wave2 = sin(pos.y * uWaveFreq * 0.8 + uTime * uWaveSpeed * 0.7) * uWaveHeight * 0.5;
pos.z += wave1 + wave2;                 // 位移发生在 z 轴（平面的法线方向）
vElevation = (wave1 + wave2) / (uWaveHeight * 1.5) * 0.5 + 0.5; // 归一化到 0~1
\`\`\`text

两个要点：\`sin(x * freq + time * speed)\` 是所有波动效果的基本型 —— 频率控制密集程度，速度控制流动快慢；\`vElevation\` 把高度压缩到 0~1，作为 varying 传下去，片元着色器直接用它决定颜色明暗。

**3) 片元着色器**：用 \`hsv2rgb\` 把"高度 → 色相 + 亮度"映射成渐变色，再叠加 \`vElevation²\` 让波峰更亮（平方放大了高值差异，对比更明显）。

**4) 高细分平面**：\`PlaneGeometry(6, 6, 64, 64)\` 有 64×64 段 = 4225 个顶点。顶点越少波浪越"棱角分明"—— 试着把 64 改成 8 看看效果。

## 五、常见坑

- **编译错误没有任何提示**：GLSL 拼错一个分号，整个材质直接不渲染或输出纯白/纯黑，控制台只有一行难懂的 WebGL 错误。调试技巧：**每次只改一处，改完立刻运行**；注释掉一半代码做二分排查。可以在浏览器控制台用 \`renderer.getContext().getError()\` 辅助。
- **精度声明**：WebGL1 片元着色器**没有默认精度**，Three.js 注入了 \`precision highp float;\`，所以你用 ShaderMaterial 时不用写；但如果用 RawShaderMaterial（见 7.5 节）就必须手写，否则很多平台直接编译失败。
- **varying 必须两边同名同类型**：顶点着色器声明 \`varying float vElevation;\`，片元着色器也必须一模一样地声明，多一个或少一个都会链接失败。
- **float 字面量**：GLSL 里 \`1\` 是 int，\`1.0\` 才是 float，\`float x = 1;\` 会报错；\`position.x * 2\`（int 乘 float）在严格实现上也可能报错，务必写 \`2.0\`。
- **不要修改 attribute 变量本身**：\`position = pos;\` 是非法的，attribute 是只读输入。

> 💡 **小贴士**：Shadertoy 是全球最大的 shader 社区，主演示里的示例本质上就是一个"迷你 Shadertoy"。但注意 Shadertoy 用的是 WebGL2 语法（\`in/out\` 代替 \`attribute/varying\`），搬到 Three.js 时要做语法转换。

## 六、练习实验

> 🎯 **练习 1**：把顶点着色器里的 \`sin\` 换成 \`sin(...) * cos(pos.y * 3.0)\`，观察波浪如何变成"网格状涟漪"。
>
> 🎯 **练习 2**：在片元着色器中加一条等高线：\`if (fract(vElevation * 10.0) < 0.1) col = vec3(1.0);\`，地形图会浮现等高线。
>
> 🎯 **练习 3**：把 \`vElevation\` 乘以 -1 再运行，理解"高度映射颜色"的方向是可以反转的。

> 🎯 **调整参数**：试试改变波高、波速、频率，观察波浪的形态变化。注意到了吗？顶点的 z 坐标变化同时影响了形状（顶点着色器）和颜色（片元着色器）—— 这就是 varying 桥接两个阶段的威力。`,
      demoCode: SHADER_WAVE_CODE,
      params: [
        { key: 'waveHeight', label: '波高', min: 0, max: 2, step: 0.05, default: 0.8, group: '波浪' },
        { key: 'waveFreq', label: '频率', min: 0.5, max: 5, step: 0.1, default: 2, group: '波浪' },
        { key: 'waveSpeed', label: '速度', min: 0.2, max: 3, step: 0.1, default: 1.2, group: '波浪' },
        { key: 'hueShift', label: '色相偏移', min: 0, max: 1, step: 0.01, default: 0.5, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 25,
    },
    {
      id: 'ch07-sec02',
      title: '7.2 噪声与程序化纹理',
      chapterId: 'ch07',
      content: `## 一、什么是噪声？先建立直觉

先思考一个问题：如何在 shader 里生成"看起来自然随机"的图案？

直接用随机数不行 —— 纯随机（白噪声）每个像素独立跳变，看起来是电视雪花屏，毫无"自然"感。自然界的纹理（山脉、云层、木纹）的共同特征是：**随机但有连续性** —— 相邻位置的值接近，远处才慢慢偏离。

噪声函数（Noise Function）就是为此设计的**确定性伪随机**函数：

- **确定性**：相同输入永远得到相同输出（这一点至关重要，否则每帧地形都会变个样）
- **伪随机**：宏观上看是随机的，无规律可循
- **连续**：相邻输入的输出是平滑过渡的，不会跳变

最经典的是 Perlin Noise（Ken Perlin 因它拿了奥斯卡技术奖），后来有优化版 Simplex Noise。本节示例用的是最容易理解的**值噪声（Value Noise）**。

## 二、值噪声的原理剖析：三步造噪声

### 第一步：哈希 —— 把坐标变成随机数

\`\`\`glsl
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
\`\`\`text

这行是 shader 世界最著名的"祖传代码"，逐个拆解：

- \`dot(p, vec2(127.1, 311.7))\`：把 2D 坐标压成一个浮点数。选 127.1/311.7 这两个"魔法数"是因为它们的点积能充分打散输入
- \`sin(...) * 43758.5453\`：正弦放大 —— sin 的小数部分对输入极其敏感，乘一个大数后微小差异被放大成完全不同的值
- \`fract(...)\`：取小数部分，映射到 0~1

结果：整数坐标 (0,0)、(1,0)、(0,1) 各自得到互不相关却又永远不变的"随机值"。

### 第二步：插值 —— 把格子平滑填充

哈希只在整数点有值，格子内部怎么填？双线性插值：

\`\`\`glsl
float noise(vec2 p) {
  vec2 i = floor(p);   // 所在格子的左下角坐标（整数）
  vec2 f = fract(p);   // 在格子内的偏移（0~1）
  f = f * f * (3.0 - 2.0 * f); // smoothstep 缓动 —— 关键！
  float a = hash(i);                    // 左下角
  float b = hash(i + vec2(1.0, 0.0));   // 右下角
  float c = hash(i + vec2(0.0, 1.0));   // 左上角
  float d = hash(i + vec2(1.0, 1.0));   // 右上角
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); // x 方向插值后再 y 方向插值
}
\`\`\`text

第 4 行 \`f = f * f * (3.0 - 2.0 * f)\` 是 smoothstep 公式：如果直接线性插值，格子在整数边界处会出现明显"折痕"；这个三次多项式让过渡在两端"放缓"，整张图就平滑了。

左白噪声、右平滑噪声 —— 同一个 hash 函数的两种用法，对比着看最直观：

\`\`\`demo
ch07-demo-hash-vs-noise
\`\`\`

### 第三步：FBM —— 分形叠加，从"棉絮"到"山脉"

单层噪声只有一个尺度，看起来像模糊的云。真实地形是大起伏 + 中起伏 + 细皱纹的多尺度叠加，这就是 **FBM（分形布朗运动）**：

\`\`\`glsl
float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;   // 振幅：每层减半
  float freq = 1.0;  // 频率：每层翻倍
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uOctaves) break; // GLSL 的循环边界必须是编译期常量，用 if 提前退出
    value += amp * noise(p * freq);
    freq *= 2.0;
    amp *= 0.5;
  }
  return value;
}
\`\`\`text

数学表达：\`fbm(p) = noise(p) + 0.5 * noise(2p) + 0.25 * noise(4p) + ...\`。每一层称为一个"八度（octave）"，层数越多细节越丰富，但耗时也线性增加。

> 注意循环写法：WebGL1 要求 \`for\` 循环边界是编译期常量，所以固定写 8 次再用 \`if (float(i) >= uOctaves) break;\` 动态截断 —— 这是 shader 里控制"循环层数"的标准手法。

## 三、Uniform 表与噪声家族

| 噪声类型 | 特点 | 典型用途 |
|---------|------|---------|
| 值噪声（本节）| 格子角随机值插值，实现最简单，略有"块状感" | 教学、快速原型 |
| Perlin 噪声 | 格子角随机**梯度**，更平滑无网格痕迹 | 经典地形、云 |
| Simplex 噪声 | 单纯形网格，维度越高越快、伪影越少 | 现代主流选择 |
| Worley/细胞噪声 | 输出"最近细胞中心距离"，天然孔洞图案 | 石头、水滴、皮肤 |

本节示例的 uniform：

| Uniform | 类型 | 作用 |
|---------|------|------|
| \`uTime\` | float | 时间，驱动噪声采样点漂移 |
| \`uScale\` | float | 噪声尺度（越大纹理越细密）|
| \`uOctaves\` | float | FBM 层数（1~6）|
| \`uSpeed\` | float | 漂移速度 |
| \`uHeight\` | float | pow 指数，控制对比度 |

## 四、代码逐段讲解

**1) 满屏四边形技巧**：示例没有用透视相机 + 3D 模型，而是 \`OrthographicCamera(-1,1,1,-1,0,1)\` + \`PlaneGeometry(2,2)\` —— 一个正好铺满视口的平面。这是"全屏 shader 特效"的标准做法（Shadertoy 就是这么工作的），你之后做的所有 2D 特效都会复用这个骨架。

**2) 顶点着色器极简**：

\`\`\`glsl
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
\`\`\`text

只干一件事：把 uv 传给片元着色器。全屏特效的所有计算都在片元着色器。

**3) 动画原理**：\`uv.y += uTime * uSpeed * 0.1;\` —— 不是移动图案，而是**移动采样点**。时间让"观察噪声的窗口"向上漂，看起来地形在向下流动。\`uv.x += sin(uTime * 0.1) * 0.3\` 再叠加一个缓慢左右摆动，避免机械感。

**4) 高度映射颜色**：\`pow(n, uHeight)\` 先调整对比度（指数 >1 压暗中间调，突出高峰），再用四段 \`mix\` 把 0~1 的高度映射为 深蓝 → 青 → 黄 → 橙红 的热图。这种"分段 mix"比彩虹映射可控性强得多。

## 五、常见坑

- **精度不足导致的大网格闪面**：\`sin\` 哈希在坐标很大时（比如 >10000）会超出 float 精度，出现规律性条纹或闪烁。解决：控制坐标范围，或改用更稳的哈希（如基于 \`fract(x*0.1031)\` 的无 sin 哈希）。
- **想要"每次随机、但帧间稳定"**：给噪声坐标加一个固定的随机偏移（种子），而不是每帧重新随机 —— 记住噪声必须是确定性的。
- **FBM 层数参数的浮点比较**：uniform 是 float，JS 传来的层数要经过 \`float(i) >= uOctaves\` 比较，不要用 \`int\` uniform（WebGL1 不支持在循环条件里灵活使用）。
- **性能**：每个片元跑 6 层 FBM × 5 次 noise 调用是很贵的，全屏跑可能掉帧。发布前控制 octaves，或降低 renderer 像素比。

> 💡 **小贴士**：把 \`hash\` 里的 43758.5453 换成 83758.5453，地形就完全变了 —— 这个常数相当于"随机种子"。很多游戏用不同的种子常数生成不同的世界。

## 六、练习实验

> 🎯 **练习 1**：把 FBM 里的 \`amp *= 0.5\` 改成 \`amp *= 0.7\`，细节层权重变大，地形会变"粗糙"。
>
> 🎯 **练习 2**：把颜色映射里的蓝色区间 (n<0.3) 全部改成 \`vec3(0.9)\`（白色），你就得到了一张"雪顶山脉"图。
>
> 🎯 **练习 3**：把 \`uv.y += uTime * ...\` 注释掉，确认地形静止 —— 体会"确定性伪随机"：图案永远一样，变的是采样窗口。

> 🎯 **调整参数**：试试改变噪声尺度（越大地形越细密）、速度、层级数（越多细节越丰富）。理解「确定性伪随机」—— 相同参数下地形永远一样。`,
      demoCode: SHADER_NOISE_CODE,
      params: [
        { key: 'scale', label: '噪声尺度', min: 0.5, max: 8, step: 0.1, default: 3, group: '噪声' },
        { key: 'octaves', label: '叠加层数', min: 1, max: 6, step: 1, default: 4, group: '噪声' },
        { key: 'speed', label: '动画速度', min: 0, max: 2, step: 0.1, default: 0.5, group: '动画' },
        { key: 'height', label: '对比度', min: 0.3, max: 3, step: 0.1, default: 1.2, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 25,
    },
    {
      id: 'ch07-sec03',
      title: '7.3 火焰特效',
      chapterId: 'ch07',
      content: `## 一、片元着色器做 2D 特效：直觉

片元着色器不只可以给 3D 物体上色 —— 它还可以在一个平面上**完全程序化**地生成视觉效果：火焰、激光、传送门、能量盾……不需要任何贴图资源，只要数学公式。

核心心法可以概括为一句话：**特效 = 形状函数 × 噪声扰动 × 颜色渐变 × 时间**。

- **形状函数**：用数学定义"特效的大轮廓"（火焰是下宽上窄的水滴形）
- **噪声扰动**：用噪声打破轮廓的规则感（火舌的抖动）
- **颜色渐变**：把"到中心的距离"或"高度"映射成黑体辐射式的颜色（白→黄→橙→红）
- **时间**：让噪声采样点随时间流动，产生动态

## 二、关键 GLSL 技术剖析

### 2.1 smoothstep：特效形状的第一块积木

\`\`\`glsl
float smoothstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
\`\`\`text

它输出一个 0~1 的平滑开关：x 远小于 edge0 时为 0，远大于 edge1 时为 1，中间平滑过渡。**所有"软边形状"都是用它做的**。示例中的火苗轮廓：

\`\`\`glsl
float width = 0.35 + y * 0.15; // 火焰宽度随高度略变
float shape = 1.0 - smoothstep(width * (1.0 - y * 0.3),
                               width * (1.0 - y * 0.3) + 0.02,
                               abs(uv.x - 0.5));
\`\`\`text

\`abs(uv.x - 0.5)\` 是"到中轴线的水平距离"；smoothstep 判断它是否超出半宽；\`1.0 - ...\` 反转成"在轮廓内为 1，轮廓外为 0"。edge1 和 edge0 只差 0.02，所以边缘非常锐利 —— 想要更"糊"的火焰就调大这个差值。

先把 smoothstep 本身看清楚 —— 上半屏是函数曲线（虚线是线性插值对照），下半屏是它生成的软边渐变；修改参数值改变过渡带宽度：

\`\`\`demo
ch07-demo-smoothstep
\`\`\`

### 2.2 边缘扰动：噪声加在"哪里"很重要

让火焰边缘抖动，有两种思路：扰动**采样坐标**（domain warp）或扰动**结果值**。示例用的是后者：

\`\`\`glsl
float n1 = fbm(vec2(uv.x * 3.0, y * 4.0 + t * 0.8));  // 低频噪声：大幅度摆动
float n2 = fbm(vec2(uv.x * 6.0 - t * 0.5, y * 6.0 + t * 1.2)); // 高频噪声：细碎抖动
float noiseVal = (n1 + n2 * 0.5) * uNoiseAmp;
float alpha = shape * smoothstep(1.0, 0.2, y / uHeight) * (0.6 + noiseVal);
\`\`\`text

注意三个细节：

1. **两层不同频率的噪声叠加**（低频大幅度 + 高频小碎动），层次感立刻出来
2. **噪声坐标里加时间 t**：\`y * 4.0 + t * 0.8\` —— 采样窗口向下移动，火焰看起来向上窜。这就是"火焰向上飘"的全部秘密
3. 噪声调制的是 **alpha 的乘法因子**（0.6 + noiseVal），轮廓基础形状仍在，只是被撕扯出明暗与豁口

### 2.3 黑体辐射式渐变：火焰为什么是"下白上红"

真实火焰底部温度高（白/黄）、上部温度低（红/暗红）。示例用分段 mix 硬编码了这个物理直觉：

\`\`\`glsl
if (y < 0.25) {
  col = mix(vec3(1.0, 1.0, 0.9), vec3(1.0, 0.8, 0.2), y / 0.25); // 白 → 黄
} else if (y < 0.6) {
  col = mix(vec3(1.0, 0.7, 0.1), vec3(1.0, 0.3, 0.05), (y - 0.25) / 0.35); // 黄 → 橙红
} else {
  col = mix(vec3(0.9, 0.2, 0.05), vec3(0.5, 0.05, 0.0), (y - 0.6) / 0.4); // 橙红 → 暗红
}
\`\`\`text

想换成"魔法蓝火"？把这三组颜色换成蓝白→青→深蓝即可 —— 结构不变，只换色板。

## 三、材质配置表：透明混合的关键开关

火焰这类特效在 ShaderMaterial 上需要三个配套设置，缺一个效果都不对：

| 配置 | 作用 | 不开会怎样 |
|------|------|-----------|
| \`transparent: true\` | 开启 alpha 混合 | 半透明部分变成实心 |
| \`blending: THREE.AdditiveBlending\` | 加法混合（颜色相加而非覆盖）| 火焰变"实心塑料片"，没有通透感 |
| \`depthWrite: false\` | 不写入深度缓冲 | 和其他透明物体相交时出现黑色遮挡块 |

**加法混合的原理**：混合公式从 \`src * a + dst * (1-a)\`（普通 alpha 混合）变成 \`src * a + dst\`（叠加）。黑色（加 0）完全不影响背景，亮色让背景更亮 —— 所以加法混合的特效在深色背景上"自带透明"，且重叠处自然变亮，天然适合火焰这类发光体。

**为什么火焰要选加法混合而不是普通透明**：火焰是"光"而不是"遮挡物"。普通 alpha 混合的语义是"这块半透明物体挡住了背后的东西"，而加法混合的语义是"这块区域往画面里注入光"。两朵火焰重叠时，加法混合自然变得更亮 —— 与真实火苗交叠的视觉效果一致；普通混合则会互相"吞掉"透明度，重叠处反而变暗变脏。

**火焰的动态来自哪里**：仔细看会发现火焰动画的每一帧，形状函数（水滴轮廓）其实从未变过，变的只是噪声采样窗口在坐标系里滑动。换句话说：**静态轮廓 × 移动的噪声 = 动态特效**。这是程序化动画的核心思想 —— 不存储动画数据，只用一个 \`uTime\` 驱动采样点，视觉上就"活"了。同理，篝火、喷气尾焰、岩浆，都可以用同一套骨架换参数得到。

### 本节 Uniform 表

| Uniform | 类型 | 作用 |
|---------|------|------|
| \`uTime\` | float | 驱动噪声流动 |
| \`uHeight\` | float | 火焰有效高度（控制 alpha 渐隐起点）|
| \`uNoiseAmp\` | float | 边缘扰动强度 |
| \`uSpeed\` | float | 火焰窜动速度 |
| \`uIntensity\` | float | 整体亮度倍率 |

## 四、代码逐段讲解

**1) 全屏正交 + 全屏平面**：和 7.2 相同的骨架，火焰画在一张 1.4×1.8 的平面（PlaneGeometry）上，挂在正交相机前。

**2) 底座光晕**：一个 \`CircleGeometry\` + MeshBasicMaterial + 加法混合，放在火焰底部模拟"火光照亮地面"。它的透明度在 JS 动画循环里 \`0.35 + sin(t*3)*0.1\` 脉动 —— 特效不一定全在 shader 里，简单的部分用普通 Mesh 反而更省。

**3) 高度渐隐**：\`smoothstep(1.0, 0.2, y / uHeight)\` —— 注意参数顺序反着写（edge0 > edge1）时 smoothstep 输出反转，y 越小值越接近 1。这是"底部实、顶部虚"的简洁写法。

**4) JS 侧与 shader 的协作**：\`fire.scale.set(1, height/1.6, 1)\` 在 JS 里缩放平面，shader 里的 uv 不变 —— 形状函数照旧工作，只是整体被拉高。

## 五、常见坑

- **忘开 \`transparent\` 却开 \`AdditiveBlending\`**：加法混合照样生效但 alpha 被忽略，火焰的渐隐完全消失。三个开关要一起开。
- **\`depthWrite: false\` 忘记**：两个加法混合特效前后重叠时，先渲染的会把后渲染的"挡掉"一块 —— 不是不渲染，是深度测试没通过。特效面片一律关深度写入。
- **渲染顺序**：多个透明物体要手动 \`renderOrder\` 或由近到远排序，WebGL 透明混合对顺序敏感。
- **噪声太强导致 alpha 超 1**：记得 \`clamp(alpha, 0.0, 1.0)\`，示例里就有这一句。
- **颜色乘出纯白块**：\`col *= uIntensity * (1.0 + noiseVal * 0.5)\`，当 intensity 和噪声都大时三个通道全饱和成白色"死亮"区。适当压低亮度或对 col 也做 tone map（\`col / (1.0 + col)\`）。

> 💡 **小贴士**：把这套"形状 × 噪声 × 渐变 × 加法混合"的模板记熟，你就能徒手写出激光束、能量球、毒雾、传送门 —— 换形状函数和色板而已。

## 六、练习实验

> 🎯 **练习 1**：把颜色映射的三组 RGB 换成 (0.9,0.95,1.0)→(0.3,0.6,1.0)→(0.05,0.1,0.5)，得到一朵"幽蓝鬼火"。
>
> 🎯 **练习 2**：把 \`n2\` 那行注释掉，只剩低频噪声 —— 火焰变得"病恹恹"，体会两层频率的作用。
>
> 🎯 **练习 3**：把噪声坐标里的 \`+ t * 0.8\` 改成 \`- t * 0.8\`，火焰会向下"流"——确认你已经理解采样窗口方向与视觉方向的关系。

> 🎯 **调整参数**：试试改变火焰高度、噪声强度（值越大火焰越扭曲）、速度、火舌数量（亮度），找到你喜欢的火焰形态。`,
      demoCode: SHADER_FIRE_CODE,
      params: [
        { key: 'height', label: '火焰高度', min: 0.5, max: 3, step: 0.1, default: 1.6, group: '形态' },
        { key: 'noiseAmp', label: '扭曲强度', min: 0, max: 1, step: 0.05, default: 0.4, group: '形态' },
        { key: 'speed', label: '上升速度', min: 0.2, max: 3, step: 0.1, default: 1.2, group: '动画' },
        { key: 'intensity', label: '亮度', min: 0.5, max: 2.5, step: 0.1, default: 1.3, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 28,
    },
    {
      id: 'ch07-sec04',
      title: '7.4 射线步进（Raymarching）',
      chapterId: 'ch07',
      content: `## 一、Raymarching 是什么？先建立直觉

传统渲染是"网格渲染"：所有物体都由三角形组成，GPU 用硬件光栅化把三角形画到屏幕上。而 **Raymarching（光线步进）** 是一种**不依赖三角形网格**的渲染技术 —— 直接用数学公式描述几何体，然后用射线一步步推进求交点。

直觉类比：你在浓雾中走路，看不见墙在哪，但每走一步都能问一声"距离传感器：离最近的墙还有多远？"传感器说 3 米，你就放心走 3 米；再说 0.5 米，就走 0.5 米……直到距离几乎为 0，你撞墙了 —— 交点找到。屏幕上每个像素都派出这样一位"探险家"，就渲染出了整个场景。

这个"距离传感器"就是 **SDF（Signed Distance Field，有符号距离场）**。

### SDF：正数在外、零在表面、负数在内

每个几何体用一个函数 \`sdf(p)\` 表示：输入空间中任意点 p，返回这个点到物体表面的**最近距离**：

\`\`\`glsl
float sdSphere(vec3 p, float r) {
  return length(p) - r;  // 到球心距离减半径
}
\`\`\`text

- 返回 0.7：p 在物体外 0.7 米处
- 返回 0：p 恰好在表面上
- 返回 -0.3：p 在物体内部 0.3 米深处

"有符号"的意义就在于此 —— 它不仅告诉你多远，还告诉你里外。

## 二、核心算法与 GLSL 剖析

### 2.1 光线步进主循环

\`\`\`glsl
float t = 0.0;                       // 已沿射线走过的距离
for (int i = 0; i < 80; i++) {       // 最多 80 步（必须有限！）
  vec3 p = ro + rd * t;              // 当前位置 = 起点 + 方向 × 距离
  float d = sceneSDF(p);             // 传感器读数
  if (d < 0.001) {                   // 足够近 → 命中表面
    hit = 1.0;
    break;
  }
  if (t > 10.0) break;               // 走太远 → 放弃（背景色）
  t += d;                            // 关键：直接前进"安全距离"
}
\`\`\`text

为什么可以放心前进 d？因为 SDF 保证：**以 p 为球心、d 为半径的球体内绝对没有表面**（这是"距离场"的数学定义）。这叫 sphere tracing，比盲目小步前进快几个数量级。

### 2.2 SDF 组合：布尔运算竟然是 min/max

这是 SDF 最优雅的地方 —— CSG（实体布尔运算）只是初等函数：

\`\`\`glsl
float opUnion(float a, float b)    { return min(a, b); }        // 并集
float opIntersect(float a, float b){ return max(a, b); }        // 交集
float opSubtract(float a, float b) { return max(a, -b); }       // a 减 b（挖洞）
\`\`\`text

直觉：两个物体的距离场，取 min 就是"离谁近算谁" —— 恰好是并集的表面。而**平滑混合**只需要把 min 换成多项式 smin：

\`\`\`glsl
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h); // k 越大融合越"糊"
}
\`\`\`text

k=0 时退化为普通 min（硬边）；k=0.4 时两个球像液体一样"长"在一起。 metaball（橡皮泥融合效果）就是这么来的。

用 2D 距离场把这件事画出来 —— 等高线环是"距表面的等距离线"，修改参数值把 k 从 0 拉大，看两个圆如何"长"在一起：

\`\`\`demo
ch07-demo-smin-2d
\`\`\`

### 2.3 无法解析法线？用梯度逼出来

光照需要法线，但数学表面的法线没有现成公式。利用 SDF 的性质（表面处距离为 0，距离场在表面附近的梯度方向就是法线）：

\`\`\`glsl
vec3 calcNormal(vec3 p) {
  float e = 0.001; // 微小偏移量
  return normalize(vec3(
    sceneSDF(p + vec3(e, 0, 0)) - sceneSDF(p - vec3(e, 0, 0)), // x 方向偏导
    sceneSDF(p + vec3(0, e, 0)) - sceneSDF(p - vec3(0, e, 0)), // y 方向偏导
    sceneSDF(p + vec3(0, 0, e)) - sceneSDF(p - vec3(0, 0, e))  // z 方向偏导
  ));
}
\`\`\`text

本质是数值求偏导（中心差分法）。每个像素要额外调用 6 次 sceneSDF —— 这也是 raymarching 贵的原因之一。

### 2.4 光照：还是那套老朋友

命中表面后，就是标准的着色三件套 —— 和第 3 章的 Phong 模型完全同源：

\`\`\`glsl
float diff = max(dot(normal, lightDir), 0.0);            // 漫反射
float fres = pow(1.0 - max(dot(normal, -rd), 0.0), 2.0); // 菲涅尔（掠射角更亮）
float spec = pow(max(dot(normal, halfDir), 0.0), 32.0);  // 高光
\`\`\`text

\`fres\` 那行值得记：视线越掠过表面（dot 趋近 0），边缘光越强 —— 能量护盾、卡通描边都靠它。

## 三、Uniform 表

| Uniform | 类型 | 作用 |
|---------|------|------|
| \`uTime\` | float | 驱动旋转动画 |
| \`uBlend\` | float | smin 平滑半径 k |
| \`uRotateSpeed\` | float | 场景旋转速度 |
| \`uFresnel\` | float | 边缘光强度 |
| \`uBaseColor\` | float | 基色色相（HSV）|
| \`uResolution\` | float vec2 | 画布尺寸（备用于像素级计算）|

## 四、代码逐段讲解

**1) 场景定义**：两个球 + 一个盒子，先用 smin 融合两个球，再融合盒子 —— 三件物体"焊接"成一个光滑整体。旋转通过**变换采样点**实现（\`p = rotY(angle) * p\`）：不是转动物体，而是让"传感器"绕着反方向转 —— 这是 shader 中一切动画的标准思路（永远变换输入坐标，而不是变换物体）。

**2) 相机设置**：\`ro = vec3(0,0,3)\`（起点），\`rd = normalize(vec3(uv, -1.5))\`（方向）。所有像素的射线像扇面一样张开，-1.5 相当于焦距 —— 改小它相当于广角镜头。

**3) 未命中画背景**：miss 时给一个纵向渐变 —— 让主体有"贴在环境里"的感觉，而不是悬在纯黑中。

## 五、常见坑

- **循环上限必须是常量**：WebGL1 不允许动态循环边界，\`for (int i=0; i<80; i++)\` 写死，需要"可变步数"时用 break 提前退出。
- **性能极易失控**：每个像素 80 步 × sceneSDF（内含 3 个 SDF）+ 6 次法线采样，全屏 1080p 就是数亿次函数调用。移动端先降分辨率、减步数（80 → 48）、简化 SDF。
- **命中阈值和"条纹伪影"**：\`d < 0.001\` 太小会因精度不足永远达不到，射线"穿透"物体出现黑洞；太大表面会"膨胀"。0.001~0.01 之间调。
- **扭曲空间后法线不准**：如果你对采样坐标做了非线性扭曲（如弯曲、折叠），梯度法线只是近似，边缘光照可能轻微错误 —— 通常可以接受。
- **gl_FragColor 的 alpha**：raymarching 输出通常 alpha=1.0，背景靠颜色区分而不是透明。

> 💡 **小贴士**：Shadertoy 上大量"电影级"作品（如仙境、海面）都是纯 raymarching。搜索 "SDF" 标签，找到 iq（Inigo Quilez）的页面 —— 他就是这套技术的布道者，他的博客 iqhp.com 是最好的进阶教材。

## 六、练习实验

> 🎯 **练习 1**：把 \`sdBox\` 换成第二个 \`sdSphere\`（半径 0.45，位置 (0,-0.6,0)），观察四球融合体。
>
> 🎯 **练习 2**：把 smin 换成普通 \`min\`，对比融合处 —— 理解 k 参数的"平滑"含义。
>
> 🎯 **练习 3**：试着实现"挖洞"：\`d = max(smin(s1,s2,uBlend), -sdSphere(p, 0.4));\` —— 在融合体中间挖出一个球形的洞。

> 🎯 **调整参数**：试试改变混合半径（blend）、旋转速度、边缘光强度，观察形态变化。这就是纯数学公式渲染出来的 —— 没有任何模型文件。`,
      demoCode: RAYMARCHING_CODE,
      params: [
        { key: 'blend', label: '混合半径', min: 0, max: 1, step: 0.02, default: 0.4, group: '形态' },
        { key: 'rotateSpeed', label: '旋转速度', min: 0, max: 2, step: 0.1, default: 0.5, group: '动画' },
        { key: 'fresnel', label: '边缘光强度', min: 0, max: 3, step: 0.1, default: 1.5, group: '光照' },
        { key: 'baseColor', label: '色相', min: 0, max: 1, step: 0.01, default: 0.6, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch07-sec05',
      title: '7.5 ShaderMaterial 与 RawShaderMaterial',
      chapterId: 'ch07',
      content: `## 一、两种材质的区别：先建立直觉

前面几节我们一直在用 \`ShaderMaterial\`，你可能已经注意到：顶点着色器里我们**从来没有声明过** \`attribute vec3 position\` 和 \`uniform mat4 projectionMatrix\`，却直接用了它们。这是 Three.js 在编译前**自动把你没写的内置声明拼在了代码前面**。

Three.js 还提供了另一种材质 \`RawShaderMaterial\`（Raw = 生的、未加工的）：**什么都不注入**，你写的代码就是最终代码，内置 attribute/uniform 必须自己一个一个声明。

主演示里的示例把两种材质并排渲染**同一个波动效果** —— 左边 ShaderMaterial、上方 RawShaderMaterial，除了声明方式不同，效果完全一致。你可以随时在编辑器里对比两份 shader 的写法差异。

| 对比项 | ShaderMaterial | RawShaderMaterial |
|--------|---------------|-------------------|
| 内置 attribute（position/normal/uv）| 自动注入声明 | 必须手写 \`attribute vec3 position;\` |
| 内置 uniform（projectionMatrix 等）| 自动注入声明 | 必须手写 \`uniform mat4 ...;\` |
| 精度声明 | 自动注入 \`precision\` | 片元着色器必须手写 |
| WebGL1/WebGL2 语法适配 | Three.js 自动转换 | 你写什么就是什么 |
| 自定义 uniforms | 支持 | 支持（用法相同）|
| 适用场景 | 99% 的日常开发 | 需要极致控制、复用原生 WebGL 代码、学习底层 |

## 二、注入了什么？拆开看

当你在 ShaderMaterial 里写：

\`\`\`glsl
uniform float uTime;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
\`\`\`text

Three.js 实际送去编译的代码大致是：

\`\`\`glsl
precision highp float;              // ← 注入
uniform mat4 modelMatrix;            // ← 注入
uniform mat4 modelViewMatrix;        // ← 注入
uniform mat4 projectionMatrix;       // ← 注入
uniform mat4 viewMatrix;             // ← 注入
uniform vec3 cameraPosition;         // ← 注入
attribute vec3 position;             // ← 注入
attribute vec3 normal;               // ← 注入
attribute vec2 uv;                   // ← 注入
// ……（还有 normalMatrix、tangent 等按需注入）
uniform float uTime;                 // ← 你写的
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
\`\`\`text

下面是一个能跑起来的最小 RawShaderMaterial：所有内置声明全部手写。★ 试着删掉其中任何一行声明（比如 \`projectionMatrix\`）再运行 —— 画面立刻消失，这就是"Raw"的代价与自由：

\`\`\`demo
ch07-demo-raw-minimal
\`\`\`

### 内置 Uniform / Attribute 完整表

| 变量 | 类别 | 类型 | 含义 |
|------|------|------|------|
| \`position\` | attribute | vec3 | 顶点局部坐标 |
| \`normal\` | attribute | vec3 | 顶点法线（局部空间）|
| \`uv\` | attribute | vec2 | 贴图坐标 |
| \`modelMatrix\` | uniform | mat4 | 模型 → 世界矩阵 |
| \`modelViewMatrix\` | uniform | mat4 | 模型 → 视图矩阵（model × view）|
| \`projectionMatrix\` | uniform | mat4 | 投影矩阵 |
| \`viewMatrix\` | uniform | mat4 | 世界 → 视图矩阵 |
| \`normalMatrix\` | uniform | mat3 | 法线专用矩阵（modelView 的逆转置 3×3）|
| \`cameraPosition\` | uniform | vec3 | 相机在世界空间的位置 |

> ⚠️ RawShaderMaterial 中，上面这些**一个都不会自动出现** —— 你写漏一个 \`projectionMatrix\`，链接直接失败，画面空白。

### 法线为什么需要专属矩阵 normalMatrix？

如果模型有"非均匀缩放"（x 拉伸 2 倍、y 不变），直接用 modelViewMatrix 变换法线会让法线方向出错（不再垂直于表面）。数学上正确做法是乘**逆转置矩阵** —— 这就是 Three.js 备好 normalMatrix 的原因。使用模式：

\`\`\`glsl
vNormalW = normalize(mat3(modelMatrix) * normal); // 粗略做法（均匀缩放时 OK）
vNormal = normalize(normalMatrix * normal);        // 严格做法
\`\`\`text

## 三、代码逐段讲解（对照主演示）

**1) 左边 ShaderMaterial 版**：顶点着色器开头直接用 \`uv\`、\`position\`、\`projectionMatrix\`，一个声明都没有 —— 注入机制在工作。

**2) 上方 RawShaderMaterial 版**：同样的逻辑，但开头多了五行"仪式性"声明：

\`\`\`glsl
precision highp float;
attribute vec3 position;        // 手动声明
attribute vec2 uv;              // 手动声明
uniform mat4 projectionMatrix;  // 手动声明
uniform mat4 modelViewMatrix;   // 手动声明
\`\`\`text

以及片元着色器第一行的 \`precision highp float;\` —— **RawShaderMaterial 的片元着色器不写精度声明，在多数移动端浏览器上直接编译失败**，这是最高频的翻车点。

**3) 共享 uniforms 对象？不行！** 两个材质各自持有独立的 uniforms 对象，所以示例里 JS 动画循环要分别更新 \`smMaterial.uniforms.uTime.value\` 和 \`rawMaterial.uniforms.uTime.value\`，\`applyParams\` 里也要两边同步。当然你也可以让两个材质的 uniform **引用同一个对象**（\`const shared = { value: 0 }\` 同时塞进两边），改一处即可 —— 试试重构。

**4) 对比时的观察点**：除了上方色相偏移 0.5（方便区分左右），两边波形完全同步 —— 证明注入与否只影响"写法"，不影响运行结果。

## 四、常见坑

- **RawShaderMaterial 编译失败但看不到具体错误**：浏览器控制台的 WebGL 报错信息非常晦涩（一长串十六进制）。排查顺序：① 片元有没有 precision；② 用到的每个内置 attribute/uniform 是否都声明了；③ varying 两侧是否一致。
- **声明了却没用的 uniform**：WebGL 驱动可能把没用到的 uniform 优化掉，此时 \`gl.getUniformLocation\` 返回 null，更新无效 —— Three.js 的 uniforms 对象里值还在变但画面不动。确认你的 shader 里真的"用到"了它（参与输出计算）。
- **attribute 名字必须和 Three.js 的约定一致**：\`position\`/\`normal\`/\`uv\` 是 BufferGeometry 里约定好的 attribute 名。自定义 attribute（如每顶点随机值 aRandom）需要在 JS 侧 \`geometry.setAttribute('aRandom', ...)\`，名字两边完全对应。
- **WebGL2 下的语法差异**：Three.js 的 WebGL2 后端会把 ShaderMaterial 里你写的 \`attribute/varying\` 自动转成 \`in/out\`，但 RawShaderMaterial 不会转换 —— 如果你照抄网上 WebGL2 教程的 \`in vec3 position;\` 到 RawShaderMaterial（当前是 WebGL1 环境），会直接编译失败。
- **不要重复声明内置变量**：在 ShaderMaterial 里手写 \`attribute vec3 position;\` 会和注入的声明冲突，某些平台报"重定义"错误。要么全不写（ShaderMaterial），要么全写（RawShaderMaterial）。

> 💡 **小贴士**：想知道 Three.js 到底注入了什么？在控制台打印 \`material.vertexShader\` 看不到（那是源码），但可以用 \`renderer.debug.checkShaderErrors = true\`（默认开启）配合浏览器开发者工具的 WebGLInspector / Spector.js 扩展，抓一帧就能看到最终发往 GPU 的完整 shader 源码 —— 这是调试一切 shader 问题的终极手段。

## 五、练习实验

> 🎯 **练习 1**：把左边 ShaderMaterial 顶点着色器的第一行手动加上 \`attribute vec3 position;\`，运行 —— 观察是否报"重定义"错误（不同平台行为可能不同，但不要依赖这种写法）。
>
> 🎯 **练习 2**：把上方 RawShaderMaterial 的 \`precision highp float;\` 删掉再运行，亲眼见识"黑屏 + 控制台晦涩报错"的classic场景（记得改回来）。
>
> 🎯 **练习 3**：重构 JS 代码，让两个材质共享同一个 \`uTime\` uniform 对象引用，动画循环里只更新一次。

> 🎯 **调整参数**：改变波动幅度与色相，确认左右两边同步变化 —— 它们是同一套 GLSL 逻辑的两种"声明风格"。`,
      demoCode: RAW_VS_SM_CODE,
      params: [
        { key: 'waveAmp', label: '波动幅度', min: 0, max: 0.6, step: 0.02, default: 0.25, group: '波形' },
        { key: 'hue', label: '色相', min: 0, max: 1, step: 0.01, default: 0.55, group: '颜色' },
      ],
      difficulty: 2,
      estimatedMinutes: 20,
      initialCamera: { position: [0, 0.5, 5], target: [0, 0, 0] },
    },
    {
      id: 'ch07-sec06',
      title: '7.6 顶点着色器动画',
      chapterId: 'ch07',
      content: `## 一、顶点动画：先建立直觉

7.1 节的波浪其实在顶点着色器里动了顶点，本节把这个思路正式展开：**不依赖骨骼、不依赖关键帧，只靠一个 \`uTime\` uniform，让几何体在 GPU 上"活"起来**。

为什么要在顶点着色器里做动画，而不是每帧在 JS 里改 geometry？

- **性能**：JS 里改一个 10 万顶点的 BufferAttribute 要循环 10 万次再上传 GPU；顶点着色器里只是改一个公式参数，顶点位置由 GPU 每帧现算 —— CPU 几乎零负担
- **无损**：原始顶点数据永远不变（我们只改渲染结果），随时可以停止动画回到原状
- **可组合**：多个位移公式可以叠加，就像图层一样

典型应用：飘动的旗帜、起伏的海面、呼吸的果冻物体、随风摇摆的草地、能量护盾的脉动。

## 二、顶点位移的核心公式剖析

### 2.1 一切波动的基本型

\`\`\`glsl
pos.z += sin(pos.x * uFreq + uTime * uSpeed) * uAmp;
\`\`\`text

拆开这个公式：

- \`pos.x * uFreq\`：空间频率 —— x 每增加 1，相位走 uFreq 弧度，值越大波越密
- \`uTime * uSpeed\`：时间相位 —— 整个波形随时间平移，产生"流动"感
- \`* uAmp\`：振幅 —— 波的高度
- 位移加在 **z 轴**：因为示例平面默认在 XY 平面上，z 是它的法线方向。如果你先旋转了平面，就要沿它局部空间的法线（+z）位移 —— 顶点着色器工作在**局部空间**，这很重要

### 2.2 边界衰减：让波动"像被固定住"

均匀的波浪是"果冻"，而旗帜是**一边固定、一边飘动**。做法是给振幅乘一个随位置变化的因子：

\`\`\`glsl
float factor = smoothstep(-1.5, 1.5, p.x); // 左边 0，上方 1，中间平滑过渡
float wave = sin(phase) * uAmp * factor;
p.z += wave;
\`\`\`text

\`p.x = -1.5\`（旗杆处）factor=0，完全不动；越往右 factor 越接近 1，波动越大 —— 一面"被风吹动的旗"就出来了。同样的技巧可用于：只有顶端摇摆的草（固定根部）、只有边缘起伏的水面（岸边平静）。

### 2.3 动画之后，法线怎么办？

这是顶点动画**最容易被忽略的一步**：你把表面弄弯了，但 \`normal\` attribute 还是原始的"正对 +z"，用它做光照，整个面一片平光，看不出起伏。

两个解决思路：

**思路 A：解析法线（本节示例）** —— 位移函数是自己写的，可以对它求导。旗帜的表面高度 z = sin(x·f + t)·A，对 x 求偏导：

\`\`\`glsl
float dzdx = cos(phase) * uAmp * factor * uFreq; // sin 的导数是 cos
vec3 n = normalize(vec3(-dzdx, 0.0, 1.0));       // 弯曲表面的近似法线
vNormalW = normalize(mat3(modelMatrix) * n);      // 转到世界空间给片元用
\`\`\`text

直觉：波峰处导数为 0、法线朝 +z；斜坡处导数大、法线向"下坡的反方向"倾斜。注意 \`vec3(-dzdx, 0, 1)\` 里的负号 —— 坡朝右上方走，法线朝左倾。

**思路 B：数值法线（通用）** —— 和 7.4 节的 SDF 梯度法一样，在顶点着色器里把位移函数对 x、y 各采样两次差分。适用于复杂位移（如噪声地形），代价是多算几次位移函数。

### 2.4 顶点动画与片元着色的联动

老朋友 varying 再次登场：把"当前波动量"传下去驱动颜色：

\`\`\`glsl
// 顶点着色器
vWave = wave / (uAmp + 0.0001);   // 归一化到 -1~1，加小量防除零

// 片元着色器
float diff = max(dot(normalize(vNormalW), lightDir), 0.0);
vec3 col = base * (0.35 + diff * 0.75);
col += vWave * 0.15;  // 波峰微亮、波谷微暗
\`\`\`text

分母加 \`0.0001\` 是 shader 里防除零的惯用小技巧（uAmp 可被参数调到 0）。

## 三、Uniform 表

| Uniform | 类型 | 作用 |
|---------|------|------|
| \`uTime\` | float | 动画时钟 |
| \`uAmp\` | float | 波动振幅 |
| \`uFreq\` | float | 空间频率（波纹密度）|
| \`uSpeed\` | float | 时间速度 |
| \`uLightAngle\` | float | 光源绕 y 轴的角度（动态光照方向）|

## 四、代码逐段讲解

**1) 高细分平面是前提**：\`PlaneGeometry(3, 2, 96, 64)\` —— 约 6000 个顶点。把 96 改成 4，旗帜会变成几块硬折面。顶点动画的平滑度完全取决于网格密度，这也是它和"片元 shader 特效"（每像素都算，天然平滑）的本质区别。

左 4×4 段、右 64×64 段，同一份波动 shader 并排对比（线框模式直接暴露顶点网格）—— 这就是为什么顶点动画需要高细分：

\`\`\`demo
ch07-demo-vertex-resolution
\`\`\`

**2) 双向起伏更自然**：\`p.y += cos(phase * 0.7) * uAmp * 0.15 * factor;\` —— 用 cos（与 sin 相位差 90°）加一点轻微的纵向起伏，单一 z 方向的正弦波太"机械"，两种相位混合立刻自然很多。

**3) 光照在片元着色器里做**：光源方向由 uniform \`uLightAngle\` 现算：\`vec3(sin(a), 0.5, cos(a))\` —— 拖动"光照角度"参数时，能清楚看到波峰波谷的明暗随之扫动，这是对"法线是否正确"最直接的验证。

**4) 装饰条纹**：\`smoothstep(0.45, 0.55, fract(vUv.x * 6.0))\` 在 uv 上画 6 道纵向条纹 —— 纯粹为了让人眼更容易追踪布料的拉伸变形。这种"调试可视化"技巧在做复杂位移时非常有用。

## 五、常见坑

- **忘记修正法线**：位移之后继续用原始 \`normal\` 做光照，画面平得像一张纸 —— 光照完全暴露你的法线是假的。本节的解析法线方案就是解药。
- **局部空间 vs 世界空间**：顶点着色器里的 \`position\` 是**局部坐标**。如果 Mesh 本身有旋转（比如旗帜绕 y 转 90°），波沿局部 x 传播，世界看起来是沿 z 传播。法线传给片元前要用 \`mat3(modelMatrix)\`（或 normalMatrix）转到正确空间，光照方向也要统一在世界空间。
- **CPU/GPU 数据不同步**：顶点位置只在 shader 里变，JS 侧的 \`geometry.attributes.position\` 并没有变 —— 所以射线拾取（Raycaster）会按**原始形状**拾取，和看到的动画对不上。需要精确拾取时要么 CPU 侧同步算一遍位移，要么接受近似。
- **\`uAmp = 0\` 除零**：归一化波动量时分母是 uAmp，参数调到 0 时除零产生 NaN，画面可能闪烁黑块。\`+ 0.0001\` 防御不可省。
- **阴影不对**：阴影深度 pass 用的还是原始几何（除非给 shadow material 也配同样的 shader），顶点动画的物体影子可能"不动画"。深度渲染需自定义 depthMaterial（进阶话题，知道有这个坑即可）。

> 💡 **小贴士**：把 \`uTime\` 相关的动画参数全部集中到 applyParams 同步的 uniforms 里（如本节 uSpeed/uAmp），而不是在 JS 里改公式 —— 这样参数调节时 shader 不用重新编译，只是换数值，丝般顺滑。凡是"改数值"用 uniform，凡是"改结构"才需要换 shader 源码。

## 六、练习实验

> 🎯 **练习 1**：把 \`factor = smoothstep(-1.5, 1.5, p.x)\` 改成 \`1.0 - smoothstep(-1.5, 1.5, p.x)\`，旗帜变成"右固定、左飘"。
>
> 🎯 **练习 2**：把波公式叠加第二层：\`wave += sin(p.x * uFreq * 3.0 + uTime * uSpeed * 1.7) * uAmp * 0.3 * factor\`，布料会出现更细碎的褶皱。
>
> 🎯 **练习 3**：把位移方向从 z 改成沿**法线**方向膨胀：\`p += normalize(vec3(0.0,0.0,1.0)) * abs(wave);\`（平面法线是 +z），配合球体（用 \`normal\` attribute）就能做出"呼吸的果冻球"。

> 🎯 **调整参数**：改变波动幅度、频率、速度，再拖动"光照角度"—— 观察明暗如何随光源扫过波峰波谷，这直接验证了我们在顶点着色器里手工推导的法线是正确的。`,
      demoCode: VERTEX_ANIM_CODE,
      params: [
        { key: 'waveAmp', label: '波动幅度', min: 0, max: 0.8, step: 0.02, default: 0.35, group: '旗帜' },
        { key: 'waveFreq', label: '波纹密度', min: 0.5, max: 6, step: 0.1, default: 2, group: '旗帜' },
        { key: 'waveSpeed', label: '飘动速度', min: 0, max: 5, step: 0.1, default: 2, group: '旗帜' },
        { key: 'lightAngle', label: '光照角度', min: -3.14, max: 3.14, step: 0.05, default: 0.6, group: '光照' },
      ],
      difficulty: 3,
      estimatedMinutes: 25,
      initialCamera: { position: [0, 0.6, 4.2], target: [0, 0, 0] },
    },
    {
      id: 'ch07-sec07',
      title: '7.7 辉光特效：从光晕到 Bloom',
      chapterId: 'ch07',
      content: `## 一、辉光和火焰的区别：谁在发光？

7.3 节的火焰是"自身在烧"：噪声撕扯轮廓、颜色随温度变化，发光的是**物体本身**。而辉光（Glow）完全不同 —— 它表现的是**光的外溢**：光源本体可能很小，但它周围的一圈空气、尘埃、乃至镜头都被"照亮"了，形成一圈柔和的光晕。

直觉对比：篝火的火苗是火焰特效；而篝火上方那团模糊的暖光、路灯在夜里晕开的光团、游戏中能量剑周围的一圈蓝色光雾 —— 这些都是辉光。火焰强调**形状与动态**，辉光强调**溢出与柔和**。两者的技术路线也截然不同：火焰靠噪声扰动轮廓，辉光靠"越靠近光源越亮"的衰减函数 + 加法混合。

## 二、三种辉光实现路径对比

| 路径 | 原理 | 成本 | 效果 | 适用场景 |
|------|------|------|------|---------|
| ① 径向渐变面片 | 渐变贴图 + 加法混合多层叠加 | 极低（几次面片绘制）| 平面感、无遮挡关系 | 粒子光点、UI 特效、远处灯火 |
| ② 菲涅尔边缘发光 | \`pow(1-dot(N,V), k)\` | 低（一段 shader）| 有体积感、"边缘轮廓线"发光 | 能量护盾、宝物自发光、卡通描边 |
| ③ 真 Bloom 后处理 | 亮部提取 → 模糊 → 叠加 | 高（多 pass 全屏渲染）| 全场景统一的物理感辉光 | 主流游戏、"电影感"场景 |

### ① 廉价路径：径向渐变面片

用 Canvas 2D 画一张"中心白、边缘透明"的径向渐变贴图（\`createRadialGradient\` + \`CanvasTexture\`，几十行 JS，零美术资源），贴在一张 \`PlaneGeometry\` 面片上，开加法混合。单张面片的光晕很"平"，诀窍是**多层叠加**：一层小而亮（紧贴光源）、一层中等（扩散）、一层大而淡（远景溢出）—— 三层叠出来就有了"体积感"。如果每帧 \`lookAt(camera.position)\`（billboard 面片朝向相机），旋转视角也不会穿帮。

### ② 体积感路径：菲涅尔边缘发光

面片光晕是"贴上去的纸片"，转一圈就露馅。要辉光真正"长在" 3D 物体表面上，用菲涅尔（Fresnel）：

\`\`\`glsl
// N：表面法线，V：指向相机的方向（都归一化）
float fres = pow(1.0 - max(dot(N, V), 0.0), k);
gl_FragColor = vec4(baseColor + fres * glowColor, 1.0);
\`\`\`text

原理：正对着看一个球时，视线与法线几乎平行，\`dot(N,V) ≈ 1\`，\`1 - dot ≈ 0\`，中心不发光；而球边缘处视线几乎"掠过"表面，\`dot ≈ 0\`，\`1 - dot ≈ 1\`，边缘最亮。\`pow(..., k)\` 中的指数 k 控制亮带宽窄：k=1 是一大片柔和渐变，k=5 是一条锐利的轮廓光。7.4 节 raymarching 里你已经见过一次菲涅尔 —— 它是"边缘光"的万能公式。

单独把这一个公式拿出来玩 —— 拖动 k 从 1 到 6，看亮带如何从"糊成一片"收成"锐利轮廓"：

\`\`\`demo
ch07-demo-fresnel-sphere
\`\`\`

### ③ 真 Bloom：后处理三步走

前两种手法只对"提前安排好的发光体"有效；而真 Bloom 是**对整幅画面**做处理 —— 任何亮过阈值的东西（爆炸、镜面反射、天空）都会自动晕开：

\`\`\`text
原画面 ──→ [1] 亮部提取 ──→ [2] 高斯模糊 ──→ [3] 叠加回原画面
            (阈值截断)      (多 pass 降采样)   (加法混合)
                 ↑                                    │
                 └──── 只留"够亮"的像素 ←──────────────┘
\`\`\`text

第一步**亮部提取**（简化 GLSL，逐行讲解）：

\`\`\`glsl
uniform sampler2D tDiffuse; // 上一步渲染好的画面
uniform float uThreshold;   // 亮度阈值（如 0.8）
void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb; // 取这个像素的颜色
  float lum = dot(col, vec3(0.299, 0.587, 0.114)); // 加权亮度（人眼对绿最敏感）
  // smoothstep 在阈值附近平滑截断：低于阈值的像素变黑（不参与辉光），
  // 高于阈值的保留 —— 这一步决定"哪些东西会发光"
  float w = smoothstep(uThreshold, uThreshold + 0.1, lum);
  gl_FragColor = vec4(col * w, 1.0);
}
\`\`\`text

第二步**高斯模糊**：对提取结果做多次"横向模糊 → 纵向模糊"的 pass，并且每次把渲染目标分辨率减半（降采样）—— 半分辨率模糊一次等于全分辨率模糊两次的观感，这就是 Bloom 性能优化的核心。第三步把模糊结果以加法混合叠回原画面。Three.js 中 \`UnrealBloomPass\`（EffectComposer 生态）封装好了这三步，第八章会直接使用；理解了这三步，调参时你就知道每个参数在动哪一环。

## 三、参数表

本节示例把三种辉光同时摆在一个场景里：

| 参数 | 作用 | 调到极端会怎样 |
|------|------|---------------|
| \`glowIntensity\` | 光晕整体强度（多层透明度总倍率）| 0 = 光晕消失只剩球体；过大 = 一团过曝白斑 |
| \`glowSize\` | 光晕整体大小 | 过小 = 光晕缩成贴图边缘的"硬圆"；过大 = 整屏泛橙 |
| \`fresnelPower\` | 菲涅尔指数 k | 1 = 半个球都在亮；6 = 只剩一圈锐利轮廓线 |
| \`pulseSpeed\` | 脉动速度（呼吸感）| 0 = 静止；3 = 灯管接触不良式闪烁 |

## 四、常见坑

- **加法混合过曝**：多层光晕叠加 + 菲涅尔提亮，三个通道很容易同时顶到 1.0 变成"死白斑"。解决：每层透明度基准压低（本例外层只有 0.10），或对最终颜色做 tone map（\`col / (1.0 + col)\`）。
- **Bloom 阈值设太高没效果**：\`uThreshold = 0.95\` 时画面里几乎没有像素能超过它，Bloom 直接"消失"，且没有任何报错。先调低到 0.5 确认管线工作，再逐步上调。
- **depthWrite 忘关 + 透明排序**：光晕面片如果写深度，会把它后面的光晕"挖掉"一块黑；透明物体又对渲染顺序敏感 —— 记住 7.3 节的三开关（\`transparent\` + \`AdditiveBlending\` + \`depthWrite:false\`），并配合 \`renderOrder\` 手动排序。
- **billboard 面片被光照影响**：光晕用 \`MeshBasicMaterial\`（不受光照），不要手滑用 \`MeshStandardMaterial\` —— 否则场景一暗光晕也跟着暗，辉光失去意义。
- **菲涅尔的 N、V 必须在同一空间**：法线在视图空间、视线在世界空间，点积结果就是错的（辉光乱飘）。统一用 \`normalMatrix * normal\` 与 \`-mvPosition\`（都在视图空间），如示例所示。

> 💡 **小贴士**：把三种路径组合使用才是业界常态 —— 核心球体用菲涅尔、外圈用多层光晕面片、全场景再套一个 UnrealBloomPass。主演示里的示例里，最大最淡的那层光晕就是"伪 Bloom"：它不区分画面内容，只是近似"亮部溢出"的观感 —— 但成本只有真 Bloom 的百分之一。

## 五、练习实验

> 🎯 **练习 1**：把 \`haloLayers\` 中最外层的 \`size\` 从 4.0 改成 8.0、\`opacity\` 从 0.10 降到 0.05 —— 观察光晕从"紧贴物体"变成"弥漫全屏"，这就是伪 Bloom 的取舍。
>
> 🎯 **练习 2**：把菲涅尔颜色 \`vec3(1.0, 0.62, 0.22)\` 换成 \`vec3(0.3, 0.7, 1.0)\`、光晕 \`color\` 换成 \`0x3090ff\` —— 得到一颗冰蓝色能量核心。
>
> 🎯 **练习 3**：注释掉 \`h.lookAt(camera.position)\` 那行，把相机拖到侧面 —— 光晕面片变成一条"线"，亲眼见证平面光晕的局限性，理解为什么需要菲涅尔或真 Bloom。

> 🎯 **调整参数**：先把 \`fresnelPower\` 从 1 拖到 6，看边缘光带如何从"糊成一片"收成"锐利轮廓"；再把 \`glowIntensity\` 拖到 0 再拖回 2，体会光晕层对"发光感"的贡献占多大比重。`,
      demoCode: GLOW_CODE,
      params: [
        { key: 'glowIntensity', label: '光晕强度', min: 0, max: 2, step: 0.05, default: 1, group: '光晕' },
        { key: 'glowSize', label: '光晕大小', min: 0.5, max: 3, step: 0.05, default: 1, group: '光晕' },
        { key: 'fresnelPower', label: '菲涅尔指数', min: 1, max: 6, step: 0.1, default: 3, group: '核心' },
        { key: 'pulseSpeed', label: '脉动速度', min: 0, max: 4, step: 0.1, default: 1.5, group: '动画' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
      initialCamera: { position: [0, 0.4, 4], target: [0, 0, 0] },
    },
  ],
}
