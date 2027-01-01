# My Journal: Electron and Rust builds compared

Both builds are version 0.4.0, Windows x64, with the same React interface and database layout. Measured on 1 January 2027.

## Summary

- **The Rust build is far smaller:** the installer is 46 times smaller, and the installed app 65 times smaller.
- **The Electron build is somewhat quicker:** it started 66 ms sooner and read the journal about 2 ms faster.
- **Memory use is about the same.**
- **The Rust build takes longer to compile** and needs more tools.

## Size

| | Electron | Rust | Difference |
|---|---:|---:|---|
| Installer | 116.8 MB | 2.55 MB | Rust is 46× smaller |
| App on disk | 359.7 MB | 5.5 MB | Rust is 65× smaller |

1 MB here is 1,048,576 bytes, as Windows shows it. The Electron figure on disk is the unpacked app (`win-unpacked`), without its uninstaller; the Rust figure is the installed folder.

Electron ships its own copy of Chromium and Node.js. The Rust build uses the WebView2 runtime that is part of Windows 11, which is not counted above. On a computer without it, the installer downloads it.

## Running

| | Electron | Rust | Better |
|---|---:|---:|---|
| Start until the journal is on screen | 306 ms | 372 ms | Electron |
| Range over 10 starts | 299–316 ms | 367–414 ms | |
| Reading the whole journal | 3.15 ms | 5.12 ms | Electron |
| Memory (private working set) | 88 MB | 81 MB | About the same |
| Memory (working set, shared pages counted in each process) | 322 MB | 356 MB | About the same |
| Processes | 4 | 7 | |
| Processor use at rest, share of one core | 0.42 % | 0.73 % | Both negligible |

## Building and code

| | Electron | Rust |
|---|---:|---:|
| Release build from a clean state | 38 s | 131 s |
| Backend code, without tests | 936 lines of TypeScript | 1,400 lines of Rust and JavaScript |
| Interface code | shared | shared |
| Build output and tools on disk | `node_modules/electron`: 360 MB | `src-tauri/target`: 1.2 GB, plus about 1 GB of Rust toolchain and packages |

The Electron time does not include downloading Electron, and the Rust time does not include downloading packages: both were already on the computer.

## What differs for the person using it

| | Electron | Rust |
|---|---|---|
| Name in Windows | My Journal | My Journal Rust |
| Journal folder | `%APPDATA%\my-journal` | `%APPDATA%\com.myjournal.rust` |
| Backups | Same file format: export from one, import in the other | |
| Platforms built | Windows, Mac | Windows only |
| Page engine | The Chromium version shipped with the app | The computer's WebView2, updated by Windows |

## How this was measured

- Computer: Intel Core i5-13400F, 16 GB of memory, Windows 11 Home. Node.js 24.13.0, rustc 1.101.0.
- `node scripts/compare.cjs <Electron exe> <Rust exe>` measured the **Running** table. Each app got its own temporary journal with 200 movies.
- Start time is the median of 10 starts, after one earlier run to create the journal. It is measured with a debugger attached, the same way for both. These are warm starts: the first start after turning the computer on will be slower.
- Reading the journal is the median over those starts of the average of 50 reads, from the page's request to its answer.
- Memory and processor use are the median of 3 runs without a debugger: memory after 50 seconds, processor use over the last 30 of them. All of each app's processes are added together, including WebView2's.
- Results will vary between computers and WebView2 versions.
