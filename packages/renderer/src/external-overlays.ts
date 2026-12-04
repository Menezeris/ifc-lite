/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM-FORK: external-overlay hook (upstream-PR candidate).
 *
 * Lets app-level packages (e.g. @ifc-lite/drawing-underlay) composite
 * self-contained pipelines into the main blended pass without forking
 * renderer internals. Kept in its own module so `renderer.ts` carries only
 * one-line wiring (see docs/FORK_MAINTENANCE.md).
 */

import type { RenderPipeline } from './pipeline.js';

/**
 * A self-contained overlay pipeline registered via
 * `Renderer.registerExternalOverlay`, drawn inside the main blended pass,
 * beneath the symbolic annotation layer. Implementations must be
 * pass-compatible (build them from `Renderer.getOverlayPassDescriptor()`).
 */
export interface ExternalOverlay {
    hasGeometry(): boolean;
    render(pass: GPURenderPassEncoder, viewProj: Float32Array): void;
}

/** The attachment shape of the main blended pass (see `overlayPassDescriptor`). */
export interface OverlayPassDescriptor {
    device: GPUDevice;
    format: GPUTextureFormat;
    sampleCount: number;
    depthFormat: GPUTextureFormat;
    extraColorTargets: GPUColorTargetState[];
}

/** Keyed registry; re-registering an id replaces the overlay (the caller owns destroying the old one). */
export class ExternalOverlayRegistry {
    private readonly overlays = new Map<string, ExternalOverlay>();

    set(id: string, overlay: ExternalOverlay): void {
        this.overlays.set(id, overlay);
    }

    /** True when an overlay was removed. */
    delete(id: string): boolean {
        return this.overlays.delete(id);
    }

    /** Draw every overlay that has geometry, beneath every annotation / section overlay. */
    draw(pass: GPURenderPassEncoder, viewProj: Float32Array): void {
        for (const overlay of this.overlays.values()) {
            if (overlay.hasGeometry()) overlay.render(pass, viewProj);
        }
    }
}

/**
 * Device, the pass's colour format (the scene target, which is HDR when the
 * raster resolve is on), MSAA sample count, depth format, and the extra
 * (write-masked) picker color target every pipeline in the pass must declare.
 * `null` until the renderer is initialised.
 */
export function overlayPassDescriptor(device: GPUDevice, pipeline: RenderPipeline | null): OverlayPassDescriptor | null {
    if (!pipeline) return null;
    const base = pipeline.getStreamBase();
    return {
        device,
        format: base.colorFormat,
        sampleCount: base.sampleCount,
        depthFormat: base.depthFormat,
        // The objectId picker slot; write-masked off so overlay draws
        // never clobber picking of the geometry underneath.
        extraColorTargets: [{ format: 'rgba8unorm', writeMask: 0 }],
    };
}
