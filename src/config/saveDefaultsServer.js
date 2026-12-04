import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";

// This middleware is development-only. Only a same-origin request from the
// local machine can write the one fixed configuration file.
export function saveDefaultsPlugin() {
    return {
        name: "magequest-save-defaults",
        apply: "serve",
        configureServer(server) {
            const file = resolve(server.config.root, "src/config/gameDefaults.json");
            server.middlewares.use("/__magequest_defaults", (req, res) => {
                const reply = (status, saved) => {
                    res.statusCode = status;
                    res.setHeader("Content-Type", "application/json");
                    res.end(JSON.stringify({ saved }));
                };
                const host = req.headers.host || "";
                const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
                const localAddress = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
                if (req.method !== "POST" || !localHost || !localAddress || req.headers.origin !== "http://" + host
                    || req.headers["content-type"] !== "application/json") return reply(403, false);
                let body = "";
                req.setEncoding("utf8");
                req.on("data", chunk => {
                    body += chunk;
                    if (body.length > 1000000) req.destroy();
                });
                req.on("end", () => {
                    try {
                        const values = JSON.parse(body);
                        if (!values || typeof values !== "object" || Array.isArray(values)) return reply(400, false);
                        for (const [key, value] of Object.entries(values)) {
                            if (!/^[A-Za-z0-9 &_-]+(\.[A-Za-z0-9 &_-]+)+$/.test(key)
                                || typeof value !== "number" || !Number.isFinite(value)) return reply(400, false);
                        }
                        // Verify the destination exists; never accept a filename from the client.
                        readFileSync(file);
                        writeFileSync(file + ".tmp", JSON.stringify(values, null, 2) + "\n");
                        renameSync(file + ".tmp", file);
                        reply(200, true);
                    } catch { reply(400, false); }
                });
            });
        }
    };
}
