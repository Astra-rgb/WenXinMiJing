import { useEffect } from 'react';
import { SceneManager } from './scenes/SceneManager';
import { resolveAsset } from './data/manifests/assetRegistry';
import './ui/theme/inkTheme.css';
import './vfx/filters.css';

function toCssUrl(src: string): string {
  try {
    const resolved = typeof document !== 'undefined' && document.baseURI ? new URL(src, document.baseURI).href : src;
    return `url("${resolved}")`;
  } catch {
    return `url("${src}")`;
  }
}

export default function App(): JSX.Element {
  useEffect(() => {
    const root = document.documentElement.style;
    const panel9 = resolveAsset('ui.panel_frame_9slice').src;
    const slotSq = resolveAsset('ui.slot_frame_square').src;
    const sealBtn = resolveAsset('ui.btn_seal_vermilion').src;
    const silkBtn = resolveAsset('ui.btn_silk_secondary').src;
    if (panel9) root.setProperty('--ink-asset-panel-9slice', toCssUrl(panel9));
    if (slotSq) root.setProperty('--ink-asset-slot-square', toCssUrl(slotSq));
    if (sealBtn) root.setProperty('--ink-asset-btn-seal', toCssUrl(sealBtn));
    if (silkBtn) root.setProperty('--ink-asset-btn-silk', toCssUrl(silkBtn));
  }, []);

  return <SceneManager />;
}
