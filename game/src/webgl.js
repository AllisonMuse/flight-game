// A minimal hand-written WebGL renderer: one flat-shaded, vertex-colour shader,
// a small mat4 library, and mesh builders that turn boxes, prisms, cylinders,
// cones, tori and terrain grids into triangle soup with face normals.
// No libraries, no network, no textures — colour and fog carry the look.

const VERT = `
attribute vec3 aPos;
attribute vec3 aCol;
attribute vec3 aNor;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform vec3 uSunDir;
uniform float uAmbient;
varying vec3 vCol;
varying float vFog;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uView * world;
  gl_Position = uProj * view;
  float lit = uAmbient + (1.0 - uAmbient) * max(dot(normalize(aNor), normalize(uSunDir)), 0.0);
  vCol = aCol * lit;
  vFog = -view.z;
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
varying vec3 vCol;
varying float vFog;
void main() {
  float f = clamp((vFog - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
  gl_FragColor = vec4(mix(vCol, uFogColor, f), 1.0);
}
`;

export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const o = new Float32Array(16);
  o[0] = f / aspect;
  o[5] = f;
  o[10] = (far + near) / (near - far);
  o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}

function vec3Normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function mat4LookAt(eye, target, up) {
  const z = vec3Normalize(vec3Sub(eye, target));
  const x = vec3Normalize(vec3Cross(up, z));
  const y = vec3Cross(z, x);
  const o = mat4Identity();
  o[0] = x[0]; o[4] = x[1]; o[8] = x[2];
  o[1] = y[0]; o[5] = y[1]; o[9] = y[2];
  o[2] = z[0]; o[6] = z[1]; o[10] = z[2];
  o[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  o[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  o[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  return o;
}

export function mat4Translate(x, y, z) {
  const o = mat4Identity();
  o[12] = x; o[13] = y; o[14] = z;
  return o;
}

export function mat4Scale(x, y, z) {
  const o = mat4Identity();
  o[0] = x; o[5] = y; o[10] = z;
  return o;
}

export function mat4RotateX(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const o = mat4Identity();
  o[5] = c; o[6] = s; o[9] = -s; o[10] = c;
  return o;
}

export function mat4RotateY(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const o = mat4Identity();
  o[0] = c; o[2] = -s; o[8] = s; o[10] = c;
  return o;
}

export function mat4RotateZ(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const o = mat4Identity();
  o[0] = c; o[1] = s; o[4] = -s; o[5] = c;
  return o;
}

// Compose a model matrix from position + yaw/pitch/roll (radians, Y-up, yaw about Y).
export function mat4FromPose(x, y, z, yaw, pitch, roll) {
  let m = mat4Translate(x, y, z);
  m = mat4Multiply(m, mat4RotateY(yaw));
  m = mat4Multiply(m, mat4RotateX(pitch));
  m = mat4Multiply(m, mat4RotateZ(roll));
  return m;
}

// ---- Mesh building: push triangles into a Geometry accumulator. ----

export class Geometry {
  constructor() {
    this.pos = [];
    this.col = [];
    this.nor = [];
  }

  tri(a, b, c, color) {
    const u = vec3Sub(b, a);
    const v = vec3Sub(c, a);
    const n = vec3Normalize(vec3Cross(u, v));
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(color[0], color[1], color[2]);
      this.nor.push(n[0], n[1], n[2]);
    }
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  // Axis-aligned box centred at (cx,cy,cz) with size (w,h,d).
  box(cx, cy, cz, w, h, d, color) {
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const y0 = cy - h / 2, y1 = cy + h / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color); // top
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color); // bottom
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); // front
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color); // back
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color); // right
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color); // left
  }

  // Wedge: a box with a sloped top, sloping from height h0 at z0 to h1 at z1.
  wedge(cx, cy, cz, w, h0, h1, d, color) {
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;
    this.quad([x0, cy + h1, z1], [x1, cy + h1, z1], [x1, cy + h0, z0], [x0, cy + h0, z0], color);
    this.quad([x0, cy, z0], [x1, cy, z0], [x1, cy, z1], [x0, cy, z1], color);
    this.quad([x0, cy, z1], [x1, cy, z1], [x1, cy + h1, z1], [x0, cy + h1, z1], color);
    this.quad([x1, cy, z0], [x0, cy, z0], [x0, cy + h0, z0], [x1, cy + h0, z0], color);
    this.quad([x1, cy, z1], [x1, cy, z0], [x1, cy + h0, z0], [x1, cy + h1, z1], color);
    this.quad([x0, cy, z0], [x0, cy, z1], [x0, cy + h1, z1], [x0, cy + h0, z0], color);
  }

  // Vertical cylinder (axis Y) centred at (cx,cy,cz).
  cylinder(cx, cy, cz, r, h, segments, color) {
    const y0 = cy - h / 2, y1 = cy + h / 2;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
      const p1 = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
      const p2 = [cx + Math.cos(a1) * r, y1, cz + Math.sin(a1) * r];
      const p3 = [cx + Math.cos(a0) * r, y1, cz + Math.sin(a0) * r];
      this.quad(p0, p1, p2, p3, color);
      this.tri([cx, y1, cz], p3, p2, color);
      this.tri([cx, y0, cz], p1, p0, color);
    }
  }

  // Cone pointing up, base at cy.
  cone(cx, cy, cz, r, h, segments, color) {
    const tip = [cx, cy + h, cz];
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r];
      const p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
      this.tri(p0, p1, tip, color);
      this.tri([cx, cy, cz], p1, p0, color);
    }
  }

  // Torus in the XZ... no — a ring standing upright in the XY plane, centred at
  // (cx,cy,cz), facing +Z. Used for the glowing target gates.
  torus(cx, cy, cz, R, r, segments, color) {
    const tubeSegs = 8;
    const ringPoint = (i, j) => {
      const a = (i / segments) * Math.PI * 2;
      const b = (j / tubeSegs) * Math.PI * 2;
      return [
        cx + (R + r * Math.cos(b)) * Math.cos(a),
        cy + (R + r * Math.cos(b)) * Math.sin(a),
        cz + r * Math.sin(b),
      ];
    };
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < tubeSegs; j++) {
        const p00 = ringPoint(i, j);
        const p10 = ringPoint(i + 1, j);
        const p11 = ringPoint(i + 1, j + 1);
        const p01 = ringPoint(i, j + 1);
        this.quad(p00, p10, p11, p01, color);
      }
    }
  }

  // Heightfield grid over [x0,x1] x [z0,z1]; heightFn(x,z) and colorFn(x,z,h).
  terrain(x0, z0, x1, z1, steps, heightFn, colorFn) {
    const dx = (x1 - x0) / steps;
    const dz = (z1 - z0) / steps;
    const h = [];
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= steps; i++) {
        h.push(heightFn(x0 + i * dx, z0 + j * dz));
      }
    }
    const at = (i, j) => h[j * (steps + 1) + i];
    for (let j = 0; j < steps; j++) {
      for (let i = 0; i < steps; i++) {
        const xA = x0 + i * dx, zA = z0 + j * dz;
        const xB = xA + dx, zB = zA + dz;
        const hA = at(i, j), hB = at(i + 1, j), hC = at(i + 1, j + 1), hD = at(i, j + 1);
        const hm = (hA + hB + hC + hD) / 4;
        const col = colorFn((xA + xB) / 2, (zA + zB) / 2, hm);
        this.tri([xA, hA, zA], [xB, hB, zA], [xB, hC, zB], col);
        this.tri([xA, hA, zA], [xB, hC, zB], [xA, hD, zB], col);
      }
    }
  }

  get count() {
    return this.pos.length / 3;
  }
}

