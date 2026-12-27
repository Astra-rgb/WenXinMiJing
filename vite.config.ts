import { defineConfig } from 'vite';
import type { ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { cwd(): string; env?: Record<string, string | undefined> };

const LAYOUT_BUILDING_IDS = ['meditation', 'discipline', 'library', 'forge', 'courtyard'] as const;
const LAYOUT_ELEMENT_SCOPES = ['element', 'class'] as const;
const LAYOUT_ELEMENT_MATERIALS = [
  'inherit',
  'none',
  'paper',
  'silk_bar',
  'panel_9slice',
  'slot_square',
  'vermilion_seal',
  'custom_image',
] as const;
const LAYOUT_ELEMENT_SHADOWS = ['inherit', 'none', 'soft', 'deep', 'cinnabar'] as const;
const LAYOUT_ELEMENT_ALIGNS = ['left', 'center', 'right'] as const;
const LAYOUT_ELEMENT_NUMBERS = [
  'offsetX',
  'offsetY',
  'zIndex',
  'scale',
  'fontSize',
  'borderRadius',
  'borderWidth',
  'opacity',
  'brightness',
  'blur',
  'fontWeight',
  'letterSpacing',
] as const;
const LAYOUT_ELEMENT_STRINGS = [
  'margin',
  'padding',
  'width',
  'height',
  'color',
  'backgroundColor',
  'borderColor',
  'customImageUrl',
  'text',
] as const;
const UNSAFE_SELECTOR_CHARS = /[{};<\n\r]/;

type PlainRequest = {
  method?: string;
  on: (event: string, listener: (payload?: unknown) => void) => void;
};

type PlainResponse = {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateElementPayload(key: string, raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return `elements.${key} 不是对象`;
  const item = raw as Record<string, unknown>;

  if (typeof item.id !== 'string' || !item.id || item.id.length > 320) return `elements.${key}.id 非法`;
  if (typeof item.sceneId !== 'string' || !item.sceneId || item.sceneId.length > 64) return `elements.${key}.sceneId 非法`;
  if (typeof item.selector !== 'string') return `elements.${key}.selector 缺失`;
  if (item.selector.length < 1 || item.selector.length > 240) return `elements.${key}.selector 长度越界`;
  if (UNSAFE_SELECTOR_CHARS.test(item.selector)) return `elements.${key}.selector 含非法字符`;
  if (/<\/style/i.test(item.selector)) return `elements.${key}.selector 含非法字符`;
  if (typeof item.label !== 'string' || item.label.length > 120) return `elements.${key}.label 非法`;
  if (!LAYOUT_ELEMENT_SCOPES.includes(item.scope as (typeof LAYOUT_ELEMENT_SCOPES)[number])) {
    return `elements.${key}.scope 非法`;
  }

  for (const field of LAYOUT_ELEMENT_NUMBERS) {
    if (item[field] !== undefined && !isFiniteNumber(item[field])) return `elements.${key}.${field} 必须为有限数字`;
  }
  for (const field of LAYOUT_ELEMENT_STRINGS) {
    if (item[field] !== undefined && typeof item[field] !== 'string') return `elements.${key}.${field} 必须为字符串`;
  }
  if (item.material !== undefined && !LAYOUT_ELEMENT_MATERIALS.includes(item.material as (typeof LAYOUT_ELEMENT_MATERIALS)[number])) {
    return `elements.${key}.material 非法`;
  }
  if (item.shadow !== undefined && !LAYOUT_ELEMENT_SHADOWS.includes(item.shadow as (typeof LAYOUT_ELEMENT_SHADOWS)[number])) {
    return `elements.${key}.shadow 非法`;
  }
  if (item.textAlign !== undefined && !LAYOUT_ELEMENT_ALIGNS.includes(item.textAlign as (typeof LAYOUT_ELEMENT_ALIGNS)[number])) {
    return `elements.${key}.textAlign 非法`;
  }
  return null;
}

/** 校验开发态写回的布局 JSON，返回错误信息；通过则返回 null */
function validateLayoutPayload(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return '请求体不是对象';
  const config = raw as Record<string, unknown>;
  if (config.version !== 1) return 'version 必须为 1';

  const sect = config.sect as Record<string, unknown> | undefined;
  const buildings = sect?.buildings as Record<string, unknown> | undefined;
  if (!sect || typeof sect !== 'object' || !buildings || typeof buildings !== 'object') return '缺少 sect.buildings';

  for (const id of LAYOUT_BUILDING_IDS) {
    const entry = buildings[id] as Record<string, unknown> | undefined;
    if (!entry || typeof entry !== 'object') return `缺少建筑 ${id}`;
    for (const field of ['spriteX', 'spriteY', 'spriteW', 'spriteH', 'labelX', 'labelY']) {
      if (!isFiniteNumber(entry[field])) return `${id}.${field} 必须为有限数字`;
    }
    const contour = entry.contour;
    if (!Array.isArray(contour) || contour.length < 3) return `${id}.contour 至少需要 3 个顶点`;
  }

  const combat = config.combat as Record<string, unknown> | undefined;
  if (!combat || typeof combat !== 'object') return '缺少 combat';
  for (const field of ['stageMinHeightPx', 'unitWidthPx', 'unitGapPx', 'unitArtHeightPx']) {
    if (!isFiniteNumber(combat[field])) return `combat.${field} 必须为有限数字`;
  }

  const elements = config.elements;
  if (elements !== undefined) {
    if (!elements || typeof elements !== 'object' || Array.isArray(elements)) return 'elements 必须是对象';
    for (const [key, value] of Object.entries(elements as Record<string, unknown>)) {
      const elementError = validateElementPayload(key, value);
      if (elementError) return elementError;
    }
  }

  return null;
}

const MAX_LAYOUT_BODY_BYTES = 512 * 1024;

/** 仅开发态生效：把编辑器里的布局写回 src/data/uiLayoutConfig.json */
function createSaveLayoutPlugin() {
  return {
    name: 'wxmj-dev-save-layout',
    apply: 'serve' as const,
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/__wxmj_dev/save-layout', (rawReq: unknown, rawRes: unknown, rawNext: () => void) => {
        const req = rawReq as PlainRequest;
        const res = rawRes as PlainResponse;
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: '仅接受 POST' }));
          return;
        }

        const fail = (status: number, message: string): void => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: message }));
        };

        let size = 0;
        const chunks: string[] = [];
        let aborted = false;

        req.on('data', (payload) => {
          if (aborted) return;
          const text = typeof payload === 'string' ? payload : payload == null ? '' : String(payload);
          size += new TextEncoder().encode(text).length;
          if (size > MAX_LAYOUT_BODY_BYTES) {
            aborted = true;
            fail(400, '请求体超过 512KB 限制');
            return;
          }
          chunks.push(text);
        });

        req.on('error', () => {
          if (!aborted) fail(500, '读取请求体失败');
        });

        req.on('end', () => {
          if (aborted) return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(chunks.join(''));
          } catch {
            fail(400, 'JSON 解析失败');
            return;
          }
          const error = validateLayoutPayload(parsed);
          if (error) {
            fail(400, error);
            return;
          }

          void (async () => {
            try {
              const fsModuleName = 'node:fs';
              const pathModuleName = 'node:path';
              const fs = (await import(/* @vite-ignore */ fsModuleName)) as unknown as {
                promises: { writeFile(path: string, data: string, encoding: string): Promise<void> };
              };
              const path = (await import(/* @vite-ignore */ pathModuleName)) as unknown as {
                join(...parts: string[]): string;
              };
              const target = path.join(process.cwd(), 'src', 'data', 'uiLayoutConfig.json');
              await fs.promises.writeFile(target, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: true, savedAt: new Date().toISOString() }));
            } catch (error) {
              fail(500, error instanceof Error ? error.message : '写入布局文件失败');
            }
          })();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), createSaveLayoutPlugin()],
  base: process.env?.VITE_BASE_URL || './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-pixi': ['pixi.js'],
        },
      },
    },
  },
  server: {
    watch: {
      ignored: ['**/material/**', '**/.handoff/**', '**/.git/**'],
    },
  },
});
