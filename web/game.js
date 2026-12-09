'use strict';
/* Porag Chameleon 3D v1.2 — Three.js hide-and-seek.
   8 hiders (you + 7 friends) vs 3 seekers. Minimap, free colour choice,
   near-match blending, shadows and a living village. */
var L = window.PoragLogic;
var $ = function (id) { return document.getElementById(id); };

/* ---------------- save + settings ---------------- */
var SAVE_KEY = 'porag-chameleon3d-save';
var save = { unlocked: 0, stars: {} };
try {
    var rs = localStorage.getItem(SAVE_KEY);
    if (rs) { var p = JSON.parse(rs); if (p && typeof p.unlocked === 'number') save = p; }
} catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
var settings = { shadows: true };
try {
    var st0 = localStorage.getItem('porag-chameleon3d-settings');
    if (st0) settings = JSON.parse(st0);
} catch (e) {}
function persistSettings() { try { localStorage.setItem('porag-chameleon3d-settings', JSON.stringify(settings)); } catch (e) {} }

/* ---------------- audio ---------------- */
var AC = null;
function beep(f, d, type, v, when) {
    try {
        if (!window.AudioContext) return;
        if (!AC) AC = new window.AudioContext();
        var t = AC.currentTime + (when || 0);
        var o = AC.createOscillator(), g = AC.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(v || 0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
}
var SFX = {
    paint: function () { beep(520, .09, 'sine', .14); beep(790, .12, 'sine', .11, .05); },
    spot: function () { beep(880, .16, 'square', .09); beep(880, .16, 'square', .09, .21); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { beep(f, .16, 'sine', .12, i * .11); }); },
    lose: function () { [400, 320, 240, 160].forEach(function (f, i) { beep(f, .18, 'sawtooth', .07, i * .12); }); },
    tick: function () { beep(1250, .04, 'sine', .045); }
};

/* ---------------- three setup ---------------- */
var renderer, scene, camera, clock;
try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
    $('err').style.display = 'block';
    $('err').textContent = 'WebGL is not available on this device, so the 3D game cannot start.';
    throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('gl').appendChild(renderer.domElement);
scene = new THREE.Scene();
camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 500);
clock = new THREE.Clock();
var hemi = new THREE.HemisphereLight(0xcfe8ff, 0x51683c, 0.95);
scene.add(hemi);
var sun = new THREE.DirectionalLight(0xfff2d8, 0.85);
sun.castShadow = settings.shadows;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -52; sun.shadow.camera.right = 52;
sun.shadow.camera.top = 52; sun.shadow.camera.bottom = -52;
sun.shadow.camera.near = 20; sun.shadow.camera.far = 190;
sun.shadow.bias = -0.0009;
scene.add(sun); scene.add(sun.target);
window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- procedural textures (512px, tinted by material colour) ---------------- */
function makeTex(kind) {
    var S = 512;
    var c = document.createElement('canvas'); c.width = c.height = S;
    var g = c.getContext('2d');
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, S, S);
    var i, x, y;
    function speckle(n, alpha, dark, sz) {
        for (i = 0; i < n; i++) {
            g.fillStyle = dark ? 'rgba(0,0,0,' + alpha + ')' : 'rgba(255,255,255,' + alpha + ')';
            g.fillRect(Math.random() * S, Math.random() * S, sz || 3, sz || 3);
        }
    }
    function softBlotches(n, alpha) {
        for (i = 0; i < n; i++) {
            g.fillStyle = 'rgba(0,0,0,' + alpha + ')';
            g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, 20 + Math.random() * 60, 14 + Math.random() * 40, Math.random() * 3, 0, 7); g.fill();
        }
    }
    if (kind === 'grass') {
        softBlotches(10, .05);
        speckle(1600, .15, true); speckle(900, .11, false);
        g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2;
        for (i = 0; i < 620; i++) { x = Math.random() * S; y = Math.random() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 5, y - 7 - Math.random() * 7); g.stroke(); }
        g.strokeStyle = 'rgba(255,255,255,.13)';
        for (i = 0; i < 260; i++) { x = Math.random() * S; y = Math.random() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 4, y - 5 - Math.random() * 5); g.stroke(); }
    } else if (kind === 'sand') {
        softBlotches(8, .05); speckle(2600, .10, true); speckle(1200, .13, false);
        speckle(60, .5, false, 5);
    } else if (kind === 'pave') {
        speckle(900, .08, true);
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4;
        for (i = 0; i <= 4; i++) {
            g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, S); g.stroke();
            g.beginPath(); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke();
        }
    } else if (kind === 'road') {
        speckle(2400, .13, true, 2.5); speckle(700, .07, false, 2.5);
        g.fillStyle = 'rgba(255,255,255,.5)';
        for (i = 0; i < 4; i++) g.fillRect(i * 128 + 22, S / 2 - 5, 84, 10);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, S, 14); g.fillRect(0, S - 14, S, 14);
    } else if (kind === 'wood') {
        for (i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#c2c2c2' : '#d3d3d3'; g.fillRect(0, i * 86, S, 86); }
        g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 3.5;
        for (i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(0, i * 86); g.lineTo(S, i * 86); g.stroke(); }
        g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 1.4;
        for (i = 0; i < 90; i++) { y = Math.random() * S; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(140, y + 4, 340, y - 4, S, y); g.stroke(); }
        for (i = 0; i < 7; i++) { x = Math.random() * S; y = Math.random() * S; g.beginPath(); g.ellipse(x, y, 7, 4.5, 0, 0, 7); g.stroke(); }
    } else if (kind === 'wall') {
        softBlotches(9, .045); speckle(1100, .07, true); speckle(700, .08, false);
        g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, S - 52, S, 52);
    } else if (kind === 'brick') {
        g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, S, S);
        g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 4;
        for (i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(S, i * 64); g.stroke(); }
        for (var r = 0; r < 8; r++) for (var b = 0; b < 4; b++) { x = (b * 128 + (r % 2) * 64) % S; g.beginPath(); g.moveTo(x, r * 64); g.lineTo(x, r * 64 + 64); g.stroke(); }
        speckle(500, .08, true);
    } else if (kind === 'roof') {
        for (var ry = 0; ry < 10; ry++) { g.fillStyle = ry % 2 ? '#bababa' : '#d5d5d5'; g.fillRect(0, ry * 52, S, 52); }
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
        for (var ry2 = 0; ry2 <= 10; ry2++) { g.beginPath(); g.moveTo(0, ry2 * 52); g.lineTo(S, ry2 * 52); g.stroke(); }
        for (var rx2 = 0; rx2 < 10; rx2++) for (var ry3 = 0; ry3 < 10; ry3++) { x = ((rx2 * 104 + (ry3 % 2) * 52) % S); g.beginPath(); g.moveTo(x, ry3 * 52); g.lineTo(x, ry3 * 52 + 52); g.stroke(); }
    } else if (kind === 'flat') { softBlotches(6, .04); speckle(1200, .09, true); speckle(500, .07, false); }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}
var TEX = {};
['grass', 'sand', 'pave', 'wood', 'wall', 'brick', 'roof', 'flat', 'road'].forEach(function (k) { TEX[k] = makeTex(k); });
function skyTexture(top, horizon) {
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top); gr.addColorStop(0.62, horizon); gr.addColorStop(1, horizon);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(c);
}
var SKY_DAY = skyTexture('#5EA9E6', '#D8F0FC');
var SKY_NIGHT = skyTexture('#131E2C', '#41546B');
var matCache = {};
function mat(texKind, color, rx, ry) {
    var key = texKind + '|' + color + '|' + rx + '|' + ry;
    if (matCache[key]) return matCache[key];
    var t = TEX[texKind].clone();
    t.needsUpdate = true; t.repeat.set(rx || 1, ry || 1);
    var m = new THREE.MeshLambertMaterial({ map: t, color: new THREE.Color(color) });
    matCache[key] = m; return m;
}
function solidMat(color) {
    var key = 'solid|' + color;
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color) });
    matCache[key] = m; return m;
}
var BOX = new THREE.BoxGeometry(1, 1, 1);
var PLANE = new THREE.PlaneGeometry(1, 1);
function box(w, h, d, material, x, y, z) {
    var m = new THREE.Mesh(BOX, material);
    m.scale.set(w, h, d); m.position.set(x, y, z);
    return m;
}
function groundPlane(w, d, material, x, y, z) {
    var m = new THREE.Mesh(PLANE, material);
    m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.set(x, y, z);
    m.userData.ground = true;
    return m;
}
function applyShadows(root, groundOnly) {
    root.traverse(function (o) {
        if (o.isMesh || o.isInstancedMesh) {
            if (o.userData.ground) { o.receiveShadow = true; o.castShadow = false; }
            else if (o.userData.noShadow) { o.castShadow = false; }
            else { o.castShadow = true; o.receiveShadow = false; }
        }
    });
}

