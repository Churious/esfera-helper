import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/esfera-helper/" : "/",
  plugins: [
    {
      name: "public-release",
      apply: "build",
      transformIndexHtml() {
        return [
          {
            tag: "meta",
            injectTo: "head-prepend",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content:
                "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
            },
          },
        ];
      },
      generateBundle() {
        for (const fileName of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
          this.emitFile({
            type: "asset",
            fileName,
            source: readFileSync(fileName, "utf8"),
          });
        }
      },
    },
  ],
}));
