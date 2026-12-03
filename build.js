const fs = require('fs');
const { minify } = require('terser');
const { execSync } = require('child_process');

(async () => {
  const js = fs.readFileSync('src/game.js', 'utf8');
  const shell = fs.readFileSync('src/shell.html', 'utf8');
  const out = await minify(js, {
    compress: { passes: 3, drop_console: true },
    mangle: { toplevel: true },
    format: { comments: false }
  });
  let html = shell.replace('{{JS}}', () => out.code.replace(/<\/script>/g, '<\\/script>'));
  fs.writeFileSync('dist/index.html', html);
  execSync('cd dist && rm -f game.zip && zip -9 -q game.zip index.html');
  const htmlB = Buffer.byteLength(html), zipB = fs.statSync('dist/game.zip').size;
  console.log('index.html:', htmlB, 'bytes');
  console.log('game.zip  :', zipB, 'bytes', zipB < 13312 ? '=> UNDER 13KB ✔' : '=> TOO BIG ✘');
})();
