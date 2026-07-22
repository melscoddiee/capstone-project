// Mesin bersama untuk semua halaman ilustrasi:
// perhitungan jarak, proyeksi peta, kanvas, dan pemutar animasi.

(function (global) {
  "use strict";

  // Port langsung dari _haversine_distance_km
  // (backend/app/services/optimization/common.py:161)
  function haversineKm(latitudeA, longitudeA, latitudeB, longitudeB) {
    const earthRadiusKm = 6371.0;
    const lat1 = (latitudeA * Math.PI) / 180;
    const lon1 = (longitudeA * Math.PI) / 180;
    const lat2 = (latitudeB * Math.PI) / 180;
    const lon2 = (longitudeB * Math.PI) / 180;

    const deltaLat = lat2 - lat1;
    const deltaLon = lon2 - lon1;

    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    const arc = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
    return earthRadiusKm * arc;
  }

  // Port dari _average_coordinate (common.py:179)
  function averageCoordinate(items) {
    if (!items.length) return [0, 0];
    let lat = 0;
    let lon = 0;
    for (const item of items) {
      lat += item.latitude;
      lon += item.longitude;
    }
    return [lat / items.length, lon / items.length];
  }

  // Proyeksi lat/lon ke piksel. Longitude dikoreksi cos(lat) supaya bentuk
  // sebarannya tidak gepeng, alasan yang sama seperti di rumus haversine.
  function makeProjector(points, width, height, pad) {
    const lats = points.map((p) => p.latitude);
    const lons = points.map((p) => p.longitude);
    const rawMinLat = Math.min(...lats);
    const rawMaxLat = Math.max(...lats);
    const rawMinLon = Math.min(...lons);
    const rawMaxLon = Math.max(...lons);
    const rawSpanLat = Math.max(rawMaxLat - rawMinLat, 1e-6);
    const rawSpanLon = Math.max(rawMaxLon - rawMinLon, 1e-6);
    const minLat = rawMinLat - rawSpanLat * 0.08;
    const maxLat = rawMaxLat + rawSpanLat * 0.08;
    const minLon = rawMinLon - rawSpanLon * 0.08;
    const maxLon = rawMaxLon + rawSpanLon * 0.08;
    const midLat = (minLat + maxLat) / 2;
    const k = Math.cos((midLat * Math.PI) / 180);

    const spanX = Math.max((maxLon - minLon) * k, 1e-6);
    const spanY = Math.max(maxLat - minLat, 1e-6);
    const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
    const offsetX = (width - spanX * scale) / 2;
    const offsetY = (height - spanY * scale) / 2;

    function project(latitude, longitude) {
      const x = offsetX + (longitude - minLon) * k * scale;
      const y = offsetY + (maxLat - latitude) * scale;
      return [x, y];
    }
    // Batas wilayahnya ditempelkan supaya penggambar sumbu bisa menghitung
    // garis bantu tanpa perlu menerima daftar titiknya lagi.
    project.bounds = { minLat: minLat, maxLat: maxLat, minLon: minLon, maxLon: maxLon };
    return project;
  }

  const LANGKAH_SUMBU = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];

  function pilihLangkah(rentang, panjangPiksel) {
    const maksimalGaris = Math.max(2, Math.min(5, Math.floor(panjangPiksel / 92)));
    for (let i = 0; i < LANGKAH_SUMBU.length; i += 1) {
      if (rentang / LANGKAH_SUMBU[i] <= maksimalGaris) return LANGKAH_SUMBU[i];
    }
    return LANGKAH_SUMBU[LANGKAH_SUMBU.length - 1];
  }

  function labelDerajat(nilai, langkah) {
    const desimal = langkah < 0.01 ? 3 : langkah < 0.1 ? 2 : 1;
    return nilai.toFixed(desimal) + "°";
  }

  // Sumbu bujur-lintang beserta kotak bantunya. Dipakai semua peta K-Means
  // supaya posisi titik bisa dibaca, bukan sekadar dilihat polanya.
  function drawGeoGrid(ctx, view, project, opsi) {
    const b = project && project.bounds;
    if (!b) return;
    const pengaturan = opsi || {};
    const warnaGaris = cssVar("--map-grid");
    const warnaSumbu = cssVar("--border-strong");
    const warnaTeks = cssVar("--text-muted");
    const kiri = project(b.minLat, b.minLon)[0];
    const kanan = project(b.minLat, b.maxLon)[0];
    const atas = project(b.maxLat, b.minLon)[1];
    const bawah = project(b.minLat, b.minLon)[1];

    const langkahLat = pilihLangkah(b.maxLat - b.minLat, bawah - atas);
    const langkahLon = pilihLangkah(b.maxLon - b.minLon, kanan - kiri);

    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = "10px -apple-system, BlinkMacSystemFont, Segoe UI, Inter, sans-serif";
    ctx.fillStyle = warnaTeks;

    // Garis minor membuat bidang terlihat seperti kertas koordinat. Nilainya
    // tetap interval latitude/longitude, hanya labelnya ditampilkan tiap garis mayor.
    ctx.strokeStyle = warnaGaris;
    ctx.globalAlpha = 0.55;
    const minorLat = langkahLat / 2;
    const mulaiMinorLat = Math.ceil(b.minLat / minorLat) * minorLat;
    for (let lat = mulaiMinorLat; lat <= b.maxLat + 1e-9; lat += minorLat) {
      const y = project(lat, b.minLon)[1];
      ctx.beginPath();
      ctx.moveTo(kiri, y + 0.5);
      ctx.lineTo(kanan, y + 0.5);
      ctx.stroke();
    }
    const minorLon = langkahLon / 2;
    const mulaiMinorLon = Math.ceil(b.minLon / minorLon) * minorLon;
    for (let lon = mulaiMinorLon; lon <= b.maxLon + 1e-9; lon += minorLon) {
      const x = project(b.minLat, lon)[0];
      ctx.beginPath();
      ctx.moveTo(x + 0.5, atas);
      ctx.lineTo(x + 0.5, bawah);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // garis lintang, mendatar
    const mulaiLat = Math.ceil(b.minLat / langkahLat) * langkahLat;
    for (let lat = mulaiLat; lat <= b.maxLat + 1e-9; lat += langkahLat) {
      const y = project(lat, b.minLon)[1];
      ctx.strokeStyle = warnaGaris;
      ctx.beginPath();
      ctx.moveTo(kiri, y + 0.5);
      ctx.lineTo(kanan, y + 0.5);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(labelDerajat(lat, langkahLat), kiri - 6, y);
    }

    // garis bujur, tegak
    const mulaiLon = Math.ceil(b.minLon / langkahLon) * langkahLon;
    for (let lon = mulaiLon; lon <= b.maxLon + 1e-9; lon += langkahLon) {
      const x = project(b.minLat, lon)[0];
      ctx.strokeStyle = warnaGaris;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, atas);
      ctx.lineTo(x + 0.5, bawah);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(labelDerajat(lon, langkahLon), x, bawah + 5);
    }

    // Sumbu utama berbentuk panah seperti bidang koordinat biasa. Titik nolnya
    // adalah batas kiri-bawah tampilan, bukan koordinat geografis (0, 0).
    const ujungX = Math.min(view.width - 5, kanan + 12);
    const ujungY = Math.max(5, atas - 12);
    ctx.strokeStyle = warnaSumbu;
    ctx.fillStyle = warnaSumbu;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(kiri, bawah);
    ctx.lineTo(ujungX, bawah);
    ctx.moveTo(kiri, bawah);
    ctx.lineTo(kiri, ujungY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ujungX, bawah);
    ctx.lineTo(ujungX - 8, bawah - 4.5);
    ctx.lineTo(ujungX - 8, bawah + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(kiri, ujungY);
    ctx.lineTo(kiri - 4.5, ujungY + 8);
    ctx.lineTo(kiri + 4.5, ujungY + 8);
    ctx.closePath();
    ctx.fill();

    if (pengaturan.judul !== false) {
      ctx.fillStyle = warnaTeks;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("Y · latitude / lintang", kiri + 8, atas - 7);
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText("X · longitude / bujur", kanan, bawah + 20);
    }
    ctx.restore();
  }

  function fitCanvas(canvas, height) {
    const width = canvas.clientWidth || canvas.parentElement.clientWidth;
    const dpr = global.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = height + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, width: width, height: height };
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function clusterColor(index) {
    const names = ["--c1", "--c2", "--c3", "--c4", "--c5"];
    return cssVar(names[index % names.length]);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function mixColor(from, to, t) {
    const parse = (c) => {
      c = c.trim();
      if (c[0] === "#") {
        const hex = c.length === 4
          ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3]
          : c.slice(1);
        return [
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16),
        ];
      }
      const m = c.match(/\d+/g) || [0, 0, 0];
      return [Number(m[0]), Number(m[1]), Number(m[2])];
    };
    const a = parse(from);
    const b = parse(to);
    return (
      "rgb(" +
      Math.round(lerp(a[0], b[0], t)) + "," +
      Math.round(lerp(a[1], b[1], t)) + "," +
      Math.round(lerp(a[2], b[2], t)) + ")"
    );
  }

  // Pemutar berbasis frame. Semua frame dihitung lebih dulu, jadi tombol
  // step, scrub, dan reset selalu menampilkan keadaan yang persis sama.
  function createPlayer(options) {
    const frames = options.frames;
    const render = options.render;
    const onChange = options.onChange || function () {};
    const holdMs = options.holdMs || 850;

    let index = 0;
    let progress = 1;
    let playing = false;
    let speed = 1;
    let rafId = null;
    let lastTime = 0;

    function duration() {
      const frame = frames[index];
      const base = (frame && frame.hold) || holdMs;
      return base / speed;
    }

    function draw() {
      const previous = frames[Math.max(index - 1, 0)];
      render(previous, frames[index], easeInOut(progress), index);
      onChange(frames[index], index, progress);
    }

    function tick(now) {
      if (!lastTime) lastTime = now;
      // Dibatasi supaya animasi tidak melompat setelah tab ditinggal lalu
      // dibuka lagi; browser menjeda requestAnimationFrame saat tab tersembunyi.
      const delta = Math.min(now - lastTime, 100);
      lastTime = now;

      if (progress < 1) {
        progress = Math.min(1, progress + delta / duration());
        draw();
      } else if (playing) {
        if (index < frames.length - 1) {
          index += 1;
          progress = 0;
          draw();
        } else {
          playing = false;
          onChange(frames[index], index, 1);
        }
      }

      if (playing || progress < 1) {
        rafId = global.requestAnimationFrame(tick);
      } else {
        rafId = null;
        lastTime = 0;
      }
    }

    function ensureLoop() {
      if (rafId === null) {
        lastTime = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    }

    return {
      get index() { return index; },
      get playing() { return playing; },
      get total() { return frames.length; },
      frameAt: function (i) { return frames[i]; },
      play: function () {
        if (index >= frames.length - 1 && progress >= 1) {
          index = 0;
          progress = 1;
        }
        playing = true;
        ensureLoop();
        onChange(frames[index], index, progress);
      },
      pause: function () {
        playing = false;
        onChange(frames[index], index, progress);
      },
      toggle: function () {
        if (playing) this.pause();
        else this.play();
      },
      step: function (direction) {
        playing = false;
        const next = Math.min(Math.max(index + direction, 0), frames.length - 1);
        if (next === index && progress >= 1) return;
        index = next;
        progress = direction > 0 ? 0 : 1;
        ensureLoop();
        draw();
      },
      seek: function (target) {
        playing = false;
        index = Math.min(Math.max(target, 0), frames.length - 1);
        progress = 1;
        draw();
      },
      reset: function () {
        playing = false;
        index = 0;
        progress = 1;
        draw();
      },
      setSpeed: function (value) { speed = value; },
      redraw: draw,
    };
  }

  // Merangkai tombol standar. Setiap halaman memakai markup yang sama.
  function bindControls(player, root) {
    const playBtn = root.querySelector("[data-play]");
    const prevBtn = root.querySelector("[data-prev]");
    const nextBtn = root.querySelector("[data-next]");
    const resetBtn = root.querySelector("[data-reset]");
    const speedInput = root.querySelector("[data-speed]");
    const speedLabel = root.querySelector("[data-speed-label]");
    const scrub = root.querySelector("[data-scrub]");

    if (scrub) {
      scrub.max = String(player.total - 1);
      scrub.value = "0";
      scrub.addEventListener("input", function () {
        player.seek(Number(scrub.value));
      });
    }
    if (playBtn) playBtn.addEventListener("click", function () { player.toggle(); });
    if (prevBtn) prevBtn.addEventListener("click", function () { player.step(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { player.step(1); });
    if (resetBtn) resetBtn.addEventListener("click", function () { player.reset(); });
    if (speedInput) {
      speedInput.addEventListener("input", function () {
        const value = Number(speedInput.value);
        player.setSpeed(value);
        if (speedLabel) speedLabel.textContent = value.toFixed(1) + "x";
      });
    }

    // Satu halaman bisa punya beberapa animasi. Tombol keyboard diarahkan ke
    // animasi yang sedang disentuh kursor; kalau belum ada, ke yang pertama.
    if (!global.__illusPlayers) global.__illusPlayers = [];
    global.__illusPlayers.push({ player: player, root: root });
    root.addEventListener("mouseenter", function () { global.__illusActive = player; });

    if (!global.__illusKeysBound) {
      global.__illusKeysBound = true;
      document.addEventListener("keydown", function (event) {
        if (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA") return;
        const target = global.__illusActive || (global.__illusPlayers[0] || {}).player;
        if (!target) return;
        if (event.code === "Space") { event.preventDefault(); target.toggle(); }
        if (event.code === "ArrowRight") { event.preventDefault(); target.step(1); }
        if (event.code === "ArrowLeft") { event.preventDefault(); target.step(-1); }
      });
    }

    return {
      sync: function (index) {
        if (scrub) scrub.value = String(index);
        if (playBtn) playBtn.textContent = player.playing ? "Jeda" : "Putar";
      },
    };
  }

  // Pemutar kecil untuk diagram konsep. Sengaja tidak memasang shortcut global
  // agar tidak berebut tombol spasi/panah dengan animasi utama halaman.
  function bindConceptPlayer(options) {
    const root = options.root;
    const frames = options.frames;
    const status = root.querySelector("[data-concept-status]");
    const playBtn = root.querySelector("[data-concept-play]");
    const prevBtn = root.querySelector("[data-concept-prev]");
    const nextBtn = root.querySelector("[data-concept-next]");
    const resetBtn = root.querySelector("[data-concept-reset]");

    let player = null;

    function sync(frame, index) {
      if (status) {
        status.textContent = "Langkah " + (index + 1) + " / " + frames.length +
          (frame.label ? " · " + frame.label : "");
      }
      if (playBtn) playBtn.textContent = player.playing ? "Jeda konsep" : "Putar konsep";
      if (prevBtn) prevBtn.disabled = index === 0;
      if (nextBtn) nextBtn.disabled = index === frames.length - 1;
      if (options.onChange) options.onChange(frame, index);
    }

    player = createPlayer({
      frames: frames,
      holdMs: options.holdMs || 1050,
      render: options.render,
      onChange: sync,
    });

    if (playBtn) playBtn.addEventListener("click", function () { player.toggle(); });
    if (prevBtn) prevBtn.addEventListener("click", function () { player.step(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { player.step(1); });
    if (resetBtn) resetBtn.addEventListener("click", function () { player.reset(); });

    player.reset();
    return player;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawChip(ctx, x, y, text, fill, textColor) {
    ctx.font = "500 12px -apple-system, BlinkMacSystemFont, Segoe UI, Inter, sans-serif";
    const w = ctx.measureText(text).width + 16;
    const h = 20;
    ctx.fillStyle = fill;
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 10);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
  }

  // ---------- panel kode ----------

  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  const PY_KEYWORDS =
    /\b(def|return|for|in|if|not|and|or|else|elif|while|break|continue|import|from|class|lambda|None|True|False|is|as|with|try|except|raise|yield|pass|global|await|async)\b/g;

  function highlightPython(line) {
    const pattern = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;
    const parts = [];
    let last = 0;
    let match;
    while ((match = pattern.exec(line)) !== null) {
      if (match.index > last) parts.push(["code", line.slice(last, match.index)]);
      parts.push([match[1] ? "com" : "str", match[0]]);
      last = pattern.lastIndex;
    }
    if (last < line.length) parts.push(["code", line.slice(last)]);

    return parts.map(function (part) {
      const escaped = escapeHtml(part[1]);
      if (part[0] === "com") return '<span class="c-com">' + escaped + "</span>";
      if (part[0] === "str") return '<span class="c-str">' + escaped + "</span>";
      return escaped
        .replace(PY_KEYWORDS, '<span class="c-kw">$1</span>')
        .replace(/\b(\d+\.?\d*)\b/g, '<span class="c-num">$1</span>');
    }).join("");
  }

  // Menandai baris berdasarkan potongan teks, bukan nomor baris, supaya tetap
  // benar walaupun kode di backend bergeser.
  function renderCode(container, key, marks, why) {
    const store = global.ILLUS_CODE;
    if (!store || !store.snippets[key]) {
      container.innerHTML = '<div class="codemissing">Potongan kode "' + key +
        '" belum diekstrak. Jalankan <code>python3 tools/extract_snippets.py</code>.</div>';
      return;
    }

    const snippet = store.snippets[key];
    const marked = marks || [];
    let firstMarkIndex = -1;

    const rows = snippet.lines.map(function (line, index) {
      const isMarked = marked.some(function (needle) { return line.indexOf(needle) !== -1; });
      if (isMarked && firstMarkIndex < 0) firstMarkIndex = index;
      return '<li class="' + (isMarked ? "mark" : "") + '">' +
        (line ? highlightPython(line) : "&nbsp;") + "</li>";
    }).join("");

    container.innerHTML =
      '<div class="codehead">' +
        '<span class="fn">' + escapeHtml(snippet.function) + "()</span>" +
        '<span class="loc">' + escapeHtml(snippet.file.split("/").pop()) + ":" + snippet.start + "</span>" +
      "</div>" +
      (snippet.truncatedHead ? '<div class="codecut">... bagian awal fungsi disembunyikan</div>' : "") +
      '<div class="codebody"><ol start="' + snippet.start + '">' + rows + "</ol></div>" +
      (snippet.truncatedTail ? '<div class="codecut">... bagian akhir fungsi disembunyikan</div>' : "") +
      (why ? '<div class="codewhy">' + why + "</div>" : "");

    const body = container.querySelector(".codebody");
    const target = container.querySelector("li.mark");
    if (body && target) {
      const offset = target.offsetTop - body.clientHeight / 2 + target.clientHeight;
      body.scrollTop = Math.max(0, offset);
    }
  }

  function codeStamp() {
    const store = global.ILLUS_CODE;
    if (!store) return "";
    return "Potongan kode diambil dari repo pada " + store.generatedAt +
      ", commit " + store.revision + ".";
  }

  global.Illus = {
    haversineKm: haversineKm,
    renderCode: renderCode,
    codeStamp: codeStamp,
    highlightPython: highlightPython,
    averageCoordinate: averageCoordinate,
    makeProjector: makeProjector,
    drawGeoGrid: drawGeoGrid,
    fitCanvas: fitCanvas,
    cssVar: cssVar,
    clusterColor: clusterColor,
    lerp: lerp,
    easeInOut: easeInOut,
    mixColor: mixColor,
    createPlayer: createPlayer,
    bindControls: bindControls,
    bindConceptPlayer: bindConceptPlayer,
    roundRect: roundRect,
    drawChip: drawChip,
  };
})(window);
