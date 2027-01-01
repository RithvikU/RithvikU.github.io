const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 1001px)');
const hovers = matchMedia('(hover: hover)').matches;
const root = document.documentElement;
const home = document.body.dataset.home || '';   // set on project pages, so links lead back to index.html

/* ---------- Menus ---------- */
const menuButton = $('.menu-button');
const menu = $('#menu');
const setMenu = open => {
    menu.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', open);
};
const drops = $$('.has-more');
const setDrop = (drop, open) => {
    drop.classList.toggle('open', open);
    $('button', drop).setAttribute('aria-expanded', open);
};
menuButton.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
drops.forEach(drop => {
    drop.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') setDrop(drop, true); });
    drop.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') setDrop(drop, false); });
    $('button', drop).addEventListener('click', event => {
        if (event.detail === 0 || !hovers) setDrop(drop, !drop.classList.contains('open'));
    });
    drop.addEventListener('focusout', event => { if (!drop.contains(event.relatedTarget)) setDrop(drop, false); });
});
menu.addEventListener('click', event => {
    if (event.target.closest('a')) { setMenu(false); drops.forEach(drop => setDrop(drop, false)); }
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { setMenu(false); drops.forEach(drop => setDrop(drop, false)); }
});

/* ---------- Animation loop: draws only what is on screen ---------- */
const parts = [];
let paused = calm;
let clock = 0;
let gust = 0;                                   // rises with scroll speed
const soft = { x: 0, y: 0.28 };                 // a slow circular drift that turns the 3D objects
const watcher = new IntersectionObserver(entries => entries.forEach(entry => {
    parts.filter(part => part.el === entry.target).forEach(part => { part.visible = entry.isIntersecting; });
}), { rootMargin: '60px' });
const animate = (el, draw) => { parts.push({ el, draw, visible: false }); watcher.observe(el); };
let last = performance.now();
const frame = now => {
    const real = Math.min((now - last) / 1000, 0.05);
    last = now;
    const step = paused ? 0 : real;
    clock += step;
    gust *= Math.exp(-real * 1.4);
    soft.x = Math.sin(clock * 0.34) * 0.34;
    soft.y = Math.cos(clock * 0.27) * 0.28;
    parts.forEach(part => { if (part.visible) part.draw(step, real); });
    requestAnimationFrame(frame);
};
const motion = $('.motion');
const labelMotion = () => { root.classList.toggle('still', paused); motion.textContent = paused ? 'Play motion' : 'Pause motion'; };
motion.addEventListener('click', () => { paused = !paused; labelMotion(); });
labelMotion();

const ratio = () => Math.min(devicePixelRatio || 1, 1.6);
/* Sizes a canvas for the screen and returns its drawing context and size */
const fit = canvas => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const r = ratio();
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
        canvas.width = Math.round(w * r);
        canvas.height = Math.round(h * r);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const smooth = t => t * t * (3 - 2 * t);
const css = (color, alpha = 1) => `rgb(${color.map(Math.round).join(' ')} / ${alpha})`;

/* ---------- Landscapes: hills and turbines, used for the wind project and the ending ---------- */
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const layers = [
    { count: 32, base: 0.62, wave: 0.045, size: 0.085 },
    { count: 24, base: 0.69, wave: 0.05, size: 0.15 },
    { count: 14, base: 0.77, wave: 0.05, size: 0.25 },
    { count: 6, base: 0.89, wave: 0.045, size: 0.42 },
];
const makeTurbines = () => {
    const random = seeded(77);
    const list = layers.flatMap((layer, depth) => Array.from({ length: layer.count }, (_, i) => ({
        depth,
        x: (i + 0.2 + random() * 0.6) / layer.count,
        size: layer.size * (0.86 + random() * 0.28),
        phase: random() * 6.28,
        pace: 0.8 + random() * 0.5,
        order: random() + (depth === 3 ? 0.25 : 0),
        grown: 0,
    })));
    list.sort((a, b) => a.order - b.order).forEach((turbine, rank) => { turbine.rank = rank; });
    return list.sort((a, b) => a.depth - b.depth);
};
const ground = (depth, x, w, h) => {
    const layer = layers[depth];
    const t = (x / w) * (w > 900 ? 1 : 0.55) * 6.28 + depth * 1.9;
    return h * (layer.base + layer.wave * (Math.sin(t * 1.1) * 0.6 + Math.sin(t * 2.3 + 1.2) * 0.3 + Math.sin(t * 4.7) * 0.1));
};
const night = { top: rgb('#0c1830'), low: rgb('#2b4468'), sun: rgb('#8fa9d0'), hill: rgb('#05070c') };
const dawn = { top: rgb('#2c2550'), low: rgb('#f2935a'), sun: rgb('#ffe0a8'), hill: rgb('#05070c') };
const stars = Array.from({ length: 130 }, (_, i) => { const r = seeded(i * 97 + 13); r(); return [r(), r() * 0.55, 0.4 + r() * 1.1, r() * 6.28]; });