/* ---------------- sky & clouds ---------------- */
var skyMesh = new THREE.Mesh(new THREE.SphereGeometry(380, 18, 12),
    new THREE.MeshBasicMaterial({ map: SKY_DAY, side: THREE.BackSide, fog: false, depthWrite: false }));
scene.add(skyMesh);
var clouds = [];
(function makeClouds() {
    var cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    for (var i = 0; i < 7; i++) {
        var g = new THREE.Group();
        var n = 3 + Math.floor(Math.random() * 2);
        for (var j = 0; j < n; j++) {
            var s = new THREE.Mesh(new THREE.SphereGeometry(4 + Math.random() * 5, 8, 6), cm);
            s.scale.y = 0.38;
            s.position.set(j * 6 - n * 3 + Math.random() * 2, Math.random() * 1.4, Math.random() * 4 - 2);
            g.add(s);
        }
        g.position.set(Math.random() * 320 - 160, 50 + Math.random() * 16, Math.random() * 320 - 160);
        g.userData.vx = 0.7 + Math.random() * 0.7;
        scene.add(g); clouds.push(g);
    }
})();

/* ---------------- world building ---------------- */
var worldGroup = null, roofFades = [], potTops = [], doorPivots = [], paintables = [];
function buildWorld(map) {
    if (worldGroup) { scene.remove(worldGroup); }
    worldGroup = new THREE.Group(); roofFades = []; potTops = []; doorPivots = []; paintables = [];
    var T = map.theme, night = map.themeIdx === 4;
    skyMesh.material.map = night ? SKY_NIGHT : SKY_DAY;
    skyMesh.material.needsUpdate = true;
    clouds.forEach(function (cl) { cl.children.forEach(function (s) { s.material.opacity = night ? 0.22 : 0.85; }); });
    scene.fog = new THREE.Fog(night ? 0x41546B : 0xD8F0FC, 80, 230);
    hemi.intensity = night ? 0.62 : 0.95;
    sun.intensity = night ? 0.45 : 0.85;
    map.zones.forEach(function (z, i) {
        var rep = Math.max(1, Math.round(Math.max(z.w, z.d) / 9));
        var tex = z.name === 'Road' ? 'road' : z.tex;
        var gp = groundPlane(z.w, z.d, mat(tex, z.color, rep, rep), z.x, 0.01 + i * 0.004, z.z);
        gp.userData.paint = { color: z.color, tex: z.tex, name: z.name };
        paintables.push(gp);
        worldGroup.add(gp);
    });
    // base: flat yellow border under the pad + flag
    var b = map.base;
    var bp = groundPlane(b.w + 1.6, b.d + 1.6, solidMat('#F4D03F'), b.x, 0.012, b.z);
    bp.userData.paint = { color: '#F4D03F', tex: 'flat', name: 'Base' };
    paintables.push(bp);
    worldGroup.add(bp);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 6), solidMat('#ECF0F1'));
    pole.position.set(b.x, 2.7, b.z); worldGroup.add(pole);
    var flagShape = new THREE.Shape(); flagShape.moveTo(0, 0); flagShape.lineTo(2.4, -0.65); flagShape.lineTo(0, -1.3); flagShape.lineTo(0, 0);
    var flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshBasicMaterial({ color: 0x27ae60, side: THREE.DoubleSide }));
    flag.position.set(b.x + 0.1, 5.3, b.z); flag.userData.noShadow = true; worldGroup.add(flag);
    // walls & furniture
    map.walls.forEach(function (o) {
        var texKind = o.kind === 'wall' ? 'wall' : 'wood';
        var wm = box(o.w, o.h, o.d, mat(texKind, o.color, Math.max(1, Math.round(o.w / 5)), 1), o.x, o.h / 2, o.z);
        wm.userData.paint = { color: o.color, tex: texKind, name: o.kind === 'wall' ? 'Wall' : 'Wood' };
        paintables.push(wm);
        worldGroup.add(wm);
        if (o.kind === 'table' || o.kind === 'bed') {
            worldGroup.add(box(o.w * 0.94, 0.18, o.d * 0.94, solidMat(o.kind === 'bed' ? '#F5F0E6' : '#8A6B42'), o.x, o.h + 0.09, o.z));
        }
        if (o.kind === 'stall') {
            var awn = box(o.w + 1.4, 0.16, o.d + 1.6, mat('flat', o.color, 2, 1), o.x, o.h + 0.75, o.z);
            awn.rotation.x = -0.28; worldGroup.add(awn);
        }
    });
    // houses: roofs (fade indoors), windows, hinged doors, fences
    var winMat = night ? new THREE.MeshBasicMaterial({ color: 0xFFE9A8 }) : solidMat('#CFE8EF');
    var winFrame = solidMat('#5D4037'), doorMat = solidMat('#4A3220'), fenceMat = mat('wood', '#8A6B42', 3, 1);
    map.houses.forEach(function (h) {
        var g = new THREE.Group();
        var slabMat = mat('roof', h.roof, 3, 3).clone();
        var slab = box(h.w + 1.6, 0.42, h.d + 1.6, slabMat, 0, 3.65, 0);
        slab.userData.paint = { color: h.roof, tex: 'roof', name: 'Roof' };
        paintables.push(slab);
        g.add(slab);
        var coneMat = mat('roof', h.roof, 3, 2).clone();
        var cone = new THREE.Mesh(new THREE.ConeGeometry(1, 2.8, 4), coneMat);
        cone.scale.set(h.w * 0.74, 1, h.d * 0.74); cone.rotation.y = Math.PI / 4; cone.position.y = 5.25;
        cone.userData.paint = { color: h.roof, tex: 'roof', name: 'Roof' };
        paintables.push(cone);
        g.add(cone);
        var chimMat = mat('brick', '#9A5A48', 1, 1).clone();
        g.add(box(1.1, 1.6, 1.1, chimMat, h.w * 0.28, 5.4, 0));
        g.position.set(h.x, 0, h.z);
        worldGroup.add(g);
        roofFades.push({ mats: [slabMat, coneMat, chimMat], house: h, cur: 1 });
        var sides = [0, 1, 2, 3].filter(function (s) { return s !== h.doorSide; });
        sides.forEach(function (s) {
            for (var k = -1; k <= 1; k += 2) {
                var off = k * (s < 2 ? h.w : h.d) * 0.26;
                var wx = s === 0 ? h.x + off : s === 1 ? h.x + off : s === 2 ? h.x - h.w / 2 - 0.06 : h.x + h.w / 2 + 0.06;
                var wz = s === 0 ? h.z - h.d / 2 - 0.06 : s === 1 ? h.z + h.d / 2 + 0.06 : h.z + off;
                var wg = new THREE.Group();
                wg.add(box(1.7, 1.5, 0.1, winFrame, 0, 0, 0));
                wg.add(box(1.4, 1.2, 0.12, winMat, 0, 0, 0));
                wg.position.set(wx, 1.9, wz);
                if (s >= 2) wg.rotation.y = Math.PI / 2;
                worldGroup.add(wg);
            }
        });
        if (h.door) {
            var pivot = new THREE.Group();
            var alongX = h.doorSide < 2;
            pivot.position.set(alongX ? h.door.x - 1.5 : h.door.x, 0, alongX ? h.door.z : h.door.z - 1.5);
            var panel = box(3.0, 3.1, 0.14, doorMat, 1.5, 1.55, 0);
            if (!alongX) { panel.position.set(0, 1.55, 1.5); panel.rotation.y = Math.PI / 2; }
            pivot.add(panel);
            var knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), solidMat('#F4D03F'));
            knob.position.set(alongX ? 2.7 : 0, 1.5, alongX ? 0.16 : 2.7);
            pivot.add(knob);
            worldGroup.add(pivot);
            doorPivots.push({ pivot: pivot, x: h.door.x, z: h.door.z, ang: 0 });
            // garden fence along the door side, with a gap at the door
            if (Math.random() < 0.6) {
                var off2 = 2.6, gapHalf = 2.3;
                var segs = [];
                if (alongX) {
                    var fz = h.z + (h.doorSide === 0 ? -1 : 1) * (h.d / 2 + off2);
                    segs.push([h.x - h.w / 2 - 1.5, h.door.x - gapHalf, fz, true]);
                    segs.push([h.door.x + gapHalf, h.x + h.w / 2 + 1.5, fz, true]);
                } else {
                    var fx = h.x + (h.doorSide === 2 ? -1 : 1) * (h.w / 2 + off2);
                    segs.push([h.z - h.d / 2 - 1.5, h.door.z - gapHalf, fx, false]);
                    segs.push([h.door.z + gapHalf, h.z + h.d / 2 + 1.5, fx, false]);
                }
                segs.forEach(function (sg) {
                    var len = sg[1] - sg[0];
                    if (len < 1.2) return;
                    var mid = (sg[0] + sg[1]) / 2;
                    var cxp = sg[3] ? mid : sg[2], czp = sg[3] ? sg[2] : mid;
                    var fw = sg[3] ? len : 0.22, fd = sg[3] ? 0.22 : len;
                    worldGroup.add(box(fw, 1.05, fd, fenceMat, cxp, 0.55, czp));
                    worldGroup.add(box(0.24, 1.2, 0.24, fenceMat, sg[3] ? sg[0] : sg[2], 0.6, sg[3] ? sg[2] : sg[0]));
                    worldGroup.add(box(0.24, 1.2, 0.24, fenceMat, sg[3] ? sg[1] : sg[2], 0.6, sg[3] ? sg[2] : sg[1]));
                    map.walls.push({ x: cxp, z: czp, w: fw, d: fd, h: 1.05, color: '#8A6B42', tex: 'wood', kind: 'fence' });
                });
            }
        }
    });
    // trees
    var trunkM = solidMat('#6E4A2A'), leafA = solidMat('#3E7A2E'), leafB = solidMat('#4C8C3A');
    map.trees.forEach(function (tr, i) {
        var g = new THREE.Group();
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.4, 6), trunkM);
        trunk.position.y = 1.2;
        trunk.userData.paint = { color: '#6E4A2A', tex: 'wood', name: 'Tree trunk' };
        paintables.push(trunk);
        g.add(trunk);
        var s1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 0), i % 2 ? leafA : leafB);
        s1.position.y = 4.1;
        s1.userData.paint = { color: '#3E7A2E', tex: 'grass', name: 'Leaves' };
        paintables.push(s1);
        g.add(s1);
        var s2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), i % 2 ? leafB : leafA);
        s2.position.set(0.9, 5.2, 0.4);
        s2.userData.paint = { color: '#4C8C3A', tex: 'grass', name: 'Leaves' };
        paintables.push(s2);
        g.add(s2);
        g.position.set(tr.x, 0, tr.z);
        worldGroup.add(g);
    });
    // bushes (visual + collider via map.trees)
    var bushM = solidMat('#356B26');
    for (var bi = 0; bi < 22; bi++) {
        var bx = (Math.random() - 0.5) * (L.WORLD - 16), bz = (Math.random() - 0.5) * (L.WORLD - 16);
        if (L.collides(map.walls, map.trees, bx, bz, 1.6)) continue;
        if (map.houses.some(function (hh) { return L.pointInRect(bx, bz, hh, 1); })) continue;
        map.trees.push({ x: bx, z: bz, r: 0.85 });
        var bm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 + Math.random() * 0.4, 0), bushM);
        bm.position.set(bx, 0.75, bz); bm.scale.y = 0.8;
        bm.userData.paint = { color: '#356B26', tex: 'grass', name: 'Bush' };
        paintables.push(bm);
        worldGroup.add(bm);
    }
    // grass tufts + flowers (instanced, ground zones only)
    var dummy = new THREE.Object3D();
    var tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.55, 1.15, 5), mat('flat', T.ground === '#55606E' ? '#6B7A68' : '#4E8C3A', 1, 1), 200);
    var placedT = 0, guard = 0;
    while (placedT < 200 && guard++ < 900) {
        var tx = (Math.random() - 0.5) * (L.WORLD - 8), tz = (Math.random() - 0.5) * (L.WORLD - 8);
        if (L.zoneAt(map, tx, tz).name !== 'Ground') continue;
        dummy.position.set(tx, 0.55, tz);
        dummy.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * 3.14, (Math.random() - 0.5) * 0.25);
        var sc = 0.8 + Math.random() * 0.9; dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        tuft.setMatrixAt(placedT++, dummy.matrix);
    }
    tuft.count = placedT; tuft.userData.noShadow = true;
    worldGroup.add(tuft);
    var flower = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 6, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }), 90);
    var fcols = [new THREE.Color('#FFFFFF'), new THREE.Color('#FFD93B'), new THREE.Color('#FF7BAC'), new THREE.Color('#FF5252'), new THREE.Color('#B388FF')];
    var placedF = 0; guard = 0;
    while (placedF < 90 && guard++ < 700) {
        var fx2 = (Math.random() - 0.5) * (L.WORLD - 8), fz2 = (Math.random() - 0.5) * (L.WORLD - 8);
        if (L.zoneAt(map, fx2, fz2).name !== 'Ground') continue;
        dummy.position.set(fx2, 0.34, fz2);
        dummy.rotation.set(0, 0, 0);
        var sc2 = 0.8 + Math.random() * 0.7; dummy.scale.set(sc2, sc2, sc2);
        dummy.updateMatrix();
        flower.setMatrixAt(placedF, dummy.matrix);
        flower.setColorAt(placedF, fcols[placedF % fcols.length]);
        placedF++;
    }
    flower.count = placedF; flower.userData.noShadow = true;
    if (flower.instanceColor) flower.instanceColor.needsUpdate = true;
    worldGroup.add(flower);
    // lamp posts on the night map
    if (night) {
        var lampM = solidMat('#22282E'), lampHead = new THREE.MeshBasicMaterial({ color: 0xFFD98A });
        var roadX = map.zones[1].x, roadZ = map.zones[2].z;
        [[8, 8], [-8, 8], [8, -8], [-8, -8]].forEach(function (o) {
            var lx = roadX + o[0], lz = roadZ + o[1];
            if (L.collides(map.walls, map.trees, lx, lz, 1)) return;
            var lp = new THREE.Group();
            var lpole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.4, 6), lampM);
            lpole.position.y = 2.2; lp.add(lpole);
            var lhead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), lampHead);
            lhead.position.y = 4.5; lhead.userData.noShadow = true; lp.add(lhead);
            var light = new THREE.PointLight(0xffc37a, 1.0, 30, 1.7);
            light.position.y = 4.4; lp.add(light);
            lp.position.set(lx, 0, lz);
            worldGroup.add(lp);
        });
    }
    // paint pots
    map.pots.forEach(function (p) {
        var g = new THREE.Group();
        var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.15, 10), solidMat('#34495E'));
        barrel.position.y = 0.58; g.add(barrel);
        var disc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12), solidMat(p.color));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 1.17; g.add(disc);
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color) }));
        dot.position.y = 2.3; dot.userData.noShadow = true; g.add(dot);
        potTops.push(dot);
        g.position.set(p.x, 0, p.z);
        worldGroup.add(g);
    });
    // perimeter hedge
    var hedgeM = mat('grass', '#3E6B2A', 30, 1);
    [[0, -L.HALF - 1, L.WORLD + 4, 2], [0, L.HALF + 1, L.WORLD + 4, 2], [-L.HALF - 1, 0, 2, L.WORLD + 4], [L.HALF + 1, 0, 2, L.WORLD + 4]].forEach(function (e) {
        var hm = box(e[2], 2.4, e[3], hedgeM, e[0], 1.2, e[1]);
        hm.userData.paint = { color: '#3E6B2A', tex: 'grass', name: 'Hedge' };
        paintables.push(hm);
        worldGroup.add(hm);
    });
    applyShadows(worldGroup);
    scene.add(worldGroup);
}

