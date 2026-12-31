import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** 仅本地开发态生效的左右双手机同屏联调页（不进入生产构建 dist/） */
function dualPreviewDevPlugin(): Plugin {
  return {
    name: 'xx1ove-dual-preview-dev',
    configureServer(server) {
      server.middlewares.use('/__dual', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>小小手账 · 双机同屏联调</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #EFE5D5;
      color: #4B362A;
      font-family: 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 16px 18px;
      gap: 10px;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 13px;
      font-weight: 800;
    }
    .grid {
      display: flex;
      gap: 18px;
      justify-content: center;
      align-items: flex-start;
      flex-wrap: wrap;
      width: 100%;
    }
    .phone {
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: center;
    }
    .label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #FFFDF9;
      border: 1.6px solid #C8AD92;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 800;
      box-shadow: 0 2px 0 #DFCBB5;
    }
    .label button {
      border: 1px solid #C8AD92;
      background: #FFE38D;
      color: #4B362A;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    iframe {
      width: 396px;
      height: calc(100vh - 82px);
      min-height: 680px;
      border: 2px solid #5A4032;
      border-radius: 30px;
      background: #FCF5E8;
      box-shadow: 0 8px 0 #D8C2A8, 0 18px 36px rgba(90,64,50,0.14);
    }
  </style>
</head>
<body>
  <div class="grid">
    <div class="phone">
      <div class="label">
        <span>左机（小汤）· 127.0.0.5:5173</span>
        <button onclick="document.getElementById('f1').src=document.getElementById('f1').src">刷新</button>
      </div>
      <iframe id="f1" src="http://127.0.0.5:5173/"></iframe>
    </div>
    <div class="phone">
      <div class="label">
        <span>右机（小甜）· 127.0.0.6:5173</span>
        <button onclick="document.getElementById('f2').src=document.getElementById('f2').src">刷新</button>
      </div>
      <iframe id="f2" src="http://127.0.0.6:5173/"></iframe>
    </div>
  </div>
</body>
</html>`);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), dualPreviewDevPlugin()],
  base: './',
  server: {
    port: 5173,
    strictPort: false,
  },
});
