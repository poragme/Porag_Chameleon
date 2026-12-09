'use strict';
/* Porag Chameleon 3D — pure map generation + world math.
   No DOM, no THREE: this file is unit-tested in Node and shared with the game. */

function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        var t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist2d(x1, z1, x2, z2) { var dx = x2 - x1, dz = z2 - z1; return Math.sqrt(dx * dx + dz * dz); }

/* Ground palettes per theme. `ground` is the base surface everywhere;
   zones painted over it (roads, floors, carpets...) each carry a colour
   the player can copy to blend in. */
var THEMES = [
    { name: 'Green Village', ground: '#6FA84C', groundTex: 'grass',
      road: '#9C7A4D', wallA: '#E8DCC4', wallB: '#B5654A', roof: '#A03D2D',
      floor: '#9A6B3F', carpet: '#B03A2E', accent: '#3E6FB0' },
    { name: 'Sandy Coast', ground: '#E0C078', groundTex: 'sand',
      road: '#C2A054', wallA: '#EFE3C8', wallB: '#8A6B42', roof: '#C9A227',
      floor: '#A87F4F', carpet: '#2471A3', accent: '#D94F70' },
    { name: 'Town Streets', ground: '#9AA0A6', groundTex: 'pave',
      road: '#5F6468', wallA: '#A15C48', wallB: '#7FA3C4', roof: '#4E5A66',
      floor: '#B8C4C9', carpet: '#7D3C98', accent: '#CA6F1E' },
    { name: 'Forest Camp', ground: '#4E7A38', groundTex: 'grass',
      road: '#7A5A36', wallA: '#6E4A2A', wallB: '#8A6B42', roof: '#3E5A34',
      floor: '#7A5A36', carpet: '#935116', accent: '#1F618D' },
    { name: 'Night Market', ground: '#55606E', groundTex: 'pave',
      road: '#39424E', wallA: '#7D6B8A', wallB: '#4E6E8E', roof: '#2E4053',
      floor: '#6E5A7E', carpet: '#C0392B', accent: '#B7950B' }
];
var MAPS_PER_THEME = 10;
var WORLD = 150;              // world is WORLD x WORLD, centred on 0
var HALF = WORLD / 2;

function rectsOverlap(a, b, pad) {
    pad = pad || 0;
    return a.x - a.w / 2 - pad < b.x + b.w / 2 && a.x + a.w / 2 + pad > b.x - b.w / 2 &&
           a.z - a.d / 2 - pad < b.z + b.d / 2 && a.z + a.d / 2 + pad > b.z - b.d / 2;
}
function pointInRect(x, z, r, pad) {
    pad = pad || 0;
    return x >= r.x - r.w / 2 - pad && x <= r.x + r.w / 2 + pad && z >= r.z - r.d / 2 - pad && z <= r.z + r.d / 2 + pad;
}

/* Build one house: 4 outer walls (door gap on one side), optional inner
   divider with a gap, floor zone, carpet, furniture. Returns data and
   pushes colliders into `walls`, zones into `zones`. */
