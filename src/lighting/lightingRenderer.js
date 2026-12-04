import { MAX_LIGHTS, LIGHTING_VERT, LIGHTING_FRAG, COMPOSITE_FRAG } from "./shaders/lighting.js";

/**
 * Draws dynamic lighting and floating particles over the game world with a GLSL shader.
 * Renders into its own WEBGL layer so the main canvas can stay 2D.
 */
export class LightingRenderer {
    /**
     * Creates the WEBGL layer and compiles the shader.
     * @param {number} w - Width of the canvas in pixels.
     * @param {number} h - Height of the canvas in pixels.
     * @param {number[]} ambient - Color where no light reaches, [r, g, b] from 0 to 1.
     * @param {number[]} lightTint - Color every light is multiplied by; warm by default.
     * @param {number} resolution - Layer pixels per canvas pixel. Shadows walk
     *   through tiles for every pixel, so a lower resolution keeps them fast; the
     *   layer is upscaled smoothly, which also softens shadow edges.
     */
    constructor(w, h, ambient = [0.12, 0.09, 0.07], lightTint = [1.0, 0.82, 0.6],
        resolution = 0.5) {
        this.ambient = ambient;
        this.lightTint = lightTint;
        this.resolution = resolution;
        this.maxLights = MAX_LIGHTS;
        this.maxProjectileLights = 6;
        this.highQualityBlur = false;
        this.shadowsEnabled = true;
        this.particlesEnabled = true;
        this.layer = createGraphics(w, h, WEBGL);
        this.layer.pixelDensity(resolution);
        this.layer.noStroke();
        this.lightShader = this.layer.createShader(LIGHTING_VERT, LIGHTING_FRAG);
        this.compositeShader = this.layer.createShader(LIGHTING_VERT, COMPOSITE_FRAG);

        // Light totals, computed once per frame and read by both composite passes.
        // Float, so totals above 1 (overlapping lights) and smooth falloffs keep
        // their full range and precision. It follows the layer's size and density.
        this.lightMap = this.layer.createFramebuffer({
            format: HALF_FLOAT,
            textureFiltering: NEAREST,
            depth: false,
            antialias: false
        });

        // Set by setWorld(); until then lights are not blocked.
        this.occlusion = null;
        this.blocked = null;
        this.gridSize = [1, 1];
        this.tileSize = 1;
    }

    /**
     * Gives the shader a map of which tiles let light through: one pixel per tile,
     * black for floor and white for everything else. Light only travels across
     * floor, so walls, and the empty space behind them, cast shadows. Wall pieces
     * always sit on the edge of their tile that faces the floor, so tile edges are
     * exactly where walls meet the floor. Call once per world.
     * @param {World} world - World to light.
     * @param {number} tileSize - Size of one tile in world pixels.
     */
    setWorld(world, tileSize, gates = []) {
        const blocked = LightingRenderer.blockedTiles(world);
        this.baseBlocked = blocked.slice();
        this.closedGateTiles = LightingRenderer.gateTiles(world, gates);
        for (const index of this.closedGateTiles) blocked[index] = true;
        const image = createImage(world.cols, world.rows);
        image.loadPixels();
        blocked.forEach((isBlocked, i) => {
            const value = isBlocked ? 255 : 0;
            const offset = i * 4;
            image.pixels[offset] = image.pixels[offset + 1] = image.pixels[offset + 2] = value;
            image.pixels[offset + 3] = 255;
        });
        image.updatePixels();

        this.occlusion = image;
        this.blocked = blocked;
        this.gridSize = [world.cols, world.rows];
        this.tileSize = tileSize;
    }

    static gateTiles(world, gates) {
        const tiles = new Set();
        for (const gate of gates) if (gate.closed) {
            for (const [col, row] of gate.tiles) tiles.add(row * world.cols + col);
        }
        return tiles;
    }

