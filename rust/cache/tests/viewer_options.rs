// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The options a host sets to get the entry its viewer would have built
//! itself: the frame, the curve density and the small-cut skip. A prebuilt
//! entry is only served when all three match the viewer's load settings.

use std::path::{Path, PathBuf};

use ifc_lite_cache::{build_cache, CacheOptions, CacheStats, FrameChoice, TessellationQuality};

fn sample(path: &str) -> Vec<u8> {
    let path: PathBuf = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").join(path);
    std::fs::read(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

fn stats(source: &[u8], options: CacheOptions) -> CacheStats {
    build_cache(source, options).unwrap().1
}

#[test]
fn an_anchor_is_the_offset_the_cache_reports_and_changes_no_mesh_count() {
    let source = sample("rust/cache/tests/fixtures/rotated_site_90.ifc");
    let world = stats(&source, CacheOptions { frame: FrameChoice::World, ..CacheOptions::default() });
    let anchor = [1200.5, -30.25, 4.0];
    let anchored = stats(&source, CacheOptions { frame: FrameChoice::Anchor(anchor), ..CacheOptions::default() });
    assert_eq!(anchored.rtc_offset, Some(anchor));
    assert_eq!(anchored.mesh_count, world.mesh_count);
    assert_eq!(anchored.total_triangles, world.total_triangles);
}

#[test]
fn the_world_frame_ignores_the_site_placement_the_default_subtracts() {
    // A site 500 m from the origin: the native selection subtracts it, the
    // browser's detector sees nothing large enough to subtract.
    let far = String::from_utf8(sample("rust/cache/tests/fixtures/rotated_site_90.ifc")).unwrap();
    let source = far.replace("((1000000.,2000000.,0.))", "((500.,0.,0.))").into_bytes();
    let site = stats(&source, CacheOptions::default());
    let world = stats(&source, CacheOptions { frame: FrameChoice::World, ..CacheOptions::default() });
    assert_eq!(site.rtc_offset, Some([500.0, 0.0, 0.0]));
    assert_eq!(world.rtc_offset, None);
}

#[test]
fn quality_reaches_the_mesher() {
    let source = sample("rust/geometry/tests/fixtures/swept_disk_composite_arc_ubar.ifc");
    let of = |quality| stats(&source, CacheOptions { quality, ..CacheOptions::default() }).total_triangles;
    assert!(of(TessellationQuality::Lowest) < of(TessellationQuality::Highest));
}