function buildHouse(rnd, cx, cz, w, d, T, walls, zones) {
    var wallT = 0.8, wallH = 3.4;
    var wallCol = rnd() < 0.5 ? T.wallA : T.wallB;
    var doorSide = Math.floor(rnd() * 4);            // 0 N, 1 S, 2 W, 3 E
    var doorW = 3.2;
    var house = { x: cx, z: cz, w: w, d: d, doorSide: doorSide, roof: T.roof, wall: wallCol };
    function seg(x, z, sw, sd) { walls.push({ x: x, z: z, w: sw, d: sd, h: wallH, color: wallCol, tex: 'wall', kind: 'wall' }); }
    // north & south walls (z = cz -/+ d/2)
    [-1, 1].forEach(function (s) {
        var wz = cz + s * (d / 2 - wallT / 2), side = s < 0 ? 0 : 1;
        if (doorSide === side) {
            var gapC = cx + (rnd() - 0.5) * (w - doorW - 6);
            var l1 = (gapC - doorW / 2) - (cx - w / 2), l2 = (cx + w / 2) - (gapC + doorW / 2);
            if (l1 > 0.5) seg(cx - w / 2 + l1 / 2, wz, l1, wallT);
            if (l2 > 0.5) seg(gapC + doorW / 2 + l2 / 2, wz, l2, wallT);
            house.door = { x: gapC, z: cz + s * d / 2 };
        } else seg(cx, wz, w, wallT);
    });
    // west & east walls
    [-1, 1].forEach(function (s) {
        var wx = cx + s * (w / 2 - wallT / 2), side = s < 0 ? 2 : 3;
        if (doorSide === side) {
            var gapC = cz + (rnd() - 0.5) * (d - doorW - 6);
            var l1 = (gapC - doorW / 2) - (cz - d / 2), l2 = (cz + d / 2) - (gapC + doorW / 2);
            if (l1 > 0.5) seg(wx, cz - d / 2 + l1 / 2, wallT, l1);
            if (l2 > 0.5) seg(wx, gapC + doorW / 2 + l2 / 2, wallT, l2);
            house.door = { x: cx + s * w / 2, z: gapC };
        } else seg(wx, cz, wallT, d);
    });
    // floor + carpet zones (floor listed later = drawn on top)
    zones.push({ x: cx, z: cz, w: w - 1, d: d - 1, color: T.floor, tex: 'wood', name: 'Wood Floor' });
    var carpet = { x: cx + (rnd() - 0.5) * (w / 3), z: cz + (rnd() - 0.5) * (d / 3), w: 6 + rnd() * 3, d: 4.5 + rnd() * 2, color: T.carpet, tex: 'flat', name: 'Carpet' };
    zones.push(carpet);
    // furniture: bed, table, wardrobe, boxes (wardrobes are tall = block sight)
    var furn = [
        { kind: 'bed', w: 3.4, d: 5.4, h: 1.0, color: T.accent },
        { kind: 'table', w: 4.4, d: 2.6, h: 1.1, color: '#7A5A36' },
        { kind: 'wardrobe', w: 3.6, d: 1.4, h: 2.4, color: '#6E4A2A' },
        { kind: 'crate', w: 1.8, d: 1.8, h: 1.4, color: '#8A6B42' }
    ];
    furn.forEach(function (f) {
        for (var t = 0; t < 12; t++) {
            var fx = cx + (rnd() - 0.5) * (w - f.w - 3), fz = cz + (rnd() - 0.5) * (d - f.d - 3);
            var r = { x: fx, z: fz, w: f.w, d: f.d };
            var clash = walls.some(function (o) { return o.kind !== 'wall' && rectsOverlap(r, o, 0.6); }) ||
                        (house.door && dist2d(fx, fz, house.door.x, house.door.y || house.door.z) < 3.4);
            if (!clash) { walls.push({ x: fx, z: fz, w: f.w, d: f.d, h: f.h, color: f.color, tex: 'wood', kind: f.kind }); break; }
        }
    });
    return house;
}

