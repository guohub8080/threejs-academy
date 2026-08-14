import type { IInlineDemo } from './index'

// 第7章内嵌 demo（正文 ```demo 块引用）
// 原则：每个 demo 只演示正文当前段落的那一个概念，比右栏主演示更小更聚焦
export const ch07Demos: IInlineDemo[] = [
  // ---------- 7.1 varying 插值 ----------
  {
    id: 'ch07-demo-varying-tricolor',
    title: '三个顶点色如何被 varying 插值成渐变',
    code: `// 最小 ShaderMaterial：三个顶点各写一种颜色，varying 自动插值
// 核心观察：三角形内部的颜色 = 三个顶点色按位置加权混合
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0, 10)
camera.position.z = 1
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// 手工构造一个三角形：position(3) + color(3) 交错存放在一个缓冲区里
// ★ 试着改这三组颜色 (r,g,b)，观察渐变怎么变
const vertices = new Float32Array([
  -0.8, -0.7, 0,  1.0, 0.2, 0.1,  // 顶点0：左下，红
   0.8, -0.7, 0,  0.2, 1.0, 0.4,  // 顶点1：右下，绿
   0.0,  0.8, 0,  0.2, 0.5, 1.0,  // 顶点2：上方，蓝
])
const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3, 0))        // 每项读 3 个，偏移 0
geo.setAttribute('aColor', new THREE.BufferAttribute(vertices, 3, 3))          // 每项读 3 个，偏移 3（跳过 position）

const material = new THREE.ShaderMaterial({
  vertexShader: \`
    attribute vec3 aColor;  // 自定义 attribute：每个顶点自己的颜色
    varying vec3 vColor;    // varying：写给片元着色器，光栅化阶段自动插值
    void main() {
      vColor = aColor;      // 顶点处：就是本顶点的颜色
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    varying vec3 vColor;    // 必须与顶点着色器同名同类型
    void main() {
      // 到了片元这里，vColor 已经是三个顶点色按位置插值出的平滑渐变
      gl_FragColor = vec4(vColor, 1.0);
    }
  \`,
  side: THREE.DoubleSide,
})

const tri = new THREE.Mesh(geo, material)
scene.add(tri)

// rAF 循环 + 慢速旋转，便于看清渐变随几何转动
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  tri.rotation.z = Math.sin(t * 0.5) * 0.3
  renderer.render(scene, camera)
}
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
animate()
`.trim(),
  },

  // ---------- 7.1 uniform 驱动颜色 ----------
  {
    id: 'ch07-demo-uniform-mix',
    title: 'uniform 滑杆驱动 mix 颜色混合',
    code: `// 全屏正交 + 2x2 平面：全屏特效的标准骨架
// 核心观察：拖动滑杆改 uniform，shader 不重编译，颜色实时变化
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.ShaderMaterial({
  uniforms: {
    uMix: { value: 0.5 }, // 混合因子：0=全左边色，1=全右边色
    uSharp: { value: 6.0 }, // 分段数：把 0~1 切成几段台阶
  },
  vertexShader: \`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    uniform float uMix;
    uniform float uSharp;
    varying vec2 vUv;
    void main() {
      // ★ 试着改这两个颜色
      vec3 colA = vec3(1.0, 0.45, 0.15); // Three.js 橙
      vec3 colB = vec3(0.25, 0.65, 0.95); // 青蓝
      // mix(a,b,t) 线性插值：t=0 得 a，t=1 得 b，中间平滑过渡
      // 再乘一个纵向亮度渐变 + 分段台阶，让"插值"肉眼可见
      float band = floor(vUv.y * uSharp) / uSharp; // 纵向分段
      float m = clamp(uMix * (0.4 + band * 0.6), 0.0, 1.0);
      vec3 col = mix(colA, colB, m);
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

// 静态画面：uniform 不随时间变，只有拖滑杆时才变化 —— 体会"每帧只换数值"
function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uMix.value = PARAMS.mix ?? 0.5
    material.uniforms.uSharp.value = PARAMS.sharp ?? 6
  }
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
animate()
`.trim(),
    params: [
      { key: 'mix', label: '混合因子', min: 0, max: 1, step: 0.01, default: 0.5, group: 'mix' },
      { key: 'sharp', label: '分段数', min: 1, max: 12, step: 1, default: 6, group: 'mix' },
    ],
  },

  // ---------- 7.2 hash 白噪声 vs 平滑噪声 ----------
  {
    id: 'ch07-demo-hash-vs-noise',
    title: '左：hash 白噪声，右：插值后的平滑噪声',
    code: `// 同一个 hash 函数，左右两种用法：
// 左半 = 每个像素直接 hash（电视雪花）；右半 = 格子角点 hash + 插值（平滑噪声）
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.ShaderMaterial({
  uniforms: {
    uScale: { value: 6.0 }, // 格子密度
    uTime: { value: 0 },
  },
  vertexShader: \`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uScale;
    uniform float uTime;
    varying vec2 vUv;

    // 祖传 sin 哈希：整数坐标 -> 确定性伪随机 0~1
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 p = vUv * uScale; // 缩放到格子坐标系
      float v;
      if (vUv.x < 0.5) {
        // 左半：对"每个像素坐标"取整后直接 hash —— 纯随机，无连续性
        v = hash(floor(p));
      } else {
        // 右半：只对"格子角点"hash，格子内部用 smoothstep 双线性插值
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f); // ★ 试着删掉这行：右半出现"格子折痕"
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        v = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      // 中缝分隔线
      float line = smoothstep(0.002, 0.0, abs(vUv.x - 0.5));
      vec3 col = vec3(v) * (1.0 - line * 0.9) + line * vec3(1.0, 0.45, 0.15);
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  material.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uScale.value = PARAMS.scale ?? 6
  }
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
animate()
`.trim(),
    params: [
      { key: 'scale', label: '格子密度', min: 2, max: 20, step: 1, default: 6, group: '噪声' },
    ],
  },

  // ---------- 7.3 smoothstep 可视化 ----------
  {
    id: 'ch07-demo-smoothstep',
    title: 'smoothstep 曲线与软边过渡可视化',
    code: `// smoothstep(edge0, edge1, x)：特效第一块积木
// 上半屏：画出函数曲线（亮点描出 y = smoothstep 的形状）
// 下半屏：把同一个值当灰度，展示软边渐变带
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.ShaderMaterial({
  uniforms: {
    uWidth: { value: 0.3 }, // 过渡带宽度 edge1-edge0
  },
  vertexShader: \`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    uniform float uWidth;
    varying vec2 vUv;

    void main() {
      float edge0 = 0.5 - uWidth * 0.5; // 过渡带左端
      float edge1 = 0.5 + uWidth * 0.5; // 过渡带右端
      // 对 uv.x 求 smoothstep：x 轴是输入，y 轴是输出
      float s = smoothstep(edge0, edge1, vUv.x);

      vec3 col;
      if (vUv.y > 0.5) {
        // 上半：函数曲线 —— 距曲线上 (x, s) 点越近越亮
        float y01 = (vUv.y - 0.5) / 0.5;           // 上半屏内 0~1
        float dist = abs(y01 - s);                 // 到曲线的垂直距离
        float line = smoothstep(0.02, 0.0, dist);  // 2px 宽亮线
        // 参考虚线：线性插值（直线）对比 smoothstep 的"S"形
        float lin = clamp((vUv.x - edge0) / max(edge1 - edge0, 0.0001), 0.0, 1.0);
        float dash = smoothstep(0.008, 0.0, abs(y01 - lin)) * 0.35;
        col = vec3(0.06, 0.08, 0.13) + dash * vec3(0.4, 0.45, 0.55)
            + line * vec3(1.0, 0.55, 0.2);
      } else {
        // 下半：s 作为灰度 —— 过渡带宽度直接决定"软边"多宽
        // ★ 试着把 uWidth 滑杆拖到 0.01：变成硬切换（火焰的锐利边缘）
        col = vec3(s) * 0.9 + 0.05;
      }
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uWidth.value = PARAMS.width ?? 0.3
  }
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
animate()
`.trim(),
    params: [
      { key: 'width', label: '过渡带宽度', min: 0.01, max: 0.9, step: 0.01, default: 0.3, group: 'smoothstep' },
    ],
  },

  // ---------- 7.4 2D SDF + smin ----------
  {
    id: 'ch07-demo-smin-2d',
    title: '2D 距离场可视化：min 与 smin 的区别',
    code: `// 两个圆的 2D 距离场：等高线是"距表面的等距离环"
// 拖动滑杆把 k 从 0 拉大：两个圆从"硬碰硬"到"长"在一起
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.ShaderMaterial({
  uniforms: {
    uK: { value: 0.0 }, // smin 平滑半径：0 = 普通 min（硬边）
    uTime: { value: 0 },
  },
  vertexShader: \`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float;
    uniform float uK;
    uniform float uTime;
    varying vec2 vUv;

    // 平滑并集（polynomial smin）：k=0 退化为 min
    float smin(float a, float b, float k) {
      float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
      return mix(b, a, h) - k * h * (1.0 - h);
    }

    void main() {
      // uv 中心化到 -1~1
      vec2 p = (vUv - 0.5) * 2.0;
      // 左圆轻微呼吸，让融合过程更直观
      float r1 = 0.38 + sin(uTime) * 0.04;
      float d1 = length(p - vec2(-0.35, 0.0)) - r1; // 左圆 SDF
      float d2 = length(p - vec2(0.35, 0.0)) - 0.3; // 右圆 SDF
      float d = smin(d1, d2, uK); // ★ 试着换成 min(d1, d2) 看硬边并集

      // 可视化：内部亮、外部按距离渐暗 + 等距等高线环
      float fill = smoothstep(0.01, -0.01, d); // 表面处 1（内部），外部 0
      float rings = smoothstep(0.06, 0.0, abs(fract(d * 6.0) - 0.5) * 0.3);
      vec3 inside = vec3(1.0, 0.5, 0.18);
      vec3 outside = vec3(0.07, 0.09, 0.15) + rings * vec3(0.2, 0.3, 0.4);
      vec3 col = mix(outside, inside, fill);
      // 表面轮廓线：d 接近 0 的地方描亮
      col += smoothstep(0.012, 0.0, abs(d)) * vec3(1.0, 0.8, 0.5);
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  material.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uK.value = PARAMS.k ?? 0
  }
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
animate()
`.trim(),
    params: [
      { key: 'k', label: 'smin 平滑半径 k', min: 0, max: 0.6, step: 0.01, default: 0, group: 'smin' },
    ],
  },

  // ---------- 7.5 最小 RawShaderMaterial ----------
  {
    id: 'ch07-demo-raw-minimal',
    title: '最小 RawShaderMaterial：内置声明全部手写',
    code: `// 和 ShaderMaterial 相比：attribute / uniform / precision 一个都不注入
// ★ 试着删掉任何一行声明（比如 projectionMatrix），画面立刻消失 —— 这就是"Raw"
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.RawShaderMaterial({
  uniforms: {
    uMix: { value: 0.5 }, // 对角渐变的混合因子
  },
  vertexShader: \`
    precision highp float;       // Raw：顶点着色器精度建议也手写
    attribute vec3 position;     // 手动声明（ShaderMaterial 会自动注入）
    attribute vec2 uv;           // 手动声明
    uniform mat4 projectionMatrix; // 手动声明
    uniform mat4 modelViewMatrix;  // 手动声明
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    precision highp float; // Raw 片元必须手写精度，删掉很多平台直接编译失败
    uniform float uMix;
    varying vec2 vUv;
    void main() {
      // 对角线渐变：uv.x + uv.y 范围 0~2，压回 0~1
      float d = clamp((vUv.x + vUv.y) * 0.5, 0.0, 1.0);
      vec3 colA = vec3(0.05, 0.08, 0.14);
      vec3 colB = vec3(1.0, 0.5, 0.2);
      // uMix 控制渐变的"推进程度"
      float m = smoothstep(uMix - 0.35, uMix + 0.35, d);
      gl_FragColor = vec4(mix(colB, colA, m), 1.0);
    }
  \`,
})

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))

function animate() {
  requestAnimationFrame(animate)
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uMix.value = PARAMS.mix ?? 0.5
  }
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
animate()
`.trim(),
    params: [
      { key: 'mix', label: '渐变位置', min: 0, max: 1, step: 0.01, default: 0.5, group: '渐变' },
    ],
  },

  // ---------- 7.6 顶点细分密度对比 ----------
  {
    id: 'ch07-demo-vertex-resolution',
    title: '顶点动画的平滑度取决于网格密度',
    code: `// 同一个波动顶点着色器，左：4x4 段（16 顶点），右：64x64 段
// 顶点动画的平滑度完全由顶点数决定 —— 片元特效则天然平滑
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 2.2, 4.4)
camera.lookAt(0, -0.3, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

function makeWaveMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: 0.3 },
      uFreq: { value: 2.0 },
    },
    vertexShader: \`
      uniform float uTime;
      uniform float uAmp;
      uniform float uFreq;
      varying float vH; // 归一化波动量，片元用来着色
      void main() {
        vec3 p = position;
        float wave = sin(p.x * uFreq + uTime * 2.0) * uAmp; // 波动基本型
        p.z += wave;
        vH = wave / (uAmp + 0.0001) * 0.5 + 0.5; // 归一化 0~1（防除零）
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    \`,
    fragmentShader: \`
      varying float vH;
      void main() {
        // 波峰亮波谷暗：同一份代码，左边"棱角"右边"丝滑"
        vec3 col = mix(vec3(0.1, 0.25, 0.45), vec3(1.0, 0.55, 0.2), vH);
        gl_FragColor = vec4(col, 1.0);
      }
    \`,
    side: THREE.DoubleSide,
    wireframe: true, // 线框模式：直接看到顶点网格本身
  })
}

const matL = makeWaveMaterial()
const matR = makeWaveMaterial()
// ★ 试着把 4 改成 16 / 32，左边逐渐变平滑
const left = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7, 4, 4), matL)   // 低细分
left.rotation.x = -Math.PI / 2.4
left.position.x = -1.05
const right = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7, 64, 64), matR) // 高细分
right.rotation.x = -Math.PI / 2.4
right.position.x = 1.05
scene.add(left, right)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  matL.uniforms.uTime.value = t
  matR.uniforms.uTime.value = t
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    const amp = PARAMS.amp ?? 0.3
    const freq = PARAMS.freq ?? 2
    matL.uniforms.uAmp.value = amp
    matR.uniforms.uAmp.value = amp
    matL.uniforms.uFreq.value = freq
    matR.uniforms.uFreq.value = freq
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
animate()
`.trim(),
    params: [
      { key: 'amp', label: '振幅', min: 0, max: 0.6, step: 0.02, default: 0.3, group: '波形' },
      { key: 'freq', label: '频率', min: 0.5, max: 5, step: 0.1, default: 2, group: '波形' },
    ],
  },

  // ---------- 7.7 菲涅尔边缘发光 ----------
  {
    id: 'ch07-demo-fresnel-sphere',
    title: '单球菲涅尔：pow(1-dot(N,V), k) 边缘发光',
    code: `// 只演示一个公式：fres = pow(1.0 - dot(N, V), k)
// 拖动 k：1 = 半个球都在亮；6 = 只剩一圈锐利轮廓光
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x05070d)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
camera.position.set(0, 0, 3.2)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

const material = new THREE.ShaderMaterial({
  uniforms: {
    uPower: { value: 3.0 }, // 菲涅尔指数 k
    uTime: { value: 0 },
  },
  vertexShader: \`
    varying vec3 vNormal; // 视图空间法线
    varying vec3 vView;   // 指向相机的方向
    void main() {
      // normalMatrix：法线专用矩阵，保证方向正确
      vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vView = normalize(-mv.xyz); // 视图空间中相机在原点，取反即指向相机
      gl_Position = projectionMatrix * mv;
    }
  \`,
  fragmentShader: \`
    uniform float uPower;
    uniform float uTime;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      // 核心公式：正对球心 dot≈1 -> 0（不亮）；掠过边缘 dot≈0 -> 1（最亮）
      float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), uPower);
      // 暗色底 + 边缘暖橙发光（脉动呼吸）
      float pulse = 0.9 + 0.1 * sin(uTime * 2.0);
      vec3 col = vec3(0.08, 0.09, 0.14) + fres * vec3(1.0, 0.55, 0.2) * 2.0 * pulse;
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 48), material)
scene.add(sphere)

let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  material.uniforms.uTime.value = t
  sphere.rotation.y = t * 0.3 // 慢速旋转（纯球看不出来，但底噪纹理会动）
  renderer.render(scene, camera)
}

function applyParams() {
  if (typeof PARAMS !== 'undefined') {
    material.uniforms.uPower.value = PARAMS.power ?? 3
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
document.body.style.background = '#05070d'
resize()
animate()
`.trim(),
    params: [
      { key: 'power', label: '菲涅尔指数 k', min: 1, max: 6, step: 0.1, default: 3, group: '菲涅尔' },
    ],
  },
]