/* ---------------- characters (humanoid, animated limbs, textured clothes) ---------------- */
var LEG_GEO = new THREE.CylinderGeometry(0.15, 0.12, 0.95, 7);
var ARM_GEO = new THREE.CylinderGeometry(0.105, 0.09, 0.88, 7);
var TORSO_GEO = new THREE.CylinderGeometry(0.335, 0.27, 1.06, 10);
var HEAD_GEO = new THREE.SphereGeometry(0.34, 12, 10);
function limb(geo, material, px, py, pz) {
    var pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    var m = new THREE.Mesh(geo, material);
    m.position.y = -geo.parameters.height / 2 + 0.04;
    pivot.add(m);
    return pivot;
}
function setBodySurface(grp, color, texKind) {
    var m = grp.userData.bodyMat;
    var t = TEX[texKind || 'flat'].clone();
    t.needsUpdate = true; t.repeat.set(1.3, 1.3);
    m.map = t; m.color.set(color); m.needsUpdate = true;
}
/* One plain figure, ONE colour over the whole body — no cap, no clothes.
   Painting repaints everything: head, arms, legs, hands. */
var WHITE = '#F2F2F2';
function makePerson(bodyColor) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(bodyColor) });
    var lLeg = limb(LEG_GEO, bodyMat, -0.19, 0.98, 0), rLeg = limb(LEG_GEO, bodyMat, 0.19, 0.98, 0);
    [lLeg, rLeg].forEach(function (leg) { leg.add(box(0.27, 0.13, 0.46, bodyMat, 0, -0.93, 0.07)); });
    g.add(lLeg); g.add(rLeg);
    var torso = new THREE.Mesh(TORSO_GEO, bodyMat); torso.position.y = 1.5; g.add(torso);
    var shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.335, 10, 8), bodyMat);
    shoulders.scale.set(1.12, 0.55, 0.8); shoulders.position.y = 2.0; g.add(shoulders);
    var lArm = limb(ARM_GEO, bodyMat, -0.47, 1.94, 0), rArm = limb(ARM_GEO, bodyMat, 0.47, 1.94, 0);
    [lArm, rArm].forEach(function (arm) { var hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 6), bodyMat); hand.position.y = -0.88; arm.add(hand); });
    g.add(lArm); g.add(rArm);
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.2, 7), bodyMat); neck.position.y = 2.12; g.add(neck);
    var head = new THREE.Mesh(HEAD_GEO, bodyMat); head.position.y = 2.44; g.add(head);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), bodyMat);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.42, 0.38); g.add(nose);
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; shadow.userData.noShadow = true; g.add(shadow);
    g.userData.bodyMat = bodyMat;
    g.userData.limbs = { lLeg: lLeg, rLeg: rLeg, lArm: lArm, rArm: rArm };
    g.userData.walk = 0;
    applyShadows(g);
    return g;
}
/* floating marker visible THROUGH walls, so nobody is ever lost */
function addMarker(grp, color) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 7),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color), depthTest: false, transparent: true, opacity: 0.92 }));
    m.position.y = 3.35; m.renderOrder = 999; m.userData.noShadow = true;
    grp.add(m);
    return m;
}
/* big floating name label, visible THROUGH walls — you see everyone LIVE */
function addLabel(grp, text, bg) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = bg;
    g.beginPath();
    if (g.roundRect) g.roundRect(28, 6, 200, 52, 14); else g.rect(28, 6, 200, 52);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    var tex = new THREE.CanvasTexture(c);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(5.2, 1.3, 1);
    sp.position.y = 4.15;
    sp.renderOrder = 1000;
    grp.add(sp);
    return sp;
}
function animatePerson(grp, moving, dt, speed) {
    var u = grp.userData, lm = u.limbs;
    if (moving) u.walk += dt * (4 + (speed || 5) * 1.15);
    var s = moving ? Math.sin(u.walk) * 0.55 : 0;
    var ease = moving ? 1 : 0.25;
    lm.lLeg.rotation.x += (s - lm.lLeg.rotation.x) * ease;
    lm.rLeg.rotation.x += (-s - lm.rLeg.rotation.x) * ease;
    lm.lArm.rotation.x += (-s * 0.8 - lm.lArm.rotation.x) * ease;
    lm.rArm.rotation.x += (s * 0.8 - lm.rArm.rotation.x) * ease;
}
function makeSeeker(idx) {
    var g = makePerson('#C62828');
    setBodySurface(g, '#C62828', 'flat');
    var coneMat = new THREE.MeshBasicMaterial({ color: 0xFFEC9E, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    var cone = new THREE.Mesh(new THREE.ConeGeometry(6.8, 17, 18, 1, true), coneMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 2.1, 8.5);
    cone.userData.noShadow = true;
    g.add(cone);
    g.userData.cone = cone;
    g.userData.limbs.rArm.add(box(0.15, 0.15, 0.5, solidMat('#F4D03F'), 0, -0.85, 0.25));
    addMarker(g, '#FF1744');
    addLabel(g, 'SEEKER ' + (idx + 1), '#C62828');
    return g;
}
function makeHider(i) {
    var g = makePerson(WHITE);
    setBodySurface(g, WHITE, 'flat');
    addMarker(g, '#2ECC71');
    addLabel(g, 'HIDER ' + (i + 1), '#1E8449');
    return g;
}
function paintHider(h) {
    var z = L.zoneAt(map, h.spot.x, h.spot.z);
    h.color = z.color;
    setBodySurface(h.grp, z.color, z.tex);
}

/* ---------------- game state ---------------- */
var screen = 'title';
var map = null, mapGi = 0;
var phase = 'hide', phaseT = 0, paused = false;
var camoTime = 0, seekElapsed = 0, wasChased = false, lastTick = -1;
var playerMeter = 0, hidersAlive = 7;
var player = null, playerPos = { x: 0, z: 0 }, playerFace = 0, playerMoving = false, playerColor = '#888888';
var playerChar = { isPlayer: true, pos: playerPos, moving: false, blended: false, safe: false, caught: false };
var seekers = [], hiders = [];
var events = [];
function logEvent(txt) { events.unshift(txt); if (events.length > 6) events.pop(); }
var HIDE_TIME = 20, SEEK_TIME = 90;
var camYaw = 2.4, camPitch = 0.42;

function startMap(gi) {
    mapGi = gi;
    var ti = Math.floor(gi / L.MAPS_PER_THEME), mi = gi % L.MAPS_PER_THEME;
    map = L.genMap(ti, mi);
    buildWorld(map);
    if (player) scene.remove(player);
    hiders.forEach(function (h) { scene.remove(h.grp); });
    seekers.forEach(function (s) { scene.remove(s.grp); });
    playerColor = WHITE;
    player = makePerson(WHITE);
    setBodySurface(player, WHITE, 'flat');
    playerPos = { x: map.spawn.x, z: map.spawn.z };
    playerChar.pos = playerPos; playerChar.caught = false; playerChar.safe = false;
    playerFace = Math.atan2(0 - playerPos.x, 0 - playerPos.z);
    playerMoving = false;
    player.position.set(playerPos.x, 0, playerPos.z);
    player.rotation.y = playerFace;
    scene.add(player);
    hiders = [];
    var hideZones = map.zones.filter(function (z) { return z.name !== 'Ground' && z.name !== 'Base'; });
    for (var i = 0; i < 7; i++) {
        var grp = makeHider(i);
        var wp = map.waypoints[Math.floor(Math.random() * map.waypoints.length)];
        var zn = hideZones[Math.floor(Math.random() * hideZones.length)];
        var spot = { x: zn.x + (Math.random() - 0.5) * Math.max(2, zn.w - 3), z: zn.z + (Math.random() - 0.5) * Math.max(2, zn.d - 3) };
        if (L.collides(map.walls, map.trees, spot.x, spot.z, 0.8)) spot = { x: zn.x, z: zn.z };
        grp.position.set(wp[0], 0, wp[1]);
        scene.add(grp);
        hiders.push({ grp: grp, pos: { x: wp[0], z: wp[1] }, face: Math.random() * 6.28, color: WHITE, idx: i + 1,
                      state: 'goto', spot: spot, moving: false, safe: false, caught: false, isPlayer: false, blended: false });
    }
    hidersAlive = 7;
    seekers = [];
    for (var s = 0; s < 3; s++) {
        var sgrp = makeSeeker(s);
        var post = map.posts[s];
        sgrp.position.set(post.x, 0, post.z);
        scene.add(sgrp);
        seekers.push({ grp: sgrp, pos: { x: post.x, z: post.z }, face: Math.PI * 0.75, target: null, meter: 0, idx: s + 1,
                       pauseT: 0, state: 'patrol', chaseT: 0, lostT: 0, coolT: 0, wp: null,
                       speed: 4.5 + gi * 0.02, scanDir: 1, moving: false });
    }
    events = [];
    phase = 'hide'; phaseT = HIDE_TIME; playerMeter = 0; camoTime = 0; seekElapsed = 0;
    wasChased = false; paused = false; lastTick = -1;
    camYaw = playerFace + Math.PI;
    screen = 'game';
    showScreen(null);
    $('hud').classList.remove('hidden');
    $('stick').style.display = 'block';
    $('btn-paint').style.display = 'block';
    $('btn-color').style.display = 'block';
    $('minimap').style.display = 'block';
    $('hint').classList.remove('hidden');
    $('hud-map').textContent = map.theme.name + ' · Map ' + (mi + 1);
    $('hud-hiders').textContent = 'Hiders: 8';
    buildMatchColors();
    banner('HIDE! ' + HIDE_TIME + 's — 8 hiders vs 3 seekers', 1700);
    updateSwatch();
}
function playerZone() { return L.zoneAt(map, playerPos.x, playerPos.z); }
function playerBlended() { return L.colorsClose(playerColor, playerZone().color); }
function inBase(x, z) { return L.pointInRect(x, z, map.base); }

function applyPlayerColor(color, texKind) {
    playerColor = color;
    setBodySurface(player, color, texKind || 'flat');
    updateSwatch();
}
function doPaint() {
    if (screen !== 'game' || paused || phase === 'won' || phase === 'lost') return;
    var pot = null;
    for (var i = 0; i < map.pots.length; i++) {
        if (L.dist2d(playerPos.x, playerPos.z, map.pots[i].x, map.pots[i].z) < 3.4) { pot = map.pots[i]; break; }
    }
    if (pot) { if (pot.color !== playerColor) { applyPlayerColor(pot.color, 'flat'); SFX.paint(); } return; }
    var z = playerZone();
    if (z.color !== playerColor) { applyPlayerColor(z.color, z.tex); SFX.paint(); }
}
function updateSwatch() { $('swatch').style.background = playerColor; }

function winMap(escaped) {
    phase = 'won';
    var frac = seekElapsed > 0 ? camoTime / seekElapsed : 0;
    var stars = 1 + (!wasChased ? 1 : 0) + ((frac >= 0.55 || escaped) ? 1 : 0);
    if (stars > (save.stars[mapGi] || 0)) save.stars[mapGi] = stars;
    if (mapGi + 1 > save.unlocked) save.unlocked = Math.min(49, mapGi + 1);
    persist();
    SFX.win();
    showOverlay('YOU SURVIVED!', escaped ? 'You escaped to the BASE. Bold!' : 'Time up — the seekers never caught you. ' + hidersAlive + ' of your 7 friends also made it.', stars, true);
}
function loseMap() {
    if (phase !== 'seek') return;
    phase = 'lost';
    SFX.lose();
    showOverlay('CAUGHT!', 'The seeker got you. Match your colour to the ground and stay still.', 0, false);
}
function catchHider(h, sk) {
    h.caught = true; h.state = 'caught';
    scene.remove(h.grp);
    hidersAlive--;
    $('hud-hiders').textContent = 'Hiders: ' + (hidersAlive + 1);
    logEvent('Seeker ' + (sk ? sk.idx : '?') + ' caught Hider ' + h.idx);
    banner('Hider ' + h.idx + ' was caught! ' + (hidersAlive + 1) + ' hiders left', 1300);
}

/* ---------------- UI ---------------- */
function showScreen(name) {
    $('scr-title').classList.toggle('hidden', name !== 'title');
    $('scr-maps').classList.toggle('hidden', name !== 'maps');
    if (name) {
        $('hud').classList.add('hidden');
        $('stick').style.display = 'none';
        $('btn-paint').style.display = 'none';
        $('btn-color').style.display = 'none';
        $('minimap').style.display = 'none';
        $('color-panel').classList.add('hidden');
        $('tap-copy').classList.add('hidden');
        $('bigmap').classList.add('hidden');
        bigMapOpen = false;
        $('hint').classList.add('hidden');
        $('overlay').classList.add('hidden');
        screen = name;
    }
}
function banner(txt, ms) {
    var b = $('banner'); b.textContent = txt; b.style.opacity = '1';
    clearTimeout(banner._t);
    banner._t = setTimeout(function () { b.style.opacity = '0'; }, ms || 1400);
}
function showOverlay(title, sub, stars, won) {
    $('ov-title').textContent = title;
    $('ov-sub').textContent = sub || '';
    $('ov-stars').textContent = stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
    $('btn-resume').classList.toggle('hidden', !(paused && phase !== 'won' && phase !== 'lost'));
    $('btn-next').classList.toggle('hidden', !(won && mapGi < 49));
    $('overlay').classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }
function buildMapGrid() {
    var grid = $('maps-grid'); grid.innerHTML = '';
    L.THEMES.forEach(function (T, ti) {
        var h = document.createElement('div');
        h.className = 'theme-name'; h.textContent = T.name;
        grid.appendChild(h);
        for (var mi = 0; mi < L.MAPS_PER_THEME; mi++) {
            (function (gi) {
                var btn = document.createElement('button');
                var locked = gi > save.unlocked;
                btn.className = 'tile' + (locked ? ' locked' : '');
                btn.style.background = locked ? '' : T.ground;
                var st = save.stars[gi] || 0;
                btn.innerHTML = locked ? 'LOCKED<small>win earlier maps</small><span class="stars"></span>'
                                       : 'Map ' + (gi + 1) + '<small>' + T.name + '</small><span class="stars">' + '★'.repeat(st) + '☆'.repeat(3 - st) + '</span>';
                if (!locked) btn.addEventListener('click', function () { startMap(gi); });
                grid.appendChild(btn);
            })(ti * L.MAPS_PER_THEME + mi);
        }
    });
}
/* colour panel */
var PRESET_COLORS = ['#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5', '#2196F3', '#03A9F4', '#00BCD4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722', '#795548', '#607D8B', '#FFFFFF', '#212121'];
var pendingColor = null;
function chipRow(el, colors, onPick) {
    el.innerHTML = '';
    colors.forEach(function (c) {
        var d = document.createElement('button');
        d.className = 'chip'; d.style.background = c; d.title = c;
        d.addEventListener('click', function () {
            pendingColor = c;
            $('custom-color').value = c;
            el.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('sel'); });
            d.classList.add('sel');
            if (onPick) onPick(c);
        });
        el.appendChild(d);
    });
}
function buildMatchColors() {
    if (!map) return;
    var seen = {}, colors = [];
    map.zones.forEach(function (z) { if (!seen[z.color]) { seen[z.color] = 1; colors.push(z.color); } });
    map.pots.forEach(function (p) { if (!seen[p.color]) { seen[p.color] = 1; colors.push(p.color); } });
    chipRow($('match-colors'), colors, null);
}
chipRow($('preset-colors'), PRESET_COLORS, null);
$('custom-color').addEventListener('input', function () { pendingColor = this.value; });
$('btn-color').addEventListener('click', function () {
    if (screen !== 'game') return;
    pendingColor = playerColor;
    $('custom-color').value = playerColor;
    $('color-panel').classList.remove('hidden');
});
$('btn-close-color').addEventListener('click', function () { $('color-panel').classList.add('hidden'); });
$('btn-apply-color').addEventListener('click', function () {
    if (!pendingColor || !map) return;
    var tex = 'flat';
    map.zones.forEach(function (z) { if (z.color === pendingColor) tex = z.tex; });
    if (pendingColor !== playerColor) { applyPlayerColor(pendingColor, tex); SFX.paint(); }
    $('color-panel').classList.add('hidden');
});
$('btn-shadows').textContent = settings.shadows ? 'SHADOWS: ON' : 'SHADOWS: OFF';
$('btn-shadows').addEventListener('click', function () {
    settings.shadows = !settings.shadows;
    persistSettings();
    sun.castShadow = settings.shadows;
    this.textContent = settings.shadows ? 'SHADOWS: ON' : 'SHADOWS: OFF';
});
$('btn-play').addEventListener('click', function () {
    var gi = 0;
    while (gi < 50 && save.stars[gi]) gi++;
    startMap(Math.min(gi, save.unlocked));
});
$('btn-maps').addEventListener('click', function () { buildMapGrid(); showScreen('maps'); });
$('btn-back').addEventListener('click', function () { showScreen('title'); });
$('btn-paint').addEventListener('click', doPaint);
$('btn-pause').addEventListener('click', function () {
    if (screen !== 'game' || phase === 'won' || phase === 'lost') return;
    paused = true;
    showOverlay('PAUSED', '', 0, false);
});
$('btn-resume').addEventListener('click', function () { paused = false; hideOverlay(); });
$('btn-restart').addEventListener('click', function () { hideOverlay(); startMap(mapGi); });
$('btn-next').addEventListener('click', function () { hideOverlay(); startMap(mapGi + 1); });
$('btn-tomaps').addEventListener('click', function () { paused = false; buildMapGrid(); showScreen('maps'); });
document.addEventListener('visibilitychange', function () {
    if (document.hidden && screen === 'game' && phase !== 'won' && phase !== 'lost' && !paused) {
        paused = true; showOverlay('PAUSED', '', 0, false);
    }
});

