const fs = require('fs');

const png = fs.readFileSync('d:/My Projects/heaLTUBE/assets/icons/logo-sun.png');

// Create 22-byte ICO header wrapping the PNG
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(0, 0); // reserved
icoHeader.writeUInt16LE(1, 2); // 1 = ICO
icoHeader.writeUInt16LE(1, 4); // 1 image

icoHeader.writeUInt8(40, 6); // width 40 (0 for 256)
icoHeader.writeUInt8(40, 7); // height 40
icoHeader.writeUInt8(0, 8);  // color palette (0 = no palette)
icoHeader.writeUInt8(0, 9);  // reserved
icoHeader.writeUInt16LE(1, 10); // color planes
icoHeader.writeUInt16LE(32, 12); // 32 bpp
icoHeader.writeUInt32LE(png.length, 14); // image size
icoHeader.writeUInt32LE(22, 18); // offset to image data

const ico = Buffer.concat([icoHeader, png]);
fs.writeFileSync('d:/My Projects/heaLTUBE/favicon.ico', ico);
console.log('Created valid favicon.ico:', ico.length, 'bytes');
