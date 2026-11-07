// Third-party libraries, pinned to exact versions in one place.
//
// Once `npm run vendor` has copied them into js/vendor/, they are served from
// this site and nothing is loaded from a third-party server. Until then, the
// same exact versions come from the jsDelivr CDN.

import { VENDORED } from './vendor/manifest.js';

export const LIBS = Object.freeze({
  supabase: {
    package: '@supabase/supabase-js',
    version: '2.118.0',
    cdn: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm',
  },
  qrcode: {
    package: 'qrcode-generator',
    version: '1.4.4',
    cdn: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm',
  },
});

export function loadLib(name) {
  const local = VENDORED[name];
  return import(local ? `./vendor/${local.file}` : LIBS[name].cdn);
}
