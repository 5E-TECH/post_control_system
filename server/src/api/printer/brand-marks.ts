import type { BrandMark } from 'src/config/brand';

/**
 * CHEKDAGI BREND BELGISI — HTML (A4) va termal PDF uchun bitta manba.
 *
 * Rizo: «Marka bloki» tasmasining OQ-QORA varianti — markalar qora, harflar
 * oq (qog'oz). Manba: `client-rizo/src/shared/assets/logo-wordmark.svg`
 * (rangli) → `logo-wordmark-mono.svg`. Yangi logo emas: geometriya aynan
 * o'sha, faqat ranglar termal printer uchun qora/oq.
 *
 * BeePost: avvalgi belgi va yo'llar o'zgarmagan.
 */

type Hole = [number, number, number];
type Rect = [number, number, number, number];
interface LetterPath {
  d: string;
  evenOdd?: boolean;
}
interface Letter {
  x: number;
  y: number;
  s: number;
  paths: LetterPath[];
}

/** Rizo tasmasi — viewBox 99×48. */
export const RIZO_WORDMARK = {
  w: 99,
  h: 48,
  /** Perforatsiya — chetdagi tishlar va markalar orasidagi nuqtalar. */
  holes: [
    [1.5, 5, 2.4],
    [1.5, 43, 2.4],
    [9.5, 5, 2.4],
    [9.5, 43, 2.4],
    [17.5, 5, 2.4],
    [17.5, 43, 2.4],
    [25.5, 5, 2.4],
    [25.5, 43, 2.4],
    [33.5, 5, 2.4],
    [33.5, 43, 2.4],
    [41.5, 5, 2.4],
    [41.5, 43, 2.4],
    [49.5, 5, 2.4],
    [49.5, 43, 2.4],
    [57.5, 5, 2.4],
    [57.5, 43, 2.4],
    [65.5, 5, 2.4],
    [65.5, 43, 2.4],
    [73.5, 5, 2.4],
    [73.5, 43, 2.4],
    [81.5, 5, 2.4],
    [81.5, 43, 2.4],
    [89.5, 5, 2.4],
    [89.5, 43, 2.4],
    [97.5, 5, 2.4],
    [97.5, 43, 2.4],
    [1.5, 17.67, 2.4],
    [97.5, 17.67, 2.4],
    [1.5, 30.33, 2.4],
    [97.5, 30.33, 2.4],
    [25.5, 6.73, 1.15],
    [25.5, 10.18, 1.15],
    [25.5, 13.64, 1.15],
    [25.5, 17.09, 1.15],
    [25.5, 20.55, 1.15],
    [25.5, 24, 1.15],
    [25.5, 27.45, 1.15],
    [25.5, 30.91, 1.15],
    [25.5, 34.36, 1.15],
    [25.5, 37.82, 1.15],
    [25.5, 41.27, 1.15],
    [49.5, 6.73, 1.15],
    [49.5, 10.18, 1.15],
    [49.5, 13.64, 1.15],
    [49.5, 17.09, 1.15],
    [49.5, 20.55, 1.15],
    [49.5, 24, 1.15],
    [49.5, 27.45, 1.15],
    [49.5, 30.91, 1.15],
    [49.5, 34.36, 1.15],
    [49.5, 37.82, 1.15],
    [49.5, 41.27, 1.15],
    [73.5, 6.73, 1.15],
    [73.5, 10.18, 1.15],
    [73.5, 13.64, 1.15],
    [73.5, 17.09, 1.15],
    [73.5, 20.55, 1.15],
    [73.5, 24, 1.15],
    [73.5, 27.45, 1.15],
    [73.5, 30.91, 1.15],
    [73.5, 34.36, 1.15],
    [73.5, 37.82, 1.15],
    [73.5, 41.27, 1.15],
  ] as Hole[],
  /** To'rtta marka (R · i · z · o). */
  stamps: [
    [1.2, 4.7, 24.6, 38.6],
    [25.2, 4.7, 24.6, 38.6],
    [49.2, 4.7, 24.6, 38.6],
    [73.2, 4.7, 24.6, 38.6],
  ] as Rect[],
  letters: [
    {
      x: 4.79,
      y: 12.75,
      s: 0.23,
      paths: [
        { d: 'M0,0H19V100H0Z' },
        {
          d: 'M9.5,0H29A33,33 0 0 1 29,66H9.5ZM18.5,17.1H29A14,15.9 0 0 1 29,48.9H18.5Z',
          evenOdd: true,
        },
        { d: 'M15.02,50.4 39.81,50.4 77.4,100 52.6,100Z' },
      ],
    },
    {
      x: 35.36,
      y: 12.92,
      s: 0.23,
      paths: [
        { d: 'M0,28H19V100H0Z' },
        { d: 'M-1.9,9.9a11.4,11.4 0 1 0 22.8,0a11.4,11.4 0 1 0 -22.8,0Z' },
      ],
    },
    {
      x: 55.54,
      y: 9.6,
      s: 0.23,
      paths: [
        { d: 'M2,28H51V45.1H2Z' },
        { d: 'M0,82.9H53V100H0Z' },
        { d: 'M26.54,43.9 51.82,43.9 24.46,84.1 -0.82,84.1Z' },
      ],
    },
    {
      x: 78.64,
      y: 9.6,
      s: 0.23,
      paths: [
        {
          d: 'M30.5,26.5C48.8,26.5 61,41.5 61,64C61,86.5 48.8,101.5 30.5,101.5C12.2,101.5 0,86.5 0,64C0,41.5 12.2,26.5 30.5,26.5ZM30.5,43.6C36.94,43.6 41.24,51.76 41.24,64C41.24,76.24 36.94,84.4 30.5,84.4C24.06,84.4 19.76,76.24 19.76,64C19.76,51.76 24.06,43.6 30.5,43.6Z',
          evenOdd: true,
        },
      ],
    },
  ] as Letter[],
};