function genMap(themeIdx, mapIdx) {
    var T = THEMES[themeIdx];
    var rnd = mulberry32(7000 + themeIdx * 1000 + mapIdx * 131);
    var walls = [], zones = [], trees = [], pots = [], houses = [];
    zones.push({ x: 0, z: 0, w: WORLD, d: WORLD, color: T.ground, tex: T.groundTex, name: 'Ground' });
    // roads: one vertical, one horizontal, crossing off-centre
    var roadX = (rnd() - 0.5) * 40, roadZ = (rnd() - 0.5) * 40;
    zones.push({ x: roadX, z: 0, w: 11, d: WORLD, color: T.road, tex: 'flat', name: 'Road' });
    zones.push({ x: 0, z: roadZ, w: WORLD, d: 11, color: T.road, tex: 'flat', name: 'Road' });
    // base pad near spawn corner
    var base = { x: -HALF + 12, z: HALF - 12, w: 10, d: 10 };
    zones.push({ x: base.x, z: base.z, w: base.w, d: base.d, color: '#2E4053', tex: 'flat', name: 'Base' });
    var spawn = { x: base.x, z: base.z };
    // houses: random placement with clearance from roads, base and each other
    var wantHouses = 6 + Math.floor(rnd() * 3);   // 6-8 houses
    for (var attempt = 0; attempt < 400 && houses.length < wantHouses; attempt++) {
        var cx = (rnd() - 0.5) * (WORLD - 44), cz = (rnd() - 0.5) * (WORLD - 44);
        var w = 17 + rnd() * 7, d = 15 + rnd() * 6;
        var hr = { x: cx, z: cz, w: w + 4, d: d + 4 };
        if (Math.abs(cx - roadX) < 7.5 + w / 2 || Math.abs(cz - roadZ) < 7.5 + d / 2) continue;
        if (rectsOverlap(hr, { x: base.x, z: base.z, w: 15, d: 15 })) continue;
        if (houses.some(function (o) { return rectsOverlap(hr, { x: o.x, z: o.z, w: o.w + 6, d: o.d + 6 }); })) continue;
        houses.push(buildHouse(rnd, cx, cz, w, d, T, walls, zones));
    }
    // market stalls for the night theme, crates for others: outdoor blocks
    var blocks = themeIdx === 4 ? 7 : 4;
    for (var b = 0; b < blocks; b++) {
        for (var t2 = 0; t2 < 20; t2++) {
            var bx = (rnd() - 0.5) * (WORLD - 24), bz = (rnd() - 0.5) * (WORLD - 24);
            var br = { x: bx, z: bz, w: 5, d: 3.4 };
            var insideHouse = houses.some(function (o) { return pointInRect(bx, bz, o, 1); });
            if (!insideHouse && !walls.some(function (o) { return rectsOverlap(br, o, 1); })) {
                walls.push({ x: bx, z: bz, w: 5, d: 3.4, h: 2.2, color: themeIdx === 4 ? [T.carpet, T.accent, '#2471A3'][b % 3] : '#8A6B42', tex: 'wood', kind: 'stall' });
                break;
            }
        }
    }
    // trees
    var wantTrees = 14 + Math.floor(rnd() * 10);
    for (var tr = 0; tr < wantTrees * 6 && trees.length < wantTrees; tr++) {
        var tx = (rnd() - 0.5) * (WORLD - 14), tz = (rnd() - 0.5) * (WORLD - 14);
        var inHouse = houses.some(function (o) { return pointInRect(tx, tz, o, 2); });
        var onRoad = Math.abs(tx - roadX) < 8 || Math.abs(tz - roadZ) < 8;
        if (!inHouse && !onRoad && dist2d(tx, tz, spawn.x, spawn.z) > 9) trees.push({ x: tx, z: tz, r: 0.9 });
    }
    // paint pots: one per useful surface colour + extras near houses
    var potColors = [T.ground, T.road, T.floor, T.carpet, T.accent];
    potColors.forEach(function (c, k) {
        for (var t3 = 0; t3 < 24; t3++) {
            var px, pz;
            if (k < houses.length) { var hh = houses[k]; px = hh.door.x + (rnd() - 0.5) * 6; pz = (hh.door.z !== undefined ? hh.door.z : hh.z) + (rnd() - 0.5) * 6; }
            else { px = (rnd() - 0.5) * (WORLD - 20); pz = (rnd() - 0.5) * (WORLD - 20); }
            if (!collides(walls, trees, px, pz, 1.6)) { pots.push({ x: px, z: pz, color: c }); break; }
        }
    });
    // seeker posts: far corners, nudged to a free spot if something spawned there
    var rawPosts = [ { x: HALF - 10, z: -HALF + 10 }, { x: HALF - 10, z: HALF - 10 }, { x: -HALF + 10, z: -HALF + 10 } ];
    var posts = rawPosts.map(function (p) {
        if (!collides(walls, trees, p.x, p.z, 1)) return p;
        for (var rad = 2; rad < 16; rad += 2) {
            for (var a = 0; a < 8; a++) {
                var q = { x: p.x + Math.cos(a * Math.PI / 4) * rad, z: p.z + Math.sin(a * Math.PI / 4) * rad };
                if (!collides(walls, trees, q.x, q.z, 1)) return q;
            }
        }
        return p;
    });
    // patrol waypoints: open grid points
    var waypoints = [];
    for (var wx = -HALF + 10; wx <= HALF - 10; wx += 12) {
        for (var wz = -HALF + 10; wz <= HALF - 10; wz += 12) {
            if (!collides(walls, trees, wx, wz, 1.4)) waypoints.push([wx, wz]);
        }
    }
    return { theme: T, themeIdx: themeIdx, mapIdx: mapIdx, walls: walls, zones: zones, trees: trees,
             pots: pots, houses: houses, base: base, spawn: spawn, posts: posts, waypoints: waypoints };
}