const drawLandscape = (canvas, turbines, light, step) => {
    const { ctx, w, h } = fit(canvas);
    const top = mix(night.top, dawn.top, light);
    const low = mix(night.low, dawn.low, light);
    const sun = mix(night.sun, dawn.sun, light);
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, css(top, 0.2));
    sky.addColorStop(0.55, css(mix(top, low, 0.42), 0.85));
    sky.addColorStop(1, css(low));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const [x, y, size, phase] of stars) {
        const shine = (1 - light) * (0.55 + 0.45 * Math.sin(clock * 1.6 + phase));
        if (shine < 0.02) continue;
        ctx.fillStyle = `rgb(225 235 255 / ${shine})`;
        ctx.beginPath();
        ctx.arc(x * w, y * h, size, 0, 6.28);
        ctx.fill();
    }

    const sunX = w * 0.62;
    const sunY = h * (0.76 - light * 0.2);
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(w, h) * 0.55);
    glow.addColorStop(0, css(sun, 0.85 * light + 0.12));
    glow.addColorStop(0.12, css(mix(sun, low, 0.4), 0.5 * light + 0.08));
    glow.addColorStop(1, css(low, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(mix(sun, [255, 255, 255], 0.35), 0.2 + 0.8 * light);
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(w, h) * 0.062, 0, 6.28);
    ctx.fill();

    const scale = Math.min(h, w * 1.1);
    layers.forEach((layer, depth) => {
        const tone = mix(mix(low, top, 0.35), dawn.hill, 0.28 + depth * 0.24);
        // turbines stand behind the crest of their own hill
        turbines.forEach(turbine => {
            if (turbine.depth !== depth || turbine.grown < 0.01) return;
            const x = turbine.x * w;
            const foot = ground(depth, x, w, h) + 4;
            const tall = turbine.size * scale * turbine.grown;
            const hub = foot - tall;
            const thick = Math.max(tall * 0.026, 0.8);
            const shade = mix(mix(low, [250, 250, 255], 0.55), [246, 248, 252], depth / 3);
            const side = ctx.createLinearGradient(x - thick, 0, x + thick, 0);
            const litRight = sunX > x;
            side.addColorStop(litRight ? 1 : 0, css(mix(shade, sun, 0.5)));
            side.addColorStop(litRight ? 0 : 1, css(mix(shade, top, 0.55)));
            ctx.fillStyle = side;
            ctx.beginPath();
            ctx.moveTo(x - thick, foot);
            ctx.lineTo(x - thick * 0.45, hub);
            ctx.lineTo(x + thick * 0.45, hub);
            ctx.lineTo(x + thick, foot);
            ctx.fill();
            turbine.phase += step * turbine.pace * (1.1 + gust * 3) * (1.5 - depth * 0.22);
            const reach = tall * 0.62;
            for (let blade = 0; blade < 3; blade++) {
                const a = turbine.phase + (blade * 6.2832) / 3;
                const c = Math.cos(a);
                const s = Math.sin(a);
                const at = (along, across) => [x + c * along * reach - s * across * reach, hub + s * along * reach + c * across * reach];
                ctx.fillStyle = css(mix(shade, s * (litRight ? 1 : -1) > 0 ? top : sun, 0.32));
                ctx.beginPath();
                ctx.moveTo(...at(0, -0.018));
                ctx.quadraticCurveTo(...at(0.24, -0.066), ...at(1, 0));
                ctx.quadraticCurveTo(...at(0.4, 0.026), ...at(0, 0.02));
                ctx.fill();
            }
            ctx.fillStyle = css(shade);
            ctx.beginPath();
            ctx.arc(x, hub, thick * 0.95, 0, 6.28);
            ctx.fill();
        });
        const hill = ctx.createLinearGradient(0, h * (layer.base - layer.wave), 0, h * (layer.base + 0.2));
        hill.addColorStop(0, css(mix(tone, sun, 0.1 * light * (1 - depth / 4))));
        hill.addColorStop(1, css(mix(tone, dawn.hill, 0.55)));
        ctx.fillStyle = depth === 3 ? css(dawn.hill) : hill;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, ground(depth, x, w, h));
        ctx.lineTo(w, h);
        ctx.fill();
        // low mist between the hills
        if (depth < 3) {
            const y = h * (layer.base + layer.wave);
            const mist = ctx.createLinearGradient(0, y - h * 0.03, 0, y + h * 0.11);
            mist.addColorStop(0, css(low, 0));
            mist.addColorStop(1, css(mix(low, sun, 0.2), 0.2 + 0.1 * light));
            ctx.fillStyle = mist;
            ctx.fillRect(0, y - h * 0.03, w, h * 0.14);
        }
    });
};


/* ---------- Interactive wind scene (wind project page) ---------- */
const reel = $('.reel');
const reelFrame = $('.reel-frame');
const startWind = () => {
    const reelCanvas = $('[data-landscape]');
    const year = $('#year');
    const totals = year.dataset.totals.split(',').map(Number);
    const yearLabel = $('.count-year');
    const numberLabel = $('.count-number');
    const field = makeTurbines();
    let shownYear = calm ? 2025 : 1981;
    let tour = !calm;
    let light = calm ? 0.62 : 0;
    const showYear = value => {
        shownYear = value;
        const whole = Math.round(value);
        if (+yearLabel.value !== whole) {
            yearLabel.value = whole;
            numberLabel.textContent = totals[whole - 1981].toLocaleString('en-US');
        }
        if (+year.value !== whole) year.value = whole;
        year.style.setProperty('--fill', `${((value - 1981) / 44) * 100}%`);
    };
    showYear(shownYear);
    year.addEventListener('input', () => { tour = false; showYear(+year.value); });
    animate(reel, (step, real) => {
        if (tour && paused) { tour = false; showYear(2025); }
        if (tour && reel.getBoundingClientRect().top < innerHeight * 0.4) {
            showYear(Math.min(shownYear + real * 7.5, 2025));
            if (shownYear >= 2025) tour = false;
        }
        const wanted = Math.round(totals[Math.round(shownYear) - 1981] / 1000);
        field.forEach(turbine => {
            const goal = turbine.rank < wanted ? 1 : 0;
            turbine.grown = paused ? goal : turbine.grown + (goal - turbine.grown) * Math.min(1, real * 4.5);
        });
        const goalLight = ((shownYear - 1981) / 44) * 0.62;
        light = paused ? goalLight : light + (goalLight - light) * Math.min(1, real * 3);
        drawLandscape(reelCanvas, field, light, step);
    });
};
if (reel) startWind();

