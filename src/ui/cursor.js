// The game's own mouse pointer: a chunky stone-grey 3D arrow with a crease
// down the middle, a light wavy-edged left facet, a darker right facet and a
// thick extruded base, drawn with smooth vector paths so it stays sharp at
// any size. The system cursor is hidden everywhere (see index.html); this one
// only shows on menus and screens.

// Key points of the arrow, tip at (0, 0), in unscaled pixels.
const TIP = [0, 0];
const LEFT = [0, 24];          // Bottom of the wavy left edge.
const NOTCH_L = [6.2, 18.6];   // Where the left side meets the tail.
const TAIL_L = [10.2, 27.2];
const TAIL_R = [14.6, 25.2];
const NOTCH_R = [10.6, 17];    // Where the tail meets the right wing.
const WING = [18, 17];         // Outer corner of the right wing.
const CREASE = [8.2, 17.6];    // The middle ridge runs from the tip to here.
// How far the extruded base sticks out behind the face.
const DEPTH = [2.6, 3.2];

/** The wavy left edge, from the tip down: a few soft bumps bulging outward. */
function wavyEdge(bumps = 4, depth = 1.6, steps = 6) {
    const points = [];
    for (let i = 0; i <= bumps * steps; i++) {
        const t = i / (bumps * steps);
        const bulge = Math.abs(Math.sin(t * bumps * Math.PI)) * depth;
        points.push([TIP[0] + (LEFT[0] - TIP[0]) * t - bulge, TIP[1] + (LEFT[1] - TIP[1]) * t]);
    }
    return points;
}

const EDGE = wavyEdge();
// The whole outline, clockwise from the tip down the wavy edge.
const OUTLINE = [...EDGE, NOTCH_L, TAIL_L, TAIL_R, NOTCH_R, WING];
const LEFT_FACET = [...EDGE, NOTCH_L, CREASE];
const RIGHT_FACET = [TIP, CREASE, NOTCH_R, WING];
const TAIL_FACET = [CREASE, NOTCH_L, TAIL_L, TAIL_R, NOTCH_R];

/**
 * Draws the pointer with its tip at the given screen point.
 * @param {number} x - Screen x of the tip.
 * @param {number} y - Screen y of the tip.
 * @param {number} scale - Size multiplier; 1 is about 30 pixels tall (the default is a bit bigger).
 * @param {CanvasRenderingContext2D} ctx - Canvas to draw on (the p5 canvas by default).
 */
export function drawCursor(x, y, scale = 1.35, ctx = drawingContext) {
    const at = ([px, py], [ox, oy] = [0, 0]) => [x + (px + ox) * scale, y + (py + oy) * scale];
    const path = points => {
        ctx.beginPath();
        points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
    };
    const shape = (points, offset) => points.map(p => at(p, offset));
    const gradient = (from, to, a, b) => {
        const [x1, y1] = at(from), [x2, y2] = at(to);
        const g = ctx.createLinearGradient(x1, y1, x2, y2);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        return g;
    };

    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const outline = "#2a2830";
    const thin = Math.max(0.8, 1.1 * scale);

    // Base: the arrow pushed back, with a soft shadow on whatever is below.
    const back = shape(OUTLINE, DEPTH);
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 5 * scale;
    ctx.shadowOffsetX = 2 * scale;
    ctx.shadowOffsetY = 3 * scale;
    path(back);
    ctx.fillStyle = "#4c4e56";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = thin;
    ctx.strokeStyle = outline;
    ctx.stroke();

    // Sides joining base and face: lighter where they face up, darker below.
    const face = shape(OUTLINE);
    for (let i = 0; i < OUTLINE.length; i++) {
        const j = (i + 1) % OUTLINE.length;
        const [ax, ay] = OUTLINE[i], [bx, by] = OUTLINE[j];
        // Edges whose outward side points down or right catch less light.
        const facing = (by - ay) * DEPTH[0] - (bx - ax) * DEPTH[1];
        if (facing >= 0) continue;
        path([face[i], face[j], back[j], back[i]]);
        const shade = Math.min(1, Math.abs(by - ay) / (Math.hypot(bx - ax, by - ay) || 1));
        ctx.fillStyle = shade > 0.6 ? "#6a6d77" : "#7d808a";
        ctx.fill();
    }

    // Fill the whole face first, so no background shows through the
    // anti-aliased seams where the facets below meet.
    path(face);
    ctx.fillStyle = "#a9abb3";
    ctx.fill();

    // The three top facets, lit from the top left. Each is also stroked in its
    // own colour, so neighbouring facets overlap a little along shared edges.
    const facet = (points, fill) => {
        path(shape(points));
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = Math.max(0.6, 0.7 * scale);
        ctx.strokeStyle = fill;
        ctx.stroke();
    };
    facet(TAIL_FACET, gradient(CREASE, TAIL_R, "#c3c5cc", "#9a9da6"));
    facet(RIGHT_FACET, gradient(TIP, WING, "#b8bac2", "#8e919b"));
    facet(LEFT_FACET, gradient(TIP, LEFT, "#fbfbfd", "#d4d5dc"));

    // Highlight along the crease and the top of the left facet.
    ctx.lineWidth = Math.max(0.6, 0.9 * scale);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.moveTo(...at([TIP[0] + 0.9, TIP[1] + 2.2]));
    ctx.lineTo(...at([CREASE[0] - 0.9, CREASE[1] - 0.6]));
    ctx.stroke();
    // The crease itself, a fine dark groove.
    ctx.strokeStyle = "rgba(42, 40, 48, 0.55)";
    ctx.beginPath();
    ctx.moveTo(...at(TIP));
    ctx.lineTo(...at(CREASE));
    ctx.stroke();

    // Crisp outline around the whole face.
    path(face);
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.restore();
}