    // Reuse the same shader texture. Only tiles whose combined gate state changed
    // need new pixels; an open hallway door must not erase a closed combat seal.
    updateGateTiles(world, gates) {
        const next = LightingRenderer.gateTiles(world, gates);
        const changed = [];
        for (const index of this.closedGateTiles) {
            if (!next.has(index) && !this.baseBlocked[index]) changed.push(index);
        }
        for (const index of next) {
            if (!this.closedGateTiles.has(index) && !this.baseBlocked[index]) changed.push(index);
        }
        this.closedGateTiles = next;
        if (!changed.length) return;
        const image = this.occlusion;
        for (const index of changed) {
            const closed = next.has(index);
            this.blocked[index] = closed;
            const offset = index * 4, value = closed ? 255 : 0;
            image.pixels[offset] = image.pixels[offset + 1] = image.pixels[offset + 2] = value;
        }
        // The bundled p5 version offsets partial updates incorrectly; upload the
        // existing small tile image without allocating or rereading its pixels.
        image.updatePixels();
    }

    /**
     * Which tiles block light, row by row: every tile that is not floor.
     * @param {World} world - World to check.
     * @returns {boolean[]} One entry per tile, true where light cannot pass.
     */
    static blockedTiles(world, gates = []) {
        const blocked = [];
        for (let row = 0; row < world.rows; row++) {
            for (let col = 0; col < world.cols; col++) blocked.push(!world.isFloor(col, row));
        }
        for (const gate of gates) if (gate.closed) {
            for (const [col,row] of gate.tiles) blocked[row*world.cols+col]=true;
        }
        return blocked;
    }

    /**
     * Resizes the layer to match the canvas.
     * @param {number} w - New width in pixels.
     * @param {number} h - New height in pixels.
     */
    setResolution(resolution) {
        if (resolution === this.resolution) return;
        this.resolution = resolution;
        this.layer.pixelDensity(resolution);
    }

    resize(w, h) {
        this.layer.resizeCanvas(w, h);
    }

    /**
     * Darkens the canvas outside the given lights, then adds glow and particles.
     * Call after drawing the world and before drawing the HUD.
     * @param {Object[]} lights - Lights as {x, y, radius, color: [r, g, b]} (0 to 1).
     * @param {number} time - Time in seconds, used to animate particles.
     * @param {number[]} scroll - Camera offset in screen pixels, so particles move with the world.
     * @param {number} zoom - Camera zoom, used to find lights and walls in the world.
     */
    display(lights, time, scroll = [0, 0], zoom = 1, diagnostics = false) {
        const placed = this.placeLights(lights, scroll, zoom, diagnostics);
        const packed = LightingRenderer.packLights(placed);
        const resolution = [this.layer.width, this.layer.height];

        // The expensive part, once per frame: every light, with shadows.
        const light = this.lightShader;
        this.lightMap.begin();
        this.layer.clear();
        this.layer.shader(light);
        light.setUniform("uResolution", resolution);
        light.setUniform("uScroll", scroll);
        light.setUniform("uLightTint", this.lightTint);
        light.setUniform("uLightCount", packed.count);
        light.setUniform("uLights", packed.positions);
        light.setUniform("uLightColors", packed.colors);
        light.setUniform("uLightShadows", packed.shadows);
        light.setUniform("uZoom", zoom);
        light.setUniform("uGridSize", this.gridSize);
        light.setUniform("uTileSize", this.tileSize);
        light.setUniform("uHasOcclusion", this.occlusion && this.shadowsEnabled !== false ? 1 : 0);
        if (this.occlusion) light.setUniform("uOcclusion", this.occlusion);
        this.layer.rect(0, 0, this.layer.width, this.layer.height);
        this.lightMap.end();

        const composite = this.compositeShader;
        this.layer.shader(composite);
        composite.setUniform("uResolution", resolution);
        composite.setUniform("uTime", time);
        composite.setUniform("uScroll", scroll);
        composite.setUniform("uAmbient", this.ambient);
        composite.setUniform("uParticles", this.particlesEnabled === false ? 0 : 1);
        composite.setUniform("uLightMap", this.lightMap);
        composite.setUniform("uHighQualityBlur", this.highQualityBlur ? 1 : 0);

        push();
        imageMode(CORNER);
        // The layer is lower resolution than the canvas; upscale it smoothly even
        // though the pixel art elsewhere is drawn without smoothing.
        drawingContext.imageSmoothingEnabled = true;

        // Pass 0: multiply by the light map to darken unlit areas.
        this.renderPass(0);
        blendMode(MULTIPLY);
        image(this.layer, 0, 0, this.layer.width, this.layer.height);

        // Pass 1: add particles and glow on top.
        this.renderPass(1);
        blendMode(ADD);
        image(this.layer, 0, 0, this.layer.width, this.layer.height);

        blendMode(BLEND);
        pop();
    }

