import { ITEM_CATALOG } from "../src/ui/inventory.js";
import { itemIconPath, loadItemIcons, getItemIcon, clearItemIcons } from "../src/ui/itemIcons.js";

describe("Item icons", function () {
    afterEach(() => clearItemIcons());

    it("names each icon after its item ID", function () {
        expect(itemIconPath({ id: "fire_bomb" })).toBe("src/assets/items/fire_bomb.png");
    });

    it("loads one icon per item and keeps the ones that arrive", function () {
        const requested = [];
        loadItemIcons(ITEM_CATALOG, (path, onLoad, onError) => {
            requested.push(path);
            if (path.includes("mana_potion")) onError(new Error("missing"));
            else onLoad({ path });
        });
        expect(requested.length).toBe(ITEM_CATALOG.length);
        expect(getItemIcon("healing_potion").path).toBe("src/assets/items/healing_potion.png");
        // A missing icon falls back to the colored square.
        expect(getItemIcon("mana_potion")).toBeNull();
    });

    it("has a 16 x 16 image file for every item in the catalog", async function () {
        const sizes = await Promise.all(ITEM_CATALOG.map(item => new Promise(resolve => {
            const image = new Image();
            image.onload = () => resolve(item.id + ":" + image.width + "x" + image.height);
            image.onerror = () => resolve(item.id + ":missing");
            image.src = "../" + itemIconPath(item);
        })));
        expect(sizes).toEqual(ITEM_CATALOG.map(item => item.id + ":16x16"));
    });
});
