// 用 Vite 打包，再把 JS/CSS 内联成一个能双击打开的网页文件 ../dist/波点货架.html
import { build } from 'vite'; import react from '@vitejs/plugin-react'; import fs from 'node:fs';
// 仿真公式只有一份：web/model.js。这里只把它的导出方式换成 ES 模块。
const model = fs.readFileSync('../web/model.js', 'utf8').replace(/if \(typeof module[\s\S]*$/, 'export { Z, parseD, ses, fit, simOne, simAll, readTable, planOwn, backtestOwn, T, TR, W0 };\n');
fs.writeFileSync('src/model.gen.js', '// 自动生成，请改 web/model.js\n' + model); const { gb, ...core } = JSON.parse(fs.readFileSync('../results/db.json', 'utf8')); fs.writeFileSync('src/db.json', JSON.stringify(core));   // gb 占一半以上体积，拆出去最后加载
await build({ root: '.', logLevel: 'warn', plugins: [react()], json: { stringify: true }, build: { target: ['chrome87', 'edge88', 'firefox78', 'safari14'], cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14'], outDir: 'out', emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'entry.html', output: { format: 'iife', codeSplitting: false } } } });
const A = fs.readdirSync('out/assets'), rd = e => A.filter(f => f.endsWith(e)).map(f => fs.readFileSync('out/assets/' + f, 'utf8')).join('\n');
const js = rd('.js').replace(/<\/script/gi, '<\\/script'), css = rd('.css');
const html = fs.readFileSync('index.src.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js).replace('/*GB*/', () => JSON.stringify(gb));
fs.writeFileSync('../dist/波点货架.html', html); console.log('波点货架.html', (Buffer.byteLength(html) / 1e6).toFixed(2), 'MB');