/* ---------------- maps (mini + big) ---------------- */
var mmCtx = $('minimap').getContext('2d');
var bmCtx = $('bigmap-canvas').getContext('2d');
var bigMapOpen = false, bigMapWasPaused = false, bmTimer = 0;
function drawMapTo(ctx, S, detailed) {
    if (!map) return;
    var k = S / L.WORLD;
    ctx.fillStyle = '#1E2B1A';
    ctx.fillRect(0, 0, S, S);
    map.zones.forEach(function (z) {
        if (z.name === 'Ground') return;
        ctx.fillStyle = z.color;
        ctx.globalAlpha = 0.55;
        ctx.fillRect((z.x - z.w / 2 + L.HALF) * k, (z.z - z.d / 2 + L.HALF) * k, z.w * k, z.d * k);
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(245,238,220,0.9)';
    map.houses.forEach(function (h) { ctx.fillRect((h.x - h.w / 2 + L.HALF) * k, (h.z - h.d / 2 + L.HALF) * k, h.w * k, h.d * k); });
    ctx.fillStyle = '#F4D03F';
    ctx.fillRect((map.base.x - 5 + L.HALF) * k, (map.base.z - 5 + L.HALF) * k, 10 * k, 10 * k);
    if (detailed) {
        ctx.fillStyle = '#7A2E0E'; ctx.font = 'bold ' + Math.round(S * 0.03) + 'px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('BASE', (map.base.x + L.HALF) * k, (map.base.z - 7 + L.HALF) * k);
    }
    function dot(x, z, r, fill, stroke) {
        ctx.beginPath(); ctx.arc((x + L.HALF) * k, (z + L.HALF) * k, r, 0, 7);
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.lineWidth = Math.max(2, S * 0.008); ctx.strokeStyle = stroke; ctx.stroke(); }
    }
    function label(x, z, txt, dy) {
        ctx.font = 'bold ' + Math.round(S * 0.034) + 'px sans-serif'; ctx.textAlign = 'center';
        var lx = (x + L.HALF) * k, ly = (z + L.HALF) * k + dy;
        ctx.lineWidth = Math.max(3, S * 0.01); ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeText(txt, lx, ly);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(txt, lx, ly);
    }
    var pr = detailed ? S * 0.022 : S * 0.03, hr = detailed ? S * 0.02 : S * 0.023, sr = detailed ? S * 0.023 : S * 0.027;
    hiders.forEach(function (h) {
        if (h.caught) return;
        dot(h.pos.x, h.pos.z, hr, h.safe ? '#A9CCE3' : '#58D68D', 'rgba(0,0,0,0.55)');
        if (detailed) label(h.pos.x, h.pos.z, String(h.idx), -hr - 5);
    });
    seekers.forEach(function (s) {
        // facing tick so you can see which way each seeker looks
        ctx.beginPath();
        ctx.moveTo((s.pos.x + L.HALF) * k, (s.pos.z + L.HALF) * k);
        ctx.lineTo((s.pos.x + Math.sin(s.face) * 9 + L.HALF) * k, (s.pos.z + Math.cos(s.face) * 9 + L.HALF) * k);
        ctx.lineWidth = Math.max(2, S * 0.007); ctx.strokeStyle = 'rgba(255,80,80,0.8)'; ctx.stroke();
        dot(s.pos.x, s.pos.z, sr, s.state === 'chase' ? '#FF1744' : '#E74C3C', '#FFFFFF');
        if (detailed) label(s.pos.x, s.pos.z, 'S' + s.idx, -sr - 4);
    });
    dot(playerPos.x, playerPos.z, pr, '#FFFFFF', '#0B7A55');
    ctx.beginPath();
    ctx.moveTo((playerPos.x + L.HALF) * k, (playerPos.z + L.HALF) * k);
    ctx.lineTo((playerPos.x + Math.sin(playerFace) * 7 + L.HALF) * k, (playerPos.z + Math.cos(playerFace) * 7 + L.HALF) * k);
    ctx.lineWidth = Math.max(2, S * 0.009); ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    if (detailed) label(playerPos.x, playerPos.z, 'YOU', -pr - 5);
    if (!detailed) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = 'bold ' + Math.round(S * 0.075) + 'px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('LIVE MAP — TAP', S / 2, S * 0.1);
    }
}
function seekerStatus(sk) {
    if (sk.state === 'chase' && sk.target) return 'CHASING ' + (sk.target.isPlayer ? 'YOU!' : 'Hider ' + sk.target.idx);
    if (sk.target && sk.meter > 25) return 'suspicious — watching ' + (sk.target.isPlayer ? 'YOU' : 'Hider ' + sk.target.idx);
    return 'searching…';
}
function renderMapStatus() {
    var rows = '';
    rows += '<div class="st-row"><span class="dot" style="background:#fff"></span><b>YOU</b>&nbsp;— ' +
        (phase === 'hide' ? 'hiding time' : (playerBlended() ? 'blended ✓' : 'EXPOSED — colour does not match!')) + '</div>';
    hiders.forEach(function (h) {
        var st = h.caught ? 'CAUGHT by a seeker' : h.safe ? 'SAFE at BASE' :
                 phase === 'hide' ? (h.state === 'hidden' ? 'hidden' : 'running to a hiding spot…') :
                 (h.state === 'flee' ? 'RUNNING from a seeker!' : (h.blended ? 'hidden (blended)' : 'hidden (exposed!)'));
        rows += '<div class="st-row"><span class="dot" style="background:' + (h.caught ? '#666' : h.safe ? '#A9CCE3' : '#58D68D') + '"></span><b>Hider ' + h.idx + '</b>&nbsp;— ' + st + '</div>';
    });
    seekers.forEach(function (s) {
        rows += '<div class="st-row"><span class="dot" style="background:#E74C3C"></span><b>Seeker ' + s.idx + '</b>&nbsp;— ' + seekerStatus(s) + '</div>';
    });
    if (events.length) {
        rows += '<div style="margin-top:8px;opacity:.85"><b>Latest:</b><br>' + events.map(function (e) { return '• ' + e; }).join('<br>') + '</div>';
    }
    $('map-status').innerHTML = rows;
}
function openBigMap() {
    if (screen !== 'game') return;
    bigMapWasPaused = paused;
    paused = true;
    bigMapOpen = true;
    $('color-panel').classList.add('hidden');
    $('copybar').classList.add('hidden');
    $('bigmap').classList.remove('hidden');
    drawMapTo(bmCtx, 600, true);
    renderMapStatus();
}
function closeBigMap() {
    bigMapOpen = false;
    $('bigmap').classList.add('hidden');
    if (phase !== 'won' && phase !== 'lost') paused = bigMapWasPaused;
}
$('minimap').addEventListener('click', openBigMap);
$('minimap').addEventListener('touchstart', function (e) { e.preventDefault(); openBigMap(); }, { passive: false });
$('btn-closemap').addEventListener('click', closeBigMap);
var copyTarget = null;
function bigMapTap(clientX, clientY) {
    var cv = $('bigmap-canvas');
    var r = cv.getBoundingClientRect();
    var wx = ((clientX - r.left) / r.width) * L.WORLD - L.HALF;
    var wz = ((clientY - r.top) / r.height) * L.WORLD - L.HALF;
    var z = L.zoneAt(map, wx, wz);
    copyTarget = z;
    $('copy-swatch').style.background = z.color;
    $('copy-text').innerHTML = 'Copy the colour of <b>' + z.name + '</b> here?';
    $('copybar').classList.remove('hidden');
}
$('bigmap-canvas').addEventListener('touchstart', function (e) {
    e.preventDefault();
    var t = e.changedTouches[0];
    bigMapTap(t.clientX, t.clientY);
}, { passive: false });
$('bigmap-canvas').addEventListener('mousedown', function (e) { bigMapTap(e.clientX, e.clientY); });
$('btn-copy-color').addEventListener('click', function () {
    if (!copyTarget) return;
    applyPlayerColor(copyTarget.color, copyTarget.tex);
    SFX.paint();
    $('copy-text').innerHTML = 'Copied! You are now this colour.';
    setTimeout(function () { $('copybar').classList.add('hidden'); closeBigMap(); banner('Colour copied!', 900); }, 650);
});
$('btn-copy-cancel').addEventListener('click', function () { $('copybar').classList.add('hidden'); });

