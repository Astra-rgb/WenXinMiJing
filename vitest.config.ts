import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const nodeProcess = (globalThis as unknown as {
  process?: { cwd(): string; env: Record<string, string> };
}).process;
if (nodeProcess) {
  const localTmp = `${nodeProcess.cwd()}/node_modules/.vitest-tmp`;
  nodeProcess.env.TEMP = localTmp;
  nodeProcess.env.TMP = localTmp;
  nodeProcess.env.TMPDIR = localTmp;
}

export default defineConfig({
  plugins: [react()],
  cacheDir: 'node_modules/.vitest-cache',
  test: {
    environment: 'node',
    fileParallelism: false,
    include: ['tests/**/*.test.ts'],
    reporters: ['default'],
  },
});
