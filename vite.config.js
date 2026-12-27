import { resolve } from "node:path";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { latestVideosPlugin } from "./scripts/latest-videos-plugin.js";
import { leaderboardPlugin } from "./scripts/leaderboard-plugin.js";
import { pagesPlugin } from "./scripts/pages-plugin.js";
import { shopPlugin } from "./scripts/shop-plugin.js";

export default defineConfig({
  appType: "mpa",
  plugins: [tailwindcss(), latestVideosPlugin(), shopPlugin(), leaderboardPlugin(), pagesPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        onThisDay: resolve(__dirname, "on-this-day.html"),
        about: resolve(__dirname, "about.html"),
        shop: resolve(__dirname, "shop.html"),
        games: resolve(__dirname, "games.html"),
        gamesHub: resolve(__dirname, "games/index.html"),
        ripGame: resolve(__dirname, "games/rip-in-history/index.html"),
        showsHub: resolve(__dirname, "shows/index.html"),
        ripShow: resolve(__dirname, "shows/rip-in-history/index.html"),
        support: resolve(__dirname, "support.html"),
        contact: resolve(__dirname, "contact.html"),
        disclaimer: resolve(__dirname, "disclaimer.html"),
        privacy: resolve(__dirname, "privacy.html"),
        terms: resolve(__dirname, "terms.html"),
        notFound: resolve(__dirname, "404.html"),
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    watch: {
      ignored: ["**/.tmp-verify/**"],
    },
  },
});
