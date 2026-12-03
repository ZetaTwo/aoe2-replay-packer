// Builds wasm/ to wasm/pkg with wasm-pack; arguments go to wasm-pack. Panic and parse-error
// locations name source files, so the toolchain's and Cargo's directories are remapped to
// keep the build machine's paths out of the bundle. Cargo's `trim-paths` would do this but
// is unstable.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).trim()
const cargoHome = process.env.CARGO_HOME ?? join(homedir(), '.cargo')
const rustflags = [
  ...(process.env.RUSTFLAGS?.split(' ').filter(Boolean) ?? []),
  `--remap-path-prefix=${sysroot}=/rust`,
  `--remap-path-prefix=${cargoHome}=/cargo`
]

try {
  execFileSync(
    'wasm-pack',
    ['build', 'wasm', '--target', 'bundler', '--release', ...process.argv.slice(2)],
    // The encoded form keeps paths with spaces in one flag.
    { stdio: 'inherit', env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: rustflags.join('\x1f') } }
  )
} catch (error) {
  process.exit(error.status ?? 1)
}
