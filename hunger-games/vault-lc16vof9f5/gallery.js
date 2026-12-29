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
      var timer = null;
      function setPlaying(on) {
        play.setAttribute("aria-pressed", on ? "true" : "false");
        play.textContent = on ? "Pause" : "Play countdown";
        if (!on && timer) { clearInterval(timer); timer = null; }
      }
      range.addEventListener("input", function () {
        setPlaying(false);
        out.value = range.value;
        show(Number(range.value));
      });
      play.addEventListener("click", function () {
        if (timer) { setPlaying(false); return; }
        var n = Number(range.value);
        if (n <= 1) n = 61;
        setPlaying(true);
        timer = setInterval(function () {
          n -= 1;
          if (n < 1) { setPlaying(false); return; }
          range.value = String(n); out.value = String(n); show(n);
        }, 1000);
        n -= 1; range.value = String(n); out.value = String(n); show(n);
      });
    } catch (e) {
      console.error(e);
      fail(canvas, "The 3D viewer couldn't load.");
    }
  }

  // Build a Minecraft block/item model from its JSON elements (cube faces with 0-16 UVs).
  function buildElements(T, model, textures) {
    var group = new T.Group();
    var faceDefs = {
      west:  { n: [-1, 0, 0], c: function (f, t) { return [[f[0], f[1], t[2]], [f[0], f[1], f[2]], [f[0], t[1], f[2]], [f[0], t[1], t[2]]]; } },
      east:  { n: [1, 0, 0],  c: function (f, t) { return [[t[0], f[1], f[2]], [t[0], f[1], t[2]], [t[0], t[1], t[2]], [t[0], t[1], f[2]]]; } },
      down:  { n: [0, -1, 0], c: function (f, t) { return [[f[0], f[1], t[2]], [t[0], f[1], t[2]], [t[0], f[1], f[2]], [f[0], f[1], f[2]]]; } },
      up:    { n: [0, 1, 0],  c: function (f, t) { return [[f[0], t[1], f[2]], [t[0], t[1], f[2]], [t[0], t[1], t[2]], [f[0], t[1], t[2]]]; } },
      north: { n: [0, 0, -1], c: function (f, t) { return [[t[0], f[1], f[2]], [f[0], f[1], f[2]], [f[0], t[1], f[2]], [t[0], t[1], f[2]]]; } },
      south: { n: [0, 0, 1],  c: function (f, t) { return [[f[0], f[1], t[2]], [t[0], f[1], t[2]], [t[0], t[1], t[2]], [f[0], t[1], t[2]]]; } }
    };
    model.elements.forEach(function (el) {
      var pos = [], uv = [], nor = [];
      Object.keys(el.faces).forEach(function (name) {
        var face = el.faces[name], def = faceDefs[name];
        var key = face.texture.replace("#", "");
        var size = textures[key].size; // [w, h] in units of 16px-equivalents
        var q = face.uv || [0, 0, 16, 16];
        var U0 = q[0] / 16, V0 = 1 - q[1] / 16, U1 = q[2] / 16, V1 = 1 - q[3] / 16;
        var uvs = [[U0, V1], [U1, V1], [U1, V0], [U0, V0]];
        var c = def.c(el.from, el.to);
        [0, 1, 2, 0, 2, 3].forEach(function (i) {
          pos.push(c[i][0] - 8, c[i][1] - 8, c[i][2] - 8);
          uv.push(uvs[i][0], uvs[i][1]);
          nor.push(def.n[0], def.n[1], def.n[2]);
        });
        void size;
      });
      var g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
      var first = el.faces[Object.keys(el.faces)[0]].texture.replace("#", "");
      group.add(new T.Mesh(g, new T.MeshLambertMaterial({ map: textures[first].tex, transparent: true, alphaTest: 0.1 })));
    });
    return group;
  }

  async function initPortrait(article) {
    var canvas = article.querySelector("#portrait-canvas");
    try {
      var m = await three(), T = m.THREE;
      var model = await (await fetch("models/portrait_0.json")).json();
      var textures = {};
      for (var key of Object.keys(model.textures)) {
        if (key === "particle") continue;
        var ref = model.textures[key].replace("capitol:", "");
        var img = await loadImage("textures/" + ref.split("/").pop() + ".png");
        textures[key] = { tex: nearestTexture(T, img), size: [img.naturalWidth, img.naturalHeight] };
      }
      var sc = makeScene(T, canvas);
      sc.scene.add(buildElements(T, model, textures));
      orbit(T, m.OrbitControls, sc.camera, canvas, new T.Vector3(0, 0, 0), 34);
      stageOf(canvas).classList.add("ready");
    } catch (e) {
      console.error(e);
      fail(canvas, "The 3D viewer couldn't load. The texture is shown beside it.");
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
    a.addEventListener("play", function () { audios.forEach(function (b) { if (b !== a) b.pause(); }); });
  });
})();
