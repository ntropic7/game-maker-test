// 바둑판 조각: 화면보다 훨씬 큰 그림(마을 땅 · 맵 밖 숲)을 조각으로 잘라 두고 화면에 걸친 조각만 그린다.
// v0.31에서 마을을 넓히니 땅 한 장이 30MB가 됐다. 한 프레임에 물리는 그림이 32MB쯤을 넘으면 브라우저가 그리던 도중에 캔버스를 한 번 비우는데,
// 그 일이 프레임마다 생겨 주 스레드가 몇 배로 붙잡혔다. 조각으로 나누면 한 프레임에 쓰는 것이 10MB 안쪽이다.
const TILE_PX = 640; // 조각의 한 변
const TILE_LAP = 2; // 조각끼리 겹치는 픽셀: 부드럽게 깎이는 가장자리에 틈이 비치지 않게

// canvas를 잘라 [{ canvas, x, y, w, h }]로(자리와 크기는 월드 단위). left · top = 그림 왼쪽 위의 월드 자리, scale = 월드 1단위당 픽셀,
// empty(x0, y0, x1, y1) = 빈 조각이면 true(담지 않는다). 다 자르면 큰 그림은 비운다. 한 줄마다 쉰다(yield)
export function* tileCut(canvas, { left, top, scale, empty = null }) {
  const tiles = [];
  for (let y = 0; y < canvas.height; y += TILE_PX) {
    for (let x = 0; x < canvas.width; x += TILE_PX) {
      const w = Math.min(TILE_PX + TILE_LAP, canvas.width - x);
      const h = Math.min(TILE_PX + TILE_LAP, canvas.height - y);
      const tile = { canvas: null, x: left + x / scale, y: top + y / scale, w: w / scale, h: h / scale };
      if (empty && empty(tile.x, tile.y, tile.x + tile.w, tile.y + tile.h)) continue;
      tile.canvas = document.createElement('canvas');
      tile.canvas.width = w;
      tile.canvas.height = h;
      tile.canvas.getContext('2d').drawImage(canvas, -x, -y);
      tiles.push(tile);
    }
    yield;
  }
  canvas.width = canvas.height = 0;
  return tiles;
}

// 카메라에 걸친 조각만. pad = 흔들림 여유
export function tileDraw(target, tiles, camera, pad = 40) {
  const halfW = camera.viewW / 2 + pad;
  const halfH = camera.viewH / 2 + pad;
  for (const tile of tiles) {
    if (tile.x >= camera.x + halfW || tile.x + tile.w <= camera.x - halfW || tile.y >= camera.y + halfH || tile.y + tile.h <= camera.y - halfH) continue;
    target.drawImage(tile.canvas, tile.x, tile.y, tile.w, tile.h);
  }
}
