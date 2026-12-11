import { installTextScale, setTextScale, textScale, TEXT_SCALES } from "../src/ui/textScale.js";
import { Menu } from "../src/ui/menu.js";

describe("Text Size scaling", () => {
    afterEach(() => setTextScale(1));

    /** A stand-in for p5's textSize that remembers the last size set. */
    function fakeP5() {
        const target = { size: 12 };
        target.textSize = function (size) {
            if (size === undefined) return this.size;
            this.size = size;
            return this;
        };
        return target;
    }

    it("scales every size passed to textSize", () => {
        const p = fakeP5();
        expect(installTextScale(p)).toBe(true);
        setTextScale(1.2);
        p.textSize(20);
        expect(p.size).toBeCloseTo(24);
        setTextScale(0.85);
        p.textSize(20);
        expect(p.size).toBeCloseTo(17);
    });

    it("reports the unscaled size, so reading and setting it back doesn't grow text", () => {
        const p = fakeP5();
        installTextScale(p);
        setTextScale(1.2);
        p.textSize(20);
        expect(p.textSize()).toBeCloseTo(20);
        p.textSize(p.textSize());
        expect(p.size).toBeCloseTo(24);
    });

    it("only wraps textSize once", () => {
        const p = fakeP5();
        installTextScale(p);
        installTextScale(p);
        setTextScale(1.2);
        p.textSize(10);
        expect(p.size).toBeCloseTo(12);
    });

    it("ignores a bad scale", () => {
        setTextScale(-3);
        expect(textScale()).toBe(1);
        setTextScale(NaN);
        expect(textScale()).toBe(1);
    });

    it("follows the Text Size setting", () => {
        const menu = new Menu();
        const saved = menu.textSizeIndex;
        menu.showTab("Settings");
        menu.textSizeIndex = 2;
        menu.applySettings();
        expect(textScale()).toBe(TEXT_SCALES[2]);
        menu.textSizeIndex = 0;
        menu.applySettings();
        expect(textScale()).toBe(TEXT_SCALES[0]);
        menu.textSizeIndex = saved;
        menu.applySettings();
    });
});
