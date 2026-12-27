let currentDraggingTreasureId: string | null = null;

/** 页面内法宝拖拽状态兜底，避免部分浏览器环境 dataTransfer 为空导致无法放落 */
export function setDraggingTreasureId(treasureId: string | null): void {
  currentDraggingTreasureId = treasureId;
}

export function getDraggingTreasureId(): string | null {
  return currentDraggingTreasureId;
}
