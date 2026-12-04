/**
 * GLSL source for the lighting and particle shader used by LightingRenderer.
 * Kept as JS strings so the game runs without a build step that loads .glsl files.
 */

// Upper limit on lights per frame. GLSL ES 1.0 needs a constant loop bound.
export const MAX_LIGHTS = 32;

// Most tiles a shadow ray walks through. A light's radius never spans this many.
export const MAX_SHADOW_CELLS = 64;

/**
 * Vertex shader: stretches p5's unit rect over the whole layer and passes
 * texture coordinates through, ignoring p5's camera and model transforms.
 */
export const LIGHTING_VERT = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 vTexCoord;

void main() {
    vTexCoord = aTexCoord;
    vec4 position = vec4(aPosition, 1.0);
    position.xy = position.xy * 2.0 - 1.0;
    gl_Position = position;
}
`;

/**
 * Light shader: adds up every light at each pixel, with shadows, and writes the
 * total (before ambient) to a float framebuffer. This is the expensive part, so
 * it runs once per frame; COMPOSITE_FRAG then reads the result twice.
 */
export const LIGHTING_FRAG = `
// World coordinates reach the thousands, more than medium precision can step through exactly.
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#define MAX_LIGHTS ${MAX_LIGHTS}
#define MAX_SHADOW_CELLS ${MAX_SHADOW_CELLS}

varying vec2 vTexCoord;

uniform vec2 uResolution;
uniform vec2 uScroll;     // camera offset in screen pixels
uniform vec3 uLightTint; // multiplied into every light
uniform int uLightCount;
uniform vec3 uLights[MAX_LIGHTS];      // x, y, radius in canvas pixels
uniform vec3 uLightColors[MAX_LIGHTS]; // r, g, b from 0 to 1
// 1.0 if a wall lies within the light's radius, so its shadows must be traced;
// 0.0 lets a light in open floor skip the tile walk entirely.
uniform float uLightShadows[MAX_LIGHTS];

// One texel per tile: black where light passes (floor), white where it does not
// (walls and the empty space behind them).
uniform sampler2D uOcclusion;
uniform float uHasOcclusion; // 0 until a world is loaded
uniform vec2 uGridSize;      // tiles across and down
uniform float uTileSize;     // world pixels per tile
uniform float uZoom;         // screen pixels per world pixel

// Converts a screen position to world pixels.
vec2 toWorld(vec2 screen) {
    return (screen + uScroll) / uZoom;
}

// True if light cannot pass through a tile. Outside the world counts as solid.
bool blocksLight(vec2 cell) {
    if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uGridSize.x || cell.y >= uGridSize.y) {
        return true;
    }
    // Sampling a texel's exact center reads its value without blending neighbors.
    return texture2D(uOcclusion, (cell + 0.5) / uGridSize).r > 0.5;
}

// Walls are drawn standing up (3/4 view), so a pixel on a wall takes the light of
// the floor at its foot: the point just inside the neighboring floor tile (sides
// first, then corners) nearest to the pixel. A wall between two rooms therefore
// shows each room's light on that room's side. Floor pixels are returned as is.
vec2 lightReceiver(vec2 pixel) {
    vec2 cell = floor(pixel / uTileSize);
    if (!blocksLight(cell)) return pixel;

    vec2 local = pixel - cell * uTileSize;
    float size = uTileSize;
    float nudge = 0.5;
    float best = 1e4;
    vec2 result = pixel;

    if (!blocksLight(cell + vec2(0.0, 1.0)) && size - local.y < best) {
        best = size - local.y;
        result = vec2(pixel.x, (cell.y + 1.0) * size + nudge);
    }
    if (!blocksLight(cell + vec2(0.0, -1.0)) && local.y < best) {
        best = local.y;
        result = vec2(pixel.x, cell.y * size - nudge);
    }
    if (!blocksLight(cell + vec2(1.0, 0.0)) && size - local.x < best) {
        best = size - local.x;
        result = vec2((cell.x + 1.0) * size + nudge, pixel.y);
    }
    if (!blocksLight(cell + vec2(-1.0, 0.0)) && local.x < best) {
        best = local.x;
        result = vec2(cell.x * size - nudge, pixel.y);
    }
    if (best < 1e4) return result;

    // Outer corners of a room touch floor only diagonally.
    for (int i = 0; i < 4; i++) {
        vec2 dir = vec2(i == 0 || i == 2 ? 1.0 : -1.0, i < 2 ? 1.0 : -1.0);
        if (blocksLight(cell + dir)) continue;
        vec2 corner = (cell + max(dir, 0.0)) * size;
        float d = distance(local + cell * size, corner);
        if (d < best) {
            best = d;
            result = corner + dir * nudge;
        }
    }
    return result;
}

