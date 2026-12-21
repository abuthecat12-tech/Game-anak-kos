(() => {
  const canvas = document.querySelector("#world");
  const ctx = canvas.getContext("2d");
  const $ = selector => document.querySelector(selector);

  const world = { width: 1376, height: 768 };
  const player = { x: 680, y: 575, vx: 0, vy: 0, speed: 210, frame: 0 };
  const state = {
    money: 150000,
    energy: 82,
    hunger: 68,
    day: 1,
    minute: 450,
    tasks: { room: false, work: false, meal: false },
    paused: false,
    sound: true
  };
  const saved = localStorage.getItem("senja-kos-save");
  if (saved) {
    try {
      const data = JSON.parse(saved);
      Object.assign(state, data);
    } catch (_) {}
  }

  const assets = {};
  const loadImage = (key, src) => new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(assets[key] = image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

  const loadAssets = Promise.all([
    loadImage("bg", "game_assets/backgrounds/village_sunset.webp"),
    loadImage("idle", "game_assets/characters/hero_idle_4dir/hero_idle_4dir_01.webp"),
    loadImage("walk1", "game_assets/characters/hero_walk_a/hero_walk_a_01.webp"),
    loadImage("walk2", "game_assets/characters/hero_walk_a/hero_walk_a_02.webp"),
    loadImage("walk3", "game_assets/characters/hero_walk_a/hero_walk_a_03.webp"),
    loadImage("walk4", "game_assets/characters/hero_walk_a/hero_walk_a_04.webp"),
    loadImage("npc1", "game_assets/characters/courier_walk/courier_walk_01.webp"),
    loadImage("npc2", "game_assets/characters/boy_hoodie/boy_hoodie_01.webp"),
    loadImage("npc3", "game_assets/characters/girl_hijab/girl_hijab_01.webp"),
    loadImage("motorbike", "game_assets/vehicles/motorbike_red.webp"),
    loadImage("tree", "game_assets/props/tree_leafy.webp"),
    loadImage("cart", "game_assets/props/gerobak_food_cart.webp")
  ]);

  const hotspots = [
    { id: "room", x: 232, y: 590, radius: 145, name: "Kamar kos", location: "Depan kamar kos", action: "Rapikan kamar" },
    { id: "work", x: 1110, y: 580, radius: 150, name: "Warung sampingan", location: "Warung sembako", action: "Kerjakan sampingan" },
    { id: "meal", x: 820, y: 610, radius: 135, name: "Tempat makan", location: "Pinggir gang", action: "Makan siang" },
    { id: "rest", x: 535, y: 590, radius: 120, name: "Tempat duduk", location: "Halaman kos", action: "Istirahat" }
  ];

  const keys = {};
  let joystick = { x: 0, y: 0 };
  let last = performance.now();
  let dialogLines = [];
  let dialogIndex = 0;
  let toastTimer;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function coverTransform() {
    const cw = innerWidth;
    const ch = innerHeight;
    const scale = Math.max(cw / world.width, ch / world.height);
    const w = world.width * scale;
    const h = world.height * scale;
    const ox = (cw - w) / 2;
    const oy = (ch - h) / 2;
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
  }

  function worldToScreen(x, y) {
    const scale = Math.max(innerWidth / world.width, innerHeight / world.height);
    return {
      x: x * scale + (innerWidth - world.width * scale) / 2,
      y: y * scale + (innerHeight - world.height * scale) / 2
    };
  }

  function draw() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    ctx.save();
    coverTransform();

    if (assets.bg) ctx.drawImage(assets.bg, 0, 0, world.width, world.height);
    else {
      ctx.fillStyle = "#77b98b";
      ctx.fillRect(0, 0, world.width, world.height);
    }

    const night = state.minute >= 1080 || state.minute < 330;
    if (night) {
      ctx.fillStyle = "rgba(25,43,77,.38)";
      ctx.fillRect(0, 0, world.width, world.height);
    }

    drawProps();
    drawNpc("npc1", 1025, 595, .72);
    drawNpc("npc2", 354, 604, .68);
    drawNpc("npc3", 920, 568, .66);

    drawPlayer();
    ctx.restore();
  }

  function drawProps() {
    if (assets.motorbike) ctx.drawImage(assets.motorbike, 1280, 548, 76, 62);
    if (assets.tree) ctx.drawImage(assets.tree, 36, 375, 180, 200);
    if (assets.cart) ctx.drawImage(assets.cart, 730, 530, 150, 100);
  }

  function drawNpc(key, x, y, scale) {
    const image = assets[key];
    if (!image) return;
    const w = 78 * scale;
    const h = 112 * scale;
    ctx.drawImage(image, x - w / 2, y - h, w, h);
  }

  function drawPlayer() {
    let image = assets.idle;
    if (Math.abs(player.vx) + Math.abs(player.vy) > 5) {
      const frames = [assets.walk1, assets.walk2, assets.walk3, assets.walk4];
      image = frames[Math.floor(player.frame) % 4] || assets.idle;
    }
    if (!image) return;
    const scale = 1.12;
    ctx.drawImage(image, player.x - 48 * scale, player.y - 112 * scale, 96 * scale, 112 * scale);
  }

  function update(dt) {
    if (state.paused) return;
    let dx = 0;
    let dy = 0;
    if (keys.ArrowLeft || keys.KeyA) dx -= 1;
    if (keys.ArrowRight || keys.KeyD) dx += 1;
    if (keys.ArrowUp || keys.KeyW) dy -= 1;
    if (keys.ArrowDown || keys.KeyS) dy += 1;
    dx += joystick.x;
    dy += joystick.y;
    const length = Math.hypot(dx, dy);
    if (length > 1) { dx /= length; dy /= length; }

    player.vx = dx * player.speed;
    player.vy = dy * player.speed;
    player.x = Math.max(95, Math.min(world.width - 95, player.x + player.vx * dt));
    player.y = Math.max(430, Math.min(world.height - 85, player.y + player.vy * dt));
    if (length > 0.05) player.frame += dt * 8;

    state.minute += dt * 1.2;
    if (state.minute >= 1440) {
      state.minute = 420;
      state.day++;
      state.energy = 82;
    }

    state.hunger = Math.max(0, state.hunger - dt * 0.12);
    state.energy = Math.max(0, state.energy - dt * 0.025);
    updateUI();
  }

  function nearestHotspot() {
    let nearest = null;
    let distance = Infinity;
    for (const hotspot of hotspots) {
      const d = Math.hypot(player.x - hotspot.x, player.y - hotspot.y);
      if (d < hotspot.radius && d < distance) {
        nearest = hotspot;
        distance = d;
      }
    }
    return nearest;
  }

  function updateUI() {
    $("#energyBar").style.width = state.energy + "%";
    $("#hungerBar").style.width = state.hunger + "%";
    $("#moneyLabel").textContent = state.money.toLocaleString("id-ID");
    $("#dayLabel").textContent = "Hari " + state.day;
    const hour = Math.floor(state.minute / 60) % 24;
    const minute = Math.floor(state.minute % 60);
    $("#timeLabel").textContent = String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");

    const hotspot = nearestHotspot();
    const prompt = $("#prompt");
    if (hotspot) {
      prompt.hidden = false;
      $("#promptText").text = hotspot.action;
      $("#promptText").textContent = hotspot.action;
      $("#locationLabel").textContent = hotspot.location;
    } else {
      prompt.hidden = true;
      $("#locationLabel").textContent = "Sekitar kos";
    }

    let completed = 0;
    Object.values(state.tasks).forEach(done => { if (done) completed++; });
    $("#questCount").textContent = completed + "/3";
    document.querySelectorAll(".quest").forEach(button => {
      button.classList.toggle("done", state.tasks[button.dataset.task]);
    });
  }

  function showToast(text) {
    const toast = $("#toast");
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
  }

  function showDialog(lines) {
    dialogLines = lines;
    dialogIndex = 0;
    $("#dialog").hidden = false;
    renderDialog();
  }

  function renderDialog() {
    if (dialogIndex >= dialogLines.length) {
      $("#dialog").hidden = true;
      return;
    }
    const line = dialogLines[dialogIndex];
    $("#dialogName").textContent = line.name || "Raka";
    $("#dialogText").textContent = line.text;
  }

  function interact() {
    if (!$("#dialog").hidden) return;
    const hotspot = nearestHotspot();
    if (!hotspot) {
      showToast("Belum ada yang bisa berinteraksi");
      beep(220);
      return;
    }

    if (hotspot.id === "room") {
      if (!state.tasks.room) {
        state.tasks.room = true;
        state.money += 15000;
        showDialog([
          { name: "Raka", text: "Tempat tidur rapi, lantai bersih... kamar kos kembali nyaman." },
          { name: "Raka", text: "Minggu ini memang perlu rajin merawat diri sendiri." }
        ]);
        showToast("Tugas selesai · Rp15.000");
      } else {
        showDialog([{ name: "Raka", text: "Kamar sudah rapi. Hari ini tinggal menjaga agar tetap bersih." }]);
      }
    } else if (hotspot.id === "work") {
      if (!state.tasks.work) {
        state.tasks.work = true;
        state.money += 45000;
        state.energy = Math.max(0, state.energy - 12);
        showDialog([
          { name: "Pemilik Warung", text: "Terima kasih, Raka. Bisa bantu susun barang hari ini?" },
          { name: "Raka", text: "Selesai! Penghasilan sampingan sudah masuk." }
        ]);
        showToast("Sampingan selesai · Rp45.000");
      } else {
        showDialog([{ name: "Pemilik Warung", text: "Kerja hari ini sudah selesai. Santai dulu sampai besok." }]);
      }
    } else if (hotspot.id === "meal") {
      if (!state.tasks.meal) {
        state.tasks.meal = true;
        state.hunger = Math.min(100, state.hunger + 28);
        state.energy = Math.min(100, state.energy + 14);
        showDialog([
          { name: "Raka", text: "Nasi hangat dan es teh... tepat sekali untuk jeda siang." },
          { name: "Raka", text: "Energi kembali pulih." }
        ]);
        showToast("Lapar berkurang · Energi pulih");
      } else {
        showDialog([{ name: "Raka", text: "Sudah makan siang. Fokus menyelesaikan aktivitas lain dulu." }]);
      }
    } else {
      state.energy = Math.min(100, state.energy + 18);
      showDialog([{ name: "Raka", text: "Sekitar kos terasa tenang. Tubuh terasa lebih segar setelah duduk sebentar." }]);
    }
    beep(480);
    updateUI();
  }

  function beep(frequency) {
    if (!state.sound) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const audio = beep.audio || (beep.audio = new AudioContext());
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "sine";
      gain.gain.setValueAtTime(.04, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .12);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + .12);
    } catch (_) {}
  }

  function loop(now) {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", event => {
    keys[event.code] = true;
    if (event.code === "KeyE" || event.code === "Enter" || event.code === "Space") {
      if (!$("#dialog").hidden) {
        dialogIndex++;
        renderDialog();
      } else interact();
    }
    if (event.code === "Escape") togglePause();
  });
  window.addEventListener("keyup", event => { keys[event.code] = false; });

  const joystickEl = $("#joystick");
  const stick = $("#stick");
  function moveStick(event) {
    const touch = event.touches ? event.touches[0] : event;
    const rect = joystickEl.getBoundingClientRect();
    let dx = touch.clientX - (rect.left + rect.width / 2);
    let dy = touch.clientY - (rect.top + rect.height / 2);
    const max = rect.width * .32;
    const length = Math.hypot(dx, dy);
    if (length > max) { dx = dx / length * max; dy = dy / length * max; }
    stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    joystick.x = dx / max;
    joystick.y = dy / max;
  }
  function resetStick() {
    joystick = { x: 0, y: 0 };
    stick.style.transform = "translate(-50%, -50%)";
  }
  joystickEl.addEventListener("pointerdown", event => {
    joystickEl.setPointerCapture(event.pointerId);
    moveStick(event);
  });
  joystickEl.addEventListener("pointermove", event => {
    if (joystickEl.hasPointerCapture(event.pointerId)) moveStick(event);
  });
  joystickEl.addEventListener("pointerup", resetStick);
  joystickEl.addEventListener("pointercancel", resetStick);

  $("#actionBtn").addEventListener("pointerdown", event => {
    event.preventDefault();
    if (!$("#dialog").hidden) {
      dialogIndex++;
      renderDialog();
    } else interact();
  });
  $("#dialogNext").addEventListener("click", () => {
    dialogIndex++;
    renderDialog();
  });

  function togglePause() {
    state.paused = !state.paused;
    $("#pauseMenu").hidden = !state.paused;
  }
  $("#pauseBtn").addEventListener("click", togglePause);
  $("#resumeBtn").addEventListener("click", togglePause);
  $("#soundBtn").addEventListener("click", () => {
    state.sound = !state.sound;
    $("#soundBtn").textContent = "Suara: " + (state.sound ? "Hidup" : "Mati");
  });
  $("#saveBtn").addEventListener("click", () => {
    localStorage.setItem("senja-kos-save", JSON.stringify(state));
    showToast("Game tersimpan");
    togglePause();
  });

  document.querySelectorAll(".quest").forEach(button => {
    button.addEventListener("click", () => {
      const target = hotspots.find(h => h.id === button.dataset.task);
      if (target) showToast("Tujuan: " + target.name);
    });
  });

  resize();
  loadAssets.then(() => {
    updateUI();
    requestAnimationFrame(loop);
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
