// How full are the city blocks? Buildings, share of the block they cover, height and street furniture per district.
// node node_modules/esbuild/bin/esbuild tests/qa/citymap.ts --bundle --platform=node --outfile=map.cjs && node map.cjs
import { generateCityCell, BLOCK_SIZE, HALF_ROAD } from '../../src/game/worldGen';

const sum: Record<string, number[]> = {};
const inner = (BLOCK_SIZE - 2 * HALF_ROAD - 48) ** 2;
let clash = 0;
for (let x = -8; x <= 8; x++)
  for (let y = -8; y <= 8; y++) {
    const c = generateCityCell(x, y);
    const s = (sum[c.district] ||= [0, 0, 0, 0, 0, 0, 0, 0]);
    s[0]++;
    s[1] += c.buildings.length;
    s[2] += c.buildings.reduce((a, b) => a + 4 * b.halfW * b.halfH, 0) / inner;
    s[3] += c.buildings.reduce((a, b) => a + b.height, 0) / Math.max(1, c.buildings.length);
    s[4] += c.smashProps.length;
    s[5] += c.parkedCars.length;
    s[6] += c.trees.length;
    s[7] += c.lamps.length;
    for (const [i, a] of c.buildings.entries())
      for (const b of c.buildings.slice(i + 1))
        if (Math.abs(a.x - b.x) < a.halfW + b.halfW - 0.5 && Math.abs(a.y - b.y) < a.halfH + b.halfH - 0.5) clash++;
  }
for (const [k, s] of Object.entries(sum)) {
  const m = (i: number, d = 1) => (s[i] / s[0]).toFixed(d);
  console.log(k.padEnd(11), `blok ${s[0]} | bina ${m(1)} | doluluk %${((s[2] / s[0]) * 100).toFixed(0)} | yükseklik ${m(3, 0)} | eşya ${m(4)} | park ${m(5)} | ağaç ${m(6)} | lamba ${m(7)}`);
}
console.log('iç içe bina', clash);