    /**
     * Runs the composite shader over the whole layer for one pass.
     * @param {number} pass - 0 for the light map, 1 for particles and glow.
     */
    renderPass(pass) {
        this.compositeShader.setUniform("uPass", pass);
        this.layer.rect(0, 0, this.layer.width, this.layer.height);
    }

    /**
     * Checks whether a light's circle can reach the viewport, including padding.
     * The shader clamps radii to at least one screen pixel.
     * @param {Object} light - Screen-space light.
     * @param {number} padding - Extra screen pixels on each side of the viewport.
     * @returns {boolean} True if the light might contribute to the frame.
     */
    overlapsView(light, padding) {
        const x = Math.max(-padding, Math.min(light.x, this.layer.width + padding));
        const y = Math.max(-padding, Math.min(light.y, this.layer.height + padding));
        const dx = light.x - x;
        const dy = light.y - y;
        const radius = Math.max(light.radius, 1);
        return dx * dx + dy * dy <= radius * radius;
    }

    /**
     * Conservative visibility check before moving lights out of wall tiles.
     * Allow a full tile plus the floor nudge on both axes, and four light-map
     * texels for the 5x5 blur and smooth upscaling. Keep even very dim lights.
     * @param {Object} light - Screen-space light.
     * @param {number} zoom - Screen pixels per world pixel.
     * @returns {boolean} True if the light may reach the viewport after placement.
     */
    mayReachView(light, zoom) {
        const nudge = this.occlusion ? (this.tileSize + 0.5) * zoom : 0;
        return light.color.some(value => value !== 0)
            && this.overlapsView(light, nudge + 4 / this.resolution);
    }

    /**
     * Selects visible lights in priority order and prepares their shadows.
     * Cull again after moving wall lights onto floor, and never trace walls for
     * lights that cannot contribute or exceed the shader's light limit.
     * @param {Object[]} lights - Lights as {x, y, radius, color} in screen pixels.
     * @param {number[]} scroll - Camera offset in screen pixels.
     * @param {number} zoom - Screen pixels per world pixel.
     * @returns {Object[]} Visible lights, up to MAX_LIGHTS, with shadow flags.
     */
    placeLights(lights, scroll, zoom, diagnostics = false) {
        const [cols, rows] = this.gridSize;
        const isBlocked = (col, row) => col < 0 || row < 0 || col >= cols || row >= rows
            || this.blocked[row * cols + col];
        const placed = [];
        let inspected = 0;
        let projectileCount = 0;
        for (const light of lights) {
            if (placed.length >= (this.maxLights ?? MAX_LIGHTS)) break;
            inspected++;
            if (light.projectile && projectileCount >= (this.maxProjectileLights ?? 6)) continue;
            if (!this.mayReachView(light, zoom)) continue;
            if (!this.occlusion) {
                if (light.projectile) projectileCount++;
                placed.push(light);
                continue;
            }
            const worldX = (light.x + scroll[0]) / zoom;
            const worldY = (light.y + scroll[1]) / zoom;
            const [x, y] = LightingRenderer.onFloor(worldX, worldY, this.tileSize, isBlocked);
            const adjusted = { ...light, x: x * zoom - scroll[0], y: y * zoom - scroll[1] };
            if (!this.overlapsView(adjusted, 4 / this.resolution)) continue;
            adjusted.shadows = this.shadowsEnabled !== false && light.shadows !== false
                && LightingRenderer.wallWithin(x, y, Math.max(light.radius, 1) / zoom, this.tileSize, isBlocked);
            if (light.projectile) projectileCount++;
            placed.push(adjusted);
        }
        if (diagnostics) this.diagnostics = { submitted: lights.length, rendered: placed.length,
            rejected: inspected - placed.length, skipped: lights.length - inspected };
        return placed;
    }

