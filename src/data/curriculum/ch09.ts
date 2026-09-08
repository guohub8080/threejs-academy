import type { IChapter } from './types'

// ===== 9.1 卡通渲染（Cel Shading） =====
const TOON_SHADING_CODE = `// ============================================================
// 卡通渲染（Cel Shading）总览：
// 本 demo 演示 NPR（非真实感渲染）最经典的组合技——
//   1. 漫反射"色阶化"：用 floor 把 0~1 的连续光照量化成 uSteps 级色块
//   2. 高光/边缘光"二值化"：用 step 一刀切成有/无两档
//   3. 背面外扩描边（Inverted Hull）：再画一遍背面并沿法线外推形成轮廓线
// 对应本章知识点：色阶量化数学（9.1 §2.1）、step 函数（§2.2）、
// 菲涅尔边缘光雏形（§2.3，9.5 节展开）、背面外扩描边（§2.4）
// ============================================================

// ---- 基础三件套：场景 / 相机 / 渲染器 ----
const scene = new THREE.Scene() // 场景图根节点，所有 mesh 挂在这下面
scene.background = new THREE.Color(0xf5f0e6) // 米白背景，模拟动画纸色
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100) // 透视相机（fov 50°，正方形画布 aspect=1）
camera.position.set(3, 2.5, 4) // 初始机位：斜上方 45° 附近
camera.lookAt(0, 0.8, 0) // 注视角色胸口高度
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 开抗锯齿：描边线条需要平滑
renderer.setPixelRatio(window.devicePixelRatio) // 匹配设备像素比，避免高分屏模糊

// ---- 卡通主材质：完整的自定义 ShaderMaterial ----
// 注意：ShaderMaterial 不走 three.js 内置光照系统，
// 场景里 add 的灯对它无效，光照方向完全由下面的 uLightDir uniform 控制
const toonMat = new THREE.ShaderMaterial({
  // uniforms：JS 侧每帧可上传的 shader 全局变量，参数调参就是改这些值
  uniforms: {
    uSteps: { value: 3.0 },        // 色阶数：2=最卡通（赛璐璐），8=接近写实
    uSpecSize: { value: 1.0 },     // 高光锐度系数：乘在指数上，越大高光块越小越锐
    uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.6).normalize() }, // 平行光方向（已归一化）
    uBaseColor: { value: new THREE.Color(0xff8866) }, // 角色固有色（橙粉）
  },
  // ---- 顶点着色器：只做"传向量"的工作，把片元着色器需要的几何信息算好 ----
  vertexShader: \`
    // varying：从顶点着色器插值传给片元着色器的变量（硬件自动插值）
    varying vec3 vNormal;    // 视图空间法线
    varying vec3 vViewDir;   // 视图空间视线方向
    varying vec3 vWorldPos;  // 世界空间坐标（本 demo 备用）
    void main() {
      // normalMatrix：法线专用变换矩阵（模型视图矩阵的逆转置），
      // 保证非等比缩放后法线依然垂直于表面
      vNormal = normalize(normalMatrix * normal);
      // position 变换到视图空间（相机为原点的坐标系）
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      // 视图空间中相机在原点，"表面指向相机"的方向 = -位置向量
      vViewDir = normalize(-mvPos.xyz);
      // 世界空间坐标：用于将来做全局效果（此处仅传出备用）
      vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
      // 标准投影：视图空间 -> 裁剪空间
      gl_Position = projectionMatrix * mvPos;
    }
  \`,
  // ---- 片元着色器：卡通化的核心数学全在这里 ----
  fragmentShader: \`
    precision highp float; // 声明浮点精度（桌面端默认，显式写明更保险）
    uniform float uSteps;    // 色阶数
    uniform float uSpecSize; // 高光锐度
    uniform vec3 uLightDir;  // 光照方向
    uniform vec3 uBaseColor; // 固有色
    // 与顶点着色器 varying 声明一一对应（插值后需重新归一化）
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      // 归一化三个关键向量（插值会破坏单位长度，必须 renormalize）
      vec3 N = normalize(vNormal);      // 表面法线
      vec3 L = normalize(uLightDir);    // 光照方向
      vec3 V = normalize(vViewDir);     // 视线方向
      vec3 H = normalize(L + V);        // 半程向量（Blinn-Phong 高光用）
      
      // ===== 1. 漫反射色阶化（卡通感的核心一步）=====
      float diff = max(dot(N, L), 0.0);           // Lambert 漫反射：0~1 连续值，背面截为 0
      float toonDiff = floor(diff * uSteps) / uSteps; // floor 分档：先乘 uSteps 取整再除回，得到 0/1/3/2/3... 离散亮度
      toonDiff = max(0.2, toonDiff); // 环境光保底：暗部最多暗到 0.2，防止死黑丢失细节
      
      // ===== 2. 高光色阶化 =====
      float spec = pow(max(dot(N, H), 0.0), 32.0 * uSpecSize); // Blinn-Phong 连续高光，指数越大光斑越小
      float toonSpec = step(0.5, spec); // step(edge,x)：x>=edge 返回 1 否则 0——把光晕切成一块亮斑
      
      // ===== 3. 边缘光（rim light）色阶化 =====
      // dot(N,V) 在轮廓边缘趋近 0，1 减它再取幂，边缘就亮起来（菲涅尔思想）
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0); // pow 3 次幂收窄光带；max 防背面负值
      float toonRim = step(0.5, rim); // 同样 step 二值化，得到一条清晰的轮廓亮带
      
      // 最终颜色 = 固有色 x 色阶漫反射 + 白色高光块(0.4 强度) + 冷色边缘光(0.3 强度)
      vec3 col = uBaseColor * toonDiff + vec3(1.0) * toonSpec * 0.4 + vec3(0.8, 0.9, 1.0) * toonRim * 0.3;
      gl_FragColor = vec4(col, 1.0); // 输出不透明像素
    }
  \`,
})

// ---- 描边材质：背面外扩法（Inverted Hull）----
// 原理：把几何再渲染一遍，但只画背面（side: BackSide），
// 顶点沿法线外推 uOutlineWidth 后，本体正面恰好盖住描边壳中间，
// 只在轮廓处露出一圈——那就是描边
const outlineMat = new THREE.ShaderMaterial({
  uniforms: {
    uOutlineWidth: { value: 0.02 }, // 描边厚度：外推距离（世界单位）
    uOutlineColor: { value: new THREE.Color(0x000000) }, // 描边颜色
  },
  vertexShader: \`
    uniform float uOutlineWidth;
    void main() {
      // 核心一行：顶点沿自身法线方向外推，形成比本体大一圈的"壳"
      vec3 pos = position + normal * uOutlineWidth;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  \`,
  fragmentShader: \`
    uniform vec3 uOutlineColor;
    void main() {
      gl_FragColor = vec4(uOutlineColor, 1.0); // 整个壳输出纯色即可
    }
  \`,
  side: THREE.BackSide, // 关键开关：只渲染背面，正面被本体遮住，只露轮廓
})

// ---- 角色：身体 + 头 + 两只眼（简化卡通风）----
// 每个部位 = 一个本体 mesh(toonMat) + 一个同几何描边 mesh(outlineMat)
const character = new THREE.Group()

// 身体：椭球（scale 非等比拉伸出"胖墩"轮廓）
const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 32), toonMat)
body.position.y = 0.7
body.scale.set(1, 1.2, 0.9) // x/y/z 非等比：上略长、前后略扁
character.add(body)

// 身体的描边壳：几何与本体完全一致，position/scale 必须 copy 同步，否则描边错位
const outlineBody = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 32), outlineMat)
outlineBody.position.copy(body.position)
outlineBody.scale.copy(body.scale)
character.add(outlineBody)

// 头：正球
const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 32), toonMat)
head.position.y = 1.7
character.add(head)

// 头的描边壳
const outlineHead = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 32), outlineMat)
outlineHead.position.copy(head.position)
outlineHead.scale.copy(head.scale)
character.add(outlineHead)

// 眼睛：MeshBasicMaterial 不受光照影响，画上去什么色就是什么色——"平涂贴纸"感
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x000000 })
const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), eyeMat)
leftEye.position.set(-0.18, 1.75, 0.45) // 贴在头正面（z 偏前）
character.add(leftEye)
const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), eyeMat)
rightEye.position.set(0.18, 1.75, 0.45)
character.add(rightEye)

// 腮红：半透明圆片贴面，opacity 0.6 模拟"淡淡的红晕"
const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff88aa, transparent: true, opacity: 0.6 })
const lCheek = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), cheekMat)
lCheek.position.set(-0.3, 1.6, 0.42)
character.add(lCheek)
const rCheek = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), cheekMat)
rCheek.position.set(0.3, 1.6, 0.42)
character.add(rCheek)

scene.add(character)

// 地面：圆盘 + flatShading（受内置光照影响，所以场景里需要一个 AmbientLight）
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(3, 32),
  new THREE.MeshStandardMaterial({ color: 0xe8dcc0, flatShading: true })
)
ground.rotation.x = -Math.PI / 2 // CircleGeometry 默认竖直，旋转 90° 躺平成地面
scene.add(ground)

// 光照说明：这盏环境光只影响地面等内置材质，
// 角色的 toonMat 是 ShaderMaterial，光照完全由 shader 里的 uLightDir uniform 控制
scene.add(new THREE.AmbientLight(0xffffff, 0.8))

// ---- 渲染循环 ----
let t = 0 // 全局时间累计（秒级近似，每帧 +0.016）
function animate() {
  requestAnimationFrame(animate) // 浏览器下一帧继续调用自己
  t += 0.016 // 按 60fps 近似的时间步长
  character.rotation.y = Math.sin(t * 0.5) * 0.3 // 身体缓慢左右摆头（正弦摆动）
  character.position.y = Math.sin(t * 1.5) * 0.05 // 轻微上下浮动，增加"活"感
  renderer.render(scene, camera) // 每帧重新渲染（uniform 改动无需重建，下一帧自动生效）
}

// ---- 鼠标拖拽轨道相机（球坐标手动实现，等价于简易版 OrbitControls）----
let dragging = false, px = 0, py = 0, ry = 0.3, rx = 0.4 // 拖拽状态 + 上次鼠标位置 + 水平角/俯仰角
const canvas = renderer.domElement
canvas.style.cursor = 'grab' // 抓手光标提示可拖拽
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' }) // 松开恢复
window.addEventListener('mousemove', e => {
  if (!dragging) return // 未拖拽时忽略移动
  const dx = e.clientX - px, dy = e.clientY - py // 本帧位移增量
  ry += dx * 0.01 // 水平角随横向位移变化
  rx = Math.max(0.1, Math.min(1.2, rx + dy * 0.01)) // 俯仰角钳制在 0.1~1.2 弧度，防止钻地或垂直俯瞰
  px = e.clientX; py = e.clientY // 记录本次位置供下帧计算增量
  const r = 5 // 轨道半径固定
  // 球坐标 -> 直角坐标：ry 控制绕圈、rx 控制高度
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 1, 0) // 始终注视角色
})

// ---- 参数参数 -> uniform 的桥接函数 ----
// 机制：沙箱注入全局 PARAMS 对象（参数值），applyParams 把值写入各材质 uniform；
// 注册 onParamChange 回调后，每次参数变动都会重新执行本函数。
// 关键优势：改 uniform 不需要重建/重编译任何东西，下一帧立即生效
function applyParams() {
  if (typeof PARAMS === 'undefined') return // 沙箱未注入参数时安全退出
  toonMat.uniforms.uSteps.value = PARAMS.steps ?? 3 // 色阶数（?? 后为默认值兜底）
  toonMat.uniforms.uSpecSize.value = PARAMS.specSize ?? 1 // 高光锐度
  outlineMat.uniforms.uOutlineWidth.value = PARAMS.outlineWidth ?? 0.02 // 描边厚度
  const hue = PARAMS.outlineColor ?? 0 // 描边色相（0=黑，>0 取 HSL 彩色）
  outlineMat.uniforms.uOutlineColor.value.setHSL(hue, 0.5, hue > 0 ? 0.5 : 0) // hue=0 时明度取 0 即纯黑
}
applyParams() // 初始先应用一次默认参数
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册后续变更回调

// ---- 自适应窗口：保持正方形画布居中 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 取短边留边距
  renderer.setSize(s, s) // 正方形画布
  camera.aspect = 1 // aspect 恒为 1
  camera.updateProjectionMatrix() // 修改相机参数后必须刷新投影矩阵
}
window.addEventListener('resize', resize)

// ---- 挂载画布并让页面居中显示 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#f5f0e6' // 页面底色与场景背景一致，画布无缝融入
resize()
animate()
`.trim()