/* ---------- U.S. map: every county with a wind turbine, from the project's data ---------- */
$$('[data-map]').forEach(map => {
    const cells = atob(map.dataset.land);
    const counties = JSON.parse($('#county-data').textContent);
    const tip = $('.map-tip', map.parentElement);
    const states = {};
    counties.forEach(county => { const state = county[3].slice(-2); states[state] = (states[state] || 0) + county[2]; });
    let shown = calm ? 1 : 0;
    let mouse = null;
    map.addEventListener('pointermove', event => { const box = map.getBoundingClientRect(); mouse = [event.clientX - box.left, event.clientY - box.top]; });
    map.addEventListener('pointerleave', () => { mouse = null; });
    animate(map, (step, real) => {
        const { ctx, w, h } = fit(map);
        const scale = Math.min(w / 975, h / 610) * 0.96;
        const left = (w - 975 * scale) / 2;
        const top = (h - 610 * scale) / 2;
        shown = Math.min(1, shown + (paused ? 1 : real * 0.55));
        const near = (x, y) => (mouse ? Math.exp(-((x - mouse[0]) ** 2 + (y - mouse[1]) ** 2) / 5200) : 0);
        for (let row = 0; row < 81; row++) {
            for (let column = 0; column < 130; column++) {
                const cell = row * 130 + column;
                if (!(cells.charCodeAt(cell >> 3) & (1 << (cell & 7)))) continue;
                const x = left + (column + 0.5 + (row % 2) / 2) * 7.5 * scale;
                const y = top + (row + 0.5) * 7.5 * scale;
                const lit = near(x, y);
                ctx.fillStyle = `rgb(176 200 240 / ${0.2 + lit * 0.6})`;
                const size = scale * (1.35 + lit * 1.5);
                ctx.fillRect(x - size, y - size, size * 2, size * 2);
            }
        }
        let best = null;
        let bestGap = 20;
        ctx.globalCompositeOperation = 'lighter';
        counties.forEach(([cx, cy, count, name], i) => {
            const grow = smooth(clamp(shown * 2.2 - (cx / 975) * 1.2, 0, 1));
            if (!grow) return;
            const x = left + cx * scale;
            const y = top + cy * scale;
            const size = Math.sqrt(count) * 0.42 * scale * grow * (1 + 0.05 * Math.sin(clock * 1.6 + i));
            const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 2.6 + 2);
            glow.addColorStop(0, `rgb(255 190 110 / ${0.85 * grow})`);
            glow.addColorStop(0.3, `rgb(255 150 60 / ${0.42 * grow})`);
            glow.addColorStop(1, 'rgb(255 130 40 / 0)');
            ctx.fillStyle = glow;
            ctx.fillRect(x - size * 3 - 2, y - size * 3 - 2, size * 6 + 4, size * 6 + 4);
            if (mouse) {
                const gap = Math.hypot(x - mouse[0], y - mouse[1]) - size * 0.6;
                if (gap < bestGap) { bestGap = gap; best = [x, y, size, name, count]; }
            }
        });
        ctx.globalCompositeOperation = 'source-over';
        if (!tip) return;
        tip.style.opacity = best ? 1 : 0;
        if (!best) return;
        const [x, y, size, name, count] = best;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, size + 6, 0, 6.28);
        ctx.stroke();
        $('strong', tip).textContent = name;
        $('span', tip).textContent = `${count.toLocaleString('en-US')} turbine${count === 1 ? '' : 's'}`;
        tip.style.transform = `translate(${clamp(x - tip.offsetWidth / 2, 0, w - tip.offsetWidth)}px, ${Math.max(0, y - size - tip.offsetHeight - 16)}px)`;
    });
});