function collides(walls, trees, x, z, r) {
    for (var i = 0; i < walls.length; i++) {
        var o = walls[i];
        var nx = clamp(x, o.x - o.w / 2, o.x + o.w / 2), nz = clamp(z, o.z - o.d / 2, o.z + o.d / 2);
        if (dist2d(x, z, nx, nz) < r) return true;
    }
    for (var j = 0; j < trees.length; j++) {
        if (dist2d(x, z, trees[j].x, trees[j].z) < r + trees[j].r) return true;
    }
    return x < -HALF + r || x > HALF - r || z < -HALF + r || z > HALF - r;
}
/* Move a circle with axis-separated collision resolution. Mutates pos {x,z}. */
function moveCircle(walls, trees, pos, dx, dz, r) {
    if (!collides(walls, trees, pos.x + dx, pos.z, r)) pos.x += dx;
    if (!collides(walls, trees, pos.x, pos.z + dz, r)) pos.z += dz;
    pos.x = clamp(pos.x, -HALF + r, HALF - r);
    pos.z = clamp(pos.z, -HALF + r, HALF - r);
}
/* Exact segment vs AABB (slab method) — sight lines must never step
   over a thin wall the way point sampling can. */
function segHitsRect(x1, z1, x2, z2, o) {
    var minX = o.x - o.w / 2, maxX = o.x + o.w / 2, minZ = o.z - o.d / 2, maxZ = o.z + o.d / 2;
    var dx = x2 - x1, dz = z2 - z1, tmin = 0, tmax = 1;
    if (Math.abs(dx) < 1e-9) { if (x1 < minX || x1 > maxX) return false; }
    else {
        var t1 = (minX - x1) / dx, t2 = (maxX - x1) / dx;
        if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return false;
    }
    if (Math.abs(dz) < 1e-9) { if (z1 < minZ || z1 > maxZ) return false; }
    else {
        var t3 = (minZ - z1) / dz, t4 = (maxZ - z1) / dz;
        if (t3 > t4) { var tu = t3; t3 = t4; t4 = tu; }
        tmin = Math.max(tmin, t3); tmax = Math.min(tmax, t4);
        if (tmin > tmax) return false;
    }
    return true;
}
/* Sight line blocked only by tall things (house walls, wardrobes, stalls). */
function losBlocked(walls, x1, z1, x2, z2) {
    for (var j = 0; j < walls.length; j++) {
        var o = walls[j];
        if (o.h >= 2 && segHitsRect(x1, z1, x2, z2, o)) return true;
    }
    return false;
}
/* Topmost zone colour at a point (zones are ordered back-to-front). */
function zoneAt(map, x, z) {
    for (var i = map.zones.length - 1; i >= 0; i--) {
        if (pointInRect(x, z, map.zones[i])) return map.zones[i];
    }
    return map.zones[0];
}
/* Are two hex colours close enough to count as camouflaged?
   (A painted body never shades exactly like textured ground, so the game
   accepts a near match — each channel within tolerance.) */
function hexRGB(h) {
    var n = parseInt(String(h).slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function colorsClose(a, b, tol) {
    if (a === b) return true;
    tol = tol || 36;
    var ca = hexRGB(a), cb = hexRGB(b);
    return Math.abs(ca[0] - cb[0]) <= tol && Math.abs(ca[1] - cb[1]) <= tol && Math.abs(ca[2] - cb[2]) <= tol;
}

var PoragLogic = { mulberry32: mulberry32, clamp: clamp, dist2d: dist2d, THEMES: THEMES,
    MAPS_PER_THEME: MAPS_PER_THEME, WORLD: WORLD, HALF: HALF, genMap: genMap,
    collides: collides, moveCircle: moveCircle, losBlocked: losBlocked, zoneAt: zoneAt,
    colorsClose: colorsClose,
    pointInRect: pointInRect, rectsOverlap: rectsOverlap };
if (typeof module !== 'undefined' && module.exports) module.exports = PoragLogic;
if (typeof window !== 'undefined') window.PoragLogic = PoragLogic;
