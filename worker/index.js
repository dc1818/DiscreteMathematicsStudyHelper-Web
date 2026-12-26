import { progress } from "./progress.js";
import { assets, headers } from "virtual:study-assets";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/progress") return progress(request, env.DB);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405 });
    const path = pathname.endsWith("/") ? pathname + "index.html" : pathname;
    const file = assets[path];
    if (!file) return new Response("Page not found", { status: 404 });
    return new Response(request.method === "HEAD" ? null : file.text, {
      headers: {
        "Content-Type": file.type + "; charset=utf-8",
        "Cache-Control": path.startsWith("/assets/")
          ? "private, max-age=31536000, immutable"
          : "private, no-cache",
        ...headers["/*"],
        ...headers[path],
      },
    });
  },
};
