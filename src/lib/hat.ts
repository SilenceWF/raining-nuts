/** Canvas version of <SantaHat/> for the share card. (x, y) = centre of the fur band, w = band width. */
export function drawHat(c: CanvasRenderingContext2D, x: number, y: number, w: number, rot = -0.2) {
  const k = w / 58;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(k, k); c.translate(-32, -46.5);
  c.lineJoin = "round";
  c.fillStyle = "#e8283f"; c.strokeStyle = "#8a1020"; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(8, 45); c.bezierCurveTo(7, 25, 21, 10, 39, 11); c.bezierCurveTo(50, 12, 58, 19, 60, 33); c.lineTo(58, 45); c.closePath(); c.fill(); c.stroke();
  c.globalAlpha = 0.55; c.fillStyle = "#ff6a7c";
  c.beginPath(); c.moveTo(14, 40); c.bezierCurveTo(15, 27, 24, 17, 36, 16); c.bezierCurveTo(30, 22, 28, 31, 29, 40); c.closePath(); c.fill(); c.globalAlpha = 1;
  c.fillStyle = "#fff"; c.strokeStyle = "#b9cbe4"; c.lineWidth = 1.6;
  c.beginPath(); c.arc(59.5, 33, 7.2, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(3, 40, 58, 13, 6.5); c.fill(); c.stroke();
  c.restore();
}
