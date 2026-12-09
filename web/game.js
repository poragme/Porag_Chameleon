'use strict';
/* Porag Chameleon 3D — Three.js hide-and-seek.
   Paint your body the colour of the ground, blend in, survive the seekers. */
var L = window.PoragLogic;
var $ = function (id) { return document.getElementById(id); };

/* ---------------- save ---------------- */
var SAVE_KEY = 'porag-chameleon3d-save';
var save = { unlocked: 0, stars: {} };
try {
    var rs = localStorage.getItem(SAVE_KEY);
    if (rs) { var p = JSON.parse(rs); if (p && typeof p.unlocked === 'number') save = p; }
} catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
$('gl').appendChild(renderer.domElement);
scene = new THREE.Scene();
camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 400);
clock = new THREE.Clock();
var hemi = new THREE.HemisphereLight(0xcfe8ff, 0x51683c, 0.95);
scene.add(hemi);
var sun = new THREE.DirectionalLight(0xfff2d8, 0.85);
sun.position.set(40, 70, 25);
scene.add(sun);
window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- procedural textures (grayscale, tinted by material colour) ---------------- */
function makeTex(kind) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, 256, 256);
    var i, x, y;
    function speckle(n, alpha, dark) {
        for (i = 0; i < n; i++) {
            g.fillStyle = dark ? 'rgba(0,0,0,' + alpha + ')' : 'rgba(255,255,255,' + alpha + ')';
            g.fillRect(Math.random() * 256, Math.random() * 256, 2.4, 2.4);
        }
    }
    if (kind === 'grass') {
        speckle(900, .16, true); speckle(500, .12, false);
        g.strokeStyle = 'rgba(0,0,0,.20)'; g.lineWidth = 1.4;
        for (i = 0; i < 260; i++) { x = Math.random() * 256; y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 3, y - 5 - Math.random() * 4); g.stroke(); }
    } else if (kind === 'sand') { speckle(1500, .10, true); speckle(700, .14, false); }
    else if (kind === 'pave') {
        speckle(500, .08, true);
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
        g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 0, 128, 128); g.strokeRect(0, 128, 128, 128); g.strokeRect(128, 128, 128, 128);
    } else if (kind === 'wood') {
        for (i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#c4c4c4' : '#d2d2d2'; g.fillRect(0, i * 64, 256, 64); }
        g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2.5;
        for (i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
        g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 1;
        for (i = 0; i < 46; i++) { y = Math.random() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 3, 170, y - 3, 256, y); g.stroke(); }
    } else if (kind === 'wall') {
        speckle(700, .07, true); speckle(400, .08, false);
        g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 226, 256, 30);
    } else if (kind === 'brick') {
        g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 256, 256);
        g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 3;
        for (i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
        for (var r = 0; r < 4; r++) for (var b = 0; b < 2; b++) { x = (b * 128 + (r % 2) * 64) % 256; g.beginPath(); g.moveTo(x, r * 64); g.lineTo(x, r * 64 + 64); g.stroke(); }
        speckle(300, .08, true);
    } else if (kind === 'roof') {
        for (var ry = 0; ry < 6; ry++) { g.fillStyle = ry % 2 ? '#bcbcbc' : '#d4d4d4'; g.fillRect(0, ry * 43, 256, 43); }
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2.5;
        for (var ry2 = 0; ry2 <= 6; ry2++) { g.beginPath(); g.moveTo(0, ry2 * 43); g.lineTo(256, ry2 * 43); g.stroke(); }
    } else if (kind === 'flat') { speckle(800, .09, true); speckle(300, .07, false); }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}
var TEX = {};
['grass', 'sand', 'pave', 'wood', 'wall', 'brick', 'roof', 'flat'].forEach(function (k) { TEX[k] = makeTex(k); });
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
    return m;
}

