import { useEffect, useRef, useState, useCallback } from 'react';
import { debounce } from 'es-toolkit';
import { AlertCircle, Play, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface ThreeIframeDemoProps {
  code: string;
  className?: string;
  /** 当前预览的演示标题（显示在面板头部，切换时随之更新） */
  title?: string;
  /** 兼容旧调用；参数已迁移到代码头部 */
  params?: unknown;
}

// three ESM 模块（本地托管，无 CDN 依赖；srcdoc iframe 继承父页面 base，相对路径通用）
const THREE_ESM_URL = 'vendor/three.module.min.js';

/**
 * iframe 宿主：加载一次 three.js + 运行环境，之后代码更新通过 postMessage
 * 在同一文档内重新执行（旧 run 的 rAF/interval 自动失效），不重载页面 —— 无闪烁。
 */
function buildHarnessHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
  body { display: flex; justify-content: center; align-items: center; background: #0b0f1a; overflow: hidden; }
  canvas { display: block; max-width: 100%; max-height: 100%; }
  #error-bar {
    position: absolute; top: 8px; left: 8px; right: 8px;
    background: rgba(239,68,68,0.95); color: #fff;
    padding: 8px 12px; border-radius: 6px; font-family: ui-monospace, monospace;
    font-size: 12px; line-height: 1.4; white-space: pre-wrap;
    display: none; z-index: 10; max-height: 40%; overflow: auto;
  }
</style>
</head>
<body>
  <div id="error-bar"></div>
  <script>
    (function() {
      var errorBar = document.getElementById('error-bar');
      window.onerror = function(msg, url, line, col, err) {
        errorBar.style.display = 'block';
        errorBar.textContent = '❌ 运行错误: ' + msg + (line ? ' (行 ' + line + ')' : '');
        if (parent) parent.postMessage({ type: 'three-demo-error', message: String(msg) }, '*');
        return true;
      };
      window.addEventListener('unhandledrejection', function(e) {
        errorBar.style.display = 'block';
        errorBar.textContent = '❌ 异步错误: ' + (e.reason && e.reason.message || e.reason);
      });

      // ===== 运行隔离：每次运行分配 runId，旧 run 的定时器全部失效 =====
      var activeRun = 0;
      var origRAF = window.requestAnimationFrame.bind(window);
      var origSetTimeout = window.setTimeout.bind(window);
      var origSetInterval = window.setInterval.bind(window);
      var liveTimers = []; // 本 run 注册的 interval，重跑时统一清除

      window.requestAnimationFrame = function(cb) {
        var run = activeRun;
        return origRAF(function(t) { if (run === activeRun) cb(t); });
      };
      window.setTimeout = function(cb, delay) {
        var run = activeRun;
        return origSetTimeout(function() { if (run === activeRun && cb) cb(); }, delay);
      };
      window.setInterval = function(cb, delay) {
        var run = activeRun;
        var id = origSetInterval(function() { if (run === activeRun && cb) cb(); }, delay);
        liveTimers.push(id);
        return id;
      };

      function runCode(code) {
        // 清理上一个 run：移除 demo 添加的全部元素（canvas + HUD 文字 div 等），
        // 只保留宿主自己的错误条；停掉 interval、隐藏错误条
        activeRun++;
        liveTimers.forEach(clearInterval);
        liveTimers = [];
        var kids = document.body.children;
        for (var i = kids.length - 1; i >= 0; i--) {
          if (kids[i] !== errorBar) kids[i].remove();
        }
        errorBar.style.display = 'none';

        try {
          (function(THREE) {
            new Function('THREE', code)(THREE);
          })(window.THREE);
          if (parent) parent.postMessage({ type: 'three-demo-success' }, '*');
        } catch (e) {
          errorBar.style.display = 'block';
          errorBar.textContent = '❌ ' + e.message;
          if (parent) parent.postMessage({ type: 'three-demo-error', message: e.message }, '*');
        }
      }

      window.addEventListener('message', function(e) {
        if (!e.data) return;
        if (e.data.type === 'three-run-code' && typeof e.data.code === 'string') {
          runCode(e.data.code);
        }
      });

      // 兼容旧示例注册的参数回调（参数现已写进代码头）
      window.PARAMS = {};
      var paramListeners = [];
      window.onParamChange = function(cb) { paramListeners.push(cb); };
    })();
  </script>
  <!-- three.js 加载：源码由父页面注入（__THREE_SOURCE__ 占位）。
       沙箱 iframe 是不透明源，import() 会被模块 CORS 拦截，
       故运行时把 ESM 结尾的 export {...} 转成对象赋值，以经典脚本全局执行 -->
  <script>
  (function() {
    try {
      var src = __THREE_SOURCE__;
      var m = src.match(/export\\s*\\{([\\s\\S]*?)\\}\\s*;?\\s*$/);
      if (!m) throw new Error('未在 three.module.min.js 末尾找到 export 语句');
      var pairs = m[1].split(',').map(function(s) { return s.trim(); }).filter(Boolean);
      var objSrc = pairs.map(function(p) {
        var mm = p.match(/^([$\\w]+)\\s+as\\s+([$\\w]+)$/);
        return mm ? (JSON.stringify(mm[2]) + ':' + mm[1]) : (JSON.stringify(p) + ':' + p);
      }).join(',');
      // 去掉 export 语句，追加 window.THREE = { 导出名: 内部名, ... }
      var body = src.slice(0, m.index) + '\\n;window.THREE={' + objSrc + '};';
      (0, eval)(body);
      parent.postMessage({ type: 'three-demo-ready' }, '*');
    } catch (e) {
      parent.postMessage({ type: 'three-demo-error', message: 'three.js 加载失败: ' + (e && e.message || e) }, '*');
    }
  })();
  </script>
</body>
</html>`;
}

// 模块级缓存：three 源码只 fetch 一次（同源请求，无 CORS 问题）
let threeSourcePromise: Promise<string> | null = null;
function fetchThreeSource(): Promise<string> {
  if (!threeSourcePromise) {
    threeSourcePromise = fetch(THREE_ESM_URL).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    });
  }
  return threeSourcePromise;
}

export default function ThreeIframeDemo({ code, className, title }: ThreeIframeDemoProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [, setReady] = useState(false);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // 向 iframe 内发送待执行代码（若未就绪则先存起来）
  const pendingRef = useRef<string>('');
  // 用 ref 保存最新就绪状态，避免 debounce 闭包捕获过期的 ready=false
  const readyRef = useRef(false);
  const postCode = useCallback((src: string) => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'three-run-code', code: src }, '*');
    }
  }, []);

  // iframe 只加载一次（srcdoc 注入：父页面 fetch three 源码后一并写入）
  useEffect(() => {
    let cancelled = false;
    fetchThreeSource()
      .then(src => {
        if (!cancelled && iframeRef.current) {
          // JSON.stringify 生成安全的 JS 字符串字面量，避免源码中的特殊字符破坏语法
          iframeRef.current.srcdoc = buildHarnessHtml().replaceAll(
            '__THREE_SOURCE__',
            JSON.stringify(src),
          );
        }
      })
      .catch(e => {
        setStatus('error');
        setErrorMsg(`three.js 源码加载失败: ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 监听 iframe 消息：就绪 / 成功 / 失败
  useEffect(() => {
    function onMsg(e: MessageEvent) {
      if (e.data?.type === 'three-demo-ready') {
        readyRef.current = true;
        setReady(true);
        // 就绪后立即冲刷排队中的代码
        if (pendingRef.current) {
          postCode(pendingRef.current);
          pendingRef.current = '';
        }
      } else if (e.data?.type === 'three-demo-success') {
        setStatus('success');
        setErrorMsg('');
      } else if (e.data?.type === 'three-demo-error') {
        setStatus('error');
        setErrorMsg(e.data.message || '');
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // 代码变化：同文档内重跑（防抖 150ms，无需重建 iframe）
  const debouncedRunRef = useRef(
    debounce((src: string) => {
      if (readyRef.current) postCode(src);
      else pendingRef.current = src;
    }, 150),
  );
  useEffect(() => {
    if (!code) return;
    setStatus('loading');
    setErrorMsg(''); // 切换/更新时清掉上一个演示的错误残留
    debouncedRunRef.current(code);
  }, [code]);

  const runCode = useCallback(() => {
    if (!code) return;
    setStatus('loading');
    setErrorMsg('');
    if (readyRef.current) postCode(code);
    else pendingRef.current = code;
  }, [code, postCode]);

  return (
    <Card className={cn('flex h-full flex-col border-border/40 bg-card/50', className)}>
      <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
        <span className="truncate text-[11px] text-muted-foreground" title={title}>{title ?? '实时预览'}</span>
        <div className="flex items-center gap-1.5">
          {status === 'loading' && (
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              渲染中
            </span>
          )}
          {status === 'error' && (
            <span className="flex items-center gap-1 text-[11px] text-destructive" title={errorMsg}>
              <AlertCircle className="h-3 w-3" />
              出错
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={runCode}
            className="h-7 gap-1 text-[11px]"
          >
            <Play className="h-3 w-3" />
            运行
          </Button>
        </div>
      </div>

      <CardContent className="relative flex flex-1 p-0">
        <div className="relative h-full w-full min-h-[280px] bg-[#1c2128]">
          <iframe
            ref={iframeRef}
            title="three-demo"
            className="h-full w-full border-0"
            sandbox="allow-scripts"
          />
        </div>
      </CardContent>
    </Card>
  );
}
