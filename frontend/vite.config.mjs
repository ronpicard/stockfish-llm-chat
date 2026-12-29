import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Keep existing local .env files working. Only the public chat URL goes into the build.
  const env = loadEnv(mode, process.cwd(), "REACT_APP_API_URL");
  const api = env.REACT_APP_API_URL || (mode === "production"
    ? "https://stockfish-llm-chat.onrender.com/chat" : "http://localhost:8000/chat");
  if (mode === "production" && new URL(api).protocol !== "https:") {
    throw new Error("Production chat URL must use HTTPS");
  }
  return {
    base: mode === "production" ? "/stockfish-llm-chat/" : "/",
    define: { "import.meta.env.CHAT_URL": JSON.stringify(api) },
    build: { outDir: "build" },
    test: { environment: "jsdom" },
  };
});
