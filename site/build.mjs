// 用 Vite 打包，再把 JS/CSS 内联成一个能双击打开的网页文件 ../dist/波点货架.html
import { build } from 'vite'; import react from '@vitejs/plugin-react'; import fs from 'node:fs';
// 仿真公式只有一份：web/model.js。这里只把它的导出方式换成 ES 模块。
const model = fs.readFileSync('../web/model.js', 'utf8').replace(/if \(typeof module[\s\S]*$/, 'export { Z, parseD, ses, fit, simOne, simAll, readTable, planOwn, backtestOwn, T, TR, W0 };\n');
fs.writeFileSync('src/model.gen.js', '// 自动生成，请改 web/model.js\n' + model); fs.copyFileSync('../results/db.json', 'src/db.json');
await build({ root: '.', logLevel: 'warn', plugins: [react()], json: { stringify: true }, build: { outDir: 'out', emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'entry.html', output: { inlineDynamicImports: true } } } });
const A = fs.readdirSync('out/assets'), rd = e => A.filter(f => f.endsWith(e)).map(f => fs.readFileSync('out/assets/' + f, 'utf8')).join('\n');
const js = rd('.js').replace(/<\/script/gi, '<\\/script'), css = rd('.css');
const html = fs.readFileSync('index.src.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.writeFileSync('../dist/波点货架.html', html); console.log('波点货架.html', (Buffer.byteLength(html) / 1e6).toFixed(2), 'MB');
