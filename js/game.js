/* =========================================================
   ZONE ZERO — Game Runtime
   A complete single-player battle royale FPS.
   Three.js r149 + vanilla JS. No build step, no external assets.
   ========================================================= */
(function () {
  'use strict';

  const T = THREE;
  const $ = function (id) { return document.getElementById(id); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const rand = function (a, b) { return a + Math.random() * (b - a); };
  const damp = function (a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); };
  const TAU = Math.PI * 2;
  const sleep = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  const pad2 = function (n) { return String(n).padStart(2, '0'); };
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function angleDelta(a, b) {
    let d = (b - a + Math.PI) % TAU;
    if (d < 0) d += TAU;
    return d - Math.PI;
  }
  function lerpAngle(a, b, t) { return a + angleDelta(a, b) * t; }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  const params = new URLSearchParams(location.search);
  const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
  let touchMode = params.has('touch') || !!coarse;

  /* =========================================================
     DATA
     ========================================================= */
  const WEAPONS = {
    m416: {
      id: 'm416', name: 'M416', kind: '突击步枪', ammoName: '5.56', magSize: 30, fireRate: 720, auto: true,
      damage: 25, pellets: 1, reloadTime: 2.15, spreadHip: 0.026, spreadAds: 0.0062, recoilV: 0.012, recoilH: 0.0065,
      adsFov: 54, range: 190, headMult: 1.65, scoped: false, pickupAmmo: 60, alertRange: 42, bolt: false,
      vmPos: [0.235, -0.225, -0.4], adsPos: [0, -0.09, -0.47], sound: 'm416'
    },
    akm: {
      id: 'akm', name: 'AKM', kind: '突击步枪', ammoName: '7.62', magSize: 30, fireRate: 600, auto: true,
      damage: 35, pellets: 1, reloadTime: 2.5, spreadHip: 0.031, spreadAds: 0.0082, recoilV: 0.019, recoilH: 0.009,
      adsFov: 54, range: 190, headMult: 1.65, scoped: false, pickupAmmo: 60, alertRange: 46, bolt: false,
      vmPos: [0.235, -0.225, -0.4], adsPos: [0, -0.106, -0.47], sound: 'akm'
    },
    ump: {
      id: 'ump', name: 'UMP45', kind: '冲锋枪', ammoName: '9mm', magSize: 25, fireRate: 650, auto: true,
      damage: 23, pellets: 1, reloadTime: 2.0, spreadHip: 0.019, spreadAds: 0.006, recoilV: 0.009, recoilH: 0.0055,
      adsFov: 58, range: 120, headMult: 1.6, scoped: false, pickupAmmo: 50, alertRange: 30, bolt: false,
      vmPos: [0.23, -0.23, -0.4], adsPos: [0, -0.102, -0.47], sound: 'ump'
    },
    kar98: {
      id: 'kar98', name: 'Kar98K', kind: '栓动狙击步枪', ammoName: '7.62', magSize: 5, fireRate: 48, auto: false,
      damage: 88, pellets: 1, reloadTime: 3.05, spreadHip: 0.045, spreadAds: 0.0005, recoilV: 0.047, recoilH: 0.01,
      adsFov: 25, range: 280, headMult: 1.65, scoped: true, pickupAmmo: 20, alertRange: 65, bolt: true,
      vmPos: [0.235, -0.225, -0.4], adsPos: [0, -0.106, -0.44], sound: 'kar98'
    },
    s686: {
      id: 's686', name: 'S686', kind: '双管霰弹枪', ammoName: '12号', magSize: 2, fireRate: 150, auto: false,
      damage: 13, pellets: 8, reloadTime: 2.35, spreadHip: 0.085, spreadAds: 0.064, recoilV: 0.036, recoilH: 0.014,
      adsFov: 66, range: 36, headMult: 1.25, scoped: false, pickupAmmo: 12, alertRange: 38, bolt: false, falloff: true,
      vmPos: [0.235, -0.225, -0.4], adsPos: [0, -0.086, -0.47], sound: 's686'
    },
    p92: {
      id: 'p92', name: 'P92', kind: '手枪', ammoName: '9mm', magSize: 15, fireRate: 380, auto: false,
      damage: 22, pellets: 1, reloadTime: 1.65, spreadHip: 0.02, spreadAds: 0.008, recoilV: 0.015, recoilH: 0.008,
      adsFov: 61, range: 90, headMult: 1.6, scoped: false, pickupAmmo: 30, alertRange: 24, bolt: false, sidearm: true,
      vmPos: [0.21, -0.2, -0.38], adsPos: [0, -0.076, -0.43], sound: 'p92'
    }
  };

  const LOOT_TYPES = {
    akm: { kind: 'weapon', weapon: 'akm', name: 'AKM 突击步枪', color: '#ffb55c', rarity: 'legendary' },
    ump: { kind: 'weapon', weapon: 'ump', name: 'UMP45 冲锋枪', color: '#ffb55c', rarity: 'legendary' },
    kar98: { kind: 'weapon', weapon: 'kar98', name: 'Kar98K 狙击步枪', color: '#ffcf6e', rarity: 'legendary' },
    s686: { kind: 'weapon', weapon: 's686', name: 'S686 双管霰弹枪', color: '#ffb55c', rarity: 'legendary' },
    ammo556: { kind: 'ammo', ammo: '5.56', amount: 30, name: '5.56mm 弹药 ×30', color: '#d9d3b5' },
    ammo762: { kind: 'ammo', ammo: '7.62', amount: 20, name: '7.62mm 弹药 ×20', color: '#d9d3b5' },
    ammo9: { kind: 'ammo', ammo: '9mm', amount: 30, name: '9mm 弹药 ×30', color: '#d9d3b5' },
    ammo12: { kind: 'ammo', ammo: '12号', amount: 6, name: '12号霰弹 ×6', color: '#d9d3b5' },
    bandage: { kind: 'med', item: 'bandage', amount: 2, name: '绷带 ×2', color: '#8ee56c' },
    firstaid: { kind: 'med', item: 'firstaid', amount: 1, name: '急救包', color: '#8ee56c' },
    energy: { kind: 'med', item: 'energy', amount: 1, name: '能量饮料', color: '#84d8ff' },
    vest: { kind: 'armor', armor: 'vest', name: '二级防弹衣', color: '#68baff' },
    helmet: { kind: 'armor', armor: 'helmet', name: '二级头盔', color: '#68baff' }
  };
  const STARTER_LOOT = [
    { x: 14.1, z: 27.0, type: 'vest' },
    { x: 11.7, z: 27.2, type: 'ump' },
    { x: 16.0, z: 28.3, type: 'firstaid' },
    { x: 15.2, z: 28.8, type: 'helmet' }
  ];
  const LOOT_POOL = [
    'akm', 'akm', 'ump', 'ump', 'kar98', 'kar98', 's686', 's686',
    'vest', 'vest', 'vest', 'helmet', 'helmet', 'helmet',
    'firstaid', 'firstaid', 'firstaid', 'firstaid', 'energy', 'energy', 'energy',
    'bandage', 'bandage', 'bandage', 'bandage', 'bandage',
    'ammo762', 'ammo762', 'ammo762', 'ammo556', 'ammo556', 'ammo9', 'ammo9', 'ammo9', 'ammo12', 'ammo12', 'ammo762', 'ammo556'
  ];
  const BOT_NAMES = ['孤狼', '夜枭', '北风', '铁幕', '猎隼', '渡鸦', '零度', '山鬼', '赤狐', '沙暴', '白狼', '无声', '破晓', '游隼', '荒原', '冷锋', '暮色', '黑曜', '霜刃', '雷鸣', '灰烬', '长弓', '独行者', '青岚'];
  const BOT_JACKETS = [0x4f5940, 0x5e4b34, 0x3c433a, 0x6b5d45, 0x454f4a, 0x5e4e3d, 0x3d4c47, 0x665a3f];
  const PHASES = [
    { wait: 38, shrink: 26, r: 68, cx: -5, cz: 9 },
    { wait: 24, shrink: 22, r: 42, cx: 12, cz: -1 },
    { wait: 18, shrink: 18, r: 22, cx: 8, cz: 14 },
    { wait: 12, shrink: 14, r: 6.5, cx: 8, cz: 14 }
  ];
  const PLAYER_START = { x: 13, z: 30 };
  const BASE_FOV = 76;
  const AMP = 0.0021;
  const MAP_MINI = { w: 360, h: 360, scale: 360 / 236, cx: 0, cz: 0, radius: 174 };
  const MAP_LOBBY = { w: 520, h: 300, scale: 300 / 138, cx: -1, cz: 2 };

  const LOOT_DROP_MAP = { '5.56': 'ammo556', '7.62': 'ammo762', '9mm': 'ammo9', '12号': 'ammo12' };
  const ENEMY_WEAPON_POOL = ['m416', 'akm', 'ump', 'm416', 'akm', 'ump', 'kar98', 's686', 'm416', 'akm'];

  /* =========================================================
     DOM
     ========================================================= */
  const dom = {};
  [
    'app', 'gameCanvas', 'loadingScreen', 'loadingBar', 'loadingPct', 'loadingSub', 'lobby', 'lobbyRadar', 'briefTimeline', 'onlineCount',
    'brandLink', 'startBtn', 'howtoBtn', 'lobbyHowtoBtn', 'lobbySoundBtn', 'skipDropBtn', 'dropOverlay', 'dropAlt', 'dropSpeed',
    'hud', 'hudSoundBtn', 'pauseBtn', 'aliveCount', 'killCount', 'compassStrip', 'compassBearing', 'outsideWarning', 'outsideDps',
    'minimap', 'minimapCoords', 'zonePanel', 'zonePhase', 'zoneStatus', 'zoneTimer', 'zoneBar', 'killfeed', 'crosshair', 'hitmarker',
    'damageDir', 'pickupPrompt', 'pickupName', 'actionProgress', 'progressLabel', 'progressTime', 'progressBar', 'centerBanner',
    'bannerSub', 'bannerTitle', 'scopeHint', 'rankNum', 'vitalStatus', 'hpFill', 'boostFill', 'hpNum', 'gearVest', 'gearHelmet',
    'gearBandage', 'gearFirstaid', 'gearEnergy', 'bandageCount', 'firstaidCount', 'energyCount', 'slotPrimary', 'slotSecondary',
    'slotPrimaryName', 'slotSecondaryName', 'weaponType', 'fireMode', 'ammoMag', 'ammoReserve', 'ammoWeapon', 'reloadHint', 'healHint',
    'touchControls', 'lookZone', 'joystick', 'joystickKnob', 'touchPickup', 'touchHeal', 'touchCrouch', 'touchJump', 'touchReload',
    'touchAim', 'touchSwitch', 'touchFire', 'pauseMenu', 'resumeBtn', 'pauseHowtoBtn', 'leaveMatchBtn', 'howtoModal', 'howtoCloseBtn',
    'howtoGotitBtn', 'resultScreen', 'resultKicker', 'resultRank', 'resultTitle', 'resultSub', 'resultKills', 'resultDamage',
    'resultAccuracy', 'resultTime', 'playAgainBtn', 'backLobbyBtn', 'toastStack', 'rotateNotice', 'rotateDismiss',
    'fxZone', 'fxDamage', 'fxHeal', 'fxScope'
  ].forEach(function (id) { dom[id] = $(id); });

  const txCache = new WeakMap();
  const styleCache = new WeakMap();
  const classCache = new WeakMap();
  const stringCache = new Map();
  function setText(el, value) {
    if (!el) return;
    value = String(value);
    if (txCache.get(el) !== value) { el.textContent = value; txCache.set(el, value); }
  }
  function setWidth(el, pct) {
    if (!el) return;
    const v = clamp(pct, 0, 100).toFixed(1) + '%';
    if (styleCache.get(el) !== v) { el.style.width = v; styleCache.set(el, v); }
  }
  function setClass(el, value) {
    if (!el) return;
    if (classCache.get(el) !== value) { el.className = value; classCache.set(el, value); }
  }
  function setStyleVar(el, name, value) {
    if (!el) return;
    const key = (el.id || 'el') + name;
    if (stringCache.get(key) !== value) { el.style.setProperty(name, value); stringCache.set(key, value); }
  }

  /* =========================================================
     STATE
     ========================================================= */
  const input = {
    fwd: false, back: false, left: false, right: false, sprint: false,
    fire: false, ads: false, adsTouch: false, sprintTouch: false,
    joyX: 0, joyY: 0, lookId: null, lookX: 0, lookY: 0,
    joyId: null, fireId: null, loaded: false
  };

  function makePlayer() {
    return {
      x: PLAYER_START.x, z: PLAYER_START.z, yaw: 0, pitch: 0, camY: 0, velX: 0, velZ: 0,
      hp: 100, alive: true, vest: 0, helmet: 0, bandage: 2, firstaid: 1, energy: 0,
      weapons: { primary: { id: 'm416', mag: 30 }, secondary: { id: 'p92', mag: 15 } },
      ammo: { '5.56': 120, '7.62': 0, '9mm': 45, '12号': 6 },
      slot: 'primary', reload: null, switching: null, healing: null, fireCooldown: 0, boltTimer: 0,
      adsT: 0, sprintT: 0, crouchT: 0, crouching: false, jumpY: 0, jumpVel: 0,
      gunKick: 0, viewKick: 0, bloom: 0, stepAcc: 0, bobPhase: 0, moveAmt: 0, moveSpeed: 0,
      sprinting: false, boostTime: 0, outside: false, lastHurtTime: -10, lastShotTime: -10,
      fovCurrent: BASE_FOV, roll: 0, reloadFlagIn: false, reloadFlagCock: false, healingTick: 0
    };
  }

  const state = {
    mode: 'loading', paused: false, modalOpen: false, touchMode: touchMode,
    time: 0, lastFrame: 0, matchTime: 0, matchId: 0, timers: new Set(),
    dropT: 0, dropDuration: 2.9, dropDone: false, dropStartY: 0, dropSpeedValue: 0, dropSkipped: false,
    alive: 0, totalPlayers: 24, kills: 0, skirmishTimer: 8, shots: 0, hits: 0, damageDealt: 0,
    finishing: false, result: null, endTimer: null, bannerTimer: null, outsideWarned: false,
    zoneDps: 4, nearLoot: null, pointerLocked: false, hadLock: false, started: false,
    hitmarkerTimer: null, damageFxTimer: null, boundaryCooldown: 0, deathCause: '', hpHiddenUntil: 0,
    respawnCount: 0, enemyId: 0,
    player: makePlayer(),
    zone: { x: 0, z: 0, r: 105, phase: 0, stage: 'wait', timer: PHASES[0].wait, startR: 105, startX: 0, startZ: 0, dps: 4 },
    enemies: [], loots: [], tracers: [], particles: [], lootSeq: 0,
    cameraShake: 0
  };

  /* =========================================================
     THREE OBJECTS
     ========================================================= */
  let renderer, scene, camera, world, dynamicGroup, fxGroup, vmRoot, muzzleLight;
  let vmModels = {}, vmFlash = null, vmFlashTime = 0, vmRootBaseVis = true;
  let enemyAssets = null, enemyFlashMat = null, alertIconTex = null;
  let mapMini = null, mapLobby = null, miniCtx = null, lobbyCtx = null;
  let tracerGeoBase = null, particleTexture = null, flashTexture = null, beamTexture = null;
  let lobbySweep = 0, lobbyStep = 0, hudFrameSkip = 0, minimapFrame = 0;

  /* =========================================================
     BOOT
     ========================================================= */
  function setLoading(pct, label) {
    if (dom.loadingBar) dom.loadingBar.style.width = pct + '%';
    if (dom.loadingPct) dom.loadingPct.textContent = pct + '%';
    if (label && dom.loadingSub) dom.loadingSub.textContent = label;
  }

  async function boot() {
    try {
      setLoading(12, '正在唤醒渲染核心 · WEBGL');
      await sleep(40);
      applyTouchMode(touchMode, true);
      initEngine();
      setLoading(42, '正在生成灰港禁区 · TERRAIN');
      await sleep(40);
      initWorld();
      setLoading(72, '正在部署作战单位 · DEPLOYING');
      await sleep(40);
      initEnemyAssets();
      initFx();
      buildCompass();
      buildStaticMaps();
      bindEvents();
      setLoading(94, '正在校准瞄具 · READY');
      await sleep(60);
      setLoading(100, '接入完成 · WELCOME TO GREYHARBOR');
      await sleep(260);
      dom.loadingScreen.classList.add('done');
      state.mode = 'lobby';
      state.lastFrame = performance.now();
      updateSoundButtons();
      requestAnimationFrame(frame);
    } catch (err) {
      console.error(err);
      showFatal(err);
    }
  }

  function showFatal(err) {
    if (dom.loadingScreen) {
      dom.loadingScreen.classList.remove('done');
      dom.loadingScreen.classList.add('fatal');
      if (dom.loadingSub) dom.loadingSub.textContent = '启动失败：' + (err && err.message ? err.message : '浏览器可能未开启 WebGL');
      const bar = dom.loadingBar; if (bar) { bar.style.background = '#ff5648'; bar.style.width = '100%'; }
      const pct = dom.loadingPct; if (pct) pct.textContent = 'WEBGL REQUIRED';
    }
  }

  function initEngine() {
    // Treat hex colours as sRGB and convert them into linear working space (r149 legacy mode is off by default).
    if (T.ColorManagement) T.ColorManagement.legacyMode = false;
    renderer = new T.WebGLRenderer({ canvas: dom.gameCanvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchMode ? 1.35 : 1.6));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.045, 650);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    dynamicGroup = new T.Group(); dynamicGroup.name = 'Dynamic'; scene.add(dynamicGroup);
    fxGroup = new T.Group(); fxGroup.name = 'FX'; scene.add(fxGroup);
    vmRoot = new T.Group(); vmRoot.name = 'ViewModel'; camera.add(vmRoot);
    muzzleLight = new T.PointLight(0xffbb70, 0, 6, 2); muzzleLight.position.set(0.15, -0.05, -0.85); camera.add(muzzleLight);
    makeSharedTextures();
    buildViewmodels();
  }

  function initWorld() {
    world = ZZWorld.create(scene, renderer, touchMode || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
    world.zoneMesh.visible = false; world.zoneRing.visible = false;
    dynamicGroup.visible = false;
    miniCtx = dom.minimap.getContext('2d');
    lobbyCtx = dom.lobbyRadar.getContext('2d');
  }

  function applyTouchMode(value, silent) {
    touchMode = !!value;
    state.touchMode = touchMode;
    document.body.classList.toggle('is-touch', touchMode);
    if (!silent && world) { /* renderer pixel ratio is kept from boot for stability */ }
    [dom.lobbySoundBtn, dom.hudSoundBtn].forEach(function (b) { if (b) { /* noop */ } });
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchMode ? 1.35 : 1.6));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* =========================================================
     SHARED FX TEXTURES
     ========================================================= */
  function makeSharedTextures() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.28, 'rgba(255,255,255,.85)');
    gr.addColorStop(0.62, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    particleTexture = new T.CanvasTexture(c);

    const f = document.createElement('canvas'); f.width = 128; f.height = 128;
    const fg = f.getContext('2d'); fg.translate(64, 64);
    const fgr = fg.createRadialGradient(0, 0, 0, 0, 0, 60);
    fgr.addColorStop(0, 'rgba(255,250,215,1)'); fgr.addColorStop(0.18, 'rgba(255,213,126,.98)');
    fgr.addColorStop(0.45, 'rgba(255,136,52,.55)'); fgr.addColorStop(1, 'rgba(255,90,10,0)');
    fg.fillStyle = fgr;
    for (let i = 0; i < 8; i++) {
      fg.save(); fg.rotate(i * Math.PI / 4 + (i % 2) * 0.2);
      fg.beginPath(); fg.moveTo(0, -7); fg.lineTo(60, 0); fg.lineTo(0, 7); fg.closePath(); fg.fill(); fg.restore();
    }
    fg.beginPath(); fg.arc(0, 0, 15, 0, TAU); fg.fill();
    flashTexture = new T.CanvasTexture(f);

    const b = document.createElement('canvas'); b.width = 64; b.height = 256;
    const bg = b.getContext('2d');
    const bgr = bg.createLinearGradient(0, 0, 0, 256);
    bgr.addColorStop(0, 'rgba(255,255,255,0)'); bgr.addColorStop(0.24, 'rgba(255,255,255,.28)');
    bgr.addColorStop(0.6, 'rgba(255,255,255,.9)'); bgr.addColorStop(0.86, 'rgba(255,255,255,.48)'); bgr.addColorStop(1, 'rgba(255,255,255,0)');
    bg.fillStyle = bgr; bg.fillRect(0, 0, 64, 256);
    bg.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < 64; x += 8) { bg.fillStyle = 'rgba(0,0,0,.24)'; bg.fillRect(x, 0, 1, 256); }
    beamTexture = new T.CanvasTexture(b);
  }

  /* =========================================================
     VIEWMODELS
     ========================================================= */
  function buildViewmodels() {
    const mats = {
      metal: new T.MeshStandardMaterial({ color: 0x1d2324, roughness: 0.64, metalness: 0.38 }),
      dark: new T.MeshStandardMaterial({ color: 0x0c1011, roughness: 0.56, metalness: 0.32 }),
      polymer: new T.MeshStandardMaterial({ color: 0x212725, roughness: 0.9, metalness: 0.04 }),
      tan: new T.MeshStandardMaterial({ color: 0x37352a, roughness: 0.88, metalness: 0.04 }),
      tanDark: new T.MeshStandardMaterial({ color: 0x26261f, roughness: 0.9, metalness: 0.04 }),
      wood: new T.MeshStandardMaterial({ color: 0x6f3d1d, roughness: 0.74, metalness: 0.03 }),
      woodDark: new T.MeshStandardMaterial({ color: 0x3d2110, roughness: 0.84, metalness: 0.03 }),
      accent: new T.MeshStandardMaterial({ color: 0x9ab535, roughness: 0.7, metalness: 0.1 }),
      lens: new T.MeshStandardMaterial({ color: 0x145060, emissive: 0x0a4658, emissiveIntensity: 0.4, roughness: 0.08, metalness: 0.55, transparent: true, opacity: 0.46, depthWrite: false }),
      reticle: new T.MeshStandardMaterial({ color: 0xff7a52, emissive: 0xff4a28, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.1 }),
      scopeLens: new T.MeshStandardMaterial({ color: 0x1c3b55, emissive: 0x0d2d43, emissiveIntensity: 0.7, roughness: 0.08, metalness: 0.85 }),
      brass: new T.MeshStandardMaterial({ color: 0xc4984c, roughness: 0.4, metalness: 0.85 }),
      glove: new T.MeshStandardMaterial({ color: 0x3e4237, roughness: 0.95 })
    };
    function add(parent, geo, mat, x, y, z, rx, ry, rz) {
      const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.castShadow = false; m.receiveShadow = false; parent.add(m); return m;
    }
    function bx(parent, w, h, d, mat, x, y, z, rx, ry, rz) { return add(parent, new T.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); }
    function cyl(parent, r1, r2, len, mat, x, y, z, rx, ry, rz, seg) {
      const geo = new T.CylinderGeometry(r1, r2, len, seg || 12);
      return add(parent, geo, mat, x, y, z, rx, ry, rz);
    }
    function zCyl(parent, r1, r2, len, mat, x, y, z, seg) {
      const geo = new T.CylinderGeometry(r1, r2, len, seg || 12); geo.rotateX(Math.PI / 2);
      return add(parent, geo, mat, x, y, z);
    }
    function xCyl(parent, r1, r2, len, mat, x, y, z, seg) {
      const geo = new T.CylinderGeometry(r1, r2, len, seg || 12); geo.rotateZ(Math.PI / 2);
      return add(parent, geo, mat, x, y, z);
    }
    function makeOptic(parent, x, y, z, mats, larger) {
      const s = larger ? 1.15 : 1;
      bx(parent, 0.044, 0.022, 0.085, mats.dark, x, y, z);
      // open reflex hood: two posts, a top bridge and a thin tinted glass pane
      bx(parent, 0.008, 0.036 * s, 0.052, mats.dark, x - 0.024 * s, y + 0.038, z);
      bx(parent, 0.008, 0.036 * s, 0.052, mats.dark, x + 0.024 * s, y + 0.038, z);
      bx(parent, 0.056 * s, 0.008, 0.054, mats.dark, x, y + 0.058 * s, z);
      bx(parent, 0.039 * s, 0.026 * s, 0.0035, mats.lens, x, y + 0.036, z + 0.022);
      bx(parent, 0.0045, 0.0045, 0.002, mats.reticle, x, y + 0.036, z + 0.0245);
      bx(parent, 0.015, 0.008, 0.04, mats.polymer, x, y + 0.014, z - 0.024);
      bx(parent, 0.044, 0.006, 0.012, mats.tan, x, y + 0.062 * s, z - 0.018);
    }

    // ---- M416 ----
    vmModels.m416 = new T.Group();
    (function (g) {
      bx(g, 0.082, 0.095, 0.33, mats.metal, 0, 0, 0.03);
      bx(g, 0.048, 0.02, 0.33, mats.dark, 0, 0.058, 0.02);
      bx(g, 0.074, 0.074, 0.27, mats.tanDark, 0, 0.007, -0.27);
      bx(g, 0.079, 0.014, 0.1, mats.tan, 0, 0.01, -0.34);
      zCyl(g, 0.014, 0.014, 0.31, mats.dark, 0, 0.023, -0.53, 10);
      zCyl(g, 0.023, 0.026, 0.1, mats.dark, 0, 0.023, -0.7, 10);
      zCyl(g, 0.031, 0.031, 0.03, mats.accent, 0, 0.023, -0.755, 10);
      bx(g, 0.062, 0.105, 0.2, mats.polymer, 0, -0.015, 0.285, 0.025);
      bx(g, 0.074, 0.132, 0.026, mats.dark, 0, -0.022, 0.397);
      bx(g, 0.03, 0.025, 0.11, mats.polymer, 0, 0.034, 0.24);
      bx(g, 0.056, 0.13, 0.068, mats.polymer, 0, -0.1, 0.095, 0.24);
      bx(g, 0.052, 0.19, 0.082, mats.metal, 0, -0.132, -0.025, -0.11);
      bx(g, 0.056, 0.025, 0.09, mats.dark, 0, -0.232, -0.034, -0.11);
      zCyl(g, 0.022, 0.022, 0.105, mats.dark, 0, -0.08, -0.285, 10);
      bx(g, 0.018, 0.09, 0.018, mats.metal, 0.048, 0.02, -0.06);
      bx(g, 0.025, 0.018, 0.055, mats.dark, 0.047, 0.04, 0.05);
      bx(g, 0.012, 0.012, 0.095, mats.dark, 0, -0.075, 0.01);
      makeOptic(g, 0, 0.068, -0.012, mats, true);
    })(vmModels.m416);

    // ---- AKM ----
    vmModels.akm = new T.Group();
    (function (g) {
      bx(g, 0.078, 0.096, 0.32, mats.metal, 0, 0, 0.03);
      bx(g, 0.062, 0.04, 0.28, mats.dark, 0, 0.062, 0.02);
      bx(g, 0.078, 0.076, 0.245, mats.wood, 0, 0.002, -0.255);
      bx(g, 0.054, 0.036, 0.2, mats.woodDark, 0, 0.062, -0.245);
      zCyl(g, 0.014, 0.014, 0.33, mats.dark, 0, 0.025, -0.52, 10);
      zCyl(g, 0.017, 0.017, 0.21, mats.dark, 0, 0.065, -0.4, 10);
      zCyl(g, 0.025, 0.028, 0.09, mats.dark, 0, 0.025, -0.705, 10);
      bx(g, 0.015, 0.058, 0.025, mats.dark, 0, 0.064, -0.655);
      bx(g, 0.069, 0.115, 0.24, mats.wood, 0, -0.012, 0.31, 0.035);
      bx(g, 0.076, 0.132, 0.028, mats.dark, 0, -0.022, 0.435);
      bx(g, 0.056, 0.13, 0.066, mats.woodDark, 0, -0.1, 0.1, 0.25);
      bx(g, 0.054, 0.15, 0.084, mats.metal, 0, -0.115, -0.025, -0.14);
      bx(g, 0.052, 0.135, 0.078, mats.metal, 0, -0.225, 0.0, -0.38);
      bx(g, 0.06, 0.022, 0.085, mats.dark, 0, -0.296, -0.018, -0.38);
      bx(g, 0.024, 0.025, 0.055, mats.dark, 0.048, 0.04, 0.05);
      makeOptic(g, 0, 0.088, -0.01, mats, false);
    })(vmModels.akm);

    // ---- UMP45 ----
    vmModels.ump = new T.Group();
    (function (g) {
      bx(g, 0.085, 0.108, 0.3, mats.polymer, 0, 0, 0.02);
      bx(g, 0.07, 0.036, 0.34, mats.dark, 0, 0.064, -0.015);
      bx(g, 0.067, 0.064, 0.24, mats.polymer, 0, -0.004, -0.25);
      zCyl(g, 0.016, 0.016, 0.16, mats.dark, 0, 0.025, -0.42, 10);
      zCyl(g, 0.033, 0.035, 0.25, mats.dark, 0, 0.025, -0.55, 12);
      zCyl(g, 0.036, 0.036, 0.018, mats.accent, 0, 0.025, -0.67, 12);
      bx(g, 0.062, 0.09, 0.18, mats.polymer, 0, -0.005, 0.275, 0.015);
      bx(g, 0.078, 0.142, 0.026, mats.dark, 0, -0.02, 0.37);
      bx(g, 0.025, 0.055, 0.11, mats.dark, 0, 0.035, 0.24);
      bx(g, 0.052, 0.13, 0.064, mats.polymer, 0, -0.098, 0.1, 0.24);
      bx(g, 0.052, 0.225, 0.072, mats.polymer, 0, -0.152, -0.03, -0.06);
      bx(g, 0.056, 0.022, 0.078, mats.dark, 0, -0.264, -0.044, -0.06);
      bx(g, 0.05, 0.085, 0.07, mats.polymer, 0, -0.085, -0.285);
      bx(g, 0.02, 0.065, 0.045, mats.dark, -0.045, 0.02, -0.04);
      makeOptic(g, 0, 0.083, 0.012, mats, false);
    })(vmModels.ump);

    // ---- Kar98K ----
    vmModels.kar98 = new T.Group();
    (function (g) {
      bx(g, 0.064, 0.108, 0.6, mats.wood, 0, -0.008, 0.1, 0.035);
      bx(g, 0.078, 0.134, 0.03, mats.dark, 0, -0.022, 0.407);
      bx(g, 0.06, 0.072, 0.4, mats.wood, 0, -0.002, -0.38, 0.03);
      bx(g, 0.074, 0.02, 0.1, mats.tanDark, 0, -0.038, -0.42);
      bx(g, 0.064, 0.078, 0.24, mats.metal, 0, 0.035, 0.01);
      zCyl(g, 0.014, 0.014, 0.46, mats.dark, 0, 0.048, -0.55, 10);
      zCyl(g, 0.022, 0.025, 0.07, mats.dark, 0, 0.048, -0.79, 10);
      bx(g, 0.015, 0.045, 0.02, mats.dark, 0, 0.083, -0.74);
      bx(g, 0.024, 0.036, 0.02, mats.metal, 0, 0.08, 0.12);
      // Scope tube, bells and mounts
      const scopeY = 0.124;
      zCyl(g, 0.032, 0.032, 0.3, mats.dark, 0, scopeY, -0.015, 14);
      zCyl(g, 0.042, 0.034, 0.07, mats.dark, 0, scopeY, -0.185, 14);
      zCyl(g, 0.04, 0.034, 0.055, mats.dark, 0, scopeY, 0.155, 14);
      zCyl(g, 0.036, 0.036, 0.006, mats.scopeLens, 0, scopeY, 0.186, 16);
      zCyl(g, 0.036, 0.036, 0.006, mats.scopeLens, 0, scopeY, -0.222, 16);
      bx(g, 0.03, 0.05, 0.034, mats.dark, 0, 0.08, -0.09);
      bx(g, 0.03, 0.05, 0.034, mats.dark, 0, 0.08, 0.075);
      bx(g, 0.028, 0.02, 0.06, mats.dark, 0, scopeY + 0.036, -0.02);
      bx(g, 0.02, 0.02, 0.02, mats.brass, 0, scopeY + 0.05, -0.02);
      // Bolt
      xCyl(g, 0.012, 0.012, 0.09, mats.metal, 0.07, 0.035, 0.105, 8);
      const knob = new T.Mesh(new T.SphereGeometry(0.024, 10, 8), mats.metal); knob.position.set(0.118, 0.035, 0.105); g.add(knob);
      bx(g, 0.012, 0.012, 0.1, mats.dark, 0, -0.078, 0.04);
    })(vmModels.kar98);

    // ---- S686 ----
    vmModels.s686 = new T.Group();
    (function (g) {
      bx(g, 0.068, 0.112, 0.36, mats.wood, 0, -0.02, 0.22, 0.06);
      bx(g, 0.078, 0.134, 0.03, mats.dark, 0, -0.03, 0.398);
      bx(g, 0.082, 0.085, 0.21, mats.metal, 0, 0.012, 0.0);
      bx(g, 0.074, 0.064, 0.23, mats.wood, 0, -0.07, -0.3, 0.04);
      zCyl(g, 0.022, 0.022, 0.56, mats.dark, -0.025, 0.036, -0.39, 10);
      zCyl(g, 0.022, 0.022, 0.56, mats.dark, 0.025, 0.036, -0.39, 10);
      zCyl(g, 0.013, 0.013, 0.1, mats.dark, -0.025, 0.036, -0.685, 10);
      zCyl(g, 0.013, 0.013, 0.1, mats.dark, 0.025, 0.036, -0.685, 10);
      bx(g, 0.022, 0.012, 0.56, mats.dark, 0, 0.061, -0.39);
      xCyl(g, 0.024, 0.024, 0.082, mats.metal, 0, 0.002, -0.11, 10);
      bx(g, 0.022, 0.042, 0.03, mats.metal, -0.022, 0.074, 0.115, -0.25);
      bx(g, 0.022, 0.042, 0.03, mats.metal, 0.022, 0.074, 0.115, -0.25);
      bx(g, 0.016, 0.018, 0.1, mats.brass, 0, 0.034, 0.02);
      bx(g, 0.012, 0.012, 0.095, mats.dark, 0, -0.072, 0.04);
      bx(g, 0.05, 0.02, 0.06, mats.metal, 0, 0.063, 0.03);
    })(vmModels.s686);

    // ---- P92 ----
    vmModels.p92 = new T.Group();
    (function (g) {
      bx(g, 0.052, 0.064, 0.235, mats.metal, 0, 0.022, -0.055);
      bx(g, 0.055, 0.022, 0.24, mats.dark, 0, 0.06, -0.06);
      zCyl(g, 0.014, 0.014, 0.075, mats.dark, 0, 0.028, -0.205, 10);
      bx(g, 0.054, 0.14, 0.076, mats.polymer, 0, -0.072, 0.038, 0.2);
      bx(g, 0.06, 0.022, 0.088, mats.dark, 0, -0.142, 0.06, 0.2);
      bx(g, 0.016, 0.018, 0.024, mats.dark, 0, 0.079, 0.05);
      bx(g, 0.014, 0.02, 0.018, mats.accent, 0, 0.079, -0.152);
      bx(g, 0.012, 0.06, 0.06, mats.dark, 0, -0.038, -0.012);
      bx(g, 0.03, 0.012, 0.045, mats.dark, 0, -0.066, -0.01);
      bx(g, 0.02, 0.008, 0.03, mats.brass, 0, 0.067, -0.075);
      xCyl(g, 0.011, 0.011, 0.028, mats.dark, 0.035, 0.045, 0.015, 8);
    })(vmModels.p92);

    const muzzleZ = { m416: -0.79, akm: -0.75, ump: -0.69, kar98: -0.84, s686: -0.75, p92: -0.255 };
    const muzzleY = { m416: 0.025, akm: 0.026, ump: 0.025, kar98: 0.048, s686: 0.036, p92: 0.028 };
    Object.keys(vmModels).forEach(function (id) {
      const g = vmModels[id];
      g.userData.muzzle = new T.Vector3(0, muzzleY[id], muzzleZ[id]);
      g.visible = false; g.position.set(0, 0, 0);
      vmRoot.add(g);
    });
    vmModels.m416.visible = true;
    vmRoot.position.set(0.255, -0.248, -0.44);
    vmRoot.scale.setScalar(0.86);
    vmFlash = new T.Sprite(new T.SpriteMaterial({ map: flashTexture, color: 0xffd28c, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
    vmFlash.scale.set(0.42, 0.42, 1); vmFlash.visible = false; vmFlash.renderOrder = 30; vmRoot.add(vmFlash);
    vmFlash.position.copy(vmModels.m416.userData.muzzle);
  }

  /* =========================================================
     ENEMY ASSETS
     ========================================================= */
  function initEnemyAssets() {
    const EG = {};
    EG.leg = new T.BoxGeometry(0.17, 0.8, 0.2); EG.leg.translate(0, -0.4, 0);
    EG.torso = new T.BoxGeometry(0.48, 0.6, 0.28);
    EG.vest = new T.BoxGeometry(0.53, 0.42, 0.33);
    EG.head = new T.SphereGeometry(0.165, 12, 9);
    EG.helmet = new T.SphereGeometry(0.195, 12, 8, 0, TAU, 0, Math.PI * 0.58);
    EG.brim = new T.BoxGeometry(0.34, 0.035, 0.24);
    EG.arm = new T.BoxGeometry(0.14, 0.5, 0.16); EG.arm.translate(0, -0.25, 0);
    EG.gunBody = new T.BoxGeometry(0.075, 0.1, 0.46);
    EG.gunBarrel = new T.BoxGeometry(0.035, 0.035, 0.34);
    EG.gunStock = new T.BoxGeometry(0.07, 0.12, 0.22);
    EG.gunMag = new T.BoxGeometry(0.05, 0.17, 0.085);
    EG.optic = new T.BoxGeometry(0.045, 0.055, 0.09);
    EG.pack = new T.BoxGeometry(0.34, 0.42, 0.18);
    EG.boot = new T.BoxGeometry(0.19, 0.13, 0.28);
    EG.goggles = new T.BoxGeometry(0.2, 0.052, 0.065);
    enemyAssets = {
      EG: EG,
      pants: new T.MeshStandardMaterial({ color: 0x30352f, roughness: 0.94 }),
      boots: new T.MeshStandardMaterial({ color: 0x1d1e1a, roughness: 0.9 }),
      vest: new T.MeshStandardMaterial({ color: 0x252d25, roughness: 0.86 }),
      skin: new T.MeshStandardMaterial({ color: 0xb98663, roughness: 0.85 }),
      helmet: new T.MeshStandardMaterial({ color: 0x3c4535, roughness: 0.82 }),
      gun: new T.MeshStandardMaterial({ color: 0x1e2424, roughness: 0.58, metalness: 0.5 }),
      pack: new T.MeshStandardMaterial({ color: 0x4a4331, roughness: 0.95 }),
      jacket: BOT_JACKETS
    };
    enemyFlashMat = new T.SpriteMaterial({ map: flashTexture, color: 0xffc276, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  }

  function buildEnemyVisual(e, idx) {
    const A = enemyAssets, EG = A.EG;
    const root = new T.Group(); const visual = new T.Group(); root.add(visual);
    const jacket = new T.MeshStandardMaterial({ color: A.jacket[idx % A.jacket.length], roughness: 0.92, emissive: 0x000000 });
    function part(geo, mat, x, y, z, rx, ry, rz, cast) {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.castShadow = cast !== false; m.receiveShadow = false; visual.add(m); return m;
    }
    const legL = part(EG.leg, A.pants, -0.13, 0.82, 0);
    const legR = part(EG.leg, A.pants, 0.13, 0.82, 0);
    part(EG.boot, A.boots, -0.13, 0.065, 0.055, 0, 0, 0, false);
    part(EG.boot, A.boots, 0.13, 0.065, 0.055, 0, 0, 0, false);
    part(EG.torso, jacket, 0, 1.14, 0);
    const vestMesh = part(EG.vest, A.vest, 0, 1.17, 0.012, 0, 0, 0, idx % 2 === 0);
    vestMesh.visible = !!e.armor;
    part(EG.head, A.skin, 0, 1.64, 0, 0, 0, 0, false);
    part(EG.goggles, A.gun, 0, 1.675, 0.128, 0, 0, 0, false);
    const helmet = part(EG.helmet, A.helmet, 0, 1.69, 0, 0, 0, 0, true);
    helmet.visible = !!e.helmet;
    if (e.pack) part(EG.pack, A.pack, 0, 1.17, -0.21, 0, 0, 0, idx % 2 === 0);
    const armL = part(EG.arm, jacket, -0.32, 1.38, 0, -1.02, 0, -0.34, idx % 3 === 0);
    const armR = part(EG.arm, jacket, 0.32, 1.38, 0, -1.02, 0, 0.34, idx % 3 === 0);
    part(EG.gunBody, A.gun, 0, 1.265, 0.37, 0, 0, 0, false);
    part(EG.gunBarrel, A.gun, 0, 1.295, 0.73, 0, 0, 0, false);
    part(EG.gunStock, A.gun, 0, 1.23, 0.11, 0, 0, 0, false);
    part(EG.gunMag, A.gun, 0, 1.14, 0.335, 0.22, 0, 0, false);
    part(EG.optic, A.gun, 0, 1.36, 0.34, 0, 0, 0, false);
    const flash = new T.Sprite(enemyFlashMat); flash.position.set(0, 1.3, 0.96); flash.scale.set(0.65, 0.65, 1); flash.visible = false; visual.add(flash);
    return { root: root, visual: visual, legL: legL, legR: legR, armL: armL, armR: armR, jacket: jacket, flash: flash, vest: vestMesh, helmet: helmet };
  }

  /* =========================================================
     FX POOLS
     ========================================================= */
  function initFx() {
    // Tracers
    tracerGeoBase = new T.BufferGeometry();
    tracerGeoBase.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3));
    for (let i = 0; i < 16; i++) {
      const geo = tracerGeoBase.clone();
      const mat = new T.LineBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
      const line = new T.Line(geo, mat); line.frustumCulled = false; line.visible = false; fxGroup.add(line);
      state.tracers.push({ line: line, life: 0, max: 0.08 });
    }
    // Particles
    for (let i = 0; i < 48; i++) {
      const mat = new T.SpriteMaterial({ map: particleTexture, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const sp = new T.Sprite(mat); sp.visible = false; sp.renderOrder = 8; fxGroup.add(sp);
      state.particles.push({ sprite: sp, mat: mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, gravity: 0, s0: 0.2, s1: 0.6, active: false });
    }
  }

  function showTracer(start, end, color, duration) {
    let pick = null, oldest = null;
    for (let i = 0; i < state.tracers.length; i++) {
      const t = state.tracers[i];
      if (t.life <= 0) { pick = t; break; }
      if (!oldest || t.life < oldest.life) oldest = t;
    }
    if (!pick) pick = oldest;
    const pos = pick.line.geometry.attributes.position;
    pos.setXYZ(0, start.x, start.y, start.z); pos.setXYZ(1, end.x, end.y, end.z); pos.needsUpdate = true;
    pick.line.material.color.setHex(color || 0xffe2a0);
    pick.max = duration || 0.075; pick.life = pick.max;
    pick.line.visible = true; pick.line.material.opacity = 0.86;
  }

  function spawnParticleBurst(pos, kind, count, dir) {
    const colors = { blood: 0xb5251d, dust: 0xc6b79b, spark: 0xffc46b, smoke: 0x999b93, glass: 0xb9dce8 };
    const additive = kind === 'spark';
    let spawned = 0;
    for (let i = 0; i < state.particles.length && spawned < count; i++) {
      const p = state.particles[i];
      if (p.active) continue;
      p.active = true; p.life = p.maxLife = rand(0.28, kind === 'smoke' ? 0.85 : 0.55);
      p.sprite.position.copy(pos);
      p.mat.map = particleTexture; p.mat.color.setHex(colors[kind] || 0xffffff);
      p.mat.blending = additive ? T.AdditiveBlending : T.NormalBlending;
      p.mat.opacity = kind === 'smoke' ? 0.4 : 0.86;
      p.mat.rotation = Math.random() * TAU;
      p.s0 = kind === 'smoke' ? rand(0.24, 0.42) : rand(0.09, 0.18);
      p.s1 = kind === 'smoke' ? rand(0.65, 1.05) : kind === 'blood' ? rand(0.3, 0.55) : rand(0.24, 0.46);
      p.sprite.scale.set(p.s0, p.s0, 1); p.sprite.visible = true;
      const a = Math.random() * TAU, sp = rand(0.3, 1.7);
      p.vx = Math.cos(a) * sp + (dir ? dir.x * rand(0.4, 1.8) : 0);
      p.vz = Math.sin(a) * sp + (dir ? dir.z * rand(0.4, 1.8) : 0);
      p.vy = rand(0.35, kind === 'smoke' ? 1.4 : 2.1) + (kind === 'spark' ? 0.8 : 0);
      p.gravity = kind === 'smoke' ? -0.25 : kind === 'spark' ? 5.5 : 3.2;
      spawned++;
    }
  }

  /* =========================================================
     STATIC MAP RENDERING
     ========================================================= */
  function buildStaticMaps() {
    mapMini = buildMapCanvas(MAP_MINI.w, MAP_MINI.h, MAP_MINI.scale, MAP_MINI.cx, MAP_MINI.cz, false, true);
    mapLobby = buildMapCanvas(MAP_LOBBY.w, MAP_LOBBY.h, MAP_LOBBY.scale, MAP_LOBBY.cx, MAP_LOBBY.cz, false, false);
    dom.minimap.width = MAP_MINI.w; dom.minimap.height = MAP_MINI.h;
    dom.lobbyRadar.width = MAP_LOBBY.w; dom.lobbyRadar.height = MAP_LOBBY.h;
  }

  function buildMapCanvas(w, h, scale, cxW, czW, showLabels, isMini) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const X = function (x) { return w / 2 + (x - cxW) * scale; };
    const Y = function (z) { return h / 2 + (z - czW) * scale; };
    const r = mulberry32(909);
    g.fillStyle = '#25362d'; g.fillRect(0, 0, w, h);
    const large = Math.max(w, h);
    const bg = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, large * 0.72);
    bg.addColorStop(0, '#34483a'); bg.addColorStop(0.55, '#283a2f'); bg.addColorStop(1, '#19261f');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    g.save();
    if (isMini) { g.beginPath(); g.arc(w / 2, h / 2, 104.5 * scale, 0, TAU); g.clip(); }
    // organic terrain blotches
    for (let i = 0; i < 38; i++) {
      const x = (r() * 2 - 1) * 104, z = (r() * 2 - 1) * 104;
      const rad = 4 + r() * 10;
      g.fillStyle = r() > 0.5 ? 'rgba(75,98,72,.18)' : 'rgba(26,43,33,.23)';
      g.beginPath(); g.ellipse(X(x), Y(z), rad * scale, rad * scale * (0.55 + r() * 0.5), r() * 6, 0, TAU); g.fill();
    }
    // grid
    g.strokeStyle = 'rgba(220,230,208,.06)'; g.lineWidth = 1;
    for (let k = -100; k <= 100; k += 25) {
      g.beginPath(); g.moveTo(X(k), 0); g.lineTo(X(k), h); g.stroke();
      g.beginPath(); g.moveTo(0, Y(k)); g.lineTo(w, Y(k)); g.stroke();
    }
    // Dirt pads
    ZZWorld.PADS.forEach(function (p) {
      g.fillStyle = 'rgba(117,104,76,.66)';
      g.beginPath(); g.arc(X(p.x), Y(p.z), p.r * 0.82 * scale, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(185,168,126,.12)'; g.lineWidth = 1.2; g.beginPath(); g.arc(X(p.x), Y(p.z), p.r * 0.82 * scale, 0, TAU); g.stroke();
    });
    // Roads
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#baa98b'; g.lineWidth = Math.max(3, 5.6 * scale);
    g.beginPath(); for (let x = -110; x <= 110; x += 3) { if (x === -110) g.moveTo(X(x), Y(ZZWorld.roadZ(x))); else g.lineTo(X(x), Y(ZZWorld.roadZ(x))); } g.stroke();
    g.beginPath(); for (let z = -110; z <= 110; z += 3) { if (z === -110) g.moveTo(X(ZZWorld.roadX(z)), Y(z)); else g.lineTo(X(ZZWorld.roadX(z)), Y(z)); } g.stroke();
    g.strokeStyle = 'rgba(78,67,53,.5)'; g.lineWidth = Math.max(1, 1.1 * scale);
    g.beginPath(); for (let x = -110; x <= 110; x += 3) { if (x === -110) g.moveTo(X(x), Y(ZZWorld.roadZ(x))); else g.lineTo(X(x), Y(ZZWorld.roadZ(x))); } g.stroke();
    g.beginPath(); for (let z = -110; z <= 110; z += 3) { if (z === -110) g.moveTo(X(ZZWorld.roadX(z)), Y(z)); else g.lineTo(X(ZZWorld.roadX(z)), Y(z)); } g.stroke();
    // Trees
    if (world && world.treeRecords) {
      world.treeRecords.forEach(function (t) {
        g.fillStyle = t.type === 'pine' ? 'rgba(37,72,53,.75)' : 'rgba(55,85,51,.68)';
        g.beginPath(); g.arc(X(t.x), Y(t.z), Math.max(1.2, (1.55 + t.scale) * scale * 0.85), 0, TAU); g.fill();
      });
    }
    // Footprints: draw small items first, large structures on top
    const order = { rock: 0, barrel: 1, crate: 2, sandbag: 3, container: 4, crateSmall: 4, house: 5, warehouse: 6, ruin: 6, tower: 7, water: 7 };
    const fps = (world ? world.footprints : []).slice().sort(function (a, b) { return (order[a.type] || 0) - (order[b.type] || 0); });
    const contColors = { red: '#a3533f', blue: '#487591', olive: '#70825a', orange: '#bb7440', grey: '#858c85' };
    fps.forEach(function (f) {
      const x = X(f.x - f.w / 2), y = Y(f.z - f.d / 2), ww = f.w * scale, hh = f.d * scale;
      if (f.type === 'house' || f.type === 'warehouse' || f.type === 'ruin') {
        g.fillStyle = f.type === 'warehouse' ? '#c6b594' : f.type === 'ruin' ? '#9b8a77' : '#d4c4a1';
        if (f.type === 'ruin') { g.globalAlpha = 0.82; }
        g.fillRect(x, y, ww, hh);
        g.strokeStyle = f.type === 'ruin' ? 'rgba(57,45,37,.85)' : '#4c4939'; g.lineWidth = Math.max(1, scale * 0.5); g.strokeRect(x, y, ww, hh);
        if (f.type !== 'ruin') {
          g.strokeStyle = 'rgba(82,70,51,.42)'; g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(x + ww * 0.5, y + hh * 0.15); g.lineTo(x + ww * 0.5, y + hh * 0.85); g.stroke();
          if (f.type === 'warehouse') { g.beginPath(); g.moveTo(x + ww * 0.25, y); g.lineTo(x + ww * 0.25, y + hh); g.moveTo(x + ww * 0.75, y); g.lineTo(x + ww * 0.75, y + hh); g.stroke(); }
        }
        g.globalAlpha = 1;
      } else if (f.type === 'container') {
        g.fillStyle = contColors[f.color] || '#6e8a91'; g.fillRect(x, y, ww, hh);
        g.strokeStyle = 'rgba(20,27,23,.7)'; g.lineWidth = 1; g.strokeRect(x, y, ww, hh);
        g.strokeStyle = 'rgba(255,255,255,.17)'; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + ww - 2, y + 2); g.stroke();
      } else if (f.type === 'crate') {
        g.fillStyle = '#ad8a60'; g.fillRect(x, y, ww, hh); g.strokeStyle = '#4e3d2c'; g.lineWidth = 0.9; g.strokeRect(x, y, ww, hh);
      } else if (f.type === 'sandbag') {
        g.fillStyle = '#998b68'; g.fillRect(x, y, Math.max(2, ww), Math.max(2, hh));
      } else if (f.type === 'tower') {
        g.fillStyle = '#dedbc9'; g.fillRect(x, y, ww, hh); g.strokeStyle = '#4e4d42'; g.lineWidth = 1.2; g.strokeRect(x, y, ww, hh);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + ww, y + hh); g.moveTo(x + ww, y); g.lineTo(x, y + hh); g.stroke();
      } else if (f.type === 'water') {
        g.fillStyle = '#7b9ba2'; g.beginPath(); g.arc(x + ww / 2, y + hh / 2, ww * 0.42, 0, TAU); g.fill();
        g.strokeStyle = '#d5dedb'; g.lineWidth = 1.3; g.beginPath(); g.arc(x + ww / 2, y + hh / 2, ww * 0.42, 0, TAU); g.stroke();
        g.beginPath(); g.arc(x + ww / 2, y + hh / 2, ww * 0.24, 0, TAU); g.stroke();
      } else if (f.type === 'barrel') {
        g.fillStyle = f.color === 'blue' ? '#4d7592' : '#9a4d3d'; g.fillRect(x, y, Math.max(2, ww), Math.max(2, hh));
      } else if (f.type === 'rock') {
        g.fillStyle = 'rgba(115,122,111,.52)'; g.beginPath(); g.arc(x + ww / 2, y + hh / 2, Math.max(1.5, ww * 0.45), 0, TAU); g.fill();
      }
    });
    g.restore();

    // world boundary
    g.strokeStyle = 'rgba(214,255,63,.36)'; g.lineWidth = 1.6; g.setLineDash([6, 5]);
    g.beginPath(); g.arc(X(0), Y(0), ZZWorld.BOUNDS * scale, 0, TAU); g.stroke(); g.setLineDash([]);

    if (showLabels) {
      const labels = [
        { p: '废弃工厂', x: -29, z: -20 }, { p: '边陲小镇', x: 26, z: 18 }, { p: '雷达站', x: 28, z: -34 },
        { p: '旧仓库', x: -32, z: 29 }, { p: '水塔营地', x: 0, z: 46 }
      ];
      labels.forEach(function (l) {
        g.font = '800 ' + Math.max(17, scale * 11) + 'px "Microsoft YaHei", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 4; g.strokeStyle = 'rgba(13,20,16,.86)'; g.strokeText(l.p, X(l.x), Y(l.z) - 4);
        g.fillStyle = '#edf0df'; g.fillText(l.p, X(l.x), Y(l.z) - 4);
      });
    }
    // frame ring for minimap
    if (isMini) {
      g.strokeStyle = '#d6ff3f'; g.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        g.save(); g.translate(w / 2, h / 2); g.rotate(i * Math.PI / 2);
        g.beginPath(); g.moveTo(-46, -173); g.lineTo(-28, -173); g.stroke(); g.restore();
      }
    }
    return c;
  }

  function drawLobbyRadar() {
    if (!lobbyCtx || !mapLobby) return;
    const w = dom.lobbyRadar.width, h = dom.lobbyRadar.height;
    lobbyCtx.clearRect(0, 0, w, h);
    lobbyCtx.drawImage(mapLobby, 0, 0);
    lobbySweep += 0.011;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.64;
    const grad = lobbyCtx.createRadialGradient(cx, cy, 4, cx, cy, R);
    grad.addColorStop(0, 'rgba(214,255,63,.10)'); grad.addColorStop(1, 'rgba(214,255,63,0)');
    lobbyCtx.fillStyle = grad; lobbyCtx.beginPath(); lobbyCtx.arc(cx, cy, R, 0, TAU); lobbyCtx.fill();
    lobbyCtx.strokeStyle = 'rgba(214,255,63,.13)'; lobbyCtx.lineWidth = 1.2;
    [0.32, 0.56, 0.82].forEach(function (k) { lobbyCtx.beginPath(); lobbyCtx.arc(cx, cy, R * k, 0, TAU); lobbyCtx.stroke(); });
    lobbyCtx.beginPath(); lobbyCtx.moveTo(cx - R, cy); lobbyCtx.lineTo(cx + R, cy); lobbyCtx.moveTo(cx, cy - R); lobbyCtx.lineTo(cx, cy + R); lobbyCtx.stroke();
    lobbyCtx.save(); lobbyCtx.translate(cx, cy); lobbyCtx.rotate(lobbySweep);
    const sw = lobbyCtx.createLinearGradient(0, 0, R, 0);
    sw.addColorStop(0, 'rgba(214,255,63,.34)'); sw.addColorStop(1, 'rgba(214,255,63,0)');
    lobbyCtx.fillStyle = sw; lobbyCtx.beginPath(); lobbyCtx.moveTo(0, 0); lobbyCtx.arc(0, 0, R, -0.42, 0); lobbyCtx.closePath(); lobbyCtx.fill();
    lobbyCtx.strokeStyle = 'rgba(214,255,63,.55)'; lobbyCtx.lineWidth = 1.4; lobbyCtx.beginPath(); lobbyCtx.moveTo(0, 0); lobbyCtx.lineTo(R, 0); lobbyCtx.stroke();
    lobbyCtx.restore();
    // player marker
    lobbyCtx.fillStyle = '#d6ff3f'; lobbyCtx.strokeStyle = '#0e160d'; lobbyCtx.lineWidth = 3;
    lobbyCtx.beginPath(); lobbyCtx.arc(cx, cy, 6, 0, TAU); lobbyCtx.fill(); lobbyCtx.stroke();
    lobbyCtx.beginPath(); lobbyCtx.moveTo(cx, cy - 14); lobbyCtx.lineTo(cx + 7, cy + 5); lobbyCtx.lineTo(cx - 7, cy + 5); lobbyCtx.closePath(); lobbyCtx.fill();
    // dotted flight path
    lobbyCtx.setLineDash([5, 7]); lobbyCtx.strokeStyle = 'rgba(255,255,255,.34)'; lobbyCtx.lineWidth = 1.5;
    lobbyCtx.beginPath(); lobbyCtx.moveTo(cx - 120, cy - 70); lobbyCtx.quadraticCurveTo(cx - 30, cy - 52, cx + 5, cy - 4); lobbyCtx.stroke(); lobbyCtx.setLineDash([]);
    // scanline
    lobbyCtx.fillStyle = 'rgba(4,9,6,.2)'; for (let y = 0; y < h; y += 4) lobbyCtx.fillRect(0, y, w, 1);
  }

  /* =========================================================
     COMPASS BUILD
     ========================================================= */
  const compassTicks = [];
  function buildCompass() {
    const strip = dom.compassStrip;
    const pxPerDeg = 2.72;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let b = -360; b <= 720; b += 15) {
      const norm = ((b % 360) + 360) % 360;
      const el = document.createElement('div');
      el.className = 'compass-tick' + (norm % 90 === 0 ? ' major cardinal' : norm % 45 === 0 ? ' major' : '');
      el.style.left = ((b + 360) * pxPerDeg) + 'px';
      const label = cardinal[norm] !== undefined ? cardinal[norm] : pad2(norm);
      el.innerHTML = '<span>' + label + '</span><i></i>';
      strip.appendChild(el);
      compassTicks.push({ el: el, bearing: norm });
    }
    dom.compassStrip.dataset.k = 'ready';
    state.compassPxPerDeg = pxPerDeg;
  }

  function updateCompass() {
    const p = state.player;
    let heading = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const px = state.compassPxPerDeg;
    // 360-degree cycle in the tick strip starts at b = 0 (after -360 pre-roll)
    const offset = (heading + 360) * px;
    if (stringCache.get('compass') !== offset.toFixed(1)) {
      dom.compassStrip.style.transform = 'translate3d(' + (-offset).toFixed(1) + 'px,0,0)';
      stringCache.set('compass', offset.toFixed(1));
    }
    const card = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const ci = Math.round(heading / 45) % 8;
    setText(dom.compassBearing, card[ci] + ' · ' + String(Math.round(heading) % 360).padStart(3, '0') + '°');
  }

  /* =========================================================
     UI HELPERS
     ========================================================= */
  function showToast(html, kind, duration) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.innerHTML = html;
    while (dom.toastStack.children.length >= 3) dom.toastStack.removeChild(dom.toastStack.firstChild);
    dom.toastStack.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320); }, duration || 2300);
  }

  function addFeed(html, kind, duration) {
    const el = document.createElement('div');
    el.className = 'feed-item' + (kind ? ' ' + kind : '');
    el.innerHTML = html;
    dom.killfeed.appendChild(el);
    while (dom.killfeed.children.length > 5) dom.killfeed.removeChild(dom.killfeed.firstChild);
    const my = state.matchId;
    schedule(function () {
      if (state.matchId !== my) return;
      el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
    }, duration || 5200);
  }

  function showBanner(title, sub, kind, duration) {
    setText(dom.bannerTitle, title); setText(dom.bannerSub, sub);
    dom.centerBanner.className = 'center-banner' + (kind === 'danger' ? ' danger' : '');
    if (state.bannerTimer) clearTimeout(state.bannerTimer);
    state.bannerTimer = setTimeout(function () { dom.centerBanner.classList.add('hidden'); }, duration || 3000);
  }

  function schedule(fn, ms) {
    const id = setTimeout(function () { state.timers.delete(id); fn(); }, ms);
    state.timers.add(id); return id;
  }
  function clearScheduled() {
    state.timers.forEach(function (id) { clearTimeout(id); });
    state.timers.clear();
    if (state.endTimer) { clearTimeout(state.endTimer); state.endTimer = null; }
    if (state.bannerTimer) { clearTimeout(state.bannerTimer); state.bannerTimer = null; }
  }

  function updateSoundButtons() {
    [dom.lobbySoundBtn, dom.hudSoundBtn].forEach(function (b) { if (b) b.classList.toggle('muted', ZZAudio.muted); });
  }
  function toggleMute() {
    ZZAudio.unlock(); ZZAudio.toggleMute(); updateSoundButtons();
    if (!ZZAudio.muted) ZZAudio.uiClick();
  }

  function openHowto() {
    dom.howtoModal.classList.remove('hidden'); state.modalOpen = true;
    ZZAudio.unlock(); ZZAudio.uiClick();
  }
  function closeHowto() {
    dom.howtoModal.classList.add('hidden'); state.modalOpen = false;
    ZZAudio.uiClick();
  }

  function buildTouchUIState() {
    dom.touchControls.classList.toggle('hidden', !(touchMode && (state.mode === 'playing' || state.mode === 'dropping') && !state.paused));
  }

  /* =========================================================
     EVENTS
     ========================================================= */
  function bindEvents() {
    try { if (window.matchMedia('(pointer: coarse)').matches || params.has('touch')) document.body.classList.add('is-touch'); } catch (e) {}
    updateSoundButtons();

    // Start flow
    dom.startBtn.addEventListener('click', function () { ZZAudio.unlock(); ZZAudio.uiClick(); startMatch(); });
    dom.howtoBtn.addEventListener('click', openHowto);
    dom.lobbyHowtoBtn.addEventListener('click', openHowto);
    dom.howtoCloseBtn.addEventListener('click', closeHowto);
    dom.howtoGotitBtn.addEventListener('click', closeHowto);
    dom.howtoModal.addEventListener('pointerdown', function (e) { if (e.target === dom.howtoModal) closeHowto(); });
    dom.pauseHowtoBtn.addEventListener('click', openHowto);
    dom.lobbySoundBtn.addEventListener('click', toggleMute);
    dom.hudSoundBtn.addEventListener('click', toggleMute);
    dom.brandLink.addEventListener('click', function (e) { e.preventDefault(); });
    dom.skipDropBtn.addEventListener('click', function () { ZZAudio.uiClick(); skipDrop(); });
    dom.pauseBtn.addEventListener('click', function () { if (state.mode === 'playing') pauseGame(true); });
    dom.resumeBtn.addEventListener('click', resumeGame);
    dom.leaveMatchBtn.addEventListener('click', function () { ZZAudio.uiClick(); backToLobby(); });
    dom.playAgainBtn.addEventListener('click', function () { ZZAudio.uiClick(); startMatch(); });
    dom.backLobbyBtn.addEventListener('click', function () { ZZAudio.uiClick(); backToLobby(); });
    dom.rotateDismiss.addEventListener('click', function () { dom.rotateNotice.classList.add('dismissed'); });

    // Timeline auto highlight in lobby
    let timelineStep = 0;
    setInterval(function () {
      if (state.mode !== 'lobby') return;
      timelineStep = (timelineStep + 1) % 3;
      const rows = dom.briefTimeline.querySelectorAll('.timeline-row');
      rows.forEach(function (r) { r.classList.toggle('active', +r.dataset.step === timelineStep); });
    }, 3600);

    // Global unlock
    window.addEventListener('pointerdown', function () { ZZAudio.unlock(); }, { passive: true });
    window.addEventListener('touchstart', function () {
      if (!touchMode && state.mode === 'lobby') { applyTouchMode(true); document.body.classList.add('is-touch'); }
    }, { once: true, passive: true });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () {
      if (state.mode === 'playing' && !touchMode && !state.paused) { resetInputs(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.mode === 'playing' && !state.paused) pauseGame(false);
    });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', function () { setTimeout(onResize, 200); });

    // Mouse controls
    dom.gameCanvas.addEventListener('mousedown', onCanvasMouseDown);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.gameCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', function () { state.pointerLocked = false; });

    // Touch controls
    setupTouchControls();
  }

  function onKeyDown(e) {
    const code = e.code;
    if (code === 'Escape') {
      if (state.modalOpen) { closeHowto(); e.preventDefault(); return; }
      if (state.mode === 'playing' && !touchMode) { if (state.paused) resumeGame(); else pauseGame(true); e.preventDefault(); }
      return;
    }
    if (state.modalOpen) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (state.mode === 'lobby') {
      if ((code === 'Enter' || code === 'Space') && !(tag === 'BUTTON' || tag === 'A')) { e.preventDefault(); ZZAudio.unlock(); startMatch(); }
      return;
    }
    if (state.mode === 'dropping') {
      if (code === 'Space' && !e.repeat) { e.preventDefault(); skipDrop(); }
      return;
    }
    if (state.mode !== 'playing') return;
    switch (code) {
      case 'KeyW': case 'ArrowUp': input.fwd = true; break;
      case 'KeyS': case 'ArrowDown': input.back = true; break;
      case 'KeyA': case 'ArrowLeft': input.left = true; break;
      case 'KeyD': case 'ArrowRight': input.right = true; break;
      case 'ShiftLeft': case 'ShiftRight': input.sprint = true; break;
      case 'Space': e.preventDefault(); if (!e.repeat) tryJump(); break;
      case 'KeyR': if (!e.repeat) startReload(); break;
      case 'KeyF': if (!e.repeat) pickupNearest(); break;
      case 'KeyH': if (!e.repeat) startHeal(); break;
      case 'KeyC': case 'ControlLeft': if (!e.repeat) toggleCrouch(); break;
      case 'Digit1': if (!e.repeat) switchSlot('primary'); break;
      case 'Digit2': if (!e.repeat) switchSlot('secondary'); break;
      case 'KeyQ': if (!e.repeat) switchSlot(state.player.slot === 'primary' ? 'secondary' : 'primary'); break;
      default: break;
    }
  }
  function onKeyUp(e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': input.fwd = false; break;
      case 'KeyS': case 'ArrowDown': input.back = false; break;
      case 'KeyA': case 'ArrowLeft': input.left = false; break;
      case 'KeyD': case 'ArrowRight': input.right = false; break;
      case 'ShiftLeft': case 'ShiftRight': input.sprint = false; break;
      default: break;
    }
  }

  function requestLock() {
    if (touchMode || !dom.gameCanvas.requestPointerLock) return;
    try {
      const p = dom.gameCanvas.requestPointerLock();
      if (p && p.catch) p.catch(function () {});
    } catch (err) {}
  }

  function onCanvasMouseDown(e) {
    if (touchMode || state.paused || state.modalOpen) return;
    if (state.mode !== 'playing') return;
    e.preventDefault();
    if (document.pointerLockElement !== dom.gameCanvas) requestLock();
    if (e.button === 0) {
      input.fire = true; tryFire();
    } else if (e.button === 2) {
      input.ads = true;
    }
  }
  function onWindowMouseUp(e) {
    if (touchMode) return;
    if (e.button === 0) input.fire = false;
    if (e.button === 2) input.ads = false;
  }
  function onMouseMove(e) {
    if (touchMode || state.paused || state.modalOpen) return;
    if (document.pointerLockElement !== dom.gameCanvas) return;
    if (state.mode !== 'playing' && state.mode !== 'dropping') return;
    const p = state.player;
    const sens = AMP * lerp(1, 0.72, p.adsT);
    p.yaw -= (e.movementX || 0) * sens;
    p.pitch -= (e.movementY || 0) * sens;
    p.pitch = clamp(p.pitch, -1.32, 1.32);
  }

  function onPointerLockChange() {
    const locked = document.pointerLockElement === dom.gameCanvas;
    const was = state.pointerLocked;
    state.pointerLocked = locked;
    if (locked) {
      state.hadLock = true;
      if (state.mode === 'playing' && state.paused) {
        state.paused = false; dom.pauseMenu.classList.add('hidden'); state.lastFrame = performance.now();
      }
    } else if (was && state.mode === 'playing' && !state.paused && !state.finishing) {
      if (!touchMode) pauseGame(false);
    }
  }

  function setupTouchControls() {
    const j = dom.joystick, knob = dom.joystickKnob;
    function joyFromEvent(e) {
      const rect = j.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      let dx = (e.clientX - cx) / (rect.width * 0.31), dy = (e.clientY - cy) / (rect.height * 0.31);
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      input.joyX = dx; input.joyY = -dy;
      const px = dx * rect.width * 0.31, py = dy * rect.height * 0.31;
      knob.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
    }
    j.addEventListener('pointerdown', function (e) {
      if (state.mode !== 'playing' || state.paused) return;
      e.preventDefault(); input.joyId = e.pointerId; try { j.setPointerCapture(e.pointerId); } catch (err) {} joyFromEvent(e);
    });
    j.addEventListener('pointermove', function (e) { if (input.joyId === e.pointerId) { e.preventDefault(); joyFromEvent(e); } });
    function joyEnd(e) {
      if (input.joyId !== e.pointerId) return;
      input.joyId = null; input.joyX = 0; input.joyY = 0; knob.style.transform = 'translate(0px,0px)';
    }
    j.addEventListener('pointerup', joyEnd); j.addEventListener('pointercancel', joyEnd); j.addEventListener('lostpointercapture', joyEnd);

    const lz = dom.lookZone;
    lz.addEventListener('pointerdown', function (e) {
      if (state.mode !== 'playing' && state.mode !== 'dropping') return;
      if (state.paused || state.modalOpen) return;
      if (input.lookId !== null) return;
      e.preventDefault(); input.lookId = e.pointerId; input.lookX = e.clientX; input.lookY = e.clientY;
      try { lz.setPointerCapture(e.pointerId); } catch (err) {}
    });
    lz.addEventListener('pointermove', function (e) {
      if (input.lookId !== e.pointerId) return;
      e.preventDefault();
      const dx = e.clientX - input.lookX, dy = e.clientY - input.lookY;
      input.lookX = e.clientX; input.lookY = e.clientY;
      if (state.paused || state.modalOpen) return;
      const p = state.player;
      const sens = 0.0042 * lerp(1, 0.68, p.adsT);
      p.yaw -= dx * sens; p.pitch -= dy * sens; p.pitch = clamp(p.pitch, -1.32, 1.32);
    });
    function lookEnd(e) { if (input.lookId === e.pointerId) input.lookId = null; }
    lz.addEventListener('pointerup', lookEnd); lz.addEventListener('pointercancel', lookEnd); lz.addEventListener('lostpointercapture', lookEnd);

    function holdBtn(el, onDown, onUp) {
      el.addEventListener('pointerdown', function (e) {
        if (state.mode !== 'playing' || state.paused || state.modalOpen) return;
        e.preventDefault(); el.classList.add('pressed');
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        onDown(e);
      });
      function up(e) { el.classList.remove('pressed'); if (onUp) onUp(e); }
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    }
    holdBtn(dom.touchFire, function (e) { input.fireId = e.pointerId; input.fire = true; tryFire(); }, function () { input.fireId = null; input.fire = false; });
    holdBtn(dom.touchAim, function () {
      input.adsTouch = !input.adsTouch; input.ads = input.adsTouch;
      dom.touchAim.classList.toggle('active', input.adsTouch); dom.touchFire.classList.toggle('ads', input.adsTouch);
      ZZAudio.uiClick();
    });
    holdBtn(dom.touchReload, function () { startReload(); });
    holdBtn(dom.touchHeal, function () { startHeal(); });
    holdBtn(dom.touchJump, function () { tryJump(); });
    holdBtn(dom.touchCrouch, function () {
      toggleCrouch();
      dom.touchCrouch.classList.toggle('active', state.player.crouching);
    });
    holdBtn(dom.touchSwitch, function () { switchSlot(state.player.slot === 'primary' ? 'secondary' : 'primary'); });
    holdBtn(dom.touchPickup, function () { pickupNearest(); });
    // Prevent unwanted mouse emulation only on controls (not on HUD pause button)
    [j, lz, dom.touchAim, dom.touchFire, dom.touchReload, dom.touchHeal, dom.touchJump, dom.touchCrouch, dom.touchSwitch, dom.touchPickup].forEach(function (el) {
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
  }

  /* =========================================================
     MATCH LIFECYCLE
     ========================================================= */
  function resetInputs() {
    input.fwd = input.back = input.left = input.right = input.sprint = false;
    input.fire = false; input.ads = false; input.adsTouch = false; input.fireId = null; input.lookId = null;
    input.joyId = null; input.joyX = 0; input.joyY = 0;
    if (dom.joystickKnob) dom.joystickKnob.style.transform = 'translate(0px,0px)';
    if (dom.touchAim) dom.touchAim.classList.remove('active');
    if (dom.touchFire) dom.touchFire.classList.remove('ads', 'pressed');
    if (dom.touchCrouch) dom.touchCrouch.classList.remove('active');
  }

  function clearDynamic() {
    while (dynamicGroup.children.length) {
      const ch = dynamicGroup.children.pop();
      ch.traverse(function (o) {
        if (o.isMesh && o.userData.ownMaterial && o.material && o.material.dispose) o.material.dispose();
      });
    }
    state.enemies.length = 0; state.loots.length = 0; state.nearLoot = null;
    for (let i = 0; i < state.tracers.length; i++) { state.tracers[i].life = 0; state.tracers[i].line.visible = false; }
    for (let i = 0; i < state.particles.length; i++) { state.particles[i].active = false; state.particles[i].life = 0; state.particles[i].sprite.visible = false; }
  }

  function startMatch() {
    ZZAudio.unlock();
    state.matchId++;
    clearScheduled();
    if (state.bannerTimer) { clearTimeout(state.bannerTimer); state.bannerTimer = null; }
    state.modalOpen = false;
    dom.howtoModal.classList.add('hidden'); dom.pauseMenu.classList.add('hidden'); dom.resultScreen.classList.add('hidden');
    dom.killfeed.innerHTML = ''; dom.toastStack.innerHTML = ''; dom.centerBanner.classList.add('hidden');
    dom.outsideWarning.classList.add('hidden'); dom.actionProgress.classList.add('hidden'); dom.pickupPrompt.classList.add('hidden');
    dom.pickupName.textContent = '';
    state.finishing = false; state.paused = false; state.result = null; state.kills = 0; state.alive = state.totalPlayers;
    state.skirmishTimer = 8; state.matchTime = 0; state.shots = 0; state.hits = 0; state.damageDealt = 0;
    state.dropDone = false; state.dropT = 0; state.dropSkipped = false; state.deathCause = '';
    state.enemyId = 0; state.boundaryCooldown = 0; state.nearLoot = null; state.outsideWarned = false;
    state.cameraShake = 0; state.hitmarkerTimer = null;

    // Zone reset
    state.zone.x = 0; state.zone.z = 0; state.zone.r = 105; state.zone.phase = 0; state.zone.stage = 'wait';
    state.zone.timer = PHASES[0].wait; state.zone.startR = 105; state.zone.startX = 0; state.zone.startZ = 0;

    // Player reset
    const p = makePlayer();
    state.player = p;
    p.camY = ZZWorld.terrainHeight(p.x, p.z) + 1.68;
    const tdx = 24 - p.x, tdz = 17 - p.z;
    p.yaw = Math.atan2(-tdx, -tdz); p.pitch = -0.02;
    state.zoneDps = 4;

    clearDynamic();
    dynamicGroup.visible = true;
    buildEnemies();
    buildLoots();
    applySlotVisual('primary');
    state.nearLoot = null;

    // FX reset
    dom.fxZone.classList.remove('active'); dom.fxDamage.classList.remove('hit'); dom.fxHeal.classList.remove('active'); dom.fxScope.classList.remove('active');
    if (dom.scopeHint) dom.scopeHint.classList.add('hidden');
    dom.hud.classList.add('hidden');
    dom.dropOverlay.classList.remove('hidden');
    dom.lobby.classList.add('leaving');
    setTimeout(function () { dom.lobby.classList.add('hidden'); dom.lobby.classList.remove('leaving'); }, 520);
    document.body.classList.remove('is-lobby'); document.body.classList.add('is-playing');
    if (!touchMode && dom.joystick) { /* no-op */ }
    state.mode = 'dropping';
    state.dropStartY = p.camY + 62;
    state.dropDuration = 2.9;
    state.player.camY = state.dropStartY;
    updateTouchVisibility();
    updateHud();
    requestLock();
  }

  function updateTouchVisibility() {
    const show = !!(touchMode && state.mode === 'playing' && !state.paused && !state.finishing && dom.pauseMenu.classList.contains('hidden'));
    dom.touchControls.classList.toggle('hidden', !show);
    if (touchMode) { dom.lobby.classList.add('is-touch-lobby'); }
  }

  function skipDrop() {
    if (state.mode !== 'dropping') return;
    state.dropT = state.dropDuration; finishDrop();
  }

  function updateDrop(dt) {
    const p = state.player;
    if (state.mode !== 'dropping') return;
    state.dropT += dt;
    const t = clamp(state.dropT / state.dropDuration, 0, 1);
    const remain = 1 - (1 - Math.pow(1 - t, 2.2));
    const groundEye = ZZWorld.terrainHeight(p.x, p.z) + 1.68;
    p.camY = lerp(state.dropStartY, groundEye, 1 - remain);
    const altitude = Math.max(0, p.camY - groundEye);
    state.dropSpeedValue = 62 * 2.2 * Math.pow(1 - t, 1.2) / state.dropDuration;
    setText(dom.dropAlt, Math.round(altitude));
    setText(dom.dropSpeed, state.dropSpeedValue.toFixed(1));
    camera.position.set(p.x, p.camY, p.z);
    const dropLook = t * t * (3 - 2 * t);
    camera.rotation.set(lerp(-0.34, p.pitch, dropLook), p.yaw, Math.sin(state.time * 0.9) * 0.015);
    setFov(lerp(68, 76, t));
    world.update(state.time, camera, { visible: false });
    if (t >= 1) finishDrop();
  }

  function finishDrop() {
    if (state.mode !== 'dropping') return;
    const p = state.player;
    state.mode = 'playing'; state.dropDone = true; state.matchTime = 0; state.skirmishTimer = 8;
    dom.dropOverlay.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    p.camY = ZZWorld.terrainHeight(p.x, p.z) + 1.68;
    ZZAudio.land(); ZZAudio.warning();
    showBanner('已着陆 · 边陲小镇南侧', '搜刮物资 · 留意蓝色信号区 · 24 人战场', '', 3000);
    showToast(touchMode ? '已着陆，靠近<b>发光物资</b>并点击<b>拾取</b>按钮' : '已着陆，附近有 <b>发光物资</b>，靠近后按 <b>F</b> 拾取');
    addFeed('<span class="feed-k">部署</span> 已空降灰港禁区 <em>24 ALIVE</em>', '', 4800);
    updateTouchVisibility();
    updateHud();
  }

  function backToLobby() {
    state.matchId++;
    clearScheduled();
    resetInputs();
    if (document.pointerLockElement === dom.gameCanvas) { try { document.exitPointerLock(); } catch (e) {} }
    state.mode = 'lobby'; state.paused = false; state.finishing = false; state.modalOpen = false; state.dropDone = false;
    dom.pauseMenu.classList.add('hidden'); dom.resultScreen.classList.add('hidden'); dom.howtoModal.classList.add('hidden');
    dom.hud.classList.add('hidden'); dom.dropOverlay.classList.add('hidden'); dom.touchControls.classList.add('hidden');
    dom.centerBanner.classList.add('hidden'); dom.outsideWarning.classList.add('hidden'); dom.actionProgress.classList.add('hidden'); dom.pickupPrompt.classList.add('hidden');
    dom.fxScope.classList.remove('active'); dom.fxZone.classList.remove('active'); dom.fxDamage.classList.remove('hit'); dom.fxHeal.classList.remove('active'); dom.scopeHint.classList.add('hidden');
    dom.killfeed.innerHTML = ''; dom.toastStack.innerHTML = '';
    dom.lobby.classList.remove('hidden'); dom.lobby.classList.remove('leaving');
    document.body.classList.remove('is-playing'); document.body.classList.add('is-lobby');
    clearDynamic(); dynamicGroup.visible = false;
    state.player = makePlayer();
    camera.fov = 53; camera.updateProjectionMatrix();
    updateSoundButtons();
  }

  /* =========================================================
     SPAWNING
     ========================================================= */
  function buildEnemies() {
    const start = PLAYER_START;
    const candidates = world.enemySpawns.filter(function (s) {
      return Math.hypot(s.x - start.x, s.z - start.z) > 33 && Math.hypot(s.x, s.z) < 102 && !world.pointCollides(s.x, s.z, 0.6);
    });
    shuffle(candidates);
    // Guarantee enough spawns by adding random open spots
    let guard = 0;
    while (candidates.length < 23 && guard < 800) {
      guard++;
      const a = Math.random() * TAU, rr = 28 + Math.random() * 68;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.hypot(x - start.x, z - start.z) < 35 || world.pointCollides(x, z, 0.7)) continue;
      if (candidates.every(function (s) { return Math.hypot(s.x - x, s.z - z) > 5; })) candidates.push({ x: x, z: z });
    }
    const total = 23;
    for (let i = 0; i < total; i++) {
      const s = candidates[i % candidates.length];
      const jitterX = i >= candidates.length ? rand(-3, 3) : 0, jitterZ = i >= candidates.length ? rand(-3, 3) : 0;
      const wx = weaponTypeForBot(i);
      const e = {
        id: state.enemyId++, name: BOT_NAMES[i % BOT_NAMES.length] + '_' + pad2(11 + ((i * 13) % 79)),
        x: s.x + jitterX, z: s.z + jitterZ, groundY: ZZWorld.terrainHeight(s.x + jitterX, s.z + jitterZ),
        home: { x: s.x, z: s.z }, hp: 100, alive: true, weaponId: wx, weaponName: WEAPONS[wx].name,
        detectRange: rand(31, 43) + (wx === 'kar98' ? 8 : 0), baseSpeed: rand(2.75, 3.5), skill: rand(0.78, 1.03),
        armor: Math.random() < 0.34, helmet: Math.random() < 0.3, pack: Math.random() < 0.45,
        root: null, visual: null, engaged: false, alerted: false, thinkTimer: Math.random() * 0.3, repathTimer: 0, moveTarget: null,
        strafeDir: Math.random() < 0.5 ? -1 : 1, strafeTimer: 0, facingTarget: Math.random() * TAU,
        walkPhase: Math.random() * TAU, moveAmt: 0, moving: false,
        investigate: null, lastSeen: -99, lastShotTime: -99, lastHitTime: -99, hitFlash: 0, flashTime: 0,
        burstLeft: 0, fireTimer: 0, burstCooldown: rand(0.8, 2.0), engageStart: 0,
        deadTime: 0, fallDir: 1, fullName: ''
      };
      // Avoid spawning inside another bot
      let tries = 0;
      while (tries < 12 && world.pointCollides(e.x, e.z, 0.42)) {
        tries++; e.x += rand(-2.6, 2.6); e.z += rand(-2.6, 2.6); e.groundY = ZZWorld.terrainHeight(e.x, e.z);
      }
      const vis = buildEnemyVisual(e, i);
      e.root = vis.root; e.visual = vis.visual; e.vis = vis;
      e.root.position.set(e.x, e.groundY, e.z);
      e.root.rotation.y = e.facingTarget;
      dynamicGroup.add(e.root);
      state.enemies.push(e);
    }
  }

  function weaponTypeForBot(i) {
    return ENEMY_WEAPON_POOL[(i * 3 + Math.floor(Math.random() * 3)) % ENEMY_WEAPON_POOL.length];
  }

  function buildLoots() {
    // fixed starter kit around the insertion point
    STARTER_LOOT.forEach(function (s) {
      if (!world.pointCollides(s.x, s.z, 0.3)) spawnLoot(s.x, s.z, s.type, true);
    });
    const pool = shuffle(LOOT_POOL.slice());
    const spots = shuffle(world.lootSpots.slice());
    let pi = 0;
    for (let i = 0; i < spots.length && pi < pool.length; i++) {
      const s = spots[i];
      if (Math.hypot(s.x - PLAYER_START.x, s.z - PLAYER_START.z) < 18) continue;
      if (world.pointCollides(s.x, s.z, 0.38)) continue;
      if (state.loots.some(function (l) { return Math.hypot(l.x - s.x, l.z - s.z) < 1.7; })) continue;
      spawnLoot(s.x, s.z, pool[pi++], false);
    }
  }

  function buildLootVisual(type) {
    const def = LOOT_TYPES[type];
    const colorNum = new T.Color(def.color).getHex();
    const group = new T.Group();
    // beam
    const beamMat = new T.MeshBasicMaterial({ map: beamTexture, color: colorNum, transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
    const beamGeo = new T.PlaneGeometry(0.4, 2.2);
    const b1 = new T.Mesh(beamGeo, beamMat); b1.position.y = 1.26; group.add(b1);
    const b2 = new T.Mesh(beamGeo, beamMat); b2.position.y = 1.26; b2.rotation.y = Math.PI / 2; group.add(b2);
    // ring + base glow
    const ringMat = new T.MeshBasicMaterial({ color: colorNum, transparent: true, opacity: 0.88, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
    const ring = new T.Mesh(new T.RingGeometry(0.3, 0.36, 28), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; group.add(ring);
    const glowMat = new T.MeshBasicMaterial({ map: particleTexture, color: colorNum, transparent: true, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending });
    const glow = new T.Mesh(new T.PlaneGeometry(1.6, 1.6), glowMat); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.045; group.add(glow);

    const item = new T.Group(); item.position.y = 0.7; group.add(item);
    function mesh(geo, mat, x, y, z, rx, ry, rz) {
      const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; item.add(m); return m;
    }
    const itemCol = new T.MeshStandardMaterial({ color: 0x202728, roughness: 0.5, metalness: 0.45 });
    const accent = new T.MeshStandardMaterial({ color: colorNum, roughness: 0.45, metalness: 0.25, emissive: colorNum, emissiveIntensity: 0.25 });
    const pack = new T.MeshStandardMaterial({ color: new T.Color(def.color).multiplyScalar(0.5), roughness: 0.85 });
    if (def.kind === 'weapon') {
      mesh(new T.BoxGeometry(0.52, 0.095, 0.11), itemCol, 0, 0, 0, 0, 0, 0.16);
      mesh(new T.BoxGeometry(0.22, 0.05, 0.065), accent, 0, 0.035, 0.02, 0, 0, 0.16);
      mesh(new T.BoxGeometry(0.075, 0.19, 0.08), itemCol, 0.04, -0.12, 0, 0, 0, 0.16);
      mesh(new T.BoxGeometry(0.2, 0.075, 0.14), itemCol, -0.27, -0.035, 0, 0, 0, 0.16);
      mesh(new T.CylinderGeometry(0.025, 0.025, 0.32, 8), accent, 0.26, 0.09, 0, 0, 0, Math.PI / 2 + 0.16);
    } else if (def.kind === 'armor') {
      if (def.armor === 'vest') {
        mesh(new T.BoxGeometry(0.36, 0.42, 0.16), pack, 0, 0, 0);
        mesh(new T.BoxGeometry(0.28, 0.1, 0.19), accent, 0, 0.12, 0);
        mesh(new T.BoxGeometry(0.16, 0.16, 0.2), accent, -0.1, -0.12, 0);
        mesh(new T.BoxGeometry(0.16, 0.16, 0.2), accent, 0.1, -0.12, 0);
      } else {
        mesh(new T.SphereGeometry(0.22, 12, 8, 0, TAU, 0, Math.PI * 0.6), pack, 0, -0.02, 0);
        mesh(new T.BoxGeometry(0.4, 0.045, 0.28), accent, 0, -0.06, 0.02);
      }
    } else if (def.kind === 'med') {
      if (def.item === 'energy') {
        mesh(new T.CylinderGeometry(0.085, 0.085, 0.3, 12), accent, 0, 0, 0);
        mesh(new T.CylinderGeometry(0.088, 0.088, 0.06, 12), itemCol, 0, 0.15, 0);
      } else {
        mesh(new T.BoxGeometry(0.3, 0.22, 0.19), pack, 0, 0, 0);
        mesh(new T.BoxGeometry(0.14, 0.045, 0.205), accent, 0, 0, 0);
        mesh(new T.BoxGeometry(0.045, 0.14, 0.205), accent, 0, 0, 0);
      }
    } else {
      mesh(new T.BoxGeometry(0.34, 0.2, 0.22), pack, 0, 0, 0);
      mesh(new T.BoxGeometry(0.35, 0.035, 0.23), accent, 0, 0.06, 0);
      mesh(new T.BoxGeometry(0.015, 0.205, 0.23), accent, -0.09, 0, 0);
      mesh(new T.BoxGeometry(0.015, 0.205, 0.23), accent, 0.09, 0, 0);
    }
    item.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.userData.ownMaterial = false; } });
    return { group: group, item: item, beamMat: beamMat, ringMat: ringMat, glowMat: glowMat };
  }

  function spawnLoot(x, z, type, isStarter) {
    const def = LOOT_TYPES[type]; if (!def) return null;
    const gy = ZZWorld.terrainHeight(x, z);
    const visual = buildLootVisual(type);
    visual.group.position.set(x, gy + 0.03, z);
    dynamicGroup.add(visual.group);
    const loot = {
      id: ++state.lootSeq, type: type, x: x, z: z, gy: gy, root: visual.group, item: visual.item,
      beamMat: visual.beamMat, ringMat: visual.ringMat, glowMat: visual.glowMat,
      phase: Math.random() * TAU, taken: false, starter: !!isStarter
    };
    state.loots.push(loot);
    return loot;
  }

  function findFreeSpotNear(x, z, tries) {
    if (!world.pointCollides(x, z, 0.35) && Math.hypot(x, z) < 104) return { x: x, z: z };
    for (let i = 0; i < (tries || 10); i++) {
      const a = Math.random() * TAU, rr = 1.2 + Math.random() * 2.2;
      const nx = clamp(x + Math.cos(a) * rr, -102, 102), nz = clamp(z + Math.sin(a) * rr, -102, 102);
      if (!world.pointCollides(nx, nz, 0.35)) return { x: nx, z: nz };
    }
    return { x: x, z: z };
  }

  function dropEnemyLoot(e) {
    const w = WEAPONS[e.weaponId];
    const drops = [];
    drops.push(LOOT_DROP_MAP[w.ammoName] || 'ammo556');
    const r = Math.random();
    if (r < 0.28) drops.push('firstaid'); else if (r < 0.66) drops.push('bandage'); else if (r < 0.78) drops.push('energy');
    if (e.armor && Math.random() < 0.45) drops.push('vest');
    if (e.helmet && Math.random() < 0.4) drops.push('helmet');
    drops.forEach(function (type, i) {
      const a = (i / drops.length) * TAU + Math.random();
      const pos = findFreeSpotNear(e.x + Math.cos(a) * (1.0 + i * 0.55), e.z + Math.sin(a) * (1.0 + i * 0.55), 8);
      spawnLoot(pos.x, pos.z, type, false);
    });
  }

  /* =========================================================
     PLAYER ACTIONS
     ========================================================= */
  function activeWeapon() { return WEAPONS[state.player.weapons[state.player.slot].id]; }
  function activeAmmo() { return state.player.weapons[state.player.slot]; }

  function setSlotNow(slot) {
    const p = state.player;
    p.slot = slot;
    const w = activeWeapon();
    p.reload = null;
    Object.keys(vmModels).forEach(function (id) { vmModels[id].visible = (id === w.id); });
    vmFlash.position.copy(vmModels[w.id].userData.muzzle);
    if (dom.scopeHint) dom.scopeHint.classList.add('hidden');
  }
  function applySlotVisual(slot) {
    const p = state.player;
    const w = WEAPONS[p.weapons[slot].id];
    Object.keys(vmModels).forEach(function (id) { vmModels[id].visible = (id === w.id); });
    vmFlash.position.copy(vmModels[w.id].userData.muzzle);
    vmRoot.visible = (state.mode === 'playing');
    hudReloadUi.key = '';
  }
  function switchSlot(slot) {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.switching || slot === p.slot) return;
    cancelHeal(false);
    p.reload = null; p.adsT = Math.min(p.adsT, 0.25);
    state.touchAdsReset = true;
    input.ads = false; input.adsTouch = false;
    dom.touchAim.classList.remove('active'); dom.touchFire.classList.remove('ads');
    p.switching = { t: 0, d: 0.42, to: slot, applied: false };
    ZZAudio.switchWeapon();
  }
  function updateSwitch(dt) {
    const p = state.player; if (!p.switching) return;
    p.switching.t += dt;
    if (!p.switching.applied && p.switching.t >= p.switching.d * 0.45) {
      p.switching.applied = true; setSlotNow(p.switching.to);
    }
    if (p.switching.t >= p.switching.d) p.switching = null;
  }

  function startReload() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.reload || p.switching) return;
    if (p.healing) cancelHeal(false);
    const w = activeWeapon(), a = activeAmmo(), reserve = p.ammo[w.ammoName] || 0;
    if (a.mag >= w.magSize) { showToast('弹匣已满'); return; }
    if (reserve <= 0) { showToast('没有备用弹药 · 按 1 / 2 切换武器', 'warn'); ZZAudio.dryFire(); return; }
    p.reload = { t: 0, d: w.reloadTime, inFlag: false, cockFlag: false };
    input.ads = false; input.adsTouch = false; dom.touchAim.classList.remove('active'); dom.touchFire.classList.remove('ads');
    ZZAudio.reload('out');
  }
  function completeReload() {
    const p = state.player, w = activeWeapon(), a = activeAmmo(), ws = p.weapons[p.slot];
    if (!ws) { p.reload = null; return; }
    const need = w.magSize - ws.mag;
    const take = Math.min(need, p.ammo[w.ammoName] || 0);
    ws.mag += take; p.ammo[w.ammoName] = (p.ammo[w.ammoName] || 0) - take;
    p.reload = null;
    hudReloadUi.key = '';
    ZZAudio.equip();
  }
  function updateReload(dt) {
    const p = state.player; if (!p.reload) return;
    p.reload.t += dt;
    const r = p.reload;
    if (!r.inFlag && r.t >= r.d * 0.42) { r.inFlag = true; ZZAudio.reload('in'); }
    if (!r.cockFlag && r.t >= r.d * 0.85) { r.cockFlag = true; ZZAudio.reload('cock'); }
    if (r.t >= r.d) completeReload();
  }

  function cancelHeal(showMsg) {
    const p = state.player;
    if (!p.healing) return;
    p.healing = null; dom.actionProgress.classList.add('hidden');
    if (showMsg) showToast('治疗已中断', 'warn', 1400);
  }
  function startHeal() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.healing || p.reload || p.switching) return;
    let key = null, dur = 0, label = '';
    if (p.firstaid > 0 && p.hp < 74.9) { key = 'firstaid'; dur = 3.0; label = '使用急救包'; }
    else if (p.bandage > 0 && p.hp < 85) { key = 'bandage'; dur = 1.75; label = '使用绷带'; }
    else if (p.energy > 0 && (p.hp < 99.5 || p.boostTime <= 0.5)) { key = 'energy'; dur = 1.45; label = '饮用能量饮料'; }
    else {
      if (p.hp >= 99.5) showToast('生命值已满');
      else showToast('没有可用的治疗物品', 'warn');
      return;
    }
    p.healing = { t: 0, d: dur, key: key, label: label, tick: 0.1 };
    p.fireCooldown = Math.max(p.fireCooldown, 0.18);
    input.ads = false; input.adsTouch = false; dom.touchAim.classList.remove('active'); dom.touchFire.classList.remove('ads');
    dom.actionProgress.classList.remove('hidden');
    setText(dom.progressLabel, label); dom.progressBar.style.width = '0%';
    ZZAudio.healLoop();
  }
  function finishHeal() {
    const p = state.player; if (!p.healing) return;
    const key = p.healing.key;
    p.healing = null; dom.actionProgress.classList.add('hidden');
    let msg = '';
    if (key === 'firstaid' && p.firstaid > 0) { p.firstaid--; p.hp = Math.max(p.hp, Math.min(75, p.hp + 55)); msg = '急救包 · 生命值恢复至 75'; }
    else if (key === 'bandage' && p.bandage > 0) { p.bandage--; p.hp = Math.min(85, p.hp + 15); msg = '绷带 · 生命值 +15'; }
    else if (key === 'energy' && p.energy > 0) { p.energy--; p.hp = Math.min(100, p.hp + 18); p.boostTime = 12; msg = '能量饮料 · 生命值 +18 · 移速提升'; }
    if (!msg) return;
    ZZAudio.heal();
    dom.fxHeal.classList.add('active');
    setTimeout(function () { dom.fxHeal.classList.remove('active'); }, 750);
    showToast('<b>' + msg + '</b>');
    addFeed('<span class="feed-k">医疗</span> ' + msg + ' <em>RECOVERED</em>', 'loot', 3400);
  }
  function updateHeal(dt) {
    const p = state.player; if (!p.healing) return;
    const h = p.healing; h.t += dt;
    const t = clamp(h.t / h.d, 0, 1);
    dom.progressBar.style.width = (t * 100).toFixed(1) + '%';
    setText(dom.progressTime, Math.max(0, h.d - h.t).toFixed(1) + 's');
    h.tick -= dt; if (h.tick <= 0) { h.tick = 0.42; ZZAudio.healLoop(); }
    if (h.t >= h.d) finishHeal();
  }

  function toggleCrouch() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    p.crouching = !p.crouching;
    dom.touchCrouch.classList.toggle('active', p.crouching);
  }
  function tryJump() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.jumpY <= 0.001 && p.jumpVel <= 0) {
      p.jumpVel = 6.25; p.jumpY = 0.002;
      if (p.crouching) { p.crouching = false; dom.touchCrouch.classList.remove('active'); }
    }
  }

  function updatePlayerActions(dt) {
    const p = state.player; if (!p.alive) return;
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.viewKick = Math.max(0, p.viewKick - dt * (7 + p.viewKick * 38));
    state.bloom = Math.max(0, state.bloom - dt * 0.05);
    state.boundaryCooldown = Math.max(0, state.boundaryCooldown - dt);
    if (p.reload) updateReload(dt);
    if (p.switching) {
      updateSwitch(dt);
      if (!p.switching) { hudReloadUi.key = ''; }
    }
    if (p.healing) updateHeal(dt);
    if (p.boltTimer > 0) {
      const was = p.boltTimer; p.boltTimer -= dt;
      if (was > 0 && p.boltTimer <= 0) ZZAudio.boltAction();
    }
    const w = activeWeapon();
    if (input.fire && w.auto) tryFire();
  }

  /* =========================================================
     SHOOTING & DAMAGE
     ========================================================= */
  function spreadFor(w, p) {
    let s = lerp(w.spreadHip, w.spreadAds, p.adsT);
    if (p.moveAmt > 0.2) s *= 1 + p.moveAmt * 0.34 * (1 - p.adsT * 0.55);
    if (p.crouching) s *= 0.78;
    if (p.jumpY > 0.15) s *= 1.5;
    return s + state.bloom * (1 - p.adsT * 0.55);
  }

  function tryFire() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.switching || p.reload) return;
    if (p.healing) { cancelHeal(true); return; }
    if (p.fireCooldown > 0) return;
    const w = activeWeapon(), st = activeAmmo();
    if (st.mag <= 0) {
      p.fireCooldown = 0.25; ZZAudio.dryFire();
      if ((p.ammo[w.ammoName] || 0) > 0) startReload();
      else if (state.time - (state.lastEmptyToast || -9) > 1.3) { state.lastEmptyToast = state.time; showToast('弹药耗尽 · 切换武器或寻找弹药', 'warn', 1800); }
      return;
    }
    st.mag--;
    p.fireCooldown = 60 / w.fireRate;
    p.lastShotTime = state.time; state.shots++;
    const q = camera.quaternion;
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(q);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(q);
    const origin = new T.Vector3().copy(camera.position);
    const baseSpread = spreadFor(w, p);
    const muzzleStart = new T.Vector3().copy(origin)
      .addScaledVector(right, 0.155 * (1 - p.adsT * 0.55)).addScaledVector(up, -0.125 * (1 - p.adsT * 0.55)).addScaledVector(fwd, 0.52);
    const showTracerNow = !(w.scoped && p.adsT > 0.6);
    let anyHit = false;
    for (let i = 0; i < w.pellets; i++) {
      const d = fwd.clone();
      const ax = (Math.random() + Math.random() - 1) * baseSpread;
      const ay = (Math.random() + Math.random() - 1) * baseSpread;
      d.addScaledVector(right, ax).addScaledVector(up, ay).normalize();
      const res = fireHitscan(origin, d, w);
      if (res.hitEnemy) anyHit = true;
      if (showTracerNow && (i === 0 || Math.random() < 0.45)) showTracer(muzzleStart, res.end, i === 0 ? 0xffe4a6 : 0xffc37e, w.id === 'kar98' ? 0.16 : 0.07);
    }
    if (anyHit) state.hits++;
    const adsMul = lerp(1, 0.72, p.adsT);
    p.pitch = clamp(p.pitch + w.recoilV * adsMul * (0.82 + Math.random() * 0.36), -1.32, 1.32);
    p.yaw += (Math.random() - 0.5) * w.recoilH * 2 * adsMul;
    p.viewKick += w.recoilV * 1.25 * (0.75 + Math.random() * 0.45);
    p.gunKick = Math.min(1.45, p.gunKick + (w.id === 'kar98' ? 1.35 : 0.92));
    state.bloom = Math.min(0.036, state.bloom + w.spreadHip * 0.3);
    state.cameraShake = Math.min(0.028, state.cameraShake + (w.id === 'kar98' ? 0.018 : w.id === 's686' ? 0.012 : 0.004));
    vmFlashTime = 0.05; vmFlash.visible = true; vmFlash.material.rotation = Math.random() * TAU; vmFlash.scale.setScalar(rand(0.3, 0.5));
    muzzleLight.intensity = 3.4;
    ZZAudio.gunshot(w.sound, 0);
    if (w.bolt) p.boltTimer = 0.43;
    alertEnemies(w.alertRange || 36, p.x, p.z);
    if (st.mag === 0 && (p.ammo[w.ammoName] || 0) > 0) p.autoReloadDelay = 0.24;
  }

  function fireHitscan(origin, dir, w) {
    const worldHit = world.raycastWorld(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, w.range);
    let bestDist = worldHit.distance, target = null, head = false;
    const a = dir.x * dir.x + dir.z * dir.z;
    if (a > 0.00001) {
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i]; if (!e.alive) continue;
        const ox = origin.x - e.x, oz = origin.z - e.z;
        const b = 2 * (ox * dir.x + oz * dir.z);
        const c = ox * ox + oz * oz - 0.43 * 0.43;
        const disc = b * b - 4 * a * c;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t < 0.3 || t >= bestDist) continue;
        const hy = origin.y + dir.y * t;
        const local = hy - e.groundY;
        if (local < 0.0 || local > 1.97) continue;
        bestDist = t; target = e; head = local > 1.53;
      }
    }
    if (target) {
      const pt = origin.clone().addScaledVector(dir, bestDist);
      let dmg = w.damage;
      if (w.falloff) dmg *= clamp(1 - (bestDist - 7) / 28, 0.26, 1);
      if (head) dmg *= w.headMult;
      damageEnemy(target, dmg, head, pt, dir, w);
      return { end: pt, hitEnemy: true, enemy: target };
    }
    if (worldHit.hit) {
      const pt = worldHit.point.clone();
      spawnParticleBurst(pt, 'dust', 3, dir);
      if (worldHit.type !== 'terrain' && Math.random() < 0.35) spawnParticleBurst(pt, 'spark', 2, dir);
      return { end: pt, hitEnemy: false };
    }
    return { end: origin.clone().addScaledVector(dir, w.range), hitEnemy: false };
  }

  function damageEnemy(e, dmg, head, point, dir, w) {
    if (!e.alive) return;
    let finalDmg = dmg;
    if (!head && e.armor) finalDmg *= 0.85;
    if (head && e.helmet) finalDmg *= 0.92;
    finalDmg = Math.max(1, finalDmg);
    const before = e.hp;
    e.hp -= finalDmg;
    state.damageDealt += Math.min(before, finalDmg);
    e.lastHitTime = state.time; e.hitFlash = 0.09;
    e.investigate = { x: state.player.x, z: state.player.z, time: state.time };
    if (e.hp <= 0) {
      spawnParticleBurst(point, 'blood', head ? 8 : 5, dir);
      showHitmarker(head, true); ZZAudio.hit(head, true);
      eliminateEnemy(e, { cause: 'player', weaponName: w.name, headshot: head });
    } else {
      spawnParticleBurst(point, 'blood', head ? 5 : 3, dir);
      showHitmarker(head, false); ZZAudio.hit(head, false);
      if ((e.armor || e.helmet) && Math.random() < 0.35) ZZAudio.armorHit();
    }
  }

  function showHitmarker(head, kill) {
    dom.hitmarker.className = 'hitmarker';
    void dom.hitmarker.offsetWidth;
    dom.hitmarker.className = 'hitmarker show' + (kill ? ' kill' : head ? ' head' : '');
    if (state.hitmarkerTimer) clearTimeout(state.hitmarkerTimer);
    state.hitmarkerTimer = setTimeout(function () { dom.hitmarker.classList.remove('show'); }, 270);
  }

  function eliminateEnemy(e, info) {
    if (!e.alive) return;
    e.alive = false; e.hp = 0; e.deadTime = 0; e.engaged = false; e.moving = false;
    e.fallDir = Math.random() < 0.5 ? 1 : -1;
    if (e.vis && e.vis.flash) e.vis.flash.visible = false;
    if (e.vis && e.vis.jacket) { e.vis.jacket.emissiveIntensity = 0; e.vis.jacket.emissive.setRGB(0, 0, 0); }
    state.alive = Math.max(1, state.alive - 1);
    dropEnemyLoot(e);
    const wName = info.weaponName || WEAPONS[e.weaponId].name;
    if (info.cause === 'player') {
      state.kills++;
      addFeed('<span class="feed-k">淘汰</span><b class="you">你</b><span class="feed-gun">' + wName + '</span><span class="feed-arrow">→</span><b class="you">' + e.name + '</b><em>' + (info.headshot ? 'HEADSHOT' : '') + '</em>', info.headshot ? 'headshot' : '', 5200);
      showToast('<b>淘汰 ' + e.name + '</b>' + (info.headshot ? ' · 爆头' : ''), 'kill', 1700);
    } else if (info.cause === 'zone') {
      addFeed('<span class="feed-k">信号区</span><span>吞噬了</span><b>' + e.name + '</b><em>ZONE</em>', 'zone', 5200);
    } else if (info.cause === 'bot') {
      addFeed('<b>' + info.killerName + '</b><span class="feed-k">' + wName + '</span><span>淘汰</span><b>' + e.name + '</b>', '', 5200);
    }
    if (state.player.alive && state.alive <= 1 && !state.finishing) {
      state.alive = 1; endMatch(true, 'last', 1);
    }
  }

  function alertEnemies(radius, x, z) {
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]; if (!e.alive) continue;
      if (Math.hypot(e.x - x, e.z - z) < radius) {
        e.alerted = true; e.investigate = { x: x, z: z, time: state.time };
        if (!e.engaged) e.repathTimer = 0;
      }
    }
  }

  function enemyShoot(e) {
    const p = state.player; if (!p.alive || state.finishing) return;
    const eyeY = e.groundY + 1.34;
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 0.01;
    const ty = p.camY - 0.25;
    const d3 = Math.hypot(dx, ty - eyeY, dz) || 1;
    // safety check: never shoot through solid cover
    const block = world.raycastWorld(e.x, eyeY, e.z, dx / d3, (ty - eyeY) / d3, dz / d3, Math.max(0.1, d3 - 0.55));
    if (block.hit && block.distance < d3 - 0.6) { return; }
    e.lastShotTime = state.time; e.flashTime = 0.06;
    const start = new T.Vector3(e.x + Math.sin(e.root.rotation.y) * 0.92, eyeY, e.z + Math.cos(e.root.rotation.y) * 0.92);
    let hitChance = clamp(0.56 - dist * 0.0105 - (p.moveSpeed > 2.2 ? 0.11 : 0) - (p.sprinting ? 0.08 : 0) - (p.crouching ? 0.05 : 0), 0.055, 0.47);
    hitChance *= e.skill;
    if (e.weaponId === 's686') hitChance *= 0.68;
    if (e.weaponId === 'kar98') hitChance *= 0.75;
    const hit = Math.random() < hitChance;
    let end;
    if (hit) {
      end = new T.Vector3(p.x + rand(-0.17, 0.17), p.camY - 0.22 + rand(-0.2, 0.2), p.z + rand(-0.17, 0.17));
    } else {
      const nx = dx / dist, nz = dz / dist;
      const side = (Math.random() < 0.5 ? -1 : 1) * rand(0.48, 1.75);
      const along = rand(-0.7, 0.9);
      end = new T.Vector3(p.x - nz * side + nx * along, p.camY + rand(-0.8, 1.15), p.z + nx * side + nz * along);
    }
    showTracer(start, end, 0xffb774, 0.085);
    ZZAudio.gunshot(e.weaponId === 'ump' ? 'ump' : e.weaponId === 'kar98' ? 'kar98' : e.weaponId === 's686' ? 's686' : e.weaponId === 'm416' ? 'm416' : 'akm', dist);
    if (hit) {
      let dmg = rand(6.4, 9.8) + (e.weaponId === 'kar98' ? 6 : e.weaponId === 'akm' ? 1.2 : 0);
      if (e.weaponId === 'ump') dmg = rand(4.8, 7.2);
      if (e.weaponId === 's686') dmg = rand(4.5, 7.0);
      damagePlayer(dmg, e, { kind: 'bullet' });
    } else if (Math.random() < 0.35) {
      // subtle near-miss dust, only when it lands close to the ground
      const gy = ZZWorld.terrainHeight(end.x, end.z);
      if (end.y - gy < 0.4) { end.y = gy + 0.12; spawnParticleBurst(end, 'dust', 2, null); }
    }
  }

  function flashDamage() {
    dom.fxDamage.classList.add('hit');
    if (state.damageFxTimer) clearTimeout(state.damageFxTimer);
    state.damageFxTimer = setTimeout(function () { dom.fxDamage.classList.remove('hit'); }, 150);
  }
  function showDamageDir(sx, sz) {
    const p = state.player;
    const dx = sx - p.x, dz = sz - p.z, len = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const lx = (dx * rx + dz * rz) / len, lz = (dx * fx + dz * fz) / len;
    const ang = Math.atan2(lx, lz);
    dom.damageDir.style.transform = 'rotate(' + ang.toFixed(3) + 'rad)';
    dom.damageDir.classList.add('show');
    if (state.damageDirTimer) clearTimeout(state.damageDirTimer);
    state.damageDirTimer = setTimeout(function () { dom.damageDir.classList.remove('show'); }, 620);
  }

  function damagePlayer(amount, source, opts) {
    const p = state.player; if (!p.alive || state.mode !== 'playing' || state.finishing) return;
    opts = opts || {};
    let dmg = amount;
    if (opts.kind !== 'zone') {
      if (p.vest > 0) {
        const reduct = dmg * 0.26;
        const used = Math.min(p.vest, reduct * 1.5);
        p.vest -= used; dmg -= reduct;
        if (p.vest <= 0.01) { p.vest = 0; showToast('防弹衣已损毁', 'warn', 1600); }
      }
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.lastHurtTime = state.time;
    if (!opts.silent) {
      ZZAudio.hurt(clamp(amount / 20, 0.36, 1));
      flashDamage();
      if (source) showDamageDir(source.x, source.z);
    }
    if (p.hp <= 0) killPlayer(opts.kind === 'zone' ? 'zone' : 'bullet');
  }

  function applyZoneDamage(dt) {
    const p = state.player; if (!p.alive || state.finishing) return;
    p.hp = Math.max(0, p.hp - state.zoneDps * dt);
    p.lastHurtTime = state.time;
    if (p.hp <= 0) { p.hp = 0; killPlayer('zone'); }
  }

  function killPlayer(cause) {
    const p = state.player; if (!p.alive || state.finishing) return;
    p.alive = false; p.hp = 0;
    const rank = Math.max(1, state.alive);
    state.alive = Math.max(0, state.alive - 1);
    endMatch(false, cause, rank);
  }

  function endMatch(win, cause, rank) {
    if (state.finishing) return;
    state.finishing = true; state.paused = false;
    resetInputs(); input.adsTouch = false;
    if (dom.touchAim) dom.touchAim.classList.remove('active');
    if (dom.touchFire) dom.touchFire.classList.remove('ads');
    dom.actionProgress.classList.add('hidden'); dom.pickupPrompt.classList.add('hidden');
    if (dom.touchPickup) dom.touchPickup.classList.remove('visible');
    dom.outsideWarning.classList.add('hidden'); dom.fxZone.classList.remove('active'); dom.centerBanner.classList.add('hidden');
    dom.fxScope.classList.remove('active'); dom.scopeHint.classList.add('hidden');
    if (state.player.healing) { state.player.healing = null; }
    if (document.pointerLockElement === dom.gameCanvas) { try { document.exitPointerLock(); } catch (err) {} }
    state.result = {
      win: !!win, rank: win ? 1 : (rank || Math.max(1, state.alive + 1)), kills: state.kills,
      damage: Math.round(state.damageDealt), shots: state.shots, hits: state.hits,
      time: state.matchTime, cause: cause || ''
    };
    if (!win) state.result.rank = Math.min(state.result.rank, state.totalPlayers);
    if (state.mode === 'playing' || state.mode === 'dropping') state.mode = 'over';
    updateTouchVisibility();
    if (win) ZZAudio.victory(); else ZZAudio.defeat();
    state.endTimer = setTimeout(function () {
      state.endTimer = null;
      if (state.finishing) showResult();
    }, win ? 950 : 1100);
  }

  function showResult() {
    const r = state.result; if (!r) return;
    dom.hud.classList.add('hidden'); dom.touchControls.classList.add('hidden');
    dom.resultScreen.classList.remove('hidden');
    dom.resultScreen.classList.toggle('lose', !r.win);
    setText(dom.resultKicker, r.win ? 'WINNER WINNER · CHICKEN DINNER' : 'MISSION FAILED · 本局结束');
    setText(dom.resultRank, r.rank);
    setText(dom.resultTitle, r.win ? '胜利属于最后的生还者' : (r.cause === 'zone' ? '信号区吞噬了你' : '你已阵亡'));
    setText(dom.resultSub, r.win ? '大吉大利，今晚吃鸡！ · 灰港禁区征服成功' : (r.rank <= 3 ? '只差一步！你已进入前三，再来一局冲击冠军。' : '止步第 ' + r.rank + ' 名 · 下一次，记得提前进圈。'));
    setText(dom.resultKills, r.kills);
    setText(dom.resultDamage, r.damage);
    setText(dom.resultAccuracy, (r.shots > 0 ? Math.round(r.hits / r.shots * 100) : 0) + '%');
    setText(dom.resultTime, fmtTime(r.time));
  }

  /* =========================================================
     LOOT & PICKUPS
     ========================================================= */
  function updateNearLoot() {
    const p = state.player;
    if (!p.alive || state.mode !== 'playing') {
      if (state.nearLoot) { state.nearLoot = null; dom.pickupPrompt.classList.add('hidden'); dom.touchPickup.classList.remove('visible'); }
      return;
    }
    let best = null, bd = 2.9;
    for (let i = 0; i < state.loots.length; i++) {
      const l = state.loots[i]; if (l.taken) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d >= bd) continue;
      // Don't allow looting through walls or solid cover.
      const ly = l.gy + 0.72, ey = p.camY;
      const dx = l.x - p.x, dy = ly - ey, dz = l.z - p.z, dl = Math.hypot(dx, dy, dz) || 1;
      const hit = world.raycastWorld(p.x, ey, p.z, dx / dl, dy / dl, dz / dl, Math.max(0.1, dl - 0.15));
      if (hit.hit && hit.distance < dl - 0.32) continue;
      bd = d; best = l;
    }
    if (best !== state.nearLoot) {
      state.nearLoot = best;
      if (best) {
        setText(dom.pickupName, LOOT_TYPES[best.type].name);
        dom.pickupPrompt.classList.remove('hidden');
        dom.touchPickup.classList.add('visible');
      } else {
        dom.pickupPrompt.classList.add('hidden');
        dom.touchPickup.classList.remove('visible');
      }
    }
  }

  function pickupNearest() {
    const p = state.player;
    if (state.mode !== 'playing' || state.paused || state.finishing || !p.alive) return;
    if (p.healing || p.switching) return;
    const l = state.nearLoot || null;
    if (!l || l.taken) return;
    if (!applyLoot(l.type)) return;
    l.taken = true; l.root.visible = false; dynamicGroup.remove(l.root);
    const def = LOOT_TYPES[l.type];
    ZZAudio.pickup();
    addFeed('<span class="feed-k">物资</span> 拾取 <b>' + def.name + '</b>', 'loot', 3000);
    showToast('已拾取 <b>' + def.name + '</b>', '', 1500);
    state.nearLoot = null;
    dom.pickupPrompt.classList.add('hidden'); dom.touchPickup.classList.remove('visible');
    hudReloadUi.key = '';
  }

  function applyLoot(type) {
    const def = LOOT_TYPES[type], p = state.player; if (!def) return false;
    if (def.kind === 'weapon') {
      const w = WEAPONS[def.weapon]; if (!w) return false;
      if (!w.sidearm) {
        const prev = p.weapons.primary.id;
        p.weapons.primary = { id: w.id, mag: w.magSize };
        p.ammo[w.ammoName] = (p.ammo[w.ammoName] || 0) + (w.pickupAmmo || 0);
        p.reload = null; p.healing = null; dom.actionProgress.classList.add('hidden');
        if (p.slot !== 'primary') switchSlot('primary'); else { setSlotNow('primary'); p.switching = null; p.switching = { t: 0, d: 0.42, to: 'primary', applied: true }; }
        p.adsT = Math.min(p.adsT, 0.2);
      } else {
        p.weapons.secondary = { id: w.id, mag: w.magSize };
        p.ammo[w.ammoName] = (p.ammo[w.ammoName] || 0) + (w.pickupAmmo || 0);
        if (p.slot !== 'secondary') switchSlot('secondary');
      }
      ZZAudio.equip();
      showToast('<b>' + w.name + '</b> 已装备 · 备用弹药 +' + (w.pickupAmmo || 0));
    } else if (def.kind === 'ammo') {
      p.ammo[def.ammo] = (p.ammo[def.ammo] || 0) + def.amount;
    } else if (def.kind === 'med') {
      if (def.item === 'bandage') p.bandage = Math.min(8, p.bandage + def.amount);
      else if (def.item === 'firstaid') p.firstaid = Math.min(5, p.firstaid + def.amount);
      else if (def.item === 'energy') p.energy = Math.min(5, p.energy + def.amount);
    } else if (def.kind === 'armor') {
      if (def.armor === 'vest') {
        if (p.vest >= 99) { showToast('已装备完好的二级防弹衣'); return false; }
        p.vest = 100; ZZAudio.equip();
      } else {
        if (p.helmet >= 99) { showToast('已装备完好的二级头盔'); return false; }
        p.helmet = 100; ZZAudio.equip();
      }
    }
    hudReloadUi.key = '';
    return true;
  }

  /* =========================================================
     ZONE
     ========================================================= */
  function updateZone(dt) {
    const z = state.zone;
    if (state.mode === 'playing' && !state.paused && !state.finishing) {
      if (z.stage !== 'final') {
        z.timer -= dt;
        const ph = PHASES[z.phase];
        if (z.stage === 'wait') {
          if (z.timer <= 0) {
            z.stage = 'shrink'; z.timer = ph.shrink; z.startR = z.r; z.startX = z.x; z.startZ = z.z;
            showBanner('信号区 ' + (z.phase + 1) + ' 开始收缩', 'SIGNAL AREA CLOSING · SAFE RADIUS ' + ph.r + 'M', 'danger', 3300);
            ZZAudio.zoneShrink();
            addFeed('<span class="feed-k">信号区</span> 开始收缩 · 向白圈内转移 <em>PHASE ' + (z.phase + 1) + '</em>', 'warn', 4600);
          }
        } else if (z.stage === 'shrink') {
          const t = clamp(1 - z.timer / ph.shrink, 0, 1);
          const e = t * t * (3 - 2 * t);
          z.r = lerp(z.startR, ph.r, e); z.x = lerp(z.startX, ph.cx, e); z.z = lerp(z.startZ, ph.cz, e);
          if (z.timer <= 0) {
            z.x = ph.cx; z.z = ph.cz; z.r = ph.r; z.phase++;
            if (z.phase >= PHASES.length) {
              z.stage = 'final'; z.timer = 0;
              showBanner('最终信号区已锁定', 'FINAL CIRCLE · NO MORE SECOND CHANCES', 'danger', 3800);
              ZZAudio.warning();
              addFeed('<span class="feed-k">信号区</span> 最终决战开始 <em>FINAL CIRCLE</em>', 'warn', 5000);
            } else {
              z.stage = 'wait'; z.timer = PHASES[z.phase].wait;
              showBanner('第 ' + (z.phase + 1) + ' 阶段安全区已刷新', 'NEW SAFE ZONE MARKED ON MINIMAP', '', 3300);
              ZZAudio.warning();
              addFeed('<span class="feed-k">信号区</span> 新的安全区已刷新 <em>PHASE ' + (z.phase + 1) + '</em>', '', 4400);
            }
          }
        }
      }
    }
    state.zoneDps = 4 + z.phase * 2.5 + (z.stage === 'shrink' ? 0.5 : 0);
    if (state.mode === 'playing' || state.mode === 'dropping' || state.mode === 'over') {
      world.update(state.time, camera, { visible: true, x: z.x, z: z.z, r: z.r, opacity: state.finishing ? 0.65 : 1 });
    }
  }

  function resolveSkirmish() {
    const p = state.player;
    const aliveBots = state.enemies.filter(function (e) { return e.alive; });
    if (aliveBots.length < 3) return false; // keep the final fight for the player
    const distant = aliveBots.filter(function (e) { return Math.hypot(e.x - p.x, e.z - p.z) > 26 && state.time - e.lastHitTime > 3.5 && !e.engaged; });
    if (distant.length < 2) return false;
    const victim = distant[Math.floor(Math.random() * distant.length)];
    const killers = aliveBots.filter(function (e) { return e !== victim; }).sort(function (a, b) { return Math.hypot(a.x - victim.x, a.z - victim.z) - Math.hypot(b.x - victim.x, b.z - victim.z); });
    if (!killers.length) return false;
    let killer = killers[0];
    if (Math.hypot(killer.x - p.x, killer.z - p.z) < 20) {
      // don't fake a kill right next to the player
      const alt = killers.find(function (e) { return Math.hypot(e.x - p.x, e.z - p.z) > 24; });
      if (!alt) return false;
      killer = alt;
    }
    killer.lastShotTime = state.time;
    const w = WEAPONS[killer.weaponId];
    eliminateEnemy(victim, { cause: 'bot', killerName: killer.name, weaponName: w.name });
    return true;
  }

  function updateSkirmish(dt) {
    if (state.alive <= 3) return;
    state.skirmishTimer -= dt;
    if (state.skirmishTimer > 0) return;
    const ok = resolveSkirmish();
    const late = state.zone.phase >= 2;
    state.skirmishTimer = ok ? (late ? rand(3.5, 5.5) : rand(6, 9.5)) : 1.8;
  }

  /* =========================================================
     ENEMY AI
     ========================================================= */
  function updateEnemies(dt) {
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.alive) updateEnemy(e, dt); else updateDeadEnemy(e, dt);
      if (state.finishing) break;
    }
  }

  function moveEnemyStep(e, dirx, dirz, stepLen) {
    const base = Math.atan2(dirx, dirz);
    const offsets = [0, 0.55, -0.55, 1.05, -1.05, 1.65, -1.65];
    const p = state.player;
    for (let k = 0; k < offsets.length; k++) {
      const a = base + offsets[k];
      const nx = e.x + Math.sin(a) * stepLen, nz = e.z + Math.cos(a) * stepLen;
      if (Math.hypot(nx, nz) > 104.2) continue;
      if (world.pointCollides(nx, nz, 0.41)) continue;
      if (p.alive && Math.hypot(nx - p.x, nz - p.z) < 0.95) continue;
      let crowded = false;
      for (let j = 0; j < state.enemies.length; j++) {
        const o = state.enemies[j]; if (!o.alive || o === e) continue;
        if (Math.hypot(o.x - nx, o.z - nz) < 0.72) { crowded = true; break; }
      }
      if (crowded) continue;
      e.x = nx; e.z = nz; e.groundY = ZZWorld.terrainHeight(nx, nz);
      return true;
    }
    return false;
  }

  function updateDeadEnemy(e, dt) {
    e.deadTime += dt;
    const t = clamp(e.deadTime / 0.4, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    e.visual.rotation.x = e.fallDir * 1.47 * ease;
    if (e.deadTime > 15) e.visual.position.y = -(e.deadTime - 15) * 0.11;
    if (e.deadTime > 25 && e.root.visible) e.root.visible = false;
  }

  function updateEnemy(e, dt) {
    const p = state.player, zone = state.zone, now = state.time;
    const zd = Math.hypot(e.x - zone.x, e.z - zone.z);
    const outside = zd > zone.r - 0.1;
    if (outside) {
      e.hp -= state.zoneDps * dt;
      if (e.hp <= 0) { eliminateEnemy(e, { cause: 'zone' }); return; }
    }
    // hit flash
    if (e.hitFlash > 0) {
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const k = e.hitFlash / 0.09;
      e.vis.jacket.emissiveIntensity = 2.6 * k;
    } else if (e.vis.jacket.emissiveIntensity !== 0) {
      e.vis.jacket.emissiveIntensity = 0;
    }
    if (e.vis.flash) {
      if (e.flashTime > 0) { e.flashTime -= dt; e.vis.flash.visible = true; e.vis.flash.material.rotation = Math.random() * TAU; }
      else if (e.vis.flash.visible) e.vis.flash.visible = false;
    }
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 0.001;
    // perception
    e.thinkTimer -= dt;
    if (e.thinkTimer <= 0) {
      e.thinkTimer = rand(0.2, 0.34);
      let canSee = false;
      if (p.alive && state.matchTime > 8.0) {
        const range = e.detectRange * (p.crouching ? 0.86 : 1) * (state.matchTime < 22 ? 0.82 : 1);
        if (dist < range) {
          const eyeY = e.groundY + 1.48;
          const tx = p.x - e.x, ty = (p.camY - 0.25) - eyeY, tz = p.z - e.z;
          const d3 = Math.hypot(tx, ty, tz) || 1;
          const hit = world.raycastWorld(e.x, eyeY, e.z, tx / d3, ty / d3, tz / d3, Math.max(0.1, d3 - 0.55));
          canSee = !(hit.hit && hit.distance < d3 - 0.7);
        }
      }
      if (canSee) {
        if (!e.engaged) { e.engageStart = now; e.burstCooldown = rand(0.65, 1.15); e.burstLeft = 0; }
        e.engaged = true; e.lastSeen = now;
      } else {
        e.engaged = false;
      }
      if (e.engaged) e.investigate = { x: p.x, z: p.z, time: now };
    }
    let mvx = 0, mvz = 0, speed = e.baseSpeed, face = e.facingTarget, wantsMove = false;
    if (e.engaged && p.alive) {
      face = Math.atan2(dx, dz);
      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeTimer = rand(0.9, 2.2);
        e.strafeDir = Math.random() < 0.5 ? -1 : 1;
        if (dist < 7) e.strafeDir = e.strafeDir === 1 ? -1 : 1;
      }
      const nx = dx / dist, nz = dz / dist;
      mvx = -nz * e.strafeDir; mvz = nx * e.strafeDir;
      if (dist < 7.2) { mvx -= nx * 0.85; mvz -= nz * 0.85; }
      else if (dist > 27) { mvx += nx * 0.55; mvz += nz * 0.55; }
      speed = 2.25; wantsMove = true;
      // burst fire: small first burst, pauses between
      if (e.burstLeft > 0) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && now - e.engageStart > 0.55) {
          enemyShoot(e);
          e.burstLeft--; e.fireTimer = rand(0.15, 0.22);
          if (e.burstLeft === 0) e.burstCooldown = rand(0.95, 2.0);
        }
      } else {
        e.burstCooldown -= dt;
        if (e.burstCooldown <= 0 && now - e.engageStart > 0.55) {
          e.burstLeft = 2 + Math.floor(Math.random() * 3); e.fireTimer = 0.03;
        }
      }
    } else {
      e.repathTimer -= dt;
      let tx = e.x, tz = e.z, hasTarget = false;
      if (outside) {
        const ang = e.id * 2.39996;
        const off = Math.min(zone.r * 0.42, 5.8);
        let ox = zone.x + Math.cos(ang) * off, oz = zone.z + Math.sin(ang) * off;
        if (world.pointCollides(ox, oz, 0.6)) { ox = zone.x; oz = zone.z; }
        e.moveTarget = { x: ox, z: oz }; tx = ox; tz = oz; hasTarget = true;
        if (e.repathTimer > 1.0) e.repathTimer = 1.0;
      } else if (e.investigate && now - e.investigate.time < 11) {
        const idist = Math.hypot(e.investigate.x - e.x, e.investigate.z - e.z);
        if (idist > 3.2) { tx = e.investigate.x; tz = e.investigate.z; hasTarget = true; }
        else e.investigate = null;
      }
      if (!hasTarget) {
        if (!e.moveTarget || Math.hypot(e.moveTarget.x - e.x, e.moveTarget.z - e.z) < 1.9 || e.repathTimer <= 0) {
          const a = Math.random() * TAU, rr = 3 + Math.random() * 9;
          let mx = e.home.x + Math.cos(a) * rr, mz = e.home.z + Math.sin(a) * rr;
          if (zone.r < 32) {
            const ga = Math.random() * TAU, gr = Math.random() * Math.min(zone.r * 0.6, 8);
            mx = zone.x + Math.cos(ga) * gr; mz = zone.z + Math.sin(ga) * gr;
          }
          const pos = findFreeSpotNear(mx, mz, 6);
          e.moveTarget = { x: pos.x, z: pos.z }; e.repathTimer = rand(3.5, 7.2);
        }
        tx = e.moveTarget.x; tz = e.moveTarget.z; hasTarget = true;
      }
      const tdx = tx - e.x, tdz = tz - e.z, td = Math.hypot(tdx, tdz);
      if (hasTarget && td > 0.6) {
        mvx = tdx / td; mvz = tdz / td; face = Math.atan2(mvx, mvz); wantsMove = true;
      }
      speed = outside ? 4.2 : (e.investigate ? 3.6 : e.baseSpeed);
    }
    let moved = false;
    if (wantsMove) {
      const ml = Math.hypot(mvx, mvz);
      if (ml > 0.01) {
        mvx /= ml; mvz /= ml; speed = Math.min(speed, 4.5);
        moved = moveEnemyStep(e, mvx, mvz, speed * dt);
        if (!moved) { e.strafeTimer = 0; if (!outside) e.repathTimer = 0; }
      }
    }
    e.moving = moved;
    e.moveAmt = damp(e.moveAmt, moved ? 1 : 0, 10, dt);
    e.walkPhase += dt * (moved ? 7.4 : 1.2);
    e.facingTarget = face;
    e.root.rotation.y = lerpAngle(e.root.rotation.y, e.facingTarget, 1 - Math.exp(-dt * 9));
    e.root.position.set(e.x, e.groundY, e.z);
    const swing = Math.sin(e.walkPhase) * 0.56 * e.moveAmt;
    e.vis.legL.rotation.x = damp(e.vis.legL.rotation.x, swing, 14, dt);
    e.vis.legR.rotation.x = damp(e.vis.legR.rotation.x, -swing, 14, dt);
    e.visual.position.y = damp(e.visual.position.y, Math.abs(Math.sin(e.walkPhase * 2)) * 0.025 * e.moveAmt, 12, dt);
    if (e.vis.armL) { e.vis.armL.rotation.z = -0.34 - e.flashTime * 1.4; }
    e.visual.rotation.x = 0;
  }

  /* =========================================================
     FRAME UPDATES
     ========================================================= */
  function canPlayerStand(x, z) {
    if (Math.hypot(x, z) > 104.6) return false;
    if (world.pointCollides(x, z, 0.42)) return false;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]; if (!e.alive) continue;
      if (Math.hypot(e.x - x, e.z - z) < 0.68) return false;
    }
    return true;
  }

  function setFov(v) {
    if (Math.abs(camera.fov - v) > 0.004) { camera.fov = v; camera.updateProjectionMatrix(); }
  }

  function updatePlayer(dt) {
    const p = state.player; if (!p.alive) return;
    const w = activeWeapon(), st = activeAmmo();
    let ix = 0, iz = 0;
    if (touchMode) { ix = input.joyX; iz = input.joyY; }
    else {
      ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      iz = (input.fwd ? 1 : 0) - (input.back ? 1 : 0);
    }
    let mlen = Math.hypot(ix, iz); if (mlen > 1) { ix /= mlen; iz /= mlen; }
    const fX = -Math.sin(p.yaw), fZ = -Math.cos(p.yaw), rX = Math.cos(p.yaw), rZ = -Math.sin(p.yaw);
    let mX = rX * ix + fX * iz, mZ = rZ * ix + fZ * iz;
    const mm = Math.hypot(mX, mZ); if (mm > 1) { mX /= mm; mZ /= mm; }
    const wantSprint = (((input.sprint && iz > 0.35) || (touchMode && input.joyY > 0.84 && Math.abs(input.joyX) < 0.38)) && !input.ads && !p.crouching && !p.reload && !p.switching && !p.healing);
    let speed = 5.05;
    if (p.crouching) speed = 2.8;
    if (wantSprint) speed = 7.25;
    if (p.reload || p.switching) speed *= 0.88;
    if (p.healing) speed *= 0.55;
    if (p.adsT > 0.5) speed *= 0.64;
    if (p.boostTime > 0) speed *= 1.06;
    if (p.jumpY > 0.001) speed *= 0.96;
    p.sprinting = wantSprint && p.jumpY <= 0.001;
    p.velX = damp(p.velX, mX * speed, mm > 0.05 ? 12 : 16, dt);
    p.velZ = damp(p.velZ, mZ * speed, mm > 0.05 ? 12 : 16, dt);
    let nx = p.x + p.velX * dt, nz = p.z + p.velZ * dt;
    if (Math.hypot(nx, nz) > 104.6) {
      const k = 104.6 / Math.hypot(nx, nz); nx = p.x + (nx - p.x) * 0; nz = p.z;
      p.velX = 0; p.velZ = 0;
      if (state.boundaryCooldown <= 0) { showToast('已到达战区边界 · 请向信号区内移动', 'warn', 1800); state.boundaryCooldown = 3; }
    }
    if (!canPlayerStand(nx, nz)) {
      if (canPlayerStand(nx, p.z)) { nz = p.z; p.velZ = 0; }
      else if (canPlayerStand(p.x, nz)) { nx = p.x; p.velX = 0; }
      else { nx = p.x; nz = p.z; p.velX = 0; p.velZ = 0; }
    }
    p.x = nx; p.z = nz;
    // jump / gravity
    if (p.jumpY > 0.001 || p.jumpVel > 0) {
      p.jumpY += p.jumpVel * dt; p.jumpVel -= 21 * dt;
      if (p.jumpY <= 0) { p.jumpY = 0; if (p.jumpVel < -2.2) ZZAudio.land(); p.jumpVel = 0; }
    }
    p.moveSpeed = Math.hypot(p.velX, p.velZ);
    p.moveAmt = damp(p.moveAmt, clamp(p.moveSpeed / 5.05, 0, 1.35), 10, dt);
    if (p.moveSpeed > 0.55 && p.jumpY <= 0.001) {
      p.stepAcc += p.moveSpeed * dt;
      const stride = p.sprinting ? 3.65 : p.crouching ? 2.2 : 2.85;
      if (p.stepAcc > stride) { p.stepAcc = 0; ZZAudio.step(p.sprinting, p.crouching); }
      p.bobPhase += dt * (p.sprinting ? 11.5 : 8.8) * clamp(p.moveSpeed / 5.05, 0.45, 1.45);
    } else {
      p.stepAcc = Math.min(p.stepAcc, 1.2);
    }
    p.crouchT = damp(p.crouchT, p.crouching ? 1 : 0, 11, dt);
    const wantAds = input.ads && !p.reload && !p.switching && !p.healing;
    p.adsT = damp(p.adsT, wantAds ? 1 : 0, 13, dt);
    if (Math.abs(p.adsT - (wantAds ? 1 : 0)) < 0.004) p.adsT = wantAds ? 1 : 0;
    p.sprintT = damp(p.sprintT, p.sprinting ? 1 : 0, 8, dt);
    if (p.boostTime > 0) {
      p.boostTime = Math.max(0, p.boostTime - dt);
      if (p.hp < 100) p.hp = Math.min(100, p.hp + dt * 0.8);
    }
    // Signal zone
    const z = state.zone;
    const outside = Math.hypot(p.x - z.x, p.z - z.z) > z.r;
    if (outside !== p.outside) {
      p.outside = outside;
      dom.fxZone.classList.toggle('active', outside);
      dom.outsideWarning.classList.toggle('hidden', !outside);
      if (outside) showToast('你已进入信号区外 · 持续损失生命值', 'warn', 2400);
    }
    if (outside) { applyZoneDamage(dt); if (!p.alive) return; }
    // Camera
    const gy = ZZWorld.terrainHeight(p.x, p.z);
    const bobY = Math.sin(p.bobPhase * 2) * 0.017 * p.moveAmt * (1 - 0.55 * p.adsT);
    const bobSide = Math.cos(p.bobPhase) * 0.013 * p.moveAmt * (1 - 0.72 * p.adsT);
    p.camY = gy + lerp(1.68, 1.08, p.crouchT) + p.jumpY + bobY;
    camera.position.set(p.x + rX * bobSide, p.camY, p.z + rZ * bobSide);
    const localStrafe = p.velX * rX + p.velZ * rZ;
    const strafeTilt = clamp(localStrafe * 0.0022, -0.017, 0.017) * (1 - p.adsT * 0.72);
    const bobRoll = Math.sin(p.bobPhase) * 0.0035 * p.moveAmt * (1 - p.adsT * 0.6);
    p.roll = damp(p.roll, strafeTilt + bobRoll, 9, dt);
    const shiver = state.cameraShake;
    camera.rotation.set(clamp(p.pitch + p.viewKick, -1.42, 1.42), p.yaw, p.roll + (Math.random() - 0.5) * shiver);
    const adsEase = p.adsT * p.adsT * (3 - 2 * p.adsT);
    const targetFov = lerp(BASE_FOV + p.sprintT * 3.0, w.adsFov, adsEase);
    setFov(damp(camera.fov, targetFov, 14, dt));
    state.cameraShake = Math.max(0, state.cameraShake - dt * 0.075);
    // auto reload
    if (st.mag <= 0 && !p.reload && !p.switching && p.fireCooldown <= 0 && !p.healing && (p.ammo[w.ammoName] || 0) > 0) startReload();
  }

  function updateWeaponViewmodel(dt) {
    const p = state.player, w = activeWeapon();
    if (!vmModalOk()) return;
    const adsT = p.adsT;
    const hip = w.vmPos, ads = w.adsPos;
    let x = lerp(hip[0], ads[0], adsT), y = lerp(hip[1], ads[1], adsT), z = lerp(hip[2], ads[2], adsT);
    const bobAmp = p.moveAmt * (1 - 0.8 * adsT);
    x += Math.cos(p.bobPhase) * 0.008 * bobAmp;
    y += Math.sin(p.bobPhase * 2) * 0.007 * bobAmp;
    y += Math.sin(state.time * 1.6) * 0.0024 * (1 - adsT * 0.65);
    x += Math.sin(state.time * 0.8) * 0.0016 * (1 - adsT * 0.72);
    const sp = p.sprintT * (1 - adsT);
    y -= 0.04 * sp; x -= 0.025 * sp; z += 0.025 * sp;
    let rx = 0.24 * sp, ry = 0.06 * sp, rz = 0.32 * sp;
    const kick = clamp(p.gunKick, 0, 1.5);
    z += kick * 0.068; y += kick * 0.006; rx += kick * 0.06; rz += kick * 0.012;
    p.gunKick = Math.max(0, p.gunKick - dt * (8 + p.gunKick * 12));
    if (p.reload) {
      const t = clamp(p.reload.t / p.reload.d, 0, 1), s = Math.sin(t * Math.PI);
      y -= s * 0.15; rx += s * 0.5; rz += s * 0.24; ry += s * 0.16; x += s * 0.03;
    }
    if (p.healing) {
      const t = clamp(p.healing.t / p.healing.d, 0, 1), s = Math.sin(t * Math.PI);
      y -= s * 0.2; rx += s * 0.38; rz += s * 0.32; x += s * 0.02;
    }
    if (p.switching) {
      const t = clamp(p.switching.t / p.switching.d, 0, 1), s = Math.sin(t * Math.PI);
      y -= s * 0.24; rx += s * 0.32; rz += s * 0.25;
    }
    vmRoot.position.set(x, y, z); vmRoot.rotation.set(rx, ry, rz);
    const scoped = w.scoped && adsT > 0.82;
    vmRoot.visible = state.mode === 'playing' && p.alive && !scoped;
    vmFlash.position.copy(vmModels[w.id].userData.muzzle);
    if (vmFlashTime > 0) { vmFlashTime -= dt; vmFlash.visible = true; } else if (vmFlash.visible) vmFlash.visible = false;
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 36);
    const scopeOn = w.scoped && adsT > 0.7;
    dom.fxScope.classList.toggle('active', scopeOn);
    dom.scopeHint.classList.toggle('hidden', !scopeOn);
    if (scopeOn) setText(dom.scopeHint, touchMode ? '再次点击瞄准按钮退出瞄准' : '松开右键退出瞄准');
  }
  function vmModalOk() { return !!(state.player && state.player.alive && state.mode === 'playing'); }

  function updateLoots(dt) {
    const t = state.time;
    const p = state.player;
    for (let i = 0; i < state.loots.length; i++) {
      const l = state.loots[i]; if (l.taken) continue;
      const near = Math.hypot(l.x - p.x, l.z - p.z) < 24;
      if (l.root.visible !== near) l.root.visible = near;
      if (!near) continue;
      const wave = t * 1.25 + l.phase;
      l.item.rotation.y = wave;
      l.item.position.y = 0.72 + Math.sin(t * 2.3 + l.phase) * 0.07;
      l.beamMat.opacity = 0.32 + Math.sin(t * 2.1 + l.phase) * 0.07;
      l.ringMat.opacity = 0.64 + Math.sin(t * 3.0 + l.phase) * 0.16;
    }
  }

  function updateFx(dt) {
    for (let i = 0; i < state.tracers.length; i++) {
      const t = state.tracers[i]; if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) { t.line.visible = false; t.line.material.opacity = 0; }
      else t.line.material.opacity = 0.86 * (t.life / t.max);
    }
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i]; if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.sprite.visible = false; continue; }
      p.vy -= p.gravity * dt;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      p.vx *= (1 - dt * 2.2); p.vz *= (1 - dt * 2.2);
      const k = 1 - p.life / p.maxLife;
      const sc = lerp(p.s0, p.s1, Math.sqrt(clamp(k, 0, 1)));
      p.sprite.scale.set(sc, sc, 1);
      p.mat.opacity = (1 - k) * (p.gravity < 0 ? 0.42 : 0.86);
    }
  }

  /* =========================================================
     HUD
     ========================================================= */
  const hudReloadUi = { key: '' };

  function updateHud() {
    const p = state.player, w = activeWeapon(), a = activeAmmo(), z = state.zone;
    const hp = Math.max(0, p.hp);
    setWidth(dom.hpFill, hp);
    setWidth(dom.boostFill, p.boostTime > 0 ? (p.boostTime / 12) * 100 : 0);
    setText(dom.hpNum, Math.ceil(hp));
    const hpRow = dom.hpFill.parentElement.parentElement;
    if (hpRow) hpRow.classList.toggle('danger', hp <= 30);
    const critical = hp <= 30;
    const outside = !!p.outside;
    let status = '状态良好', cls = 'vital-status';
    if (!p.alive) { status = '已阵亡'; cls += ' danger'; }
    else if (outside) { status = '信号区外'; cls += ' danger'; }
    else if (p.healing) { status = '治疗中'; cls += ' warn'; }
    else if (critical) { status = '生命垂危'; cls += ' danger'; }
    else if (p.boostTime > 0) { status = '能量提升'; }
    else if (p.crouching) { status = '蹲姿 · 稳定'; }
    setText(dom.vitalStatus, status); setClass(dom.vitalStatus, cls);
    // gear
    dom.gearVest.classList.toggle('active', p.vest > 0.01);
    dom.gearVest.lastElementChild.textContent = p.vest > 0.01 ? '二级甲' : '无甲';
    dom.gearVest.title = p.vest > 0.01 ? '二级防弹衣 · 耐久 ' + Math.round(p.vest) + '%' : '未装备防弹衣';
    dom.gearHelmet.classList.toggle('active', p.helmet > 0.01);
    dom.gearHelmet.lastElementChild.textContent = p.helmet > 0.01 ? '二级盔' : '无头盔';
    dom.gearHelmet.title = p.helmet > 0.01 ? '二级头盔 · 耐久 ' + Math.round(p.helmet) + '%' : '未装备头盔';
    setClass(dom.gearBandage, 'gear-item med' + (p.bandage <= 0 ? ' exhausted' : ''));
    setClass(dom.gearFirstaid, 'gear-item med' + (p.firstaid <= 0 ? ' exhausted' : ''));
    setClass(dom.gearEnergy, 'gear-item med' + (p.energy <= 0 ? ' exhausted' : ''));
    setText(dom.bandageCount, p.bandage); setText(dom.firstaidCount, p.firstaid); setText(dom.energyCount, p.energy);
    // weapon
    setClass(dom.slotPrimary, 'weapon-slot' + (p.slot === 'primary' ? ' active' : ''));
    setClass(dom.slotSecondary, 'weapon-slot' + (p.slot === 'secondary' ? ' active' : ''));
    setText(dom.slotPrimaryName, WEAPONS[p.weapons.primary.id].name);
    setText(dom.slotSecondaryName, WEAPONS[p.weapons.secondary.id].name);
    setText(dom.weaponType, w.kind + ' · ' + w.ammoName);
    setText(dom.fireMode, w.auto ? '全自动' : w.id === 'kar98' ? '栓动' : w.id === 's686' ? '双发' : '单发');
    setText(dom.ammoMag, a.mag);
    setText(dom.ammoReserve, p.ammo[w.ammoName] || 0);
    dom.ammoMag.classList.toggle('low', a.mag <= Math.ceil(w.magSize * 0.25));
    setText(dom.ammoWeapon, w.name); // small element inside gets overwritten by textContent, rebuild below if needed
    // keep the weapon name + subtitle markup consistent
    const wKey = w.id + '|' + w.kind;
    if (hudReloadUi.wKey !== wKey) {
      hudReloadUi.wKey = wKey;
      dom.ammoWeapon.innerHTML = w.name + ' <small>' + w.kind + '</small>';
    }
    // reload hint
    let rk, rh, rcls = 'reload-hint';
    if (p.reload) { rk = 'reloading:' + Math.max(0, p.reload.d - p.reload.t).toFixed(1); rh = '装填中 · ' + Math.max(0, p.reload.d - p.reload.t).toFixed(1) + 's'; rcls += ' reloading'; }
    else if (a.mag <= 0) { rk = 'empty:' + (p.ammo[w.ammoName] || 0); rh = (p.ammo[w.ammoName] || 0) > 0 ? '装填弹药' : '弹药耗尽'; }
    else { rk = 'ready'; rh = '<kbd>R</kbd> 装填弹药'; }
    if (hudReloadUi.key !== rk) { hudReloadUi.key = rk; dom.reloadHint.innerHTML = rh; setClass(dom.reloadHint, rcls); }
    // counts
    setText(dom.aliveCount, Math.max(0, state.alive));
    setText(dom.killCount, state.kills);
    setText(dom.rankNum, Math.max(1, state.alive));
    // crosshair
    const hideCross = p.adsT > 0.55 || p.sprinting || p.reload || p.switching || (w.scoped && p.adsT > 0.5);
    setClass(dom.crosshair, 'crosshair' + (hideCross ? ' ads' : ''));
    const sprd = spreadFor(w, p);
    const gap = 4.5 + clamp(sprd * 460, 0, 30) + (p.moveAmt * 2.2) + (p.gunKick * 2.2);
    setStyleVar(dom.crosshair, '--gap', gap.toFixed(1) + 'px');
    // zone panel
    setText(dom.outsideDps, Math.round(state.zoneDps) + ' HP/S');
    if (z.stage === 'final') {
      setText(dom.zonePhase, '最终信号区'); setText(dom.zoneStatus, '已锁定'); setText(dom.zoneTimer, 'FINAL');
      dom.zoneBar.style.width = '100%'; dom.zonePanel.classList.add('danger');
    } else {
      const ph = PHASES[z.phase];
      setText(dom.zonePhase, '信号区 ' + (z.phase + 1) + ' / ' + PHASES.length);
      if (z.stage === 'wait') {
        setText(dom.zoneStatus, '即将收缩'); setText(dom.zoneTimer, fmtTime(z.timer));
        dom.zoneBar.style.width = clamp(z.timer / ph.wait * 100, 0, 100).toFixed(1) + '%';
        dom.zonePanel.classList.toggle('danger', outside);
      } else {
        setText(dom.zoneStatus, '正在收缩'); setText(dom.zoneTimer, fmtTime(z.timer));
        dom.zoneBar.style.width = clamp(z.timer / ph.shrink * 100, 0, 100).toFixed(1) + '%';
        dom.zonePanel.classList.add('danger');
      }
    }
    // minimap coordinate
    const col = clamp(Math.floor((p.x + 104) / 26), 0, 7), row = clamp(8 - Math.floor((p.z + 104) / 26), 1, 8);
    setText(dom.minimapCoords, String.fromCharCode(65 + col) + '-' + pad2(row));
    // progress
    if (p.healing) {
      const t = clamp(p.healing.t / p.healing.d, 0, 1);
      dom.progressBar.style.width = (t * 100).toFixed(1) + '%';
      setText(dom.progressTime, Math.max(0, p.healing.d - p.healing.t).toFixed(1) + 's');
    }
    updateCompass();
    drawMinimap();
  }

  function drawMinimap() {
    const ctx = miniCtx; if (!ctx || !mapMini) return;
    const w = MAP_MINI.w, h = MAP_MINI.h, cx = w / 2, cy = h / 2, sc = MAP_MINI.scale;
    const z = state.zone, p = state.player;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, MAP_MINI.radius, 0, TAU); ctx.clip();
    ctx.drawImage(mapMini, 0, 0);
    // blue tint outside current safe circle
    const zx = cx + z.x * sc, zy = cy + z.z * sc, zr = Math.max(1, z.r * sc);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.arc(zx, zy, zr, 0, TAU, true);
    ctx.fillStyle = 'rgba(38, 116, 255, 0.24)'; ctx.fill('evenodd');
    // next safe zone target
    if (z.stage !== 'final') {
      const ph = PHASES[z.phase];
      ctx.beginPath(); ctx.arc(cx + ph.cx * sc, cy + ph.cz * sc, ph.r * sc, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fill();
      ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(250,251,238,0.95)'; ctx.lineWidth = 3.2; ctx.stroke(); ctx.setLineDash([]);
    }
    // current safe circle
    ctx.beginPath(); ctx.arc(zx, zy, zr, 0, TAU);
    ctx.strokeStyle = 'rgba(82,174,255,0.95)'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = '#f5f6e8'; ctx.lineWidth = 3; ctx.stroke();
    // enemies (only near the player or those who just fired)
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]; if (!e.alive) continue;
      const dist = Math.hypot(e.x - p.x, e.z - p.z);
      if (dist > 44 && state.time - e.lastShotTime > 3.5 && !e.engaged) continue;
      const ex = cx + e.x * sc, ey = cy + e.z * sc;
      if (e.engaged) {
        ctx.beginPath(); ctx.arc(ex, ey, 8, 0, TAU); ctx.strokeStyle = 'rgba(255,95,76,.55)'; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(ex, ey, 4.6, 0, TAU); ctx.fillStyle = '#ff5a4a'; ctx.fill();
      ctx.strokeStyle = 'rgba(20,10,9,.8)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // player arrow + view cone
    const px = cx + p.x * sc, py = cy + p.z * sc;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-p.yaw);
    const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
    cone.addColorStop(0, 'rgba(214,255,63,0.28)'); cone.addColorStop(0.55, 'rgba(214,255,63,0.09)'); cone.addColorStop(1, 'rgba(214,255,63,0)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 62, -Math.PI / 2 - 0.64, -Math.PI / 2 + 0.64); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6ff3f'; ctx.strokeStyle = '#0a130b'; ctx.lineWidth = 4.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9.5, 10.5); ctx.lineTo(0, 5.5); ctx.lineTo(-9.5, 10.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    // inner bezel shadow
    ctx.beginPath(); ctx.arc(cx, cy, MAP_MINI.radius - 3, 0, TAU); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 6; ctx.stroke();
  }

  /* =========================================================
     CAMERA / LOOPS
     ========================================================= */
  function lobbyCamera(dt) {
    const t = state.time;
    const ang = 0.7 + Math.sin(t * 0.045) * 0.17;
    const rad = 55;
    camera.position.set(-6 + Math.cos(ang) * rad, 21 + Math.sin(t * 0.11) * 0.7, -2 + Math.sin(ang) * rad);
    camera.lookAt(-7, 3.4, -8);
    camera.rotation.z = 0;
    setFov(53);
    if (vmRoot) vmRoot.visible = false;
    if (world) world.update(state.time, camera, { visible: false });
    if (fxGroup) fxGroup.visible = false;
    if (dom.lobbyRadar && !dom.lobby.classList.contains('hidden')) drawLobbyRadar();
  }

  function updatePlaying(dt) {
    state.matchTime += dt;
    updatePlayerActions(dt);
    updatePlayer(dt);
    if (state.finishing) return;
    updateZone(dt);
    updateSkirmish(dt);
    updateNearLoot();
    updateEnemies(dt);
    if (state.finishing) return;
    updateLoots(dt);
    updateFx(dt);
    updateWeaponViewmodel(dt);
    world.update(state.time, camera, { visible: true, x: state.zone.x, z: state.zone.z, r: state.zone.r, opacity: 1 });
    updateHud();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - state.lastFrame) / 1000; state.lastFrame = now;
    if (!isFinite(dt) || dt < 0) dt = 0.016;
    dt = Math.min(dt, 0.05);
    state.time += dt;
    if (state.mode === 'loading') return;

    if (state.mode === 'lobby' || state.mode === 'loading') {
      fxGroup.visible = false; dynamicGroup.visible = false;
      lobbyCamera(dt);
      renderer.render(scene, camera);
      return;
    }
    if (state.mode === 'dropping') {
      fxGroup.visible = true;
      if (!state.paused) { state.matchTime += dt; updatePlayerActions(dt); updateDrop(dt); }
      if (state.mode === 'dropping') { updateHud(); world.update(state.time, camera, { visible: false }); }
      renderer.render(scene, camera);
      return;
    }
    if (state.mode === 'playing') {
      fxGroup.visible = true;
      if (!state.paused && !state.modalOpen) updatePlaying(dt);
      else if (state.paused) { world.update(state.time, camera, { visible: true, x: state.zone.x, z: state.zone.z, r: state.zone.r, opacity: 1 }); }
      renderer.render(scene, camera);
      return;
    }
    // over / result: keep rendering the frozen battlefield (some particles / zone wall can still animate slowly)
    if (state.mode === 'over') {
      updateFx(dt);
      world.update(state.time, camera, { visible: true, x: state.zone.x, z: state.zone.z, r: state.zone.r, opacity: 0.65 });
      renderer.render(scene, camera);
      return;
    }
    renderer.render(scene, camera);
  }

  /* =========================================================
     DEBUG / PUBLIC HOOKS
     ========================================================= */
  window.__zoneZero = {
    state: state, input: input, WEAPONS: WEAPONS, LOOT_TYPES: LOOT_TYPES, PHASES: PHASES,
    start: startMatch, skipDrop: skipDrop, backToLobby: backToLobby, endMatch: endMatch,
    tryFire: tryFire, startReload: startReload, startHeal: startHeal, pickupNearest: pickupNearest, toggleCrouch: toggleCrouch, tryJump: tryJump,
    fireHitscan: fireHitscan, damageEnemy: damageEnemy, eliminateEnemy: eliminateEnemy,
    switchSlot: switchSlot, alertEnemies: alertEnemies,
    get camera() { return camera; }, get scene() { return scene; }, get renderer() { return renderer; }, get world() { return world; },
    get enemies() { return state.enemies; }, get loots() { return state.loots; },
    teleport: function (x, z) { const p = state.player; p.x = x; p.z = z; p.camY = ZZWorld.terrainHeight(x, z) + 1.68; },
    forceZone: function (phase, stage, timer) { state.zone.phase = phase; state.zone.stage = stage; state.zone.timer = timer; const ph = PHASES[Math.min(phase, PHASES.length - 1)]; state.zone.x = ph.cx; state.zone.z = ph.cz; state.zone.r = ph.r; },
    startAt: function () { startMatch(); skipDrop(); },
    damagePlayer: damagePlayer,
    // Deterministic fixed-step simulation used by automated browser tests (keeps rendering out of the loop)
    step: function (seconds, stepDt) {
      const dt = stepDt || 1 / 60; const n = Math.min(1800, Math.ceil(seconds / dt));
      for (let i = 0; i < n; i++) {
        if (state.mode !== 'playing' || state.paused || state.finishing) break;
        state.time += dt; state.matchTime += dt;
        updatePlayerActions(dt); updatePlayer(dt);
        if (state.finishing || state.mode !== 'playing') break;
        updateZone(dt); updateSkirmish(dt); updateNearLoot(); updateEnemies(dt);
        if (state.finishing || state.mode !== 'playing') break;
        updateLoots(dt); updateFx(dt); updateWeaponViewmodel(dt);
        world.update(state.time, camera, { visible: true, x: state.zone.x, z: state.zone.z, r: state.zone.r, opacity: 1 });
      }
      if (state.mode === 'playing' || state.mode === 'dropping') updateHud();
      return state.mode;
    },
    aimAt: function (x, y, z) {
      const p = state.player; const dx = x - p.x, dz = z - p.z; const dist = Math.hypot(dx, dz) || 1;
      p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(y - p.camY, dist);
      camera.rotation.set(p.pitch, p.yaw, 0);
    },
    equipDebug: function (id) {
      const p = state.player, w = WEAPONS[id]; if (!w) return;
      p.switching = null; p.reload = null; p.healing = null;
      p.weapons[w.sidearm ? 'secondary' : 'primary'] = { id: id, mag: w.magSize };
      p.ammo[w.ammoName] = 150;
      p.slot = w.sidearm ? 'secondary' : 'primary';
      setSlotNow(p.slot); p.fireCooldown = 0;
    }
  };

  // Pause helpers are declared after the debug hook but hoisted within this IIFE.
  function pauseGame(manual) {
    if (state.mode !== 'playing' || state.paused || state.finishing) return;
    state.paused = true; resetInputs();
    input.adsTouch = false; dom.touchAim.classList.remove('active'); dom.touchFire.classList.remove('ads');
    dom.pauseMenu.classList.remove('hidden');
    updateTouchVisibility();
    if (document.pointerLockElement === dom.gameCanvas) { try { document.exitPointerLock(); } catch (err) {} }
  }
  function resumeGame() {
    if (state.mode !== 'playing' || !state.paused) return;
    ZZAudio.unlock(); ZZAudio.uiClick();
    state.paused = false; dom.pauseMenu.classList.add('hidden'); state.lastFrame = performance.now();
    updateTouchVisibility();
    if (!touchMode) requestLock();
  }

  boot();
})();