/* ---------------- touch input ---------------- */
var joyVec = { x: 0, y: 0 };
var joyId = null, joyAnchor = null, camId = null, camLast = null;
var stickEl = $('stick'), knobEl = $('knob');
function setKnob(dx, dy) { knobEl.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))'; }
function onDown(x, y, id) {
    if (screen !== 'game' || paused) return;
    if (x < window.innerWidth * 0.45 && joyId === null) {
        joyId = id; joyAnchor = { x: x, y: y };
        stickEl.style.left = (x - 62) + 'px'; stickEl.style.top = (y - 62) + 'px'; stickEl.style.bottom = 'auto';
    } else if (camId === null) {
        camId = id; camLast = { x: x, y: y };
        tapCand = { id: id, x: x, y: y, t: performance.now() };
    }
}
function onMove(x, y, id) {
    if (id === joyId && joyAnchor) {
        var dx = x - joyAnchor.x, dy = y - joyAnchor.y;
        var d = Math.sqrt(dx * dx + dy * dy), max = 46;
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        joyVec.x = dx / max; joyVec.y = dy / max;
        setKnob(dx, dy);
    } else if (id === camId && camLast) {
        if (tapCand && (Math.abs(x - tapCand.x) > 16 || Math.abs(y - tapCand.y) > 16)) tapCand = null;
        camYaw -= (x - camLast.x) * 0.0052;
        camPitch = L.clamp(camPitch + (y - camLast.y) * 0.003, 0.14, 1.05);
        camLast = { x: x, y: y };
    }
}
function onUp(id) {
    if (id === joyId) { joyId = null; joyAnchor = null; joyVec.x = 0; joyVec.y = 0; setKnob(0, 0); stickEl.style.left = '26px'; stickEl.style.top = 'auto'; stickEl.style.bottom = '26px'; }
    if (id === camId) {
        camId = null; camLast = null;
        if (tapCand && tapCand.id === id && performance.now() - tapCand.t < 300) handleTap(tapCand.x, tapCand.y);
        tapCand = null;
    }
}
/* tap a place in the 3D view -> option to copy ITS colour */
var tapCand = null, tapPaint = null;
var raycaster = new THREE.Raycaster();
function handleTap(px, py) {
    if (screen !== 'game' || paused || !map) return;
    var ndc = { x: (px / window.innerWidth) * 2 - 1, y: -(py / window.innerHeight) * 2 + 1 };
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(paintables, false);
    if (hits.length && hits[0].object.userData.paint) {
        tapPaint = hits[0].object.userData.paint;
        $('tap-swatch').style.background = tapPaint.color;
        $('tap-copy').querySelector('div:nth-child(2)').textContent = 'Copy ' + tapPaint.name + ' colour?';
        $('tap-copy').classList.remove('hidden');
        clearTimeout(handleTap._t);
        handleTap._t = setTimeout(function () { $('tap-copy').classList.add('hidden'); }, 4500);
    } else {
        $('tap-copy').classList.add('hidden');
    }
}
$('btn-tap-copy').addEventListener('click', function () {
    if (!tapPaint) return;
    applyPlayerColor(tapPaint.color, tapPaint.tex);
    SFX.paint();
    $('tap-copy').classList.add('hidden');
    banner('Colour copied!', 900);
});
$('btn-tap-cancel').addEventListener('click', function () { $('tap-copy').classList.add('hidden'); });
var cvs = renderer.domElement;
cvs.addEventListener('touchstart', function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; onDown(t.clientX, t.clientY, t.identifier); } }, { passive: false });
cvs.addEventListener('touchmove', function (e) { e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; onMove(t.clientX, t.clientY, t.identifier); } }, { passive: false });
cvs.addEventListener('touchend', function (e) { for (var i = 0; i < e.changedTouches.length; i++) onUp(e.changedTouches[i].identifier); });
cvs.addEventListener('touchcancel', function (e) { for (var i = 0; i < e.changedTouches.length; i++) onUp(e.changedTouches[i].identifier); });
cvs.addEventListener('mousedown', function (e) { onDown(e.clientX, e.clientY, 'mouse'); });
cvs.addEventListener('mousemove', function (e) { onMove(e.clientX, e.clientY, 'mouse'); });
cvs.addEventListener('mouseup', function () { onUp('mouse'); });
var keys = {};
window.addEventListener('keydown', function (e) {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); doPaint(); }
});
window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

