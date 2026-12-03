const fs = require('fs');
const { minify } = require('terser');
const { execSync } = require('child_process');
const LIMIT = 13312; // 13 KB, JS13K rule

(async () => {
  const js = fs.readFileSync('src/game.js', 'utf8');
  const shell = fs.readFileSync('src/shell.html', 'utf8');
  const out = await minify(js, {
    compress: { passes: 3, drop_console: true },
    mangle: { toplevel: true },
    format: { comments: false }
  });
  const html = shell.replace('{{JS}}', () => out.code.replace(/<\/script>/g, '<\\/script>'));
  fs.writeFileSync('dist/index.html', html);
  execSync('cd dist && rm -f game.zip && zip -9 -q game.zip index.html');
  const htmlB = Buffer.byteLength(html), zipB = fs.statSync('dist/game.zip').size;
  const jsB = Buffer.byteLength(out.code);
  const pct = (zipB / LIMIT * 100).toFixed(1);
  console.log('minified js :', jsB, 'bytes');
  console.log('index.html  :', htmlB, 'bytes');
  console.log('game.zip    :', zipB, 'bytes  (' + pct + '% of 13 KB limit)');
  console.log('headroom    :', LIMIT - zipB, 'bytes free');
  if (zipB < LIMIT) console.log('=> UNDER 13KB \u2714');
  else {
    console.log('=> OVER LIMIT \u2718');
    process.exitCode = 1;
  }
})();
