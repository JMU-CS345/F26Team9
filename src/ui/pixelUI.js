// Shared colors and simple pixel-style shapes for the game's menus.
export const UI = {
    panel: "#282337", edge: "#c9a66e", button: "#504262",
    selected: "#695381", muted: "#d1c5df", inner: "#211d2d",
    rowEdge: "#786786", track: "#302a3b", slider: "#695381", handle: "#e1c594"
};

/** Returns the vertices of a rectangle with stepped corners. */
export function steppedCorners(x, y, w, h, cut = 6) {
    return [[x + cut, y], [x + w - cut, y], [x + w - cut, y + cut],
        [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h - cut],
        [x + w - cut, y + h], [x + cut, y + h], [x + cut, y + h - cut],
        [x, y + h - cut], [x, y + cut], [x + cut, y + cut]];
}

/** Draws a filled stepped box with a continuous gold outline. */
export function pixelBox(x, y, w, h, active = false, cut = 6, background = UI.button) {
    push();
    fill(active ? UI.selected : background);
    stroke(UI.edge);
    strokeWeight(active ? 3 : 1);
    beginShape();
    for (const [px, py] of steppedCorners(x, y, w, h, cut)) vertex(px, py);
    endShape(CLOSE);
    pop();
}

/** Draws the larger framed panel with an inset border and corner rivets. */
export function pixelPanel(x, y, w, h, rivets = true) {
    pixelBox(x, y, w, h, false, 8, UI.panel);
    push();
    noFill();
    stroke(UI.edge);
    strokeWeight(2);
    beginShape();
    for (const [px, py] of steppedCorners(x, y, w, h, 8)) vertex(px, py);
    endShape(CLOSE);
    stroke(190, 160, 110, 140);
    strokeWeight(1);
    rect(x + 10, y + 10, w - 20, h - 20);
    noStroke();
    fill(UI.edge);
    if (rivets) for (const px of [x + 17, x + w - 21]) {
        for (const py of [y + 17, y + h - 21]) rect(px, py, 4, 4);
    }
    pop();
}

/** Draws a dark slider with a square handle. */
export function pixelSlider(x, y, w, fraction) {
    push();
    noStroke();
    fill(UI.track);
    rect(x, y - 7, w, 14);
    fill(UI.slider);
    rect(x, y - 7, w * fraction, 14);
    fill(UI.handle);
    rect(x + w * fraction - 6, y - 11, 12, 22);
    pop();
}

/** Scales a menu around the canvas center if the window is too small. */
export function fitMenu(w, h) {
    const fit = Math.min(1, width / (w + 24), height / (h + 24));
    translate(width / 2, height / 2);
    scale(fit);
    translate(-width / 2, -height / 2);
}

/**
 * Undoes fitMenu(w, h) for a mouse position, so clicks can be tested against
 * the coordinates a panel was drawn with.
 * @returns {{x: number, y: number}} The point in unscaled menu coordinates.
 */
export function menuPoint(mx, my, w, h) {
    const fit = Math.min(1, width / (w + 24), height / (h + 24));
    return { x: (mx - width / 2) / fit + width / 2, y: (my - height / 2) / fit + height / 2 };
}

/** Whether point p lies inside the rectangle x, y, w, h. */
export function inRect(p, x, y, w, h) {
    return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

/** Marks the focused button, without changing the slider highlights. */
export function selectionArrow(x, y) {
    push();
    fill(UI.edge);
    noStroke();
    triangle(x - 6, y - 8, x + 6, y - 8, x, y);
    pop();
}

/** Draws a keyboard keycap centered at the given position. */
export function keycap(label, x, y, w = 30) {
    push();
    fill(UI.button);
    stroke(UI.edge);
    strokeWeight(1);
    rect(x - w / 2, y - 15, w, 30);
    noStroke();
    fill(UI.panel);
    rect(x - w / 2 + 1, y + 11, w - 2, 3);
    fill(255);
    textAlign(CENTER, CENTER);
    textSize(14);
    text(label, x, y - 1);
    pop();
}


/** Draw a centered, wrapped gameplay instruction above the specified bottom edge. */
export function instructionBox(message, centerX, bottom, maxWidth, fontSize) {
    push();
    textSize(fontSize);
    const w = Math.min(maxWidth, Math.max(220, textWidth(message) + 32));
    const lines = [];
    let line = "";
    for (const word of message.split(" ")) {
        if (line && textWidth(line + " " + word) > w - 32) { lines.push(line); line = word; }
        else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
    const h = Math.max(44, lines.length * (fontSize + 4) + 20);
    const x = centerX - w / 2, y = bottom - h;
    pixelBox(x, y, w, h, false, 4, UI.inner);
    noStroke(); fill(235); textAlign(CENTER, CENTER);
    lines.forEach((value, i) => text(value, centerX, y + h/2 + (i-(lines.length-1)/2)*(fontSize+4)));
    pop();
}
