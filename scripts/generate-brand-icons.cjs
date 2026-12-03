const fs = require('node:fs/promises');
const path = require('node:path');
const Jimp = require('jimp-compact');

async function main() {
  const root = path.resolve(__dirname, '..');
  const assets = path.join(root, 'apps/onechurch/assets');
  const brand = await Jimp.read(path.join(assets, 'onechurch-brand.png'));
  // Extract the original emblem; keep the supplied logo's artwork and colors.
  const emblem = brand.crop(74, 146, 452, 452);
  const icon = new Jimp(1024, 1024, '#ffffff');
  icon.composite(emblem.clone().resize(884, 884), 70, 70);
  await icon.writeAsync(path.join(assets, 'onechurch-icon.png'));
  const adaptive = new Jimp(1024, 1024, 0x00000000);
  adaptive.composite(emblem.clone().resize(624, 624), 200, 200);
  await adaptive.writeAsync(path.join(assets, 'onechurch-adaptive-icon.png'));
  await fs.copyFile(path.join(assets, 'onechurch-icon.png'), path.join(root, 'onechurch/public/assets/onechurch-icon.png'));
  const png = await icon.getBufferAsync(Jimp.MIME_PNG);
  await fs.writeFile(path.join(root, 'onechurch/public/assets/app-icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><image width="1024" height="1024" href="data:image/png;base64,${png.toString('base64')}"/></svg>`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
