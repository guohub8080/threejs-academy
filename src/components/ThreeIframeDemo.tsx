import { useEffect, useRef, useState, useCallback } from 'react';
import { debounce } from 'es-toolkit';
import { AlertCircle, Play, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface ThreeIframeDemoProps {
  code: string;
  className?: string;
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
        // 清理上一个 run：移除画布、停掉 interval、隐藏错误条
        activeRun++;
        liveTimers.forEach(clearInterval);
        liveTimers = [];
        var canvases = document.querySelectorAll('canvas');
        for (var i = 0; i < canvases.length; i++) canvases[i].remove();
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
  <!-- three.js 以 ESM 方式加载（现代标准，无 UMD 弃用警告），挂到 window.THREE 后通知父页面就绪 -->
  <script type="module">
    try {
      const THREE_NS = await import('${THREE_ESM_URL}');
      window.THREE = THREE_NS;
      parent.postMessage({ type: 'three-demo-ready' }, '*');
    } catch (e) {
      parent.postMessage({ type: 'three-demo-error', message: 'three.js 加载失败: ' + (e && e.message || e) }, '*');
    }
  </script>
</body>
</html>`;
}

export default function ThreeIframeDemo({ code, className }: ThreeIframeDemoProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // 向 iframe 内发送待执行代码（若未就绪则先存起来）
  const pendingRef = useRef<string>('');
  const postCode = useCallback((src: string) => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'three-run-code', code: src }, '*');
    }
  }, []);

  // iframe 只加载一次（srcdoc 方式：无需 allow-same-origin，沙箱更严格且无逃逸警告）
  useEffect(() => {
    if (!iframeRef.current) return;
    iframeRef.current.srcdoc = buildHarnessHtml();
  }, []);

  // 监听 iframe 消息：就绪 / 成功 / 失败
  useEffect(() => {
    function onMsg(e: MessageEvent) {
      if (e.data?.type === 'three-demo-ready') {
        setReady(true);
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

  // 就绪后立即执行排队中的代码
  useEffect(() => {
    if (ready && pendingRef.current) {
      postCode(pendingRef.current);
      pendingRef.current = '';
    }
  }, [ready, postCode]);

  // 代码变化：同文档内重跑（防抖 150ms，无需重建 iframe）
  const debouncedRunRef = useRef(
    debounce((src: string) => {
      if (ready) postCode(src);
      else pendingRef.current = src;
    }, 150),
  );
  useEffect(() => {
    if (!code) return;
    setStatus('loading');
    debouncedRunRef.current(code);
  }, [code]);

  const runCode = useCallback(() => {
    if (!code) return;
    setStatus('loading');
    if (ready) postCode(code);
    else pendingRef.current = code;
  }, [code, ready, postCode]);

  return (
    <Card className={cn('flex h-full flex-col border-border/40 bg-card/50', className)}>
      <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
        <span className="text-[11px] text-muted-foreground">实时预览</span>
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
