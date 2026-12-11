import { defineConfig } from "vite";
import { saveDefaultsPlugin } from "./src/config/saveDefaultsServer.js";
import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
    // Relative paths so the build works under the GitHub Pages repo subpath.
    base: "./",
    plugins: [saveDefaultsPlugin(), {
        name: "magequest-runtime-assets",
        apply: "build",
        writeBundle(options) {
            // p5 loads these files by runtime string path, outside Vite's import graph.
            const output = resolve(options.dir || "dist");
            mkdirSync(resolve(output, "src"), { recursive: true });
            cpSync("src/assets", resolve(output, "src/assets"), { recursive: true });
            cpSync("p5.js", resolve(output, "p5.js"));
            cpSync("p5.sound.min.js", resolve(output, "p5.sound.min.js"));
        }
    }]
});
