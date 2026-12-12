import { drawArt } from "../rendering/spriteArt.js";
import { UI } from "./pixelUI.js";
import { drawMapPanel, mapPanelSize } from "./dungeonMap.js";

// Icon art for each town destination, relative to src/assets.
export const TOWN_MAP_ICONS = {
    shrine: "ui/waypoint-fountain.png",
    merchant: "ui/waypoint-stall.png",
    entrance: "ui/waypoint-stairs.png",
    soda: "ui/waypoint-soda.png",
    barrels: "ui/waypoint-barrel.png",
    ducks: "ui/waypoint-duck.png",
    fishing: "ui/waypoint-fishing.png"
};

/**
 * The places in town shown on the map: the wishing fountain, the market
 * stall, the stairs down to the dungeon, the soda machine, the barrels
 * to hide in, the duck pond, and the fishing spot on the pond's south shore.
 * @param {Town} town - The town layout.
 * @returns {Object[]} One {id, label, icon, x, y} per destination: the middle of
 *   the area the player stands in to use it, in world pixels.
 */
export function townDestinations(town) {
    const labels = { shrine: "Fountain", merchant: "Market" };
    const found = town.shops
        .filter(shop => TOWN_MAP_ICONS[shop.id])
        // A shop's optional map point marks the thing itself (the market's stalls),
        // where the area the player stands in is beside it.
        .map(shop => ({
            id: shop.id, label: labels[shop.id], icon: TOWN_MAP_ICONS[shop.id],
            x: shop.map?.[0] ?? shop.x + shop.w / 2, y: shop.map?.[1] ?? shop.y + shop.h / 2
        }));
    const e = town.entrance;
    if (e) {
        found.push({ id: "entrance", label: "Dungeon", icon: TOWN_MAP_ICONS.entrance,
            x: e.x + e.w / 2, y: e.y + e.h / 2 });
    }
    const soda = town.sodaMachine;
    if (soda) {
        found.push({ id: "soda", label: "Soda", icon: TOWN_MAP_ICONS.soda,
            x: soda.x + soda.w / 2, y: soda.y + soda.h / 2 });
    }
    const barrels = town.barrels ?? [];
    if (barrels.length) {
        found.push({ id: "barrels", label: "Barrels", icon: TOWN_MAP_ICONS.barrels,
            x: barrels.reduce((sum, [x]) => sum + x, 0) / barrels.length,
            y: barrels.reduce((sum, [, y]) => sum + y, 0) / barrels.length });
    }
    const ponds = town.critters?.lake ?? town.critters?.ponds ?? [];
    if (ponds.length && town.critters.ducks) {
        // The middle of all the pond's water.
        const left = Math.min(...ponds.map(e => e.x - e.rx));
        const right = Math.max(...ponds.map(e => e.x + e.rx));
        const top = Math.min(...ponds.map(e => e.y - e.ry));
        const bottom = Math.max(...ponds.map(e => e.y + e.ry));
        found.push({ id: "ducks", label: "Ducks", icon: TOWN_MAP_ICONS.ducks,
            x: (left + right) / 2, y: (top + bottom) / 2 });
    }
    if (ponds.length) {
        // Fishing works anywhere along the shore; the map points at the south edge, nearest the town.
        const south = ponds.reduce((best, e) => e.y + e.ry > best.y + best.ry ? e : best);
        found.push({ id: "fishing", label: "Fishing", icon: TOWN_MAP_ICONS.fishing,
            x: south.x, y: south.y + south.ry });
    }
    return found;
}

/**
 * Keeps a point inside a rectangle. A point outside is moved toward the
 * rectangle's center until it touches the edge, so it still lies in the
 * direction of the real point.
 * @param {number} x - X-coordinate.
 * @param {number} y - Y-coordinate.
 * @param {{left: number, top: number, right: number, bottom: number}} box - Allowed area.
 * @returns {{x: number, y: number, inside: boolean}} The kept point and whether it was already inside.
 */
export function clampToBox(x, y, box) {
    const inside = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    if (inside) return { x, y, inside };
    const cx = (box.left + box.right) / 2;
    const cy = (box.top + box.bottom) / 2;
    const dx = x - cx;
    const dy = y - cy;
    const halfW = Math.max(0, (box.right - box.left) / 2);
    const halfH = Math.max(0, (box.bottom - box.top) / 2);
    const scale = Math.min(
        dx === 0 ? Infinity : halfW / Math.abs(dx),
        dy === 0 ? Infinity : halfH / Math.abs(dy));
    return { x: cx + dx * scale, y: cy + dy * scale, inside };
}

/**
 * Moves icons pinned to the map's edge apart so they don't overlap. An icon on
 * the top or bottom edge slides sideways, and one on the left or right edge
 * slides up or down, so icons stay on the edge they point toward. Icons inside
 * the map never move: they stay exactly on what they mark.
 * @param {{x: number, y: number, inside: boolean}[]} spots - Icon centers from clampToBox; changed in place.
 * @param {{left: number, top: number, right: number, bottom: number}} box - Allowed area for centers.
 * @param {number} size - Width and height of one icon, including its frame.
 * @returns {Object[]} The same spots.
 */
