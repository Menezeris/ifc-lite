// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! `ifc-build-cache`: build the browser-readable `.ifclite` cache of one IFC
//! file natively (#9584). A thin CLI over
//! [`ifc_lite_cache::build_cache_to_path`]: the output streams to disk, is
//! byte-identical to the in-memory writer's, and appears atomically.
//!
//! Prints the build's stats as one JSON object on stdout.

use std::fs::File;
use std::path::PathBuf;
use std::process::ExitCode;

use ifc_lite_cache::{
    build_cache_to_path, source_fingerprint, CacheOptions, CacheStats, FrameChoice, TessellationQuality, FORMAT_VERSION,
};

// >>> AIM-FORK: see the `mimalloc` dependency in Cargo.toml (AIM D-387)
#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;
// <<< AIM-FORK

const USAGE: &str = "\
usage: ifc-build-cache [options] <input.ifc> <output.ifclite>

Builds the @ifc-lite/cache binary cache (format v{VERSION}) of an IFC STEP
file. The output is written to a temporary file beside it and renamed into
place, so it is either complete or untouched.

options:
  --no-geometry       write the data sections only (includeGeometry: false)
  --omit-source-hash  store a zero source hash and flag it unset
                      (omitSourceHash: true)
  --no-compress       store every geometry chunk raw
                      (compressGeometryChunks: false)
  --quality <tier>    curve density: lowest, low, medium (default), high,
                      highest
  --skip-small-cuts   leave out boolean cuts too small to see
  --frame <frame>     site (default): relative to the IfcSite placement;
                      world: world axes, as the browser meshes;
                      x,y,z: world axes relative to this point in metres,
                      the shared origin of a federation
  -V, --version       print the crate and cache format versions
  -h, --help          print this help";

enum Command {
    Build(Args),
    Help,
    Version,
}

struct Args {
    input: PathBuf,
    output: PathBuf,
    options: CacheOptions,
}

fn parse(mut args: impl Iterator<Item = String>) -> Result<Command, String> {
    let mut options = CacheOptions::default();
    let mut paths = Vec::new();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "-V" | "--version" => return Ok(Command::Version),
            "--no-geometry" => options.include_geometry = false,
            "--omit-source-hash" => options.omit_source_hash = true,
            "--no-compress" => options.compress_geometry_chunks = false,
            "--skip-small-cuts" => options.skip_small_cuts = true,
            "--quality" => {
                let tier = args.next().ok_or("--quality needs a value")?;
                options.quality = TessellationQuality::parse_label(&tier).ok_or(format!("unknown quality {tier}"))?;
            }
            "--frame" => options.frame = frame(&args.next().ok_or("--frame needs a value")?)?,
            flag if flag.starts_with('-') && flag != "-" => return Err(format!("unknown option {flag}")),
            path => paths.push(PathBuf::from(path)),
        }
    }
    match <[PathBuf; 2]>::try_from(paths) {
        Ok([input, output]) => Ok(Command::Build(Args { input, output, options })),
        Err(paths) => Err(format!("expected an input and an output path, got {}", paths.len())),
    }
}

fn frame(value: &str) -> Result<FrameChoice, String> {
    match value {
        "site" => return Ok(FrameChoice::SiteFirst),
        "world" => return Ok(FrameChoice::World),
        _ => {}
    }
    let axes: Vec<f64> = value.split(',').filter_map(|axis| axis.trim().parse().ok()).filter(|v: &f64| v.is_finite()).collect();
    match (<[f64; 3]>::try_from(axes), value.split(',').count()) {
        (Ok(anchor), 3) => Ok(FrameChoice::Anchor(anchor)),
        _ => Err(format!("unknown frame {value}")),
    }
}

/// `fingerprint` and `rtcOffset` are what a prebuilt entry is filed under in
/// the viewer's cache.
fn json(stats: &CacheStats, fingerprint: &str) -> String {
    let rtc = stats.rtc_offset.map_or_else(|| "null".to_owned(), |[x, y, z]| format!("[{x:?},{y:?},{z:?}]"));
    format!(
        concat!(
            r#"{{"formatVersion":{},"entityCount":{},"entityRows":{},"meshCount":{},"skippedMeshes":{},"#,
            r#""chunkCount":{},"totalVertices":{},"totalTriangles":{},"cacheBytes":{},"#,
            r#""chunkCells":{},"peakOpenChunkBytes":{},"#,
            r#""rtcOffset":{},"fingerprint":"{}"}}"#
        ),
        FORMAT_VERSION,
        stats.entity_count,
        stats.entity_rows,
        stats.mesh_count,
        stats.skipped_meshes,
        stats.chunk_count,
        stats.total_vertices,
        stats.total_triangles,
        stats.cache_bytes,
        stats.chunk_cells,
        stats.peak_open_chunk_bytes,
        rtc,
        fingerprint,
    )
}

fn run(args: Args) -> Result<(CacheStats, String), String> {
    let input = args.input.display();
    let file = File::open(&args.input).map_err(|error| format!("open {input}: {error}"))?;
    let length = file.metadata().map_err(|error| format!("stat {input}: {error}"))?.len();
    // Mapped, not read: the source pages are file-backed and reclaimable
    // instead of a heap copy. That bounds nothing by itself; what bounds the
    // geometry the writer holds is the open-chunk set (see `CacheStats`).
    // An empty file cannot be mapped on every platform, and needs no map.
    let map = if length == 0 {
        None
    } else {
        // SAFETY: the map is read-only and lives until the build returns. A
        // concurrent truncation of the input by another process could fault
        // the read; the same holds for any reader of a file being rewritten.
        Some(unsafe { memmap2::Mmap::map(&file) }.map_err(|error| format!("map {input}: {error}"))?)
    };
    let source: &[u8] = map.as_deref().unwrap_or(&[]);
    let stats = build_cache_to_path(source, &args.output, args.options).map_err(|error| error.to_string())?;
    Ok((stats, source_fingerprint(source)))
}

fn main() -> ExitCode {
    let usage = USAGE.replace("{VERSION}", &FORMAT_VERSION.to_string());
    match parse(std::env::args().skip(1)) {
        Ok(Command::Help) => {
            println!("{usage}");
            ExitCode::SUCCESS
        }
        Ok(Command::Version) => {
            println!("ifc-build-cache {} (format v{FORMAT_VERSION})", env!("CARGO_PKG_VERSION"));
            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("ifc-build-cache: {message}\n\n{usage}");
            ExitCode::from(2)
        }
        Ok(Command::Build(args)) => match run(args) {
            Ok((stats, fingerprint)) => {
                println!("{}", json(&stats, &fingerprint));
                ExitCode::SUCCESS
            }
            Err(message) => {
                eprintln!("ifc-build-cache: {message}");
                ExitCode::FAILURE
            }
        },
    }
}
