import { Menu } from "../src/ui/menu.js";

describe("Pause menu", () => {
    function openMenu() {
        const menu = new Menu();
        menu.toggle();
        return menu;
    }

    it("opens on the Adventure tab with Travel, Battle Pass and Premium Store cards", () => {
        const menu = openMenu();
        expect(menu.tab).toBe("Adventure");
        expect(Menu.CARDS).toEqual(["Travel", "Battle Pass", "Premium Store"]);
        expect(menu.activeAction()).toBe("travel");
        menu.handleInput("d");
        expect(menu.activeAction()).toBe("battlepass");
        menu.handleInput("d");
        expect(menu.activeAction()).toBe("store");
        menu.handleInput("d");
        expect(menu.activeAction()).toBe("travel");
        menu.handleInput("a");
        expect(menu.activeAction()).toBe("store");
    });

    it("names the travel card for where the player is", () => {
        const menu = openMenu();
        menu.inTown = false;
        expect(menu.travelLabel()).toBe("Teleport to Town");
        menu.inTown = true;
        expect(menu.travelLabel()).toBe("Return to Dungeon");
    });

    it("switches tabs with Q and E, wrapping around", () => {
        const menu = openMenu();
        menu.handleInput("e");
        expect(menu.tab).toBe("Character");
        menu.handleInput("e");
        expect(menu.tab).toBe("Controls");
        menu.handleInput("e");
        expect(menu.tab).toBe("Settings");
        menu.handleInput("e");
        expect(menu.tab).toBe("Adventure");
        menu.handleInput("q");
        expect(menu.tab).toBe("Settings");
    });

    it("keeps the sliders on the Settings tab, with a row that shows the controls", () => {
        const menu = openMenu();
        const sound = menu.sound;
        menu.handleInput("d");
        expect(menu.sound).toBe(sound);
        menu.showTab("Settings");
        for (let i = 0; i < 6; i++) menu.handleInput("s");
        expect(menu.settings[menu.selectedSetting]).toBe("Gameplay Controls");
        expect(menu.activeAction()).toBe("controls");
    });

    it("lists the accessibility options after Text Size", () => {
        const menu = openMenu();
        expect(menu.settings.slice(3, 6)).toEqual(["Screen Shake", "Aim Marker", "Key Bindings"]);
        menu.showTab("Settings");
        for (let i = 0; i < 3; i++) menu.handleInput("s");
        expect(menu.activeAction()).toBeNull();
        menu.handleInput("s");
        expect(menu.activeAction()).toBeNull();
        menu.handleInput("s");
        expect(menu.activeAction()).toBe("keybindings");
    });

    it("offers full progress reset after the controls row", () => {
        const menu = openMenu();
        menu.showTab("Settings");
        for (let i = 0; i < 7; i++) menu.handleInput("s");
        expect(menu.settings[menu.selectedSetting]).toBe("Reset Game Progress");
        expect(menu.activeAction()).toBe("resetProgress");
        menu.handleInput("s");
        expect(menu.activeAction()).toBe("resetProgress");
        menu.handleInput("w");
        expect(menu.activeAction()).toBe("controls");
    });

    it("has nothing to choose on the Character and Controls tabs", () => {
        const menu = openMenu();
        menu.showTab("Controls");
        expect(menu.activeAction()).toBeNull();
        menu.showTab("Character");
        expect(menu.activeAction()).toBeNull();
    });

    it("reopens on the Adventure tab", () => {
        const menu = openMenu();
        menu.showTab("Settings");
        menu.toggle();
        menu.toggle();
        expect(menu.tab).toBe("Adventure");
    });
});