// 1.0 if a light reaches a pixel, 0.0 if a wall is in the way. Walks the line from
// the light to the pixel one tile at a time (a grid DDA), so it visits every tile
// the line touches and can never skip over a thin wall or a corner.
//   - Lights inside a wall (a torch on a wall face, a bolt exploding against one)
//     were already moved onto the floor beside it by LightingRenderer, so any
//     wall tile the line crosses blocks it, and light never leaks into the room
//     on the wall's other side.
//   - The pixel's own tile never blocks, so a wall's face is lit, but only by light
//     that reaches it across floor, never from the room behind it.
//   - Where the line passes exactly through a tile corner, both tiles beside the
//     corner are checked, so light cannot slip between two diagonal walls.
float visibility(vec2 light, vec2 pixel) {
    vec2 cell = floor(light / uTileSize);
    vec2 target = floor(pixel / uTileSize);
    vec2 delta = pixel - light;
    vec2 stepDir = sign(delta);

    // Distance along the line (0 at the light, 1 at the pixel) to cross one whole
    // tile, and to reach the next tile edge, on each axis.
    vec2 tDelta = vec2(
        delta.x != 0.0 ? uTileSize / abs(delta.x) : 1e4,
        delta.y != 0.0 ? uTileSize / abs(delta.y) : 1e4);
    vec2 nextEdge = (cell + max(stepDir, 0.0)) * uTileSize;
    vec2 tMax = vec2(
        delta.x != 0.0 ? (nextEdge.x - light.x) / delta.x : 1e4,
        delta.y != 0.0 ? (nextEdge.y - light.y) / delta.y : 1e4);

    for (int i = 0; i < MAX_SHADOW_CELLS; i++) {
        if (all(equal(cell, target))) return 1.0;

        bool corner = abs(tMax.x - tMax.y) < 1e-4;
        vec2 before = cell;
        if (tMax.x < tMax.y) {
            cell.x += stepDir.x;
            tMax.x += tDelta.x;
        } else {
            cell.y += stepDir.y;
            tMax.y += tDelta.y;
        }
        // At a corner, the tile the line grazed without stepping into.
        vec2 beside = cell.x != before.x
            ? vec2(before.x, before.y + stepDir.y) : vec2(before.x + stepDir.x, before.y);
        if (all(equal(cell, target))) return 1.0;

        if (blocksLight(cell) || (corner && !all(equal(beside, target)) && blocksLight(beside))) {
            return 0.0;
        }
    }
    return 1.0;
}

// Sum of every light's color at a canvas position, with a smooth falloff to its
// radius, leaving out lights that a wall blocks.
vec3 lightAt(vec2 pos) {
    vec3 total = vec3(0.0);
    vec2 receiver = uHasOcclusion > 0.5 ? lightReceiver(toWorld(pos)) : vec2(0.0);
    for (int i = 0; i < MAX_LIGHTS; i++) {
        if (i >= uLightCount) break;
        float d = distance(pos, uLights[i].xy);
        float falloff = clamp(1.0 - d / uLights[i].z, 0.0, 1.0);
        if (falloff <= 0.0) continue;
        if (uHasOcclusion > 0.5 && uLightShadows[i] > 0.5) {
            falloff *= visibility(toWorld(uLights[i].xy), receiver);
        }
        total += uLightColors[i] * uLightTint * falloff * falloff;
    }
    return total;
}

void main() {
    // vTexCoord.y is 0 at the bottom; canvas y grows downward.
    vec2 pos = vec2(vTexCoord.x, 1.0 - vTexCoord.y) * uResolution;
    gl_FragColor = vec4(lightAt(pos), 1.0);
}
`;

/**
 * Composite shader: reads the light totals from LIGHTING_FRAG's framebuffer.
 *   uPass 0: light map (ambient plus lights), drawn with MULTIPLY to darken
 *            everything outside lights.
 *   uPass 1: floating motes and a soft glow, drawn with ADD on top.
 */
export const COMPOSITE_FRAG = `
precision mediump float;

