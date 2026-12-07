// 고정 크기 격자 공간 해시. 적 수백 마리와 탄·줄·고리 판정을 매 프레임 O(n)에 가깝게 처리한다.
export function createGrid(width, height, cellSize = 64) {
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));
  const cells = Array.from({ length: cols * rows }, () => []);
  const cellOf = (x, y) => {
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(x / cellSize)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(y / cellSize)));
    return cy * cols + cx;
  };
  return {
    clear() {
      for (const cell of cells) cell.length = 0;
    },
    insert(item) {
      cells[cellOf(item.x, item.y)].push(item);
    },
    // 반경 안 후보를 out 배열에 담는다(정확한 거리 검사는 호출자가 한다).
    query(x, y, radius, out = []) {
      out.length = 0;
      const minX = Math.max(0, Math.floor((x - radius) / cellSize));
      const maxX = Math.min(cols - 1, Math.floor((x + radius) / cellSize));
      const minY = Math.max(0, Math.floor((y - radius) / cellSize));
      const maxY = Math.min(rows - 1, Math.floor((y + radius) / cellSize));
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const cell = cells[cy * cols + cx];
          for (let i = 0; i < cell.length; i++) out.push(cell[i]);
        }
      }
      return out;
    },
  };
}