/** Rizo tasmasining oq-qora SVG'i (HTML chek uchun). */
export function rizoWordmarkMonoSvg(): string {
  const W = RIZO_WORDMARK;
  const holes = W.holes
    .map(
      ([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#000"/>`,
    )
    .join('');
  const stamps = W.stamps
    .map(
      ([x, y, w, h]) =>
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/>`,
    )
    .join('');
  const letters = W.letters
    .map(
      (l) =>
        `<g transform="translate(${l.x} ${l.y}) scale(${l.s})">${l.paths
          .map(
            (p) =>
              `<path d="${p.d}" fill="#fff"${p.evenOdd ? ' fill-rule="evenodd"' : ''}/>`,
          )
          .join('')}</g>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.w} ${W.h}" width="${W.w}" height="${W.h}">` +
    `<title>Rizo</title><defs><mask id="rzm" maskUnits="userSpaceOnUse" x="0" y="0" width="101.5" height="48">` +
    `<rect x="0" y="0" width="101.5" height="48" fill="#fff"/>${holes}</mask></defs>` +
    `<g mask="url(#rzm)">${stamps}</g>${letters}</svg>`
  );
}

/** Avvalgi BeePost belgisi (HTML) — o'zgarmagan. */
export const BEEPOST_MARK_SVG = `<svg class="logo-svg" viewBox="0 0 28.17 22" xmlns="http://www.w3.org/2000/svg">
                      <path d="M1.386 0.141L6.384 3.227C6.652 3.393 6.815 3.686 6.815 4.001V18.099C6.815 18.419 6.647 18.715 6.373 18.879L1.375 21.871C0.945 22.129 0.387 21.988 0.129 21.557C0.045 21.416 0 21.255 0 21.091V0.915C0 0.413 0.407 0.006 0.909 0.006C1.077 0.006 1.242 0.053 1.386 0.141Z" fill="#000"/>
                      <path d="M26.784 0.138L21.786 3.214C21.517 3.379 21.353 3.672 21.353 3.988V18.099C21.353 18.419 21.521 18.715 21.796 18.879L26.793 21.871C27.224 22.129 27.782 21.988 28.039 21.558C28.124 21.417 28.168 21.255 28.168 21.091V0.912C28.168 0.41 27.762 0.003 27.26 0.003C27.092 0.003 26.927 0.05 26.784 0.138Z" fill="#000"/>
                      <path d="M1.383 0.134L14.084 7.922V15.422L0 7.352V0.909C0 0.407 0.407 0 0.909 0C1.076 0 1.241 0.046 1.383 0.134Z" fill="#444"/>
                      <path d="M26.785 0.134L14.084 7.922V15.422L28.168 7.352V0.909C28.168 0.407 27.762 0 27.26 0C27.092 0 26.928 0.046 26.785 0.134Z" fill="#666"/>
                    </svg>`;

/** HTML chek uchun brend bloki (logo, BeePost'da yonida nom). */
export function brandBlockHtml(mark: BrandMark, brandUpper: string): string {
  if (mark === 'rizo') {
    const b64 = Buffer.from(rizoWordmarkMonoSvg()).toString('base64');
    return `<img class="brand-wordmark" alt="Rizo" src="data:image/svg+xml;base64,${b64}"/>`;
  }
  return `${BEEPOST_MARK_SVG}
                    <span class="brand-text">${brandUpper}</span>`;
}

/**
 * Termal PDF — Rizo tasmasini `height` balandlikda chizadi (eni
 * `height * 99/48`). Qog'oz oq: perforatsiya oq doiralar, harflar oq.
 * Atrofidagi chiziqlarga tegmasin — oq doiralar ularni o'chiradi.
 */
export function drawRizoWordmark(
  doc: any,
  x: number,
  y: number,
  height: number,
): { w: number; h: number } {
  const W = RIZO_WORDMARK;
  const k = height / W.h;
  doc.save();
  doc.translate(x, y);
  doc.scale(k);
  for (const [rx, ry, rw, rh] of W.stamps) doc.rect(rx, ry, rw, rh);
  doc.fill('#000');
  for (const [cx, cy, r] of W.holes) doc.circle(cx, cy, r);
  doc.fill('#fff');
  for (const l of W.letters) {
    doc.save();
    doc.translate(l.x, l.y);
    doc.scale(l.s);
    for (const p of l.paths) {
      doc.path(p.d);
      if (p.evenOdd) doc.fill('#fff', 'even-odd');
      else doc.fill('#fff');
    }
    doc.restore();
  }
  doc.restore();
  doc.fillColor('#000');
  return { w: W.w * k, h: height };
}

/**
 * Termal PDF — avvalgi BeePost belgisi va yonida `text` (o'zgarmagan
 * chizma). `x`,`y` — belgining yuqori chap burchagi.
 */
export function drawBeepostMark(doc: any, x: number, y: number): void {
  doc.save();
  doc.translate(x, y);
  doc.scale(0.5);
  doc
    .path(
      'M1.38591 0.141343L6.38352 3.22731C6.65167 3.39289 6.81493 3.68563 6.81493 4.00089V18.0987C6.81493 18.4185 6.64707 18.7147 6.37285 18.8788L1.37524 21.8707C0.94461 22.1285 0.386623 21.9882 0.128938 21.5574C0.0445607 21.4164 0 21.255 0 21.0906V0.914925C0 0.412862 0.40682 0.00585938 0.908658 0.00585938C1.07722 0.00585938 1.24246 0.0527689 1.38591 0.141343Z',
    )
    .fill('#000');
  doc
    .path(
      'M26.7836 0.137942L21.786 3.21357C21.5172 3.379 21.3534 3.67212 21.3534 3.98786V18.0989C21.3534 18.4186 21.5213 18.7148 21.7955 18.879L26.7931 21.8709C27.2237 22.1287 27.7817 21.9884 28.0394 21.5576C28.1238 21.4165 28.1683 21.2552 28.1683 21.0908V0.91224C28.1683 0.410177 27.7615 0.00317383 27.2597 0.00317383C27.0916 0.00317383 26.9268 0.0498263 26.7836 0.137942Z',
    )
    .fill('#000');
  doc
    .path(
      'M1.38349 0.133995L14.0842 7.9218V15.4216L0 7.35155V0.909066C0 0.407003 0.40682 0 0.908657 0C1.07626 0 1.24059 0.0463746 1.38349 0.133995Z',
    )
    .fill('#444');
  doc
    .path(
      'M26.7848 0.133995L14.0841 7.9218V15.4216L28.1683 7.35155V0.909066C28.1683 0.407003 27.7615 0 27.2597 0C27.0921 0 26.9277 0.0463746 26.7848 0.133995Z',
    )
    .fill('#666');
  doc.restore();
  doc.fillColor('#000');
}
