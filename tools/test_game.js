// Runtime smoke test for game.js: stubs DOM + THREE with permissive fakes,
// boots the real game, starts a map, plays simulated frames, checks flow.
const fs = require('fs'), vm = require('vm');

function fakeCtx() {
    return new Proxy({}, { get: (t, k) => (k === 'canvas' ? {} : function () {}) });
}
function fakeEl() {
    const el = {
        children: [], style: {}, textContent: '', innerHTML: '',
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild(c) { this.children.push(c); return c; },
        addEventListener() {}, getContext: () => fakeCtx(),
        width: 0, height: 0
    };
    return el;
}
const elements = {};
const documentStub = {
    getElementById: (id) => elements[id] || (elements[id] = fakeEl()),
    createElement: () => fakeEl(),
    addEventListener() {}, hidden: false
};
class V3 { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
class Obj3 {
    constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(); this.children = []; this.userData = {}; }
    add(c) { this.children.push(c); } remove(c) {}
}
class Color { constructor(c) { this.c = c; } set(c) { this.c = c; } }
class Mat { constructor(o) { Object.assign(this, o || {}); this.color = new Color(); } clone() { return new Mat(); } }
class Tex { constructor() { this.repeat = { set() {} }; } clone() { return new Tex(); } }
const THREE = {
    WebGLRenderer: class { constructor() { this.domElement = fakeEl(); } setPixelRatio() {} setSize() {} render() {} },
    Scene: class extends Obj3 { constructor() { super(); this.background = null; this.fog = null; } },
    PerspectiveCamera: class extends Obj3 { lookAt() {} updateProjectionMatrix() {} },
    HemisphereLight: class extends Obj3 {}, DirectionalLight: class extends Obj3 {},
    CanvasTexture: class extends Tex {}, RepeatWrapping: 1,
    MeshLambertMaterial: Mat, MeshBasicMaterial: Mat,
    BoxGeometry: class {}, PlaneGeometry: class {}, CircleGeometry: class {},
    CylinderGeometry: class {}, ConeGeometry: class {}, IcosahedronGeometry: class {},
    SphereGeometry: class {}, ShapeGeometry: class {},
    Shape: class { moveTo() {} lineTo() {} },
    Group: Obj3, Mesh: class extends Obj3 { constructor(g, m) { super(); this.geometry = g; this.material = m; } }, Color: Color,
    Fog: class {}, Clock: class { constructor() { this.elapsedTime = 0; } getDelta() { this.elapsedTime += 0.016; return 0.016; } },
    AdditiveBlending: 1, DoubleSide: 1
};
let rafCb = null;
const sandbox = {
    console, setTimeout, clearTimeout, Math, JSON,
    innerWidth: 1600, innerHeight: 720, devicePixelRatio: 2,
    document: documentStub, THREE: THREE,
    localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener() {}
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname + '/../web/logic.js', 'utf8'), sandbox, { filename: 'logic.js' });
vm.runInContext(fs.readFileSync(__dirname + '/../web/game.js', 'utf8'), sandbox, { filename: 'game.js' });

let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL:', m); } else console.log('ok:', m); }
function frames(n) { for (let i = 0; i < n; i++) { const cb = rafCb; rafCb = null; if (!cb) throw new Error('rAF chain broken'); cb(); } }

frames(5);
let st = sandbox.PoragGame.state();
ok(st.screen === 'title', 'boots to title screen');
sandbox.PoragGame.start(0);
frames(5);
st = sandbox.PoragGame.state();
ok(st.screen === 'game' && st.phase === 'hide', 'map 1 starts in hide phase');
ok(st.houses >= 5, 'map has houses: ' + st.houses);
ok(st.seekers.length === 1, 'map 1 has 1 seeker');
// paint: stand on the carpet of house 0? use a pot instead: teleport near first pot via map data not exposed;
// use floor zone: teleport into house centre (floor) then paint
sandbox.PoragGame.skipHide();
frames(120);   // 2 seconds of seek phase: seeker must patrol (move from post)
st = sandbox.PoragGame.state();
ok(st.phase === 'seek', 'seek phase runs');
const s0 = st.seekers[0];
ok(s0.x !== 65 || s0.z !== -65, 'seeker patrols away from post: ' + JSON.stringify(s0));
// run a full seek duration worth of frames in chunks to check win flow on map 0
// (player stands at spawn/base area blended with ground colour)
sandbox.PoragGame.setColor('#6FA84C');
let won = false;
for (let i = 0; i < 60 * 95; i++) { frames(1); if (sandbox.PoragGame.state().phase === 'won') { won = true; break; } if (sandbox.PoragGame.state().phase === 'lost') break; }
st = sandbox.PoragGame.state();
console.log('end state:', JSON.stringify(st));
ok(won, 'player can win map 1 by surviving (or escaping)');
// start a late map with 3 seekers
sandbox.PoragGame.start(49);
frames(10);
st = sandbox.PoragGame.state();
ok(st.seekers.length === 3, 'map 50 has 3 seekers');
ok(st.houses >= 5, 'map 50 has houses: ' + st.houses);
console.log(fails === 0 ? 'ALL GAME SMOKE TESTS PASSED' : fails + ' FAILURES');
process.exitCode = fails ? 1 : 0;
