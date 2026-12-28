// Real refraction for the Modern style. Each piece of glass gets an SVG filter that
// shifts the pixels behind it, strongly at the rim and not at all in the middle, the
// way a thick lens does. Only Chromium can run these on a backdrop, which covers
// Android; other browsers keep the plain clear glass from modern.css.
const PIECES = '.wordmark, .icon-btn, .turn, .btn.big, .btn.quiet, .step, .face, .answer';
const SVG = 'http://www.w3.org/2000/svg';
const canBend = !!navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium');

let defs = null;
let observer = null;
const sizes = new WeakMap();

export function setLenses(on) {
  if (!canBend) return;
  if (!on) {
    observer?.disconnect();
    observer = null;
    return;
  }
  if (observer) return;
  if (!defs) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0';
    defs = svg.appendChild(document.createElementNS(SVG, 'defs'));
    document.body.append(svg);
  }
  observer = new ResizeObserver((entries) => { for (const e of entries) shape(e.target); });
  document.querySelectorAll(PIECES).forEach((el) => observer.observe(el));
}

function shape(el) {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (!w || !h || sizes.get(el) === `${w}x${h}`) return;
  sizes.set(el, `${w}x${h}`);

  const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  const rim = Math.min(34, h * 0.42);
  const strength = Math.min(90, h * 0.9);
  const id = el.dataset.lens ||= `lens-${defs.childElementCount}`;
  document.getElementById(id)?.remove();

  const filter = document.createElementNS(SVG, 'filter');
  const set = (node, attrs) => { for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v); return node; };
  set(filter, { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  filter.append(
    set(document.createElementNS(SVG, 'feImage'), { href: rimMap(w, h, radius, rim), x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' }),
    set(document.createElementNS(SVG, 'feDisplacementMap'), { in: 'SourceGraphic', in2: 'map', scale: strength, xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  defs.append(filter);
  el.style.setProperty('--lens', `url(#${id})`);
}

// Red and green say how far to look sideways and down: mid-grey means "straight through"
function rimMap(w, h, radius, rim) {
  const step = w * h > 60000 ? 2 : 1;
  const cw = Math.ceil(w / step);
  const ch = Math.ceil(h / step);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(cw, ch);
  for (let y = 0, i = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++, i += 4) {
      const px = (x + 0.5) * step - w / 2;
      const py = (y + 0.5) * step - h / 2;
      const qx = Math.abs(px) - (w / 2 - radius);
      const qy = Math.abs(py) - (h / 2 - radius);
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const depth = radius - corner - Math.min(Math.max(qx, qy), 0);   // distance in from the edge
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) { nx = qx / (corner || 1); ny = qy / (corner || 1); }
      else if (qx > qy) nx = 1;
      else ny = 1;
      const bend = depth < rim ? (1 - Math.max(depth, 0) / rim) ** 2.2 : 0;
      image.data[i] = 128 - Math.sign(px) * nx * bend * 127;
      image.data[i + 1] = 128 - Math.sign(py) * ny * bend * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
