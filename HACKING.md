# aoe2-replay-packer

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VSCode](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vitejs.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

## Recorded games (wasm)

Recs are parsed, and placeholder recs for unplayed games are made, by the Rust crate in
`wasm/` (on [aoe2rec](https://github.com/ZetaTwo/aoe2rec) and its `aoe2rec-edit`), built to
`wasm/pkg` by `pnpm build:wasm` (which `build` and `test:unit` run first; `dev` runs
`build:wasm:dev`, whose parse errors show the source of each field). `build-wasm.mjs` runs
wasm-pack and keeps the build machine's paths out of the wasm. It builds two modules: the
summaries (`wasm/pkg/summary`), which the app loads in the background once the page has
loaded, and the placeholders (`wasm/pkg/placeholders`), which parse and write whole recs, are
built at opt-level "z" (see `wasm/Cargo.toml`) and are loaded when the first placeholder is
made. It needs
Rust with the `wasm32-unknown-unknown` target and `wasm-pack`. aoe2rec is a git dependency
at a fixed revision (see `wasm/Cargo.toml` for working on both at once).

`cargo test --release` in `wasm/` tests the placeholders on a rec of an aoe2rec checkout
next to this one (`../aoe2rec`).

A placeholder is one of the set's recs with the drafts' unplayed civs and map, a later time,
a size like the set's recs, and one chat message instead of the game's: `DUMMYREC: a
placeholder for a game that was not played`, in the first tick. It ends with the end marker
like any rec, because Capture Age reads the duration and leaderboards from the end of the
file. When it cannot be made, the placeholder is the rec padded to a random size
(`padBlob`), ending with `DUMMYREC`.