/* ---------------- world building ---------------- */
var worldGroup = null, roofFades = [], potTops = [];
function buildWorld(map) {
    if (worldGroup) { scene.remove(worldGroup); }
    worldGroup = new THREE.Group(); roofFades = []; potTops = [];
    var T = map.theme;
    scene.background = new THREE.Color(map.themeIdx === 4 ? '#2b3644' : '#a8d4f0');
    scene.fog = new THREE.Fog(map.themeIdx === 4 ? 0x2b3644 : 0xa8d4f0, 70, 190);
    hemi.intensity = map.themeIdx === 4 ? 0.62 : 0.95;
    sun.intensity = map.themeIdx === 4 ? 0.45 : 0.85;
    // ground + zones
    map.zones.forEach(function (z, i) {
        var rep = Math.max(1, Math.round(Math.max(z.w, z.d) / 9));
        var m = groundPlane(z.w, z.d, mat(z.tex, z.color, rep, rep), z.x, 0.01 + i * 0.004, z.z);
        worldGroup.add(m);
    });
    // base pad checker rim + flag
    var b = map.base;
    var rim = box(b.w + 1.2, 0.24, b.d + 1.2, solidMat('#F4D03F'), b.x, 0.1, b.z);
    worldGroup.add(rim);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 6), solidMat('#ECF0F1'));
    pole.position.set(b.x, 2.7, b.z); worldGroup.add(pole);
    var flagShape = new THREE.Shape(); flagShape.moveTo(0, 0); flagShape.lineTo(2.4, -0.65); flagShape.lineTo(0, -1.3); flagShape.lineTo(0, 0);
    var flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshBasicMaterial({ color: 0x27ae60, side: THREE.DoubleSide }));
    flag.position.set(b.x + 0.1, 5.3, b.z); worldGroup.add(flag);
    // walls & furniture
    map.walls.forEach(function (o) {
        var texKind = o.kind === 'wall' ? 'wall' : 'wood';
        var m = box(o.w, o.h, o.d, mat(texKind, o.color, Math.max(1, Math.round(o.w / 5)), 1), o.x, o.h / 2, o.z);
        worldGroup.add(m);
        if (o.kind === 'table' || o.kind === 'bed') {
            worldGroup.add(box(o.w * 0.94, 0.18, o.d * 0.94, solidMat(o.kind === 'bed' ? '#F5F0E6' : '#8A6B42'), o.x, o.h + 0.09, o.z));
        }
        if (o.kind === 'stall') {
            var awn = box(o.w + 1.4, 0.16, o.d + 1.6, mat('flat', o.color, 2, 1), o.x, o.h + 0.75, o.z);
            awn.rotation.x = -0.28; worldGroup.add(awn);
        }
    });
    // roofs (fade when the player is inside)
    map.houses.forEach(function (h) {
        var g = new THREE.Group();
        var slabMat = mat('roof', h.roof, 3, 3).clone();
        var slab = box(h.w + 1.6, 0.42, h.d + 1.6, slabMat, 0, 3.65, 0);
        var coneMat = mat('roof', h.roof, 3, 2).clone();
        var cone = new THREE.Mesh(new THREE.ConeGeometry(1, 2.8, 4), coneMat);
        cone.scale.set(h.w * 0.74, 1, h.d * 0.74); cone.rotation.y = Math.PI / 4; cone.position.y = 5.25;
        g.add(slab); g.add(cone);
        g.position.set(h.x, 0, h.z);
        worldGroup.add(g);
        roofFades.push({ mats: [slabMat, coneMat], house: h, cur: 1 });
    });
    // trees
    var trunkM = solidMat('#6E4A2A'), leafA = solidMat('#3E7A2E'), leafB = solidMat('#4C8C3A');
    map.trees.forEach(function (tr, i) {
        var g = new THREE.Group();
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.4, 6), trunkM);
        trunk.position.y = 1.2; g.add(trunk);
        var s1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 0), i % 2 ? leafA : leafB);
        s1.position.y = 4.1; g.add(s1);
        var s2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), i % 2 ? leafB : leafA);
        s2.position.set(0.9, 5.2, 0.4); g.add(s2);
        g.position.set(tr.x, 0, tr.z);
        worldGroup.add(g);
    });
    // paint pots: barrel + colour disc + floating marker
    map.pots.forEach(function (p) {
        var g = new THREE.Group();
        var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.15, 10), solidMat('#34495E'));
        barrel.position.y = 0.58; g.add(barrel);
        var disc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12), solidMat(p.color));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 1.17; g.add(disc);
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color) }));
        dot.position.y = 2.3; g.add(dot);
        potTops.push(dot);
        g.position.set(p.x, 0, p.z);
        worldGroup.add(g);
    });
    // perimeter hedge
    var hedgeM = mat('grass', '#3E6B2A', 30, 1);
    [[0, -L.HALF - 1, L.WORLD + 4, 2], [0, L.HALF + 1, L.WORLD + 4, 2], [-L.HALF - 1, 0, 2, L.WORLD + 4], [L.HALF + 1, 0, 2, L.WORLD + 4]].forEach(function (e) {
        worldGroup.add(box(e[2], 2.4, e[3], hedgeM, e[0], 1.2, e[1]));
    });
    scene.add(worldGroup);
}

