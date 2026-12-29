// Hidden Hunger Games asset gallery. Viewers load only when they scroll into view.
(function () {
  "use strict";

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }
  function pixels(img) {
    var c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return { canvas: c, ctx: ctx, data: ctx.getImageData(0, 0, c.width, c.height), w: c.width, h: c.height };
  }
  function stageOf(el) { return el.closest(".stage"); }
  function fail(el, msg) {
    var st = stageOf(el); st.classList.add("failed");
    var p = document.createElement("p"); p.className = "loading"; p.style.display = "grid";
    p.textContent = msg; st.appendChild(p);
  }

  // ---------- Uniforms (skinview3d) ----------
  var skinviewPromise = null;
  function skinview() {
    if (!skinviewPromise) skinviewPromise = loadScript("vendor/skinview3d-3.4.2.bundle.js").then(function () { return window.skinview3d; });
    return skinviewPromise;
  }

  // Composite the uniform shell over the mannequin, the way WardrobeLayer draws it in game.
  async function uniformSkin(role) {
    var base = pixels(await loadImage("textures/base-mannequin.png"));
    var uni = pixels(await loadImage("textures/" + role + ".png"));
    var b = base.data.data, u = uni.data.data;
    for (var y = 0; y < 64; y++) {
      for (var x = 0; x < 64; x++) {
        if (role === "tribute" && y < 16) continue; // Tributes keep their own head; no helmet.
        var i = (y * 64 + x) * 4;
        var a = u[i + 3] / 255;
        if (a === 0) continue;
        for (var k = 0; k < 3; k++) b[i + k] = Math.round(u[i + k] * a + b[i + k] * (1 - a));
        b[i + 3] = 255;
      }
    }
    base.ctx.putImageData(base.data, 0, 0);
    return base.canvas.toDataURL("image/png");
  }

  async function initUniforms(article) {
    var sv = await skinview();
    var canvases = article.querySelectorAll("canvas[data-uniform]");
    for (var n = 0; n < canvases.length; n++) {
      var canvas = canvases[n];
      var role = canvas.dataset.uniform;
      try {
        var url = await uniformSkin(role);
        var viewer = new sv.SkinViewer({ canvas: canvas, width: canvas.clientWidth || 360, height: canvas.clientHeight || 440, zoom: 0.78 });
        await viewer.loadSkin(url, { model: "default" });
        viewer.animation = new sv.WalkingAnimation();
        viewer.animation.speed = 0.8;
        viewer.autoRotate = true;
        viewer.autoRotateSpeed = 0.6;
        (function (v, c) {
          new ResizeObserver(function () { if (c.clientWidth) v.setSize(c.clientWidth, c.clientHeight); }).observe(c);
        })(viewer, canvas);
        stageOf(canvas).classList.add("ready");
        canvas.skinViewer = viewer;
      } catch (e) {
        console.error(e);
        fail(canvas, "The 3D viewer couldn't load. The texture sheet is shown below.");
      }
    }
  }

  // ---------- Minecraft models (three.js) ----------
  var threePromise = null;
  function three() {
    if (!threePromise) threePromise = Promise.all([import("./vendor/three-0.160.1.module.min.js"), import("./vendor/OrbitControls-0.160.1.js")])
      .then(function (m) { return { THREE: m[0], OrbitControls: m[1].OrbitControls }; });
    return threePromise;
  }

  function makeScene(T, canvas) {
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    var scene = new T.Scene();
    scene.add(new T.AmbientLight(0xffffff, 1.6));
    var key = new T.DirectionalLight(0xffffff, 1.8); key.position.set(3, 5, 6); scene.add(key);
    var fill = new T.DirectionalLight(0xffe3ba, 0.6); fill.position.set(-4, -2, -5); scene.add(fill);
    var camera = new T.PerspectiveCamera(40, 1, 0.1, 200);
    function resize() {
      var w = canvas.clientWidth || 400, h = canvas.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    resize();
    new ResizeObserver(resize).observe(canvas);
    var visible = true;
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(canvas);
    (function loop() {
      requestAnimationFrame(loop);
      if (visible) renderer.render(scene, camera);
    })();
    return { renderer: renderer, scene: scene, camera: camera };
  }

  function orbit(T, OrbitControls, camera, canvas, target, dist) {
    camera.position.set(target.x + dist * 0.35, target.y + dist * 0.25, target.z + dist);
    camera.lookAt(target);
    var c = new OrbitControls(camera, canvas);
    c.target.copy(target);
    c.enableDamping = true;
    c.enablePan = false;
    c.minDistance = dist * 0.35;
    c.maxDistance = dist * 3;
    c.autoRotate = true;
    c.autoRotateSpeed = 1.2;
    canvas.addEventListener("pointerdown", function () { c.autoRotate = false; });
    (function tick() { requestAnimationFrame(tick); c.update(); })();
    return c;
  }

  function nearestTexture(T, img) {
    var t = new T.Texture(img);
    t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  // Extrude a sprite the way Minecraft's item/generated model does: front and back faces
  // plus side faces wherever an opaque pixel meets a transparent one. 16 model units = texture width.
  function extrudeSprite(T, img) {
    var p = pixels(img), w = p.w, h = p.h, d = p.data.data;
    var s = 16 / w, half = 0.5; // thickness 1 unit
    function opaque(x, y) { return x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 128; }
    var pos = [], uv = [], nor = [];
    function quad(a, b, c, e, uvs, n) {
      var tri = [a, b, c, a, c, e], tu = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]];
      for (var i = 0; i < 6; i++) { pos.push(tri[i][0], tri[i][1], tri[i][2]); uv.push(tu[i][0], tu[i][1]); nor.push(n[0], n[1], n[2]); }
    }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (!opaque(x, y)) continue;
        var x0 = (x - w / 2) * s, x1 = x0 + s, y1 = (h / 2 - y) * s, y0 = y1 - s;
        var u0 = x / w, u1 = (x + 1) / w, v1 = 1 - y / h, v0 = 1 - (y + 1) / h;
        var uc = (x + 0.5) / w, vc = 1 - (y + 0.5) / h;
        quad([x0, y0, half], [x1, y0, half], [x1, y1, half], [x0, y1, half], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [0, 0, 1]);
        quad([x1, y0, -half], [x0, y0, -half], [x0, y1, -half], [x1, y1, -half], [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], [0, 0, -1]);
        var side = [[uc, vc]];
        if (!opaque(x - 1, y)) quad([x0, y0, -half], [x0, y0, half], [x0, y1, half], [x0, y1, -half], [side[0], side[0], side[0], side[0]], [-1, 0, 0]);
        if (!opaque(x + 1, y)) quad([x1, y0, half], [x1, y0, -half], [x1, y1, -half], [x1, y1, half], [side[0], side[0], side[0], side[0]], [1, 0, 0]);
        if (!opaque(x, y - 1)) quad([x0, y1, half], [x1, y1, half], [x1, y1, -half], [x0, y1, -half], [side[0], side[0], side[0], side[0]], [0, 1, 0]);
        if (!opaque(x, y + 1)) quad([x0, y0, -half], [x1, y0, -half], [x1, y0, half], [x0, y0, half], [side[0], side[0], side[0], side[0]], [0, -1, 0]);
      }
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    return g;
  }

  var countdownAudio = { stop: null };

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  async function initCountdown(article) {
    var canvas = article.querySelector("#countdown-canvas");
    try {
      var m = await three(), T = m.THREE;
      var sc = makeScene(T, canvas);
      var group = new T.Group(); sc.scene.add(group);
      var cache = {};
      var current = 0;
      async function show(n) {
        current = n;
        if (!cache[n]) {
          var model = await (await fetch("models/countdown_" + pad(n) + ".json")).json();
          var tex = model.textures.layer0.replace("capitol:", "");
          var img = await loadImage("textures/" + tex.split("/").pop() + ".png");
          cache[n] = new T.Mesh(extrudeSprite(T, img), new T.MeshLambertMaterial({ map: nearestTexture(T, img), alphaTest: 0.5, side: T.DoubleSide }));
        }
        if (current !== n) return;
        while (group.children.length) group.remove(group.children[0]);
        group.add(cache[n]);
        canvas.dataset.frame = String(n);
      }
      orbit(T, m.OrbitControls, sc.camera, canvas, new T.Vector3(0, 0, 0), 26);
      await show(60);
      stageOf(canvas).classList.add("ready");

      var range = article.querySelector("#cd-range"), out = article.querySelector("#cd-out"), play = article.querySelector("#cd-play");
      var finalButton = article.querySelector("#cd-final"), voiceSelect = article.querySelector("#cd-voice");
      var timer = null, finished = false, paused = false;
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      var audioCtx = null, blipPromise = null, voice = null;
      var probe = document.createElement("audio");
      var ext = probe.canPlayType("audio/ogg; codecs=vorbis") ? ".ogg" : ".m4a";

      function stopVoice() {
        if (voice) { voice.pause(); voice = null; }
      }
      function setPlaying(on) {
        play.setAttribute("aria-pressed", String(on));
        play.textContent = on ? "Pause" : "Play countdown";
        if (!on && timer) { clearInterval(timer); timer = null; }
        if (!on) {
          if (voice) voice.pause();
          if (audioCtx && audioCtx.state === "running") audioCtx.suspend();
        }
      }
      function resetAudio() { stopVoice(); paused = false; }
      countdownAudio.stop = function () { setPlaying(false); resetAudio(); };
      function blip(n) {
        if (!audioCtx) return;
        var stamp = performance.now();
        blipPromise.then(function (buffer) {
          if (!timer || !buffer || performance.now() - stamp > 800) return;
          var src = audioCtx.createBufferSource();
          src.buffer = buffer; src.connect(audioCtx.destination); src.start();
          canvas.dataset.blips = String(Number(canvas.dataset.blips || 0) + 1);
          canvas.dataset.lastBlip = String(n);
        }).catch(function (e) { console.error(e); });
      }
      function tick(n) {
        range.value = String(n); out.value = String(n); show(n);
        blip(n);
        if (n === 10 && voiceSelect.value) {
          stopVoice();
          voice = new Audio("audio/voice-" + voiceSelect.value + "-countdown" + ext);
          voice.play().catch(function (e) { if (e.name !== "AbortError") console.error(e); });
        }
      }
      function begin(finalTen) {
        if (AudioCtx && !audioCtx) {
          audioCtx = new AudioCtx();
          blipPromise = fetch("audio/countdown-blip" + ext)
            .then(function (r) { if (!r.ok) throw new Error("Countdown blip couldn't load"); return r.arrayBuffer(); })
            .then(function (b) { return audioCtx.decodeAudioData(b); });
        }
        setPlaying(false);
        document.querySelectorAll("audio").forEach(function (a) { a.pause(); });
        if (finalTen) { resetAudio(); finished = false; range.value = "10"; }
        if (finished) { resetAudio(); finished = false; range.value = "60"; }
        if (audioCtx) audioCtx.resume();
        var n = Number(range.value);
        timer = setInterval(function () {
          n -= 1;
          if (n < 1) {
            setPlaying(false); resetAudio();
            finished = true;
            return;
          }
          tick(n);
        }, 1000);
        setPlaying(true);
        if (paused && voice) {
          blip(n);
          voice.play().catch(function (e) { if (e.name !== "AbortError") console.error(e); });
        } else tick(n);
        paused = false;
      }
      function pause() { setPlaying(false); paused = true; }
      range.addEventListener("input", function () {
        setPlaying(false); resetAudio(); finished = false;
        out.value = range.value;
        show(Number(range.value));
      });
      voiceSelect.addEventListener("change", function () { setPlaying(false); resetAudio(); });
      play.addEventListener("click", function () {
        if (timer) { pause(); return; }
        begin(false);
      });
      finalButton.addEventListener("click", function () { begin(true); });
    } catch (e) {
      console.error(e);
      fail(canvas, "The 3D viewer couldn't load.");
    }
  }

  // ---------- Fallen bust (Capitol Broadcast: FallenBust.java + Projection.java) ----------
  async function initPortrait(article) {
    var canvas = article.querySelector("#portrait-canvas");
    try {
      var m = await three(), T = m.THREE;
      var skinImg, fallback = false;
      try { skinImg = await loadImage("textures/centaurity.png"); }
      catch (e) { skinImg = await loadImage("textures/base-mannequin.png"); fallback = true; }
      var mannequinImg = await loadImage("textures/base-mannequin.png");
      var fontImg = await loadImage("textures/minecraft-ascii.png");

      var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      var scene = new T.Scene();
      var camera = new T.PerspectiveCamera(24, 1, 0.1, 200);
      var root = new T.Group(); scene.add(root);
      // Minecraft's camera-local axes point left, up and forward. Turning them 180 degrees
      // gives web axes, which cancels the mod's 180-degree turn of the bust.
      var bust = new T.Group();
      root.position.y = 0;
      bust.position.set(0, -1.6, 0);
      bust.rotation.set(T.MathUtils.degToRad(4), T.MathUtils.degToRad(10), 0, "YXZ");
      bust.scale.setScalar(0.42);
      root.add(bust);

      function rawTexture(img) {
        var t = nearestTexture(T, img);
        t.colorSpace = T.NoColorSpace;
        return t;
      }
      var skins = [rawTexture(skinImg), rawTexture(mannequinImg)];

      // Multiply in the same encoded color space as Minecraft's entity shader.
      function material(map) {
        return new T.ShaderMaterial({
          uniforms: { map: { value: map }, cutoff: { value: 0.1 } },
          vertexShader: [
            "attribute vec4 tint;",
            "varying vec2 vUv;",
            "varying vec4 vTint;",
            "void main(){ vUv=uv; vTint=tint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }"
          ].join("\n"),
          fragmentShader: [
            "uniform sampler2D map;",
            "uniform float cutoff;",
            "varying vec2 vUv;",
            "varying vec4 vTint;",
            "void main(){ vec4 c=texture2D(map,vUv)*vTint; if(c.a<cutoff) discard; gl_FragColor=c; }"
          ].join("\n"),
          transparent: true, depthWrite: true, depthTest: true, side: T.FrontSide
        });
      }
      function geometry(data) {
        var g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(data.pos, 3));
        g.setAttribute("uv", new T.Float32BufferAttribute(data.uv, 2));
        g.setAttribute("tint", new T.Float32BufferAttribute(data.tint, 4));
        g.computeBoundingSphere();
        return g;
      }
      function empty() { return { pos: [], uv: [], tint: [] }; }
      function emit(data, corners, uvs, colors, width, height) {
        [0, 1, 2, 0, 2, 3].forEach(function (i) {
          data.pos.push(corners[i][0], corners[i][1], corners[i][2]);
          data.uv.push(uvs[i][0] / width, 1 - uvs[i][1] / height);
          data.tint.push.apply(data.tint, colors[i]);
        });
      }

      // Centaurity and the mannequin both use classic (4-pixel) arms.
      // x, y, width, height, depth, u, v, outer u, outer v, outer padding.
      var parts = [
        [-4, 12, 8, 8, 8, 0, 0, 32, 0, .48],
        [-4, 0, 8, 12, 4, 16, 16, 16, 32, .25],
        [-8, 0, 4, 12, 4, 40, 16, 40, 32, .24],
        [4, 0, 4, 12, 4, 32, 48, 48, 48, .24]
      ];
      var hudGroup = new T.Group(); scene.add(hudGroup);
      var bustMaterials = [], hudMaterials = [];
      [false, true].forEach(function (outer, order) {
        var data = empty(), hd = empty();
        function quad(u, v, U, V, n, p) {
          var shade = n[0] !== 0 ? .76 : n[1] < 0 ? .65 : 1;
          var c = [Math.trunc(175 * shade) / 255, Math.trunc(220 * shade) / 255, Math.trunc(255 * shade) / 255];
          var corners = [], uvs = [], colors = [];
          for (var i = 0; i < 4; i++) {
            var pt = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
            corners.push(pt);
            uvs.push([i === 0 || i === 3 ? u : U, i < 2 ? V : v]);
            colors.push([c[0], c[1], c[2], Math.trunc(240 * Math.min(1, Math.max(0, pt[1] / 4))) / 255]);
          }
          emit(data, corners, uvs, colors, 64, 64);
        }
        function face(u, v, w, h, n, p) {
          if (p[1] < 1 && p[7] > 4) {
            var t = (4 - p[1]) / (p[7] - p[1]);
            var lz = p[2] + t * (p[11] - p[2]), rz = p[5] + t * (p[8] - p[5]);
            var split = v + h * (1 - t);
            quad(u, split, u + w, v + h, n, [p[0],p[1],p[2], p[3],p[4],p[5], p[3],4,rz, p[0],4,lz]);
            quad(u, v, u + w, split, n, [p[0],4,lz, p[3],4,rz, p[6],p[7],p[8], p[9],p[10],p[11]]);
          } else quad(u, v, u + w, v + h, n, p);
        }
        parts.forEach(function (part) {
          var py = part[1], w = part[2], h = part[3], d = part[4], e = outer ? part[9] : 0;
          var x = part[0] - e, X = part[0] + w + e, y = py - e, Y = py + h + e;
          var u = outer ? part[7] : part[5], v = outer ? part[8] : part[6];
          var f = d / 2 + e, b = -f;
          face(u+d, v+d, w,h, [0,0,1], [x,y,f, X,y,f, X,Y,f, x,Y,f]);
          face(u+2*d+w, v+d, w,h, [0,0,-1], [X,y,b, x,y,b, x,Y,b, X,Y,b]);
          face(u, v+d, d,h, [-1,0,0], [x,y,b, x,y,f, x,Y,f, x,Y,b]);
          face(u+d+w, v+d, d,h, [1,0,0], [X,y,f, X,y,b, X,Y,b, X,Y,f]);
          face(u+d, v, w,d, [0,1,0], [x,Y,f, X,Y,f, X,Y,b, x,Y,b]);
          face(u+d+w, v, w,d, [0,-1,0], [x,y,b, X,y,b, X,y,f, x,y,f]);

          for (var row = 0; row < h; row++) {
            var alpha = Math.min(1, (py + h - row - .5) / 4);
            var hx = part[0] * 2, top = (py + h) * 2 - row * 2;
            var col = [.56, .81, 1, alpha];
            emit(hd, [[hx,top-2,0],[hx+w*2,top-2,0],[hx+w*2,top,0],[hx,top,0]],
              [[u+d,v+d+row+1],[u+d+w,v+d+row+1],[u+d+w,v+d+row],[u+d,v+d+row]],
              [col,col,col,col],64,64);
          }
        });
        var mat = material(skins[0]);
        bustMaterials.push(mat);
        var mesh = new T.Mesh(geometry(data), mat); mesh.renderOrder = order; bust.add(mesh);
        var hm = material(skins[0]);
        hm.uniforms.cutoff.value = .001; hm.depthWrite = false;
        hudMaterials.push(hm);
        var hmesh = new T.Mesh(geometry(hd), hm); hmesh.renderOrder = order; hudGroup.add(hmesh);
      });

      // Default Minecraft bitmap font, as used by the mod's plain-text captions.
      var fp = pixels(fontImg);
      var fontTex = rawTexture(fontImg);
      function glyph(ch) {
        var code = ch.charCodeAt(0), gx = (code % 16) * 8, gy = Math.floor(code / 16) * 8;
        if (ch === " ") return { x: gx, y: gy, w: 0, advance: 4 };
        var width = 0;
        for (var xx = 7; xx >= 0 && !width; xx--) {
          for (var yy = 0; yy < 8; yy++) {
            if (fp.data.data[((gy + yy) * 128 + gx + xx) * 4 + 3]) { width = xx + 1; break; }
          }
        }
        return { x: gx, y: gy, w: width, advance: width + 1 };
      }
      function rgb(hex) { return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, 1]; }
      function makeText(parent) {
        var mat = material(fontTex);
        var mesh = new T.Mesh(new T.BufferGeometry(), mat);
        mesh.renderOrder = 3;
        parent.add(mesh);
        return {
          mesh: mesh,
          set: function (text, color, shadow) {
            var data = empty(), chars = Array.from(text), width = 0;
            chars.forEach(function (ch) { width += glyph(ch).advance; });
            var c = rgb(color);
            var passes = shadow ? [{ off: 1, c: [Math.floor((color >> 16 & 255) / 4) / 255, Math.floor((color >> 8 & 255) / 4) / 255, Math.floor((color & 255) / 4) / 255, 1] }, { off: 0, c: c }] : [{ off: 0, c: c }];
            passes.forEach(function (pass) {
              var pen = -width / 2;
              chars.forEach(function (ch) {
                var g = glyph(ch), x = pen + pass.off, y = -pass.off;
                if (g.w) emit(data, [[x,y-8,pass.off ? -.001 : .001],[x+g.w,y-8,pass.off ? -.001 : .001],[x+g.w,y,pass.off ? -.001 : .001],[x,y,pass.off ? -.001 : .001]],
                  [[g.x,g.y+8],[g.x+g.w,g.y+8],[g.x+g.w,g.y],[g.x,g.y]], [pass.c,pass.c,pass.c,pass.c],128,128);
                pen += g.advance;
              });
            });
            mat.depthWrite = !shadow ? mat.depthWrite : false;
            mesh.geometry.dispose(); mesh.geometry = geometry(data);
          }
        };
      }

      var nameText = makeText(root), districtText = makeText(root);
      nameText.mesh.position.y = -2.6; nameText.mesh.scale.setScalar(.14);
      districtText.mesh.position.y = -4.1; districtText.mesh.scale.setScalar(.105);
      // HUD: bust bottom is 3 GUI pixels above the caption.
      var hudCaption = makeText(hudGroup);
      hudCaption.mesh.position.y = -3;
      hudGroup.scale.setScalar(.21);
      hudGroup.position.y = -1;

      var mode = "sky", skinIndex = 0;
      var districtSelect = article.querySelector("#bust-district");
      function updateCaption() {
        var name = skinIndex === 0 && !fallback ? "Centaurity" : "Mannequin";
        var district = districtSelect.value;
        nameText.set(name, 0xF4F9FC, true);
        districtText.set("DISTRICT  " + district, 0xA6C7DA, true);
        hudCaption.set("DISTRICT  " + district + "     " + name, 0xD9EDF7, true);
        article.querySelector("#bust-caption").textContent = name + ", District " + district;
        article.querySelector("#bust-source-skin").textContent = skinIndex === 0 && !fallback ? "Centaurity's Minecraft skin" : "the mannequin skin";
        canvas.setAttribute("aria-label", "Fallen bust of " + name + ", District " + district + (mode === "sky" ? ", blue 3D projection" : ", flat blue HUD"));
      }

      var controls = new m.OrbitControls(camera, canvas);
      controls.enableDamping = false;
      controls.enablePan = false;
      controls.autoRotate = false;
      controls.enableRotate = true;
      var center = new T.Vector3(0, 1.0, 0);
      function distance() {
        var w = canvas.clientWidth || 420, h = canvas.clientHeight || 380;
        var aspect = w / h;
        var halfV = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        var needH = mode === "sky" ? 14.8 : 13.0;
        var needW = mode === "sky" ? 11.5 : 34;
        return Math.max(needH / 2 / halfV, needW / 2 / (halfV * aspect));
      }
      function reset() {
        var d = distance();
        center.set(0, mode === "sky" ? 1.25 : 2.7, 0);
        camera.position.set(center.x, center.y, d);
        controls.target.copy(center);
        controls.minDistance = d * .45;
        controls.maxDistance = d * 2;
        camera.lookAt(center);
        controls.update();
      }
      function resize() {
        var w = canvas.clientWidth || 420, h = canvas.clientHeight || 380;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        reset();
      }
      function setMode(next) {
        mode = next;
        root.visible = mode === "sky";
        hudGroup.visible = mode === "hud";
        controls.enableRotate = mode === "sky";
        canvas.style.cursor = mode === "sky" ? "grab" : "default";
        article.querySelectorAll("[data-bust-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.bustMode === mode)); });
        updateCaption(); reset();
      }
      article.querySelectorAll("[data-bust-mode]").forEach(function (b) {
        b.addEventListener("click", function () { setMode(b.dataset.bustMode); });
      });
      article.querySelectorAll("[data-bust-skin]").forEach(function (b) {
        b.addEventListener("click", function () {
          skinIndex = Number(b.dataset.bustSkin);
          bustMaterials.concat(hudMaterials).forEach(function (mat) { mat.uniforms.map.value = skins[skinIndex]; });
          article.querySelectorAll("[data-bust-skin]").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
          updateCaption();
        });
      });
      districtSelect.addEventListener("change", updateCaption);
      article.querySelector("#bust-reset").addEventListener("click", reset);

      var visible = true;
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(canvas);
      resize();
      new ResizeObserver(resize).observe(canvas);
      setMode("sky");
      (function loop() {
        requestAnimationFrame(loop);
        if (visible) { controls.update(); renderer.render(scene, camera); }
      })();
      stageOf(canvas).classList.add("ready");
    } catch (e) {
      console.error(e);
      fail(canvas, "The 3D viewer couldn't load.");
    }
  }

  var starters = { uniforms: initUniforms, countdown: initCountdown, portrait: initPortrait };
  var articles = document.querySelectorAll("[data-viewer]");
  if (!("IntersectionObserver" in window)) {
    articles.forEach(function (a) { starters[a.dataset.viewer](a); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        starters[en.target.dataset.viewer](en.target);
      });
    }, { rootMargin: "200px" });
    articles.forEach(function (a) { io.observe(a); });
  }

  // Only one sound at a time.
  var audios = document.querySelectorAll("audio");
  audios.forEach(function (a) {
    a.addEventListener("play", function () {
      audios.forEach(function (b) { if (b !== a) b.pause(); });
      if (countdownAudio.stop) countdownAudio.stop();
    });
  });
})();