// ---- Renderer: compile the shader, upload a Geometry, draw it. ----

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL is not available in this browser');
    this.gl = gl;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, VERT);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, FRAG);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('shader link failed: ' + gl.getProgramInfoLog(prog));
    }
    gl.useProgram(prog);
    this.prog = prog;
    this.loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aCol: gl.getAttribLocation(prog, 'aCol'),
      aNor: gl.getAttribLocation(prog, 'aNor'),
      uProj: gl.getUniformLocation(prog, 'uProj'),
      uView: gl.getUniformLocation(prog, 'uView'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uSunDir: gl.getUniformLocation(prog, 'uSunDir'),
      uAmbient: gl.getUniformLocation(prog, 'uAmbient'),
      uFogColor: gl.getUniformLocation(prog, 'uFogColor'),
      uFogRange: gl.getUniformLocation(prog, 'uFogRange'),
    };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    this.meshes = new Map();
  }

  upload(name, geometry) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const data = new Float32Array(
      geometry.pos.length + geometry.col.length + geometry.nor.length,
    );
    data.set(geometry.pos, 0);
    data.set(geometry.col, geometry.pos.length);
    data.set(geometry.nor, geometry.pos.length + geometry.col.length);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const mesh = { buf, count: geometry.count, posOff: 0, colOff: geometry.pos.length * 4, norOff: (geometry.pos.length + geometry.col.length) * 4 };
    this.meshes.set(name, mesh);
    return mesh;
  }

  resize() {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 800;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    return { w: this.canvas.width, h: this.canvas.height };
  }

  begin(sky, fogColor, fogNear, fogFar, sunDir, ambient) {
    const gl = this.gl;
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(this.loc.uFogColor, fogColor);
    gl.uniform2f(this.loc.uFogRange, fogNear, fogFar);
    gl.uniform3fv(this.loc.uSunDir, sunDir);
    gl.uniform1f(this.loc.uAmbient, ambient);
  }

  setCamera(proj, view) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.loc.uProj, false, proj);
    gl.uniformMatrix4fv(this.loc.uView, false, view);
  }

  draw(name, model) {
    const gl = this.gl;
    const mesh = this.meshes.get(name);
    if (!mesh) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 0, mesh.posOff);
    gl.enableVertexAttribArray(this.loc.aCol);
    gl.vertexAttribPointer(this.loc.aCol, 3, gl.FLOAT, false, 0, mesh.colOff);
    gl.enableVertexAttribArray(this.loc.aNor);
    gl.vertexAttribPointer(this.loc.aNor, 3, gl.FLOAT, false, 0, mesh.norOff);
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
}
