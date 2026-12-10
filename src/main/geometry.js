export function clampToDisplays(pos, width, displays, primaryIndex) {
  if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
    for (const { workArea: w } of displays) {
      const inside = pos.x >= w.x && pos.x < w.x + w.width && pos.y >= w.y && pos.y < w.y + w.height;
      if (inside && pos.x + width <= w.x + w.width) return { x: pos.x, y: pos.y };
    }
  }
  const w = displays[primaryIndex].workArea;
  return { x: w.x + w.width - width, y: w.y };
}

export function nearestEdge(b, workArea) {
  const center = b.x + b.width / 2;
  return center < workArea.x + workArea.width / 2 ? 'left' : 'right';
}

// 視窗改成 width 寬, 右緣不動(往左加寬或還原)
export function widenLeft(bounds, width) {
  return { x: bounds.x + bounds.width - width, y: bounds.y, width, height: bounds.height };
}
