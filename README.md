# Deno 图片网格排版器

一个单进程 Deno 小工具：浏览器端完成图片解码、网格合成和 WebP 压缩；Deno 端只接收最终 WebP 并写入本地目录。原始图片不会上传服务器。

## 功能

- 支持一次添加多张 JPG / PNG / WebP / GIF 图片，最多 40 张。
- 自定义每行列数、单张图片比例、Markdown 显示宽度、1×/1.5×/2×像素倍率。
- 自定义外边距、图片间距、背景颜色。
- 最后一行默认居中，例如 5 张图片、3 列时，第二行两张居中。
- 浏览器本地 Canvas 合成，输出 WebP；先降低编码质量，必要时再缩小尺寸，以尽量满足目标文件大小。
- 支持本地下载，或上传至 Deno 并生成 Markdown 图片引用。
- 上传接口可用 `UPLOAD_TOKEN` 设置简单令牌保护。

## 启动

需要 Deno 2.x。

```bash
deno run --allow-net --allow-read --allow-write --allow-env main.ts
```

默认监听 `8000` 端口，访问：

```text
http://127.0.0.1:8000/pics
```

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `8000` | HTTP 服务监听端口 |
| `BASE_PATH` | `pics` | 页面、上传接口和图片资源共用的 URL 前缀；可写 `pics` 或 `/pics` |
| `DATA_DIR` | `./data/pics` | 合成图片的本地存储目录 |
| `UPLOAD_TOKEN` | 空 | 非空时要求上传请求携带 `X-Upload-Token` 请求头 |
| `PUBLIC_BASE_URL` | 空 | 生成 Markdown 时使用的公开站点根地址，例如 `https://img.example.com`；留空则使用当前访问域名 |

例如：

```bash
PORT=8000 BASE_PATH=pics DATA_DIR=./data/pics UPLOAD_TOKEN='请替换成自己的长随机令牌' \
  deno run --allow-net --allow-read --allow-write --allow-env main.ts
```

## 路由

假设 `BASE_PATH=pics`：

- `GET /pics`：前端工具
- `POST /pics/upload`：上传优化后的 WebP
- `GET /pics/<uuid>.webp`：读取已保存图片

上传大小上限为 12 MiB。资源名由服务端生成 UUID，不使用用户提供的文件名作为磁盘路径。

## 反向代理

让 Caddy / Nginx 把 `/pics/*` 原样转发给 Deno 即可。工具页面、上传 API 和生成后的图片都共用同一个 Deno 端口，不需要额外开放端口。

## 说明

- 建议 Markdown 展示容器宽度约 800–1000 CSS px 时，使用 2×倍率。
- 默认以第一张图片的宽高比作为每个网格单元的比例，适合一组塔罗牌；也可以指定 2:3 等比例。
- 输出文件大小目标是压缩目标而非绝对保证；如果图片细节非常复杂，压缩达到最低质量和尺寸下限后仍可能超过目标值。
- `UPLOAD_TOKEN` 只是简单的共享令牌保护。公开部署时也可以在反向代理层增加访问控制或 Cloudflare Access。
- 当前版本不含自动清理。长期公开使用时，建议按使用情况加入过期文件清理任务。