/* ---------------- update ---------------- */
function angWrap(d) { while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function moveToward(ch, tx, tz, speed, dt) {
    var dx = tx - ch.pos.x, dz = tz - ch.pos.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.25) { ch.moving = false; return true; }
    var step = Math.min(d, speed * dt);
    L.moveCircle(map.walls, map.trees, ch.pos, dx / d * step, dz / d * step, 0.75);
    var tf = Math.atan2(dx, dz);
    ch.face += angWrap(tf - ch.face) * Math.min(1, dt * 10);
    ch.moving = true;
    return d < 1.2;
}
function updatePlayer(dt) {
    var jx = joyVec.x, jy = joyVec.y;
    if (keys['arrowleft'] || keys['a']) jx -= 1;
    if (keys['arrowright'] || keys['d']) jx += 1;
    if (keys['arrowup'] || keys['w']) jy -= 1;
    if (keys['arrowdown'] || keys['s']) jy += 1;
    var len = Math.sqrt(jx * jx + jy * jy);
    playerMoving = len > 0.14;
    if (playerMoving) {
        if (len > 1) { jx /= len; jy /= len; }
        var fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
        var rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        var mx = fx * (-jy) + rx * jx, mz = fz * (-jy) + rz * jx;
        var ml = Math.sqrt(mx * mx + mz * mz) || 1;
        L.moveCircle(map.walls, map.trees, playerPos, mx / ml * 8.6 * dt, mz / ml * 8.6 * dt, 0.75);
        var targetFace = Math.atan2(mx, mz);
        playerFace += angWrap(targetFace - playerFace) * Math.min(1, dt * 12);
    }
    player.position.set(playerPos.x, 0, playerPos.z);
    player.rotation.y = playerFace;
    animatePerson(player, playerMoving, dt, 8.6);
    playerChar.moving = playerMoving;
    playerChar.blended = playerBlended();
}
function updateHiders(dt) {
    hiders.forEach(function (h) {
        if (h.caught) return;
        h.moving = false;
        if (phase === 'hide') {
            if (h.state === 'goto') {
                if (moveToward(h, h.spot.x, h.spot.z, 7.6, dt)) { h.state = 'hidden'; h.face = Math.random() * 6.28; paintHider(h); }
            }
        } else if (phase === 'seek') {
            var chaser = null;
            seekers.forEach(function (sk) { if (sk.state === 'chase' && sk.target === h) chaser = sk; });
            if (h.safe) { /* at base: untouchable */ }
            else if (chaser) {
                h.state = 'flee';
                var away = Math.atan2(h.pos.x - chaser.pos.x, h.pos.z - chaser.pos.z);
                var tx, tz;
                if (L.dist2d(h.pos.x, h.pos.z, map.base.x, map.base.z) < 20) { tx = map.base.x; tz = map.base.z; }
                else { tx = h.pos.x + Math.sin(away) * 14; tz = h.pos.z + Math.cos(away) * 14; }
                moveToward(h, tx, tz, 8.2, dt);
                if (inBase(h.pos.x, h.pos.z)) { h.safe = true; h.state = 'safe'; logEvent('Hider ' + h.idx + ' reached BASE — safe!'); }
            } else if (h.state === 'flee') { h.state = 'goto'; }
            else if (h.state === 'goto') {
                if (moveToward(h, h.spot.x, h.spot.z, 7.2, dt)) { h.state = 'hidden'; paintHider(h); }
            }
        }
        h.blended = L.colorsClose(h.color, L.zoneAt(map, h.pos.x, h.pos.z).color);
        h.grp.position.set(h.pos.x, 0, h.pos.z);
        h.grp.rotation.y = h.face;
        animatePerson(h.grp, h.moving, dt, 7.6);
    });
}
function visibleChar(sk, ch) {
    if (ch.caught || ch.safe) return -1;
    var dx = ch.pos.x - sk.pos.x, dz = ch.pos.z - sk.pos.z;
    var dP = Math.sqrt(dx * dx + dz * dz);
    if (dP >= 26) return -1;
    var ang = Math.atan2(dx, dz);
    if (Math.abs(angWrap(ang - sk.face)) >= 0.55) return -1;
    if (L.losBlocked(map.walls, sk.pos.x, sk.pos.z, ch.pos.x, ch.pos.z)) return -1;
    return (26 - dP) + (ch.blended ? 0 : 6) + (ch.moving ? 4 : 0);
}
function updateSeekers(dt) {
    playerMeter = 0;
    var anyChaseOnPlayer = false;
    var chars = [playerChar].concat(hiders);
    seekers.forEach(function (sk) {
        sk.moving = false;
        if (sk.coolT > 0) sk.coolT -= dt;
        if (phase === 'seek' && sk.state !== 'chase' && sk.coolT <= 0) {
            var best = null, bestScore = -1;
            chars.forEach(function (ch) {
                var sc = visibleChar(sk, ch);
                if (sc > bestScore) { bestScore = sc; best = ch; }
            });
            if (best) {
                if (sk.target !== best) { sk.target = best; sk.meter *= 0.4; }
                var rate = 55 * (best.moving ? 1.55 : 0.8) * (best.blended ? 0.22 : 1.0);
                sk.meter += rate * dt;
                if (best.isPlayer) playerMeter = Math.max(playerMeter, sk.meter);
                if (sk.meter >= 100) {
                    sk.state = 'chase'; sk.chaseT = 6; sk.lostT = 0;
                    if (best.isPlayer) { wasChased = true; SFX.spot(); banner('SPOTTED! RUN TO BASE!', 1200); logEvent('Seeker ' + sk.idx + ' spotted YOU!'); }
                    else logEvent('Seeker ' + sk.idx + ' is chasing Hider ' + best.idx);
                }
            } else {
                sk.meter = Math.max(0, sk.meter - 26 * dt);
                if (sk.meter === 0) sk.target = null;
            }
        }
        if (sk.state === 'chase') {
            var tgt = sk.target;
            if (!tgt || tgt.caught || tgt.safe) { sk.state = 'patrol'; sk.target = null; sk.meter = 30; sk.coolT = 1; }
            else {
                if (tgt.isPlayer) { anyChaseOnPlayer = true; playerMeter = 100; }
                sk.chaseT -= dt;
                var dx = tgt.pos.x - sk.pos.x, dz = tgt.pos.z - sk.pos.z;
                var dP = Math.sqrt(dx * dx + dz * dz);
                var ang2 = Math.atan2(dx, dz);
                sk.face += angWrap(ang2 - sk.face) * Math.min(1, dt * 8);
                L.moveCircle(map.walls, map.trees, sk.pos, Math.sin(sk.face) * 9.3 * dt, Math.cos(sk.face) * 9.3 * dt, 0.75);
                sk.moving = true;
                if (L.losBlocked(map.walls, sk.pos.x, sk.pos.z, tgt.pos.x, tgt.pos.z)) sk.lostT += dt; else sk.lostT = 0;
                if (dP < 1.7) {
                    if (tgt.isPlayer) { loseMap(); }
                    else { catchHider(tgt, sk); sk.state = 'patrol'; sk.target = null; sk.meter = 0; sk.coolT = 2.5; }
                } else if (sk.chaseT <= 0 || sk.lostT > 1.6) {
                    sk.state = 'patrol'; sk.target = null; sk.meter = 30; sk.coolT = 2;
                }
            }
        } else if (phase === 'seek') {
            if (sk.pauseT > 0) {
                sk.pauseT -= dt;
                sk.face += Math.sin(seekElapsed * 1.6) * 0.85 * dt * sk.scanDir;
            } else {
                if (!sk.wp || L.dist2d(sk.pos.x, sk.pos.z, sk.wp[0], sk.wp[1]) < 1.6) {
                    sk.wp = map.waypoints[Math.floor(Math.random() * map.waypoints.length)];
                    if (L.dist2d(sk.pos.x, sk.pos.z, sk.wp[0], sk.wp[1]) < 1.6) { sk.pauseT = 1.1; sk.scanDir = Math.random() < 0.5 ? -1 : 1; sk.wp = null; }
                }
                if (sk.wp) {
                    var a3 = Math.atan2(sk.wp[0] - sk.pos.x, sk.wp[1] - sk.pos.z);
                    sk.face += L.clamp(angWrap(a3 - sk.face), -2.6 * dt, 2.6 * dt);
                    L.moveCircle(map.walls, map.trees, sk.pos, Math.sin(sk.face) * sk.speed * dt, Math.cos(sk.face) * sk.speed * dt, 0.75);
                    sk.moving = true;
                    if (L.dist2d(sk.pos.x, sk.pos.z, sk.wp[0], sk.wp[1]) < 1.6) { sk.wp = null; sk.pauseT = 1.1; sk.scanDir = Math.random() < 0.5 ? -1 : 1; }
                }
            }
        } else {
            sk.face += 0.35 * dt;
        }
        sk.grp.position.set(sk.pos.x, 0, sk.pos.z);
        sk.grp.rotation.y = sk.face;
        animatePerson(sk.grp, sk.moving, dt, 6);
        sk.grp.userData.cone.visible = (phase === 'seek');
        sk.grp.userData.cone.material.opacity = sk.state === 'chase' ? 0.26 : 0.14;
        sk.grp.userData.cone.material.color.set(sk.state === 'chase' ? 0xFF9A8A : 0xFFEC9E);
    });
    if (phase === 'seek' && anyChaseOnPlayer && inBase(playerPos.x, playerPos.z)) winMap(true);
}
var hudCache = { t: '', m: -1, c: '' };
function updateHUD() {
    var t = Math.max(0, Math.ceil(phaseT));
    var label = (phase === 'hide' ? 'HIDE ' : '') + Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
    if (hudCache.t !== label) { $('hud-timer').textContent = label; hudCache.t = label; }
    var mv = Math.round(playerMeter);
    if (hudCache.m !== mv) { $('meter-fill').style.width = mv + '%'; $('meter-fill').style.background = mv > 70 ? '#e74c3c' : '#f39c12'; hudCache.m = mv; }
    var bl = playerBlended();
    var c = phase === 'hide' ? 'GET READY' : (bl ? 'BLENDED' : 'EXPOSED');
    if (hudCache.c !== c) { $('hud-camo').textContent = c; $('hud-camo').style.color = bl ? '#82E0AA' : '#F1948A'; hudCache.c = c; }
    var nearPot = map.pots.some(function (p) { return L.dist2d(playerPos.x, playerPos.z, p.x, p.z) < 3.4; });
    $('hint').textContent = nearPot ? 'Paint pot here — tap PAINT!' :
        (phase === 'seek' && !bl ? 'Your colour does not match this ground!' : '');
}
function updateCamera(dt) {
    var distC = 13.5;
    var cx = playerPos.x + Math.sin(camYaw) * Math.cos(camPitch) * distC;
    var cz = playerPos.z + Math.cos(camYaw) * Math.cos(camPitch) * distC;
    var cy = 1.6 + Math.sin(camPitch) * distC;
    camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 7);
    camera.position.y += (cy - camera.position.y) * Math.min(1, dt * 7);
    camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 7);
    camera.lookAt(playerPos.x, 2.1, playerPos.z);
}
function updateWorldFx(dt) {
    roofFades.forEach(function (rf) {
        var inside = L.pointInRect(playerPos.x, playerPos.z, rf.house, 0.5);
        var target = inside ? 0.10 : 1;
        rf.cur += (target - rf.cur) * 0.18;
        rf.mats.forEach(function (m) { m.transparent = rf.cur < 0.99; m.opacity = rf.cur; });
    });
    doorPivots.forEach(function (d) {
        var near = L.dist2d(playerPos.x, playerPos.z, d.x, d.z) < 3.8 ||
            seekers.some(function (s) { return L.dist2d(s.pos.x, s.pos.z, d.x, d.z) < 3.8; }) ||
            hiders.some(function (h) { return !h.caught && L.dist2d(h.pos.x, h.pos.z, d.x, d.z) < 3.8; });
        var target = near ? 1.85 : 0;
        d.ang += (target - d.ang) * Math.min(1, dt * 9);
        d.pivot.rotation.y = d.ang;
    });
}

