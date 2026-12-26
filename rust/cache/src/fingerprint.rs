// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The source fingerprint the viewer keys its cache by: a port of
//! `computeSourceFingerprint` (`packages/cache/src/source-fingerprint.ts`,
//! which says what it does and does not prove). Same windows, same length
//! prefix, same xxhash64, so a prebuilt entry can be filed under the key the
//! viewer will ask for.

use std::hash::Hasher;

use twox_hash::XxHash64;

const HEAD_TAIL_BYTES: usize = 64 * 1024;
const INTERIOR_WINDOW_BYTES: usize = 4 * 1024;
const INTERIOR_WINDOWS: usize = 8;

/// Lowercase hex without leading zeros, as `bigint.toString(16)` spells it.
pub fn source_fingerprint(source: &[u8]) -> String {
    let len = source.len();
    let mut hash = XxHash64::with_seed(0);
    hash.write(&(len as u64).to_le_bytes());
    hash.write(&source[..HEAD_TAIL_BYTES.min(len)]);
    if len > HEAD_TAIL_BYTES {
        hash.write(&source[HEAD_TAIL_BYTES.max(len - HEAD_TAIL_BYTES)..]);
    }
    for window in 1..=INTERIOR_WINDOWS {
        // u128: `len * window` stays exact for any file size.
        let center = (len as u128 * window as u128 / (INTERIOR_WINDOWS as u128 + 1)) as usize;
        let start = center
            .saturating_sub(INTERIOR_WINDOW_BYTES / 2)
            .min(len.saturating_sub(INTERIOR_WINDOW_BYTES));
        hash.write(&source[start..(start + INTERIOR_WINDOW_BYTES).min(len)]);
    }
    format!("{:x}", hash.finish())
}

#[cfg(test)]
mod tests {
    use super::source_fingerprint;

    fn pattern(len: usize) -> Vec<u8> {
        (0..len).map(|i| ((i * 31 + (i >> 8) * 7) & 0xff) as u8).collect()
    }

    /// Values of `computeSourceFingerprint` over the same bytes.
    #[test]
    fn matches_the_typescript_fingerprint() {
        for (len, expected) in EXPECTED {
            assert_eq!(source_fingerprint(&pattern(len)), expected, "{len} bytes");
        }
    }

    const EXPECTED: [(usize, &str); 5] = [
        (0, "34c96acdcadb1bbb"),
        (100, "1340fa03262463fd"),
        (65536, "579580ad9b71cd7c"),
        (70000, "3ea2b15364ddadb8"),
        (1_000_003, "4303b31bb068e494"),
    ];
}
