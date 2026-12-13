import { useEffect } from 'react';
import { SceneManager } from './scenes/SceneManager';
import { resolveAsset } from './data/manifests/assetRegistry';
import './ui/theme/inkTheme.css';
import './vfx/filters.css';

export default function App(): JSX.Element {
  useEffect(() => {
    const root = document.documentElement.style;
    const panel9 = resolveAsset('ui.panel_frame_9slice').src;
    const slotSq = resolveAsset('ui.slot_frame_square').src;
    const sealBtn = resolveAsset('ui.btn_seal_vermilion').src;
    const silkBtn = resolveAsset('ui.btn_silk_secondary').src;
    if (panel9) root.setProperty('--ink-asset-panel-9slice', `url("${panel9}")`);
    if (slotSq) root.setProperty('--ink-asset-slot-square', `url("${slotSq}")`);
    if (sealBtn) root.setProperty('--ink-asset-btn-seal', `url("${sealBtn}")`);
    if (silkBtn) root.setProperty('--ink-asset-btn-silk', `url("${silkBtn}")`);
  }, []);

  return <SceneManager />;
}