// ===== 9.2 纪念碑谷风格 =====
const MONUMENT_VALLEY_CODE = `// ============================================================
// 纪念碑谷风格总览：
// 本 demo 复刻《纪念碑谷》的技术拼图——
//   1. 正交相机：没有近大远小，物体大小与距离无关（等轴测感的来源）
//   2. 45° 水平旋转 + 55° 俯视：经典"伪等轴测"机位
//   3. 扁平化着色：flatShading 让每个三角形一块纯色，无贴图无渐变
//   4. 马卡龙配色 + 极简基础几何（Box/Cone/Cylinder）+ 视差背景
// 对应本章知识点：正交投影（9.2 §2.1）、扁平着色（§2.2）、
// 配色逻辑（§2.3）、视差与相机指数缓动（§2.4/§2.5）
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene() // 场景图根节点
scene.background = new THREE.Color(0xe8dcc4) // 米黄天空底色（低饱和高明度的马卡龙基调）

// ---- 正交相机（等轴测感的核心）----
// OrthographicCamera 六参数 = left/right/top/bottom/near/far，定义一个矩形棱柱视锥
// 正交投影下平行线永不相交、远处物体不缩小——这是"不可能几何"错觉的基础
const size = 3.5 // 半视口尺寸（画布为正方形，故四边都是 ±size）
const camera = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 100)
camera.position.set(4, 4, 4) // 对角线俯视机位（后由 updateCamera 按角度接管）
camera.lookAt(0, 0.5, 0) // 注视平台中心

const renderer = new THREE.WebGLRenderer({ antialias: true }) // 抗锯齿：几何边缘要干净
renderer.setPixelRatio(window.devicePixelRatio) // 适配高分屏

// ---- 扁平化材质工厂：每面一个颜色（flatShading + 纯色）----
// flatShading=true：每个三角形用自己的面法线 -> 每面一块纯色
// roughness=1：完全哑光，锁死"塑料高光"出现的可能
// metalness=0：非金属，颜色 100% 来自固有色
function makeFlatMat(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: 1, metalness: 0 })
}

// ---- 平台颜色（马卡龙色系：低饱和、高明度，顶亮/侧中/底暗三段）----
const platformCol = 0xf5e6d3 // 顶面米白（最亮）
const platformSideCol = 0xc9b896 // 侧面浅褐（中间调）
const platformBottomCol = 0xa89270 // 底面深褐（最暗，本 demo 未直接使用）

// ---- 中央大平台："奶油蛋糕"式三层结构 ----
const platform = new THREE.Group()
// 顶面薄盒（0.3 高）：最亮的一层
const top = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), makeFlatMat(platformCol))
top.position.y = 0.15
platform.add(top)
// 侧面厚盒（0.6 高）：中间调承上启下
const sides = new THREE.Mesh(new THREE.BoxGeometry(4, 0.6, 4), makeFlatMat(platformSideCol))
sides.position.y = -0.3
platform.add(sides)
scene.add(platform)

// ---- 小塔楼：方柱身 + 四棱锥顶 + 一扇小窗 ----
const tower = new THREE.Group()
const towerBody = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2, 0.8), makeFlatMat(0xe8c8a0))
towerBody.position.set(-1.2, 1.3, -1.2) // 放在平台左后角
tower.add(towerBody)
// 塔顶：4 段 ConeGeometry = 四棱锥（纪念碑谷标志性轮廓）
const towerTop = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.6, 4), makeFlatMat(0xd4a574))
towerTop.position.set(-1.2, 2.6, -1.2)
towerTop.rotation.y = Math.PI / 4 // 旋转 45° 让锥底边对齐塔身
tower.add(towerTop)
// 小窗：薄盒子贴在塔身前侧面（蓝色与暖色墙体形成对比点缀）
const window1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.02), makeFlatMat(0x6688aa))
window1.position.set(-1.2, 1.5, -0.79) // z = -1.2+0.8/2 处微凸 0.01
tower.add(window1)
scene.add(tower)

// ---- 旋转楼梯（简化）：6 级台阶沿螺旋角度分布 ----
const stairGroup = new THREE.Group()
for (let i = 0; i < 6; i++) {
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.3), makeFlatMat(0xe8c8a0))
  // 螺旋角度：从 -0.3 起在 0.6π 范围内均布
  const angle = (i / 6) * Math.PI * 0.6 - 0.3
  const r = 1.5 // 螺旋半径
  // 极坐标 -> 直角坐标；高度 i*0.2 逐级抬升
  step.position.set(Math.cos(angle) * r, i * 0.2 + 0.3, Math.sin(angle) * r)
  step.rotation.y = -angle // 台阶朝向跟随切线方向
  stairGroup.add(step)
}
stairGroup.position.set(0.5, 0, 0.5) // 整组偏移到平台右前区域
scene.add(stairGroup)

// ---- 几个装饰小柱子：圆柱身 + 方块柱头，低饱和青/粉/绿三色 ----
const pillarColors = [0xb8d4e0, 0xf0c8c0, 0xc8d8b8]
for (let i = 0; i < 3; i++) {
  // 上细下粗的圆柱（0.1 -> 0.15），轻微锥度更精致
  const p = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.15, 1.2, 8),
    makeFlatMat(pillarColors[i])
  )
  p.position.set(1.2 + i * 0.4, 0.9, 1.3)
  scene.add(p)
  // 柱头：小方块压顶
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.1, 0.35),
    makeFlatMat(0xd4b896)
  )
  cap.position.set(1.2 + i * 0.4, 1.55, 1.3)
  scene.add(cap)
}

// ---- 背景远山（视差层）：随机高度四棱锥，放在 z=-6 以后 ----
// 正交相机下远近物体一样大，远山与前景同尺寸——天然形成"舞台布景"感
const mtnGroup = new THREE.Group()
for (let i = 0; i < 5; i++) {
  const mtn = new THREE.Mesh(
    // 4 段锥 = 四棱锥；底半径与高度带随机扰动，避免整齐划一
    new THREE.ConeGeometry(1.5 + Math.random(), 2 + Math.random() * 1.5, 4),
    makeFlatMat(0xcca880)
  )
  mtn.position.set(-5 + i * 2.5, 1, -6 - Math.random() * 2) // 横向均布、纵向随机后退
  mtn.rotation.y = Math.PI / 4 + Math.random() * 0.3 // 随机朝向
  mtnGroup.add(mtn)
}
scene.add(mtnGroup)

// ---- 太阳：不受光照的纯色圆片贴在背景上（装饰）----
const sun = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 32),
  new THREE.MeshBasicMaterial({ color: 0xffd8a0 })
)
sun.position.set(3, 4.5, -8)
scene.add(sun)

// ---- 云：低分段球体压扁成椭球，位置 y=5 是后面动画"找云"的标记 ----
for (let i = 0; i < 3; i++) {
  const cloud = new THREE.Mesh(
    new THREE.SphereGeometry(0.4 + Math.random() * 0.2, 8, 8), // 8 段低面数球
    makeFlatMat(0xffffff)
  )
  cloud.position.set(-3 + i * 3, 5, -5 - i * 0.5)
  cloud.scale.set(1.5, 0.6, 1) // 横向压扁：卡通云朵轮廓
  scene.add(cloud)
}

// ---- 光照（柔和方向光 + 环境光）：扁平风要克制，两盏弱光足够 ----
scene.add(new THREE.AmbientLight(0xffffff, 0.7)) // 环境光垫底，保证暗面不死黑
const dl = new THREE.DirectionalLight(0xfff0dd, 0.6) // 微弱暖色方向光，让各面产生明度差
dl.position.set(2, 4, 3)
scene.add(dl)

// ---- 基础动画循环（后被重写覆盖以加入相机插值）----
let t = 0 // 时间累计
function animate() {
  requestAnimationFrame(animate)
  t += 0.008 // 缓慢的时间步长
  // 云缓慢飘：遍历场景 children，用"SphereGeometry 且 y=5"两个条件识别云朵
  scene.children.forEach(c => {
    if (c.geometry && c.geometry.type === 'SphereGeometry' && c.position.y === 5) {
      c.position.x += 0.005 // 每帧右移一点
      if (c.position.x > 5) c.position.x = -5 // 超出上方界回绕到左侧
    }
  })
  renderer.render(scene, camera)
}

// ---- 参数控制：目标角度（参数写入）与当前角度（动画逼近）分离 ----
let targetRot = 45 * Math.PI / 180 // 目标水平角：45° 经典等轴测
let targetTilt = 55 * Math.PI / 180 // 目标俯视角：55° 舒适俯瞰
let currentRot = targetRot // 当前水平角（从目标值出发，初始无动画）
let currentTilt = targetTilt // 当前俯视角

// 由"水平角 + 俯角"球坐标计算机位（正交相机位置只决定观察方向，不影响物体大小）
function updateCamera() {
  const r = 6 // 轨道半径
  const h = r * Math.cos(currentTilt) // 水平投影半径（俯角越大水平分量越小）
  const y = r * Math.sin(currentTilt) // 垂直高度
  camera.position.set(
    Math.sin(currentRot) * h,
    y,
    Math.cos(currentRot) * h
  )
  camera.lookAt(0, 0.5, 0) // 注视平台中心
}

// ---- 参数参数桥接：把 PARAMS 写入目标角度与背景色 ----
function applyParams() {
  if (typeof PARAMS === 'undefined') return // 沙箱未注入参数时安全退出
  targetRot = (PARAMS.rotation ?? 45) * Math.PI / 180 // 角度值转弧度
  targetTilt = (PARAMS.tilt ?? 55) * Math.PI / 180
  const usePersp = PARAMS.isPerspective ?? false // 透视/正交开关（布尔）
  
  // 重新创建相机（透视/正交切换）
  if (usePersp) {
    const newCam = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
    newCam.position.copy(camera.position)
    newCam.lookAt(0, 0.5, 0)
    // 保持 camera 变量引用不变：直接用原对象，这里简化处理
  } else {
    // 正交：保持
  }
  
  // 色调（统一调整场景背景色）：把色相参数映射为低饱和高明度背景色
  const hue = PARAMS.hue ?? 0.55
  const bgCol = new THREE.Color().setHSL(hue, 0.2, 0.9) // 饱和度 0.2 / 明度 0.9 = 马卡龙天空
  scene.background = bgCol
}
applyParams() // 初始应用一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数变更回调

// ---- 动画中平滑插值相机（覆盖原 animate，加入指数缓动）----
// 技巧说明：沙箱 demo 里直接重赋 animate 引入插值；实际项目应写成一个函数
const origAnimate = animate // 保留原函数引用（本 demo 未再使用，仅示意）
animate = function() {
  requestAnimationFrame(animate)
  t += 0.008
  // 指数缓动（lerp smoothing）：每帧前进剩余距离的 5%，先快后慢自然收尾
  currentRot += (targetRot - currentRot) * 0.05
  currentTilt += (targetTilt - currentTilt) * 0.05
  updateCamera() // 插值后的角度立即驱动机位
  // 云飘动逻辑与原版一致：找"y=5 的球体"右移并回绕
  scene.children.forEach(c => {
    if (c.geometry && c.geometry.type === 'SphereGeometry' && c.position.y === 5) {
      c.position.x += 0.005
      if (c.position.x > 5) c.position.x = -5
    }
  })
  renderer.render(scene, camera)
}

// 初始相机：按初始角度立即摆好机位
updateCamera()

// ---- resize：正交相机没有 aspect 属性，必须手动改 left/right/top/bottom ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40 // 短边留边距的正方形画布
  renderer.setSize(s, s)
  // 正交相机保持等比：画布是正方形所以 aspect=1，四边仍为 ±size
  const aspect = 1
  camera.left = -size * aspect
  camera.right = size * aspect
  camera.top = size
  camera.bottom = -size
  camera.updateProjectionMatrix() // 改投影参数后必须刷新
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
resize()
animate()
`.trim()

// ===== 9.3 低多边形小岛 =====
const LOWPOLY_ISLAND_CODE = `// ============================================================
// 低多边形（Low Poly）小岛总览：
// 本 demo 演示 low poly 风格的四大要素——
//   1. flatShading 平面着色：每个三角形一块纯色，面的边界显形（§2.1）
//   2. 刻意低面数：山是 5 面锥、树冠是 5 面锥、岛体是 6 棱柱（§2.2）
//   3. 明度分区配色：草地亮 / 岛底暗 / 树冠最深 + 随机抖动（§2.3）
//   4. 克制光照：环境光 + 一盏方向光、不开阴影（§2.4）
// 还演示"参数变化 -> 程序化重建"模式：
//   buildMountains / buildTrees 用"清旧 + 重生成"响应参数
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene() // 场景根节点
scene.background = new THREE.Color(0x87ceeb) // 天空蓝背景
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100) // 透视相机（低多边形常用温和 fov）
camera.position.set(5, 4, 5) // 斜上方机位
camera.lookAt(0, 0.5, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true }) // 抗锯齿让色块边缘干净
renderer.setPixelRatio(window.devicePixelRatio)

// ---- Flat Shading 材质工厂 ----
// flatShading：面法线平涂，每个三角形一色（low poly 灵魂）
// roughness 0.8 / metalness 0：哑光非金属，锁死"色块"质感不出现塑料高光
function flatMat(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: 0.8, metalness: 0 })
}

// ---- 水面：七边形圆盘（刻意让水面也"低多边形"，与整体语言一致）----
const water = new THREE.Mesh(
  new THREE.CircleGeometry(5, 7), // 7 段 = 七边形轮廓
  flatMat(0x4a90b8)
)
water.rotation.x = -Math.PI / 2 // 竖直圆盘旋转 90° 躺平
water.position.y = 0 // 水面即 y=0 平面，岛体从水里长出来
scene.add(water)

// ---- 岛屿容器：后续的山/树都挂进这个 Group，便于整体旋转 ----
const island = new THREE.Group()

// 主岛块：六棱柱（上略宽下略窄，梯形轮廓更有体积感）
const mainLand = new THREE.Mesh(
  new THREE.CylinderGeometry(2, 1.8, 1, 6), // 顶半径 2 / 底半径 1.8 / 高 1 / 6 边
  flatMat(0x88cc66) // 亮草绿（明度分区里"最亮"的地面层）
)
mainLand.position.y = 0.5 // 恰好一半露出水面
island.add(mainLand)

// 岛屿底部（深色倒锥）：经典"浮岛之根"，用明度更深的绿色表现背光
const islandBase = new THREE.Mesh(
  new THREE.ConeGeometry(1.6, 2, 6), // 6 棱锥
  flatMat(0x66a055)
)
islandBase.position.y = -1 // 沉在水下，露出锥尖
islandBase.rotation.y = Math.PI / 6 // 与主岛棱线错开 30°，避免完全平行显呆板
island.add(islandBase)

// ---- 山脉：可重建的程序化生成（参数改高度时重新调用）----
let mountainHeight = 2 // 山体基准高度（参数可改，触发重建）
function buildMountains() {
  // 清掉旧的：前 2 个 children 是主岛块和岛底，不能删——用 length>2 守卫
  while(island.children.length > 2) island.remove(island.children[2])

  // 山体调色板：三种绿 + 雪白（随机选色 = "同色抖动"策略，消除塑料均质感）
  const mountainColors = [0x7a8c6a, 0x8fa876, 0xa8c090, 0xffffff]
  const mtCount = 5 // 固定 5 座山
  for (let i = 0; i < mtCount; i++) {
    const h = mountainHeight * (0.5 + Math.random() * 0.5) // 高度在基准的 50%~100% 间随机
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(0.4 + Math.random() * 0.4, h, 5), // 5 面锥：低面数的"笔触"
      flatMat(mountainColors[Math.floor(Math.random() * mountainColors.length)]) // 随机挑一个颜色
    )
    // 随机分布在岛上：极坐标（角度全周随机，半径限制在 1.2 内保证落在岛面）
    const angle = Math.random() * Math.PI * 2
    const r = Math.random() * 1.2
    // y = 1 + h/2：让锥体底部坐在岛面（y=1）上
    m.position.set(Math.cos(angle) * r, 1 + h / 2, Math.sin(angle) * r)
    m.rotation.y = Math.random() * Math.PI // 随机朝向，避免同向排列
    island.add(m)
  }
}
buildMountains() // 首次生成

scene.add(island) // 岛整体（含山）入场景

// ---- 树：树干圆柱 + 5 面锥树冠，可按数量重建 ----
const trees = [] // 记录已生成的树，便于下次清空
function buildTrees(count) {
  // 清旧树：从 island 里移除并清空数组
  trees.forEach(t => island.remove(t))
  trees.length = 0

  for (let i = 0; i < count; i++) {
    const tree = new THREE.Group() // 一棵树 = 树干 + 树冠的组
    // 树干：5 边细圆柱（上 0.05 下 0.06 微锥度）
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.35, 5),
      flatMat(0x8b6f47) // 泥土棕
    )
    trunk.position.y = 0.175 // 半高，底部贴地
    tree.add(trunk)

    // 树冠：5 面锥，深绿色（明度分区里最深的一档）
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.5, 5),
      flatMat(0x4a8040)
    )
    leaves.position.y = 0.6 // 叠在树干上方
    tree.add(leaves)

    // 随机位置（岛上）：半径 0.3~1.5，避开岛心也防止落水
    const angle = Math.random() * Math.PI * 2
    const r = 0.3 + Math.random() * 1.2
    tree.position.set(Math.cos(angle) * r, 1, Math.sin(angle) * r) // y=1 即岛面高度
    tree.rotation.y = Math.random() * Math.PI // 随机朝向

    island.add(tree)
    trees.push(tree) // 登记以便下次清理
  }
}
buildTrees(25) // 默认 25 棵

// ---- 光照：环境光 + 一盏方向光，克制是 low poly 的美德（不开阴影）----
scene.add(new THREE.AmbientLight(0xffffff, 0.6))
let sunAngle = 45 // 太阳高度角（度），参数可调
const sunLight = new THREE.DirectionalLight(0xffffff, 0.8)
// 把太阳角度换算为光源位置：绕 y 轴的圆弧 + 正弦高度
function updateSun() {
  const rad = sunAngle * Math.PI / 180 // 度 -> 弧度
  sunLight.position.set(3, Math.sin(rad) * 6, Math.cos(rad) * 4) // 高度随角度变化
}
updateSun() // 初始摆放
scene.add(sunLight)

// ---- 渲染循环：小岛持续缓慢自转展示各面 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  island.rotation.y += 0.003 // 整岛慢速旋转（山、树随 Group 一起转）
  renderer.render(scene, camera)
}

// ---- 参数参数桥接：带"变更检测"的按需重建 ----
// 机制：只有参数真的变了才重建几何（重建昂贵）；颜色/光照类参数直接写值（便宜）
function applyParams() {
  if (typeof PARAMS === 'undefined') return // 沙箱未注入时安全退出

  const newHeight = PARAMS.mountainHeight ?? 2 // 山高
  const newTrees = Math.floor(PARAMS.treeCount ?? 25) // 树数量
  const newWaterHue = PARAMS.waterColor ?? 0.55 // 水面色相
  const newSunAngle = PARAMS.sunAngle ?? 45 // 太阳角度

  // 山高变化超过阈值才重建（避免浮点抖动频繁触发）
  if (Math.abs(newHeight - mountainHeight) > 0.01) {
    mountainHeight = newHeight
    buildMountains() // 清旧山 + 重生成
  }

  // 树数量变化才重建
  if (trees.length !== newTrees) {
    buildTrees(newTrees)
  }

  // 水面颜色：色相 -> HSL 颜色直接写入材质（无需重建）
  const waterCol = new THREE.Color().setHSL(newWaterHue, 0.6, 0.55)
  water.material.color.copy(waterCol)

  // 太阳角度：变化超过 0.5 度才更新光源位置
  if (Math.abs(newSunAngle - sunAngle) > 0.5) {
    sunAngle = newSunAngle
    updateSun()
  }
}
applyParams() // 初始应用一次
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 鼠标拖拽轨道相机（球坐标手动实现）----
let dragging = false, px = 0, py = 0, ry = 0.8, rx = 0.55 // 拖拽状态 + 水平角/俯仰角
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  const dx = e.clientX - px, dy = e.clientY - py // 帧内位移增量
  ry += dx * 0.01 // 水平角随横向拖动
  rx = Math.max(0.2, Math.min(1.3, rx + dy * 0.01)) // 俯仰角钳制，防止钻到水下
  px = e.clientX; py = e.clientY
  const r = 7 // 轨道半径
  // 球坐标 -> 机位直角坐标
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 0.5, 0)
})

// ---- resize：正方形画布自适应 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix() // 相机参数变化后必须刷新投影矩阵
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
resize()
animate()
`.trim()

