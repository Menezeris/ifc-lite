/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Draws an equirectangular picture from inside its sphere with one WebGL shader (AIM D-452), as the host does with the photo
 * beside the model (AIM D-371), so no 3D library loads for a photo. The view is that of the 3D camera (photoCamera.ts).
 */

import type { PhotoPose } from './photoCamera.js';

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 place;
void main() { place = corner; gl_Position = vec4(corner, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
const float PI = 3.14159265358979;
in vec2 place;
uniform sampler2D picture;
uniform vec2 halfView;
uniform vec2 look;
out vec4 color;
void main() {
  vec2 ray = place * halfView;
  float ahead = cos(look.y) - ray.y * sin(look.y);
  float above = sin(look.y) + ray.y * cos(look.y);
  float longitude = look.x + atan(ray.x, ahead);
  float latitude = atan(above, length(vec2(ray.x, ahead)));
  color = texture(picture, vec2(longitude / (2.0 * PI) + 0.5, 0.5 - latitude / PI));
}`;

const CORNERS = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

export interface SpherePainter {
  /** `heading` = the yaw of the middle column of the photo. */
  draw: (pose: PhotoPose, heading: number, size: { width: number; height: number }) => void;
  dispose: () => void;
}

function programOf(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** A phone's graphics may take a smaller picture than the photo has. */
async function fitting(blob: Blob, limit: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  const scale = limit / Math.max(full.width, full.height);
  if (scale >= 1) return full;
  const size = { resizeWidth: Math.floor(full.width * scale), resizeHeight: Math.floor(full.height * scale) };
  const small = await createImageBitmap(full, size);
  full.close();
  return small;
}

/** Null when the browser draws no WebGL 2; the caller then shows the flat picture. */
export async function spherePainter(canvas: HTMLCanvasElement, blob: Blob): Promise<SpherePainter | null> {
  const gl = canvas.getContext('webgl2', { antialias: false });
  const program = gl && programOf(gl);
  if (!gl || !program) return null;
  const picture = await fitting(blob, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  // Without smaller copies of the picture there is no seam where its left and right edges meet.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
  picture.close();

  const halfView = gl.getUniformLocation(program, 'halfView');
  const look = gl.getUniformLocation(program, 'look');
  return {
    draw: (pose, heading, size) => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(size.width * ratio));
      canvas.height = Math.max(1, Math.round(size.height * ratio));
      const half = Math.tan(pose.fov / 2);
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(halfView, half * (canvas.width / canvas.height), half);
      gl.uniform2f(look, heading - pose.yaw, pose.pitch);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // A browser keeps only a few such canvases alive, so the memory goes back at once. A canvas still in the page is only being
    // set up again (React's strict mode) and has one context for good, so losing it would leave the next painter a dead one.
    dispose: () => {
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
