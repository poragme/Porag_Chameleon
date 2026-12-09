// Node tests for Porag Chameleon 3D map generation + world math.
const L = require('../web/logic.js');
let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL:', msg); } }

const hashes = new Set();
for (let t = 0; t < 5; t++) {
    for (let m = 0; m < L.MAPS_PER_THEME; m++) {
        const map = L.genMap(t, m);
        const tag = `theme ${t} map ${m}`;
        ok(map.houses.length >= 5, `${tag}: houses >= 5 (got ${map.houses.length})`);
        ok(map.pots.length >= 4, `${tag}: paint pots >= 4 (got ${map.pots.length})`);
        ok(map.waypoints.length >= 25, `${tag}: patrol waypoints >= 25 (got ${map.waypoints.length})`);
        ok(map.zones.length >= 8, `${tag}: zones >= 8 (got ${map.zones.length})`);
        // spawn and posts are standable
        ok(!L.collides(map.walls, map.trees, map.spawn.x, map.spawn.z, 0.8), `${tag}: spawn not blocked`);
        map.posts.forEach((p, i) => ok(!L.collides(map.walls, map.trees, p.x, p.z, 0.8), `${tag}: post ${i} not blocked`));
        // every house has a door that can actually be walked through
        map.houses.forEach((h, hi) => {
            ok(h.door, `${tag}: house ${hi} has a door`);
            if (h.door) ok(!L.collides(map.walls, map.trees, h.door.x, h.door.z, 0.4), `${tag}: house ${hi} door is open`);
            // house centre is a floor zone
            const z = L.zoneAt(map, h.x, h.z);
            ok(z && (z.tex === 'wood' || z.name === 'Carpet'), `${tag}: house ${hi} centre is indoors (got ${z && z.name})`);
        });
        // waypoints standable
        ok(map.waypoints.every(wp => !L.collides(map.walls, map.trees, wp[0], wp[1], 1.0)), `${tag}: all waypoints standable`);
        // LOS: open ground clear, through a house wall blocked
        const h0 = map.houses[0];
        if (h0) {
            const inside = [h0.x, h0.z], outside = [h0.x, h0.z + h0.d / 2 + 6];
            // pick a spot outside that is not through the door side: test all 4 sides, at least 3 must block
            let blocked = 0, total = 0;
            [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([sx, sz]) => {
                const ox = h0.x + sx * (h0.w / 2 + 5), oz = h0.z + sz * (h0.d / 2 + 5);
                if (ox < -74 || ox > 74 || oz < -74 || oz > 74) return;
                total++;
                if (L.losBlocked(map.walls, h0.x, h0.z, ox, oz)) blocked++;
            });
            ok(blocked >= total - 1, `${tag}: house walls block sight (${blocked}/${total})`);
        }
        // distinct layout per map
        const hash = JSON.stringify(map.walls.map(w => [Math.round(w.x), Math.round(w.z)]));
        ok(!hashes.has(hash), `${tag}: layout is unique`);
        hashes.add(hash);
        // determinism: same seed, same map
        const again = L.genMap(t, m);
        ok(JSON.stringify(again.walls) === JSON.stringify(map.walls), `${tag}: generation is deterministic`);
    }
}
console.log(hashes.size, 'unique maps generated');
console.log(fails === 0 ? 'ALL LOGIC TESTS PASSED' : fails + ' FAILURES');
process.exitCode = fails ? 1 : 0;
