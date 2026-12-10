'use strict';

const get = (id) => document.getElementById(id);
const map = get('map');
const dialog = get('editor');
const storageKey = 'lintas-indonesia-v1';
const defaultHint = 'Klik dua kali pada peta untuk menambah titik.';
const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const kilometers = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 });
const world = { width: 1040, height: 460 };
const camera = { x: 520, y: 230, zoom: 1 };
let data = { points: [], links: [] };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved?.points) && Array.isArray(saved?.links)) data = saved;
} catch {
  get('hint').textContent = 'Penyimpanan lokal tidak tersedia.';
}
let source = null;
let activePoint = null;
let activeLink = null;
let pending = null;
let adding = false;
let searched = false;
let pointer = null;
let dragEnded = false;
let lastCursor = null;
let view;

const byName = (value) => data.points.find(({ name }) => name === value);
const point = (id) => data.points.find((entry) => entry.id === id);
const id = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random();
const hint = (text = defaultHint) => { get('hint').textContent = text; };
const element = (tag, attributes, value) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attributes).forEach(([key, val]) => node.setAttribute(key, val));
  if (value !== undefined) node.textContent = value;
  return node;
};

function updateView() {
  const { width, height } = map.getBoundingClientRect();
  const scale = Math.min(world.width / width, world.height / height) / camera.zoom;
  const w = width * scale;
  const h = height * scale;
  camera.x = Math.max(w / 2, Math.min(world.width - w / 2, camera.x));
  camera.y = Math.max(h / 2, Math.min(world.height - h / 2, camera.y));
  view = { x: camera.x - w / 2, y: camera.y - h / 2, w, h, width, height };
  map.setAttribute('viewBox', [view.x, view.y, w, h].join(' '));
  draw();
}

function coordinates(clientX, clientY) {
  const box = map.getBoundingClientRect();
  return {
    x: view.x + (clientX - box.left) * view.w / box.width,
    y: view.y + (clientY - box.top) * view.h / box.height,
  };
}

function zoom(factor, cursor) {
  const target = cursor ?? { x: camera.x, y: camera.y };
  const next = Math.min(12, Math.max(1, camera.zoom * factor));
  const ratio = camera.zoom / next;
  camera.x = target.x - (target.x - camera.x) * ratio;
  camera.y = target.y - (target.y - camera.y) * ratio;
  camera.zoom = next;
  updateView();
}

function draw() {
  const unit = view.w / view.width;
  get('pins').replaceChildren();
  get('links').replaceChildren();
  const groups = new Map();
  for (const link of data.links) {
    const endpoints = [link.from, link.to].sort();
    const key = endpoints.join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(link);
  }
  for (const links of groups.values()) {
    const [a, b] = [links[0].from, links[0].to].sort().map(point);
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    links.forEach((link, index) => {
      const offset = (index - (links.length - 1) / 2) * 16 * unit;
      const dx = -(b.y - a.y) * offset / length;
      const dy = (b.x - a.x) * offset / length;
      const group = element('g', {
        class: 'connection' + (activeLink === link.id ? ' selected' : ''),
        tabindex: 0, role: 'button', 'data-link': link.id,
        'aria-label': `${modes[link.mode].name} ${a.name} – ${b.name}, ${link.distance} km`,
      });
      const path = `M${a.x},${a.y} Q${(a.x + b.x) / 2 + dx * 2},${(a.y + b.y) / 2 + dy * 2} ${b.x},${b.y}`;
      group.append(
        element('path', { d: path, fill: 'none', stroke: modes[link.mode].color, 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', class: 'line' }),
        element('path', { d: path, fill: 'none', stroke: 'transparent', 'stroke-width': 14, 'vector-effect': 'non-scaling-stroke' }),
      );
      const label = element('g', { transform: `translate(${(a.x + b.x) / 2 + dx} ${(a.y + b.y) / 2 + dy}) scale(${unit})` });
      label.append(element('text', { y: 4, 'text-anchor': 'middle', 'font-size': 11 }, `${kilometers.format(link.distance)} km`));
      group.append(label);
      get('links').append(group);
    });
  }

  for (const entry of data.points) {
    const group = element('g', {
      class: 'marker', 'data-point': entry.id, 'data-source': source === entry.id,
      transform: `translate(${entry.x} ${entry.y}) scale(${unit})`,
    });
    const pin = element('g', { tabindex: 0, role: 'button', 'data-action': 'select', 'aria-label': entry.name });
    pin.append(
      element('path', { d: 'M0 0C-4 -6 -11 -12 -11 -20a11 11 0 0 1 22 0C11 -12 4 -6 0 0Z', class: 'pin', fill: '#c63735', stroke: '#fff', 'stroke-width': 1.5 }),
      element('circle', { cy: -20, r: 4, fill: '#fff' }),
      element('text', { x: 13, y: -14, 'font-size': 13 }, entry.name),
    );
    group.append(pin);
    if (entry.id === activePoint && !source) {
      for (const [action, label, x, width] of [['connect', 'Hubungkan', -50, 76], ['remove', 'Hapus', 31, 49]]) {
        const button = element('g', { class: 'action', tabindex: 0, role: 'button', 'data-action': action, 'aria-label': `${label} ${entry.name}` });
        button.append(
          element('rect', { x, y: 6, width, height: 25, rx: 5, fill: action === 'remove' ? '#a72d2a' : '#174b3e' }),
          element('text', { x: x + width / 2, y: 23, 'text-anchor': 'middle', 'font-size': 11 }, label),
        );
        group.append(button);
      }
    }
    get('pins').append(group);
  }
}

function refresh() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    hint('Perubahan hanya tersimpan hingga halaman ditutup.');
  }
  get('locations').replaceChildren(...data.points.map(({ name }) => new Option(name)));
  syncSearch();
  if (searched) showRoutes();
  draw();
}

