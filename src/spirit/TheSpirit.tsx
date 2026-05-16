// @ts-nocheck
'use client'

import type { CSSProperties, FC, RefObject } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { motion } from 'motion/react'
import { createPortal } from 'react-dom'
import * as THREE from 'three'

// Stubbed for standalone use outside Staxel monorepo.
// The portal container falls back to document.body when this returns null.
const usePhysicalViewportContainer = (): HTMLElement | null => null
const cn = (...args: Array<string | undefined | false | null>): string =>
  args.filter(Boolean).join(' ')

interface PointerPosition {
  x: number | null
  y: number | null
}

interface TheSpiritSettings {
  textureWidth: number
  textureHeight: number

  useTriangleParticles: boolean
  followMouse: boolean
  idleNdcX: number
  idleNdcY: number
  speed: number
  dieSpeed: number
  radius: number
  idleRadius: number
  curlSize: number
  attraction: number
  idleAttraction: number

  backgroundColor: string
  color1: string
  color2: string

  fogDensity: number
  pointSize: number
  cloudShape: 'sphere' | 'heart' | 'cube'
  particleShape: 'circle' | 'heart' | 'star'
}

interface TheSpiritProps {
  pointerPositionRef?: RefObject<PointerPosition>
  settings?: Partial<TheSpiritSettings>
  className?: string
  opacity?: number
  style?: CSSProperties
}

const DEFAULT_SETTINGS: TheSpiritSettings = {
  textureWidth: 256,
  textureHeight: 256,

  useTriangleParticles: false,
  followMouse: true,
  idleNdcX: 0,
  idleNdcY: -0.6,
  speed: 1,
  dieSpeed: 0.015,
  radius: 0.8,
  idleRadius: 2.5,
  curlSize: 0.02,
  attraction: 1,
  idleAttraction: 0.2,

  backgroundColor: '#343434',
  color1: '#4e4c4c',
  color2: '#fbfbfb',

  fogDensity: 0.001,
  pointSize: 5000,
  cloudShape: 'sphere',
  particleShape: 'circle',
}

const quadVertexShader = /* glsl */ `
precision highp float;

attribute vec3 position;

void main() {
  gl_Position = vec4(position, 1.0);
}
`

const copyFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 resolution;
uniform sampler2D texture;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  gl_FragColor = texture2D(texture, uv);
}
`

const simplexNoiseDerivatives4 = /* glsl */ `
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
float permute(float x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float taylorInvSqrt(float r) { return 1.79284291400159 - 0.85373472095314 * r; }

vec4 grad4(float j, vec4 ip) {
  const vec4 ones = vec4(1.0, 1.0, 1.0, -1.0);
  vec4 p, s;
  p.xyz = floor(fract(vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
  p.w = 1.5 - dot(abs(p.xyz), ones.xyz);
  s = vec4(lessThan(p, vec4(0.0)));
  p.xyz = p.xyz + (s.xyz * 2.0 - 1.0) * s.www;
  return p;
}

#define F4 0.309016994374947451

vec4 simplexNoiseDerivatives(vec4 v) {
  const vec4 C = vec4(0.138196601125011, 0.276393202250021, 0.414589803375032, -0.447213595499958);
  vec4 i = floor(v + dot(v, vec4(F4)));
  vec4 x0 = v - i + dot(i, C.xxxx);

  vec4 i0;
  vec3 isX = step(x0.yzw, x0.xxx);
  vec3 isYZ = step(x0.zww, x0.yyz);
  i0.x = isX.x + isX.y + isX.z;
  i0.yzw = 1.0 - isX;
  i0.y += isYZ.x + isYZ.y;
  i0.zw += 1.0 - isYZ.xy;
  i0.z += isYZ.z;
  i0.w += 1.0 - isYZ.z;

  vec4 i3 = clamp(i0, 0.0, 1.0);
  vec4 i2 = clamp(i0 - 1.0, 0.0, 1.0);
  vec4 i1 = clamp(i0 - 2.0, 0.0, 1.0);

  vec4 x1 = x0 - i1 + C.xxxx;
  vec4 x2 = x0 - i2 + C.yyyy;
  vec4 x3 = x0 - i3 + C.zzzz;
  vec4 x4 = x0 + C.wwww;

  i = mod289(i);
  float j0 = permute(permute(permute(permute(i.w) + i.z) + i.y) + i.x);
  vec4 j1 = permute(permute(permute(permute(i.w + vec4(i1.w, i2.w, i3.w, 1.0)) + i.z + vec4(i1.z, i2.z, i3.z, 1.0)) + i.y + vec4(i1.y, i2.y, i3.y, 1.0)) + i.x + vec4(i1.x, i2.x, i3.x, 1.0));

  vec4 ip = vec4(1.0 / 294.0, 1.0 / 49.0, 1.0 / 7.0, 0.0);

  vec4 p0 = grad4(j0, ip);
  vec4 p1 = grad4(j1.x, ip);
  vec4 p2 = grad4(j1.y, ip);
  vec4 p3 = grad4(j1.z, ip);
  vec4 p4 = grad4(j1.w, ip);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  p4 *= taylorInvSqrt(dot(p4, p4));

  vec3 values0 = vec3(dot(p0, x0), dot(p1, x1), dot(p2, x2));
  vec2 values1 = vec2(dot(p3, x3), dot(p4, x4));

  vec3 m0 = max(0.5 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec2 m1 = max(0.5 - vec2(dot(x3, x3), dot(x4, x4)), 0.0);

  vec3 temp0 = -6.0 * m0 * m0 * values0;
  vec2 temp1 = -6.0 * m1 * m1 * values1;

  vec3 mmm0 = m0 * m0 * m0;
  vec2 mmm1 = m1 * m1 * m1;

  float dx = temp0[0] * x0.x + temp0[1] * x1.x + temp0[2] * x2.x + temp1[0] * x3.x + temp1[1] * x4.x + mmm0[0] * p0.x + mmm0[1] * p1.x + mmm0[2] * p2.x + mmm1[0] * p3.x + mmm1[1] * p4.x;
  float dy = temp0[0] * x0.y + temp0[1] * x1.y + temp0[2] * x2.y + temp1[0] * x3.y + temp1[1] * x4.y + mmm0[0] * p0.y + mmm0[1] * p1.y + mmm0[2] * p2.y + mmm1[0] * p3.y + mmm1[1] * p4.y;
  float dz = temp0[0] * x0.z + temp0[1] * x1.z + temp0[2] * x2.z + temp1[0] * x3.z + temp1[1] * x4.z + mmm0[0] * p0.z + mmm0[1] * p1.z + mmm0[2] * p2.z + mmm1[0] * p3.z + mmm1[1] * p4.z;
  float dw = temp0[0] * x0.w + temp0[1] * x1.w + temp0[2] * x2.w + temp1[0] * x3.w + temp1[1] * x4.w + mmm0[0] * p0.w + mmm0[1] * p1.w + mmm0[2] * p2.w + mmm1[0] * p3.w + mmm1[1] * p4.w;

  return vec4(dx, dy, dz, dw) * 49.0;
}
`

const curl4 = /* glsl */ `
${simplexNoiseDerivatives4}

vec3 curl(in vec3 p, in float noiseTime, in float persistence) {
  vec4 xNoisePotentialDerivatives = vec4(0.0);
  vec4 yNoisePotentialDerivatives = vec4(0.0);
  vec4 zNoisePotentialDerivatives = vec4(0.0);

  for (int i = 0; i < 3; ++i) {
    float twoPowI = pow(2.0, float(i));
    float scale = 0.5 * twoPowI * pow(persistence, float(i));

    xNoisePotentialDerivatives += simplexNoiseDerivatives(vec4(p * twoPowI, noiseTime)) * scale;
    yNoisePotentialDerivatives += simplexNoiseDerivatives(vec4((p + vec3(123.4, 129845.6, -1239.1)) * twoPowI, noiseTime)) * scale;
    zNoisePotentialDerivatives += simplexNoiseDerivatives(vec4((p + vec3(-9519.0, 9051.0, -123.0)) * twoPowI, noiseTime)) * scale;
  }

  return vec3(
    zNoisePotentialDerivatives[1] - yNoisePotentialDerivatives[2],
    xNoisePotentialDerivatives[2] - zNoisePotentialDerivatives[0],
    yNoisePotentialDerivatives[0] - xNoisePotentialDerivatives[1]
  );
}
`

const positionFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 resolution;
uniform sampler2D texturePosition;
uniform sampler2D textureDefaultPosition;
uniform float time;
uniform float speed;
uniform float dieSpeed;
uniform float radius;
uniform float curlSize;
uniform float attraction;
uniform float initAnimation;
uniform vec3 mouse3d;

${curl4}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;

  vec4 positionInfo = texture2D(texturePosition, uv);
  vec3 position = mix(vec3(0.0, -200.0, 0.0), positionInfo.xyz, smoothstep(0.0, 0.3, initAnimation));
  float life = positionInfo.a - dieSpeed;

  vec3 followPosition = mix(vec3(0.0, -(1.0 - initAnimation) * 200.0, 0.0), mouse3d, smoothstep(0.2, 0.7, initAnimation));

  if (life < 0.0) {
    positionInfo = texture2D(textureDefaultPosition, uv);
    position = positionInfo.xyz * (1.0 + sin(time * 15.0) * 0.2 + (1.0 - initAnimation)) * 0.4 * radius;
    position += followPosition;
    life = 0.5 + fract(positionInfo.w * 21.4131 + time);
  } else {
    // Read default position to maintain shape
    vec4 defPosInfo = texture2D(textureDefaultPosition, uv);
    vec3 shapeOffset = defPosInfo.xyz * 0.4 * radius;
    vec3 target = followPosition + shapeOffset;

    vec3 delta = target - position;
    position += delta * (0.005 + life * 0.01) * attraction * (1.0 - smoothstep(50.0, 350.0, length(delta))) * speed;
    position += curl(position * curlSize, time, 0.1 + (1.0 - life) * 0.1) * speed;
  }

  gl_FragColor = vec4(position, life);
}
`

const particlesVertexShader = /* glsl */ `
precision highp float;

uniform sampler2D texturePosition;
uniform float pointSize;

varying float vLife;

void main() {
  vec4 positionInfo = texture2D(texturePosition, position.xy);
  vec4 worldPosition = modelMatrix * vec4(positionInfo.xyz, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;

  vLife = positionInfo.w;
  gl_PointSize = (pointSize / max(1.0, length(mvPosition.xyz))) * smoothstep(0.0, 0.2, positionInfo.w);
  gl_Position = projectionMatrix * mvPosition;
}
`

const particlesFragmentShader = /* glsl */ `
precision highp float;

varying float vLife;
uniform vec3 color1;
uniform vec3 color2;
uniform int uParticleShape; // 0: circle, 1: heart, 2: star

float sdStar5(in vec2 p, in float r, in float rf) {
  const vec2 k1 = vec2(0.809016994375, -0.587785252292);
  const vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
    vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0, 1);
    float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

void main() {
  vec2 p = gl_PointCoord - vec2(0.5);
  float alpha = 0.0;

  if (uParticleShape == 1) {
    // Heart
    p = (gl_PointCoord - 0.5) * 2.8;
    p.y -= 0.5;
    float a = p.x * p.x + p.y * p.y - 1.0;
    float d = a * a * a - p.x * p.x * p.y * p.y * p.y;
    alpha = (1.0 - smoothstep(-0.2, 0.2, d));
  } else if (uParticleShape == 2) {
    // Star
    p = (gl_PointCoord - 0.5) * 2.0;
      float d = sdStar5(p, 0.5, 0.2);
    alpha = 1.0 - smoothstep(0.0, 0.05, d);
  } else {
    // Circle (Default)
    float d = length(p) * 2.0;
    alpha = 1.0 - smoothstep(0.8, 1.0, d);
  }

  alpha *= smoothstep(0.0, 0.08, vLife);
  
  vec3 outgoingLight = mix(color2, color1, smoothstep(0.0, 0.7, vLife));
  gl_FragColor = vec4(outgoingLight, alpha);
}
`

const trianglesVertexShader = /* glsl */ `
precision highp float;

uniform sampler2D texturePosition;
uniform float flipRatio;
uniform float triangleSize;
uniform mat4 cameraMatrix;

attribute vec3 positionFlip;
attribute vec2 fboUV;

varying float vLife;

#include <common>
#include <shadowmap_pars_vertex>

void main() {
  vec4 positionInfo = texture2D(texturePosition, fboUV);
  vec4 worldPosition = modelMatrix * vec4(positionInfo.xyz, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;

  vLife = positionInfo.w;

  mvPosition.xyz +=
    (position + (positionFlip - position) * flipRatio) *
    smoothstep(0.0, 0.2, positionInfo.w) *
    triangleSize;
  gl_Position = projectionMatrix * mvPosition;

  vec3 transformedNormal = vec3(0.0, 1.0, 0.0);
  worldPosition = cameraMatrix * mvPosition;
  #include <shadowmap_vertex>
}
`

const trianglesFragmentShader = /* glsl */ `
precision highp float;

varying float vLife;
uniform vec3 color1;
uniform vec3 color2;

#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>

void main() {
  vec3 outgoingLight = mix(color2, color1, smoothstep(0.0, 0.7, vLife));
  outgoingLight *= getShadowMask();

  gl_FragColor = vec4(outgoingLight, 1.0);
}
`

function createDefaultPositionTexture(
  width: number,
  height: number,
  textureType: THREE.TextureDataType,
  shape: 'sphere' | 'heart' | 'cube'
) {
  const amount = width * height
  const positions = new Float32Array(amount * 4)

  const scale = shape === 'heart' ? 30 : 50

  for (let i = 0; i < amount; i++) {
    const i4 = i * 4

    let x = 0,
      y = 0,
      z = 0

    if (shape === 'heart') {
      // Rejection sampling for 3D heart
      while (true) {
        x = Math.random() * 3 - 1.5
        y = Math.random() * 3 - 1.5
        z = Math.random() * 3 - 1.5

        // 3D Heart formula
        const a = x * x + (9 / 4) * z * z + y * y - 1
        const b = x * x * y * y * y
        const c = (9 / 80) * z * z * y * y * y

        if (a * a * a - b - c < 0) {
          break
        }
      }
    } else if (shape === 'cube') {
      x = (Math.random() - 0.5) * 2
      y = (Math.random() - 0.5) * 2
      z = (Math.random() - 0.5) * 2
    } else {
      // Sphere (default)
      const r = 0.5 + Math.random() * 0.5
      const phi = (Math.random() - 0.5) * Math.PI
      const theta = Math.random() * Math.PI * 2
      x = r * Math.cos(theta) * Math.cos(phi)
      y = r * Math.sin(phi)
      z = r * Math.sin(theta) * Math.cos(phi)
    }

    positions[i4] = x * scale
    positions[i4 + 1] = y * scale
    positions[i4 + 2] = z * scale
    positions[i4 + 3] = Math.random()
  }

  const texture = new THREE.DataTexture(positions, width, height, THREE.RGBAFormat, textureType)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  texture.generateMipmaps = false
  texture.flipY = false
  return texture
}

function createTriangleParticlesGeometry(width: number, height: number) {
  const amount = width * height

  const position = new Float32Array(amount * 3 * 3)
  const positionFlip = new Float32Array(amount * 3 * 3)
  const fboUV = new Float32Array(amount * 2 * 3)

  const PI = Math.PI
  const angle = (PI * 2) / 3
  const angles = [
    Math.sin(angle * 2 + PI),
    Math.cos(angle * 2 + PI),
    Math.sin(angle + PI),
    Math.cos(angle + PI),
    Math.sin(angle * 3 + PI),
    Math.cos(angle * 3 + PI),
    Math.sin(angle * 2),
    Math.cos(angle * 2),
    Math.sin(angle),
    Math.cos(angle),
    Math.sin(angle * 3),
    Math.cos(angle * 3),
  ]

  for (let i = 0; i < amount; i++) {
    const i6 = i * 6
    const i9 = i * 9

    if (i % 2) {
      position[i9] = angles[0] ?? 0
      position[i9 + 1] = angles[1] ?? 0
      position[i9 + 3] = angles[2] ?? 0
      position[i9 + 4] = angles[3] ?? 0
      position[i9 + 6] = angles[4] ?? 0
      position[i9 + 7] = angles[5] ?? 0

      positionFlip[i9] = angles[6] ?? 0
      positionFlip[i9 + 1] = angles[7] ?? 0
      positionFlip[i9 + 3] = angles[8] ?? 0
      positionFlip[i9 + 4] = angles[9] ?? 0
      positionFlip[i9 + 6] = angles[10] ?? 0
      positionFlip[i9 + 7] = angles[11] ?? 0
    } else {
      positionFlip[i9] = angles[0] ?? 0
      positionFlip[i9 + 1] = angles[1] ?? 0
      positionFlip[i9 + 3] = angles[2] ?? 0
      positionFlip[i9 + 4] = angles[3] ?? 0
      positionFlip[i9 + 6] = angles[4] ?? 0
      positionFlip[i9 + 7] = angles[5] ?? 0

      position[i9] = angles[6] ?? 0
      position[i9 + 1] = angles[7] ?? 0
      position[i9 + 3] = angles[8] ?? 0
      position[i9 + 4] = angles[9] ?? 0
      position[i9 + 6] = angles[10] ?? 0
      position[i9 + 7] = angles[11] ?? 0
    }

    const uvx = (i % width) / width
    const uvy = Math.floor(i / width) / height
    fboUV[i6] = fboUV[i6 + 2] = fboUV[i6 + 4] = uvx
    fboUV[i6 + 1] = fboUV[i6 + 3] = fboUV[i6 + 5] = uvy
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('positionFlip', new THREE.BufferAttribute(positionFlip, 3))
  geometry.setAttribute('fboUV', new THREE.BufferAttribute(fboUV, 2))
  return geometry
}

function patchShadowBillboardMaterial(
  material: THREE.MeshDepthMaterial | THREE.MeshDistanceMaterial
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.texturePosition = { value: null }
    shader.uniforms.flipRatio = { value: 0 }
    shader.uniforms.triangleSize = { value: 1 }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
attribute vec3 positionFlip;
attribute vec2 fboUV;
uniform sampler2D texturePosition;
uniform float flipRatio;
uniform float triangleSize;`
    )

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec4 positionInfo = texture2D(texturePosition, fboUV);
vec3 transformed = positionInfo.xyz;`
    )

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
mvPosition.xyz += (position + (positionFlip - position) * flipRatio) * smoothstep(0.0, 0.2, positionInfo.w) * triangleSize;
gl_Position = projectionMatrix * mvPosition;`
    )

    material.userData.shader = shader
  }

  material.customProgramCacheKey = () => 'the-spirit-shadow-billboard-v2'
}

function TheSpiritScene({
  pointerPositionRef,
  settings,
}: {
  pointerPositionRef: RefObject<PointerPosition>
  settings: TheSpiritSettings
}) {
  const { gl, camera } = useThree()

  const initAnimationRef = useRef(0)
  const timeRef = useRef(0)
  const flipRatioRef = useRef(0)
  const rectRef = useRef<DOMRect | null>(null)

  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const ndc = useMemo(() => new THREE.Vector2(0, 0), [])
  const mouse3d = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  const plane = useMemo(() => new THREE.Plane(), [])
  const origin = useMemo(() => new THREE.Vector3(0, 0, 0), [])
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const planeNormal = useMemo(() => new THREE.Vector3(), [])

  const supportsVertexTextures = useMemo(() => {
    const ctx = gl.getContext()
    return ctx.getParameter(ctx.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0
  }, [gl])

  const textureType = useMemo<THREE.TextureDataType | null>(() => {
    if (gl.capabilities.isWebGL2) {
      return gl.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType
    }
    if (gl.extensions.has('OES_texture_float')) return THREE.FloatType
    if (gl.extensions.has('OES_texture_half_float')) return THREE.HalfFloatType
    return null
  }, [gl])

  const sim = useMemo(() => {
    if (!supportsVertexTextures || !textureType) return null

    const resolution = new THREE.Vector2(settings.textureWidth, settings.textureHeight)

    const simScene = new THREE.Scene()
    const simCamera = new THREE.Camera()
    simCamera.position.z = 1

    const quadGeom = new THREE.PlaneGeometry(2, 2)

    const defaultTexture = createDefaultPositionTexture(
      settings.textureWidth,
      settings.textureHeight,
      textureType,
      settings.cloudShape
    )

    const copyMaterial = new THREE.RawShaderMaterial({
      uniforms: {
        resolution: { value: resolution },
        texture: { value: defaultTexture },
      },
      vertexShader: quadVertexShader,
      fragmentShader: copyFragmentShader,
      depthWrite: false,
      depthTest: false,
    })

    const positionMaterial = new THREE.RawShaderMaterial({
      uniforms: {
        resolution: { value: resolution },
        texturePosition: { value: defaultTexture },
        textureDefaultPosition: { value: defaultTexture },
        mouse3d: { value: new THREE.Vector3() },
        speed: { value: 1 },
        dieSpeed: { value: 0 },
        radius: { value: 0 },
        curlSize: { value: 0 },
        attraction: { value: 0 },
        time: { value: 0 },
        initAnimation: { value: 0 },
      },
      vertexShader: quadVertexShader,
      fragmentShader: positionFragmentShader,
      blending: THREE.NoBlending,
      transparent: false,
      depthWrite: false,
      depthTest: false,
    })

    const quadMesh = new THREE.Mesh(quadGeom, copyMaterial)
    simScene.add(quadMesh)

    const mkTarget = () =>
      new THREE.WebGLRenderTarget(settings.textureWidth, settings.textureHeight, {
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: textureType,
        depthBuffer: false,
        stencilBuffer: false,
      })

    const rt1 = mkTarget()
    const rt2 = mkTarget()

    // seed both render targets
    const prevTarget = gl.getRenderTarget()
    quadMesh.material = copyMaterial
    gl.setRenderTarget(rt1)
    gl.render(simScene, simCamera)
    gl.setRenderTarget(rt2)
    gl.render(simScene, simCamera)
    gl.setRenderTarget(prevTarget)

    return {
      simScene,
      simCamera,
      quadMesh,
      quadGeom,
      defaultTexture,
      copyMaterial,
      positionMaterial,
      rtRead: rt1,
      rtWrite: rt2,
      resolution,
    }
  }, [
    gl,
    settings.textureWidth,
    settings.textureHeight,
    supportsVertexTextures,
    textureType,
    settings.cloudShape,
  ])

  const particles = useMemo(() => {
    if (!supportsVertexTextures || !textureType) return null

    const amount = settings.textureWidth * settings.textureHeight
    const position = new Float32Array(amount * 3)
    for (let i = 0; i < amount; i++) {
      const i3 = i * 3
      position[i3] = (i % settings.textureWidth) / settings.textureWidth
      position[i3 + 1] = Math.floor(i / settings.textureWidth) / settings.textureHeight
      position[i3 + 2] = 0
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))

    const getShapeInt = (s: string) => {
      if (s === 'heart') return 1
      if (s === 'star') return 2
      return 0
    }

    const material = new THREE.ShaderMaterial({
      uniforms: {
        texturePosition: { value: null as unknown as THREE.Texture },
        pointSize: { value: settings.pointSize },
        color1: { value: new THREE.Color(settings.color1) },
        color2: { value: new THREE.Color(settings.color2) },
        uParticleShape: { value: getShapeInt(settings.particleShape) },
      },
      vertexShader: particlesVertexShader,
      fragmentShader: particlesFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    })

    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false

    return { geometry, material, points }
  }, [
    settings.color1,
    settings.color2,
    settings.pointSize,
    settings.textureHeight,
    settings.textureWidth,
    settings.particleShape,
    supportsVertexTextures,
    textureType,
  ])

  const triangles = useMemo(() => {
    if (!settings.useTriangleParticles) return null
    if (!supportsVertexTextures || !textureType) return null

    const geometry = createTriangleParticlesGeometry(settings.textureWidth, settings.textureHeight)

    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.lights,
        {
          texturePosition: { value: null as unknown as THREE.Texture },
          flipRatio: { value: 0 },
          triangleSize: { value: 1 },
          cameraMatrix: { value: new THREE.Matrix4() },
          color1: { value: new THREE.Color(settings.color1) },
          color2: { value: new THREE.Color(settings.color2) },
        },
      ]),
      vertexShader: trianglesVertexShader,
      fragmentShader: trianglesFragmentShader,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      blending: THREE.NoBlending,
      fog: false,
      lights: true,
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true

    const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    const distanceMaterial = new THREE.MeshDistanceMaterial()
    patchShadowBillboardMaterial(depthMaterial)
    patchShadowBillboardMaterial(distanceMaterial)
    mesh.customDepthMaterial = depthMaterial
    mesh.customDistanceMaterial = distanceMaterial

    return { geometry, material, mesh, depthMaterial, distanceMaterial }
  }, [
    settings.color1,
    settings.color2,
    settings.textureHeight,
    settings.textureWidth,
    settings.useTriangleParticles,
    supportsVertexTextures,
    textureType,
  ])

  useEffect(() => {
    const updateRect = () => {
      rectRef.current = gl.domElement.getBoundingClientRect()
    }

    updateRect()
    window.addEventListener('resize', updateRect)

    return () => {
      window.removeEventListener('resize', updateRect)
    }
  }, [gl])

  useEffect(() => {
    if (particles) {
      ;(particles.material.uniforms.color1.value as THREE.Color).setStyle(settings.color1)
      ;(particles.material.uniforms.color2.value as THREE.Color).setStyle(settings.color2)
    }

    if (triangles) {
      ;(triangles.material.uniforms.color1.value as THREE.Color).setStyle(settings.color1)
      ;(triangles.material.uniforms.color2.value as THREE.Color).setStyle(settings.color2)
    }
  }, [settings.color1, settings.color2, particles, triangles])

  useEffect(() => {
    if (!supportsVertexTextures) return

    camera.position.set(300, 60, 300).normalize().multiplyScalar(1000)
    camera.lookAt(0, 50, 0)
    camera.updateProjectionMatrix()
  }, [camera, supportsVertexTextures])

  useEffect(() => {
    if (!particles) return
    return () => {
      particles.geometry.dispose()
      particles.material.dispose()
    }
  }, [gl, particles])

  useEffect(() => {
    if (!triangles) return
    return () => {
      triangles.geometry.dispose()
      triangles.material.dispose()
      triangles.depthMaterial.dispose()
      triangles.distanceMaterial.dispose()
    }
  }, [triangles])

  useEffect(() => {
    if (!sim) return
    return () => {
      sim.quadGeom.dispose()
      sim.copyMaterial.dispose()
      sim.positionMaterial.dispose()
      sim.defaultTexture.dispose()
      sim.rtRead.dispose()
      sim.rtWrite.dispose()
    }
  }, [sim])

  useEffect(() => {
    if (!sim || !particles) return
    particles.material.uniforms.texturePosition.value = sim.rtRead.texture
  }, [particles, sim])

  useEffect(() => {
    if (!sim || !triangles) return
    triangles.material.uniforms.texturePosition.value = sim.rtRead.texture
  }, [triangles, sim])

  useFrame((state, delta) => {
    if (!supportsVertexTextures || !sim || !particles) return

    const dtMs = delta * 1000
    timeRef.current += dtMs

    initAnimationRef.current = Math.min(initAnimationRef.current + dtMs * 0.00025, 1)

    const pointer = pointerPositionRef.current
    const hasPointer = settings.followMouse && pointer.x != null && pointer.y != null
    if (hasPointer) {
      const rect = rectRef.current
      if (!rect) return

      const localX = pointer.x - rect.left
      const localY = pointer.y - rect.top
      ndc.set((localX / rect.width) * 2 - 1, -(localY / rect.height) * 2 + 1)
    } else {
      ndc.set(settings.idleNdcX, settings.idleNdcY)
    }

    camera.getWorldPosition(camPos)
    planeNormal.copy(camPos).normalize()
    plane.setFromNormalAndCoplanarPoint(planeNormal, origin)
    raycaster.setFromCamera(ndc, camera)
    raycaster.ray.intersectPlane(plane, mouse3d)

    const deltaRatio = dtMs / 16.6667

    const pm = sim.positionMaterial
    pm.uniforms.resolution.value.copy(sim.resolution)
    pm.uniforms.textureDefaultPosition.value = sim.defaultTexture
    pm.uniforms.texturePosition.value = sim.rtRead.texture
    pm.uniforms.time.value += dtMs * 0.001
    pm.uniforms.speed.value = settings.speed * deltaRatio
    pm.uniforms.dieSpeed.value = settings.dieSpeed * deltaRatio
    pm.uniforms.radius.value = hasPointer ? settings.radius : settings.idleRadius
    pm.uniforms.curlSize.value = settings.curlSize
    pm.uniforms.attraction.value = hasPointer ? settings.attraction : settings.idleAttraction
    pm.uniforms.initAnimation.value = initAnimationRef.current

    pm.uniforms.mouse3d.value.copy(mouse3d)

    const read = sim.rtRead
    const write = sim.rtWrite

    sim.quadMesh.material = pm
    const prevTarget = gl.getRenderTarget()
    gl.setRenderTarget(write)
    gl.render(sim.simScene, sim.simCamera)
    gl.setRenderTarget(prevTarget)

    sim.rtRead = write
    sim.rtWrite = read

    particles.material.uniforms.texturePosition.value = write.texture
    ;(particles.material.uniforms.pointSize.value as number) =
      settings.pointSize * gl.getPixelRatio()

    if (settings.useTriangleParticles && triangles) {
      flipRatioRef.current = flipRatioRef.current ? 0 : 1
      const triangleSize = Math.min(
        120,
        Math.max(1, (settings.pointSize * gl.getPixelRatio()) / 50)
      )

      triangles.material.uniforms.texturePosition.value = write.texture
      ;(triangles.material.uniforms.flipRatio.value as number) = flipRatioRef.current
      ;(triangles.material.uniforms.triangleSize.value as number) = triangleSize
      ;(triangles.material.uniforms.cameraMatrix.value as THREE.Matrix4).copy(camera.matrixWorld)

      const depthShader = triangles.depthMaterial.userData.shader as THREE.Shader | undefined
      if (depthShader) {
        depthShader.uniforms.texturePosition.value = write.texture
        depthShader.uniforms.flipRatio.value = flipRatioRef.current
        depthShader.uniforms.triangleSize.value = triangleSize
      }

      const distanceShader = triangles.distanceMaterial.userData.shader as THREE.Shader | undefined
      if (distanceShader) {
        distanceShader.uniforms.texturePosition.value = write.texture
        distanceShader.uniforms.flipRatio.value = flipRatioRef.current
        distanceShader.uniforms.triangleSize.value = triangleSize
      }
    }
  })

  if (!supportsVertexTextures || !particles) return null
  if (settings.useTriangleParticles && triangles) {
    return <primitive object={triangles.mesh} dispose={null} />
  }
  return <primitive object={particles.points} dispose={null} />
}

const TheSpirit: FC<TheSpiritProps> = ({
  pointerPositionRef,
  settings: settingsProp,
  className,
  style,
  opacity,
}) => {
  const container = usePhysicalViewportContainer()
  const mergedSettings = useMemo(
    () => ({ ...DEFAULT_SETTINGS, ...(settingsProp ?? {}) }),
    [settingsProp]
  )

  const fallbackPointerRef = useRef<PointerPosition>({ x: null, y: null })

  useEffect(() => {
    if (pointerPositionRef) return

    const onMouseMove = (evt: MouseEvent) => {
      fallbackPointerRef.current = { x: evt.clientX, y: evt.clientY }
    }

    const onTouchMove = (evt: TouchEvent) => {
      const t = evt.changedTouches[0]
      if (!t) return
      fallbackPointerRef.current = { x: t.clientX, y: t.clientY }
    }

    const onEnd = () => {
      fallbackPointerRef.current = { x: null, y: null }
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('mouseleave', onEnd)
    window.addEventListener('touchend', onEnd)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('mouseleave', onEnd)
      window.removeEventListener('touchend', onEnd)
    }
  }, [pointerPositionRef])

  const effectivePointerRef = pointerPositionRef ?? fallbackPointerRef

  if (typeof document === 'undefined') return null

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: opacity ?? 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className={cn('pointer-events-none fixed inset-0 z-0', className)}
      style={style}
    >
      <Canvas
        dpr={[1, 2]}
        shadows={false}
        gl={{ antialias: false, alpha: true }}
        camera={{ fov: 45, near: 10, far: 3000, position: [0, 0, 1000] }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = true
          gl.shadowMap.type = THREE.PCFSoftShadowMap
        }}
      >
        <fogExp2 attach="fog" args={[mergedSettings.backgroundColor, mergedSettings.fogDensity]} />

        {mergedSettings.useTriangleParticles && (
          <>
            <ambientLight intensity={0.2} />
            <pointLight
              position={[0, 500, 0]}
              intensity={1}
              distance={700}
              castShadow
              shadow-intensity={0.45}
              shadow-mapSize-width={2048}
              shadow-mapSize-height={2048}
              shadow-camera-near={10}
              shadow-camera-far={700}
              shadow-bias={-0.0005}
              shadow-radius={6}
            />
            <directionalLight position={[1, 1, 1]} intensity={0.5} color={0xba8b8b} />
            <directionalLight position={[1, 1, -1]} intensity={0.3} color={0x8bbab4} />
          </>
        )}

        <TheSpiritScene pointerPositionRef={effectivePointerRef} settings={mergedSettings} />
      </Canvas>
    </motion.div>,
    container ?? document.body
  )
}

export { TheSpirit }