// ===== 9.4 体素像素风 =====
const VOXEL_PIXEL_CODE = `// ============================================================
// 体素像素风总览：
// 本 demo 同时演示像素感的两个层面——
//   1. 几何层（体素）：世界由立方体搭成，颜色按"顶层草绿/底层泥棕"分层
//   2. 渲染层（像素化后处理）：场景先画到低分辨率 RenderTarget，
//      经"调色板量化" shader 后用最近邻采样放大上屏 -> 马赛克颗粒
// 渲染管线：场景 -> 低分辨率 RT -> 全屏 quad（量化 shader）-> NEAREST 放大 -> 屏幕
// 对应本章知识点：NEAREST vs LINEAR 纹理过滤（9.4 §2.1）、
// 调色板量化数学（§2.2）、体素高度场生成（§2.3）、
// 以及"刻意保留锯齿"的抗锯齿关闭策略（§2.4）
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1a2e) // 深夜蓝背景（复古基调）
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(3, 2.5, 3)
camera.lookAt(0, 0.5, 0)
// 像素风的关键决策：关闭抗锯齿 + 像素比锁定 1——
// 抗锯齿会平滑像素块边缘，那正是像素风要保留的"生硬方块感"
const renderer = new THREE.WebGLRenderer({ antialias: false })
renderer.setPixelRatio(1)

// ---- 构建体素世界 ----
const worldGroup = new THREE.Group() // 所有方块挂进一个组，便于整体自转
let worldSize = 10 // 世界边长（方块数），参数可改并触发重建

// 有限调色板：预先定义的 10 色（复古游戏的做法——硬件只允许这么多色）
const voxelColors = [
  0x7ec850, // 草绿（顶面）
  0x567d46, // 深绿（中间层）
  0x8b6f47, // 泥土棕（底层）
  0x6b8e23, // 橄榄绿
  0x4a90d9, // 水蓝
  0xffffff, // 雪
  0x808080, // 石头灰
  0xffd700, // 金（装饰）
  0xff6b6b, // 红（装饰）
  0xc0c0c0, // 银
]

// 体素世界生成函数（worldSize 变化时重建）
function buildWorld() {
  // 清空：逐个移除旧方块
  while (worldGroup.children.length > 0) {
    worldGroup.remove(worldGroup.children[0])
  }

  const n = worldSize
  const voxelSize = 1 // 方块边长

  // 生成地形（简单的多层）：双重循环遍历每个 (x,z) 列，堆一根体素柱
  for (let x = 0; x < n; x++) {
    for (let z = 0; z < n; z++) {
      // 高度：中心高，周围低
      const dx = x - n / 2 // 相对中心的偏移
      const dz = z - n / 2
      const dist = Math.sqrt(dx * dx + dz * dz) // 到中心的径向距离
      // 高度公式：n/3 基准 - 径向衰减(0.4/格) + sin/cos 扰动（制造半岛和海湾）
      // Math.max(1,...) 保证至少 1 层；Math.floor 取整对齐方块格
      const h = Math.max(1, Math.floor(n / 3 - dist * 0.4 + Math.sin(x * 0.8) * 0.6 + Math.cos(z * 0.6) * 0.6))

      // 从 y=0 堆到 y=h-1，形成实心体素柱
      for (let y = 0; y < h; y++) {
        const voxel = new THREE.Mesh(
          // 0.95 倍尺寸：留缝隙看清"格子感"
          new THREE.BoxGeometry(voxelSize * 0.95, voxelSize * 0.95, voxelSize * 0.95),
          // Lambert 材质（只算漫反射，无高光，符合复古观感）
          // 颜色按深度分层：最顶层草绿(0)、最底层泥棕(2)、中间深绿(1)
          new THREE.MeshLambertMaterial({ color: voxelColors[y === h - 1 ? 0 : (y === 0 ? 2 : 1)] })
        )
        // 网格坐标 -> 世界坐标：以世界中心为原点，+size/2 让方块中心对齐格心
        voxel.position.set(
          (x - n / 2) * voxelSize + voxelSize / 2,
          y * voxelSize + voxelSize / 2,
          (z - n / 2) * voxelSize + voxelSize / 2
        )
        worldGroup.add(voxel)
      }
    }
  }

  // 加几个装饰方块（金、红）：随机放在某列顶部
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(Math.random() * n) // 随机挑一列
    const z = Math.floor(Math.random() * n)
    const dx = x - n / 2, dz = z - n / 2
    const dist = Math.sqrt(dx * dx + dz * dz)
    const h = Math.max(1, Math.floor(n / 3 - dist * 0.4)) // 重算该列高度（不含扰动，保持一致规则）
    if (h > 1 && Math.random() > 0.5) { // 高度够且 50% 概率才放
      const deco = new THREE.Mesh(
        new THREE.BoxGeometry(voxelSize * 0.9, voxelSize * 0.9, voxelSize * 0.9), // 略小避免穿模
        new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? 0xffd700 : 0xff6b6b }) // 交替金/红
      )
      deco.position.set(
        (x - n / 2) * voxelSize + voxelSize / 2,
        h * voxelSize + voxelSize / 2, // 摆在柱顶上方
        (z - n / 2) * voxelSize + voxelSize / 2
      )
      worldGroup.add(deco)
    }
  }
}
buildWorld() // 首次生成

scene.add(worldGroup)

// ---- 光照：环境光 + 一盏方向光（简单即可，风格靠后处理）----
scene.add(new THREE.AmbientLight(0xffffff, 0.5))
const dl = new THREE.DirectionalLight(0xffffff, 0.8)
dl.position.set(3, 5, 2)
scene.add(dl)

// ============================================================
// 像素化后处理链路（RenderTarget + 最近邻采样放大）
// 流程：场景画到小 RT -> 全屏 quad 用 shader 采样 RT 并量化颜色 ->
//       RT 放大上屏时 NearestFilter 让每个纹素变成一块 N×N 方块
// ============================================================
let pixelSize = 4 // 像素颗粒大小：RT 分辨率 = 512/pixelSize，越大越马赛克
// 两个 NearestFilter 是像素感的灵魂：
//   magFilter=NEAREST：RT 放大到屏幕时取最近纹素（拒绝模糊插值 -> 方块颗粒）
//   minFilter=NEAREST：RT 缩小时同样不插值
const rt = new THREE.WebGLRenderTarget(256, 256, {
  minFilter: THREE.NearestFilter,
  magFilter: THREE.NearestFilter,
})

// ---- 后处理专用场景：一个铺满屏幕的四边形 ----
const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) // 覆盖 -1..1 的正交相机
// 调色板量化 shader：把每个像素颜色四舍五入到最近的调色板色阶
const ppMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: rt.texture }, // 输入：低分辨率场景纹理
    uPaletteSize: { value: 16.0 },   // 目标调色板颜色总数
  },
  // 顶点着色器：标准全屏 quad 骨架，只负责透传 UV
  vertexShader: \`
    varying vec2 vUv; // 传给片元的纹理坐标
    void main() {
      vUv = uv; // PlaneGeometry 自带 uv 属性（0~1）
      // 直接把 -1..1 的平面顶点投影铺满屏幕
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  // 片元着色器：核心是 quantize 函数——颜色量化
  fragmentShader: \`
    precision highp float;
    uniform sampler2D tDiffuse;   // 场景纹理
    uniform float uPaletteSize;   // 调色板颜色数
    varying vec2 vUv;
    
    // 降色阶到有限调色板（均匀量化）
    vec3 quantize(vec3 col, float steps) {
      // col*steps：把 0~1 映射到 0~steps
      // floor(x+0.5)：四舍五入取整（比纯 floor 少半个色阶的偏置）
      // /steps：除回 0~1，每个通道只剩 steps+1 个离散值
      return floor(col * steps + 0.5) / steps;
    }
    
    void main() {
      // 按 UV 采样场景纹理（RT 的 NearestFilter 在这里生效：取最近纹素）
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // 调色板量化：希望总共 uPaletteSize 色 -> 每通道取立方根级数
      // 例：16 色 -> 16^(1/3)=2.52 -> ceil=3 -> 每通道 3 级 -> 3x3x3=27 色（略多，均匀量化的固有误差）
      float levels = ceil(pow(uPaletteSize, 1.0 / 3.0));
      col = quantize(col, levels - 1.0); // 减 1 对齐 quantize 的取整区间
      gl_FragColor = vec4(col, 1.0); // 输出量化后的颜色
    }
  \`,
})
// 全屏四边形：2x2 平面在 -1..1 正交相机下正好铺满屏幕（所有后处理 pass 的标准骨架）
const ppQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ppMat)
ppScene.add(ppQuad)

// ---- 动画状态与双 pass 渲染循环 ----
let t = 0
let rotSpeed = 0.3 // 世界自转速度（参数可调）

function animate() {
  requestAnimationFrame(animate)
  t += 0.016

  worldGroup.rotation.y += rotSpeed * 0.01 // 世界缓慢自转

  // Pass 1：场景渲染到低分辨率 RT（此后 3D 场景就"变成了一张纹理"）
  renderer.setRenderTarget(rt)
  renderer.render(scene, camera)

  // Pass 2：切回屏幕，渲染后处理场景（采样 RT + 量化 + 最近邻放大）
  renderer.setRenderTarget(null)
  renderer.render(ppScene, ppCamera)
}

// ---- 参数参数桥接 ----
function applyParams() {
  if (typeof PARAMS === 'undefined') return

  const newPixelSize = Math.floor(PARAMS.pixelSize ?? 4) // 像素颗粒
  const newPalette = Math.floor(PARAMS.paletteSize ?? 16) // 调色板色数
  const newWorldSize = Math.floor(PARAMS.worldSize ?? 10) // 世界边长
  const newSpeed = PARAMS.rotateSpeed ?? 0.3 // 自转速度

  pixelSize = newPixelSize
  // 通过调整 RT 大小模拟像素大小：RT 越小，放大后每个纹素覆盖的屏幕方块越大
  // 注意方向：是"降分辨率再放大"，RT 变小时画面才变马赛克
  const baseSize = 512 / newPixelSize
  rt.setSize(baseSize, baseSize)

  ppMat.uniforms.uPaletteSize.value = newPalette // 调色板色数写入 uniform，即时生效

  // 世界大小变化才重建几何（重建昂贵，做变更检测）
  if (newWorldSize !== worldSize) {
    worldSize = newWorldSize
    buildWorld()
  }

  rotSpeed = newSpeed // 速度直接写变量
}
applyParams() // 初始应用
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 鼠标交互：拖拽旋转相机（球坐标轨道）----
let dragging = false, px = 0, py = 0, ry = 0.6, rx = 0.5
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  const dx = e.clientX - px, dy = e.clientY - py
  ry += dx * 0.01 // 水平角
  rx = Math.max(0.1, Math.min(1.3, rx + dy * 0.01)) // 俯仰角钳制
  px = e.clientX; py = e.clientY
  const r = 5 + worldSize * 0.3 // 轨道半径随世界变大而拉远
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 2, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 1, 0)
})

// ---- resize：正方形画布自适应 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#1a1a2e' // 页面底色与场景背景一致
resize()
animate()
`.trim()

// ===== 9.5 菲涅尔与卡通边缘光 =====
const FRESNEL_RIM_CODE = `// ============================================================
// 菲涅尔边缘光总览：
// 本 demo 从物理直觉出发实现"边缘一圈亮光"——
//   1. 菲涅尔项 fres = pow(1 - dot(N,V), uPower)：
//      视线越掠过表面（边缘处），值越接近 1，边缘自然亮起（§2.1/§2.2）
//   2. 平滑版：fres 连续渐变 -> 真实感玻璃/水的边缘光
//      卡通版：step(uThreshold, fres) 硬切两档 -> 赛璐璐轮廓光（§2.3）
//   3. 三个不同曲率的物体（球/环面结/八面体）并排对比（§2.5）
// 关键数学：Schlick 近似 F0+(1-F0)*pow(1-cos,5) 简化为可调幂次的通用形式；
// 顶点着色器必须把 N 和 V 变换到同一空间（视图空间）再做点积（§2.4）
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a) // 深夜蓝黑：边缘光在暗背景上最醒目
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0, 1.2, 4)
camera.lookAt(0, 0.8, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---- 菲涅尔 + 卡通边缘光 shader ----
const fresnelMat = new THREE.ShaderMaterial({
  // 全部可调量暴露成 uniform：改值即时生效，无需重建/重编译
  uniforms: {
    uBaseColor: { value: new THREE.Color(0x2a3550) },  // 固有色（深蓝灰）
    uRimColor: { value: new THREE.Color(0xff8844) },   // 边缘光颜色（橙）
    uPower: { value: 3.0 },        // 菲涅尔指数：幂越大光带越窄越锐（Schlick 原版是固定 5）
    uThreshold: { value: 0.45 },   // 卡通化阈值：step 切在 fres 的哪个值上
    uRimStrength: { value: 0.9 },  // 边缘光强度：叠加到最终色的比例
    uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.6).normalize() }, // 底光漫反射方向
  },
  // ---- 顶点着色器：为菲涅尔准备 N（法线）和 V（视线）两根向量 ----
  vertexShader: \`
    varying vec3 vNormal;  // 视图空间法线（插值传给片元）
    varying vec3 vViewDir; // 视图空间视线方向
    void main() {
      // normalMatrix（模型视图矩阵逆转置）把法线变换到视图空间，保持垂直性
      vNormal = normalize(normalMatrix * normal);
      // 顶点变换到视图空间：原点即相机
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      // 视图空间里"表面指向相机" = -位置向量（N 与 V 必须同空间，铁律）
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  \`,
  // ---- 片元着色器：菲涅尔数学的核心 ----
  fragmentShader: \`
    precision highp float;
    uniform vec3 uBaseColor;    // 固有色
    uniform vec3 uRimColor;     // 边缘光色
    uniform float uPower;       // 菲涅尔指数
    uniform float uThreshold;   // 卡通阈值
    uniform float uRimStrength; // 边缘光强度
    uniform vec3 uLightDir;     // 光照方向
    varying vec3 vNormal;
    varying vec3 vViewDir;

    void main() {
      // 插值后向量长度被破坏，逐个重新归一化
      vec3 N = normalize(vNormal);   // 法线
      vec3 V = normalize(vViewDir);  // 视线
      vec3 L = normalize(uLightDir); // 光照方向

      // 简单漫反射打底：Lambert 压缩到 0.3~1.0 区间（*0.7+0.3），
      // 让物体有体积感又不至于喧宾夺主——纯菲涅尔物体是"空心"的
      float diff = max(dot(N, L), 0.0) * 0.7 + 0.3;

      // ===== 核心：菲涅尔项 =====
      // dot(N, V) 在轮廓边缘趋近于 0，用 1 减它再取幂，边缘就会亮起来。
      // max(dot(N,V),0.0) 钳制背面负值（pow 负底数未定义，会整物体乱亮）。
      // 对应 Schlick 近似 pow(1-cos, 5) 的风格化版：幂次 5 换成可调 uPower
      float fres = pow(1.0 - max(dot(N, V), 0.0), uPower);

      // 平滑版：连续渐变的边缘光（真实感玻璃/水常用），
      // 颜色 x 菲涅尔强度 x 全局强度，中心暗 -> 边缘亮自然过渡
      vec3 smoothRim = uRimColor * fres * uRimStrength;

      // 卡通版：用 step 硬切成"有/无"两档——
      // fres >= uThreshold 返回 1（亮），否则 0（灭），得到一条清晰轮廓光带
      float toonRim = step(uThreshold, fres);
      vec3 cartoonRim = uRimColor * toonRim * uRimStrength;

      // 两者按 0.5 各取一半，方便对比（改代码只留一种即可：
      // mix 的第三个参数改 0.0 纯平滑 / 1.0 纯卡通）
      vec3 rim = mix(smoothRim, cartoonRim, 0.5);

      // 最终色 = 固有色 x 漫反射 + 边缘光（加法叠加，边缘光"发光"感）
      vec3 col = uBaseColor * diff + rim;
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
})

// ---- 展示物体：三个不同曲率，观察边缘光在不同曲面上的表现 ----
// 球：法线连续渐变，平滑版菲涅尔带是完美圆环
const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 48), fresnelMat)
sphere.position.set(-1.7, 0.9, 0)
scene.add(sphere)

// 环面结：曲率剧烈变化，光带随几何流动扭曲
const torusKnot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.16, 128, 24), fresnelMat)
torusKnot.position.set(0, 0.9, 0)
scene.add(torusKnot)

// 八面体：整面法线一致，卡通版呈现"玻璃剪纸"式的整面开关效果
const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), fresnelMat)
gem.position.set(1.7, 0.9, 0)
scene.add(gem)

// 地面网格（呼应坐标系，低对比）：GridHelper 是内置材质，帮助感知空间关系
const grid = new THREE.GridHelper(10, 20, 0x223048, 0x151d30)
scene.add(grid)

// ---- 渲染循环：各物体带轻微动画让光带"活"起来 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  torusKnot.rotation.y = t * 0.5 // 环面结绕 y 慢转
  torusKnot.rotation.x = t * 0.3 // 同时绕 x 翻转，光带持续变形
  gem.rotation.y = -t * 0.6 // 八面体反向转
  sphere.position.y = 0.9 + Math.sin(t * 1.2) * 0.08 // 球轻微上下浮动
  renderer.render(scene, camera)
}

// ---- 参数参数桥接：全部写 uniform，即时生效 ----
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  fresnelMat.uniforms.uPower.value = PARAMS.power ?? 3 // 幂次：光带宽窄
  fresnelMat.uniforms.uThreshold.value = PARAMS.threshold ?? 0.45 // 阈值：卡通光带位置
  fresnelMat.uniforms.uRimStrength.value = PARAMS.strength ?? 0.9 // 强度
  // 边缘光色相：0=红 ~ 0.33=绿 ~ 0.66=蓝（HSL 色环）
  const hue = PARAMS.rimHue ?? 0.06
  fresnelMat.uniforms.uRimColor.value.setHSL(hue, 0.85, 0.6) // 高饱和中明度，保证"发光感"
}
applyParams() // 初始应用
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 鼠标拖拽轨道相机 ----
let dragging = false, px = 0, py = 0, ry = 0, rx = 0.25 // 注意 rx 下限 -0.2：允许略微仰视
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  const dx = e.clientX - px, dy = e.clientY - py
  ry += dx * 0.01 // 水平角
  rx = Math.max(-0.2, Math.min(1.2, rx + dy * 0.01)) // 俯仰角钳制在 -0.2~1.2
  px = e.clientX; py = e.clientY
  const r = 4.5 // 轨道半径
  // 球坐标 -> 机位
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 0.8, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 0.8, 0)
})

// ---- resize：正方形画布自适应 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a' // 页面底色与场景一致
resize()
animate()
`.trim()

