/* =========================================================
   ZONE ZERO — World Builder (Three.js r149, classic script)
   Greyharbor: a handcrafted 200m battle royale island of fields,
   compounds, timber houses, warehouses, ruins and pine ridges.
   ========================================================= */
(function () {
  'use strict';
  const T = THREE;
  const BOUNDS = 105;

  const PADS = [
    { name: '边陲小镇', x: 26, z: 18, r: 22, h: 0.35 },
    { name: '废弃工厂', x: -29, z: -20, r: 24, h: -0.15 },
    { name: '雷达站', x: 28, z: -34, r: 19, h: 0.55 },
    { name: '旧仓库', x: -32, z: 29, r: 19, h: 0.10 },
    { name: '水塔营地', x: 0, z: 46, r: 11, h: 0.30 },
    { name: '着陆公路', x: 13, z: 30, r: 7, h: 0.25 },
    { name: '中央农舍', x: -3, z: -4, r: 8.5, h: 0.15 },
    { name: '东岭木屋', x: 47, z: 2, r: 8, h: 0.40 },
    { name: '西岭木屋', x: -48, z: -3, r: 8, h: 0.05 },
    { name: '南岸哨屋', x: 2, z: -52, r: 8, h: 0.55 }
  ];

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function terrainHeight(x, z) {
    let h = 0.62 * Math.sin(x * 0.042 + 0.4) + 0.46 * Math.cos(z * 0.053 - 0.3) +
            0.28 * Math.sin((x + z) * 0.071) + 0.13 * Math.cos(x * 0.14 - z * 0.1);
    for (let i = 0; i < PADS.length; i++) {
      const p = PADS[i];
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r) {
        const t = 1 - smoothstep(p.r * 0.67, p.r, d);
        if (t > 0) h = lerp(h, p.h, t);
      }
    }
    return h;
  }
  function roadZ(x) { return -10 + Math.sin(x * 0.035) * 5; }
  function roadX(z) { return 2 + Math.sin(z * 0.035) * 5; }
  function roadDistance(x, z) {
    return Math.min(Math.abs(z - roadZ(x)), Math.abs(x - roadX(z)));
  }

  /* ---------------------------------------------------------
     Canvas texture factory
     --------------------------------------------------------- */
  function buildTextures(renderer) {
    const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    function tex(w, h, draw) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      draw(g, w, h);
      const t = new T.CanvasTexture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.encoding = T.sRGBEncoding;
      t.anisotropy = aniso;
      return t;
    }
    function speckle(g, w, h, count, alpha, rng, colors, maxSize) {
      for (let i = 0; i < count; i++) {
        g.globalAlpha = alpha * (0.35 + rng() * 0.65);
        g.fillStyle = colors[Math.floor(rng() * colors.length)];
        const s = 0.5 + rng() * (maxSize || 2.5);
        g.fillRect(rng() * w, rng() * h, s, s);
      }
      g.globalAlpha = 1;
    }
    const out = {};

    out.terrain = tex(512, 512, (g, w, h) => {
      const r = mulberry32(11);
      g.fillStyle = '#bcbca4'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 55; i++) {
        const x = r() * w, y = r() * h, rad = 30 + r() * 85;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, r() > 0.5 ? 'rgba(100,108,72,.18)' : 'rgba(223,210,170,.16)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      speckle(g, w, h, 9000, 0.5, r, ['#7e8968', '#d5d0b3', '#8e9372', '#b4ad8b', '#6f7d60'], 3.5);
      for (let i = 0; i < 190; i++) {
        g.strokeStyle = 'rgba(83,96,61,' + (0.08 + r() * 0.13) + ')';
        g.lineWidth = 1; g.beginPath();
        const x = r() * w, y = r() * h;
        g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 9); g.stroke();
      }
    });

    out.dirtPatch = tex(256, 256, (g, w, h) => {
      const r = mulberry32(23);
      const gr = g.createRadialGradient(128, 128, 22, 128, 128, 126);
      gr.addColorStop(0, 'rgba(148,128,92,.94)');
      gr.addColorStop(0.58, 'rgba(150,130,93,.82)');
      gr.addColorStop(0.82, 'rgba(152,133,96,.38)');
      gr.addColorStop(1, 'rgba(152,133,96,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 800; i++) {
        const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 104;
        g.globalAlpha = (1 - rad / 118) * 0.5;
        g.fillStyle = r() > 0.5 ? '#a48f6d' : '#75664d';
        const s = 1 + r() * 3; g.fillRect(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, s, s);
      }
      g.globalAlpha = 1;
    });

    out.road = tex(128, 256, (g, w, h) => {
      const r = mulberry32(31);
      g.fillStyle = '#8f806d'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 1800, 0.45, r, ['#6f6354', '#b09e85', '#80715e', '#c0ae93'], 3);
      g.fillStyle = 'rgba(72,63,53,.22)';
      g.fillRect(23, 0, 12, h); g.fillRect(88, 0, 12, h);
      g.fillStyle = 'rgba(200,183,154,.19)';
      g.fillRect(57, 0, 13, h);
      for (let y = 0; y < h; y += 14) {
        g.fillStyle = 'rgba(91,78,63,.1)';
        g.fillRect(r() * 14, y + r() * 6, 22, 2);
      }
    });

    out.concrete = tex(256, 256, (g, w, h) => {
      const r = mulberry32(41);
      g.fillStyle = '#a5a69a'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 4200, 0.42, r, ['#939589', '#b7b7aa', '#85877e', '#c1c1b4'], 3);
      for (let i = 0; i < 16; i++) {
        const x = r() * w, y = r() * h, rad = 12 + r() * 42;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(79,75,65,.16)'); gr.addColorStop(1, 'rgba(79,75,65,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      g.fillStyle = 'rgba(74,74,68,.26)';
      [63, 128, 192].forEach(y => g.fillRect(0, y, w, 1.5));
      g.strokeStyle = 'rgba(70,69,62,.35)'; g.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        let x = 30 + r() * 180, y = r() * 150 + 20; g.beginPath(); g.moveTo(x, y);
        for (let j = 0; j < 7; j++) { x += (r() - 0.5) * 28; y += r() * 16; g.lineTo(x, y); }
        g.stroke();
      }
    });

    out.warehouse = tex(256, 256, (g, w, h) => {
      const r = mulberry32(53);
      g.fillStyle = '#8a908b'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 20) {
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, 0, 5, h);
        g.fillStyle = 'rgba(25,30,29,.22)'; g.fillRect(x + 6, 0, 3, h);
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 11, 0, 5, h);
      }
      speckle(g, w, h, 1700, 0.3, r, ['#6f7771', '#a5a99e', '#5f6862'], 3);
      for (let i = 0; i < 9; i++) {
        const x = r() * w, y = h - 15 - r() * 70, rad = 8 + r() * 24;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(126,75,43,.42)'); gr.addColorStop(1, 'rgba(126,75,43,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      g.fillStyle = 'rgba(45,50,48,.25)'; g.fillRect(0, 124, w, 2.5);
    });

    out.woodWall = tex(256, 256, (g, w, h) => {
      const r = mulberry32(61);
      g.fillStyle = '#987451'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 42) {
        const shade = Math.floor((r() - 0.5) * 22);
        g.fillStyle = 'rgba(' + (145 + shade) + ',' + (105 + shade) + ',' + (72 + shade) + ',.64)';
        g.fillRect(0, y + 2, w, 39);
        g.fillStyle = 'rgba(42,29,18,.55)'; g.fillRect(0, y, w, 2.5);
        g.fillStyle = 'rgba(232,196,146,.2)'; g.fillRect(0, y + 3, w, 1.2);
      }
      g.globalAlpha = 0.23;
      for (let i = 0; i < 170; i++) {
        g.strokeStyle = r() > 0.5 ? '#4e3621' : '#d4aa73'; g.lineWidth = 0.7 + r();
        const y = r() * h, x = r() * w;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 + r() * 65, y + (r() - 0.5) * 2); g.stroke();
      }
      g.globalAlpha = 1;
      speckle(g, w, h, 700, 0.3, r, ['#5d442a', '#bd9465'], 2);
    });

    out.roofTile = tex(256, 256, (g, w, h) => {
      const r = mulberry32(67);
      g.fillStyle = '#7d4d3e'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 9; row++) {
        const y = row * 30;
        g.fillStyle = 'rgba(45,27,22,.4)'; g.fillRect(0, y + 26, w, 4);
        g.fillStyle = 'rgba(221,150,114,.22)'; g.fillRect(0, y + 1, w, 3);
        for (let x = (row % 2) * 18; x < w; x += 36) {
          g.fillStyle = 'rgba(42,26,22,.28)'; g.fillRect(x, y, 2.5, 28);
          g.fillStyle = 'rgba(233,168,130,.13)'; g.fillRect(x + 4, y + 3, 3, 22);
        }
      }
      speckle(g, w, h, 1100, 0.35, r, ['#5e3e34', '#a26750', '#694b3c'], 3);
    });

    out.roofMetal = tex(256, 256, (g, w, h) => {
      const r = mulberry32(71);
      g.fillStyle = '#4c5652'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 18) {
        g.fillStyle = 'rgba(255,255,255,.11)'; g.fillRect(x, 0, 5, h);
        g.fillStyle = 'rgba(8,13,12,.3)'; g.fillRect(x + 6, 0, 4, h);
      }
      speckle(g, w, h, 1400, 0.32, r, ['#67716b', '#373f3d', '#8a5a3d', '#756e5d'], 3.5);
      for (let i = 0; i < 8; i++) {
        const x = r() * w, y = r() * h, rad = 10 + r() * 30;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(132,77,45,.34)'); gr.addColorStop(1, 'rgba(132,77,45,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });

    out.brick = tex(256, 256, (g, w, h) => {
      const r = mulberry32(79);
      g.fillStyle = '#a79d8b'; g.fillRect(0, 0, w, h);
      const colors = ['#8e6250', '#9c6e59', '#7f5948', '#a27661', '#886b5a', '#755548'];
      for (let row = 0; row < 11; row++) {
        const y = row * 24;
        for (let x = -((row % 2) * 26); x < w; x += 52) {
          g.fillStyle = colors[Math.floor(r() * colors.length)];
          g.fillRect(x + 2, y + 2, 48, 20);
          g.fillStyle = 'rgba(255,230,200,.08)'; g.fillRect(x + 2, y + 2, 48, 2);
        }
      }
      speckle(g, w, h, 1500, 0.25, r, ['#513f37', '#c6b098', '#6e5147'], 2.5);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = 'rgba(72,82,60,.24)';
        g.beginPath(); g.arc(r() * w, h - r() * 70, 10 + r() * 25, 0, 7); g.fill();
      }
    });

    out.crate = tex(256, 256, (g, w, h) => {
      const r = mulberry32(83);
      g.fillStyle = '#95714a'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 38) {
        g.fillStyle = 'rgba(' + (145 + Math.floor((r() - 0.5) * 25)) + ',' + (107 + Math.floor((r() - 0.5) * 20)) + ',' + (69 + Math.floor((r() - 0.5) * 16)) + ',.72)';
        g.fillRect(0, y + 1, w, 36);
        g.fillStyle = 'rgba(54,36,20,.5)'; g.fillRect(0, y, w, 2);
      }
      g.strokeStyle = '#59402a'; g.lineWidth = 20;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.lineWidth = 15; g.beginPath(); g.moveTo(18, 18); g.lineTo(w - 18, h - 18); g.moveTo(w - 18, 18); g.lineTo(18, h - 18); g.stroke();
      g.strokeStyle = 'rgba(218,174,112,.38)'; g.lineWidth = 2.5; g.strokeRect(21, 21, w - 42, h - 42);
      g.fillStyle = '#3b2c1c';
      [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 3.4, 0, 7); g.fill(); });
      speckle(g, w, h, 600, 0.25, r, ['#5e442b', '#c59a64'], 2.5);
    });

    out.window = tex(128, 128, (g, w, h) => {
      g.fillStyle = '#463c31'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 8, w, h);
      gr.addColorStop(0, '#6e8c9c'); gr.addColorStop(0.38, '#2c404c'); gr.addColorStop(0.7, '#17252d'); gr.addColorStop(1, '#0e181e');
      g.fillStyle = gr; g.fillRect(8, 8, w - 16, h - 16);
      g.fillStyle = 'rgba(225,205,163,.22)';
      g.beginPath(); g.moveTo(12, 22); g.lineTo(62, 10); g.lineTo(45, 64); g.lineTo(12, 76); g.fill();
      g.fillStyle = '#3e342a'; g.fillRect(60, 6, 8, h - 12); g.fillRect(6, 60, w - 12, 8);
      g.fillStyle = 'rgba(242,208,154,.5)'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 5, w, 5); g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h);
      g.fillStyle = 'rgba(12,17,18,.2)';
      for (let i = 0; i < 4; i++) g.fillRect(12 + i * 3, 12, 1.5, h - 24);
    });

    out.sandbag = tex(256, 256, (g, w, h) => {
      const r = mulberry32(97);
      g.fillStyle = '#8f805f'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 4; row++) {
        const y = row * 64;
        for (let col = -1; col < 5; col++) {
          const x = col * 64 + (row % 2) * 32;
          const gr = g.createLinearGradient(x, y, x, y + 60);
          gr.addColorStop(0, '#b4a47e'); gr.addColorStop(0.45, '#9f8f6d'); gr.addColorStop(1, '#75684f');
          g.fillStyle = gr;
          g.beginPath(); g.roundRect(x + 5, y + 6, 58, 52, 17); g.fill();
          g.strokeStyle = 'rgba(49,39,27,.45)'; g.lineWidth = 2.5; g.stroke();
          g.strokeStyle = 'rgba(225,210,175,.2)'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(x + 15, y + 19); g.quadraticCurveTo(x + 34, y + 11, x + 50, y + 18); g.stroke();
        }
      }
      g.fillStyle = 'rgba(52,43,31,.43)';
      for (let row = 0; row < 4; row++) g.fillRect(0, row * 64, w, 3);
      speckle(g, w, h, 700, 0.25, r, ['#65563f', '#c6b38b'], 2);
    });

    // Shipping container colour variants
    out.containers = {};
    const contDefs = {
      red: [156, 72, 54], blue: [55, 99, 132], olive: [92, 107, 74], orange: [181, 108, 47], grey: [123, 129, 122]
    };
    Object.keys(contDefs).forEach(key => {
      const base = contDefs[key];
      out.containers[key] = tex(256, 256, (g, w, h) => {
        const r = mulberry32(100 + base[0]);
        g.fillStyle = 'rgb(' + base.join(',') + ')'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 16) {
          g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, 0, 5, h);
          g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(x + 6, 0, 3, h);
          g.fillStyle = 'rgba(255,255,255,.055)'; g.fillRect(x + 10, 0, 4, h);
        }
        g.fillStyle = 'rgba(12,15,14,.51)'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
        g.fillStyle = 'rgba(28,31,28,.32)'; g.fillRect(0, 72, w, 2.5); g.fillRect(0, 172, w, 2.5);
        g.fillStyle = 'rgba(236,226,200,.3)'; g.font = 'bold 23px Arial'; g.fillText('ZZ · 074', 104, 136);
        for (let i = 0; i < 18; i++) {
          const x = r() * w, y = h - 8 - r() * 34, rad = 4 + r() * 18;
          const gr = g.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, 'rgba(90,54,32,.6)'); gr.addColorStop(1, 'rgba(90,54,32,0)');
          g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        speckle(g, w, h, 600, 0.27, r, ['#2f302a', '#d0c5a5'], 2.2);
      });
    });

    out.sign = function (title, sub, accent) {
      return tex(512, 128, (g, w, h) => {
        g.fillStyle = '#202620'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#d4d6c7'; g.fillRect(0, 0, 12, h);
        g.fillStyle = accent || '#d6ff3f'; g.fillRect(18, 16, 6, h - 32);
        g.fillStyle = '#eef0e2'; g.font = '800 55px "Arial Narrow", Arial, sans-serif'; g.textBaseline = 'middle';
        g.fillText(title, 44, 53);
        g.fillStyle = 'rgba(238,240,226,.56)'; g.font = '600 21px Arial, sans-serif';
        g.fillText(sub, 47, 97);
        g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
      });
    };

    return out;
  }

  /* ---------------------------------------------------------
     World factory
     --------------------------------------------------------- */
  function create(scene, renderer, mobile) {
    const tex = buildTextures(renderer);
    const group = new T.Group();
    group.name = 'Greyharbor';
    scene.add(group);

    const colliders = [];
    const footprints = [];
    const lootSpots = [];
    const enemySpawns = [];
    const treeRecords = [];
    const padByName = {};
    PADS.forEach(p => padByName[p.name] = p);

    const rnd = mulberry32(20261219);
    const M = {};
    const std = (map, extra) => new T.MeshStandardMaterial(Object.assign({ map: map || null, roughness: 0.93, metalness: 0.0 }, extra || {}));
    M.concrete = std(tex.concrete);
    M.concreteDark = std(tex.concrete, { color: 0x777c78 });
    M.plaster = std(tex.concrete, { color: 0xcfc2a7 });
    M.warehouse = std(tex.warehouse);
    M.woodWall = std(tex.woodWall);
    M.woodDark = std(tex.woodWall, { color: 0x7a6552 });
    M.woodBeam = new T.MeshStandardMaterial({ color: 0x4e3623, roughness: 0.9 });
    M.roofTile = std(tex.roofTile);
    M.roofMetal = std(tex.roofMetal);
    M.brick = std(tex.brick);
    M.crate = std(tex.crate);
    M.sandbag = std(tex.sandbag);
    M.window = std(tex.window, { roughness: 0.35, metalness: 0.15, emissive: 0x1e2d37, emissiveIntensity: 0.28 });
    M.floorWood = std(tex.woodWall, { color: 0xc0ad95 });
    M.steel = new T.MeshStandardMaterial({ color: 0x303a3d, roughness: 0.62, metalness: 0.55 });
    M.steelLight = new T.MeshStandardMaterial({ color: 0x96a09e, roughness: 0.55, metalness: 0.45 });
    M.trim = new T.MeshStandardMaterial({ color: 0x2f332d, roughness: 0.78, metalness: 0.25 });
    M.barrelRed = new T.MeshStandardMaterial({ color: 0x8e3c2f, roughness: 0.65, metalness: 0.35 });
    M.barrelBlue = new T.MeshStandardMaterial({ color: 0x3e607a, roughness: 0.65, metalness: 0.35 });
    M.straw = new T.MeshStandardMaterial({ color: 0xb69c5b, roughness: 1 });
    M.dark = new T.MeshStandardMaterial({ color: 0x1d2422, roughness: 0.6, metalness: 0.35 });
    M.rubble = new T.MeshStandardMaterial({ color: 0x8e897b, roughness: 1 });
    M.rust = new T.MeshStandardMaterial({ color: 0x6d4c36, roughness: 0.9, metalness: 0.15 });
    const containerMat = {};
    Object.keys(tex.containers).forEach(k => { containerMat[k] = std(tex.containers[k], { roughness: 0.72, metalness: 0.28 }); });

    const unitBox = new T.BoxGeometry(1, 1, 1);
    const unitPlane = new T.PlaneGeometry(1, 1);

    /* ============ colliders & spatial helpers ============ */
    function addBoxCollider(x, z, w, d, y0, y1) {
      colliders.push({ type: 'box', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y0: y0, y1: y1 });
    }
    function addCircleCollider(x, z, radius, y0, y1) {
      colliders.push({ type: 'circle', x: x, z: z, r: radius, y0: y0, y1: y1 });
    }
    function pointCollides(x, z, radius) {
      radius = radius || 0.4;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.type === 'box') {
          const nx = Math.max(c.minX, Math.min(x, c.maxX));
          const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
          const dx = x - nx, dz = z - nz;
          if (dx * dx + dz * dz < radius * radius) return true;
        } else {
          const dx = x - c.x, dz = z - c.z, rr = radius + c.r;
          if (dx * dx + dz * dz < rr * rr) return true;
        }
      }
      return false;
    }
    function addFootprint(type, x, z, w, d, extra) {
      footprints.push(Object.assign({ type: type, x: x, z: z, w: w, d: d }, extra || {}));
    }
    function openLoot(x, z, area) {
      if (Math.hypot(x, z) > BOUNDS - 2) return false;
      if (pointCollides(x, z, 0.5)) return false;
      for (let i = 0; i < lootSpots.length; i++) {
        if (Math.hypot(lootSpots[i].x - x, lootSpots[i].z - z) < 1.05) return false;
      }
      lootSpots.push({ x: x, z: z, area: area || '灰港禁区' });
      return true;
    }
    function addSpawn(x, z) {
      if (Math.hypot(x, z) > BOUNDS - 6) return;
      if (pointCollides(x, z, 0.8)) return;
      for (let i = 0; i < enemySpawns.length; i++) {
        if (Math.hypot(enemySpawns[i].x - x, enemySpawns[i].z - z) < 4.5) return;
      }
      enemySpawns.push({ x: x, z: z });
    }

    /* ============ mesh helpers ============ */
    function box(w, h, d, mat, x, y, z, rx, ry, rz, cast, receive) {
      const m = new T.Mesh(unitBox, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      m.castShadow = cast !== false;
      m.receiveShadow = receive !== false;
      group.add(m);
      return m;
    }
    function cylinder(rt, rb, h, seg, mat, x, y, z, rx, rz, cast) {
      const geo = new T.CylinderGeometry(rt, rb, h, seg || 10);
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      if (rz) m.rotation.z = rz;
      m.castShadow = cast !== false;
      m.receiveShadow = true;
      group.add(m);
      return m;
    }
    function signPlane(title, sub, accent, x, y, z, w, h, rotY) {
      const mat = new T.MeshStandardMaterial({ map: tex.sign(title, sub, accent), roughness: 0.8, metalness: 0.1 });
      const m = new T.Mesh(unitPlane, mat);
      m.scale.set(w, h, 1);
      m.position.set(x, y, z);
      m.rotation.y = rotY || 0;
      group.add(m);
      return m;
    }

    /* ============ sky, light, atmosphere ============ */
    const skyUniforms = {
      uTime: { value: 0 },
      uTopColor: { value: new T.Color(0x3c7bbd) },
      uHorizonColor: { value: new T.Color(0xeec28e) },
      uSunColor: { value: new T.Color(0xffcb8a) },
      uSunDir: { value: new T.Vector3(0.44, 0.31, -0.72).normalize() }
    };
    const sky = new T.Mesh(
      new T.SphereGeometry(480, 32, 18),
      new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false, fog: false,
        uniforms: skyUniforms,
        vertexShader: [
          'varying vec3 vDir;',
          'void main() {',
          '  vec4 world = modelMatrix * vec4(position, 1.0);',
          '  vDir = world.xyz - cameraPosition;',
          '  vec4 clip = projectionMatrix * viewMatrix * world;',
          '  gl_Position = clip.xyww;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform float uTime; uniform vec3 uTopColor; uniform vec3 uHorizonColor; uniform vec3 uSunColor; uniform vec3 uSunDir;',
          'varying vec3 vDir;',
          'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
          'float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);',
          '  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x), f.y); }',
          'float fbm(vec2 p){ float v=0.0; float a=0.5; mat2 m=mat2(1.25,0.75,-0.75,1.25);',
          '  for(int i=0;i<4;i++){ v+=a*noise(p); p=m*p+vec2(2.3,1.1); a*=0.5; } return v; }',
          'void main(){',
          '  vec3 d = normalize(vDir);',
          '  float h = clamp(d.y, 0.0, 1.0);',
          '  vec3 col = mix(uHorizonColor, uTopColor, smoothstep(0.015, 0.4, h));',
          '  vec3 sun = normalize(uSunDir); float sd = max(dot(d, sun), 0.0);',
          '  col += vec3(1.0,0.62,0.35) * pow(1.0 - h, 7.0) * 0.18;',
          '  if (d.y > 0.0) {',
          '    vec2 uv = d.xz / (d.y + 0.62) * 0.58 + vec2(uTime * 0.0022, uTime * 0.0008);',
          '    float base = fbm(uv * 0.95 + vec2(1.7, 3.2));',
          '    float c = smoothstep(0.57, 0.81, base) * smoothstep(0.035, 0.3, d.y) * (1.0 - smoothstep(0.7, 0.98, d.y) * 0.55);',
          '    vec3 cloudCol = mix(vec3(0.97, 0.82, 0.7), vec3(0.92, 0.93, 0.9), smoothstep(0.12, 0.55, d.y));',
          '    col = mix(col, cloudCol, c * 0.44);',
          '  } else {',
          '    col = mix(col, uHorizonColor * vec3(0.70, 0.76, 0.76), smoothstep(0.0, -0.16, d.y));',
          '  }',
          '  col += uSunColor * (pow(sd, 1100.0) * 1.7 + pow(sd, 35.0) * 0.11 + pow(sd, 4.0) * 0.04);',
          '  gl_FragColor = vec4(col, 1.0);',
          '  #include <encodings_fragment>',
          '}'
        ].join('\n')
      })
    );
    sky.frustumCulled = false;
    sky.renderOrder = -20;
    sky.name = 'Sky';
    scene.add(sky);

    const hemi = new T.HemisphereLight(0xb4d0f0, 0x7a6b54, 1.02);
    scene.add(hemi);
    const sun = new T.DirectionalLight(0xffdfb5, 2.35);
    sun.position.set(62, 92, -104);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    const shadowSize = mobile ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -78; sun.shadow.camera.right = 78;
    sun.shadow.camera.top = 78; sun.shadow.camera.bottom = -78;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.035;
    scene.add(sun); scene.add(sun.target);
    const fill = new T.DirectionalLight(0x9bc1f0, 0.35);
    fill.position.set(-55, 35, 70);
    scene.add(fill);
    scene.fog = new T.Fog(0xc4c8b8, 68, 315);
    scene.background = new T.Color(0x98b4bf);

    /* ============ terrain ============ */
    (function buildTerrain() {
      const size = 640, seg = 160;
      const geo = new T.PlaneGeometry(size, size, seg, seg);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const dry = [0.91, 0.83, 0.64], green = [0.62, 0.77, 0.52], deep = [0.47, 0.65, 0.48];
      const dirt = [0.84, 0.74, 0.56];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const y = terrainHeight(x, z);
        pos.setY(i, y);
        let n = 0.5 + 0.24 * Math.sin(x * 0.085 + Math.sin(z * 0.065) * 1.7) + 0.20 * Math.cos(z * 0.108 - x * 0.026) + 0.10 * Math.sin(x * 0.21 + z * 0.19);
        n = Math.max(0, Math.min(1, n));
        let r, g, b;
        if (n > 0.52) {
          const t = (n - 0.52) / 0.48;
          r = lerp(green[0], dry[0], t); g = lerp(green[1], dry[1], t); b = lerp(green[2], dry[2], t);
        } else {
          const t = n / 0.52;
          r = lerp(deep[0], green[0], t); g = lerp(deep[1], green[1], t); b = lerp(deep[2], green[2], t);
        }
        let padW = 0;
        for (let j = 0; j < PADS.length; j++) {
          const p = PADS[j];
          const d = Math.hypot(x - p.x, z - p.z);
          padW = Math.max(padW, 1 - smoothstep(p.r * 0.5, p.r * 0.95, d));
        }
        if (padW > 0) { r = lerp(r, dirt[0], padW * 0.78); g = lerp(g, dirt[1], padW * 0.78); b = lerp(b, dirt[2], padW * 0.78); }
        colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
      }
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const t = tex.terrain.clone();
      t.needsUpdate = true; t.repeat.set(72, 72); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = tex.terrain.anisotropy;
      const mat = new T.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 1.0, metalness: 0.0 });
      const terrain = new T.Mesh(geo, mat);
      terrain.receiveShadow = true;
      terrain.name = 'Terrain';
      group.add(terrain);
    })();

    // Dirt patches beneath the compounds give each location a readable footprint
    PADS.forEach(p => {
      const mat = new T.MeshStandardMaterial({ map: tex.dirtPatch, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const m = new T.Mesh(unitPlane, mat);
      m.scale.set(p.r * 1.72, p.r * 1.72, 1);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = p.x * 0.3;
      m.position.set(p.x, p.h + 0.023, p.z);
      m.receiveShadow = true;
      m.renderOrder = 1;
      group.add(m);
    });

    /* ============ distant ridges ============ */
    (function buildMountains() {
      const mr = mulberry32(404);
      const mats = [
        new T.MeshStandardMaterial({ color: 0x6e8392, roughness: 1, flatShading: true }),
        new T.MeshStandardMaterial({ color: 0x7e8d95, roughness: 1, flatShading: true }),
        new T.MeshStandardMaterial({ color: 0x60798a, roughness: 1, flatShading: true })
      ];
      const ridge = new T.Group();
      for (let i = 0; i < 38; i++) {
        const a = (i / 38) * Math.PI * 2 + (mr() - 0.5) * 0.16;
        const rad = 222 + mr() * 70;
        const height = 25 + mr() * 28;
        const width = 62 + mr() * 64;
        const geo = new T.ConeGeometry(width, height, 6 + Math.floor(mr() * 3), 1);
        const m = new T.Mesh(geo, mats[Math.floor(mr() * mats.length)]);
        m.position.set(Math.cos(a) * rad, -6 + height / 2, Math.sin(a) * rad);
        m.rotation.y = mr() * 4;
        m.scale.z = 0.58 + mr() * 0.38;
        ridge.add(m);
      }
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + (mr() - 0.5) * 0.2;
        const rad = 176 + mr() * 36;
        const height = 8 + mr() * 10;
        const width = 34 + mr() * 30;
        const geo = new T.ConeGeometry(width, height, 6, 1);
        const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x4f665b, roughness: 1, flatShading: true }));
        m.position.set(Math.cos(a) * rad, -2 + height / 2, Math.sin(a) * rad);
        m.rotation.y = mr() * 4; m.scale.z = 0.6 + mr() * 0.35;
        ridge.add(m);
      }
      ridge.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      group.add(ridge);
    })();

    /* ============ roads ============ */
    function buildRoadStrip(fn, horizontal) {
      const pts = [];
      for (let t = -125; t <= 125; t += 4) pts.push(horizontal ? [t, fn(t)] : [fn(t), t]);
      const verts = [], uvs = [], indices = [];
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        let tx = next[0] - prev[0], tz = next[1] - prev[1];
        const len = Math.hypot(tx, tz) || 1; tx /= len; tz /= len;
        const nx = -tz, nz = tx, half = 2.9;
        if (i > 0) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
        for (let s = -1; s <= 1; s += 2) {
          const x = p[0] + nx * half * s, z = p[1] + nz * half * s;
          verts.push(x, terrainHeight(x, z) + 0.055, z);
          uvs.push(s * 0.5 + 0.5, dist / 7);
        }
        if (i < pts.length - 1) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat = new T.MeshStandardMaterial({ map: tex.road, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new T.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
      group.add(mesh);
    }
    buildRoadStrip(roadZ, true);
    buildRoadStrip(roadX, false);

    /* ============ builders ============ */
    function windowPlane(side, x, z, fy, wallW, wallD, offset, winW, winH, sill) {
      winW = winW || 0.95; winH = winH || 1.05; sill = sill || 1.08;
      const y = fy + sill + winH / 2;
      let px, pz, ry, sw, sd;
      if (side === 'n') { px = x + offset; pz = z - wallD / 2 - 0.018; ry = Math.PI; sw = winW + 0.22; sd = 0.13; }
      else if (side === 's') { px = x + offset; pz = z + wallD / 2 + 0.018; ry = 0; sw = winW + 0.22; sd = 0.13; }
      else if (side === 'w') { px = x - wallW / 2 - 0.018; pz = z + offset; ry = -Math.PI / 2; sw = 0.13; sd = winW + 0.22; }
      else { px = x + wallW / 2 + 0.018; pz = z + offset; ry = Math.PI / 2; sw = 0.13; sd = winW + 0.22; }
      const m = new T.Mesh(unitPlane, M.window);
      m.scale.set(winW, winH, 1);
      m.position.set(px, y, pz);
      m.rotation.y = ry;
      group.add(m);
      // outer face of the window must not z-fight with the wall: offset slightly further
      const n = side === 'n' ? -1 : side === 's' ? 1 : side === 'w' ? -1 : 1;
      if (side === 'n' || side === 's') m.position.z += n * 0.025; else m.position.x += n * 0.025;
      box(sw, 0.07, sd, M.woodBeam, px + (side === 'w' || side === 'e' ? n * 0.05 : 0), y - winH / 2 - 0.035, pz + (side === 'n' || side === 's' ? n * 0.05 : 0), 0, 0, 0, false, true);
    }

    function addGableRoof(x, z, w, d, eaveY, rise, ridgeAxis, mat, overhang) {
      overhang = overhang === undefined ? 0.48 : overhang;
      if (ridgeAxis === 'x') {
        const half = d / 2 + overhang;
        const ang = Math.atan2(rise, half);
        const slope = Math.sqrt(half * half + rise * rise) + 0.12;
        const len = w + overhang * 2;
        box(len, 0.17, slope, mat, x, eaveY + rise / 2, z + half / 2 - 0.06, ang, 0, 0, true, true);
        box(len, 0.17, slope, mat, x, eaveY + rise / 2, z - half / 2 + 0.06, -ang, 0, 0, true, true);
        box(len + 0.08, 0.13, 0.22, M.trim, x, eaveY + rise + 0.055, z, 0, 0, 0, true, false);
      } else {
        const half = w / 2 + overhang;
        const ang = Math.atan2(rise, half);
        const slope = Math.sqrt(half * half + rise * rise) + 0.12;
        const len = d + overhang * 2;
        box(slope, 0.17, len, mat, x + half / 2 - 0.06, eaveY + rise / 2, z, 0, 0, -ang, true, true);
        box(slope, 0.17, len, mat, x - half / 2 + 0.06, eaveY + rise / 2, z, 0, 0, ang, true, true);
        box(0.22, 0.13, len + 0.08, M.trim, x, eaveY + rise + 0.055, z, 0, 0, 0, true, false);
      }
    }

    function buildHouse(o) {
      const x = o.x, z = o.z, w = o.w, d = o.d, h = o.h;
      const fy = terrainHeight(x, z) + 0.06;
      const doors = o.doors || ['s'];
      const t = 0.32, gap = 1.9, doorH = 2.24;
      const wallMat = M[o.wall || 'plaster'];
      // foundation + interior floor
      box(w + 0.42, 0.5, d + 0.42, M.concreteDark, x, fy - 0.25, z, 0, 0, 0, true, true);
      const floor = new T.Mesh(unitPlane, o.floor === 'concrete' ? M.concrete : M.floorWood);
      floor.rotation.x = -Math.PI / 2; floor.scale.set(w - 0.5, d - 0.5, 1); floor.position.set(x, fy + 0.016, z);
      floor.receiveShadow = true; group.add(floor);
      // perimeter walls, split around doors
      const sides = [
        { k: 'n', horiz: true, cz: z - d / 2 + t / 2, half: w / 2 },
        { k: 's', horiz: true, cz: z + d / 2 - t / 2, half: w / 2 },
        { k: 'w', horiz: false, cx: x - w / 2 + t / 2, half: d / 2 },
        { k: 'e', horiz: false, cx: x + w / 2 - t / 2, half: d / 2 }
      ];
      sides.forEach(s => {
        const hasDoor = doors.indexOf(s.k) !== -1;
        if (hasDoor) {
          const leftLen = s.half - gap / 2;
          if (s.horiz) {
            const lx = x - gap / 2 - leftLen / 2, rx = x + gap / 2 + leftLen / 2;
            box(leftLen, h, t, wallMat, lx, fy + h / 2, s.cz, 0, 0, 0, true, true);
            box(leftLen, h, t, wallMat, rx, fy + h / 2, s.cz, 0, 0, 0, true, true);
            addBoxCollider(lx, s.cz, leftLen, t, fy, fy + h); addBoxCollider(rx, s.cz, leftLen, t, fy, fy + h);
            box(gap, h - doorH, t, wallMat, x, fy + doorH + (h - doorH) / 2, s.cz, 0, 0, 0, true, true);
            box(0.16, doorH, t + 0.12, M.woodBeam, x - gap / 2 - 0.04, fy + doorH / 2, s.cz, 0, 0, 0, true, true);
            box(0.16, doorH, t + 0.12, M.woodBeam, x + gap / 2 + 0.04, fy + doorH / 2, s.cz, 0, 0, 0, true, true);
          } else {
            const lz = z - gap / 2 - leftLen / 2, rz = z + gap / 2 + leftLen / 2;
            box(t, h, leftLen, wallMat, s.cx, fy + h / 2, lz, 0, 0, 0, true, true);
            box(t, h, leftLen, wallMat, s.cx, fy + h / 2, rz, 0, 0, 0, true, true);
            addBoxCollider(s.cx, lz, t, leftLen, fy, fy + h); addBoxCollider(s.cx, rz, t, leftLen, fy, fy + h);
            box(t, h - doorH, gap, wallMat, s.cx, fy + doorH + (h - doorH) / 2, z, 0, 0, 0, true, true);
            box(t + 0.12, doorH, 0.16, M.woodBeam, s.cx, fy + doorH / 2, z - gap / 2 - 0.04, 0, 0, 0, true, true);
            box(t + 0.12, doorH, 0.16, M.woodBeam, s.cx, fy + doorH / 2, z + gap / 2 + 0.04, 0, 0, 0, true, true);
          }
        } else {
          if (s.horiz) {
            box(w, h, t, wallMat, x, fy + h / 2, s.cz, 0, 0, 0, true, true);
            addBoxCollider(x, s.cz, w, t, fy, fy + h);
          } else {
            box(t, h, d, wallMat, s.cx, fy + h / 2, z, 0, 0, 0, true, true);
            addBoxCollider(s.cx, z, t, d, fy, fy + h);
          }
        }
      });
      // corner beams
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(c => {
        box(0.22, h + 0.08, 0.22, M.woodBeam, x + c[0] * (w / 2 - 0.04), fy + h / 2, z + c[1] * (d / 2 - 0.04), 0, 0, 0, true, true);
      });
      // windows on each wall without a door (two on the long walls where possible)
      sides.forEach(s => {
        if (doors.indexOf(s.k) !== -1) return;
        const off = s.half * 0.42;
        if (s.horiz) {
          windowPlane(s.k, x, z, fy, w, d, -off, 0.95, 1.02, 1.08);
          if (w >= 7.2) windowPlane(s.k, x, z, fy, w, d, off, 0.95, 1.02, 1.08);
        } else {
          windowPlane(s.k, x, z, fy, w, d, 0, 0.95, 1.02, 1.08);
        }
      });
      const rise = Math.max(1.0, (Math.min(w, d) * 0.2)) + 0.2;
      addGableRoof(x, z, w, d, fy + h + 0.05, rise, w >= d ? 'x' : 'z', M[o.roof || (w >= d ? 'roofTile' : 'roofMetal')], 0.5);
      // chimney
      if (o.chimney !== false) {
        const cx = x + (o.chimneySide || 1) * w * 0.24, cz = z - d * 0.16;
        box(0.55, 1.5, 0.55, M.brick, cx, fy + h + rise * 0.55 + 0.35, cz, 0, 0, 0, true, true);
      }
      addFootprint('house', x, z, w + 0.5, d + 0.5, { name: o.name || '' });
      const area = o.name || '边陲小镇';
      openLoot(x - w * 0.27, z + d * 0.24, area);
      openLoot(x + w * 0.26, z - d * 0.22, area);
      openLoot(x + w * 0.05, z + d * 0.28, area);
      addSpawn(x - w * 0.4, z + d / 2 + 2.2);
      addSpawn(x + w / 2 + 2.2, z - d * 0.15);
      return fy;
    }

    function buildWarehouse(o) {
      const x = o.x, z = o.z, w = o.w, d = o.d, h = o.h;
      const fy = terrainHeight(x, z) + 0.06;
      const door = o.door || 'e', t = 0.42, gap = 4.9, doorH = 4.15;
      box(w + 0.8, 0.7, d + 0.8, M.concreteDark, x, fy - 0.34, z, 0, 0, 0, true, true);
      const floor = new T.Mesh(unitPlane, M.concrete);
      floor.rotation.x = -Math.PI / 2; floor.scale.set(w - 0.6, d - 0.6, 1); floor.position.set(x, fy + 0.02, z);
      floor.receiveShadow = true; group.add(floor);
      const sides = [
        { k: 'n', horiz: true, cz: z - d / 2 + t / 2, half: w / 2, czz: z - d / 2 },
        { k: 's', horiz: true, cz: z + d / 2 - t / 2, half: w / 2, czz: z + d / 2 },
        { k: 'w', horiz: false, cx: x - w / 2 + t / 2, half: d / 2, cxx: x - w / 2 },
        { k: 'e', horiz: false, cx: x + w / 2 - t / 2, half: d / 2, cxx: x + w / 2 }
      ];
      sides.forEach(s => {
        const hasDoor = s.k === door;
        if (hasDoor) {
          const segLen = s.half - gap / 2;
          if (s.horiz) {
            const lx = x - gap / 2 - segLen / 2, rx = x + gap / 2 + segLen / 2;
            box(segLen, h, t, M.warehouse, lx, fy + h / 2, s.cz); box(segLen, h, t, M.warehouse, rx, fy + h / 2, s.cz);
            addBoxCollider(lx, s.cz, segLen, t, fy, fy + h); addBoxCollider(rx, s.cz, segLen, t, fy, fy + h);
            box(gap, h - doorH, t, M.warehouse, x, fy + doorH + (h - doorH) / 2, s.cz);
            box(0.24, doorH, t + 0.16, M.steel, x - gap / 2 - 0.05, fy + doorH / 2, s.cz);
            box(0.24, doorH, t + 0.16, M.steel, x + gap / 2 + 0.05, fy + doorH / 2, s.cz);
          } else {
            const lz = z - gap / 2 - segLen / 2, rz = z + gap / 2 + segLen / 2;
            box(t, h, segLen, M.warehouse, s.cx, fy + h / 2, lz); box(t, h, segLen, M.warehouse, s.cx, fy + h / 2, rz);
            addBoxCollider(s.cx, lz, t, segLen, fy, fy + h); addBoxCollider(s.cx, rz, t, segLen, fy, fy + h);
            box(t, h - doorH, gap, M.warehouse, s.cx, fy + doorH + (h - doorH) / 2, z);
            box(t + 0.16, doorH, 0.24, M.steel, s.cx, fy + doorH / 2, z - gap / 2 - 0.05);
            box(t + 0.16, doorH, 0.24, M.steel, s.cx, fy + doorH / 2, z + gap / 2 + 0.05);
          }
        } else {
          if (s.horiz) { box(w, h, t, M.warehouse, x, fy + h / 2, s.cz); addBoxCollider(x, s.cz, w, t, fy, fy + h); }
          else { box(t, h, d, M.warehouse, s.cx, fy + h / 2, z); addBoxCollider(s.cx, z, t, d, fy, fy + h); }
        }
      });
      // steel portal beams and pilasters
      const py = fy + doorH + (h - doorH) / 2;
      if (door === 'e' || door === 'w') {
        const dx = door === 'e' ? x + w / 2 + 0.1 : x - w / 2 - 0.1;
        box(0.22, doorH + 0.25, 0.34, M.steel, dx, fy + doorH / 2, z - gap / 2 - 0.08);
        box(0.22, doorH + 0.25, 0.34, M.steel, dx, fy + doorH / 2, z + gap / 2 + 0.08);
        box(0.26, 0.32, gap + 0.6, M.steel, dx, fy + doorH + 0.14, z);
        signPlane(o.sign || 'BAY 03', o.sub || 'GREYHARBOR LOGISTICS · SECTOR C', '#d6ff3f', dx + (door === 'e' ? 0.16 : -0.16), fy + doorH + 0.78, z, 4.5, 0.86, door === 'e' ? Math.PI / 2 : -Math.PI / 2);
      } else {
        const dz = door === 's' ? z + d / 2 + 0.1 : z - d / 2 - 0.1;
        box(0.34, doorH + 0.25, 0.22, M.steel, x - gap / 2 - 0.08, fy + doorH / 2, dz);
        box(0.34, doorH + 0.25, 0.22, M.steel, x + gap / 2 + 0.08, fy + doorH / 2, dz);
        box(gap + 0.6, 0.32, 0.26, M.steel, x, fy + doorH + 0.14, dz);
        signPlane(o.sign || 'BAY 03', o.sub || 'GREYHARBOR LOGISTICS · SECTOR C', '#d6ff3f', x, fy + doorH + 0.78, dz + (door === 's' ? 0.16 : -0.16), 4.5, 0.86, door === 's' ? 0 : Math.PI);
      }
      // interior steel columns
      [[-0.25, -0.24], [0.25, -0.24], [-0.25, 0.24], [0.25, 0.24]].forEach(c => {
        const px = x + w * c[0], pz = z + d * c[1];
        box(0.4, h, 0.4, M.steel, px, fy + h / 2, pz);
        addBoxCollider(px, pz, 0.4, 0.4, fy, fy + h);
      });
      // high window ribbons
      if (door !== 'n') windowPlane('n', x, z, fy, w, d, -w * 0.24, 3.0, 0.8, h - 1.55);
      if (door !== 'n') windowPlane('n', x, z, fy, w, d, w * 0.24, 3.0, 0.8, h - 1.55);
      if (door !== 's') windowPlane('s', x, z, fy, w, d, 0, 2.4, 0.8, h - 1.55);
      const rise = 1.55;
      addGableRoof(x, z, w, d, fy + h + 0.04, rise, w >= d ? 'x' : 'z', M.roofMetal, 0.55);
      addFootprint('warehouse', x, z, w + 0.8, d + 0.8, { name: o.name || '仓库' });
      const area = o.name || '废弃工厂';
      openLoot(x - w * 0.3, z + d * 0.26, area);
      openLoot(x - w * 0.3, z - d * 0.26, area);
      openLoot(x + w * 0.28, z + d * 0.25, area);
      openLoot(x + w * 0.28, z - d * 0.24, area);
      openLoot(x, z, area);
      addSpawn(x - w / 2 - 3, z + 1.5);
      addSpawn(x + w / 2 + 3.6, z + 2.6);
      addSpawn(x + 1.5, z + d / 2 + 3);
      return fy;
    }

    function buildRuin(o) {
      const x = o.x, z = o.z, w = o.w, d = o.d, fy = terrainHeight(x, z) + 0.04;
      const t = 0.44;
      box(w + 0.5, 0.44, d + 0.5, M.concreteDark, x, fy - 0.2, z);
      const floor = new T.Mesh(unitPlane, M.concrete);
      floor.rotation.x = -Math.PI / 2; floor.scale.set(w - 0.6, d - 0.6, 1); floor.position.set(x, fy + 0.018, z); floor.receiveShadow = true; group.add(floor);
      function wall(cx, cz, ww, dd, hh) { box(ww, hh, dd, M.brick, cx, fy + hh / 2, cz, 0, 0, 0, true, true); addBoxCollider(cx, cz, ww, dd, fy, fy + hh); }
      wall(x, z - d / 2 + t / 2, w, t, 4.5);                      // north full
      wall(x - w / 2 + t / 2, z, t, d, 4.5);                      // west full
      wall(x + w / 2 - t / 2, z - d / 4 - 0.2, t, d / 2 - 0.4, 4.2); // east upper part
      wall(x + w / 2 - t / 2, z + d / 4 + 0.5, t, d / 2 - 1.0, 1.75); // east broken low
      wall(x - w / 2 + 1.5, z + d / 2 - t / 2, 3.0, t, 2.7);     // south left
      wall(x + w / 2 - 1.2, z + d / 2 - t / 2, 2.4, t, 3.4);     // south right
      // fallen roof sheet
      const roof = box(w * 0.86, 0.15, d * 0.45, M.roofMetal, x - 0.4, fy + 3.25, z - d * 0.27, 0.12, 0.05, -0.055);
      roof.receiveShadow = true;
      // beams and rubble
      box(w * 0.9, 0.17, 0.2, M.steel, x, fy + 3.45, z - d * 0.45, 0, 0, 0.045);
      box(0.2, 2.7, 0.2, M.steel, x - w * 0.2, fy + 1.7, z - d * 0.12, 0.42, 0.2, 0.15);
      box(0.2, 2.2, 0.2, M.woodBeam, x + w * 0.18, fy + 1.45, z + d * 0.05, -0.5, 0.4, 0.65);
      const rr = mulberry32(808 + Math.floor(x * 7));
      for (let i = 0; i < 11; i++) {
        const px = x + (rr() - 0.5) * w * 0.72, pz = z + (rr() - 0.5) * d * 0.7;
        if (pointCollides(px, pz, 0.5)) continue;
        const s = 0.25 + rr() * 0.6;
        box(s, s * 0.45, s * (0.6 + rr() * 0.5), M.rubble, px, fy + s * 0.22, pz, rr() * 0.7, rr() * 3, rr() * 0.5, i < 4, true);
      }
      // big cover block
      box(1.55, 1.05, 1.1, M.rubble, x + w * 0.22, fy + 0.525, z + d * 0.24, 0, 0.38, 0);
      addBoxCollider(x + w * 0.22, z + d * 0.24, 1.9, 1.55, fy, fy + 1.1);
      addFootprint('ruin', x, z, w + 0.3, d + 0.3, { name: o.name || '旧仓库' });
      openLoot(x - w * 0.28, z - d * 0.25, o.name || '旧仓库');
      openLoot(x + w * 0.1, z + d * 0.16, o.name || '旧仓库');
      openLoot(x - w * 0.12, z + d * 0.28, o.name || '旧仓库');
      addSpawn(x + w / 2 + 3, z + 1.2);
      addSpawn(x - w / 2 - 2.8, z + 2.4);
    }

    function buildWatchtower(x, z, name) {
      const fy = terrainHeight(x, z);
      const H = 4.5, px = 1.25;
      const legMat = M.woodDark;
      [[-px, -px], [px, -px], [-px, px], [px, px]].forEach(c => {
        box(0.25, H, 0.25, legMat, x + c[0], fy + H / 2, z + c[1]);
        addBoxCollider(x + c[0], z + c[1], 0.3, 0.3, fy, fy + H);
      });
      // cross braces
      box(2.9, 0.16, 0.18, M.woodBeam, x, fy + 1.6, z - px, 0, 0, 0.58);
      box(2.9, 0.16, 0.18, M.woodBeam, x, fy + 1.6, z + px, 0, 0, -0.58);
      box(0.18, 0.16, 2.9, M.woodBeam, x - px, fy + 2.6, z, 0.58, 0, 0);
      box(0.18, 0.16, 2.9, M.woodBeam, x + px, fy + 2.6, z, -0.58, 0, 0);
      // platform & cabin
      box(3.35, 0.26, 3.35, M.woodDark, x, fy + H + 0.05, z);
      box(3.35, 0.18, 0.15, M.warehouse, x, fy + H + 0.95, z - 1.55);
      box(3.35, 0.18, 0.15, M.warehouse, x, fy + H + 0.95, z + 1.55);
      box(0.15, 0.18, 3.35, M.warehouse, x - 1.55, fy + H + 0.95, z);
      box(0.15, 0.9, 1.6, M.warehouse, x + 1.55, fy + H + 0.95, z - 0.78);
      [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].forEach(c => box(0.18, 2.1, 0.18, legMat, x + c[0], fy + H + 1.15, z + c[1]));
      const roofGeo = new T.ConeGeometry(2.75, 1.15, 4, 1);
      const roof = new T.Mesh(roofGeo, M.roofMetal);
      roof.position.set(x, fy + H + 2.82, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; group.add(roof);
      // ladder
      for (let s = -1; s <= 1; s += 2) box(0.07, H + 0.5, 0.07, M.steel, x + 0.37 + s * 0.24, fy + H / 2, z + 1.82, 0, 0, 0, false, false);
      for (let i = 0; i < 9; i++) box(0.6, 0.055, 0.055, M.steel, x + 0.37, fy + 0.5 + i * 0.5, z + 1.82, 0, 0, 0, false, false);
      // small roof flag
      box(0.08, 1.4, 0.08, M.steel, x - 0.9, fy + H + 3.6, z - 0.9);
      box(0.7, 0.38, 0.03, M.barrelRed, x - 0.56, fy + H + 4.05, z - 0.9);
      addFootprint('tower', x, z, 3.2, 3.2, { name: name || '' });
      addSpawn(x + 2.8, z + 2.5);
    }

    function buildRadarDish(x, z, y) {
      cylinder(0.24, 0.34, 3.4, 10, M.steel, x, y + 1.7, z);
      const base = new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 0.36, 12), M.steelLight);
      base.position.set(x, y + 3.42, z); base.rotation.z = Math.PI / 2; base.rotation.y = 0.5; base.castShadow = true; group.add(base);
      const dish = new T.Mesh(new T.SphereGeometry(1.15, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), M.steelLight);
      dish.position.set(x, y + 3.25, z + 0.72); dish.rotation.x = -1.05; dish.rotation.z = 0.22; dish.castShadow = true; group.add(dish);
      cylinder(0.035, 0.035, 1.15, 6, M.steel, x, y + 3.65, z + 0.43, -0.8, 0, false);
    }

    function buildWaterTower(x, z) {
      const fy = terrainHeight(x, z);
      const H = 6.8;
      [[-1.75, -1.75], [1.75, -1.75], [-1.75, 1.75], [1.75, 1.75]].forEach(c => {
        cylinder(0.18, 0.25, H, 8, M.steel, x + c[0], fy + H / 2, z + c[1]);
        addCircleCollider(x + c[0], z + c[1], 0.28, fy, fy + H);
      });
      box(3.9, 0.2, 0.16, M.steel, x, fy + 2.2, z - 1.75, 0, 0, 0.62);
      box(3.9, 0.2, 0.16, M.steel, x, fy + 2.2, z + 1.75, 0, 0, -0.62);
      box(0.16, 0.2, 3.9, M.steel, x - 1.75, fy + 3.7, z, 0.62, 0, 0);
      box(0.16, 0.2, 3.9, M.steel, x + 1.75, fy + 3.7, z, -0.62, 0, 0);
      box(4.2, 0.3, 4.2, M.steel, x, fy + H + 0.15, z);
      const mat = new T.MeshStandardMaterial({ color: 0x899693, roughness: 0.62, metalness: 0.32 });
      const tank = cylinder(2.55, 2.55, 3.0, 22, mat, x, fy + H + 1.85, z);
      tank.castShadow = true;
      const bandMat = new T.MeshStandardMaterial({ color: 0x5e6c6b, roughness: 0.6, metalness: 0.4 });
      [fy + H + 0.65, fy + H + 1.86, fy + H + 3.05].forEach(yy => {
        const ring = new T.Mesh(new T.TorusGeometry(2.58, 0.075, 6, 26), bandMat);
        ring.position.set(x, yy, z); ring.rotation.x = Math.PI / 2; group.add(ring);
      });
      const cap = new T.Mesh(new T.ConeGeometry(2.78, 1.1, 22), M.roofMetal);
      cap.position.set(x, fy + H + 3.9, z); cap.castShadow = true; group.add(cap);
      cylinder(0.05, 0.05, 2.4, 6, M.steel, x, fy + H + 5.2, z, 0, 0, false);
      // spout
      cylinder(0.16, 0.16, 2.4, 8, M.steel, x + 2.35, fy + H - 0.14, z, 0, Math.PI / 2, false);
      signPlane('WATER · 04', 'RESERVOIR · 1200 M³', '#d6ff3f', x, fy + H + 1.8, z + 2.58, 2.6, 0.68, 0);
      addFootprint('water', x, z, 5.6, 5.6, { name: '水塔营地' });
      addSpawn(x + 4, z + 2.5);
    }

    function addContainer(x, z, color, rot, stackLevel) {
      const key = color || 'blue';
      const baseY = terrainHeight(x, z);
      const level = stackLevel || 0;
      const y = baseY + level * 2.6 + 1.3;
      const alongX = !rot;
      const w = alongX ? 6.0 : 2.5, d = alongX ? 2.5 : 6.0;
      // base y must be the ground under the container (for stacked ones, same spot)
      const cw = 6.0, cd = 2.5;
      for (let i = 0; i < 4; i++) {
        // corner posts at margins
        const lx = (i % 2 ? 1 : -1) * 2.9, lz = (i < 2 ? -1 : 1) * 1.18;
        const wx = alongX ? x + lx : x + lz, wz = alongX ? z + lz : z + lx;
        box(alongX ? 0.14 : 0.14, 2.56, alongX ? 0.14 : 0.14, M[color === 'red' ? 'rust' : 'steel'], wx, y, wz, 0, 0, 0, false, true);
      }
      const m = box(alongX ? cw : cd, 2.5, alongX ? cd : cw, containerMat[key] || containerMat.blue, x, y, z);
      if (m) m.castShadow = true;
      // door locking bars on each end
      for (let s = -1; s <= 1; s += 2) {
        for (let b = -1; b <= 1; b += 2) {
          if (alongX) box(0.05, 2.35, 0.06, M.steel, x + s * 3.015, y, z + b * 0.57, 0, 0, 0, false, false);
          else box(0.06, 2.35, 0.05, M.steel, x + b * 0.57, y, z + s * 3.015, 0, 0, 0, false, false);
        }
      }
      if (level === 0) {
        addBoxCollider(x, z, w, d, baseY, baseY + 2.6);
        addFootprint('container', x, z, w, d, { color: key });
        addSpawn(x + (alongX ? 0 : (w / 2 + 2.2)), z + (alongX ? (d / 2 + 2.2) : 0));
        // side loot
        openLoot(x + (alongX ? -1.8 : w / 2 + 1.0), z + (alongX ? d / 2 + 1.0 : 1.8), '集装箱');
      }
    }

    function addCrate(x, z, size, area) {
      size = size || 1.14;
      const sy = terrainHeight(x, z);
      const h = size * 0.82;
      const mesh = box(size, h, size, M.crate, x, sy + h / 2, z);
      addBoxCollider(x, z, size, size, sy, sy + h);
      addFootprint('crate', x, z, size, size, {});
      addSpawn(x + size + 1.2, z + 0.9);
      return mesh;
    }

    function addSandbags(x, z, alongX, layers) {
      const sy = terrainHeight(x, z);
      const len = 3.2;
      const w = alongX ? len : 0.68, d = alongX ? 0.68 : len;
      const bottom = box(w, 0.6, d, M.sandbag, x, sy + 0.3, z);
      bottom.castShadow = true;
      box(alongX ? len - 0.55 : 0.68, 0.52, alongX ? 0.68 : len - 0.55, M.sandbag, x, sy + 0.86, z);
      addBoxCollider(x, z, w, d, sy, sy + 1.12);
      addFootprint('sandbag', x, z, w, d, {});
      return box;
    }

    function addBarrel(x, z, blue) {
      const sy = terrainHeight(x, z);
      cylinder(0.38, 0.38, 1.08, 12, blue ? M.barrelBlue : M.barrelRed, x, sy + 0.54, z);
      addCircleCollider(x, z, 0.4, sy, sy + 1.08);
      addFootprint('barrel', x, z, 0.7, 0.7, { color: blue ? 'blue' : 'red' });
    }

    /* ============ populate the map ============ */
    // --- Town (边陲小镇) ---
    buildHouse({ x: 26, z: 24.4, w: 7.4, d: 6.4, h: 3.1, wall: 'plaster', roof: 'roofTile', doors: ['s'], name: '边陲小镇' });
    buildHouse({ x: 34.6, z: 17.5, w: 6.8, d: 6.4, h: 3.0, wall: 'woodWall', roof: 'roofMetal', doors: ['w'], name: '边陲小镇', chimney: true });
    buildHouse({ x: 22.5, z: 11.8, w: 7.6, d: 6.4, h: 3.3, wall: 'plaster', roof: 'roofTile', doors: ['s'], name: '边陲小镇' });
    buildHouse({ x: 18.0, z: 22.1, w: 6.0, d: 5.6, h: 2.9, wall: 'brick', roof: 'roofMetal', doors: ['e', 's'], name: '边陲小镇', chimneySide: -1 });
    addContainer(39.9, 23.6, 'red', true, 0);
    addContainer(12.3, 17.0, 'blue', true, 0);
    addCrate(27.3, 19.1, 1.15, '小镇广场');
    addCrate(28.55, 19.25, 1.02, '小镇广场');
    addCrate(16.8, 15.2, 1.12, '');
    addSandbags(24.4, 17.8, true);
    addSandbags(31.6, 23.2, false);
    addBarrel(20.3, 15.6, false);
    addBarrel(20.9, 16.2, false);
    addBarrel(38.1, 15.4, true);
    addSpawn(29.8, 16.3);

    // --- Factory (废弃工厂) ---
    buildWarehouse({ x: -31, z: -22, w: 18, d: 12, h: 5.75, door: 'e', name: '废弃工厂', sign: 'BAY 03', sub: 'GREYHARBOR LOGISTICS · SECTOR C' });
    addContainer(-15.8, -24.7, 'olive', false, 0);
    addContainer(-16.4, -16.2, 'blue', true, 0);
    addContainer(-42.2, -13.8, 'orange', false, 0);
    addContainer(-42.1, -13.9, 'red', false, 1);
    addContainer(-44.8, -27.7, 'grey', true, 0);
    addContainer(-18.5, -31.5, 'red', true, 0);
    addCrate(-25.5, -12.8, 1.2, '废弃工厂');
    addCrate(-24.2, -12.6, 1.05, '废弃工厂');
    addCrate(-12.8, -28.2, 1.15, '废弃工厂');
    addCrate(-25.0, -34.8, 1.2, '废弃工厂');
    addSandbags(-20.3, -18.6, false);
    addSandbags(-8.8, -21.2, true);
    addBarrel(-12.2, -20.7, false); addBarrel(-11.6, -21.4, true); addBarrel(-46.5, -18.6, false);
    buildWatchtower(-11.5, -33.8, '废弃工厂');
    addSpawn(-25, -10.5); addSpawn(-37, -12.4); addSpawn(-8.0, -27.4); addSpawn(-30.5, -33.5);

    // --- Radar Station (雷达站) ---
    buildHouse({ x: 26.2, z: -33.2, w: 9.0, d: 7.0, h: 3.45, wall: 'concrete', roof: 'roofMetal', doors: ['s'], name: '雷达站', chimney: false, floor: 'concrete' });
    buildWatchtower(35.2, -39.4, '雷达站');
    addContainer(18.2, -36.8, 'olive', true, 0);
    addSandbags(21.6, -28.0, true);
    addSandbags(31.5, -26.9, true);
    addCrate(32.6, -33.2, 1.15, '雷达站');
    addCrate(23.0, -41.0, 1.12, '雷达站');
    addBarrel(30.0, -28.4, false); addBarrel(22.0, -38.4, true);
    buildRadarDish(27.9, -34.1, terrainHeight(26.2, -33.2) + 5.45);
    // radar on the bunker roof needs its own visible base; add roof mount block
    box(5.6, 0.4, 3.0, M.concreteDark, 28.2, terrainHeight(26.2, -33.2) + 4.78, -34.2);
    addSpawn(29.8, -27.2); addSpawn(33.0, -40.5); addSpawn(21.0, -40.8); addSpawn(35.0, -30.5);

    // --- Old Warehouse ruin (旧仓库) ---
    buildRuin({ x: -35.0, z: 29.0, w: 13.0, d: 8.0, name: '旧仓库' });
    buildHouse({ x: -22.0, z: 34.2, w: 6.4, d: 5.8, h: 2.9, wall: 'woodWall', roof: 'roofMetal', doors: ['w'], name: '旧仓库' });
    addContainer(-42.0, 36.3, 'blue', true, 0);
    addContainer(-43.0, 36.3, 'grey', true, 1);
    addCrate(-27.5, 24.0, 1.16, '旧仓库'); addCrate(-28.7, 24.1, 1.02, '旧仓库');
    addSandbags(-40.0, 20.8, true);
    addSandbags(-30.7, 38.0, true);
    addBarrel(-39.0, 30.5, true); addBarrel(-25.6, 38.4, false);
    addSpawn(-37.2, 20.8); addSpawn(-24.4, 26.2); addSpawn(-45.5, 29.0);

    // --- Water tower camp (水塔营地) ---
    buildWaterTower(-1.6, 49.6);
    buildHouse({ x: 5.0, z: 43.0, w: 5.2, d: 4.3, h: 2.7, wall: 'woodWall', roof: 'roofMetal', doors: ['w'], name: '水塔营地', chimney: false });
    addContainer(-5.0, 41.8, 'olive', false, 0);
    addCrate(3.0, 47.4, 1.05, '水塔营地');
    addSandbags(2.0, 39.7, true);
    addBarrel(1.4, 48.5, false); addBarrel(7.7, 40.0, true);
    addSpawn(3.4, 51.0); addSpawn(-7.5, 46.8); addSpawn(8.4, 46.0);

    // --- Lone cabins ---
    buildHouse({ x: -3, z: -4, w: 6.4, d: 5.4, h: 2.85, wall: 'brick', roof: 'roofTile', doors: ['s'], name: '中央农舍' });
    addCrate(-8.1, 0.4, 1.1, '中央农舍'); addCrate(1.7, 0.8, 1.05, '中央农舍'); addSandbags(1.0, -9.5, true); addBarrel(-6.6, -7.2, false);
    addSpawn(-5.8, 1.8); addSpawn(3.2, -5.8);

    buildHouse({ x: 47, z: 2, w: 6.0, d: 5.0, h: 2.7, wall: 'woodWall', roof: 'roofMetal', doors: ['w'], name: '东岭木屋' });
    addCrate(52.2, 4.0, 1.05, '东岭木屋'); addBarrel(43.8, 4.2, true); addSandbags(48.5, 7.0, true);
    addSpawn(52.6, -1.2); addSpawn(43.0, 0.2);

    buildHouse({ x: -48, z: -3, w: 6.0, d: 5.0, h: 2.7, wall: 'plaster', roof: 'roofTile', doors: ['e'], name: '西岭木屋' });
    addCrate(-53.5, -4.2, 1.06, '西岭木屋'); addBarrel(-43.2, -5.5, false); addSandbags(-47.5, -8.5, false);
    addSpawn(-53.5, 1.6); addSpawn(-43.5, -1.0);

    buildHouse({ x: 2, z: -52, w: 6.0, d: 5.0, h: 2.7, wall: 'brick', roof: 'roofMetal', doors: ['n'], name: '南岸哨屋' });
    addCrate(-2.6, -55.0, 1.04, '南岸哨屋'); addSandbags(6.2, -48.0, true); addBarrel(5.6, -55.2, true);
    addSpawn(7.0, -53.0); addSpawn(-2.6, -47.8);

    // --- Field cover & small ruins ---
    [
      { x: 8, z: 5, ax: true, wall: true }, { x: 40, z: -12, ax: false, wall: true },
      { x: -11, z: -45, ax: true, wall: true }, { x: 40, z: 37, ax: true, wall: true },
      { x: -41, z: 5, ax: false, wall: true }, { x: 11, z: -18, ax: true, wall: false }
    ].forEach((o, i) => {
      if (o.wall) addSandbags(o.x, o.z, o.ax); else addCrate(o.x, o.z, 1.12, '');
      addSpawn(o.x + (o.ax ? 2.8 : 0.2), o.z + (o.ax ? 1.3 : 2.7));
    });
    [[-9, 13], [13, 10], [-13, -31], [44, -8], [-42, -38], [18, 35], [-18, 17], [56, 23], [-58, 15]].forEach(p => {
      if (!pointCollides(p[0], p[1], 0.8) && roadDistance(p[0], p[1]) > 4) addCrate(p[0], p[1], 1.1, '');
    });

    /* ============ trees, bushes, grass, rocks ============ */
    (function scatterTrees() {
      const r = mulberry32(1337);
      let attempts = 0;
      const leafTrees = [], pineTrees = [];
      while (treeRecords.length < 138 && attempts < 9000) {
        attempts++;
        const x = (r() * 2 - 1) * 101, z = (r() * 2 - 1) * 101;
        if (Math.hypot(x, z) > 103) continue;
        let inPad = false;
        for (let i = 0; i < PADS.length; i++) {
          if (Math.hypot(x - PADS[i].x, z - PADS[i].z) < PADS[i].r * 0.86) { inPad = true; break; }
        }
        if (inPad || roadDistance(x, z) < 4.4) continue;
        if (pointCollides(x, z, 1.35)) continue;
        let near = false;
        for (let i = 0; i < treeRecords.length; i++) {
          if (Math.hypot(treeRecords[i].x - x, treeRecords[i].z - z) < 3.15) { near = true; break; }
        }
        if (near) continue;
        const scale = 0.78 + r() * 0.58;
        const type = r() < 0.63 ? 'pine' : 'leaf';
        const baseY = terrainHeight(x, z);
        const rec = { x: x, z: z, scale: scale, type: type, baseY: baseY, rot: r() * Math.PI * 2, shade: r() };
        treeRecords.push(rec);
        (type === 'pine' ? pineTrees : leafTrees).push(rec);
        addCircleCollider(x, z, 0.42 * scale + 0.14, baseY, baseY + 7 * scale);
      }

      const trunkGeo = new T.CylinderGeometry(0.19, 0.31, 1, 7);
      trunkGeo.translate(0, 0.5, 0);
      const trunkMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
      const trunkMesh = new T.InstancedMesh(trunkGeo, trunkMat, treeRecords.length);
      const dummy = new T.Object3D();
      const cTmp = new T.Color();
      treeRecords.forEach((t, i) => {
        const trunkH = (t.type === 'pine' ? 2.5 : 3.1) * t.scale;
        dummy.position.set(t.x, t.baseY - 0.08, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.scale * 1.1, trunkH + 0.1, t.scale * 1.1);
        dummy.updateMatrix(); trunkMesh.setMatrixAt(i, dummy.matrix);
        cTmp.setHSL(0.075 + t.shade * 0.025, 0.27, 0.21 + t.shade * 0.1);
        trunkMesh.setColorAt(i, cTmp);
      });
      trunkMesh.castShadow = true; trunkMesh.receiveShadow = false; trunkMesh.frustumCulled = false; trunkMesh.instanceMatrix.needsUpdate = true;
      group.add(trunkMesh);

      // Pines: 3 stacked cones each
      const coneGeo = new T.ConeGeometry(1, 1, 7, 1);
      const folMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
      if (pineTrees.length) {
        const pineMesh = new T.InstancedMesh(coneGeo, folMat, pineTrees.length * 3);
        let idx = 0;
        pineTrees.forEach(t => {
          const trunkH = 2.5 * t.scale, s = t.scale;
          for (let layer = 0; layer < 3; layer++) {
            const w = (2.35 - layer * 0.45) * s;
            const hh = (2.55 - layer * 0.25) * s;
            dummy.position.set(t.x + (t.shade - 0.5) * 0.2 * s, t.baseY + trunkH + 0.92 * s + layer * 1.14 * s, t.z + (t.rot % 1 - 0.5) * 0.16 * s);
            dummy.rotation.set(0, t.rot + layer * 0.55, 0);
            dummy.scale.set(w, hh, w);
            dummy.updateMatrix(); pineMesh.setMatrixAt(idx, dummy.matrix);
            cTmp.setHSL(0.30 + t.shade * 0.045, 0.31 + t.shade * 0.12, 0.20 + layer * 0.025 + t.shade * 0.07);
            pineMesh.setColorAt(idx, cTmp); idx++;
          }
        });
        pineMesh.castShadow = true; pineMesh.receiveShadow = false; pineMesh.frustumCulled = false; group.add(pineMesh);
      }
      if (leafTrees.length) {
        const leafGeo = new T.IcosahedronGeometry(1, 1);
        const leafMesh = new T.InstancedMesh(leafGeo, folMat, leafTrees.length * 3);
        let idx = 0;
        leafTrees.forEach(t => {
          const top = t.baseY + 3.1 * t.scale, s = t.scale;
          const blobs = [
            [0, top + 1.35 * s, 0, 2.35 * s, 1.9 * s, 2.35 * s],
            [1.2 * s, top + 0.8 * s, 0.45 * s, 1.65 * s, 1.45 * s, 1.65 * s],
            [-0.9 * s, top + 0.95 * s, -0.7 * s, 1.6 * s, 1.4 * s, 1.6 * s]
          ];
          blobs.forEach((b, bi) => {
            dummy.position.set(t.x + b[0], b[1], t.z + b[2]);
            dummy.rotation.set(t.rot + bi, t.rot * 1.7 + bi, t.shade + bi);
            dummy.scale.set(b[3], b[4], b[5]);
            dummy.updateMatrix(); leafMesh.setMatrixAt(idx, dummy.matrix);
            cTmp.setHSL(0.245 + t.shade * 0.075, 0.34 + t.shade * 0.12, 0.27 + bi * 0.022 + t.shade * 0.08);
            leafMesh.setColorAt(idx, cTmp); idx++;
          });
        });
        leafMesh.castShadow = true; leafMesh.receiveShadow = false; leafMesh.frustumCulled = false; group.add(leafMesh);
      }
    })();

    (function scatterUnderstory() {
      const r = mulberry32(2468);
      const dummy = new T.Object3D(); const cTmp = new T.Color();

      // Bushes
      const bushRecs = [];
      let attempts = 0;
      while (bushRecs.length < 92 && attempts < 1500) {
        attempts++;
        const x = (r() * 2 - 1) * 102, z = (r() * 2 - 1) * 102;
        if (Math.hypot(x, z) > 102 || roadDistance(x, z) < 3.1 || pointCollides(x, z, 0.9)) continue;
        let inPad = false;
        for (let i = 0; i < PADS.length; i++) if (Math.hypot(x - PADS[i].x, z - PADS[i].z) < PADS[i].r * 0.74) { inPad = true; break; }
        if (inPad) continue;
        bushRecs.push({ x: x, z: z, s: 0.65 + r() * 0.7, rot: r() * 6, shade: r() });
      }
      const bushGeo = new T.IcosahedronGeometry(1, 0);
      const bushMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
      const bushMesh = new T.InstancedMesh(bushGeo, bushMat, bushRecs.length);
      bushRecs.forEach((b, i) => {
        dummy.position.set(b.x, terrainHeight(b.x, b.z) + 0.42 * b.s, b.z);
        dummy.rotation.set(b.shade, b.rot, b.rot * 0.3);
        dummy.scale.set(1.15 * b.s, 0.72 * b.s, 1.15 * b.s);
        dummy.updateMatrix(); bushMesh.setMatrixAt(i, dummy.matrix);
        cTmp.setHSL(0.25 + b.shade * 0.07, 0.32, 0.24 + b.shade * 0.1); bushMesh.setColorAt(i, cTmp);
      });
      bushMesh.castShadow = false; bushMesh.receiveShadow = false; bushMesh.frustumCulled = false; group.add(bushMesh);

      // Grass tufts
      const tuftGeo = new T.ConeGeometry(0.14, 0.62, 4, 1, true);
      tuftGeo.translate(0, 0.31, 0);
      const tuftMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: T.DoubleSide });
      const tuftCount = mobile ? 440 : 760;
      const tuftMesh = new T.InstancedMesh(tuftGeo, tuftMat, tuftCount);
      let ti = 0, ta = 0;
      while (ti < tuftCount && ta < 5000) {
        ta++;
        const x = (r() * 2 - 1) * 103, z = (r() * 2 - 1) * 103;
        if (Math.hypot(x, z) > 103 || roadDistance(x, z) < 3.4 || pointCollides(x, z, 0.25)) continue;
        let inPad = false;
        for (let i = 0; i < PADS.length; i++) if (Math.hypot(x - PADS[i].x, z - PADS[i].z) < PADS[i].r * 0.68) { inPad = true; break; }
        if (inPad) continue;
        const s = 0.65 + r() * 0.85;
        dummy.position.set(x, terrainHeight(x, z) - 0.02, z);
        dummy.rotation.set(0, r() * 6.28, 0);
        dummy.scale.set(s, s * (0.8 + r() * 0.55), s);
        dummy.updateMatrix(); tuftMesh.setMatrixAt(ti, dummy.matrix);
        cTmp.setHSL(0.22 + r() * 0.07, 0.35 + r() * 0.12, 0.29 + r() * 0.11); tuftMesh.setColorAt(ti, cTmp); ti++;
      }
      tuftMesh.count = ti; tuftMesh.receiveShadow = false; tuftMesh.castShadow = false; tuftMesh.frustumCulled = false; group.add(tuftMesh);

      // Rocks
      const rockRecs = [];
      attempts = 0;
      while (rockRecs.length < 40 && attempts < 1500) {
        attempts++;
        const x = (r() * 2 - 1) * 100, z = (r() * 2 - 1) * 100;
        const size = 0.6 + r() * 1.45;
        if (Math.hypot(x, z) > 101 || roadDistance(x, z) < 4.0 || pointCollides(x, z, size * 0.9 + 0.9)) continue;
        let inPad = false;
        for (let i = 0; i < PADS.length; i++) if (Math.hypot(x - PADS[i].x, z - PADS[i].z) < PADS[i].r * 0.78) { inPad = true; break; }
        if (inPad) continue;
        const y = terrainHeight(x, z);
        rockRecs.push({ x: x, z: z, size: size, y: y, rot: r() * 6, shade: r() });
        addCircleCollider(x, z, size * 0.72, y - 0.2, y + size * 0.95);
      }
      const rockGeo = new T.DodecahedronGeometry(1, 0);
      const rockMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, flatShading: true });
      const rockMesh = new T.InstancedMesh(rockGeo, rockMat, rockRecs.length);
      rockRecs.forEach((k, i) => {
        dummy.position.set(k.x, k.y + k.size * 0.3, k.z);
        dummy.rotation.set(k.shade * 0.5, k.rot, k.rot * 0.35);
        dummy.scale.set(k.size * 1.04, k.size * 0.72, k.size * 0.9);
        dummy.updateMatrix(); rockMesh.setMatrixAt(i, dummy.matrix);
        cTmp.setHSL(0.11 + k.shade * 0.025, 0.07, 0.38 + k.shade * 0.12); rockMesh.setColorAt(i, cTmp);
        addFootprint('rock', k.x, k.z, k.size * 1.4, k.size * 1.25, {});
      });
      rockMesh.castShadow = true; rockMesh.receiveShadow = true; rockMesh.frustumCulled = false; group.add(rockMesh);

      // Hay bales in the meadows
      const haySpots = [[-8.5, 9.5], [10.5, 7.0], [43, 35], [-12, -35], [-44, 8], [16, -12], [48, -16], [-11, 43], [-59, -20], [60, 15]];
      haySpots.forEach((p, i) => {
        if (pointCollides(p[0], p[1], 1.2) || roadDistance(p[0], p[1]) < 4) return;
        for (let k = 0; k < PADS.length; k++) if (Math.hypot(p[0] - PADS[k].x, p[1] - PADS[k].z) < PADS[k].r * 0.8) return;
        const y = terrainHeight(p[0], p[1]);
        const m = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 1.05, 14), M.straw);
        m.position.set(p[0], y + 0.62, p[1]); m.rotation.z = Math.PI / 2; m.rotation.y = i * 0.9; m.castShadow = true; m.receiveShadow = true; group.add(m);
        addCircleCollider(p[0], p[1], 0.55, y, y + 1.2);
      });
    })();

    /* ============ utility poles & power lines along the N-S road ============ */
    (function buildPoles() {
      const zs = [];
      for (let z = -91; z <= 91; z += 26) zs.push(z);
      const tops = [];
      zs.forEach((z, i) => {
        const x = roadX(z) + 6.6;
        let free = true;
        for (let k = 0; k < PADS.length; k++) if (Math.hypot(x - PADS[k].x, z - PADS[k].z) < PADS[k].r * 0.82) free = false;
        if (pointCollides(x, z, 0.45)) free = false;
        if (!free) { tops.push(null); return; }
        const y = terrainHeight(x, z);
        cylinder(0.12, 0.19, 7.6, 8, M.woodBeam, x, y + 3.8, z);
        box(2.0, 0.11, 0.13, M.woodBeam, x, y + 6.95, z);
        box(1.25, 0.1, 0.12, M.woodBeam, x, y + 6.38, z);
        [-0.82, 0.82].forEach(off => cylinder(0.05, 0.05, 0.18, 6, M.steelLight, x + off, y + 7.05, z));
        addCircleCollider(x, z, 0.22, y, y + 7.6);
        tops.push({ x: x, y: y + 7.12, z: z });
      });
      for (let i = 0; i < tops.length - 1; i++) {
        const a = tops[i], b = tops[i + 1];
        if (!a || !b) continue;
        [-0.82, 0.82].forEach(off => {
          const pts = [];
          for (let s = 0; s <= 8; s++) {
            const t = s / 8;
            pts.push(new T.Vector3(lerp(a.x + off, b.x + off, t), lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * 1.15, lerp(a.z, b.z, t)));
          }
          const geo = new T.BufferGeometry().setFromPoints(pts);
          const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0x242a28, transparent: true, opacity: 0.72 }));
          group.add(line);
        });
      }
    })();

    // A couple of road signs to make the road feel lived-in
    signPlane('GREYHARBOR 2', 'TOWN · WATER TOWER · RADAR', '#d6ff3f', roadX(34) + 4.1, terrainHeight(roadX(34) + 4.1, 34) + 2.3, 34, 2.2, 0.55, -0.3);
    cylinder(0.05, 0.06, 2.1, 6, M.steel, roadX(34) + 4.25, terrainHeight(roadX(34) + 4.1, 34) + 1.05, 34);
    signPlane('SECTOR C-07', 'FACTORY ACCESS · 1.2 KM', '#ff9d3c', -13.0, terrainHeight(-13, -8.0) + 2.2, -8.0, 2.2, 0.55, 0.4);
    cylinder(0.05, 0.06, 2.0, 6, M.steel, -13.4, terrainHeight(-13, -8.0) + 1.0, -8.0);

    /* ============ blue zone wall ============ */
    const zoneGeo = new T.CylinderGeometry(1, 1, 1, 96, 1, true);
    const zoneUniforms = { uTime: { value: 0 }, uOpacity: { value: 1 } };
    const zoneMesh = new T.Mesh(zoneGeo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: zoneUniforms,
      vertexShader: [
        'varying vec2 vUv; varying vec3 vWorld;',
        'void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
      ].join('\n'),
      fragmentShader: [
        'precision highp float; uniform float uTime; uniform float uOpacity; varying vec2 vUv; varying vec3 vWorld;',
        'void main(){',
        '  float beams = smoothstep(0.72, 0.98, sin(vUv.x * 110.0 + uTime * 0.35) * 0.5 + 0.5);',
        '  float pulse = smoothstep(0.5, 0.95, sin(vUv.x * 46.0 - uTime * 0.5 + vUv.y * 6.0) * 0.5 + 0.5);',
        '  float bottom = pow(1.0 - vUv.y, 3.2);',
        '  float topFade = smoothstep(1.0, 0.78, vUv.y);',
        '  vec3 col = mix(vec3(0.035, 0.20, 0.86), vec3(0.18, 0.58, 1.0), bottom * 0.7 + pulse * 0.18);',
        '  float alpha = (0.045 + beams * 0.055 + pulse * 0.025 + bottom * 0.30) * topFade * uOpacity;',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n')
    }));
    zoneMesh.frustumCulled = false; zoneMesh.renderOrder = 12; zoneMesh.visible = false; zoneMesh.name = 'SignalZoneWall';
    scene.add(zoneMesh);
    const zoneRing = new T.Mesh(new T.RingGeometry(0.985, 1.02, 96), new T.MeshBasicMaterial({ color: 0x58b8ff, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    zoneRing.rotation.x = -Math.PI / 2; zoneRing.renderOrder = 11; zoneRing.visible = false; scene.add(zoneRing);

    /* ============ spawning fallback ============ */
    (function fillSpawns() {
      const r = mulberry32(555);
      let tries = 0;
      while (enemySpawns.length < 46 && tries < 3000) {
        tries++;
        const a = r() * Math.PI * 2, rad = 16 + r() * 82;
        addSpawn(Math.cos(a) * rad, Math.sin(a) * rad);
      }
    })();

    /* ============ raycasting & visibility ============ */
    function raycastWorld(ox, oy, oz, dx, dy, dz, maxDist) {
      let best = maxDist || 250;
      let hit = false, type = 'none';
      let nx = 0, ny = 1, nz = 0;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.type === 'box') {
          let tmin = -Infinity, tmax = Infinity, axis = -1, sign = 0;
          let miss = false;
          // X
          if (Math.abs(dx) < 1e-7) { if (ox < c.minX || ox > c.maxX) miss = true; }
          else { let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx; let s = -1; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; } if (t1 > tmin) { tmin = t1; axis = 0; sign = s; } if (t2 < tmax) tmax = t2; if (tmin > tmax) miss = true; }
          if (!miss) {
            if (Math.abs(dy) < 1e-7) { if (oy < c.y0 || oy > c.y1) miss = true; }
            else { let t1 = (c.y0 - oy) / dy, t2 = (c.y1 - oy) / dy; let s = -1; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; } if (t1 > tmin) { tmin = t1; axis = 1; sign = s; } if (t2 < tmax) tmax = t2; if (tmin > tmax) miss = true; }
          }
          if (!miss) {
            if (Math.abs(dz) < 1e-7) { if (oz < c.minZ || oz > c.maxZ) miss = true; }
            else { let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz; let s = -1; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; } if (t1 > tmin) { tmin = t1; axis = 2; sign = s; } if (t2 < tmax) tmax = t2; if (tmin > tmax) miss = true; }
          }
          if (!miss && tmin >= 0.02 && tmin < best) {
            best = tmin; hit = true; type = 'box';
            nx = axis === 0 ? sign : 0; ny = axis === 1 ? sign : 0; nz = axis === 2 ? sign : 0;
          }
        } else {
          const a = dx * dx + dz * dz;
          if (a < 1e-8) continue;
          const cx = ox - c.x, cz = oz - c.z;
          const b = 2 * (cx * dx + cz * dz);
          const cc = cx * cx + cz * cz - c.r * c.r;
          const disc = b * b - 4 * a * cc;
          if (disc < 0) continue;
          const sq = Math.sqrt(disc);
          const t = (-b - sq) / (2 * a);
          if (t < 0.02 || t >= best) continue;
          const hy = oy + dy * t;
          if (hy < c.y0 || hy > c.y1) continue;
          best = t; hit = true; type = 'circle';
          const hx = ox + dx * t - c.x, hz = oz + dz * t - c.z;
          nx = hx / c.r; ny = 0; nz = hz / c.r;
        }
      }
      // Terrain occlusion (sampled + refined)
      let prevT = 0.35;
      const step = 1.7;
      for (let t = 0.9; t < best; t += step) {
        const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
        if (py < terrainHeight(px, pz)) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 5; k++) {
            const mid = (lo + hi) * 0.5;
            if (oy + dy * mid < terrainHeight(ox + dx * mid, oz + dz * mid)) hi = mid; else lo = mid;
          }
          best = hi; hit = true; type = 'terrain'; nx = 0; ny = 1; nz = 0;
          break;
        }
        prevT = t;
      }
      return {
        hit: hit, distance: best, type: type,
        point: new T.Vector3(ox + dx * best, oy + dy * best, oz + dz * best),
        nx: nx, ny: ny, nz: nz
      };
    }

    function update(time, camera, zone) {
      skyUniforms.uTime.value = time;
      sky.position.copy(camera.position);
      zoneUniforms.uTime.value = time;
      if (zone && zone.visible) {
        zoneMesh.visible = true; zoneRing.visible = true;
        zoneUniforms.uOpacity.value = zone.opacity === undefined ? 1 : zone.opacity;
        const r = Math.max(0.5, zone.r);
        zoneMesh.position.set(zone.x, 24, zone.z);
        zoneMesh.scale.set(r, 48, r);
        zoneRing.position.set(zone.x, terrainHeight(zone.x, zone.z) + 0.22, zone.z);
        zoneRing.scale.set(r, r, 1);
      } else {
        zoneMesh.visible = false; zoneRing.visible = false;
      }
    }

    return {
      group: group, colliders: colliders, footprints: footprints, lootSpots: lootSpots, enemySpawns: enemySpawns,
      treeRecords: treeRecords, sky: sky, sun: sun, zoneMesh: zoneMesh, zoneRing: zoneRing,
      pointCollides: pointCollides, raycastWorld: raycastWorld, update: update,
      roadX: roadX, roadZ: roadZ
    };
  }

  window.ZZWorld = {
    PADS: PADS, BOUNDS: BOUNDS, terrainHeight: terrainHeight, roadDistance: roadDistance,
    roadX: roadX, roadZ: roadZ, create: create
  };
})();
