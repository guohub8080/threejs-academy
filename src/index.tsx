import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import App from "./app";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <ErrorBoundary
        fallbackRender={({ error, resetErrorBoundary }) => (
          <div
            style={{
              margin: "15vh auto",
              maxWidth: 560,
              padding: 24,
              fontFamily: "monospace",
              whiteSpace: "pre-wrap",
            }}
          >
            <h2>页面出错了</h2>
            <p>{String((error as Error | undefined)?.message ?? error)}</p>
            <button onClick={resetErrorBoundary}>重试</button>
          </div>
        )}
      >
        <App />
      </ErrorBoundary>
    </HashRouter>
  </StrictMode>,
);