function syncSearch() {
  const from = byName(get('from').value);
  const to = byName(get('to').value);
  get('find').disabled = !(from && to && from.id !== to.id);
}

function showRoutes() {
  const results = get('results');
  results.replaceChildren();
  if (get('find').disabled) return;
  const routes = findRoutes(data.links, byName(get('from').value).id, byName(get('to').value).id, get('sort').value);
  if (!routes.length) {
    results.textContent = 'Belum ada rute yang menghubungkan kedua titik.';
    return;
  }
  for (const route of routes) {
    const article = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = [get('from').value, ...route.steps.map(({ to }) => point(to).name)].join(' → ');
    article.append(title);
    for (const step of route.steps) {
      const row = document.createElement('p');
      row.textContent = `${point(step.from).name} → ${point(step.to).name} · ${modes[step.link.mode].name} · ${kilometers.format(step.link.distance)} km`;
      article.append(row);
    }
    const minutes = Math.max(1, Math.round(route.time * 60));
    const summary = document.createElement('b');
    summary.textContent = `${minutes >= 60 ? Math.floor(minutes / 60) + ' j ' : ''}${minutes % 60} m · ${money.format(route.cost)}`;
    article.append(summary);
    results.append(article);
  }
}

function editPoint(position) {
  adding = false;
  map.classList.remove('adding');
  pending = { position };
  get('editor-title').textContent = 'Tambah titik';
  get('point-fields').hidden = false;
  get('point-fields').disabled = false;
  get('link-fields').hidden = true;
  get('link-fields').disabled = true;
  get('name').value = '';
  get('name').setCustomValidity('');
  get('name').required = true;
  dialog.showModal();
  get('name').focus();
}

function editLink(target) {
  const used = data.links.filter(({ from, to }) =>
    (from === source && to === target) || (from === target && to === source));
  const available = Object.keys(modes).filter((mode) => !used.some((link) => link.mode === mode));
  if (!available.length) {
    hint('Semua moda sudah menghubungkan kedua titik ini.');
    return;
  }
  pending = { from: source, to: target };
  get('editor-title').textContent = `${point(source).name} → ${point(target).name}`;
  get('point-fields').hidden = true;
  get('point-fields').disabled = true;
  get('link-fields').hidden = false;
  get('link-fields').disabled = false;
  get('mode').replaceChildren(...available.map((mode) => new Option(modes[mode].name, mode)));
  get('distance').value = '';
  get('distance').required = true;
  dialog.showModal();
  get('mode').focus();
}

function activate(target) {
  const marker = target.closest('[data-point]');
  const connection = target.closest('[data-link]');
  if (marker) {
    const targetId = marker.dataset.point;
    const action = target.closest('[data-action]')?.dataset.action;
    if (action === 'remove') {
      data.points = data.points.filter(({ id }) => id !== targetId);
      data.links = data.links.filter(({ from, to }) => from !== targetId && to !== targetId);
      activePoint = null;
      refresh();
    } else if (action === 'connect') {
      source = targetId;
      hint('Pilih titik tujuan. Tekan Esc untuk batal.');
      draw();
    } else if (source && source !== targetId) {
      editLink(targetId);
    } else if (!source) {
      activePoint = targetId;
      activeLink = null;
      draw();
      get('pins').querySelector('[data-point="' + targetId + '"] [data-action="select"]').focus();
    }
    return true;
  }
  if (connection) {
    activeLink = connection.dataset.link;
    activePoint = null;
    hint('Tekan Delete atau Backspace untuk menghapus jalur.');
    draw();
    get('links').querySelector('[data-link="' + activeLink + '"]').focus();
    return true;
  }
  return false;
}

