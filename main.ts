const PORT = Number(Deno.env.get("PORT") ?? 8000);
const RAW_BASE_PATH = Deno.env.get("BASE_PATH") ?? "pics";
const DATA_DIR = Deno.env.get("DATA_DIR") ?? "./data/pics";
const UPLOAD_TOKEN = Deno.env.get("UPLOAD_TOKEN") ?? "";
const PUBLIC_BASE_URL = normalizePublicBaseUrl(Deno.env.get("PUBLIC_BASE_URL") ?? "");
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

function normalizeBasePath(raw: string): string {
  const parts = raw.trim().replace(/^\/+|\/+$/g, "");
  if (!parts) return "";
  const segments = parts.split("/");
  if (segments.some((part) => !part || part === "." || part === ".." || !/^[a-zA-Z0-9_-]+$/.test(part))) {
    throw new Error("BASE_PATH must contain only letters, numbers, underscores, hyphens, and slashes.");
  }
  return `/${segments.join("/")}`;
}

function normalizePublicBaseUrl(raw: string): string {
  if (!raw.trim()) return "";
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("PUBLIC_BASE_URL must use HTTP or HTTPS.");
  }
  return parsed.origin;
}

const BASE_PATH = normalizeBasePath(RAW_BASE_PATH);
const INDEX_PATH = BASE_PATH || "/";
const UPLOAD_PATH = `${BASE_PATH}/upload` || "/upload";
const ASSET_PATTERN = new RegExp(`^${BASE_PATH || ""}/([0-9a-f-]{36})\\.webp$`);

await Deno.mkdir(DATA_DIR, { recursive: true });
const indexHtml = await Deno.readTextFile(new URL("./public/index.html", import.meta.url));

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-frame-options", "DENY");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function readBodyLimited(request: Request, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) throw new Error("FILE_TOO_LARGE");
  if (!request.body) throw new Error("EMPTY_BODY");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("FILE_TOO_LARGE");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function isWebP(bytes: Uint8Array): boolean {
  return bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
}

export async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method === "GET" && (pathname === INDEX_PATH || pathname === `${BASE_PATH}/`)) {
    const config = {
      basePath: BASE_PATH,
      publicBaseUrl: PUBLIC_BASE_URL,
      uploadTokenRequired: Boolean(UPLOAD_TOKEN),
    };
    const safeConfig = JSON.stringify(config).replaceAll("</", "<\\/");
    const html = indexHtml.replace("__APP_CONFIG__", safeConfig);
    return withSecurityHeaders(new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
      },
    }));
  }

  // if (request.method === "POST" && pathname === UPLOAD_PATH) {
  //   if (UPLOAD_TOKEN && request.headers.get("x-upload-token") !== UPLOAD_TOKEN) {
  //     return json({ error: "上传令牌错误或缺失。" }, 401);
  //   }
  //   const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  //   if (contentType !== "image/webp") return json({ error: "仅接受 image/webp 格式。" }, 415);

  //   let bytes: Uint8Array;
  //   try {
  //     bytes = await readBodyLimited(request, MAX_UPLOAD_BYTES);
  //   } catch (error) {
  //     const message = error instanceof Error ? error.message : "UPLOAD_FAILED";
  //     if (message === "FILE_TOO_LARGE") return json({ error: "文件超过 12 MB 限制。" }, 413);
  //     if (message === "EMPTY_BODY") return json({ error: "上传内容为空。" }, 400);
  //     throw error;
  //   }
  //   if (!isWebP(bytes)) return json({ error: "文件内容不是有效的 WebP 数据。" }, 415);

  //   const id = crypto.randomUUID();
  //   const filePath = `${DATA_DIR}/${id}.webp`;
  //   await Deno.writeFile(filePath, bytes, { createNew: true });
  //   return json({
  //     path: `${BASE_PATH}/${id}.webp`,
  //     bytes: bytes.byteLength,
  //   }, 201);
  // }

  // if (request.method === "GET") {
  //   const match = pathname.match(ASSET_PATTERN);
  //   if (match) {
  //     const filePath = `${DATA_DIR}/${match[1]}.webp`;
  //     try {
  //       const file = await Deno.readFile(filePath);
  //       return new Response(file, {
  //         headers: {
  //           "content-type": "image/webp",
  //           "content-length": String(file.byteLength),
  //           "cache-control": "public, max-age=31536000, immutable",
  //           "x-content-type-options": "nosniff",
  //         },
  //       });
  //     } catch (error) {
  //       if (error instanceof Deno.errors.NotFound) return new Response("Not Found", { status: 404 });
  //       throw error;
  //     }
  //   }
  // }

  return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

if (import.meta.main) {
  console.log(`Image grid tool listening on :${PORT}`);
  console.log(`UI: ${BASE_PATH || "/"}`);
  console.log(`Upload endpoint: ${UPLOAD_PATH}`);
  console.log(`Image storage: ${DATA_DIR}`);
  Deno.serve({ port: PORT }, (request) => handleRequest(request).catch((error) => {
    console.error("Request failed:", error);
    return json({ error: "服务器内部错误。" }, 500);
  }));
}