export function spreadOut(spots, box, size) {
    const placed = [];
    const overlaps = spot => placed.some(other =>
        Math.abs(other.x - spot.x) < size && Math.abs(other.y - spot.y) < size);
    // Icons inside the map are placed first, so the ones at the edge move instead.
    const order = [...spots].sort((a, b) => Number(b.inside) - Number(a.inside));
    for (const spot of order) {
        if (spot.inside) {
            placed.push(spot);
            continue;
        }
        const onSide = !spot.inside && (spot.x <= box.left || spot.x >= box.right);
        const startX = spot.x, startY = spot.y;
        // Try steps of one icon either way, nearest first.
        for (let step = 1; overlaps(spot) && step <= 12; step++) {
            const offset = Math.ceil(step / 2) * (step % 2 ? 1 : -1) * (size + 1);
            spot.x = onSide ? startX : Math.min(box.right, Math.max(box.left, startX + offset));
            spot.y = onSide ? Math.min(box.bottom, Math.max(box.top, startY + offset)) : startY;
        }
        placed.push(spot);
    }
    return spots;
}

/**
 * The town's minimap, in the same panel as the dungeon map. The small map
 * follows the player; the large map (M) shows the whole town. The places
 * from townDestinations() are marked with their icons, and on the small
 * map a destination out of view waits at the map's edge in its direction.
 * Works anywhere a DungeonMap does (update, panelSize, display, expanded).
 */
export class TownMap {
    // World pixels per pixel of the cached map image.
    static CELL = 5;
    // World pixels across the small map.
    static LOCAL_SPAN = 600;

    /**
     * @param {Town} town - The town layout.
     * @param {p5.Image} image - town_map.png, a simple flat-color map with one
     *   pixel per CELL world pixels.
     */
    constructor(town, image) {
        this.town = town;
        this.image = image;
        this.expanded = false;
        this.canvas = null;
        this.destinations = townDestinations(town);
        // The current side quest's target, {icon, x, y} in world pixels, or null. Set each frame.
        this.questMarker = null;
        this.cols = Math.ceil(town.width / TownMap.CELL);
        this.rows = Math.ceil(town.height / TownMap.CELL);
    }

    /** Nothing to track: the whole town is known from the start. */
    update() {}

    /** The map image as a native canvas, sized cols by rows, made once and reused. */
    makeCanvas() {
        const canvas = document.createElement("canvas");
        canvas.width = this.cols;
        canvas.height = this.rows;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        const source = this.image.canvas ?? this.image.elt ?? this.image;
        ctx.drawImage(source, 0, 0, this.cols, this.rows);
        return canvas;
    }

    /**
     * @param {Entity} player - The player.
     * @returns {number[]} [x, y] of the player's feet in map pixels.
     */
    playerCell(player) {
        const box = player.getHitbox();
        return [(box.x + box.w / 2) / TownMap.CELL, (box.y + box.h / 2) / TownMap.CELL];
    }

    panelSize(viewWidth, viewHeight, top, small, large) {
        return mapPanelSize(this.expanded, viewWidth, viewHeight, top, small, large);
    }

    /**
     * Where the map image goes inside the panel.
     * @returns {{scale: number, ox: number, oy: number}} Screen pixels per map pixel
     *   and the screen position of the map's top-left corner.
     */
    mapView(px, py, x, y, w, h) {
        // The small map has a constant zoom around the player; the large map fits the whole town.
        const scale = this.expanded
            ? Math.min(w / this.cols, h / this.rows)
            : Math.min(w, h) / (TownMap.LOCAL_SPAN / TownMap.CELL);
        const centerX = this.expanded ? this.cols / 2 : px;
        const centerY = this.expanded ? this.rows / 2 : py;
        return { scale, ox: x + w / 2 - centerX * scale, oy: y + h / 2 - centerY * scale };
    }

    /**
     * Draws the map panel in the top-right corner, in screen pixels.
     * Takes the same arguments as DungeonMap.display; the doors and vaults are unused.
     */
    display(player, doors, vaults, viewWidth, top, size) {
        if (size < 60) return;
        if (!this.canvas) this.canvas = this.makeCanvas();
        push();
        const { mapX, mapY, mapW, mapH } = drawMapPanel(viewWidth, top, size, this.expanded);
        const [px, py] = this.playerCell(player);
        const { scale, ox, oy } = this.mapView(px, py, mapX, mapY, mapW, mapH);
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.rect(mapX, mapY, mapW, mapH);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.canvas, ox, oy, this.cols * scale, this.rows * scale);
        ctx.restore();

        // Destination icons in small framed boxes.
        const icon = this.expanded ? 18 : 16;
        const half = icon / 2 + 2;
        const box = { left: mapX + half, top: mapY + half, right: mapX + mapW - half, bottom: mapY + mapH - half };
        const places = this.questMarker ? [...this.destinations, { ...this.questMarker, quest: true, label: "Quest" }]
            : this.destinations;
        const spots = places.map(place =>
            clampToBox(ox + place.x / TownMap.CELL * scale, oy + place.y / TownMap.CELL * scale, box));
        spreadOut(spots, box, half * 2 + 1);
        places.forEach((place, i) => {
            const spot = spots[i];
            // The quest marker stays bright, even pinned to the edge, with a gold frame.
            const alpha = spot.inside || place.quest ? 255 : 170;
            const x = Math.round(spot.x), y = Math.round(spot.y);
            stroke(place.quest ? [235, 200, 110] : UI.edge);
            strokeWeight(place.quest ? 2 : 1);
            fill(20, 18, 26, alpha * 0.85);
            rect(x - half, y - half, half * 2, half * 2, 3);
            if (!drawArt(place.icon, 0, 0, 1, 1, x - icon / 2, y - icon / 2, icon, icon, alpha)) {
                noStroke();
                fill(255, 230, 150, alpha);
                textAlign(CENTER, CENTER);
                textSize(10);
                text(place.label[0], x, y);
            }
        });

        // The player, as on the dungeon map.
        const dot = 5;
        noStroke();
        fill(90, 220, 255);
        rect(ox + px * scale - dot / 2, oy + py * scale - dot / 2, dot, dot);
        pop();
    }
}
