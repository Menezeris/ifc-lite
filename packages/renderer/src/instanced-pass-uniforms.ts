/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The uniform row of the TRANSPARENT instanced sub-pass, in a buffer of its own.
 *
 * The opaque instanced pass and the transparent sub-pass are recorded into one
 * command encoder, and `queue.writeBuffer` lands before the whole submission
 * runs. With one shared buffer the flags written last (the transparent
 * sub-pass) reached both draws: the opaque pass then drew exactly the
 * occurrences X-Ray had faded, solid, and dropped the ones left solid, so an
 * instanced facade never faded.
 */
export class InstancedTransparentUniforms {
  private buffer: GPUBuffer | null = null;
  private bindGroup: GPUBindGroup | null = null;

  constructor(private readonly device: GPUDevice, private readonly layout: GPUBindGroupLayout, private readonly size: number) {}

  /** The buffer to write this frame's row into; created by the first frame that fades an occurrence. */
  target(): GPUBuffer {
    return (this.buffer ??= this.device.createBuffer({
      label: 'instanced-transparent-uniforms', size: this.size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }));
  }

  group(): GPUBindGroup {
    return (this.bindGroup ??= this.device.createBindGroup({ layout: this.layout, entries: [{ binding: 0, resource: { buffer: this.target() } }] }));
  }

  destroy(): void {
    this.buffer?.destroy();
    this.buffer = null;
    this.bindGroup = null;
  }
}
