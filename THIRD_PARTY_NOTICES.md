# Third-party notices

The original Pinefront game, artwork and competition code use the [MIT License](LICENSE).

- The 3D spectator client uses [Three.js r188](https://github.com/mrdoob/three.js/tree/r188), MIT licensed. The bundled [three.js](assets/three.js) retains the full copyright and permission notice, including in standalone HTML exports. The models, animations, terrain and effects in [js/3d](js/3d) are original Pinefront work.

- [RTS Arena](https://github.com/Nipale-ai/rts-arena/blob/2f496923664e2127f398747c60b80b804a30889a/sim/rng.mjs) by Niklas Lenz. The seeded random generator in [js/core/rng.js](js/core/rng.js) is adapted for classic scripts and CommonJS. Its original copyright and full MIT license are retained in that file and in inline replays.
- The optional competition runner installs [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) 0.32.0 by Jake Teton-Landis and its MIT-licensed dependencies, including [QuickJS](https://bellard.org/quickjs/) by Fabrice Bellard and Charlie Gordon. The optional in-browser challenger uses the same runtime in a worker bundled with esbuild 0.28.2. The site’s generated `assets/guest.js` and the standalone play edition retain the full MIT notices for QuickJS and quickjs-emscripten.

The competition submission design takes inspiration from [Botleague](https://github.com/botleague/botleague). The evaluation approach draws on [Kaggle Environments](https://github.com/Kaggle/kaggle-environments) and [OpenEvolve](https://github.com/algorithmicsuperintelligence/openevolve). These three projects are references only.