varying vec2 vTexCoord;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uScroll;     // camera offset, so motes stay put in the world
uniform vec3 uAmbient;    // color where no light reaches
uniform int uPass;
uniform float uParticles;
uniform float uHighQualityBlur;
uniform sampler2D uLightMap; // light totals from LIGHTING_FRAG, same size as this layer

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// Dithering: smooth light falloffs only have 256 steps per channel, which shows as
// rings (banding). Nudging each pixel by up to half a step in a fine, even noise
// pattern (interleaved gradient noise) hides the rings without visible grain.
vec3 dither(vec3 color) {
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    return color + (noise - 0.5) / 255.0;
}

// Procedural motes: the screen is split into cells, and some cells hold one mote
// that drifts upward, sways side to side, and twinkles. Two layers add depth.
float motes(vec2 pos) {
    float sum = 0.0;
    for (int layer = 0; layer < 2; layer++) {
        float depth = float(layer);
        float cellSize = 56.0 + depth * 40.0;

        // Sliding the lookup down over time makes the motes rise.
        vec2 p = pos + vec2(0.0, uTime * (10.0 + depth * 8.0));
        vec2 id = floor(p / cellSize);
        vec2 local = fract(p / cellSize);

        float seed = hash(id + depth * 17.0);
        if (seed > 0.4) continue;

        // Keep the mote inside its cell so it never gets cut off at a cell edge.
        vec2 center = 0.25 + 0.5 * vec2(hash(id + 1.3), hash(id + 7.1));
        center.x += 0.12 * sin(uTime * (0.6 + seed * 1.5) + seed * 6.28);

        float radius = (1.5 + 2.0 * hash(id + 3.7) + depth) / cellSize;
        float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + seed * 3.0) + seed * 40.0);
        sum += smoothstep(radius, 0.0, length(local - center)) * twinkle;
    }
    return sum;
}

// Soften the edge of the existing wall shadows without tracing extra rays.
// A small weighted blur on the light map (not the artwork) keeps sprites sharp.
vec3 softLight(vec2 uv) {
    vec3 total = vec3(0.0);
    if (uHighQualityBlur < 0.5) {
        // Nine weighted samples cover a similar area to the old 25-tap blur.
        vec2 stepUV = 3.0 / uResolution;
        for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
                float wx = x == 0 ? 2.0 : 1.0;
                float wy = y == 0 ? 2.0 : 1.0;
                vec2 sampleUV = clamp(uv + vec2(float(x), float(y)) * stepUV, 0.0, 1.0);
                total += texture2D(uLightMap, sampleUV).rgb * wx * wy;
            }
        }
        return total / 16.0;
    }
    vec2 stepUV = 2.0 / uResolution;
    for (int y = -2; y <= 2; y++) {
        for (int x = -2; x <= 2; x++) {
            float wx = x == 0 ? 6.0 : (abs(float(x)) == 1.0 ? 4.0 : 1.0);
            float wy = y == 0 ? 6.0 : (abs(float(y)) == 1.0 ? 4.0 : 1.0);
            vec2 sampleUV = clamp(uv + vec2(float(x), float(y)) * stepUV, 0.0, 1.0);
            total += texture2D(uLightMap, sampleUV).rgb * wx * wy;
        }
    }
    return total / 256.0;
}

void main() {
    // vTexCoord.y is 0 at the bottom; canvas y grows downward.
    vec2 pos = vec2(vTexCoord.x, 1.0 - vTexCoord.y) * uResolution;
    vec3 light = softLight(vTexCoord);

    if (uPass == 0) {
        gl_FragColor = vec4(dither(clamp(uAmbient + light, 0.0, 1.0)), 1.0);
    } else {
        // Motes are faint in the dark and bright near a light.
        vec3 lit = uAmbient + light;
        float brightness = clamp(max(lit.r, max(lit.g, lit.b)), 0.0, 1.0);
        vec3 moteColor = vec3(0.0);
        if (uParticles > 0.5) moteColor = vec3(1.0, 0.9, 0.65) * motes(pos + uScroll) * (0.2 + 0.8 * brightness);
        vec3 glow = light * 0.12;
        gl_FragColor = vec4(dither(moteColor + glow), 1.0);
    }
}
`;