/* ---------------- main loop ---------------- */
var mmTimer = 0;
function loop() {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, clock.getDelta());
    var t = clock.elapsedTime;
    potTops.forEach(function (d, i) { d.position.y = 2.3 + Math.sin(t * 2.4 + i) * 0.22; });
    clouds.forEach(function (cl) {
        cl.position.x += cl.userData.vx * dt;
        if (cl.position.x > 185) cl.position.x = -185;
    });
    // sun + shadow camera follow the player
    sun.position.set(playerPos.x + 42, 72, playerPos.z + 26);
    sun.target.position.set(playerPos.x, 0, playerPos.z);
    sun.target.updateMatrixWorld();
    skyMesh.position.set(playerPos.x, 0, playerPos.z);
    if (screen === 'game' && map) {
        if (!paused && phase !== 'won' && phase !== 'lost') {
            updatePlayer(dt);
            updateHiders(dt);
            if (phase === 'hide') {
                phaseT -= dt;
                var s = Math.ceil(phaseT);
                if (s !== lastTick && s <= 3 && s > 0) { lastTick = s; SFX.tick(); }
                if (phaseT <= 0) { phase = 'seek'; phaseT = SEEK_TIME; banner('THE SEEKERS ARE COMING!', 1500); }
            } else if (phase === 'seek') {
                seekElapsed += dt;
                phaseT -= dt;
                if (playerBlended()) camoTime += dt;
                if (phaseT <= 0) winMap(false);
            }
            if (phase === 'seek' || phase === 'hide') updateSeekers(dt);
            updateHUD();
        }
        updateCamera(dt);
        updateWorldFx(dt);
        mmTimer -= dt;
        if (mmTimer <= 0) { drawMapTo(mmCtx, 264, false); mmTimer = 0.12; }
    }
    if (bigMapOpen) {
        bmTimer -= dt;
        if (bmTimer <= 0) { drawMapTo(bmCtx, 600, true); renderMapStatus(); bmTimer = 0.3; }
    }
    renderer.render(scene, camera);
}
/* title-screen backdrop */
map = L.genMap(0, 0);
buildWorld(map);
player = makePerson(WHITE);
setBodySurface(player, WHITE, 'flat');
player.position.set(map.spawn.x, 0, map.spawn.z);
scene.add(player);
playerPos = { x: map.spawn.x, z: map.spawn.z };
playerChar.pos = playerPos;
camera.position.set(map.spawn.x + 14, 9, map.spawn.z + 14);
camera.lookAt(map.spawn.x, 1, map.spawn.z);
loop();

/* ---------------- test hooks ---------------- */
window.PoragGame = {
    state: function () {
        return { screen: screen, phase: phase, meter: Math.round(playerMeter), mapGi: mapGi,
                 player: { x: Math.round(playerPos.x * 10) / 10, z: Math.round(playerPos.z * 10) / 10, color: playerColor },
                 blended: map ? playerBlended() : false,
                 seekers: seekers.map(function (s) { return { x: Math.round(s.pos.x), z: Math.round(s.pos.z), state: s.state }; }),
                 hidersAlive: hiders.filter(function (h) { return !h.caught; }).length,
                 houses: map ? map.houses.length : 0, unlocked: save.unlocked, stars: save.stars };
    },
    start: function (gi) { startMap(gi); },
    skipHide: function () { if (phase === 'hide') { phase = 'seek'; phaseT = SEEK_TIME; } },
    teleport: function (x, z) { playerPos.x = x; playerPos.z = z; },
    setColor: function (c) { applyPlayerColor(c, 'flat'); },
    paint: function () { doPaint(); },
    debugHouse: function () { var h = map.houses[0]; return { x: h.x, z: h.z, floor: map.theme.floor }; }
};
