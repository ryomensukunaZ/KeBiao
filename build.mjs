import { readFileSync, writeFileSync } from 'node:fs';

const path = name => new URL('./' + name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8');
let html = read('index.html').replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '\n-->');
html = html.replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + read('styles.css') + '\n</style>');
for (const file of ['engine.js', 'app.js']) {
  html = html.replace('<script src="' + file + '"></script>', () =>
    '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>');
}
writeFileSync(path('KeBiao.html'), html);
console.log('Built KeBiao.html');