// ===== 9.6 色彩分级与 LUT =====
const COLOR_GRADING_CODE = `// ============================================================
// 色彩分级（Color Grading）总览：
// 本 demo 搭建电影级后处理调色管线——
//   场景 -> RenderTarget（纹理）-> 全屏 quad（调色 shader）-> 屏幕
// 一旦场景变成纹理，3D 就退化为 2D 图像处理，可对整幅画面统一调色。
// 调色 shader 五步流水线（顺序固定，工业管线同理）：
//   1. 曝光（线性乘法，模拟进光量）      -> §2.2
//   2. 色温（R/B 对冲，+暖 -冷）         -> §2.5
//   3. 对比度（围绕中灰 0.5 支点缩放）    -> §2.3
//   4. 饱和度（向 Rec.709 亮度插值）      -> §2.4
//   5. 色调分离（亮部偏暖橙、暗部偏冷蓝） -> §2.5
// 这五步公式正是 LUT 查找表里预存的"输入色 -> 输出色"映射（§2.6）
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0b0f1a)
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(4, 2.5, 4)
camera.lookAt(0, 0.8, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---- 一个色彩丰富的场景：测色卡，让每个调色参数都有"受害者"可观察 ----
scene.add(new THREE.AmbientLight(0xffffff, 0.5)) // 环境光垫底
const dl = new THREE.DirectionalLight(0xffffff, 1.2) // 较强方向光制造明暗差
dl.position.set(3, 5, 2)
scene.add(dl)

// 六个高饱和色方块环形排列：覆盖红/青/黄/紫/绿/橙六个色相
const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0x9b59b6, 0x2ecc71, 0xe67e22]
for (let i = 0; i < 6; i++) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.8 + i * 0.25, 0.8), // 高度递增，制造画面节奏
    new THREE.MeshStandardMaterial({ color: palette[i], roughness: 0.6, metalness: 0.1 })
  )
  const a = (i / 6) * Math.PI * 2 // 均分 60° 环形分布
  box.position.set(Math.cos(a) * 1.6, 0.4 + i * 0.125, Math.sin(a) * 1.6)
  box.rotation.y = a // 朝向圆心
  scene.add(box)
}
// 中央白色低粗糙度球：中性色的"高光/中间调"观察点
const centerSphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.7, 32, 32),
  new THREE.MeshStandardMaterial({ color: 0xdfe8f0, roughness: 0.3 })
)
centerSphere.position.y = 0.7
scene.add(centerSphere)
scene.add(new THREE.GridHelper(10, 20, 0x223048, 0x151d30)) // 低对比地面网格

// ============================================================
// 后处理链路：把场景画到 RT，再经调色 shader 上屏
// 这套 "RT + 全屏 quad" 骨架是所有画面级效果（调色/模糊/泛光）的通用结构
// ============================================================
const rtSize = 512 // 中间纹理分辨率（demo 尺寸足够；真实项目应与屏幕同分辨率）
const rt = new THREE.WebGLRenderTarget(rtSize, rtSize)

// 后处理专用场景 + 覆盖 -1..1 的正交相机（PlaneGeometry(2,2) 正好铺满屏幕）
const ppScene = new THREE.Scene()
const ppCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
// 调色 shader：五个 uniform 对应五个参数
const gradeMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: rt.texture },  // 输入：场景纹理
    uExposure: { value: 1.0 },     // 曝光倍率（EV 已在 CPU 侧换算为 2^ev）
    uContrast: { value: 1.0 },     // 对比度（1=不变，>1 拉开，<1 压平）
    uSaturation: { value: 1.0 },   // 饱和度（0=黑白，1=原色，>1 更艳）
    uTempShift: { value: 0.0 },    // 色温（+暖 -冷）
    uSplitToning: { value: 0.0 },  // 色调分离强度（0=关）
  },
  // 顶点着色器：全屏 quad 标准骨架，只透传 UV
  vertexShader: \`
    varying vec2 vUv; // 纹理坐标（0~1）
    void main() {
      vUv = uv; // PlaneGeometry 内置 uv 属性
      // -1..1 平面顶点经正交投影铺满屏幕
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  // ---- 片元着色器：五步调色流水线（顺序影响结果，与工业管线一致）----
  fragmentShader: \`
    precision highp float;
    uniform sampler2D tDiffuse;   // 场景纹理
    uniform float uExposure;      // 曝光
    uniform float uContrast;      // 对比度
    uniform float uSaturation;    // 饱和度
    uniform float uTempShift;     // 色温偏移
    uniform float uSplitToning;   // 色调分离强度
    varying vec2 vUv;

    void main() {
      // 取出该像素的场景颜色
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // 1. 曝光：线性缩放（模拟进光量）——
      // 相机的光圈/快门改变的是光子数量，物理上是乘法；高光可能溢出，最后统一 clamp
      col *= uExposure;

      // 2. 色温：暖色加 R 减 B，冷色反之——
      // 真实色温沿"黑体辐射轨迹"非线性变换，这里用 R/B 对冲近似已足够交互调节
      col.r += uTempShift * 0.1;
      col.b -= uTempShift * 0.1;

      // 3. 对比度：围绕中灰 0.5 拉开或压缩——
      // 减支点 -> 乘系数 -> 加回支点：>1 时亮的更亮暗的更暗，<1 时全体向 0.5 收拢变灰
      col = (col - 0.5) * uContrast + 0.5;

      // 4. 饱和度：与灰度 luminance 插值——
      // 权重 (0.2126, 0.7152, 0.0722) 来自 Rec.709：人眼对绿最敏感；
      // mix(纯灰, 原色, s)：s=0 黑白照片，s=1 原色，s>1 超越原色更艳
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);

      // 5. 色调分离：亮部偏向暖橙，暗部偏向冷蓝（电影感 Teal & Orange 常用）——
      // 用像素自身亮度 clamp(col,0,1) 作为插值因子：
      // 暗像素(col->0)吃到 shadowTint 冷蓝，亮像素(col->1)吃到 highlightTint 暖橙
      vec3 shadowTint = vec3(0.6, 0.7, 1.0);    // 暗部染色：冷蓝
      vec3 highlightTint = vec3(1.0, 0.85, 0.6); // 亮部染色：暖橙
      // 逐通道乘 tint 实现染色（乘法保持黑位黑、白位不偏），再按亮度混合
      vec3 toned = mix(col * shadowTint, col * highlightTint, clamp(col, 0.0, 1.0));
      // 用 uSplitToning 控制分离强度：0 = 完全原色，1 = 完全染色
      col = mix(col, toned, uSplitToning);

      // 链式运算后必须 clamp 到 0~1，防止死白死黑（负值/超 1 会被硬件截断产生色偏）
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  \`,
})
// 全屏四边形挂入后处理场景
ppScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gradeMat))

// ---- 双 pass 渲染循环 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.016
  centerSphere.position.y = 0.7 + Math.sin(t * 1.5) * 0.1 // 白球轻微浮动，画面有生命感
  // Pass 1：场景 -> RT（3D 从此变成一张 2D 纹理）
  renderer.setRenderTarget(rt)
  renderer.render(scene, camera)
  // Pass 2：RT -> 调色 shader -> 屏幕
  renderer.setRenderTarget(null)
  renderer.render(ppScene, ppCamera)
}

// ---- 参数参数桥接 ----
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  // EV 换算：参数是 -1~1 的"档"（每 +1 档光量翻倍），CPU 侧算好 2^ev 再传
  // ——保持 shader 简单是分工习惯
  gradeMat.uniforms.uExposure.value = Math.pow(2, PARAMS.exposure ?? 0)
  gradeMat.uniforms.uContrast.value = PARAMS.contrast ?? 1
  gradeMat.uniforms.uSaturation.value = PARAMS.saturation ?? 1
  gradeMat.uniforms.uTempShift.value = PARAMS.temperature ?? 0
  gradeMat.uniforms.uSplitToning.value = PARAMS.splitToning ?? 0
}
applyParams() // 初始应用
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 鼠标拖拽轨道相机 ----
let dragging = false, px = 0, py = 0, ry = 0.7, rx = 0.4
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  const dx = e.clientX - px, dy = e.clientY - py
  ry += dx * 0.01 // 水平角
  rx = Math.max(0.1, Math.min(1.2, rx + dy * 0.01)) // 俯仰角钳制
  px = e.clientX; py = e.clientY
  const r = 6 // 轨道半径
  // 球坐标 -> 机位
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 1, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 0.8, 0)
})

// ---- resize：正方形画布自适应 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
document.body.style.background = '#0b0f1a' // 页面底色与场景一致
resize()
animate()
`.trim()

// ===== 9.7 顶点色低多边形地形 =====
const VERTEX_TERRAIN_CODE = `// ============================================================
// 程序化顶点色地形总览：
// 本 demo 用"一个 mesh 表达整个世界"——
//   1. 噪声链路：hash(伪随机) -> smoothNoise(value noise + smoothstep 插值)
//      -> fbm(多八度分形叠加)，产生"随机但连续"的高度场（§2.1）
//   2. 顶点位移：PlaneGeometry 躺倒后，按 fbm 值推高每个顶点的 y（§2.2）
//   3. 海拔分带顶点色：按高度取 深水/浅滩/沙/草/岩/雪 六色 + 同带抖动（§2.3）
//   4. vertexColors + flatShading：顶点色提供色相、平面光照提供明度（§2.4）
// 参数变化 -> dispose 旧几何 -> 全量重建，"同参数同结果"（value noise 基于坐标）
// ============================================================

// ---- 基础三件套 ----
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87ceeb) // 天空蓝
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200) // far 200：地形较大
camera.position.set(9, 7, 9) // 高机位俯瞰全局
camera.lookAt(0, 0, 0)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)

// ---- 光照：环境光 + 暖色方向光（克制，不开阴影）----
scene.add(new THREE.AmbientLight(0xffffff, 0.55))
const sunLight = new THREE.DirectionalLight(0xfff4e0, 0.9)
sunLight.position.set(4, 8, 3)
scene.add(sunLight)

// ============================================================
// 工具：简易 2D 噪声（多八度 value noise）—— 程序化生成的基石
// 三层递进：hash(随机源) -> smoothNoise(连续化) -> fbm(分形叠加)
// ============================================================
function hash(x, z) {
  // 伪随机：把坐标映射到 0~1
  // 原理：sin 大频率参数产生剧烈震荡，取小数部分近似均匀随机
  // 关键性质：同输入同输出（确定性）——保证"同参数同地形"
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453 // 127.1/311.7/43758... 均为经验魔数
  return s - Math.floor(s) // 取小数部分 -> 0~1
}
// value noise：对整数格点取随机值，格点之间做双线性 + smoothstep 插值
function smoothNoise(x, z) {
  // 拆分整数格点与小数偏移：xi/zi 是格子坐标，xf/zf 是格内位置(0~1)
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  // 平滑插值权重（smoothstep）：t^2(3-2t) 两端导数为 0，
  // 比线性插值过渡自然（线性会在地形上留下"菱形褶皱"）
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  // 取四个角格点的随机值
  const a = hash(xi, zi), b = hash(xi + 1, zi)
  const c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  // 双线性插值展开式：先 x 后 z 的两次 lerp 合并成一个多项式
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
// fbm（分形布朗运动）：多个"八度"叠加，每层频率翻倍、振幅减半
// 大八度给山的轮廓，小八度给地表褶皱——自然地形的层级结构
function fbm(x, z, octaves) {
  // 分形叠加：频率翻倍、振幅减半
  let sum = 0, amp = 1, freq = 1, max = 0
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(x * freq, z * freq) * amp // 本层噪声 * 本层振幅
    max += amp // 累计最大可能振幅（用于归一化）
    amp *= 0.5  // 下一层振幅减半（细节贡献递减）
    freq *= 2   // 下一层频率翻倍（细节越来越密）
  }
  return sum / max // 归一化到 0~1
}

// ---- 参数（可被 PARAMS 覆盖）----
let terrainScale = 1.2   // 噪声频率（越大地形越"碎"）
let mountainAmp = 2.2    // 高度振幅（山峰陡峭度）
let waterLevel = 0.25 // 水面高度（分带基准，可被 PARAMS 覆盖）

// ---- 构建地形：PlaneGeometry + 顶点位移 + 顶点色 ----
const SEG = 40 // 网格分段数（40x40 = 1600 顶点约 3200 三角形，一个 draw call）
let terrain = null // 当前地形 mesh 引用（重建时用于清理）

// 全量重建函数：参数改变 scale/amp 时调用
function buildTerrain() {
  // 先清理旧地形：从场景移除 + dispose 几何体释放显存（重建型函数必须回收）
  if (terrain) {
    scene.remove(terrain)
    terrain.geometry.dispose()
  }

  // 12x12 世界单位的平面，40x40 分段
  const geo = new THREE.PlaneGeometry(12, 12, SEG, SEG)
  geo.rotateX(-Math.PI / 2) // 平面躺倒成地面：必须先旋转再取坐标，否则噪声采样坐标全错

  const pos = geo.attributes.position // 顶点位置缓冲（直接读写显存）
  const colors = new Float32Array(pos.count * 3) // 顶点色数组：每顶点 RGB 三个 float
  // 海拔分带调色板（参考真实地理：海平面附近沙滩 -> 草地 -> 裸岩 -> 雪线）
  const cDeep = new THREE.Color(0x2e6f8e)  // 深水
  const cShallow = new THREE.Color(0x4fb3bf) // 浅滩
  const cSand = new THREE.Color(0xe8d8a0)   // 沙滩
  const cGrass = new THREE.Color(0x6fbf5a)  // 草地
  const cRock = new THREE.Color(0x8a7f70)   // 岩石
  const cSnow = new THREE.Color(0xffffff)   // 积雪

  const tmp = new THREE.Color() // 复用的临时色对象，避免循环内反复分配
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) // 世界 x 坐标（rotateX 后即为"地面坐标"）
    const z = pos.getZ(i) // 世界 z 坐标
    // 高度 = fbm 噪声 * 振幅：
    // 0.15 是基础频率缩放，terrainScale 是参数频率，+10 平移采样窗口避免原点对称
    const n = fbm(x * 0.15 * terrainScale + 10, z * 0.15 * terrainScale + 10, 4) // 4 个八度
    // 减 0.35 偏移：fbm 输出集中在 0.5 附近，减偏移让地形有正有负（海陆分界来源）
    const h = (n - 0.35) * mountainAmp
    pos.setY(i, h) // 写回顶点高度——这就是"顶点位移"

    // ---- 按高度混合顶点色：分带全部以 waterLevel 为基准，水位变则海岸线跟着进退 ----
    if (h < waterLevel - 0.15) tmp.copy(cDeep)        // 深水：水位下 0.15 以内
    else if (h < waterLevel) tmp.copy(cShallow)       // 浅滩：接近水面
    else if (h < waterLevel + 0.2) tmp.copy(cSand)    // 沙滩：水线上 0.2
    else if (h < waterLevel + 1.1) tmp.copy(cGrass)   // 草地：主要陆地带
    else if (h < waterLevel + 1.7) tmp.copy(cRock)    // 岩石：高山裸岩
    else tmp.copy(cSnow)                              // 积雪：雪线以上
    // 同一色带内加一点随机抖动（基于坐标的确定性随机，重建结果稳定）：
    // 每顶点亮暗 ±6%，配合 flatShading 让同带内每个面有细微色差——"手工感"的关键
    const jitter = 1 + (hash(x * 3.7, z * 5.1) - 0.5) * 0.12
    colors[i * 3] = tmp.r * jitter     // R 通道写入抖动后的颜色
    colors[i * 3 + 1] = tmp.g * jitter // G
    colors[i * 3 + 2] = tmp.b * jitter // B
  }

  // 把颜色数组挂为几何体的 color 属性（itemSize=3，每顶点 3 分量）
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals() // flatShading 下由材质处理，但仍建议计算

  // vertexColors: true 让材质读取顶点色；flatShading: true 是低多边形灵魂
  // 两者叠加：顶点色提供色相信息，flat 光照提供明度信息，各司其职
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9, // 哑光
    metalness: 0,
  })
  terrain = new THREE.Mesh(geo, mat)
  scene.add(terrain)
}
buildTerrain() // 首次构建

// ---- 水面半透明平面（盖住低处）----
// "海水由浅到深"的错觉来自地形顶点色分带，而非水面本身
let waterHue = 0.52
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14), // 比地形大：边缘全在水里
  new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(waterHue, 0.6, 0.5), // 青蓝色
    transparent: true, opacity: 0.75, // 半透明透出下方地形色
  })
)
water.rotation.x = -Math.PI / 2 // 躺平
water.position.y = waterLevel // 放在水位高度
scene.add(water)

// ---- 渲染循环 ----
let t = 0
function animate() {
  requestAnimationFrame(animate)
  t += 0.01
  // 水面微微起伏，呼应"低多边形也有生命感"
  water.position.y = waterLevel + Math.sin(t) * 0.03 // 正弦上下 0.03 摆动
  renderer.render(scene, camera)
}

// ---- 参数参数桥接：重建成本分级 ----
// scale/amp 变化 -> 重建地形（昂贵，做变更检测）；
// 水位/水色变化 -> 只改属性（便宜，直接写）
function applyParams() {
  if (typeof PARAMS === 'undefined') return
  const s = PARAMS.scale ?? 1.2 // 地形尺度
  const amp = PARAMS.amp ?? 2.2 // 山峰高度
  const wl = 0.1 + (PARAMS.waterLevel ?? 0.15) // 参数 0~0.4 -> 水位 0.1~0.5
  // 变更检测：任一地形参数真变化才重建（阈值 0.001 防浮点抖动）
  if (Math.abs(s - terrainScale) > 0.001 || Math.abs(amp - mountainAmp) > 0.001) {
    terrainScale = s
    mountainAmp = amp
    buildTerrain() // 全量重建（内部会 dispose 旧几何）
  }
  // 水位：直接更新变量与水面位置（分带基准变了海岸线在下次重建时跟进）
  waterLevel = wl
  water.position.y = waterLevel
  // 水面色相：HSL 直接写颜色
  const hue = PARAMS.waterHue ?? 0.52
  water.material.color.setHSL(hue, 0.6, 0.5)
}
applyParams() // 初始应用
if (typeof onParamChange === 'function') onParamChange(applyParams) // 注册参数回调

// ---- 鼠标拖拽轨道相机 ----
let dragging = false, px = 0, py = 0, ry = 0.7, rx = 0.5
const canvas = renderer.domElement
canvas.style.cursor = 'grab'
canvas.addEventListener('mousedown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.style.cursor = 'grabbing' })
window.addEventListener('mouseup', () => { dragging = false; canvas.style.cursor = 'grab' })
window.addEventListener('mousemove', e => {
  if (!dragging) return
  const dx = e.clientX - px, dy = e.clientY - py
  ry += dx * 0.01 // 水平角
  rx = Math.max(0.15, Math.min(1.4, rx + dy * 0.01)) // 俯仰角钳制
  px = e.clientX; py = e.clientY
  const r = 13 // 轨道半径：比地形尺度大一圈
  // 球坐标 -> 机位
  camera.position.set(Math.sin(ry) * Math.cos(rx) * r, Math.sin(rx) * r + 2, Math.cos(ry) * Math.cos(rx) * r)
  camera.lookAt(0, 0, 0)
})

// ---- resize：正方形画布自适应 ----
function resize() {
  const s = Math.min(window.innerWidth, window.innerHeight) - 40
  renderer.setSize(s, s)
  camera.aspect = 1
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)

// ---- 挂载画布并居中 ----
document.body.appendChild(renderer.domElement)
document.body.style.margin = '0'
document.body.style.display = 'flex'
document.body.style.justifyContent = 'center'
document.body.style.alignItems = 'center'
resize()
animate()
`.trim()