    /**
     * Where a light should shine from: the point itself on floor, or, inside a wall
     * tile, the nearest point just inside a floor tile beside it (sides first, then
     * corners). A light deep in solid rock with no floor beside it stays put.
     * @param {number} x - World x-coordinate.
     * @param {number} y - World y-coordinate.
     * @param {number} tileSize - Size of one tile in world pixels.
     * @param {function(number, number): boolean} isBlocked - True for tiles light cannot cross.
     * @returns {number[]} [x, y] in world pixels.
     */
    static onFloor(x, y, tileSize, isBlocked) {
        const col = Math.floor(x / tileSize);
        const row = Math.floor(y / tileSize);
        if (!isBlocked(col, row)) return [x, y];

        const nudge = 0.5;
        const left = x - col * tileSize;
        const top = y - row * tileSize;
        const options = [
            { open: !isBlocked(col, row + 1), d: tileSize - top, to: [x, (row + 1) * tileSize + nudge] },
            { open: !isBlocked(col, row - 1), d: top, to: [x, row * tileSize - nudge] },
            { open: !isBlocked(col + 1, row), d: tileSize - left, to: [(col + 1) * tileSize + nudge, y] },
            { open: !isBlocked(col - 1, row), d: left, to: [col * tileSize - nudge, y] }
        ].filter(option => option.open);
        if (options.length === 0) {
            // Outer corners of a room touch floor only diagonally.
            for (const [dc, dr] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                if (isBlocked(col + dc, row + dr)) continue;
                const cornerX = (col + Math.max(dc, 0)) * tileSize;
                const cornerY = (row + Math.max(dr, 0)) * tileSize;
                options.push({ d: Math.hypot(x - cornerX, y - cornerY),
                    to: [cornerX + dc * nudge, cornerY + dr * nudge] });
            }
        }
        if (options.length === 0) return [x, y];
        return options.reduce((best, option) => option.d < best.d ? option : best).to;
    }

    /**
     * @param {number} x - Light x-coordinate in world pixels.
     * @param {number} y - Light y-coordinate in world pixels.
     * @param {number} radius - Light radius in world pixels.
     * @param {number} tileSize - Size of one tile in world pixels.
     * @param {function(number, number): boolean} isBlocked - True for tiles light cannot cross.
     * @returns {boolean} True if any tile light cannot cross overlaps the light's circle.
     */
    static wallWithin(x, y, radius, tileSize, isBlocked) {
        const firstCol = Math.floor((x - radius) / tileSize);
        const lastCol = Math.floor((x + radius) / tileSize);
        const firstRow = Math.floor((y - radius) / tileSize);
        const lastRow = Math.floor((y + radius) / tileSize);
        for (let row = firstRow; row <= lastRow; row++) {
            for (let col = firstCol; col <= lastCol; col++) {
                if (!isBlocked(col, row)) continue;
                // Closest point of the tile to the light.
                const nearX = Math.max(col * tileSize, Math.min(x, (col + 1) * tileSize));
                const nearY = Math.max(row * tileSize, Math.min(y, (row + 1) * tileSize));
                if (Math.hypot(x - nearX, y - nearY) < radius) return true;
            }
        }
        return false;
    }

    /**
     * Flattens lights into the arrays the shader expects.
     * Extra lights beyond MAX_LIGHTS are dropped. A light's shadows are traced
     * unless it has shadows: false.
     * @param {Object[]} lights - Lights as {x, y, radius, color: [r, g, b]}.
     * @returns {{count: number, positions: number[], colors: number[], shadows: number[]}}
     *   Uniform data.
     */
    static packLights(lights) {
        const count = Math.min(lights.length, MAX_LIGHTS);

        // Unused slots are zero-filled so the arrays always match the shader's size.
        const positions = new Array(MAX_LIGHTS * 3).fill(0);
        const colors = new Array(MAX_LIGHTS * 3).fill(0);
        const shadows = new Array(MAX_LIGHTS).fill(0);

        for (let i = 0; i < count; i++) {
            const light = lights[i];
            positions[i * 3] = light.x;
            positions[i * 3 + 1] = light.y;
            positions[i * 3 + 2] = Math.max(light.radius, 1);
            colors[i * 3] = light.color[0];
            colors[i * 3 + 1] = light.color[1];
            colors[i * 3 + 2] = light.color[2];
            shadows[i] = light.shadows === false ? 0 : 1;
        }
        return { count, positions, colors, shadows };
    }
}
