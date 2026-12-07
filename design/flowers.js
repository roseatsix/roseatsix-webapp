// Flower drawing helpers used by the roseatsix designs.
// Each function returns SVG path strings ("d" attributes):
//   bloom(type, cx, cy, size) -> { back, front, center }
//   plant(type, x, groundY, height, size, lean) -> bloom + { stem, leaf, stroke }
//   garden(type, width, groundY, [[xFraction, height, size, lean], ...]) -> plant[]
// type: rose | sakura | lavender | sunflower | melati | lotus | moon | none (Office)
// Fill: back = theme.p2, front = theme.p1, center = theme.center, stem/leaf = theme.leaf.

export const themeNameRef = { value: 'Rose', dark: false }; // for the white-petal outline colour

export const r1 = n => Math.round(n * 10) / 10;
export const petal = (cx, cy, a, L, W, shape) => {
      const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
      const P = (l, w) => r1(cx + dx * l + px * w) + ' ' + r1(cy + dy * l + py * w);
      if (shape === 'notch') return 'M' + P(0,0) + 'C' + P(L*0.35, W) + ' ' + P(L*0.95, W*0.85) + ' ' + P(L, W*0.32) + 'L' + P(L*0.84, 0) + 'L' + P(L, -W*0.32) + 'C' + P(L*0.95, -W*0.85) + ' ' + P(L*0.35, -W) + ' ' + P(0,0) + 'Z';
      const k = shape === 'pointed' ? 0.5 : 0.75, m = shape === 'pointed' ? 0.8 : 1.02;
      return 'M' + P(0,0) + 'C' + P(L*0.35, W) + ' ' + P(L*m, W*k) + ' ' + P(L, 0) + 'C' + P(L*m, -W*k) + ' ' + P(L*0.35, -W) + ' ' + P(0,0) + 'Z';
    };
export const ring = (cx, cy, n, L, W, shape, off) => { let d = ''; for (let i = 0; i < n; i++) d += petal(cx, cy, off + i * 2 * Math.PI / n, L, W, shape); return d; };
export const dot = (x, y, r) => 'M' + r1(x - r) + ' ' + r1(y) + 'a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(2*r) + ' 0a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(-2*r) + ' 0Z';
export const bloom = (type, cx, cy, s) => {
      const o = { back:'', front:'', center:'', cr: 0 };
      if (type === 'rose') { o.back = ring(cx, cy, 5, s, s*0.78, 'round', -1.57); o.front = ring(cx, cy, 5, s*0.62, s*0.52, 'round', -0.94); o.center = dot(cx, cy, s*0.3); }
      else if (type === 'sakura') { o.back = ring(cx, cy, 5, s, s*0.62, 'notch', -1.57); o.center = dot(cx, cy, s*0.16); }
      else if (type === 'lavender') { for (let i = 0; i < 8; i++) { const yy = cy + s*0.9 - i*s*0.34, r = s*0.24*(1 - i*0.06); o.back += dot(cx - r*0.45, yy, r); o.front += dot(cx + r*0.45, yy - s*0.12, r*0.9); } }
      else if (type === 'sunflower') { o.back = ring(cx, cy, 16, s, s*0.26, 'pointed', 0.2); o.front = ring(cx, cy, 16, s*0.85, s*0.24, 'pointed', 0); o.center = dot(cx, cy, s*0.45); }
      else if (type === 'melati') { o.back = ring(cx, cy, 6, s, s*0.42, 'pointed', -1.57); o.front = ring(cx, cy, 6, s*0.6, s*0.3, 'pointed', -1.05); o.center = dot(cx, cy, s*0.13); }
      else if (type === 'lotus') { o.back = ring(cx, cy, 8, s, s*0.4, 'pointed', -1.57); o.front = ring(cx, cy, 8, s*0.66, s*0.32, 'pointed', -1.18); o.center = dot(cx, cy, s*0.2); }
      else if (type === 'none') { o.back = dot(cx, cy, s*1.05); o.front = 'M' + r1(cx-5) + ' ' + r1(cy+0.5) + 'l1.6-1.6 2.4 2.4 4.8-4.8 1.6 1.6-6.4 6.4z'; }
      else { o.back = ring(cx, cy, 5, s, s*0.95, 'round', -1.57); o.front = ring(cx, cy, 5, s*0.5, s*0.3, 'pointed', -1.57); o.center = dot(cx, cy, s*0.12); }
      return o;
    };
export const plant = (type, x, ground, h, s, lean) => {
      const fx = x + lean, fy = ground - h, b = bloom(type, fx, fy, s);
      const mx = x + lean * 0.3, my = ground - h * 0.5;
      return Object.assign(b, {
        stem: 'M' + x + ' ' + ground + 'Q' + r1(x + lean * 0.1) + ' ' + r1(ground - h * 0.6) + ' ' + r1(fx) + ' ' + r1(fy + (type === 'lavender' ? s*0.9 : 0)),
        leaf: petal(mx, my, lean > 0 ? -2.6 : -0.55, s*0.9 + 6, s*0.32 + 2, 'pointed'),
        stroke: type === 'melati' || type === 'moon' ? (themeNameRef.dark ? 'rgba(160,175,210,0.6)' : '#D6E0CC') : 'none'
      });
    };
export const garden = (type, w, ground, list) => type === 'none' ? [] : list.map(p => plant(type, r1(p[0] * w), ground, p[1], p[2], p[3]));