export const ch09: IChapter = {
  id: 'ch09',
  title: '第九章：风格化渲染',
  description: '卡通渲染、纪念碑谷风格等非真实感渲染',
  icon: 'Palette',
  sections: [
    {
      id: 'ch09-sec01',
      title: '9.1 卡通渲染（Cel Shading）',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

卡通渲染（Toon / Cel Shading，中文也叫赛璐璐渲染）是**非真实感渲染（NPR, Non-Photorealistic Rendering）**中最经典的一支。它的目标不是"更像现实"，而是"更像手绘动画"——想想《塞尔达传说：御天之剑》《罪恶装备 Xrd》《原神》的角色渲染，它们都在真实 3D 几何上"画"出了二次元的观感。

本节要做的事情可以一句话概括：**把一切平滑的渐变量化成离散的色阶，再给物体描一圈轮廓线**。上方 demo 中的小角色就是用这两招组合出来的：身体色块分明、轮廓黑线清晰、高光是一块而不是一团。

Cel Shading 这个名字来自"cel"（celluloid，赛璐璐），即传统手绘动画使用的透明胶片——动画师在胶片上一格一格用**平涂**的方式上色，每一格只有少数几种明度。我们就是要用 GPU 复刻这种"平涂"。

### 卡通感的四个支柱

| 特征 | 真实感渲染 | 卡通渲染 | 实现手段 |
|------|-----------|---------|---------|
| 色块化着色 | 漫反射 0~1 平滑渐变 | 2~3 个离散色阶 | 色阶量化（floor） |
| 轮廓线 | 无 | 物体外一圈黑边 | 背面外扩 / 后处理 |
| 硬边阴影 | 软阴影 PCF | 边界锐利 | 阈值二值化（step） |
| 简化高光 | Blinn-Phong 连续高光 | 一块固定形状亮斑 | spec 阈值切割 |

## 二、底层原理剖析

### 2.1 色阶化的数学：从连续到离散

Lambert 漫反射的原始公式是 \`diff = dot(N, L)\`，结果在 -1 到 1 之间连续变化。真实感渲染直接用它乘以颜色，所以从亮到暗是丝滑的过渡。卡通渲染的核心一步，是把这个连续值"打碎"：

\`\`\`glsl
float diff = max(dot(N, L), 0.0);   // 0~1 连续
float toonDiff = floor(diff * uSteps) / uSteps;  // 量化成 uSteps 级
\`\`\`text

逐行拆解：

1. \`floor(diff * uSteps)\`：把 0~1 区间切成 \`uSteps\` 段，每段内的值取到段底。比如 uSteps=3 时，diff=0.4 → floor(1.2)=1；diff=0.6 → floor(1.8)=1，两者同属第二档。
2. 再 \`/ uSteps\` 除回去，得到 0、1/3、2/3、1 这四个离散亮度。
3. 于是画面上只会出现 \`uSteps+1\` 种亮度，明暗交界处出现一条**生硬的台阶**——这条"硬边"正是卡通感的来源。

uSteps 的取值直接决定风格：

| uSteps | 视觉效果 | 对应风格 |
|--------|---------|---------|
| 2 | 亮/暗两块，最激进 | 经典赛璐璐动画 |
| 3~4 | 有中间调，层次稍丰富 | 《喷射战士》等 |
| 5~8 | 接近半写实 | 手绘感 PBR |

注意 demo 里还有一句 \`toonDiff = max(0.2, toonDiff)\`——给暗部一个保底亮度，否则背光面会变成死黑一片，丢失细节。

下面这个内嵌实验把"连续 vs 分档"压到最小：两个球共用同一份光照，左边连续、上方只多了一行 floor，修改参数值看色阶数的效果：

\`\`\`demo
ch09-demo-toon-steps
\`\`\`

### 2.2 高光的卡通化：step 函数

\`\`\`glsl
float spec = pow(max(dot(N, H), 0.0), 32.0 * uSpecSize);
float toonSpec = step(0.5, spec);
\`\`\`text

\`step(edge, x)\` 是 GLSL 里最常用的"开关"：x >= edge 返回 1，否则返回 0。把连续的高光强度一刀切成"有/无"，高光就从一团光晕变成了一块亮斑——动画师画高光从来都是一笔白，不是渐变。

### 2.3 边缘光（Rim Light）的量化

\`\`\`glsl
float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
float toonRim = step(0.5, rim);
\`\`\`text

\`dot(N, V)\` 在轮廓边缘趋近于 0，所以 \`1 - dot(N,V)\` 在边缘趋近于 1——这就是边缘光的信号源（9.5 节会展开讲菲涅尔公式）。这里同样用 step 把它二值化，得到一条清晰的轮廓亮带。

### 2.4 轮廓线：背面外扩法（Inverted Hull）

描边是卡通渲染识别度最高的特征。三种主流方案对比：

| 方案 | 原理 | 优点 | 缺点 |
|------|------|------|------|
| 背面外扩 | 再画一遍背面，顶点沿法线外推 | 无需后处理，简单 | 细长物体描边会断 |
| 后处理描边 | 深度/法线缓冲差分找边缘 | 线条均匀，粗细可控 | 需要额外 pass，内部边缘也会描 |
| 几何着色器 | 每条边生成四边形 | 精确 | 兼容性差、性能开销大 |

demo 用的背面外扩法，顶点着色器只有一行核心代码：

\`\`\`glsl
vec3 pos = position + normal * uOutlineWidth;
\`\`\`text

关键技巧是 \`side: THREE.BackSide\`——只渲染背面。想象一个球：正常我们看到正面（朝相机的那半），描边壳的背面是背对相机的那半。把背面沿法线往外推 uOutlineWidth 后，本体的正面恰好把描边壳的中间部分盖住，只露出边缘一圈——那就是轮廓线。

用一个球单独验证这件事——修改参数值把描边厚度从 0 慢慢拉大，观察"壳"是如何从本体轮廓后探出来的：

\`\`\`demo
ch09-demo-outline-hull
\`\`\`

## 三、关键参数速查

| 参数 | 范围 | 作用 | 调到极端会怎样 |
|------|------|------|--------------|
| uSteps | 2~8 | 色阶数 | 2=最卡通；8=接近写实 |
| uSpecSize | 0.5~2 | 高光块大小（乘在指数上） | 越大高光越小越锐 |
| uOutlineWidth | 0~0.05 | 描边厚度 | 太大会"吃掉"小物体 |
| uLightDir | - | 光照方向 | 决定明暗交界位置 |

## 四、代码逐段讲解

对照上方编辑器的代码看：

1. **toonMat（主材质）**：一个完整的 ShaderMaterial。顶点着色器负责把法线变换到视图空间（\`normalMatrix * normal\`），并算出视线方向 \`vViewDir\`；片元着色器就是上面三段数学的组合。
2. **outlineMat（描边材质）**：极简的顶点外推 + 纯色输出，配合 \`THREE.BackSide\`。
3. **character 组装**：身体和头各放一个本体 mesh + 一个描边 mesh，几何体完全相同。注意描边 mesh 要 \`copy\` 本体的 position 和 scale，否则描边会错位。
4. **眼睛和腮红**：用 MeshBasicMaterial——它们不该参与光照，画上去是什么色就是什么色，这正是动画"平涂"贴纸的感觉。
5. **applyParams()**：把主演示参数的值写进各 uniform。注意 uSteps 改变后不需要重建任何东西——量化发生在片元着色器里，每帧自动生效。

## 五、常见坑与排障

- **描边时隐时现/断裂**：物体法线质量差（硬边模型没有平滑法线）时，外推方向不一致。解决：给模型 \`geometry.computeVertexNormals()\`，或在 DCC 软件里平滑法线。
- **描边宽度不均匀**：顶点外推是沿法线方向等距离推，离相机越远描边在屏幕上越细。改进方案是把外推量乘以到相机的距离（视空间深度）。
- **背面外扩在某些角度消失**：相机的 near 平面把描边壳裁掉了，或者模型有开放边缘（非封闭几何）导致背面朝向错误。
- **色阶看起来还是渐变**：检查是否忘了 \`floor\`，或者 uSteps 设得太大（>6 就基本看不出台阶了）。
- **shader 里颜色发灰**：ShaderMaterial 不经过 three.js 的光照系统，\`scene.add(light)\` 对它无效——光源完全由你自己的 uLightDir uniform 控制，demo 里那个 AmbientLight 只影响地面。

## 六、练习与实验

> 🎯 **调整参数**：先把色阶数从 8 拉到 2，观察角色从"半写实"变成"赛璐璐动画"；再调描边粗细从 0 到 0.05，感受轮廓线对风格的影响。

> 💡 **小贴士**：把 \`uSteps\` 从 float 换成用参数实时调节时，shader 不需要重编译——uniform 是每帧上传的，这就是为什么参数调节能即时生效。

> 🎯 **练习 1**：把 \`step(0.5, spec)\` 的 0.5 改成 0.3 或 0.7，观察高光块变大/变小。
>
> 🎯 **练习 2**：给片元着色器加一行输出红色的明暗交界线：\`if (abs(diff - 0.5) < 0.02) col = vec3(1.0, 0.0, 0.0);\`（GUILTY GEAR 风格的交界线染色）。
>
> 🎯 **练习 3**：把描边颜色从黑色改成深蓝（把参数"描边色相"调到 0.66 附近），体会动画中"描边不是纯黑而是环境色深色"的讲究。`,
      demoCode: TOON_SHADING_CODE,
      params: [
        { key: 'steps', label: '色阶数', min: 2, max: 8, step: 1, default: 3, group: '卡通化' },
        { key: 'outlineWidth', label: '描边粗细', min: 0, max: 0.05, step: 0.002, default: 0.02, group: '描边' },
        { key: 'outlineColor', label: '描边色相', min: 0, max: 1, step: 0.01, default: 0, group: '描边' },
        { key: 'specSize', label: '高光大小', min: 0.5, max: 2, step: 0.1, default: 1, group: '高光' },
      ],
      difficulty: 3,
      estimatedMinutes: 28,
    },
    {
      id: 'ch09-sec02',
      title: '9.2 纪念碑谷风格解密',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

《纪念碑谷》（Monument Valley, ustwo games, 2014）可能是移动端被模仿得最多的美术风格：粉紫色的天空、豆腐块一样的建筑、永远 45° 的等轴测视角。它厉害的地方在于**用极少的元素达到了极高的完成度**——没有一个多余的装饰，每一块几何都恰到好处。

本节我们拆解它的技术拼图：正交相机、等轴测视角、扁平化着色、马卡龙配色、视差背景。上方 demo 复刻了一个"平台 + 塔楼 + 旋转楼梯"的小场景，你可以实时切换视角和色调，体会每个要素的贡献。

### 风格要素清单

| 要素 | 技术实现 | 去掉会怎样 |
|------|----------|-----------|
| 等轴测视角 | 正交相机 + 45° 水平旋转 + ~55° 俯视 | 立刻变成"普通 3D 场景" |
| 极简几何 | 只有 Box / Cylinder / Cone 等基础体 | 复杂度上升，清新感消失 |
| 扁平化着色 | 无贴图、flatShading、每面一色 | 出现渐变和高光，"塑料感" |
| 柔和配色 | 马卡龙色系：低饱和、高明度 | 对比过强，变得廉价 |
| 视差背景 | 远景山/云用不同速度缓慢移动 | 画面静止呆板，失去纵深 |
| 无硬阴影 | 不开 shadow map，靠面色区分体积 | 阴影带来写实感，破坏扁平 |

## 二、底层原理剖析

### 2.1 正交相机：没有近大远小的世界

\`PerspectiveCamera\`（透视相机）模拟人眼：近大远小，平行线在远处相交。\`OrthographicCamera\`（正交相机）则像一组平行光投影：物体投影大小与距离无关。

\`\`\`js
const size = 3.5
const camera = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 100)
camera.position.set(4, 4, 4)  // 对角线俯视
camera.lookAt(0, 0.5, 0)
\`\`\`text

六个参数分别是 left / right / top / bottom / near / far，定义一个矩形视锥（其实是矩形棱柱）。注意 left-right 之差与 top-bottom 之差必须等于画布宽高比，否则画面被拉伸——demo 画布是正方形，所以四个值都是 ±size。

**为什么等轴测要配 45° + 俯视？** 标准等轴测投影中，三条坐标轴投影到屏幕上两两成 120° 夹角。相机位于水平 45°、俯视约 35.264°（arctan(1/√2)）时正好是数学等轴测；游戏里通常用 45°~60° 俯视的"伪等轴测"，视觉上更舒服。demo 默认 55°。

**正交相机的隐藏好处**：《纪念碑谷》里著名的彭罗斯三角等"不可能几何"，就是利用正交投影下**没有深度透视线索**的特性，把空间上不相连的几何在特定视角"拼"成一个闭合图形。你旋转 demo 的视角参数，会发现某些角度下几何"看起来相连"，转过去就断了——这就是不可能几何的原理。

先用一个最小实验把两种相机的差异看清楚——同一列等大方块，左半屏正交、右半屏透视：

\`\`\`demo
ch09-demo-ortho-vs-persp
\`\`\`

### 2.2 扁平化着色：面就是色块

纪念碑谷的光照被压缩到极致：**每个面一个固定颜色，顶面最亮、侧面中间、底面最暗**，没有渐变过渡。实现上有两条路：

1. demo 采用的偷懒方案：\`flatShading: true\` 让每个三角形使用自己的面法线，配合柔和的方向光，每个面自然得到一个纯色。
2. 纪念碑谷实际做法更直接：不用实时光，直接给材质纯色（MeshBasicMaterial 或烘焙好的颜色），明暗完全靠美术手动指定颜色。

\`\`\`js
function makeFlatMat(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: 1, metalness: 0 })
}
\`\`\`text

roughness: 1 关掉了镜面高光——卡通扁平风最忌讳出现"塑料高光"。

### 2.3 马卡龙配色的逻辑

纪念碑谷的调色板可以用 HSL 描述：**饱和度 20%~40%，明度 70%~90%**。demo 中：

- 平台顶面 \`0xf5e6d3\`（米白）、侧面 \`0xc9b896\`（浅褐）、装饰柱用低饱和的青/粉/绿 \`0xb8d4e0\` / \`0xf0c8c0\` / \`0xc8d8b8\`。
- 每个章节换一个主色调（demo 的"整体色调"参数就是在模拟这件事：把背景色相整体旋转，几何色跟随场景氛围）。

> 💡 **小贴士**：扁平风格配色有个经验法则——同一物体最多三个颜色（亮面/中间面/暗面），整个场景控制在 5~7 个色相以内，靠明度变化而不是色相变化来表达层次。

### 2.4 视差与微动画

完全静止的画面是"截图"，缓慢移动的画面才是"世界"。demo 里云在缓慢飘动（\`position.x += 0.005\`，超界回绕）。纪念碑谷更进一步：不同层次的背景以不同速度移动（近快远慢），制造纵深错觉——这就是视差（parallax）。

### 2.5 相机平滑插值

demo 的相机不会瞬间跳到目标角度，而是每帧靠近一点：

\`\`\`js
currentRot += (targetRot - currentRot) * 0.05
\`\`\`text

这是**指数缓动**（lerp smoothing）的最简形式，每帧前进剩余距离的 5%，先快后慢自然收尾。纪念碑谷所有镜头运动都有这种"阻尼感"，是高级感的重要来源。

## 三、关键参数速查

| 参数 | 范围 | 作用 |
|------|------|------|
| rotation | 0~360° | 水平视角，45° 是经典等轴测 |
| tilt | 20~80° | 俯视角度，越小越"平面"，越大越"俯瞰" |
| isPerspective | 0/1 | 正交/透视切换（对比用） |
| hue | 0~1 | 场景整体色相 |

## 四、代码逐段讲解

1. **正交相机初始化**：注意 \`updateCamera()\` 函数把"水平角 + 俯角"转换为球坐标下的相机位置，视角参数直接驱动这两个角度。
2. **平台三层结构**：顶面薄盒（0.3 高）+ 侧面盒 + 没画出来的底部，制造"奶油蛋糕"式的层叠感。
3. **旋转楼梯**：6 个台阶沿螺旋角度分布，\`step.position.set(cos(angle)*r, i*0.2+0.3, sin(angle)*r)\`，位置和旋转都跟角度走。
4. **远景山**：随机高度的 4 棱锥（ConeGeometry 分段=4），放在 z=-6 以后，正交相机下它们和前景一样大，天然形成"舞台布景"感。
5. **animate 重定义**：demo 用 \`animate = function(){...}\` 覆盖了原动画函数以加入相机插值——这是沙箱 demo 里的技巧，实际项目请直接写成一个函数。

## 五、常见坑与排障

- **正交相机画面拉伸**：宽高比没对上。demo 的 resize 里重设了 left/right/top/bottom，正交相机没有 aspect 属性可直接用，必须改这四个值再 \`updateProjectionMatrix()\`。
- **flatShading 对 SphereGeometry 无效的错觉**：球体分段高时平面着色肉眼难辨；把分段降到 6~8 就能看到明显面块。
- **正交相机裁掉场景**：near/far 区间要覆盖场景范围；相机离物体太近时物体可能在 near 之前被裁。
- **颜色显脏**：颜色相加或叠加光照过多次会"发灰"，扁平风要控制光照层数：环境光 + 一盏弱方向光就够。

## 六、练习与实验

> 🎯 **调整参数**：把"透视/正交"切到 1 再调视角旋转，对比透视和正交下同一场景的差异——你会发现透视下"不可能几何感"完全消失。

> 💡 **小贴士**：试着把俯视角度从 55° 慢慢拖到 20°，画面越来越像一张平面构成图——很多"扁平 UI 风 3D"游戏（如《Alto's Odyssey》）就是用接近 20° 的低角度制造海报感。

> 🎯 **练习 1**：把方向光 \`dl\` 的强度从 0.6 调到 0，观察场景是否依然成立（扁平风的体积感应主要来自颜色分层而非光照）。
>
> 🎯 **练习 2**：加一个彭罗斯三角：三个长方体在特定视角下首尾"看起来"相接，旋转视角验证它是错觉。
>
> 🎯 **练习 3**：把背景远山的移动速度改成与视角旋转联动（\`mtnGroup.rotation.y = currentRot * 0.3\`），实现真视差。`,
      demoCode: MONUMENT_VALLEY_CODE,
      params: [
        { key: 'rotation', label: '视角旋转', min: 0, max: 360, step: 5, default: 45, group: '视角' },
        { key: 'tilt', label: '俯视角度', min: 20, max: 80, step: 1, default: 55, group: '视角' },
        { key: 'isPerspective', label: '透视/正交', min: 0, max: 1, step: 1, default: false, group: '视角' },
        { key: 'hue', label: '整体色调', min: 0, max: 1, step: 0.01, default: 0.55, group: '配色' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch09-sec03',
      title: '9.3 低多边形（Low Poly）风格',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

Low Poly（低多边形）是用**刻意稀疏的三角形**构成模型、再配合**平面着色与明快配色**的美术风格。你一定见过：独立游戏的宝石般的海岛、《纪念碑谷》之外另一批"度假风"小游戏、《Alto's Adventure》的雪山……它几乎是"小团队做出完整美术"的代名词。

本节 demo 是一座旋转的低多边形小岛：六棱柱岛体、锥形山、锥形树、七边形水面。每个元素的面数都低得惊人（山是 5 面锥、树冠是 5 面锥），但整体画面成立且好看——这正是 low poly 的哲学：**面数不是缺陷，面就是笔触**。

### Low Poly 的四大要素

| 要素 | 做法 | 如果没有它 |
|------|------|-----------|
| 平面着色 flatShading | 每个三角形一个法线、一个颜色 | 面之间被插值抹平，退化为"普通低模"，显得廉价 |
| 低面数 | 每个物体几十个三角形 | 面多了反而失去"宝石感" |
| 高饱和分区配色 | 每个部件一个鲜艳纯色 | 变灰变脏 |
| 细节点缀 | 树上的白点花、雪线、深色岛底 | 画面空洞无生气 |

## 二、底层原理剖析

### 2.1 flatShading 的本质：法线从哪来

GPU 光照的关键输入是**法线**。默认（smooth shading）下，顶点法线被硬件在三角形内部**插值**，片元得到连续变化的法线，于是球看起来是圆的。

flat shading 则让**同一个三角形的所有片元使用同一个法线**——通常取三角形三个顶点法线的平均值（或面法线）。这样整个三角形被光照"平涂"成同一个颜色，面的边界自然显形。

Three.js 里只需一个开关：

\`\`\`js
new THREE.MeshStandardMaterial({ color: 0x88cc66, flatShading: true })
\`\`\`text

实现层面，flatShading 会让 three.js 在片元着色器里用 \`dFdx\` / \`dFdy\`（屏幕空间偏导）从位置实时计算面法线：

\`\`\`glsl
vec3 flatNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
\`\`\`text

这也是为什么 flatShading 之后你甚至不需要重新计算顶点法线——法线是片元级"现场推导"的。

### 2.2 为什么低面数反而是风格

高面数模型每面占的屏幕像素极少，平面着色的"色块"小于一个像素，画面趋近连续渐变。低面数时每个三角形在屏幕上占据可观的面积，**一个三角形 = 一块颜色**，肉眼能清楚读到"这是一个面"——几何结构被显式地表达出来，这就是"宝石感"的来源。

切身体验一下：一个球，开关 flatShading、增减分段数，看它如何在"宝石"与"塑料球"之间切换：

\`\`\`demo
ch09-demo-flat-vs-smooth
\`\`\`

实用面数参考：

| 物体 | 推荐面数 |
|------|---------|
| 树冠 | 5~8 面锥 |
| 山体 | 4~6 面锥 |
| 岛体 | 6~8 棱柱 |
| 角色 | 300~1000 三角形 |

### 2.3 配色：明度分区 + 抖动

低多边形配色有两招：

1. **明度分区**：同样绿色系里，草地亮（0x88cc66）、岛底暗（0x66a055）、树冠最深（0x4a8040），用明度差表达"上/中/下"的空间层次，替代阴影的功能。
2. **同色抖动**：给每个面在基色上加 ±5% 的随机明度扰动（demo 的山用了随机选色数组），消除"塑料均质感"。（9.7 节的顶点色地形会把这一招做成系统化的实现。）

### 2.4 光照要克制

低多边形场景通常：环境光 0.5~0.7 + 一盏方向光 0.6~0.9，**不开阴影**或只开非常柔和的阴影。硬阴影会破坏色块的"平面性"，把观感拉向写实。太阳角度参数的真正作用是改变各面的明暗分布——flat shading 下，转动光源时每个面整块地变亮变暗，像万花筒。

## 三、关键参数速查

| 参数 | 范围 | 作用 |
|------|------|------|
| mountainHeight | 0.5~4 | 山体高度（触发重建） |
| treeCount | 5~60 | 树数量（触发重建） |
| waterColor | 0.4~0.7 | 水面色相 |
| sunAngle | 10~80° | 太阳高度角（整块改变各面明暗） |

## 四、代码逐段讲解

1. **flatMat 工具函数**：所有材质统一 roughness 0.8 / metalness 0——完全非金属、微粗糙，锁死"哑光色块"质感。
2. **岛体结构**：\`CylinderGeometry(2, 1.8, 1, 6)\` 六棱柱做主体，\`ConeGeometry(1.6, 2, 6)\` 倒锥做岛底（悬浮岛的"根"），两段拼出经典"浮岛"轮廓。
3. **buildMountains() 的重建模式**：高度参数变化时，先 \`while\` 清掉旧山再生成新的。注意 \`island.children.length > 2\` 这个守卫——前两个 children 是岛体主体，不能删。
4. **buildTrees(count)**：树 = 圆柱树干 + 5 面锥树冠，位置极坐标随机分布（\`cos(angle)*r, sin(angle)*r\`），保证落在圆形岛面上。
5. **applyParams 的"变更检测"**：\`if (Math.abs(newHeight - mountainHeight) > 0.01)\` ——只有参数真的变了才重建，避免每帧重建几何体。这是参数驱动程序化生成的重要性能习惯。
6. **水面**：\`CircleGeometry(5, 7)\` 七边形——刻意让水面也"低多边形"，与整体语言一致。

## 五、常见坑与排障

- **flatShading 没效果**：检查是不是用了 \`MeshNormalMaterial\` 之外的材质但模型顶点被合并（merged geometry 顶点无共享也能出效果；真正的问题是有些导出工具预先平滑了法线，需 recompute）。绝大多数情况：确认 \`flatShading: true\` 拼写以及材质被真正应用。
- **重建函数删掉了不该删的物体**：demo 用 children 数量做守卫是简化写法；更稳的做法是把"可重建物体"放进专门的 Group，重建时只清空该 Group。
- **几何体泄漏**：每次重建都 \`new Geometry\`，旧的没 dispose 会累积显存。练习里会让你补上 dispose。
- **随机数导致每次重建结果不同**：demo 用 Math.random()，拖一下参数整片山"重新洗牌"。想要稳定结果应使用种子随机（seeded random）。
- **颜色太脏**：低多边形要避免低饱和的中间色（如土灰），要么鲜要么深。

## 六、练习与实验

> 🎯 **调整参数**：把"太阳角度"从 80° 拖到 10°，盯着一座山看它的每个面整块切换明暗——这就是 flat shading 的视觉签名。

> 💡 **小贴士**：低多边形场景的"高级感"三成靠几何、七成靠配色。做一个 8 色调色板（2 种蓝、3 种绿、棕、白、米黄），所有物体从中取色，画面立刻统一。

> 🎯 **练习 1**：把树冠换成 \`IcosahedronGeometry(0.25, 0)\`（12 面球），对比锥形树的观感差异。
>
> 🎯 **练习 2**：给 buildMountains 加种子随机（自己写一个基于坐标的 hash 函数），使重建结果稳定。
>
> 🎯 **练习 3**：在 buildTrees 里给每棵树 10% 概率在树冠上加一个白色小球体（\`SphereGeometry(0.05, 4, 4)\`）当作花——"少量点缀"要素的实现。

### 风格定位小结

低多边形是一种"诚实"的风格：它不掩饰几何的离散本质，反而把三角形当作笔触来展示。学习它的意义不只是一套参数配方，而是一种思路——**主动利用技术限制表达美术意图**。当你掌握 flatShading、面数控制与配色分区之后，加上 9.7 节的程序化生成与顶点色，就能从"摆积木"进化到"造世界"。`,
      demoCode: LOWPOLY_ISLAND_CODE,
      params: [
        { key: 'mountainHeight', label: '山脉高度', min: 0.5, max: 4, step: 0.1, default: 2, group: '地形' },
        { key: 'treeCount', label: '树木数量', min: 5, max: 60, step: 1, default: 25, group: '植被' },
        { key: 'waterColor', label: '水面色相', min: 0.4, max: 0.7, step: 0.01, default: 0.55, group: '配色' },
        { key: 'sunAngle', label: '太阳角度', min: 10, max: 80, step: 1, default: 45, group: '光照' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch09-sec04',
      title: '9.4 像素风与体素化',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

像素风是"性能限制逼出来的艺术"：老游戏机内存装不下高分辨率纹理和多边形，美术师干脆把低分辨率当作语言。今天我们反过来——**用充足的性能刻意复刻限制**。本节涉及两个相关但不同的概念：

- **体素（Voxel）**：几何层面的像素化——世界由方块组成（Minecraft、Crossy Road）。
- **像素化后处理**：渲染层面的像素化——正常 3D 场景先画到一张低分辨率纹理，再放大回屏幕，得到马赛克颗粒感。

上方 demo 同时演示了两者：方块世界 + 低分辨率 RenderTarget 渲染 + 有限调色板量化。拖动"像素大小"参数，可以从"精细模型"一路退化到"8 位机"。

### 像素感的四个来源

| 来源 | 层面 | 手段 |
|------|------|------|
| 低分辨率 | 渲染 | 画到小 RenderTarget 再放大 |
| 最近邻采样 | 纹理 | NEAREST 过滤，拒绝模糊插值 |
| 有限调色板 | 颜色 | 全画面颜色量化到 N 色 |
| 体素几何 | 建模 | 一切由立方体构成 |

## 二、底层原理剖析

### 2.1 纹理过滤：NEAREST vs LINEAR

放大一张纹理时，屏幕像素与纹理像素不再一一对应，必须"猜"中间颜色：

- \`LINEAR\`（双线性）：取邻近 4 个纹素加权平均——平滑，但糊。
- \`NEAREST\`（最近邻）：直接取最近的纹素——锐利的方块颗粒，这就是像素风。

\`\`\`js
const rt = new THREE.WebGLRenderTarget(256, 256, {
  minFilter: THREE.NearestFilter,
  magFilter: THREE.NearestFilter,
})
\`\`\`text

demo 的整条渲染管线是：

\`\`\`text
场景 ──渲染──▶ 低分辨率 RT ──后处理量化──▶ 全屏四边形 ──NEAREST 放大──▶ 屏幕
\`\`\`text

因为 RT 只有屏幕的 1/N 大小，放大上屏时每个 RT 纹素覆盖屏幕上一块 N×N 的方形区域——马赛克就来了。

左右分屏对比两种过滤器——同一张低分辨率画面，左 NEAREST、右 LINEAR：

\`\`\`demo
ch09-demo-nearest-vs-linear
\`\`\`

### 2.2 调色板量化的数学

老游戏机的调色板是硬限制（NES 每屏约 25 色）。我们用**均匀量化**模拟：

\`\`\`glsl
vec3 quantize(vec3 col, float steps) {
  return floor(col * steps + 0.5) / steps;
}
\`\`\`text

逐行理解：\`col * steps\` 把 0~1 映射到 0~steps；\`floor(x + 0.5)\` 是**四舍五入**取整（比纯 floor 少一个偏置）；再除回去。每个通道只剩 \`steps\` 个等级，总颜色数 = steps³。

demo 里还有一步换算：

\`\`\`glsl
float levels = ceil(pow(uPaletteSize, 1.0 / 3.0));
\`\`\`text

用户想要"16 色"，立方根开出来是 2.52，向上取整为 3，3³=27 色——略多于 16，因为均匀量化无法精确命中任意总数。想精确控制调色板需要 LUT（颜色查找表）或 k-means 聚类预先提取颜色，9.6 节会讲 LUT 思路。

一个全屏 shader 的小实验：上半屏连续渐变、下半屏量化后的同一条渐变，拖"量化级数"看色阶如何出现：

\`\`\`demo
ch09-demo-quantize
\`\`\`

### 2.3 体素世界生成：高度场

demo 用双重循环生成地形，每列的高度来自一个"中心高四周低 + 噪声扰动"的函数：

\`\`\`js
const dist = Math.sqrt(dx * dx + dz * dz)
const h = Math.max(1, Math.floor(n / 3 - dist * 0.4 + Math.sin(x * 0.8) * 0.6 + Math.cos(z * 0.6) * 0.6))
\`\`\`text

- \`n/3 - dist*0.4\`：径向衰减，中心高边缘低（岛形）。
- \`sin/cos\` 扰动：让轮廓不那么圆，出现半岛和海湾。
- 每列从 y=0 堆到 y=h，形成一个实心体素柱。

注意**颜色按深度分层**：最顶层草绿、中间深绿、底层泥土棕——\`voxelColors[y === h-1 ? 0 : (y === 0 ? 2 : 1)]\`。虽然内部方块永远看不到，但这样写最简单；真实游戏会用"贪婪网格化"（greedy meshing）只生成表面方块，面数降低一个数量级。

### 2.4 为什么 antialias: false 且 setPixelRatio(1)

抗锯齿会平滑像素块之间的锯齿边缘——那正是像素风的敌人。demo 刻意 \`antialias: false\`、\`setPixelRatio(1)\`，保持生硬的方块边界。同理，像素风场景里字体也要用点阵字体，否则"高清字 + 马赛克画面"非常违和。

## 三、关键参数速查

| 参数 | 范围 | 作用 | 效果 |
|------|------|------|------|
| pixelSize | 1~12 | RT 分辨率 = 512/像素大小 | 越大越马赛克 |
| paletteSize | 4~64 | 调色板颜色数 | 越少越复古 |
| worldSize | 4~16 | 体素世界边长（方块数） | 触发重建 |
| rotateSpeed | 0~2 | 世界自转速度 | 展示动态像素感 |

## 四、代码逐段讲解

1. **buildWorld()**：清空 worldGroup → 双重循环生成体素柱 → 加装饰方块。每个方块 \`0.95\` 倍尺寸留出缝隙，能看清"格子感"。
2. **RenderTarget 创建**：两个 NearestFilter 是像素感的灵魂，漏掉 magFilter 的话放大时会糊。
3. **后处理 quad**：\`PlaneGeometry(2,2)\` + 正交相机 (-1..1) 铺满屏幕，是最经典的"全屏后处理"骨架——所有 EffectComposer pass 内部都是这个结构。
4. **animate 双 pass 渲染**：\`setRenderTarget(rt)\` → 渲染场景到 RT；\`setRenderTarget(null)\` → 渲染后处理场景到屏幕。
5. **applyParams 的 RT 缩放**：\`rt.setSize(512 / pixelSize, 512 / pixelSize)\`——注意这是"降分辨率再放大"的方向，RT 变小时画面才变马赛克。

## 五、常见坑与排障

- **画面是糊的而不是马赛克**：忘了 NearestFilter，或 renderer 上 antialias 没关。
- **RT 画面拉伸变形**：RT 宽高比要和屏幕一致。demo 画布和 RT 都是正方形所以安全；矩形画布需要 \`rt.setSize(square / pixelSize * aspect, square / pixelSize)\` 并在 shader 里对应处理 UV。
- **调色板量化后出现"色带抖动"**：均匀量化在不同亮度区域表现不一致。改进：加有序抖动（ordered dithering / Bayer matrix），用噪点换取平滑过渡——练习 3 会实现。
- **体素世界面数爆炸**：worldSize=16 时约上千个独立 mesh，draw call 太多。改进：InstancedMesh 一个 draw call 画完所有方块，或合并几何。
- **颜色量化把背景也量化了**：这是全屏后处理的天然行为，背景纯色一般无影响，但渐变背景会出现条带。

## 六、练习与实验

> 🎯 **调整参数**：像素大小拉到 12、调色板降到 4，你会得到一个"GB 初代掌机"画面；再拉回 1 和 64，对比现代渲染——中间任何位置都是一种可用的复古风格。

> 💡 **小贴士**：像素大小和调色板色数是两个独立维度：大像素 + 多色 = "高分辨率马赛克"（Crossy Road 风）；小像素 + 少色 = "FC 风"。组合它们可以得到完全不同的复古味。

> 🎯 **练习 1**：把体素颜色分层逻辑改为"按高度而非深度"（山顶雪白、中部岩石、底部草地），做出梯田效果。
>
> 🎯 **练习 2**：用 InstancedMesh 替换逐方块 Mesh（提示：一个 BoxGeometry + setMatrixAt），把 draw call 从几百降到 1，用 renderer.info.draw.calls 验证。
>
> 🎯 **练习 3**：在 quantize 前加 Bayer 抖动：\`col += (bayerValue - 0.5) / steps;\`（bayerValue 用 4×4 Bayer 矩阵按 gl_FragCoord 取），观察色带变成细噪点。

### 从限制到风格

回顾这条演进线：老硬件分辨率低 → 只能最近邻放大 → 色数有限必须量化 → 美术围绕限制发展出像素语言。今天我们用两个参数就能自由"回到过去"。理解像素风的意义在于：它证明了**风格是决策的总和**——每一个"技术缺陷"都可以被重新叙述为"美学特征"。体素几何是另一个例子：方块的建造与破坏天然适合沙盒玩法，Minecraft 把"低精度"变成了世界观。下一节的色彩分级会再推进一步：不只影响几何与采样，而是直接接管"画面最终长什么颜色"。`,
      demoCode: VOXEL_PIXEL_CODE,
      params: [
        { key: 'pixelSize', label: '像素大小', min: 1, max: 12, step: 1, default: 4, group: '像素化' },
        { key: 'paletteSize', label: '调色板色数', min: 4, max: 64, step: 2, default: 16, group: '像素化' },
        { key: 'worldSize', label: '世界大小', min: 4, max: 16, step: 1, default: 10, group: '体素' },
        { key: 'rotateSpeed', label: '旋转速度', min: 0, max: 2, step: 0.1, default: 0.3, group: '动画' },
      ],
      difficulty: 2,
      estimatedMinutes: 25,
    },
    {
      id: 'ch09-sec05',
      title: '9.5 菲涅尔效果与卡通边缘光',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

"边缘一圈亮光"是风格化渲染里出镜率最高的效果之一：卡通角色的轮廓光、玻璃与水的通体透亮、科幻装甲的能量描边、地平线上的大气辉光——它们背后都是同一个物理直觉：**视线越是掠过表面，反射越强**。这就是菲涅尔（Fresnel）。

上方 demo 并排放了三个物体（球、环面结、八面体），同一个 shader 同时渲染"平滑版菲涅尔"和"卡通版（step 阶梯化）边缘光"各取一半混合。修改参数值你能直观看到：幂次控制光带宽窄、阈值控制卡通开关的"干脆程度"。

### 菲涅尔效果的应用谱系

| 风格 | 用法 | 代表 |
|------|------|------|
| 真实感玻璃/水 | 菲涅尔混合反射与环境折射 | PBR shader 的 std fresnel |
| 卡通轮廓光 | 菲涅尔 + step 阶梯化 | 原神、赛璐璐动画 |
| 能量护盾 | 菲涅尔 + 半透明 + 发光色 | 科幻游戏护盾 |
| 大气边缘 | 菲涅尔在星球表面边缘叠加蓝色 | 地球渲染 |
| 全息投影 | 菲涅尔只留边缘 + 加扫描线 | HUD / 科幻 UI |

## 二、底层原理剖析

### 2.1 菲涅尔公式的物理含义

光学中真正的菲涅尔方程描述了光在两种介质界面处反射率与入射角的关系（S/P 偏振两个分量）。图形学里通常用 **Schlick 近似**：

\`\`\`glsl
float fresnel = F0 + (1.0 - F0) * pow(1.0 - cosTheta, 5.0);
\`\`\`text

- \`cosTheta = dot(N, V)\`：法线与视线的夹角余弦。正对表面时接近 1，掠射（grazing angle，视线几乎平行于表面）时接近 0。
- \`F0\`：正入射时的基础反射率（水约 0.02，金属 0.7~1.0）。
- 整体行为：正对时反射弱（你能看清水下的鱼），掠射时反射强（远处的湖面是一片镜面反光）。

风格化渲染不在乎物理精确，于是把公式简化成可调节的通用形式：

\`\`\`glsl
float fres = pow(1.0 - max(dot(N, V), 0.0), uPower);
\`\`\`text

\`uPower\` 取代了固定的 5 次幂：幂越大，光带越窄越锐；幂越小，光带越宽越柔。

### 2.2 为什么 1 - dot(N,V) 天生是"边缘检测器"

回忆几何：\`dot(N, V) = cos θ\`，θ 是视线与法线的夹角。

- 物体中心处，视线基本正对表面，θ≈0，cos θ≈1 → 1-cos≈0（不亮）。
- 轮廓边缘处，视线几乎平行于表面，θ≈90°，cos θ≈0 → 1-cos≈1（最亮）。

所以 \`1 - dot(N,V)\` 的值恰好从中心向边缘递增——**不需要任何后处理、不依赖屏幕空间信息，纯几何就能找到轮廓**。这是它相对深度边缘检测描边最大的优势：逐物体可控、逐像素免费。

### 2.3 从平滑到卡通：再加一步 step

\`\`\`glsl
float smoothRim = uRimColor * fres * uRimStrength;           // 平滑版：连续渐变
float toonRim   = uRimColor * step(uThreshold, fres) * uRimStrength; // 卡通版：硬切
\`\`\`text

\`step(uThreshold, fres)\` 把渐变的边缘光一刀切成"有 / 无"，与 9.1 节色阶化高光完全同构——卡通渲染的本质就是**把一切连续量离散化**。demo 里用 \`mix(smoothRim, cartoonRim, 0.5)\` 各取一半方便对比，实际项目按风格二选一即可。

阈值 uThreshold 与幂次 uPower 是一对好搭档：幂次决定信号斜率，阈值决定切在哪里。幂次大时信号边缘很陡，阈值移动对光带宽度影响小；幂次小时信号平缓，微调阈值光带宽度变化明显。

单球聚焦版：左半球平滑 rim、右半球 step 阶梯化，一球之内对照两种风格：

\`\`\`demo
ch09-demo-rim-steps
\`\`\`

### 2.4 视线方向的计算细节

顶点着色器里：

\`\`\`glsl
vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
vViewDir = normalize(-mvPos.xyz);
\`\`\`text

\`mvPos\` 是**视图空间**（相机空间）位置，坐标原点就是相机——所以位置向量取负就是"从表面指向相机"的方向。注意 vNormal 也是用 \`normalMatrix * normal\` 变换到同一空间，两个向量必须在同一空间做点积，这是 shader 数学最常见的错误来源。

### 2.5 三个物体的对照价值

demo 特意放了三种曲率：

- **球**：法线连续渐变，菲涅尔带是完美的平滑圆环——平滑版最佳展示台。
- **环面结**：曲率剧烈变化，光带随几何流动扭曲。
- **八面体（平面着色效果）**：每个面法线一致，整面同亮同暗，菲涅尔变成"整块面"的开关——卡通版在这种硬边模型上呈现"玻璃剪纸"的独特效果。

## 三、关键参数速查

| 参数 | 范围 | 作用 | 视觉效果 |
|------|------|------|---------|
| power | 1~8 | 菲涅尔指数 | 大=细窄锐利光带；小=宽柔光带 |
| threshold | 0~1 | 卡通化阈值 | 大=光带细；小=光带粗甚至全亮 |
| strength | 0~2 | 边缘光强度 | 叠加到最终颜色的比例 |
| rimHue | 0~1 | 边缘光色相 | 0.06 橙 / 0.33 绿 / 0.66 蓝 |

## 四、代码逐段讲解

1. **uniforms**：把四个可调量全部暴露成 uniform，applyParams 里直接写值，无需求重建或重编译。
2. **顶点着色器**：只做两件事——变换法线到视图空间、算视线方向。任何菲涅尔效果都是这两根向量起家。
3. **片元着色器主逻辑**：先用简单的 Lambert（\`*0.7+0.3\` 压缩对比）给物体体积感——纯菲涅尔物体是"空心"的，需要一点基础明暗撑起形体。
4. **mix 对比**：\`mix(smoothRim, cartoonRim, 0.5)\`——把它改成 0.0 或 1.0 立即得到单一风格，这是练习 1 的内容。
5. **场景布置**：GridHelper 低对比放在脚下，帮助感知三个物体的空间关系；物体各自带一点旋转/浮动动画，让光带"活"起来。

## 五、常见坑与排障

- **整个物体都在发光**：dot(N,V) 为负（背面）时 pow 结果未定义。务必用 \`max(dot(N,V), 0.0)\` 钳制后再用。
- **光带位置"贴"错边**：N 和 V 不在同一空间（比如一个在世界空间、一个在视图空间）。统一空间是铁律。
- **卡通版光带边缘锯齿**：step 是硬切换，屏幕低密度采样时会有闪烁。可用 \`smoothstep(t - w, t + w, fres)\` 留一点过渡带宽（w 约 0.02~0.05）。
- **边缘光把暗部也提亮了**：边缘光一般只想出现在受光侧或特定角度，可以乘一个方向因子：\`max(dot(N, L), 0.0)\`，让背光侧保持暗。
- **ShaderMaterial 不吃场景灯光**：和 9.1 一样，光照全在 shader 里手写，场景里的 AmbientLight/DirectionalLight 对它无效（demo 里 GridHelper 是内置材质所以正常显示）。

## 六、练习与实验

> 🎯 **调整参数**：固定 power=3，把 threshold 从 0 拖到 1，观察卡通光带从"几乎全亮"收缩为"一条细线"再消失；再固定 threshold=0.45 调 power，对比两种参数对光带宽度的不同控制方式。

> 💡 **小贴士**：把边缘光颜色设为暗色（strength 保持 1），菲涅尔立刻从"发光"变成"遮挡"——负空间轮廓。很多手绘风游戏用它替代背面外扩描边，不存在描边断裂问题。

> 🎯 **练习 1**：把 \`mix(smoothRim, cartoonRim, 0.5)\` 的 0.5 分别改成 0 和 1，纯看两种风格的差异。
>
> 🎯 **练习 2**：实现"能量护盾"：材质加 \`transparent: true\`，片元最后输出 \`gl_FragColor = vec4(rimColor, fres);\`（alpha 由菲涅尔驱动），中心透明、边缘实心。
>
> 🎯 **练习 3**：给边缘光加随时间流动的脉冲：\`strength *= 0.7 + 0.3 * sin(uTime * 3.0 + vWorldPos.y * 4.0);\`（需要在 uniforms 里加 uTime 并在 animate 中更新）。`,
      demoCode: FRESNEL_RIM_CODE,
      params: [
        { key: 'power', label: '菲涅尔指数', min: 1, max: 8, step: 0.5, default: 3, group: '菲涅尔' },
        { key: 'threshold', label: '卡通阈值', min: 0, max: 1, step: 0.01, default: 0.45, group: '卡通化' },
        { key: 'strength', label: '边缘光强度', min: 0, max: 2, step: 0.05, default: 0.9, group: '卡通化' },
        { key: 'rimHue', label: '边缘光色相', min: 0, max: 1, step: 0.01, default: 0.06, group: '颜色' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch09-sec06',
      title: '9.6 色彩分级与 LUT 调色思路',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

为什么同样的 3D 场景，有的看起来像"引擎 demo"，有的像"电影画面"？差距往往不在几何和光照，而在**色彩分级（Color Grading）**——拍摄完成后对整个画面统一调色的工序。游戏里的《无主之地》偏黄、《赛博朋克 2077》夜城偏青紫、《茶杯头》偏复古棕，都是分级的结果。

本节我们搭一个**后处理调色管线**：把场景先渲染到纹理，再经过一个调色 shader 上屏。曝光、对比度、饱和度、色温、色调分离五个参数实时可调。上方那圈彩色方块就是"测色卡"，让每个参数的效果一目了然。

工业界的标准做法是 **LUT（Look-Up Table，颜色查找表）**：美术在 Photoshop/Lightroom 里调好一张示例图，把调色关系烘焙成一张 256 级的颜色映射表，游戏运行时每个像素查表即可——零数学成本、所见即所得。本节手写调色公式，正是让你理解 LUT 里到底存了什么。

## 二、底层原理剖析

### 2.1 后处理管线骨架

所有画面级效果（调色、模糊、泛光、暗角）都共用同一骨架：

\`\`\`text
场景 ──▶ RenderTarget（纹理） ──▶ 全屏四边形（调色 shader）──▶ 屏幕
\`\`\`text

\`\`\`js
renderer.setRenderTarget(rt)     // 接下来的渲染画到纹理上
renderer.render(scene, camera)
renderer.setRenderTarget(null)   // 切回屏幕
renderer.render(ppScene, ppCamera) // 一个 PlaneGeometry(2,2) 铺满屏幕
\`\`\`text

关键认知：**一旦场景变成一张纹理，3D 就退化成了 2D 图像处理**——你可以用任何图像处理算法操作它，而不需要知道几何是什么。这就是后处理的威力。

### 2.2 曝光：乘法即进光量

\`\`\`glsl
col *= uExposure;
\`\`\`text

相机曝光是物理量：光圈/快门改变的是到达传感器的**光子数量**，所以是线性乘法。工程上常用"EV 值"（曝光补偿，单位：档），每 +1 档光量翻倍，所以 demo 里做了 \`Math.pow(2, ev)\) 换算——参数的 -1~1 对应 0.5x~2x。乘法简单但高光会溢出，最后要 clamp。

### 2.3 对比度：围绕中灰 pivot

\`\`\`glsl
col = (col - 0.5) * uContrast + 0.5;
\`\`\`text

以中灰 0.5 为支点缩放：对比度 >1 时，比 0.5 亮的更亮、暗的更暗（离开支点）；<1 时全体向 0.5 收拢（变灰）。支点选 0.5 是简化；专业管线会用场景的平均亮度或 18% 灰做 pivot，否则高光区域会被过度推亮。

### 2.4 饱和度：向 luminance 插值

\`\`\`glsl
float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
col = mix(vec3(lum), col, uSaturation);
\`\`\`text

第一行是**亮度加权平均**：人眼对绿最敏感（71.5%）、红次之、蓝最弱，这三个系数来自 Rec. 709 标准（换 RGB 顺序就全错了）。把彩色与纯灰度插值：saturation=0 得到黑白照片，>1 则超越原色（颜色彼此远离，更艳）。

只保留饱和度这一步的单参数实验——注意白球在 0 时几乎不变（它没有饱和度可失）：

\`\`\`demo
ch09-demo-saturation
\`\`\`

### 2.5 色温与色调分离（Split Toning）

色温模拟白平衡偏移：

\`\`\`glsl
col.r += uTempShift * 0.1;  // 加暖
col.b -= uTempShift * 0.1;  // 减蓝
\`\`\`text

暖色 = 加红减蓝，冷色反之。真实色温变换是沿"黑体辐射轨迹"的非线性变换，这里用 R/B 对冲近似，参数操作足够。

色调分离是电影调色的招牌：**亮部偏一种色、暗部偏另一种色**：

\`\`\`glsl
vec3 shadowTint = vec3(0.6, 0.7, 1.0);    // 暗部偏冷蓝
vec3 highlightTint = vec3(1.0, 0.85, 0.6); // 亮部偏暖橙
vec3 toned = mix(col * shadowTint, col * highlightTint, clamp(col, 0.0, 1.0));
col = mix(col, toned, uSplitToning);
\`\`\`text

用像素亮度做插值因子：暗像素吃到冷色调、亮像素吃到暖色调。经典的"橙青调"（Teal & Orange，肤色暖橙、阴影青蓝）就是它的成熟配方。

### 2.6 LUT：把公式变成一张表

上述每步都是数学，但美术希望在 Photoshop 里所见即所得地调色。于是有了 LUT：

1. 准备一张**中性 LUT 条纹图**（把 RGB 立方体摊平成 2D 网格）。
2. 把它和游戏截图一起导入 Photoshop，对两者**施加完全相同的调色**。
3. 导出被调过色的 LUT 图，作为纹理进引擎。
4. 运行时 shader 一行搞定：

\`\`\`glsl
vec3 graded = texture2D(uLut, lutUv(col)).rgb; // 用原色当坐标查表
\`\`\`text

一次 3D 纹理采样（WebGL1 里用 2D 纹理模拟）代替所有公式，且美术能任意调（曲线、局部调色、HSL）——公式表达不了的都能存进表里。你现在应该能理解：**LUT 存的就是"输入颜色 → 输出颜色"的映射，是调色公式的预计算结果**。

## 三、关键参数速查

| 参数 | 范围 | 作用 | 对应现实操作 |
|------|------|------|------------|
| exposure | -1~1 (EV) | 曝光补偿，pow(2,ev) | 相机曝光补偿 |
| contrast | 0.5~2 | 中灰支点对比度 | 曲线 S 形 |
| saturation | 0~2 | 颜色与灰度插值 | 饱和度滑块 |
| temperature | -1~1 | 色温，R/B 对冲 | 白平衡 |
| splitToning | 0~1 | 亮暖暗冷分离强度 | 分离色调 |

## 四、代码逐段讲解

1. **场景构造**：六个彩色方块 + 白球——刻意让画面覆盖高饱和、低饱和、高光、中间调，任何调色参数都有"受害者"可以观察。
2. **RT 与全屏 quad**：\`WebGLRenderTarget(512,512)\` 存中间画面；\`OrthographicCamera(-1,1,1,-1,0,1)\` + \`PlaneGeometry(2,2)\` 是标准后处理组合，EffectComposer 的每个 pass 都是它。
3. **调色 shader 五步流水线**：顺序是 曝光 → 色温 → 对比度 → 饱和度 → 色调分离。顺序影响结果（先提对比再调色温，暖色会更突出），工业管线也是固定顺序的。
4. **applyParams 的 EV 换算**：\`Math.pow(2, PARAMS.exposure)\` 在 CPU 侧算好再传 uniform——保持 shader 简单。
5. **双 pass 渲染循环**：与 9.4 完全同构，可以对照复习。

## 五、常见坑与排障

- **调完后画面死白/死黑**：链式运算后没有 clamp。最终输出前必须 \`clamp(col, 0.0, 1.0)\`。
- **色彩空间混乱**：sRGB 空间里直接做乘法会过曝得比预期快。专业管线先转到线性空间调色再转回（three.js r152+ 默认输出 sRGB，RT 纹理记得配对 colorSpace）。
- **亮度系数写错**：\`vec3(0.2126, 0.7152, 0.0722)\` 是 Rec.709；写成 (1/3,1/3,1/3) 会得到"平均灰"，蓝天压不下来。
- **色调分离后中间调发灰**：分离强度别超 0.5，或用 smoothstep 软化明暗分界。
- **RT 分辨率影响画质**：本 demo 用 512 就够；真实项目 RT 应与屏幕同分辨率，否则调色前就先糊了。

## 六、练习与实验

> 🎯 **调整参数**：先把所有参数归零/归一（exposure=0, contrast=1, saturation=1, temperature=0, splitToning=0），然后**每次只动一个**，盯着白球和六个色块看谁先变化——这五个参数的"作用域"完全不同。

> 💡 **小贴士**：一个万能"电影感"起点配方：contrast 1.15、saturation 0.85、temperature 0.15、splitToning 0.35。先调到这组值，再按场景微调。

> 🎯 **练习 1**：在 shader 里加暗角（vignette）：\`float d = distance(vUv, vec2(0.5)); col *= 1.0 - smoothstep(0.4, 0.8, d) * 0.5;\`
>
> 🎯 **练习 2**：实现"单色滤镜"模式：加 uniform uMono（0/1），为 1 时把 saturation 强制为 0，输出泛黄单色（\`vec3(lum) * vec3(1.1, 1.0, 0.8)\`）。
>
> 🎯 **练习 3**：把五个调色参数烘焙进一张 8x8 的迷你 LUT（提示：JS 里对 512 个 RGB 网格点跑同样的调色函数，存进 DataTexture，shader 改为查表）——亲手体会 LUT 的生成过程。`,
      demoCode: COLOR_GRADING_CODE,
      params: [
        { key: 'exposure', label: '曝光 (EV)', min: -1, max: 1, step: 0.05, default: 0, group: '基础' },
        { key: 'contrast', label: '对比度', min: 0.5, max: 2, step: 0.05, default: 1, group: '基础' },
        { key: 'saturation', label: '饱和度', min: 0, max: 2, step: 0.05, default: 1, group: '颜色' },
        { key: 'temperature', label: '色温', min: -1, max: 1, step: 0.05, default: 0, group: '颜色' },
        { key: 'splitToning', label: '色调分离', min: 0, max: 1, step: 0.05, default: 0, group: '电影感' },
      ],
      difficulty: 3,
      estimatedMinutes: 30,
    },
    {
      id: 'ch09-sec07',
      title: '9.7 程序化顶点色地形',
      chapterId: 'ch09',
      content: `## 一、我们要达成什么效果

9.3 节的低多边形小岛是"手工摆放"的：岛体、山、树都是独立 mesh。本节升级到更系统化的做法——**程序化生成**：从一张平面网格出发，用噪声函数推高顶点形成地形，再按海拔给每个顶点上色，一个 mesh 表达完整的世界。

这是 low poly 风格游戏（如《Poly Bridge》《Land's End》）真实的制作方式，也是你迈向程序化生成的第一课。上方 demo 修改参数值可以改变地形尺度（噪声频率）和山峰高度，**每次变化都实时重建**——地形不再是美术资产，而是数学公式的输出。

### 顶点色 vs 每部件一色

| 方式 | 9.3 的做法 | 本节的做法 |
|------|-----------|-----------|
| 颜色单位 | 每个物体一个材质色 | 每个顶点一个颜色 |
| 渐变能力 | 无（部件内纯色） | 山地按海拔连续分带 |
| mesh 数量 | 几十个 | 1 个 |
| 适用场景 | 小品场景 | 大世界地形 |

## 二、底层原理剖析

### 2.1 从 value noise 到 fbm：自然的地形从哪来

噪声函数输出"看起来随机但连续"的值，是程序化生成的基石。demo 实现了最简单的 **value noise**：

\`\`\`js
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)   // 映射到 0~1
}
\`\`\`text

\`hash\` 是伪随机函数：输入整数格点，输出稳定的"随机"值（同输入同输出——这对重建一致性至关重要）。然后对格点之间的区域做双线性 + smoothstep 插值：

\`\`\`js
const u = xf * xf * (3 - 2 * xf)  // smoothstep 权重
const v = zf * zf * (3 - 2 * zf)
\`\`\`text

为什么不用线性插值？线性插值的导数不连续，地形会出现肉眼可见的"菱形褶皱"。smoothstep（\`t²(3-2t)\`）在两端导数为 0，过渡自然。

先看最底层的一层 value noise 长什么样——它只是平滑的丘陵，还没有任何细节：

\`\`\`demo
ch09-demo-value-noise
\`\`\`

单一频率的噪声太平滑，真实地形有"大起伏 + 小细节"的层级结构——这就是 **fbm（分形布朗运动）**：

\`\`\`js
function fbm(x, z, octaves) {
  let sum = 0, amp = 1, freq = 1, max = 0
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(x * freq, z * freq) * amp
    max += amp
    amp *= 0.5   // 每层振幅减半
    freq *= 2    // 频率翻倍
  }
  return sum / max  // 归一化 0~1
}
\`\`\`text

每个"八度"（octave）是频率翻倍、振幅减半的一层噪声，叠加 4 层就同时拥有山的轮廓和地表的褶皱。噪声函数可以在 GLSL 里实现（顶点着色器位移，零 CPU 成本），demo 用 JS 版是为了让读者能单步调试。

把八度数从 1 拉到 6，亲眼看小褶皱如何一层层"长"上去：

\`\`\`demo
ch09-demo-fbm-octaves
\`\`\`

### 2.2 顶点位移：PlaneGeometry 的正确姿势

\`\`\`js
const geo = new THREE.PlaneGeometry(12, 12, SEG, SEG)
geo.rotateX(-Math.PI / 2)  // 先躺倒！
const pos = geo.attributes.position
for (let i = 0; i < pos.count; i++) {
  const h = (fbm(...) - 0.35) * mountainAmp
  pos.setY(i, h)
}
\`\`\`text

三个要点：

1. **先 rotateX 再取坐标**：PlaneGeometry 默认竖在 XY 平面，旋转到 XZ 平面后顶点的 X/Z 才是"地面坐标"、Y 是高度。顺序反了，噪声采样坐标就全错了。
2. **操作 BufferAttribute 而不是重建数组**：\`pos.getX/getY/setY\` 直接读写显存缓冲，改完无需重新 setAttribute。
3. **-0.35 的减法**：fbm 输出集中在 0.5 附近，减去偏移让地形有正有负——低于水面的部分会被水淹没，海陆分界由此而来。

### 2.3 顶点色：按海拔分带 + 抖动

\`\`\`js
const colors = new Float32Array(pos.count * 3)
// 循环内按 h 分带：
if (h < waterLevel - 0.15) tmp.copy(cDeep)      // 深水
else if (h < waterLevel) tmp.copy(cShallow)     // 浅滩
else if (h < waterLevel + 0.2) tmp.copy(cSand)  // 沙滩
else if (h < waterLevel + 1.1) tmp.copy(cGrass) // 草地
else if (h < waterLevel + 1.7) tmp.copy(cRock)  // 岩石
else tmp.copy(cSnow)                            // 积雪
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
\`\`\`text

颜色带的高度参考真实地理：海平面附近是沙滩，往上草地、裸岩、雪线。**分带逻辑全部以 waterLevel 为基准**，所以水位参数变化时海岸线会真实地进退——沙滩始终跟着水走。

最后一招"同带抖动"：

\`\`\`js
const jitter = 1 + (hash(x * 3.7, z * 5.1) - 0.5) * 0.12
\`\`\`text

同一色带内每个顶点亮暗随机 ±6%。配合 flatShading，每个三角形取到的是三个顶点插值后的颜色——于是**同一个草地带里每个面都有细微色差**，这是低多边形地形"手工感"的关键。没有抖动的地形像塑料布，有抖动的像手绘。

### 2.4 vertexColors 与 flatShading 的化学反应

\`\`\`js
new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })
\`\`

- \`vertexColors: true\` 告诉材质读取 \`color\` 属性，片元颜色 = 材质色 × 顶点色（插值）。
- \`flatShading: true\` 让光照按面法线平涂。
- 两者叠加：每个面一块光照 + 顶点色渐变的混合色，正是"低多边形地形"的标准配方。**顶点色提供色相信息，flat 光照提供明度信息**，各司其职。

### 2.5 性能账本

40×40 分段 = 1600 顶点、约 3200 三角形——一个 draw call。同样内容用独立 mesh（9.3 的方式）需要几百个 draw call。这就是"程序化 + 合并"的工程优势。若分段提到 200，重建耗时上升，就要考虑把位移搬进顶点着色器（GPU 位移）或使用 Web Worker。

## 三、关键参数速查

| 参数 | 范围 | 作用 |
|------|------|------|
| scale | 0.4~3 | 噪声频率（地形横向尺度） |
| amp | 0.5~4.5 | 高度振幅（山峰陡峭度） |
| waterLevel | 0~0.4 | 水位（映射到世界高度 0.1~0.5） |
| waterHue | 0.45~0.65 | 水面色相 |

## 四、代码逐段讲解

1. **hash / smoothNoise / fbm 三层递进**：先读 hash（随机源），再读 smoothNoise（连续化），最后读 fbm（分形叠加）。程序化生成的模块化思路：小函数组合出复杂行为。
2. **buildTerrain()**：完整走一遍"创建平面 → 位移顶点 → 分配上色 → 生成法线 → 创建 mesh"。注意开头 dispose 旧几何体——重建型函数必须回收显存（9.3 的坑在这里补上了）。
3. **半透明水面**：独立的 PlaneGeometry 盖在 waterLevel 高度上，\`transparent: true, opacity: 0.75\`。水面之下透出深浅不同的顶点色，"海水由浅到深"的错觉来自地形色的分带而非水面本身。
4. **animate 的水面微动**：\`water.position.y = waterLevel + sin(t) * 0.03\`，一行业务代码让整个场景有了呼吸感。
5. **applyParams 的重建守卫**：只有 scale/amp 真变化才重建地形；水位和颜色只更新属性——重建的成本分级意识。

## 五、常见坑与排障

- **地形全是尖刺**：噪声输入量级错误（比如把世界坐标直接乘 10 后 hash 的 sin 参数溢出精度），或 fbm 没归一化。
- **顶点色不生效**：忘了 \`vertexColors: true\`，或 color attribute 的 itemSize 不是 3。
- **rotateX 时机错误**：在位移之后才 rotate，高度全部被旋到水平方向，地形变成"波浪墙"。
- **重建后内存上涨**：旧 geometry 没 dispose（demo 已处理）；材质可以复用就不必重建。
- **水面与地形 z-fighting**：水位恰好和地形某平面同高时闪烁。让水位略高于最低陆地，或给水面 \`polygonOffset\`。
- **每次重建地形变样**：value noise 基于坐标所以是稳定的；如果你在噪声里掺了 Math.random() 就会每次洗牌——程序化生成的核心价值就是"同参数同结果"。

## 六、练习与实验

> 🎯 **调整参数**：把 amp 从 0.5 拉到 4.5，观察雪线从消失到大量出现——海拔分带与高度的联动是本 demo 最值得体会的机制。再调 waterLevel，看海岸线与沙滩带如何跟随。

> 💡 **小贴士**：把"色带边界"从硬 if-else 换成 smoothstep 混合（如沙与草在 0.15 高度内渐变），地形会从"分层蛋糕"变成"自然过渡"——但要保留 ±6% 的面级抖动，否则失去 low poly 味。

> 🎯 **练习 1**：把色带改成沙漠主题：沙滩→沙丘色→赭石岩→金色高原，并去掉雪带。
>
> 🎯 **练习 2**：在高度超过雪线的局部顶点放置低多边形树（提示：遍历顶点，if 高度在草地带 && hash(i)>0.97，则记录位置，用 InstancedMesh 摆树锥）。
>
> 🎯 **练习 3**：给 fbm 加"岛屿遮罩"：\`h *= 1 - smoothstep(4, 6, dist(x,z))\`，让地形边缘沉入水下，形成四面环海的孤岛。`,
      demoCode: VERTEX_TERRAIN_CODE,
      params: [
        { key: 'scale', label: '地形尺度', min: 0.4, max: 3, step: 0.1, default: 1.2, group: '地形' },
        { key: 'amp', label: '山峰高度', min: 0.5, max: 4.5, step: 0.1, default: 2.2, group: '地形' },
        { key: 'waterLevel', label: '水位', min: 0, max: 0.4, step: 0.02, default: 0.15, group: '水体' },
        { key: 'waterHue', label: '水面色相', min: 0.45, max: 0.65, step: 0.01, default: 0.52, group: '水体' },
      ],
      difficulty: 3,
      estimatedMinutes: 32,
    },
  ],
}
