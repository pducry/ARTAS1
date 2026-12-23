import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const MAX_TEXTURE_SIDE = 768;
const ATLAS_RADIUS = 11.4;
const ATLAS_HEIGHT = 12.8;
const HELIX_RADIUS = 5.8;
const HELIX_TURNS = 3.4;
const HELIX_STEP = 1.72;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case r: h = (g - b) / d + (g < b ? 6 : 0); break;
    case g: h = (b - r) / d + 2; break;
    default: h = (r - g) / d + 4; break;
  }
  return { h: h / 6, s, l };
}

function hslDistance(a, b) {
  const dh = Math.min(Math.abs(a.h - b.h), 1 - Math.abs(a.h - b.h));
  const sat = Math.min(a.s, b.s);
  const hueTerm = dh * 2.2 * (0.25 + sat);
  return Math.hypot(hueTerm, a.s - b.s, (a.l - b.l) * 0.9);
}

function loadHtmlImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      const fallback = new Image();
      fallback.onload = () => resolve(fallback);
      fallback.onerror = () => resolve(null);
      fallback.src = src;
    };
    img.src = src;
  });
}

function resizeImage(img, maxSide = MAX_TEXTURE_SIDE) {
  const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height, 1);
  const scale = Math.min(1, maxSide / longest);
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function extractPalette(canvas) {
  const fallback = { h: 0, s: 0.04, l: 0.45, hex: '#737373', palette: ['#737373'] };
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const buckets = new Map();
    let hueX = 0;
    let hueY = 0;
    let satSum = 0;
    let litSum = 0;
    let weightSum = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 16) continue;
      const hsl = rgbToHsl(r, g, b);
      const w = 0.15 + hsl.s;
      hueX += Math.cos(hsl.h * Math.PI * 2) * w;
      hueY += Math.sin(hsl.h * Math.PI * 2) * w;
      satSum += hsl.s;
      litSum += hsl.l;
      weightSum += w;
      count++;

      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      const bucket = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      bucket.n++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      buckets.set(key, bucket);
    }

    if (!count) return fallback;

    let h = Math.atan2(hueY, hueX) / (Math.PI * 2);
    if (h < 0) h += 1;
    const s = satSum / count;
    const l = litSum / count;
    if (s < 0.08) h = 0;

    const palette = [...buckets.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 5)
      .map((c) => {
        const rr = Math.round(c.r / c.n).toString(16).padStart(2, '0');
        const gg = Math.round(c.g / c.n).toString(16).padStart(2, '0');
        const bb = Math.round(c.b / c.n).toString(16).padStart(2, '0');
        return `#${rr}${gg}${bb}`.toUpperCase();
      });

    const hex = palette[0] || fallback.hex;
    return { h, s, l, hex, palette };
  } catch {
    return fallback;
  }
}

function makeHueRing() {
  const segments = 180;
  const radius = ATLAS_RADIUS + 0.85;
  const positions = [];
  const colors = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = t * Math.PI * 2;
    positions.push(Math.cos(a) * radius, -ATLAS_HEIGHT * 0.52, Math.sin(a) * radius);
    const color = new THREE.Color().setHSL(t, 0.55, 0.48);
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  return new THREE.Line(geometry, material);
}

function makeStarfield() {
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 80;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 80;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.045,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  return new THREE.Points(geometry, material);
}

class WebGLGallery {
  constructor({ canvas, captionEl, hudEl, onOpen, onZoom }) {
    this.canvas = canvas;
    this.captionEl = captionEl;
    this.hudEl = hudEl;
    this.onOpen = onOpen;
    this.onZoom = onZoom;
    this.mode = null;
    this.running = false;
    this.raf = 0;
    this.artworks = [];
    this.ready = false;
    this.hovered = null;
    this.pinned = null;
    this.itemSize = 1.42;
    this.atlasSpread = 1;
    this.helixRadius = HELIX_RADIUS;
    this.pointer = { x: 0, y: 0, down: false, dragged: false, startX: 0, startY: 0, lastX: 0, lastY: 0 };
    this.pinchStart = 0;
    this.atlas = { theta: 0.72, phi: 1.42, radius: 19.4, targetTheta: 0.72, targetPhi: 1.42, targetRadius: 19.4, velTheta: 0, velPhi: 0 };
    this.helix = { scroll: 0, targetScroll: 0, vel: 0, yaw: 0.35, targetYaw: 0.35, yawVel: 0 };
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.neighborLines = null;
    this.bound = {
      down: (e) => this.onPointerDown(e),
      move: (e) => this.onPointerMove(e),
      up: (e) => this.onPointerUp(e),
      wheel: (e) => this.onWheel(e),
      leave: () => this.clearHover(),
      touchStart: (e) => this.onTouchStart(e),
      touchMove: (e) => this.onTouchMove(e),
      touchEnd: (e) => this.onTouchEnd(e),
      resize: () => this.resize()
    };
  }

  initRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      return false;
    }
    if (!this.renderer.getContext()) return false;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    this.atlasGroup = new THREE.Group();
    this.helixGroup = new THREE.Group();
    this.scene.add(this.atlasGroup);
    this.scene.add(this.helixGroup);
    this.scene.add(makeStarfield());
    this.hueRing = makeHueRing();
    this.atlasGroup.add(this.hueRing);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 8), 3));
    this.neighborLines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false })
    );
    this.neighborLines.visible = false;
    this.atlasGroup.add(this.neighborLines);

    this.resize();
    this.bindEvents();
    return true;
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', this.bound.down);
    window.addEventListener('pointermove', this.bound.move);
    window.addEventListener('pointerup', this.bound.up);
    this.canvas.addEventListener('wheel', this.bound.wheel, { passive: false });
    this.canvas.addEventListener('pointerleave', this.bound.leave);
    this.canvas.addEventListener('touchstart', this.bound.touchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.bound.touchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.bound.touchEnd);
    window.addEventListener('resize', this.bound.resize);
  }

  async loadArtworks(images) {
    const plane = new THREE.PlaneGeometry(1, 1);
    const loaded = await Promise.all(images.map(async (imgData, index) => {
      const img = await loadHtmlImage(imgData.src);
      const width = img ? (img.naturalWidth || img.width) : (imgData.width || 300);
      const height = img ? (img.naturalHeight || img.height) : (imgData.height || 200);
      let color = { h: (index * 0.17) % 1, s: 0.08, l: 0.42, hex: '#6b6b6b', palette: ['#6B6B6B'] };
      let texture = null;

      if (img) {
        try {
          const canvas = resizeImage(img);
          color = extractPalette(canvas);
          texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          texture.needsUpdate = true;
        } catch {
          texture = new THREE.Texture(img);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.needsUpdate = true;
        }
      }

      if (!texture) {
        const c = document.createElement('canvas');
        c.width = 8; c.height = 8;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#222';
        ctx.fillRect(0, 0, 8, 8);
        texture = new THREE.CanvasTexture(c);
      }

      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
        depthWrite: true
      });
      const mesh = new THREE.Mesh(plane, material);
      mesh.userData.index = index;
      const aspect = width / Math.max(1, height);
      return {
        imgData,
        mesh,
        material,
        texture,
        aspect,
        width,
        height,
        color,
        atlasPos: new THREE.Vector3(),
        helixPos: new THREE.Vector3(),
        neighbors: []
      };
    }));

    this.artworks = loaded;
    this.artworks.forEach((art) => {
      this.atlasGroup.add(art.mesh);
    });
    this.layoutAtlas();
    this.layoutHelix();
    this.computeNeighbors();
    this.ready = true;
  }

  layoutAtlas() {
    const used = [];
    this.artworks.forEach((art, i) => {
      const { h, s, l } = art.color;
      const sat = Math.pow(clamp(s, 0, 1), 0.62);
      const radius = (1.15 + sat * ATLAS_RADIUS) * this.atlasSpread;
      const angle = h * Math.PI * 2;
      let x = Math.cos(angle) * radius;
      let z = Math.sin(angle) * radius;
      let y = (l - 0.5) * ATLAS_HEIGHT;

      for (let pass = 0; pass < 4; pass++) {
        for (let n = 0; n < used.length; n++) {
          const other = used[n];
          const dx = x - other.x;
          const dy = y - other.y;
          const dz = z - other.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 1.05) {
            const push = (1.05 - dist) * 0.62;
            const jitter = ((i * 17 + pass * 3) % 10) / 10 - 0.5;
            x += (dx || jitter) * push;
            y += (dy || jitter * 0.4) * push * 0.7;
            z += (dz || -jitter) * push;
          }
        }
      }
      used.push({ x, y, z });
      art.atlasPos.set(x, y, z);
    });
  }

  layoutHelix() {
    const n = Math.max(1, this.artworks.length - 1);
    this.artworks.forEach((art, i) => {
      const t = i / n;
      const angle = t * HELIX_TURNS * Math.PI * 2;
      const y = (0.5 - t) * (this.artworks.length * HELIX_STEP);
      art.helixPos.set(Math.cos(angle) * this.helixRadius, y, Math.sin(angle) * this.helixRadius);
      art.helixAngle = angle;
    });
    this.helixHeight = this.artworks.length * HELIX_STEP;
  }

  computeNeighbors() {
    this.artworks.forEach((art, i) => {
      art.neighbors = this.artworks
        .map((other, j) => ({ j, d: i === j ? Infinity : hslDistance(art.color, other.color) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 5)
        .map((entry) => entry.j);
    });
  }

  setCustom({ size, spread, radius }) {
    if (typeof size === 'number') this.itemSize = size;
    if (typeof spread === 'number') {
      this.atlasSpread = spread;
      this.layoutAtlas();
    }
    if (typeof radius === 'number') {
      this.helixRadius = radius;
      this.layoutHelix();
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.clearHover();
    this.pinned = null;
    const atlasOn = mode === 'atlas';
    const helixOn = mode === 'helice';
    this.atlasGroup.visible = atlasOn;
    this.helixGroup.visible = helixOn;
    this.artworks.forEach((art) => {
      if (atlasOn && art.mesh.parent !== this.atlasGroup) this.atlasGroup.add(art.mesh);
      if (helixOn && art.mesh.parent !== this.helixGroup) this.helixGroup.add(art.mesh);
    });
    if (helixOn) {
      this.helix.scroll = 0;
      this.helix.targetScroll = 0;
      this.helix.vel = 0;
    }
    this.canvas.style.cursor = 'grab';
    this.updateHud();
    if (mode) this.start();
    else this.stop();
  }

  updateHud() {
    if (!this.hudEl) return;
    if (!this.mode) {
      this.hudEl.classList.remove('visible');
      this.hudEl.innerHTML = '';
      return;
    }
    this.hudEl.classList.add('visible');
    if (this.mode === 'atlas') {
      this.hudEl.innerHTML = `
        <div class="webgl-kicker">Atlas Cromático</div>
        <p class="webgl-copy">As ${this.artworks.length} obras organizadas pela própria cor. Arraste para orbitar e passe o mouse para revelar as vizinhas cromáticas.</p>
        <ul class="webgl-legend">
          <li><span class="webgl-swatch hue"></span>Matiz · ângulo 360°</li>
          <li><span class="webgl-swatch lit"></span>Luminosidade · altura</li>
          <li><span class="webgl-swatch sat"></span>Saturação · distância do centro</li>
        </ul>`;
    } else {
      this.hudEl.innerHTML = `
        <div class="webgl-kicker">Hélice</div>
        <p class="webgl-copy">Um percurso em espiral vertical. O scroll conduz a câmera ao longo da fita de obras.</p>`;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.canvas.style.display = 'block';
    this.canvas.style.pointerEvents = 'auto';
    this.clock.start();
    const tick = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      this.render();
    };
    tick();
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.style.display = 'none';
    this.canvas.style.pointerEvents = 'none';
    this.clearHover();
    if (this.hudEl) this.hudEl.classList.remove('visible');
  }

  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  onPointerDown(e) {
    if (!this.mode || e.button) return;
    this.pointer.down = true;
    this.pointer.dragged = false;
    this.pointer.startX = e.clientX;
    this.pointer.startY = e.clientY;
    this.pointer.lastX = e.clientX;
    this.pointer.lastY = e.clientY;
    this.canvas.setPointerCapture?.(e.pointerId);
    document.body.style.cursor = 'grabbing';
  }

  onPointerMove(e) {
    if (!this.mode) return;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (this.pointer.down) {
      const dx = e.clientX - this.pointer.lastX;
      const dy = e.clientY - this.pointer.lastY;
      if (Math.hypot(e.clientX - this.pointer.startX, e.clientY - this.pointer.startY) > 5) {
        this.pointer.dragged = true;
      }
      if (this.mode === 'atlas') {
        this.atlas.targetTheta -= dx * 0.0055;
        this.atlas.targetPhi = clamp(this.atlas.targetPhi - dy * 0.0045, 0.18, Math.PI - 0.18);
        this.atlas.velTheta = -dx * 0.0055;
        this.atlas.velPhi = -dy * 0.0045;
      } else if (this.mode === 'helice') {
        this.helix.targetYaw -= dx * 0.005;
        this.helix.yawVel = -dx * 0.005;
        this.helix.scroll += dy * 0.02;
        this.helix.targetScroll = this.helix.scroll;
        this.helix.vel = dy * 0.02;
      }
      this.pointer.lastX = e.clientX;
      this.pointer.lastY = e.clientY;
    } else {
      this.updateHover(e.clientX, e.clientY);
    }
  }

  onPointerUp(e) {
    if (!this.mode || !this.pointer.down) return;
    const wasDrag = this.pointer.dragged;
    this.pointer.down = false;
    document.body.style.cursor = 'grab';
    if (!wasDrag) {
      const hit = this.pick(e.clientX, e.clientY);
      if (hit) {
        this.pinned = hit;
        this.onOpen?.(hit.imgData);
      }
    }
  }

  onWheel(e) {
    if (!this.mode) return;
    e.preventDefault();
    this.clearHover();
    if (this.mode === 'atlas') {
      this.atlas.targetRadius = clamp(this.atlas.targetRadius + e.deltaY * 0.016, 8, 34);
    } else {
      this.helix.vel += e.deltaY * 0.0018;
    }
  }

  onTouchStart(e) {
    if (!this.mode) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      this.pinchStart = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      this.pointer.down = false;
    }
  }

  onTouchMove(e) {
    if (!this.mode) return;
    if (e.touches.length === 2 && this.pinchStart) {
      e.preventDefault();
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = this.pinchStart - dist;
      if (this.mode === 'atlas') {
        this.atlas.targetRadius = clamp(this.atlas.targetRadius + delta * 0.03, 8, 34);
      } else {
        this.helix.vel += delta * 0.01;
      }
      this.pinchStart = dist;
    }
  }

  onTouchEnd() {
    this.pinchStart = 0;
  }

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const meshes = this.artworks.map((a) => a.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const index = hits[0].object.userData.index;
    return this.artworks[index] || null;
  }

  updateHover(clientX, clientY) {
    const hit = this.pick(clientX, clientY);
    if (hit === this.hovered) {
      this.placeCaption(clientX, clientY, hit);
      return;
    }
    this.hovered = hit;
    this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    this.placeCaption(clientX, clientY, hit);
  }

  placeCaption(clientX, clientY, hit) {
    if (!this.captionEl) return;
    if (!hit) {
      this.captionEl.classList.remove('visible');
      return;
    }
    const label = hit.imgData.label || 'artasas';
    const hex = hit.color.hex;
    this.captionEl.innerHTML = `<span>${label}</span><span class="webgl-caption-hex">${hex}</span>`;
    this.captionEl.style.left = `${clientX + 16}px`;
    this.captionEl.style.top = `${clientY + 18}px`;
    this.captionEl.classList.add('visible');
  }

  clearHover() {
    this.hovered = null;
    if (this.captionEl) this.captionEl.classList.remove('visible');
    if (this.neighborLines) this.neighborLines.visible = false;
    this.artworks.forEach((art) => {
      art.material.opacity = 1;
      art.mesh.scale.setScalar(1);
    });
  }

  updateAtlasCamera() {
    if (!this.pointer.down) {
      this.atlas.targetTheta += this.atlas.velTheta;
      this.atlas.targetPhi = clamp(this.atlas.targetPhi + this.atlas.velPhi, 0.18, Math.PI - 0.18);
      this.atlas.velTheta *= 0.94;
      this.atlas.velPhi *= 0.94;
    }
    this.atlas.theta += (this.atlas.targetTheta - this.atlas.theta) * 0.12;
    this.atlas.phi += (this.atlas.targetPhi - this.atlas.phi) * 0.12;
    this.atlas.radius += (this.atlas.targetRadius - this.atlas.radius) * 0.1;

    const { theta, phi, radius } = this.atlas;
    this.camera.position.set(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta)
    );
    this.camera.lookAt(0, 0, 0);
    this.onZoom?.(`${Math.round((19.4 / radius) * 100)}%`);
  }

  updateHelixCamera() {
    if (!this.pointer.down) {
      this.helix.scroll += this.helix.vel;
      this.helix.vel *= 0.9;
      this.helix.targetYaw += this.helix.yawVel;
      this.helix.yawVel *= 0.92;
    }
    const maxScroll = Math.max(0, this.helixHeight);
    this.helix.scroll = clamp(this.helix.scroll, 0, maxScroll);
    this.helix.targetScroll = this.helix.scroll;
    this.helix.yaw += (this.helix.targetYaw - this.helix.yaw) * 0.12;

    const topY = this.helixHeight * 0.5;
    const y = topY + 0.8 - this.helix.scroll;
    const dist = 12.6;
    this.camera.position.set(Math.sin(this.helix.yaw) * dist, y, Math.cos(this.helix.yaw) * dist);
    this.camera.lookAt(0, y - 0.7, 0);
    const pct = maxScroll <= 0 ? 0 : Math.round((this.helix.scroll / maxScroll) * 100);
    this.onZoom?.(`${clamp(pct, 0, 100)}%`);
  }

  updateArtworkTransforms() {
    const focus = this.hovered || (this.mode === 'atlas' ? this.pinned : null);
    const neighborSet = new Set(focus ? focus.neighbors : []);
    const size = this.itemSize;

    this.artworks.forEach((art, i) => {
      const mesh = art.mesh;
      const aspect = art.aspect || 1;
      const h = size;
      const w = size * aspect;
      mesh.scale.set(w, h, 1);

      if (this.mode === 'atlas') {
        mesh.position.copy(art.atlasPos);
      } else {
        mesh.position.copy(art.helixPos);
      }
      mesh.quaternion.copy(this.camera.quaternion);

      let opacity = 1;
      let boost = 1;
      if (this.mode === 'atlas' && focus) {
        if (art === focus) {
          boost = 1.12;
          opacity = 1;
        } else if (neighborSet.has(i)) {
          opacity = 0.95;
        } else {
          opacity = 0.18;
        }
      } else if (this.hovered === art) {
        boost = 1.08;
      }
      mesh.scale.multiplyScalar(boost);
      art.material.opacity += (opacity - art.material.opacity) * 0.18;
    });

    if (this.mode === 'atlas' && focus) {
      const positions = this.neighborLines.geometry.attributes.position.array;
      let p = 0;
      focus.neighbors.forEach((j) => {
        const other = this.artworks[j];
        positions[p++] = focus.atlasPos.x;
        positions[p++] = focus.atlasPos.y;
        positions[p++] = focus.atlasPos.z;
        positions[p++] = other.atlasPos.x;
        positions[p++] = other.atlasPos.y;
        positions[p++] = other.atlasPos.z;
      });
      this.neighborLines.geometry.attributes.position.needsUpdate = true;
      this.neighborLines.geometry.setDrawRange(0, focus.neighbors.length * 2);
      this.neighborLines.visible = true;
    } else if (this.neighborLines) {
      this.neighborLines.visible = false;
    }
  }

  render() {
    if (!this.ready || !this.mode) return;
    if (this.mode === 'atlas') this.updateAtlasCamera();
    else this.updateHelixCamera();
    this.updateArtworkTransforms();
    this.renderer.render(this.scene, this.camera);
  }
}

export async function createWebGLGallery(options) {
  const gallery = new WebGLGallery(options);
  if (!gallery.initRenderer()) return null;
  await gallery.loadArtworks(options.images);
  gallery.setMode(null);
  return gallery;
}

export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