/* ---------- Globe ---------- */
const globe = $('[data-globe]');
const hello = $('.hello');
const startGlobe = () => {
    const point = (lat, lon) => {
    const a = (lat * Math.PI) / 180;
    const o = (lon * Math.PI) / 180;
    return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)];
};
const bits = atob(globe.dataset.land);
const land = [];
for (let row = 0; row < 90; row++) {
    const lat = 89 - row * 2;
    const across = Math.max(1, Math.round(180 * Math.cos((lat * Math.PI) / 180)));
    for (let i = 0; i < across; i++) {
        const cell = row * 180 + Math.floor(((i + 0.5) / across) * 180);
        if (bits.charCodeAt(cell >> 3) & (1 << (cell & 7))) land.push(point(lat, ((i + 0.5) / across) * 360 - 180));
    }
}

    const places = [
        ['Hello!', 'en', 33.4, -112], ['¡Hola!', 'es', 19.4, -99.1], ['Olá!', 'pt', -23.5, -46.6],
        ['Bonjour !', 'fr', 48.9, 2.4], ['مرحبا', 'ar', 30, 31.2], ['Habari!', 'sw', -1.3, 36.8],
        ['नमस्ते!', 'hi', 28.6, 77.2], ['Halo!', 'id', -6.2, 106.8], ['你好！', 'zh', 31.2, 121.5],
        ['こんにちは！', 'ja', 35.7, 139.7],
    ].map(([word, lang, lat, lon]) => ({ word, lang, lat, lon, at: point(lat, lon) }));
    let spin = 0;                                   // longitude and latitude facing the viewer
    let lean = 18;
    let spinSpeed = 0;
    let target = null;
    let chosen = 0;
    let since = 0;
    let held = false;
    const choose = index => {
        chosen = index;
        since = 0;
        target = { lon: places[index].lon + (places[index].lon < 0 ? 18 : -18), lat: 14 + places[index].lat * 0.4 };
        hello.textContent = places[index].word;
        hello.lang = places[index].lang;
    };
    choose(0);
    spin = -target.lon;
    globe.addEventListener('pointerdown', event => { held = true; target = null; globe.setPointerCapture(event.pointerId); });
    globe.addEventListener('pointermove', event => {
        if (!held) return;
        spinSpeed = event.movementX * 0.32;
        spin += spinSpeed;
        lean = clamp(lean + event.movementY * 0.2, -50, 60);
    });
    ['pointerup', 'pointercancel'].forEach(name => globe.addEventListener(name, () => { held = false; since = 0; }));
    animate(globe, (step, real) => {
            since += held ? 0 : step;
        if (since > 3.6) choose((chosen + 1) % places.length);
        if (target) {
            const gap = ((((-target.lon - spin) % 360) + 540) % 360) - 180;
            spin += gap * Math.min(1, step * 2.6);
            lean += (target.lat - lean) * Math.min(1, step * 2.6);
        } else if (!held) {
            spinSpeed *= Math.exp(-real * 1.6);
            spin += spinSpeed;
        }
        const { ctx, w, h } = fit(globe);
    const R = Math.min(w, h) * 0.43;
    const cx = w / 2;
    const cy = h / 2;
    const sa = Math.sin((spin * Math.PI) / 180);
    const ca = Math.cos((spin * Math.PI) / 180);
    const sl = Math.sin((lean * Math.PI) / 180);
    const cl = Math.cos((lean * Math.PI) / 180);
    const see = ([x, y, z], up = 1) => {
        const x1 = x * ca + z * sa;
        const z1 = -x * sa + z * ca;
        return [cx + x1 * R * up, cy - (y * cl - z1 * sl) * R * up, y * sl + z1 * cl];
    };

    const halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.16);
    halo.addColorStop(0, 'rgb(150 185 240 / 0.30)');
    halo.addColorStop(1, 'rgb(150 185 240 / 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    const ball = ctx.createRadialGradient(cx + R * 0.45, cy - R * 0.5, R * 0.05, cx, cy, R);
    ball.addColorStop(0, '#5a6f9c');
    ball.addColorStop(0.45, '#24345a');
    ball.addColorStop(1, '#0b1226');
    ctx.fillStyle = ball;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 6.28);
    ctx.fill();

    const dot = R / 150;
    for (const spot of land) {
        const [x, y, z] = see(spot);
        if (z < 0.02) continue;
        const shine = clamp(0.35 + ((x - cx) - (y - cy)) / (R * 2.6), 0.12, 1);
        ctx.fillStyle = `rgb(214 228 252 / ${(shine * (0.35 + z * 0.65)).toFixed(2)})`;
        const size = dot * (0.5 + z * 0.75);
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }

    // conversations travel between the chosen speaker and everyone else
    const from = places[chosen].at;
    places.forEach((place, index) => {
        if (index !== chosen) {
            const cosine = clamp(from[0] * place.at[0] + from[1] * place.at[1] + from[2] * place.at[2], -1, 1);
            const angle = Math.acos(cosine);
            const pulse = (clock * 0.35 + index * 0.37) % 1;
            let before = null;
            for (let i = 0; i <= 40; i++) {
                const t = i / 40;
                const a = Math.sin((1 - t) * angle) / Math.sin(angle);
                const b = Math.sin(t * angle) / Math.sin(angle);
                const spot = see(from.map((value, k) => value * a + place.at[k] * b), 1 + Math.sin(t * Math.PI) * Math.min(angle * 0.16, 0.15));
                if (before && (spot[2] > 0 || Math.hypot(spot[0] - cx, spot[1] - cy) > R)) {
                    const close = Math.max(0, 1 - Math.abs(t - pulse) * 7);
                    ctx.strokeStyle = `rgb(255 181 102 / ${(0.3 + close * 0.7).toFixed(2)})`;
                    ctx.lineWidth = 1 + close * 1.8;
                    ctx.beginPath();
                    ctx.moveTo(before[0], before[1]);
                    ctx.lineTo(spot[0], spot[1]);
                    ctx.stroke();
                }
                before = spot;
            }
        }
        const [x, y, z] = see(place.at);
        if (z > 0) {
            ctx.fillStyle = '#ffb566';
            ctx.beginPath();
            ctx.arc(x, y, index === chosen ? 7 : 4, 0, 6.28);
            ctx.fill();
        }
    });
    ctx.font = `500 ${clamp(R / 11, 13, 20)}px Figtree, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#141f3d';
    ctx.fillStyle = '#fff';
    places.forEach((place, index) => {
        const [x, y, z] = see(place.at);
        if (index === chosen || z < 0.25) return;
        ctx.globalAlpha = clamp((z - 0.25) * 2.4, 0, 1);
        ctx.strokeText(place.word, x + 10, y);
        ctx.fillText(place.word, x + 10, y);
    });
    ctx.globalAlpha = 1;
    const [x, y, z] = see(from);
    hello.style.opacity = z > 0.12 ? 1 : 0;
    hello.style.transform = `translate(${clamp(x + 6, 0, Math.max(0, w - hello.offsetWidth - 20)).toFixed(1)}px, ${clamp(y - hello.offsetHeight - 10, 0, h).toFixed(1)}px)`;
});
};
if (globe) startGlobe();

/* ---------- 3D objects ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
/* One turbine blade: round at the root, wide and twisted, then tapering to a thin tip */
const bladeGeometry = (length = 6.4) => {
    const along = 72;
    const around = 36;
    const points = [];
    const faces = [];
    for (let i = 0; i <= along; i++) {
        const t = i / along;
        const swell = smooth(clamp((t - 0.03) / 0.2, 0, 1));
        const chord = lerp(0.36, 1.22, swell) * lerp(1, 0.1, Math.pow(clamp((t - 0.2) / 0.8, 0, 1), 0.86));
        const thick = lerp(1, 0.17, swell);
        const twist = 1.05 * Math.pow(1 - t, 2.2);
        const end = Math.sqrt(1 - Math.pow(clamp((t - 0.97) / 0.03, 0, 1), 2)) || 0.001;
        for (let j = 0; j <= around; j++) {
            const a = (j / around) * Math.PI * 2;
            const x = (Math.cos(a) * 0.5 - 0.17 * swell) * chord * end;
            const y = Math.sin(a) * 0.5 * thick * chord * (1 - 0.42 * swell * Math.cos(a + Math.PI)) * end;
            points.push(x * Math.cos(twist) - y * Math.sin(twist) - 0.22 * t * t, 0.3 + t * length, x * Math.sin(twist) + y * Math.cos(twist) + 0.7 * t * t);
            if (i < along && j < around) {
                const k = i * (around + 1) + j;
                faces.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
            }
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
};

const start3D = () => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);

    /* A dark studio with a few strip lights, so the metal has something to reflect */
    const studio = new THREE.Scene();
    const strip = (color, power, position, size) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
        lamp.position.set(...position);
        studio.add(lamp);
    };
    strip('#c9d8f2', 9, [-6, 7, 3], [1, 6, 5]);
    strip('#8fa8d6', 4, [7, 3, -3], [1, 9, 3]);
    strip('#ffffff', 7, [0, 9, -5], [9, 0.5, 2]);
    strip('#ffb566', 3.5, [6, -5, 5], [4, 0.6, 3]);
    strip('#1b2436', 1, [0, 0, -12], [40, 30, 1]);
    strip('#141a26', 1, [0, -10, 0], [40, 1, 40]);
    const shine = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.035).texture;

    const metal = (color, roughness = 0.34) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMap: shine, side: THREE.DoubleSide });
    const steel = metal('#8793a8');
    const graphite = metal('#4b5568', 0.42);
    const copper = metal('#ffae5c', 0.28);

    /* Every 3D view shares this one renderer and is copied onto its own canvas */
    const view = (canvas, distance, build, when = () => true) => {
        if (!canvas) return;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
        camera.position.z = distance;
        const update = build(scene, camera);
        const ctx = canvas.getContext('2d');
        animate(canvas, step => {
            if (!when()) return;
            const r = ratio();
            const w = Math.round(canvas.clientWidth * r);
            const h = Math.round(canvas.clientHeight * r);
            if (!w || !h) return;
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
            const size = renderer.getSize(new THREE.Vector2());
            if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            update(step, camera);
            renderer.render(scene, camera);
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(renderer.domElement, 0, 0);
        });
    };

    const blade = bladeGeometry();
    const makeRotor = material => {
        const rotor = new THREE.Group();
        for (let i = 0; i < 3; i++) {
            const mesh = new THREE.Mesh(blade, material);
            mesh.rotation.z = (i * Math.PI * 2) / 3;
            rotor.add(mesh);
        }
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32), material);
        nose.scale.z = 1.5;
        rotor.add(nose);
        return rotor;
    };

    /* The site's sculpture: a row of thin metal plates that twists like a wave.
       Copper pulses run through it like signals, and a ripple drifts along it. */
    const makeWave = ({ count = 92, length = 17, height = 3.5, twist = 3.6, color = '#77859e', bend = 1.25 }) => {
        const plate = new THREE.BoxGeometry(0.055, height, 0.9, 1, 14, 6);
        const spots = plate.attributes.position;
        for (let i = 0; i < spots.count; i++) {              // round the ends so the light slides along them
            const y = spots.getY(i) / (height / 2);
            spots.setZ(i, spots.getZ(i) * Math.sqrt(Math.max(1 - Math.pow(Math.abs(y), 5), 0.02)));
        }
        plate.computeVertexNormals();
        const wave = new THREE.InstancedMesh(plate, metal('#ffffff', 0.27), count);
        const place = new THREE.Object3D();
        const cool = new THREE.Color(color);
        const hot = new THREE.Color('#ff9a3d');
        const tint = new THREE.Color();
        wave.frustumCulled = false;
        wave.move = (time, focus = 0, lift = 0) => {
            for (let i = 0; i < count; i++) {
                const t = i / (count - 1);
                const near = Math.exp(-Math.pow((t - focus) * 6, 2));
                const angle = t * twist + Math.sin(time * 0.32 + t * 4.2) * 0.42 + near * lift;
                place.position.set((t - 0.5) * length, Math.sin(t * Math.PI * 2 * 0.8 + time * 0.25) * bend, Math.cos(t * 5 + time * 0.2) * 0.8 + near * 0.9);
                place.rotation.set(angle, 0.5 + Math.sin(t * 3 + time * 0.18) * 0.22, 0);
                place.scale.set(1, 0.72 + 0.34 * Math.sin(t * Math.PI) + near * 0.16, 1);
                place.updateMatrix();
                wave.setMatrixAt(i, place.matrix);
                const pulse = Math.max(...[0, 0.5].map(shift => Math.exp(-Math.pow((((time * 0.055 + shift) % 1) * 1.3 - 0.15 - t) * 26, 2))));
                wave.setColorAt(i, tint.copy(cool).lerp(hot, pulse));
            }
            wave.instanceMatrix.needsUpdate = true;
            wave.instanceColor.needsUpdate = true;
        };
        return wave;
    };

    /* Home */
    view($('[data-hero]'), 10.5, scene => {
        scene.fog = new THREE.Fog('#0a0c11', 9, 19);
        const wave = makeWave({});
        const holder = new THREE.Group();
        holder.add(wave);
        scene.add(holder);
        const lamp = new THREE.PointLight('#dbe8ff', 110, 24);
        const warm = new THREE.PointLight('#ff9d47', 40, 16);
        warm.position.set(6, -4, 3);
        scene.add(lamp, warm);
        return () => {
            const phone = innerWidth < 700;
            holder.position.set(phone ? 1 : 2.4, phone ? 1.7 : 1.15, 0);
            holder.rotation.set(0.12 + soft.y * 0.2, -0.42 + soft.x * 0.3, 0.3);
            wave.move(clock * 1.7, 0.5 + Math.sin(clock * 0.3) * 0.45, 0.6);
            lamp.position.set(2 + soft.x * 15, 2.5 - soft.y * 9, 5.5);
        };
    });

    /* Wind project page: a whole turbine at dusk */
    view($('[data-turbine]'), 21, scene => {
        const rotor = makeRotor(metal('#e8edf6', 0.4));
        rotor.position.set(0, 0, 0.9);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 2.6, 40), steel);
        body.rotation.x = Math.PI / 2;
        body.position.z = -0.5;
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.56, 16, 48), metal('#d5dce9', 0.5));
        tower.position.set(0, -8.1, -0.7);
        const all = new THREE.Group();
        all.add(rotor, body, tower);
        all.position.set(1.4, 1.1, 0);
        scene.add(all);
        const sun = new THREE.DirectionalLight('#ffa860', 4.5);
        sun.position.set(-5, -1, 3);
        scene.add(sun);
        return step => {
            rotor.rotation.z -= step * (0.5 + gust * 0.9);
            all.rotation.set(0.05, -0.5 + soft.x * 0.7, 0);
        };
    });

    /* Skills: one object for each panel */
    const block = (outline, depth, material) => {
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 5, curveSegments: 40 }), material);
        mesh.geometry.center();
        return mesh;
    };
    const outline = list => { const shape = new THREE.Shape(); list.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); return shape; };
    const objects = {
        code: group => {
            const angle = [[0, 0], [1.1, 1.25], [1.55, 0.86], [0.8, 0], [1.55, -0.86], [1.1, -1.25]];
            const left = block(outline(angle), 0.5, steel);
            const right = block(outline(angle), 0.5, steel);
            const slash = block(outline([[-0.62, -1.55], [-0.1, -1.55], [0.62, 1.55], [0.1, 1.55]]), 0.5, copper);
            left.position.x = -1.85;
            right.position.x = 1.85;
            right.rotation.z = Math.PI;
            group.add(left, right, slash);
            return t => { slash.position.z = Math.sin(t * 1.1) * 0.35; left.position.z = Math.sin(t * 1.1 + 2) * 0.22; right.position.z = Math.sin(t * 1.1 + 4) * 0.22; };
        },
        ai: group => {
            const core = new THREE.Mesh(new THREE.SphereGeometry(0.72, 64, 48), copper);
            group.add(core);
            const nodes = Array.from({ length: 12 }, (_, i) => {
                const y = 1 - (i + 0.5) / 6;
                const a = i * 2.39996;
                return new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)).multiplyScalar(1.95);
            });
            const rod = (from, to, width) => {
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(width, width, from.distanceTo(to), 12), graphite);
                mesh.position.copy(from).add(to).multiplyScalar(0.5);
                mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
                group.add(mesh);
            };
            nodes.forEach((node, i) => {
                const ball = new THREE.Mesh(new THREE.SphereGeometry(i % 3 ? 0.24 : 0.34, 40, 28), steel);
                ball.position.copy(node);
                group.add(ball);
                rod(new THREE.Vector3(), node, 0.035);
                nodes.slice(i + 1).forEach(other => { if (node.distanceTo(other) < 2.15) rod(node, other, 0.02); });
            });
            return t => core.scale.setScalar(1 + Math.sin(t * 1.8) * 0.05);
        },
        data: group => {
            const edge = [[0, -0.27], [1.42, -0.27], [1.56, -0.2], [1.6, -0.08], [1.6, 0.08], [1.56, 0.2], [1.42, 0.27], [1.3, 0.27], [1.24, 0.21], [0, 0.21]].map(([x, y]) => new THREE.Vector2(x, y));
            const discs = [steel, copper, steel, graphite].map((material, i) => {
                const disc = new THREE.Mesh(new THREE.LatheGeometry(edge, 96), material);
                disc.level = 1.2 - i * 0.8;
                group.add(disc);
                return disc;
            });
            group.tilt = 0.5;
            return t => discs.forEach((disc, i) => { disc.position.set(Math.sin(t * 0.8 + i * 1.4) * 0.17, disc.level + Math.sin(t * 1.1 + i) * 0.07, Math.cos(t * 0.8 + i * 1.4) * 0.17); });
        },
        tools: group => {
            const gear = (teeth, radius, material) => {
                const shape = new THREE.Shape();
                for (let i = 0; i < teeth; i++) {
                    [[-0.26, radius], [-0.15, radius + 0.3], [0.15, radius + 0.3], [0.26, radius]].forEach(([part, r], k) => {
                        const a = ((i + part) / teeth) * Math.PI * 2;
                        if (i || k) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
                    });
                }
                shape.closePath();
                const hole = new THREE.Path();
                hole.absarc(0, 0, radius * 0.45, 0, Math.PI * 2, true);
                shape.holes.push(hole);
                const mesh = block(shape, 0.42, material);
                group.add(mesh);
                return mesh;
            };
            const big = gear(14, 1.3, steel);
            const small = gear(8, 0.7, copper);
            big.position.set(-0.75, -0.35, 0);
            small.position.set(1.22, 0.98, 0);
            return t => { big.rotation.z = t * 0.35; small.rotation.z = -t * 0.35 * (14 / 8) + 0.2; };
        },
    };
    $$('[data-object]').forEach(canvas => view(canvas, 9.5, scene => {
        const group = new THREE.Group();
        const move = objects[canvas.dataset.object](group);
        scene.add(group);
        const lamp = new THREE.PointLight('#ffffff', 90, 24);
        const fill = new THREE.DirectionalLight('#b9cdf2', 2.6);
        fill.position.set(-3, 2, 6);
        scene.add(lamp, fill);
        return () => {
            move(clock);
            group.rotation.set((group.tilt || 0.16) + soft.y * 0.6, -0.5 + Math.sin(clock * 0.4) * 0.28 + soft.x * 1.1, 0.06);
            lamp.position.set(soft.x * 9, 3 - soft.y * 6, 5);
        };
    }, () => !wide.matches || canvas.parentElement.classList.contains('open')));
};
try {
    start3D();
} catch (error) {
    console.warn('3D graphics are not available in this browser.', error);
}

/* ---------- Skill panels open on hover, focus, or tap ---------- */
const panels = $$('.panel');
const openPanel = panel => panels.forEach(item => item.classList.toggle('open', item === panel));
panels.forEach(panel => ['pointerenter', 'focus', 'click'].forEach(name => panel.addEventListener(name, () => openPanel(panel))));

/* ---------- Stage viewer (language project page) ---------- */
$$('.stages').forEach(viewer => {
    const tabs = $$('button', viewer);
    const pictures = $$('img', viewer);
    const show = index => {
        tabs.forEach((tab, i) => tab.setAttribute('aria-expanded', i === index));
        pictures.forEach((picture, i) => picture.classList.toggle('on', i === index));
    };
    tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i)));
});

/* ---------- Scrolling: sideways projects, growing scene, word band ---------- */
const projects = $('.projects');
const pin = $('.pin');
const track = $('.track');
const statement = $('.statement');
const band = $('.band');
const bandText = band && $('p', band);
if (statement && !calm) statement.innerHTML = statement.textContent.trim().split(/\s+/).map(word => `<span>${word}</span>`).join(' ');
const words = statement ? $$('span', statement) : [];
const sideways = () => projects && wide.matches && !calm;
let travel = 0;
const layout = () => {
    if (!projects) return;
    track.style.transform = '';
    pin.classList.toggle('slide', sideways());
    if (sideways()) {
        travel = Math.max(0, track.scrollWidth - innerWidth);
        projects.style.height = `${travel + innerHeight}px`;
    } else {
        projects.style.height = '';
    }
};
const navTargets = $$('a[href^="#"]', menu).filter(link => $(link.getAttribute('href'))).map(link => ({ link, el: $(link.getAttribute('href')) }));
const update = () => {
    if (sideways()) track.style.transform = `translateX(${-clamp(-projects.getBoundingClientRect().top, 0, travel)}px)`;
    if (statement) {
        const text = statement.getBoundingClientRect();
        const read = (innerHeight * 0.82 - text.top) / (text.height + innerHeight * 0.22);
        words.forEach((word, i) => word.classList.toggle('unread', i / words.length > read));
    }

    if (!calm) {
        if (reel) {
            const near = clamp((innerHeight - reel.getBoundingClientRect().top) / (innerHeight * 0.95), 0, 1);
            reelFrame.style.setProperty('--grow', 0.8 + 0.2 * smooth(near));
        }
        if (band) {
            const pass = innerHeight - band.getBoundingClientRect().top;
            bandText.style.setProperty('--slide', `${-pass * 0.55}px`);
            bandText.style.setProperty('--turn', `${pass * 0.22}deg`);
        }
    }
    navTargets.forEach(({ link, el }) => {
        const spot = el.getBoundingClientRect();
        link.classList.toggle('now', spot.top < innerHeight * 0.45 && spot.bottom > innerHeight * 0.45);
    });
    ask.classList.toggle('away', scrollY < 120 || $('footer').getBoundingClientRect().top < innerHeight - 60);
};
/* The project cards sit inside a sideways track, so reaching one needs its own scroll position */
const cardTop = card => projects.offsetTop + clamp(card.offsetLeft - (innerWidth - card.offsetWidth) / 2, 0, travel);
document.addEventListener('click', event => {
    const link = event.target.closest('a[href="#wind"], a[href="#language"]');
    if (!link || !sideways()) return;
    event.preventDefault();
    scrollTo({ top: cardTop($(link.getAttribute('href'))) });
    history.replaceState(null, '', link.getAttribute('href'));
});
track?.addEventListener('focusin', event => {
    if (!sideways()) return;
    pin.scrollLeft = 0;
    const item = event.target.closest('.case, .outro');
    if (item && event.target.matches(':focus-visible')) scrollTo({ top: cardTop(item) });
});

/* ---------- Certificates carousel ---------- */
const slides = $('.slides');
const slideItems = slides ? $$('li', slides) : [];
const currentSlide = () => {
    const middle = slides.scrollLeft + slides.clientWidth / 2;
    const gaps = slideItems.map(item => Math.abs(item.offsetLeft - slides.offsetLeft + item.offsetWidth / 2 - middle));
    return gaps.indexOf(Math.min(...gaps));
};
const markSlide = () => { if (!slides) return; const now = currentSlide(); slideItems.forEach((item, i) => item.classList.toggle('on', i === now)); };
const goTo = index => {
    const item = slideItems[(index + slideItems.length) % slideItems.length];
    slides.scrollTo({ left: item.offsetLeft - slides.offsetLeft - (slides.clientWidth - item.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
};
slides?.addEventListener('scroll', markSlide, { passive: true });
$$('.arrows button').forEach((button, i) => button.addEventListener('click', () => goTo(currentSlide() + (i ? 1 : -1))));

/* ---------- Ask bar: prepared answers, matched by keyword ---------- */
const ask = $('.ask');
const chatbox = $('.chatbox');
const log = $('.log');
const question = $('#question');
const answers = [
    { ask: 'What are you building at Intel?', keys: 'intel internship intern job work working role agent ci cd', say: "I'm an AI Research Engineering Intern in Chandler. I'm building an internal AI agent and web platform that lets operations engineers diagnose pipeline issues on their own, along with CI/CD automation and automated tests.", to: '#experience', label: 'See my experience' },
    { ask: 'Tell me about the wind project', keys: 'wind turbine turbines energy forecast forecasting model research renewable data project projects', say: 'It is a Python pipeline that cleans 87,822 turbine records, simulates turbines being added and retired, and projects how the U.S. fleet will change over the next 25 years. I led it as an undergraduate research assistant at ASU.', to: 'wind-forecasting.html', label: 'See the wind project' },
    { ask: 'What is the language app?', keys: 'language languages app learning learn chat conversation peer p2p speak mandarin chinese english koda video react typescript webrtc', say: "It is still in development. It teaches 21 kitchen verbs through video, then has you use them, from quizzes to a live voice call with another learner. It works for English and Mandarin, and I built it with a teammate using React and TypeScript.", to: 'language-learning.html', label: 'See the language app' },
    { ask: 'What are your strongest skills?', keys: 'skill skills tech technology stack python java sql javascript programming code coding tools pytorch framework', say: 'My work centers on Python, data, and AI: Pandas, NumPy, PyTorch, SQL, and REST APIs. I also use Java, JavaScript, C++, and C#.', to: '#skills', label: 'See all skills' },
    { ask: 'When do you graduate?', keys: 'graduate graduation graduating school university asu degree education gpa major minor honors study college course courses coursework', say: "December 2027. I'm an honors Computer Science student at Arizona State University, specializing in Artificial Intelligence with a minor in Business. My GPA is 3.79.", to: '#education', label: 'See my education' },
    { ask: 'Are you open to new roles?', keys: 'hire hiring available availability open opportunity opportunities role roles looking position full time contact email phone reach call linkedin interview', say: "Yes. I'm looking for software engineering or AI/ML roles with hands-on work. The best way to start is an email to rithvik.uppala@outlook.com.", to: '#contact', label: 'Contact me' },
    { keys: 'certificate certificates certification certifications credential ibm', say: 'I have five: AI Professional Skills, Python and Data, Querying Data, and Intercultural Skills from Global Career Accelerator, and Web Development from IBM.', to: '#certificates', label: 'See certificates' },
    { keys: 'where live location based city from arizona chandler', say: "I'm based in Chandler, Arizona.", to: '#contact', label: 'Contact me' },
    { keys: 'resume cv pdf download', say: 'You can download my resume as a PDF from the links at the top of the home page.', to: '#home', label: 'Go to the top' },
    { keys: 'kumon tutor tutoring teach teaching', say: 'I tutored and graded at Kumon in Gilbert, Arizona from November 2023 to April 2024.', to: '#experience', label: 'See my experience' },
];
const suggest = $('.suggest');
const closeChat = () => chatbox.close();
const bubble = (text, mine) => {
    const p = document.createElement('p');
    p.textContent = text;
    if (mine) p.className = 'you';
    log.append(p);
    return p;
};
const reply = text => {
    const typed = text.toLowerCase().match(/[a-z0-9]+/g) || [];
    if (!typed.length) return;
    chatbox.classList.add('talking');
    bubble(text, true);
    const exact = answers.find(item => item.ask === text);
    const ranked = answers.map(item => ({ item, score: typed.filter(word => item.keys.split(' ').includes(word)).length })).sort((a, b) => b.score - a.score);
    const best = exact || (ranked[0].score ? ranked[0].item : null);
    const p = bubble(best ? `${best.say} ` : "I don't have a prepared answer for that. Email me at rithvik.uppala@outlook.com and I'll get back to you. ");
    const link = document.createElement('a');
    const to = best ? best.to : '#contact';
    link.href = to.startsWith('#') ? home + to : to;
    link.textContent = best ? best.label : 'Contact me';
    link.addEventListener('click', closeChat);
    p.append(link);
    p.scrollIntoView({ block: 'nearest' });
};
answers.filter(item => item.ask).forEach(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.ask;
    button.addEventListener('click', () => reply(item.ask));
    suggest.append(button);
});
$('form', chatbox).addEventListener('submit', event => {
    event.preventDefault();
    reply(question.value.trim());
    question.value = '';
});
$('.close', chatbox).addEventListener('click', closeChat);
chatbox.addEventListener('click', event => { if (event.target === chatbox) closeChat(); });
if (chatbox.showModal) {
    ask.hidden = false;
    ask.addEventListener('click', () => { chatbox.showModal(); question.focus(); });
}
/* A cloud of dots that drifts and turns */
const cloud = $('[data-cloud]');
const dots = Array.from({ length: 620 }, (_, i) => {
    const y = 1 - (i + 0.5) / 310;
    const a = i * 2.39996;
    return [Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y), (i * 7.3) % 6.28];
});
animate(cloud, () => {
    const { ctx, w, h } = fit(cloud);
    const R = Math.min(w, h) * 0.36;
    const turn = clock * 0.35 + soft.x * 2;
    for (const [x, y, z, phase] of dots) {
        const wave = 1 + Math.sin(clock * 1.7 + phase + y * 4) * 0.09;
        const px = (x * Math.cos(turn) + z * Math.sin(turn)) * wave;
        const pz = (z * Math.cos(turn) - x * Math.sin(turn)) * wave;
        ctx.fillStyle = phase > 5.4 ? `rgb(255 181 102 / ${0.35 + pz * 0.4})` : `rgb(214 226 248 / ${0.4 + pz * 0.38})`;
        ctx.fillRect(w / 2 + px * R, h / 2 + (y * wave + soft.y * 0.3 * pz) * R, 1.5 + pz * 0.6, 1.5 + pz * 0.6);
    }
});

/* ---------- Home: the ring of plates around the photo, the changing interest, the clock, and the logo belt ---------- */
const ring = $('[data-ring]');
if (ring) {
    const plates = 112;
    const cool = rgb('#8e9dba');
    const hot = rgb('#ffb566');
    animate(ring, () => {
        const { ctx, w, h } = fit(ring);
        const inner = w * 0.335;
        ctx.lineCap = 'round';
        ctx.lineWidth = w * 0.0085;
        for (let i = 0; i < plates; i++) {
            const a = (i / plates) * Math.PI * 2;
            const swell = 0.5 + 0.5 * Math.sin(a * 3 - clock * 0.9) * Math.sin(a * 2 + clock * 0.55);
            const reach = w * (0.025 + 0.115 * swell);
            const lag = (((clock * 0.11 - i / plates) % 1) + 1) % 1;      // a copper pulse runs around the ring
            const glow = Math.exp(-lag * 7);
            ctx.strokeStyle = css(mix(cool, hot, glow), (0.3 + 0.45 * swell + glow * 0.5).toFixed(2));
            ctx.beginPath();
            ctx.moveTo(w / 2 + Math.cos(a) * inner, h / 2 + Math.sin(a) * inner);
            ctx.lineTo(w / 2 + Math.cos(a) * (inner + reach), h / 2 + Math.sin(a) * (inner + reach));
            ctx.stroke();
        }
    });
    const cycle = $('.cycle');
    if (!calm) {
        const interests = ['Software engineering', 'Data analytics', 'Artificial intelligence'];
        cycle.innerHTML = `<span class="hidden">${cycle.textContent}</span><b aria-hidden="true">${interests[0]}</b>`;
        const word = $('b', cycle);
        let at = 0;
        setInterval(() => {
            if (paused || document.hidden) return;
            word.classList.add('gone');
            setTimeout(() => { at = (at + 1) % interests.length; word.textContent = interests[at]; word.classList.remove('gone'); }, 480);
        }, 3000);
    }
    const time = $('.clock');
    const tell = () => { time.textContent = new Date().toLocaleTimeString('en-US', { timeZone: 'America/Phoenix', hour: 'numeric', minute: '2-digit' }); };
    tell();
    setInterval(tell, 5000);
    const belt = $('.belt');
    belt.addEventListener('click', event => {                                      // open the matching job before jumping to it
        const link = event.target.closest('a');
        if (link) $(link.getAttribute('href')).open = true;
    });
    if (!calm) {
        const set = $('ul', belt);
        const logos = [...set.children];
        for (let i = 0; i < 3; i++) logos.forEach(logo => { const twin = logo.cloneNode(true); twin.setAttribute('aria-hidden', true); set.append(twin); });
        const second = set.cloneNode(true);
        second.setAttribute('aria-hidden', true);
        belt.append(second);
        $$('[aria-hidden] a', belt).forEach(link => { link.tabIndex = -1; });      // the copies stay clickable, but Tab visits each logo once
        belt.classList.add('moves');
    }
}

/* ---------- Copy the email address ---------- */
const copy = $('.copy');
if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText('rithvik.uppala@outlook.com');
        copy.textContent = 'Email copied';
        setTimeout(() => { copy.textContent = 'Copy email'; }, 2200);
    });
}

/* ---------- Start ---------- */
let before = scrollY;
let queued = false;
addEventListener('scroll', () => {
    if (!paused) gust = Math.min(gust + Math.abs(scrollY - before) * 0.001, 3);
    before = scrollY;
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); }
}, { passive: true });
const refresh = () => { layout(); update(); markSlide(); };
addEventListener('resize', refresh);
document.fonts?.ready.then(refresh);
refresh();
requestAnimationFrame(frame);
if (projects && ['#wind', '#language'].includes(location.hash) && sideways()) scrollTo({ top: cardTop($(location.hash)), behavior: 'instant' });
