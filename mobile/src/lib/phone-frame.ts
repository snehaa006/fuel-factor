import { Platform } from 'react-native';

/**
 * On a wide browser window, show the app as a phone, not as a web page.
 *
 * The web build is how the demo reaches an iPhone (see scripts/build-web.mjs),
 * but the same link opened on a laptop stretched every screen across the whole
 * window: sign-in fields a metre wide, cards built for a thumb spread thin. The
 * screens were designed at phone width and only look right there, so a wide
 * window gets a phone-sized column in the middle, and a phone's own browser is
 * left exactly as it was.
 *
 * It is done in CSS, not by wrapping the screens in a View, for two reasons:
 *
 *   - React Native Web draws every `Modal` into a fresh `<div>` on `<body>`,
 *     outside `#root`, so a View wrapper would leave the scale guide, the
 *     calendar and the rocket launch spread across the full window. The rule
 *     below gives those portals the frame's exact box too, so a sheet rises
 *     from the bottom of the phone, not from the bottom of the monitor.
 *   - The frame is `transform`ed, and a transformed box is the containing
 *     block for `position: fixed` inside it: the modals' full-screen layers
 *     fill the phone and stop there.
 *
 * Two steps of width-only and width-and-height, so a laptop gets a floating
 * phone with rounded corners, and a wide but short window (a phone on its
 * side, a squashed browser) gets a full-height column with no wasted margin.
 */

/** The widest a screen is drawn on web: a large phone, held upright. */
export const FRAME_WIDTH = 430;
/** The tallest the floating phone gets, so it never looks like a tablet. */
const FRAME_HEIGHT = 932;
/** Below this the window is a phone already, and the app fills it. */
const WIDE = 600;
/** Below this there is no room for a margin around the phone. */
const TALL = 720;

const STYLE_ID = 'fuel-factor-phone-frame';

/** `#root` is the app; the second selector is any open Modal's portal. */
const FRAMES = '#root, body > div:has([aria-modal="true"])';

/** The stylesheet, on its own so it can be checked without a browser. */
export function phoneFrameCss(backdrop: string, edge: string): string {
  return `
@media (min-width: ${WIDE}px) {
  html, body { background: ${backdrop}; }
  ${FRAMES} {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 50%;
    width: ${FRAME_WIDTH}px;
    height: auto;
    transform: translateX(-50%);
    overflow: hidden;
    box-shadow: 0 0 0 1px ${edge};
  }
}
@media (min-width: ${WIDE}px) and (min-height: ${TALL}px) {
  ${FRAMES} {
    top: 50%;
    bottom: auto;
    height: min(${FRAME_HEIGHT}px, calc(100vh - 64px));
    transform: translate(-50%, -50%);
    border-radius: 40px;
    box-shadow: 0 0 0 1px ${edge}, 0 30px 80px rgba(0, 0, 0, 0.28);
  }
}
`;
}

/**
 * Put the stylesheet on the page, or recolour the one already there when the
 * theme changes. Does nothing on a phone app, where there is no page.
 */
export function showAsPhone(backdrop: string, edge: string): void {
  if (Platform.OS !== 'web') return;
  const doc = (globalThis as { document?: Document }).document;
  if (!doc?.head) return;
  let sheet = doc.getElementById(STYLE_ID);
  if (!sheet) {
    sheet = doc.createElement('style');
    sheet.id = STYLE_ID;
    doc.head.appendChild(sheet);
  }
  sheet.textContent = phoneFrameCss(backdrop, edge);
}