get('editor-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (pending.position) {
    const name = get('name').value.trim();
    if (!name || byName(name)) {
      get('name').setCustomValidity(name ? 'Nama titik sudah dipakai.' : 'Masukkan nama titik.');
      get('name').reportValidity();
      return;
    }
    activePoint = id();
    data.points.push({ id: activePoint, name, ...pending.position });
  } else {
    data.links.push({ id: id(), ...pending, mode: get('mode').value, distance: get('distance').valueAsNumber });
    source = null;
  }
  dialog.close();
  hint();
  refresh();
});
get('name').addEventListener('input', () => get('name').setCustomValidity(''));
get('cancel').addEventListener('click', () => dialog.close());

map.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || event.target.closest('[data-point], [data-link]')) return;
  dragEnded = false;
  if (!adding) pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
});
map.addEventListener('pointermove', (event) => {
  lastCursor = { x: event.clientX, y: event.clientY };
  if (!pointer || event.pointerId !== pointer.id) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!pointer.moved && Math.hypot(dx, dy) < 4) return;
  if (!pointer.moved) map.setPointerCapture(event.pointerId);
  pointer.moved = true;
  map.classList.add('dragging');
  camera.x -= dx * view.w / view.width;
  camera.y -= dy * view.h / view.height;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  updateView();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  map.addEventListener(type, (event) => {
    if (pointer?.id !== event.pointerId) return;
    dragEnded = pointer.moved;
    pointer = null;
    map.classList.remove('dragging');
  });
}
map.addEventListener('pointerleave', () => { if (!pointer?.moved) pointer = null; lastCursor = null; });
map.addEventListener('click', (event) => {
  if (dragEnded) { dragEnded = false; return; }
  if (adding) editPoint(coordinates(event.clientX, event.clientY));
  else if (!activate(event.target)) {
    activePoint = null;
    activeLink = null;
    if (!source) hint();
    draw();
  }
});
map.addEventListener('dblclick', (event) => {
  if (!dialog.open && !event.target.closest('[data-point], [data-link]')) editPoint(coordinates(event.clientX, event.clientY));
});
map.addEventListener('wheel', (event) => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, coordinates(event.clientX, event.clientY));
}, { passive: false });
document.addEventListener('keydown', (event) => {
  if (dialog.open || event.target.closest('input, select, textarea')) return;
  if (event.ctrlKey && ['+', '=', '-'].includes(event.key)) {
    event.preventDefault();
    zoom(event.key === '-' ? 1 / 1.2 : 1.2, lastCursor && coordinates(lastCursor.x, lastCursor.y));
  } else if (['Enter', ' '].includes(event.key) && map.contains(event.target) && event.target !== map) {
    event.preventDefault();
    activate(event.target);
  } else if (['Delete', 'Backspace'].includes(event.key) && activeLink) {
    event.preventDefault();
    data.links = data.links.filter(({ id }) => id !== activeLink);
    activeLink = null;
    hint();
    refresh();
    map.focus();
  } else if (event.key === 'Escape') {
    source = null;
    adding = false;
    map.classList.remove('adding');
    hint();
    draw();
  }
});
get('add').addEventListener('click', () => {
  adding = !adding;
  map.classList.toggle('adding', adding);
  hint(adding ? 'Klik lokasi pada peta untuk menambah titik.' : defaultHint);
});
get('zoom-in').addEventListener('click', () => zoom(1.2));
get('zoom-out').addEventListener('click', () => zoom(1 / 1.2));
get('reset').addEventListener('click', () => { Object.assign(camera, { x: 520, y: 230, zoom: 1 }); updateView(); });
for (const input of ['from', 'to']) {
  get(input).addEventListener('input', () => {
    syncSearch();
    if (searched) showRoutes();
  });
}
get('sort').addEventListener('change', () => { if (searched) showRoutes(); });
get('search').addEventListener('submit', (event) => {
  event.preventDefault();
  if (get('find').disabled) return;
  searched = true;
  showRoutes();
});
new ResizeObserver(updateView).observe(map);
updateView();
refresh();
