/* Mou Creator Hub — مشهد المحطات 3D (three.js)
   قاعة تحكم زرقا غامقة: ٦ روبوتات، كل واحد على مكتبه المنفصل قدامه لابتوب، بيكتبوا بصوابعهم.
   الموديل: RobotExpressive (CC0 — Tomás Laulhé، تعديل Don McCurdy) — عظام وأنيميشن حقيقي،
   وكل محطة ليها نسخة بشكل ولون وحجم مختلفين. المحطة الشغالة أسرع وبتتوهج. */
(function () {
  'use strict';
  var host = document.getElementById('c3d');
  if (!host || !window.THREE) return;

  var W = 0, H = 0, renderer, scene, camera, clock;
  var robots = [], running = false;
  var states = [null, null, null, null, null, null];
  var COL = { idle: 0x2f8fbf, working: 0x45dcff, completed: 0x3ad07f, queued: 0x8aa0b8, processing: 0x4d8dff, failed: 0xff5d6c, paused: 0xffc857 };

  // ٦ محطات: ارتفاع، عرض، لون الجسم، لون العين، قطع مميزة
  var VAR = [
    { h: 1.36, w: 0.93, tint: 0xf3f8fe, accent: 0xa7bbcf, eye: 0x8fe9ff, props: ['antenna'] },
    { h: 1.20, w: 1.16, tint: 0xe2ebf6, accent: 0x8ea6bf, eye: 0x9dffe0, props: ['pads'] },
    { h: 1.30, w: 1.00, tint: 0xdde9f6, accent: 0x8199b1, eye: 0x66d9ff, props: ['crest'] },
    { h: 1.14, w: 0.97, tint: 0xccd8e6, accent: 0x6f849b, eye: 0xa8f0ff, props: ['ears'] },
    { h: 1.40, w: 0.89, tint: 0xf8fcff, accent: 0xb0c4d6, eye: 0x5ce1e6, props: ['antenna', 'crest'] },
    { h: 1.24, w: 1.07, tint: 0xe9f1f9, accent: 0x94aac1, eye: 0x7fd8ff, props: ['pads', 'ears'] }
  ];

  var RX = [-1.86, -1.12, -0.37, 0.37, 1.12, 1.86];
  var RZ = [-1.45, -1.68, -1.80, -1.80, -1.68, -1.45];
  var RY = [0.30, 0.18, 0.06, -0.06, -0.18, -0.30];

  function init() {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setClearColor(0x04070e, 1);
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x050b16, 12, 34);
    camera = new THREE.PerspectiveCamera(42, 1.8, 0.1, 90);
    camera.position.set(0, 2.20, 2.58);
    camera.lookAt(0, 0.84, -1.55);

    buildRoom();
    clock = new THREE.Clock();
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { running = false; } else if (!running) { running = true; loop(); }
    });
    running = true;
    loop();
    loadModel();
  }

  /* ---------- الغرفة ---------- */
  function buildRoom() {
    scene.add(new THREE.AmbientLight(0x2a5580, 1.05));
    scene.add(new THREE.HemisphereLight(0x3a90d8, 0x04070e, 0.75));
    var key = new THREE.DirectionalLight(0xbfe6ff, 1.0); key.position.set(-4, 8, 7); scene.add(key);
    var rim = new THREE.DirectionalLight(0x2f6bff, 1.2); rim.position.set(5, 5, -8); scene.add(rim);
    var top = new THREE.DirectionalLight(0xe6f6ff, 0.5); top.position.set(0, 9, 1); scene.add(top);

    var floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 56),
      new THREE.MeshStandardMaterial({ color: 0x060c16, roughness: 0.78, metalness: 0.18 })
    );
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    var wall = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 12),
      new THREE.MeshBasicMaterial({ map: cityTexture() })
    );
    wall.position.set(0, 4.2, -7.6); scene.add(wall);

    for (var s = 0; s < 2; s++) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(6.6 - s * 1.3, 0.045, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x8fd8ff }));
      bar.position.set(0, 2.75 + s * 0.34, -2.6 - s * 1.1); scene.add(bar);
      var gl = new THREE.PointLight(0x7fd4ff, 0.45, 11, 2);
      gl.position.set(0, 2.5, -2.2 - s * 1.0); scene.add(gl);
    }
  }

  function cityTexture() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 440;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 440);
    g.addColorStop(0, '#020610'); g.addColorStop(0.45, '#04101f'); g.addColorStop(1, '#07253c');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 440);
    for (var i = 0; i < 170; i++) {
      var bx = Math.random() * 1024, by = 90 + Math.random() * 320, br = 6 + Math.random() * 32;
      var gr = x.createRadialGradient(bx, by, 0, bx, by, br);
      gr.addColorStop(0, 'rgba(120,205,255,' + (0.05 + Math.random() * 0.22) + ')');
      gr.addColorStop(1, 'rgba(20,80,160,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, Math.PI * 2); x.fill();
    }
    for (var j = 0; j < 80; j++) {
      var w = 8 + Math.random() * 36, h = 70 + Math.random() * 320;
      var px = Math.random() * 1024, py = 440 - h;
      x.fillStyle = 'rgba(8,24,44,' + (0.45 + Math.random() * 0.4) + ')';
      x.fillRect(px, py, w, h);
      for (var k = 0; k < 30; k++) {
        if (Math.random() < 0.45) continue;
        x.fillStyle = 'rgba(110,205,255,' + (0.05 + Math.random() * 0.32) + ')';
        x.fillRect(px + 2 + Math.random() * (w - 4), py + 4 + Math.random() * (h - 8), 2, 3);
      }
    }
    return new THREE.CanvasTexture(c);
  }

  /* ---------- مكتب منفصل لكل روبوت ---------- */
  function makeDesk(i) {
    var g = new THREE.Group();
    var topMat = new THREE.MeshStandardMaterial({ color: 0x122433, roughness: 0.24, metalness: 0.85 });
    var top = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.04, 0.46), topMat);
    top.position.set(0, 0.60, 0); g.add(top);
    var edge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.018, 0.48),
      new THREE.MeshBasicMaterial({ color: 0x3fc8ff }));
    edge.position.set(0, 0.578, 0); g.add(edge);
    var pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 0.56, 14),
      new THREE.MeshStandardMaterial({ color: 0x0b1723, roughness: 0.45, metalness: 0.7 }));
    pedestal.position.set(0, 0.28, -0.02); g.add(pedestal);
    var foot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.03, 20),
      new THREE.MeshStandardMaterial({ color: 0x0b1723, roughness: 0.5, metalness: 0.6 }));
    foot.position.set(0, 0.015, -0.02); g.add(foot);
    var glow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshBasicMaterial({ color: 0x1d6f9c, transparent: true, opacity: 0.35 }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.006, -0.02); g.add(glow);
    g.position.set(RX[i], 0, RZ[i] + 0.56);
    g.rotation.y = RY[i] * 0.55;
    return g;
  }

  function makeLaptop() {
    var g = new THREE.Group();
    var metal = new THREE.MeshStandardMaterial({ color: 0x18232f, roughness: 0.35, metalness: 0.7 });
    var baseL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.28), metal);
    g.add(baseL);
    var keys = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x24445c }));
    keys.rotation.x = -Math.PI / 2; keys.position.set(0, 0.014, 0.02); g.add(keys);
    var lid = new THREE.Group(); lid.position.set(0, 0.008, -0.14); lid.rotation.x = -0.62; g.add(lid);
    var lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.014), metal);
    lidMesh.position.set(0, 0.13, 0); lid.add(lidMesh);
    var screenMat = new THREE.MeshBasicMaterial({ color: 0x2a86b8 });
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.21), screenMat);
    screen.position.set(0, 0.13, 0.009); lid.add(screen);
    g.userData.screen = screenMat;
    return g;
  }

  /* ---------- الموديل ---------- */
  function loadModel() {
    if (!THREE.GLTFLoader) { fallback(); return; }
    var loader = new THREE.GLTFLoader();
    loader.load('vendor/models/RobotExpressive.glb', function (gltf) {
      try { buildRobots(gltf); } catch (e) { fallback(); }
    }, undefined, function () { fallback(); });
  }

  function fallback() {
    host.innerHTML = '<img src="robot-room-clean.jpg" alt="" style="width:100%;height:100%;object-fit:cover;display:block">';
  }

  function buildRobots(gltf) {
    var src = gltf.scene;
    var box = new THREE.Box3().setFromObject(src);
    var unit = 1 / ((box.max.y - box.min.y) || 1);
    var clips = gltf.animations || [];
    var idleClip = THREE.AnimationClip.findByName(clips, 'Idle') || clips[0];

    for (var i = 0; i < 6; i++) {
      var v = VAR[i];
      var root = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
        ? THREE.SkeletonUtils.clone(src) : src.clone(true);
      root.scale.set(unit * v.w, unit * v.h, unit * v.w);
      root.position.set(RX[i], -box.min.y * unit * v.h, RZ[i]);
      root.rotation.y = RY[i];

      var blacks = [];
      root.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        var nm = o.material.name || '';
        var m = o.material.clone();
        if (nm === 'Main') { m.color.setHex(v.tint); m.roughness = 0.32; m.metalness = 0.24; }
        else if (nm === 'Grey') { m.color.setHex(v.accent); m.roughness = 0.5; m.metalness = 0.35; }
        else if (nm === 'Black') {
          m.color.setHex(0x070c12); m.roughness = 0.22; m.metalness = 0.75;
          m.emissive = new THREE.Color(v.eye); m.emissiveIntensity = 0.55;
        }
        o.material = m;
        if (nm === 'Black') blacks.push(o);
      });
      scene.add(root);

      var bones = {};
      root.traverse(function (o) { if (o.isBone && !bones[o.name]) bones[o.name] = o; });

      // شكل الراس مختلف لكل محطة
      var headBone = bones['Head'];
      var hs = [ [1.10, 0.92, 1.02], [0.92, 1.12, 0.96], [1.02, 1.00, 1.04],
                 [0.96, 0.96, 0.92], [1.06, 1.06, 1.00], [0.90, 1.05, 0.98] ][i];
      if (headBone) headBone.scale.set(hs[0], hs[1], hs[2]);

      addProps(i, v, bones, headBone);

      var mixer = new THREE.AnimationMixer(root);
      var act = mixer.clipAction(idleClip);
      act.play();

      var desk = makeDesk(i); scene.add(desk);
      var lap = makeLaptop();
      lap.position.set(RX[i], 0.622, RZ[i] + 0.56);
      lap.rotation.y = RY[i] * 0.55;
      scene.add(lap);

      var light = new THREE.PointLight(0x45dcff, 0.0, 3.6, 2);
      light.position.set(RX[i], 1.75, RZ[i] + 0.45);
      scene.add(light);

      robots.push({
        root: root, mixer: mixer, action: act, bones: bones,
        arms: { L: pick(bones, '.L'), R: pick(bones, '.R') },
        light: light, screen: lap.userData.screen, blacks: blacks, eyeColor: v.eye,
        phase: i * 0.83, working: false
      });
    }
    var fb = document.getElementById('fb'); if (fb) fb.style.display = 'none';
    applyStates();
  }

  function addProps(i, v, bones, headBone) {
    var accMat = new THREE.MeshStandardMaterial({ color: v.accent, roughness: 0.4, metalness: 0.5 });
    var glowMat = new THREE.MeshBasicMaterial({ color: v.eye });
    if (v.props.indexOf('antenna') >= 0 && headBone) {
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.34, 6), accMat);
      rod.position.set(0.16, 0.34, -0.06); rod.rotation.z = -0.25; headBone.add(rod);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), glowMat);
      tip.position.set(0.205, 0.51, -0.06); headBone.add(tip);
    }
    if (v.props.indexOf('crest') >= 0 && headBone) {
      var fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.34), accMat);
      fin.position.set(0, 0.30, -0.02); headBone.add(fin);
      var finTip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.30), glowMat);
      finTip.position.set(0, 0.385, -0.02); headBone.add(finTip);
    }
    if (v.props.indexOf('ears') >= 0 && headBone) {
      [-1, 1].forEach(function (s) {
        var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.035, 14), accMat);
        disc.rotation.z = Math.PI / 2; disc.position.set(s * 0.30, 0.02, 0); headBone.add(disc);
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), glowMat);
        ring.rotation.y = Math.PI / 2; ring.position.set(s * 0.322, 0.02, 0); headBone.add(ring);
      });
    }
    if (v.props.indexOf('pads') >= 0) {
      [-1, 1].forEach(function (s) {
        var sh = bones['Shoulder' + (s > 0 ? '.R' : '.L')];
        if (!sh) return;
        var pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, 0.26), accMat);
        pad.position.set(s * 0.04, 0.06, 0); pad.rotation.z = s * 0.12; sh.add(pad);
      });
    }
  }

  function pick(b, side) {
    return {
      UpperArm: b['UpperArm' + side] || b['Arm' + side] || null,
      LowerArm: b['LowerArm' + side] || null,
      Index: b['Index' + side] || b['Index1' + side] || null,
      Middle: b['Middle' + side] || b['Middle1' + side] || null,
      Ring: b['Ring' + side] || b['Ring1' + side] || null
    };
  }

  /* ---------- الحالة ---------- */
  function applyStates() {
    for (var i = 0; i < 6; i++) {
      var st = states[i] || 'idle';
      var r = robots[i]; if (!r) continue;
      r.working = (st === 'working' || st === 'processing');
      var c = COL[st] || COL.idle;
      r.light.color.setHex(c);
      r.light.intensity = r.working ? 1.8 : 0.0;
      if (r.screen) r.screen.color.setHex(r.working ? 0x8beeff : 0x2a86b8);
      if (r.action) r.action.timeScale = r.working ? 1.7 : 0.8;
      for (var b = 0; b < r.blacks.length; b++) {
        var mm = r.blacks[b].material;
        if (!mm || !mm.emissive) continue;
        mm.emissive.setHex(r.working ? 0x8beeff : r.eyeColor);
        mm.emissiveIntensity = r.working ? 1.7 : 0.5;
      }
    }
  }

  function setStates(arr) {
    if (arr) states = arr;
    applyStates();
  }

  function resize() {
    if (!renderer) return;
    W = host.clientWidth || 360; H = host.clientHeight || 150;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }

  function rot(bone, x, y, z) {
    if (!bone) return;
    if (x) bone.rotation.x += x;
    if (y) bone.rotation.y += y;
    if (z) bone.rotation.z += z;
  }

  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    var dt = clock.getDelta();
    var t = clock.getElapsedTime();

    for (var i = 0; i < robots.length; i++) {
      var r = robots[i];
      var spd = r.working ? 2.3 : 0.9;
      var amp = r.working ? 1.7 : 1.0;

      if (r.mixer) r.mixer.update(dt);

      var a = r.arms;
      var sway = Math.sin(t * 5.6 * spd + r.phase) * 0.06 * amp;
      rot(a.L.UpperArm, -0.62 + sway, 0, -0.24);
      rot(a.R.UpperArm, -0.62 - sway, 0, 0.24);
      rot(a.L.LowerArm, -1.00 - sway, 0, 0);
      rot(a.R.LowerArm, -1.00 + sway, 0, 0);
      ['Index', 'Middle', 'Ring'].forEach(function (f, k) {
        var tap = Math.sin(t * 13 * spd + r.phase + k * 1.2) * 0.3 * amp;
        rot(a.L[f], -0.22 + tap, 0, 0);
        rot(a.R[f], -0.22 - tap, 0, 0);
      });
      rot(r.bones['Head'], 0.10 + Math.sin(t * 1.1 * spd + r.phase) * 0.045,
        Math.sin(t * 0.6 * spd + r.phase) * 0.13 * amp, 0);

      if (r.working) {
        var pulse = 0.75 + 0.25 * Math.sin(t * 4.2 + r.phase);
        r.light.intensity = 1.8 * pulse;
      }
    }
    renderer.render(scene, camera);
  }

  window.MouScene = { setStates: setStates, resize: resize };
  try { init(); } catch (e) { fallback(); }
})();