/* ---------------- characters ---------------- */
function makePerson(bodyColor, capColor) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(bodyColor) });
    var dark = solidMat('#2E3440'), skin = solidMat('#E8B98A');
    [-0.24, 0.24].forEach(function (lx) { g.add(box(0.42, 0.85, 0.44, dark, lx, 0.43, 0)); });
    var body = box(1.06, 1.18, 0.62, bodyMat, 0, 1.44, 0); g.add(body);
    [-0.7, 0.7].forEach(function (ax) { g.add(box(0.3, 1.02, 0.32, bodyMat, ax, 1.4, 0)); });
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 10, 8), skin); head.position.y = 2.32; g.add(head);
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.47, 0.24, 10), solidMat(capColor)); cap.position.y = 2.62; g.add(cap);
    g.add(box(0.7, 0.09, 0.5, solidMat(capColor), 0, 2.55, 0.55));
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; g.add(shadow);
    g.userData.bodyMat = bodyMat;
    return g;
}
function makeSeeker() {
    var g = makePerson('#232B38', '#C0392B');
    var coneGeo = new THREE.ConeGeometry(6.8, 17, 18, 1, true);
    var coneMat = new THREE.MeshBasicMaterial({ color: 0xFFEC9E, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    var cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = Math.PI / 2;              // point +Z (forward)
    cone.position.set(0, 2.1, 8.5);
    g.add(cone);
    g.userData.cone = cone;
    var torch = box(0.16, 0.16, 0.55, solidMat('#F4D03F'), 0.7, 1.15, 0.4); g.add(torch);
    return g;
}

/* ---------------- game state ---------------- */
var screen = 'title';               // title | maps | game
var map = null, mapGi = 0;
var phase = 'hide', phaseT = 0, meter = 0, paused = false;
var camoTime = 0, seekElapsed = 0, wasChased = false, lastTick = -1;
var player = null, playerPos = { x: 0, z: 0 }, playerFace = 0, playerMoving = false, playerColor = '#888888';
var seekers = [];
var HIDE_TIME = 20, SEEK_TIME = 90;
var camYaw = 2.4, camPitch = 0.42;

function globalIndex(ti, mi) { return ti * L.MAPS_PER_THEME + mi; }
function seekerCount(gi) { return gi < 8 ? 1 : (gi < 25 ? 2 : 3); }

function startMap(gi) {
    mapGi = gi;
    var ti = Math.floor(gi / L.MAPS_PER_THEME), mi = gi % L.MAPS_PER_THEME;
    map = L.genMap(ti, mi);
    buildWorld(map);
    if (player) scene.remove(player);
    playerColor = map.theme.ground;
    player = makePerson(playerColor, '#0B7A55');
    playerPos = { x: map.spawn.x, z: map.spawn.z };
    playerFace = 0.8; playerMoving = false;
    player.position.set(playerPos.x, 0, playerPos.z);
    scene.add(player);
    seekers.forEach(function (s) { scene.remove(s.grp); });
    seekers = [];
    var n = seekerCount(gi);
    for (var i = 0; i < n; i++) {
        var grp = makeSeeker();
        var post = map.posts[i];
        grp.position.set(post.x, 0, post.z);
        scene.add(grp);
        seekers.push({ grp: grp, pos: { x: post.x, z: post.z }, face: Math.PI * 0.75, target: null,
                       pauseT: 0, state: 'patrol', chaseT: 0, lostT: 0, coolT: 0,
                       speed: 4.4 + gi * 0.03, scanDir: 1 });
    }
    phase = 'hide'; phaseT = HIDE_TIME; meter = 0; camoTime = 0; seekElapsed = 0;
    wasChased = false; paused = false; lastTick = -1;
    camYaw = 2.4;
    screen = 'game';
    showScreen(null);
    $('hud').classList.remove('hidden');
    $('stick').style.display = 'block';
    $('btn-paint').style.display = 'block';
    $('hint').classList.remove('hidden');
    $('hud-map').textContent = map.theme.name + ' · Map ' + (mi + 1);
    banner('HIDE! ' + HIDE_TIME + 's', 1600);
    updateSwatch();
}
function playerZoneColor() { return L.zoneAt(map, playerPos.x, playerPos.z).color; }
function playerBlended() { return playerZoneColor() === playerColor; }
function inBase() { return L.pointInRect(playerPos.x, playerPos.z, map.base); }

function doPaint() {
    if (screen !== 'game' || paused || phase === 'won' || phase === 'lost') return;
    var target = null;
    for (var i = 0; i < map.pots.length; i++) {
        if (L.dist2d(playerPos.x, playerPos.z, map.pots[i].x, map.pots[i].z) < 3.4) { target = map.pots[i].color; break; }
    }
    if (!target) target = playerZoneColor();
    if (target && target !== playerColor) {
        playerColor = target;
        player.userData.bodyMat.color.set(target);
        SFX.paint();
        updateSwatch();
    }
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
    showOverlay('YOU SURVIVED!', escaped ? 'You escaped to the BASE. Bold!' : 'The seekers never caught you.', stars, true);
}
function loseMap() {
    phase = 'lost';
    SFX.lose();
    showOverlay('CAUGHT!', 'The seeker got you. Match your colour to the ground and stay still.', 0, false);
}

/* ---------------- UI ---------------- */
function showScreen(name) {
    $('scr-title').classList.toggle('hidden', name !== 'title');
    $('scr-maps').classList.toggle('hidden', name !== 'maps');
    if (name) {
        $('hud').classList.add('hidden');
        $('stick').style.display = 'none';
        $('btn-paint').style.display = 'none';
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
            })(globalIndex(ti, mi));
        }
    });
}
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
    } else if (camId === null) { camId = id; camLast = { x: x, y: y }; }
}
function onMove(x, y, id) {
    if (id === joyId && joyAnchor) {
        var dx = x - joyAnchor.x, dy = y - joyAnchor.y;
        var d = Math.sqrt(dx * dx + dy * dy), max = 46;
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        joyVec.x = dx / max; joyVec.y = dy / max;
        setKnob(dx, dy);
    } else if (id === camId && camLast) {
        camYaw -= (x - camLast.x) * 0.0052;
        camPitch = L.clamp(camPitch + (y - camLast.y) * 0.003, 0.14, 1.05);
        camLast = { x: x, y: y };
    }
}
function onUp(id) {
    if (id === joyId) { joyId = null; joyAnchor = null; joyVec.x = 0; joyVec.y = 0; setKnob(0, 0); stickEl.style.left = '26px'; stickEl.style.top = 'auto'; stickEl.style.bottom = '26px'; }
    if (id === camId) { camId = null; camLast = null; }
}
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
        var sp = 8.6;
        L.moveCircle(map.walls, map.trees, playerPos, mx / ml * sp * dt, mz / ml * sp * dt, 0.75);
        var targetFace = Math.atan2(mx, mz);
        playerFace += angWrap(targetFace - playerFace) * Math.min(1, dt * 12);
    }
    player.position.set(playerPos.x, 0, playerPos.z);
    player.rotation.y = playerFace;
}
function updateSeekers(dt) {
    var seen = false, anyChase = false;
    seekers.forEach(function (sk) {
        var dx = playerPos.x - sk.pos.x, dz = playerPos.z - sk.pos.z;
        var dP = Math.sqrt(dx * dx + dz * dz);
        if (sk.coolT > 0) sk.coolT -= dt;
        var canSee = false;
        if (phase === 'seek' && sk.state !== 'chase' && sk.coolT <= 0 && dP < 26) {
            var ang = Math.atan2(dx, dz);
            if (Math.abs(angWrap(ang - sk.face)) < 0.55 && !L.losBlocked(map.walls, sk.pos.x, sk.pos.z, playerPos.x, playerPos.z)) canSee = true;
        }
        if (canSee) {
            seen = true;
            var rate = 55 * (playerMoving ? 1.55 : 0.8) * (playerBlended() ? 0.22 : 1.0);
            meter += rate * dt;
            if (meter >= 100) { sk.state = 'chase'; sk.chaseT = 6; sk.lostT = 0; wasChased = true; SFX.spot(); banner('SPOTTED! RUN TO BASE!', 1200); }
        }
        if (sk.state === 'chase') {
            anyChase = true;
            sk.chaseT -= dt;
            var ang2 = Math.atan2(dx, dz);
            sk.face += angWrap(ang2 - sk.face) * Math.min(1, dt * 8);
            L.moveCircle(map.walls, map.trees, sk.pos, Math.sin(sk.face) * 9.3 * dt, Math.cos(sk.face) * 9.3 * dt, 0.75);
            if (L.losBlocked(map.walls, sk.pos.x, sk.pos.z, playerPos.x, playerPos.z)) sk.lostT += dt; else sk.lostT = 0;
            if (dP < 1.7 && phase === 'seek') { loseMap(); }
            if (sk.chaseT <= 0 || sk.lostT > 1.6) { sk.state = 'patrol'; sk.target = null; sk.coolT = 2; meter = Math.min(meter, 35); }
        } else if (phase === 'seek') {
            if (sk.pauseT > 0) {
                sk.pauseT -= dt;
                sk.face += Math.sin(seekElapsed * 1.6) * 0.85 * dt * sk.scanDir;
            } else {
                if (!sk.target || L.dist2d(sk.pos.x, sk.pos.z, sk.target[0], sk.target[1]) < 1.6) {
                    var wp = map.waypoints[Math.floor(Math.random() * map.waypoints.length)];
                    sk.target = wp;
                    if (L.dist2d(sk.pos.x, sk.pos.z, wp[0], wp[1]) < 1.6) { sk.pauseT = 1.1; sk.scanDir = Math.random() < 0.5 ? -1 : 1; sk.target = null; }
                }
                if (sk.target) {
                    var a3 = Math.atan2(sk.target[0] - sk.pos.x, sk.target[1] - sk.pos.z);
                    sk.face += L.clamp(angWrap(a3 - sk.face), -2.6 * dt, 2.6 * dt);
                    L.moveCircle(map.walls, map.trees, sk.pos, Math.sin(sk.face) * sk.speed * dt, Math.cos(sk.face) * sk.speed * dt, 0.75);
                    if (L.dist2d(sk.pos.x, sk.pos.z, sk.target[0], sk.target[1]) < 1.6) { sk.target = null; sk.pauseT = 1.1; sk.scanDir = Math.random() < 0.5 ? -1 : 1; }
                }
            }
        } else {
            sk.face += 0.35 * dt;   // hide phase: seekers wait, turning slowly
        }
        sk.grp.position.set(sk.pos.x, 0, sk.pos.z);
        sk.grp.rotation.y = sk.face;
        sk.grp.userData.cone.visible = (phase === 'seek');
        sk.grp.userData.cone.material.opacity = sk.state === 'chase' ? 0.26 : 0.14;
        sk.grp.userData.cone.material.color.set(sk.state === 'chase' ? 0xFF9A8A : 0xFFEC9E);
    });
    if (!seen && phase === 'seek') meter = Math.max(0, meter - 26 * dt);
    if (phase === 'seek' && anyChase && inBase()) winMap(true);
}
var hudCache = { t: '', m: -1, c: '' };
function updateHUD() {
    var t = Math.max(0, Math.ceil(phaseT));
    var label = (phase === 'hide' ? 'HIDE ' : '') + Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
    if (hudCache.t !== label) { $('hud-timer').textContent = label; hudCache.t = label; }
    var mv = Math.round(meter);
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
function updateRoofs() {
    roofFades.forEach(function (rf) {
        var inside = L.pointInRect(playerPos.x, playerPos.z, rf.house, 0.5);
        var target = inside ? 0.10 : 1;
        rf.cur += (target - rf.cur) * 0.18;
        rf.mats.forEach(function (m) { m.transparent = rf.cur < 0.99; m.opacity = rf.cur; });
    });
}

/* ---------------- main loop ---------------- */
var errShown = false;
function loop() {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, clock.getDelta());
    var t = clock.elapsedTime;
    potTops.forEach(function (d, i) { d.position.y = 2.3 + Math.sin(t * 2.4 + i) * 0.22; });
    if (screen === 'game' && map) {
        if (!paused && phase !== 'won' && phase !== 'lost') {
            updatePlayer(dt);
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
        updateRoofs();
    }
    renderer.render(scene, camera);
}
/* a gentle title-screen backdrop: spin around map 1 */
map = L.genMap(0, 0);
buildWorld(map);
player = makePerson(map.theme.ground, '#0B7A55');
player.position.set(map.spawn.x, 0, map.spawn.z);
scene.add(player);
playerPos = { x: map.spawn.x, z: map.spawn.z };
camera.position.set(map.spawn.x + 16, 10, map.spawn.z + 16);
camera.lookAt(map.spawn.x, 1, map.spawn.z);
loop();

/* ---------------- test hooks ---------------- */
window.PoragGame = {
    state: function () {
        return { screen: screen, phase: phase, meter: Math.round(meter), mapGi: mapGi,
                 player: { x: Math.round(playerPos.x * 10) / 10, z: Math.round(playerPos.z * 10) / 10, color: playerColor },
                 blended: map ? playerBlended() : false,
                 seekers: seekers.map(function (s) { return { x: Math.round(s.pos.x), z: Math.round(s.pos.z), state: s.state }; }),
                 houses: map ? map.houses.length : 0, unlocked: save.unlocked, stars: save.stars };
    },
    start: function (gi) { startMap(gi); },
    skipHide: function () { if (phase === 'hide') { phase = 'seek'; phaseT = SEEK_TIME; } },
    teleport: function (x, z) { playerPos.x = x; playerPos.z = z; },
    setColor: function (c) { playerColor = c; if (player) player.userData.bodyMat.color.set(c); },
    paint: function () { doPaint(); }
};
