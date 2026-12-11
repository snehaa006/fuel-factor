import { FRAME_WIDTH, phoneFrameCss, showAsPhone } from '../phone-frame';

describe('phone frame on web', () => {
  const css = phoneFrameCss('#e3e7ea', '#d9c9a0');

  it('only narrows a wide window, so a phone browser fills its screen', () => {
    // Every rule sits inside a min-width query: nothing applies below it.
    const outside = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').trim();
    expect(outside).toBe('');
    expect(css).toContain('@media (min-width: 600px)');
    expect(css).toContain(`width: ${FRAME_WIDTH}px`);
  });

  it('gives open modals the same box as the app', () => {
    // React Native Web draws a Modal into its own <div> on <body>, outside
    // #root; without this a sheet would rise from the bottom of the monitor.
    expect(css).toContain('#root, body > div:has([aria-modal="true"])');
  });

  it('uses the colours it is given', () => {
    expect(css).toContain('background: #e3e7ea');
    expect(css).toContain('0 0 0 1px #d9c9a0');
  });

  it('does nothing in the phone app, where there is no page', () => {
    expect(() => showAsPhone('#000', '#111')).not.toThrow();
  });
});
