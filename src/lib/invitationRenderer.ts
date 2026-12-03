import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import {
  EventConfigData,
  formatDisplayVenue,
  formatRecipientLeadLine,
  formatRecipientPage2Heading,
  formatRecipientPage2Note,
  formatRecipientPassHeading,
  formatRecipientSalutationParts,
  getInvitationCardPalette,
  InvitationCardColor,
  InvitationCardPalette,
  normalizeCardColor,
  normalizeInvitationClass,
  QR_PASS_SCAN_NOTE,
  RecipientType,
  ZEPHYR_LOGO_IMAGE_PATH,
} from './zephyrLogic';

export interface PrintableInvitation {
  uniqueCode: string;
  firstName: string;
  lastName: string;
  guestEmail?: string;
  recipientType?: RecipientType;
  qrMode?: 'checkin' | 'mailto';
  studentClass?: string;
  cardColor?: InvitationCardColor;
  eventDate?: string;
  eventTime?: string;
  eventVenue?: string;
  checkinUrl: string;
}

export async function generateQrDataUrl(checkinUrl: string, width = 1024): Promise<string> {
  return QRCode.toDataURL(checkinUrl, {
    width,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  width: number,
  angleRad: number,
  fill: string,
  veinColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width, -length * 0.28, width * 0.85, -length * 0.78, 0, -length);
  ctx.bezierCurveTo(-width * 0.85, -length * 0.78, -width, -length * 0.28, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -length * 0.9);
  ctx.stroke();

  ctx.restore();
}

function drawBotanicalSpray(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  scaleX: number,
  scaleY: number,
  palette: InvitationCardPalette
) {
  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scaleX, scaleY);

  // Delicate curved pastel stems
  ctx.strokeStyle = palette.stemStroke;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-20, 40);
  ctx.bezierCurveTo(60, 20, 150, 90, 230, 195);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, -20);
  ctx.bezierCurveTo(95, 45, 190, 55, 290, 20);
  ctx.stroke();

  // Primary pastel leaves
  drawLeaf(ctx, 55, 30, 125, 34, 0.95, palette.leaves[0], palette.veinColor);
  drawLeaf(ctx, 115, 72, 138, 36, 1.32, palette.leaves[1], palette.veinColor);
  drawLeaf(ctx, 175, 115, 118, 30, 1.05, palette.leaves[2], palette.veinColor);
  drawLeaf(ctx, 45, 110, 130, 32, 1.68, palette.leaves[3], palette.veinColor);

  // Companion pastel accent leaves
  drawLeaf(ctx, 25, 155, 135, 34, 1.98, palette.leaves[4], palette.veinColor);
  drawLeaf(ctx, 88, 185, 108, 28, 1.65, palette.leaves[5], palette.veinColor);
  drawLeaf(ctx, 145, 35, 95, 24, 0.72, palette.leaves[6], palette.veinColor);

  // Small accent stars
  drawFourPointStar(ctx, 195, 145, 12, 3.2, palette.starColor);
  drawFourPointStar(ctx, 228, 172, 8, 2.2, palette.starColor);
  drawFourPointStar(ctx, 168, 190, 6.5, 1.8, palette.starColor);

  ctx.restore();
}

function drawZephyrEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1,
  palette: InvitationCardPalette = getInvitationCardPalette('green')
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const leftLeaves = [
    { angle: -1.18, len: 74, w: 18, color: palette.leaves[0], x: -24, y: -12 },
    { angle: -1.52, len: 86, w: 20, color: palette.leaves[2], x: -26, y: 0 },
    { angle: -1.88, len: 70, w: 17, color: palette.leaves[1], x: -22, y: 12 },
  ];
  for (const lf of leftLeaves) {
    drawLeaf(ctx, lf.x, lf.y, lf.len, lf.w, lf.angle, lf.color, 'rgba(255,255,255,0.4)');
  }

  const rightLeaves = [
    { angle: 1.18, len: 74, w: 18, color: palette.leaves[0], x: 24, y: -12 },
    { angle: 1.52, len: 86, w: 20, color: palette.leaves[2], x: 26, y: 0 },
    { angle: 1.88, len: 70, w: 17, color: palette.leaves[1], x: 22, y: 12 },
  ];
  for (const lf of rightLeaves) {
    drawLeaf(ctx, lf.x, lf.y, lf.len, lf.w, lf.angle, lf.color, 'rgba(255,255,255,0.4)');
  }

  ctx.fillStyle = palette.frameOuter;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.bezierCurveTo(28, -28, 34, -8, 25, 18);
  ctx.bezierCurveTo(18, 36, 8, 42, 0, 44);
  ctx.bezierCurveTo(-8, 42, -18, 36, -25, 18);
  ctx.bezierCurveTo(-34, -8, -28, -28, 0, -28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.triptychHeaderText;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.bezierCurveTo(15, -20, 14, 0, 0, 14);
  ctx.bezierCurveTo(-14, 0, -15, -20, 0, -26);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.cardGradient[0];
  ctx.beginPath();
  ctx.ellipse(-13, -4, 7.5, 4, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(13, -4, 7.5, 4, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = wrapTextLines(ctx, text, maxWidth);
  let y = startY;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
  return y;
}

function wrapLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = wrapTextLines(ctx, text, maxWidth);
  let y = startY;
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  ctx.fillText(`${clipped}…`, x, y);
}

function drawDividerWithStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfWidth: number,
  palette: InvitationCardPalette
) {
  ctx.save();
  ctx.strokeStyle = palette.dividerLine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, y);
  ctx.lineTo(cx - 24, y);
  ctx.moveTo(cx + 24, y);
  ctx.lineTo(cx + halfWidth, y);
  ctx.stroke();
  drawFourPointStar(ctx, cx, y, 16, 4.5, palette.starColor);
  ctx.restore();
}

function drawCalendarIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  drawRoundedRect(ctx, cx - 17, cy - 15, 34, 32, 4);
  ctx.stroke();
  ctx.fillRect(cx - 17, cy - 15, 34, 9);
  ctx.fillRect(cx - 10, cy - 21, 4, 8);
  ctx.fillRect(cx + 6, cy - 21, 4, 8);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(cx - 10 + col * 8, cy + row * 7, 4, 4);
    }
  }
  ctx.restore();
}

function drawClockIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + 8, cy + 5);
  ctx.stroke();
  ctx.restore();
}

function drawClassIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  // Mortarboard diamond top
  ctx.beginPath();
  ctx.moveTo(cx, cy - 15);
  ctx.lineTo(cx + 20, cy - 4);
  ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx - 20, cy - 4);
  ctx.closePath();
  ctx.fill();
  // Cap base
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 2);
  ctx.lineTo(cx - 12, cy + 12);
  ctx.quadraticCurveTo(cx, cy + 18, cx + 12, cy + 12);
  ctx.lineTo(cx + 12, cy + 2);
  ctx.stroke();
  // Tassel
  ctx.beginPath();
  ctx.moveTo(cx + 18, cy - 3);
  ctx.lineTo(cx + 18, cy + 12);
  ctx.stroke();
  ctx.restore();
}

function drawPinIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  holeBg: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 19);
  ctx.bezierCurveTo(cx - 15, cy + 4, cx - 16, cy - 16, cx, cy - 18);
  ctx.bezierCurveTo(cx + 16, cy - 16, cx + 15, cy + 4, cx, cy + 19);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = holeBg;
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPastelCardBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: InvitationCardPalette
) {
  // 1. Pastel base gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.cardGradient[0]);
  bgGrad.addColorStop(0.52, palette.cardGradient[1]);
  bgGrad.addColorStop(1, palette.cardGradient[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Dreamy pastel corner washes
  const washes = [
    { x: 120, y: 150, r: 460, color: palette.washes[0] },
    { x: width - 110, y: 170, r: 430, color: palette.washes[1] },
    { x: 140, y: height - 220, r: 430, color: palette.washes[2] },
    { x: width - 130, y: height - 200, r: 430, color: palette.washes[3] },
  ];
  for (const w of washes) {
    const grad = ctx.createRadialGradient(w.x, w.y, 20, w.x, w.y, w.r);
    grad.addColorStop(0, w.color);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Bottom layered flowing pastel waves
  ctx.save();
  ctx.fillStyle = palette.waves[0];
  ctx.beginPath();
  ctx.moveTo(0, height - 215);
  ctx.bezierCurveTo(360, height - 135, 740, height - 265, width, height - 185);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.waves[1];
  ctx.beginPath();
  ctx.moveTo(0, height - 145);
  ctx.bezierCurveTo(410, height - 225, 920, height - 100, width, height - 195);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.waves[2];
  ctx.beginPath();
  ctx.moveTo(0, height - 80);
  ctx.bezierCurveTo(380, height - 145, 980, height - 35, width, height - 120);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Double archival hairline rectangular frame
  ctx.save();
  ctx.strokeStyle = palette.frameOuter;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(32, 32, width - 64, height - 64);
  ctx.strokeStyle = palette.frameInner;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(45, 45, width - 90, height - 90);
  ctx.restore();

  // 4. Pastel botanical corner sprays
  drawBotanicalSpray(ctx, 18, 22, 1, 1, palette);
  drawBotanicalSpray(ctx, width - 18, 22, -1, 1, palette);
  drawBotanicalSpray(ctx, 20, height - 20, 1, -1, palette);
  drawBotanicalSpray(ctx, width - 20, height - 20, -1, -1, palette);
}

interface RenderOptions {
  scale?: number;
  mimeType?: 'image/png' | 'image/jpeg';
  quality?: number;
}

const pastelCardBaseCache = new Map<string, HTMLCanvasElement>();

function getCachedPastelCardBase(
  scale: number,
  palette: InvitationCardPalette
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${palette.id}::${scale}`;
  const cached = pastelCardBaseCache.get(cacheKey);
  if (cached) return cached;

  const width = 1400;
  const height = 1980;
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = Math.round(width * scale);
  bgCanvas.height = Math.round(height * scale);
  const bgCtx = bgCanvas.getContext('2d');
  if (!bgCtx) return null;
  if (scale !== 1) {
    bgCtx.scale(scale, scale);
  }
  drawPastelCardBase(bgCtx, width, height, palette);
  pastelCardBaseCache.set(cacheKey, bgCanvas);
  return bgCanvas;
}

function drawPastelCardFromCache(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  palette: InvitationCardPalette
) {
  const cached = getCachedPastelCardBase(scale, palette);
  if (cached) {
    ctx.drawImage(cached, 0, 0, width, height);
    return;
  }
  drawPastelCardBase(ctx, width, height, palette);
}

function drawQrMatrixOnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number
) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const data = qr.modules.data;
  const quietModules = 2;
  const totalModules = moduleCount + quietModules * 2;
  const cell = size / totalModules;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = '#000000';
  for (let row = 0; row < moduleCount; row++) {
    const rowOffset = row * moduleCount;
    for (let col = 0; col < moduleCount; col++) {
      if (data[rowOffset + col]) {
        const px = x + (col + quietModules) * cell;
        const py = y + (row + quietModules) * cell;
        ctx.fillRect(px, py, cell + 0.25, cell + 0.25);
      }
    }
  }
}

let cachedZephyrLogoPromise: Promise<HTMLCanvasElement | null> | null = null;

async function getZephyrLogoCanvas(): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  if (!cachedZephyrLogoPromise) {
    cachedZephyrLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) {
            resolve(null);
            return;
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(c);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = ZEPHYR_LOGO_IMAGE_PATH;
    });
  }
  return cachedZephyrLogoPromise;
}

export async function warmInvitationRendererCache(
  scale = 0.62,
  cardColor?: InvitationCardColor
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  getCachedPastelCardBase(scale, getInvitationCardPalette(cardColor || 'green'));
  await getZephyrLogoCanvas();
}

async function renderInvitationPage1ToDataUrl(
  invitation: PrintableInvitation,
  config: EventConfigData,
  options: RenderOptions = {}
): Promise<string> {
  const scale = options.scale ?? 1;
  const mimeType = options.mimeType ?? 'image/png';
  const quality = options.quality ?? 0.92;
  const width = 1400;
  const height = 1980;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }

  const palette = getInvitationCardPalette(invitation.cardColor ?? config.defaultCardColor);
  drawPastelCardFromCache(ctx, width, height, scale, palette);
  const cx = width / 2;

  // Title Block with An Invitation To + Zephyr Logo
  ctx.fillStyle = palette.eyebrowText;
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A N   I N V I T A T I O N   T O', cx, 185);

  const logoCanvas = await getZephyrLogoCanvas();
  if (logoCanvas) {
    const scaleFactor = Math.min(640 / logoCanvas.width, 210 / logoCanvas.height);
    const drawW = logoCanvas.width * scaleFactor;
    const drawH = logoCanvas.height * scaleFactor;
    ctx.drawImage(logoCanvas, cx - drawW / 2, 335 - drawH / 2, drawW, drawH);
  } else {
    ctx.fillStyle = palette.headingText;
    ctx.font = '500 100px "Lora", Georgia, serif';
    ctx.fillText('ZEPHYR 2026', cx, 335);
  }

  ctx.fillStyle = palette.bodyText;
  ctx.font = 'italic 400 39px "Lora", Georgia, serif';
  const afterTaglineY = wrapCenteredText(ctx, config.festivalTagline, cx, 495, 1080, 56);

  // Mid divider + Warm greeting
  const midDivY = Math.max(650, afterTaglineY + 38);
  drawDividerWithStar(ctx, cx, midDivY, 390, palette);

  const recipientType = invitation.recipientType || 'parent';
  const rawChildName = [invitation.firstName, invitation.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const displayPersonName =
    recipientType === 'general' && /^guest$/i.test(rawChildName) ? '' : rawChildName;

  const salutation = formatRecipientSalutationParts(
    recipientType,
    displayPersonName,
    config.greetingPrefix
  );

  let greetSize = 64;
  while (greetSize > 42) {
    ctx.font = `400 ${greetSize}px "Lora", Georgia, serif`;
    const pW = ctx.measureText(salutation.prefix).width;
    ctx.font = `500 ${greetSize + 2}px "Lora", Georgia, serif`;
    const nW = ctx.measureText(`${salutation.highlighted}${salutation.punctuation}`).width;
    if (pW + nW <= 1120) break;
    greetSize -= 4;
  }

  ctx.font = `400 ${greetSize}px "Lora", Georgia, serif`;
  const prefixText = salutation.prefix;
  const prefixW = ctx.measureText(prefixText).width;
  ctx.font = `500 ${greetSize + 2}px "Lora", Georgia, serif`;
  const nameText = `${salutation.highlighted}${salutation.punctuation}`;
  const nameW = ctx.measureText(nameText).width;
  const totalGreetingW = prefixW + nameW;

  const greetingY = midDivY + 86;
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.headingText;
  ctx.font = `400 ${greetSize}px "Lora", Georgia, serif`;
  ctx.fillText(prefixText, cx - totalGreetingW / 2, greetingY);
  ctx.fillStyle = palette.highlightedNameText;
  ctx.font = `500 ${greetSize + 2}px "Lora", Georgia, serif`;
  ctx.fillText(nameText, cx - totalGreetingW / 2 + prefixW, greetingY);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.leadText;
  ctx.font = '500 42px "Lora", Georgia, serif';
  const afterWelcome1 = wrapCenteredText(
    ctx,
    formatRecipientLeadLine(recipientType, displayPersonName),
    cx,
    greetingY + 88,
    1060,
    56
  );

  ctx.fillStyle = palette.bodyText;
  ctx.font = '400 38px "Lora", Georgia, serif';
  const afterWelcome2 = wrapCenteredText(
    ctx,
    'Join us on campus for an afternoon of student showcases, artistic expression, and shared pride.',
    cx,
    afterWelcome1 + 34,
    1040,
    54
  );

  // Clean Hairline-Framed Date, Timing, Class (& Venue) Strip
  const effectiveDate = (invitation.eventDate || config.eventDate).trim();
  const effectiveTime = (invitation.eventTime || config.eventTime).trim();
  const effectiveClass = normalizeInvitationClass(
    invitation.studentClass ?? config.selectedClasses ?? ''
  );
  const effectiveVenue = formatDisplayVenue(invitation.eventVenue || config.eventVenue);

  const infoBandTopY = Math.max(1170, afterWelcome2 + 48);
  const stripHalfW = 540;

  ctx.save();
  ctx.strokeStyle = palette.stripBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - stripHalfW, infoBandTopY);
  ctx.lineTo(cx + stripHalfW, infoBandTopY);
  ctx.stroke();
  ctx.restore();

  const iconY = infoBandTopY + 50;
  let contentBottomY: number;

  if (effectiveClass && effectiveVenue) {
    // Clean 2x2 Grid when Date, Timing, Class, and Venue are all present
    const colLeftX = cx - 260;
    const colRightX = cx + 260;

    drawCalendarIcon(ctx, colLeftX - 54, iconY, palette.iconDate);
    drawClockIcon(ctx, colRightX - 64, iconY, palette.iconTime);

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.labelText;
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('D A T E', colLeftX - 24, iconY + 1);
    ctx.fillText('T I M I N G', colRightX - 32, iconY + 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = palette.valueText;
    ctx.font = '500 29px "Plus Jakarta Sans", sans-serif';
    const dateEndY = wrapCenteredText(ctx, effectiveDate, colLeftX, iconY + 54, 460, 38);
    const timeEndY = wrapCenteredText(ctx, effectiveTime, colRightX, iconY + 54, 460, 38);

    const row2RuleY = Math.max(iconY + 96, dateEndY + 16, timeEndY + 16);
    ctx.save();
    ctx.strokeStyle = palette.stripDivide;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - stripHalfW, row2RuleY);
    ctx.lineTo(cx + stripHalfW, row2RuleY);
    ctx.stroke();
    ctx.restore();

    const row2IconY = row2RuleY + 42;
    drawClassIcon(ctx, colLeftX - 58, row2IconY, palette.iconClass);
    drawPinIcon(ctx, colRightX - 58, row2IconY, palette.iconVenue, palette.pinHoleBg);

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.labelText;
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('C L A S S', colLeftX - 26, row2IconY + 1);
    ctx.fillText('V E N U E', colRightX - 28, row2IconY + 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = palette.valueText;
    ctx.font = '500 29px "Plus Jakarta Sans", sans-serif';
    const classEndY = wrapCenteredText(ctx, effectiveClass, colLeftX, row2IconY + 52, 460, 38);
    const venueEndY = wrapCenteredText(ctx, effectiveVenue, colRightX, row2IconY + 52, 460, 38);
    contentBottomY = Math.max(row2IconY + 96, classEndY + 18, venueEndY + 18);

    ctx.save();
    ctx.strokeStyle = palette.stripDivide;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, infoBandTopY + 20);
    ctx.lineTo(cx, contentBottomY - 12);
    ctx.stroke();
    ctx.restore();
  } else if (effectiveClass || effectiveVenue) {
    // 3 Balanced Columns: Date | Timing | Class (or Venue)
    const thirdLabel = effectiveClass ? 'C L A S S' : 'V E N U E';
    const thirdValue = effectiveClass || effectiveVenue;
    const colLeftX = cx - 365;
    const colCenterX = cx;
    const colRightX = cx + 365;

    drawCalendarIcon(ctx, colLeftX - 52, iconY, palette.iconDate);
    drawClockIcon(ctx, colCenterX - 60, iconY, palette.iconTime);
    if (effectiveClass) {
      drawClassIcon(ctx, colRightX - 58, iconY, palette.iconClass);
    } else {
      drawPinIcon(ctx, colRightX - 58, iconY, palette.iconVenue, palette.pinHoleBg);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.labelText;
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('D A T E', colLeftX - 24, iconY + 1);
    ctx.fillText('T I M I N G', colCenterX - 30, iconY + 1);
    ctx.fillText(thirdLabel, colRightX - 28, iconY + 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = palette.valueText;
    ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
    const dateEndY = wrapCenteredText(ctx, effectiveDate, colLeftX, iconY + 56, 330, 40);
    const timeEndY = wrapCenteredText(ctx, effectiveTime, colCenterX, iconY + 56, 330, 40);
    const thirdEndY = wrapCenteredText(ctx, thirdValue, colRightX, iconY + 56, 330, 40);
    contentBottomY = Math.max(iconY + 116, dateEndY + 24, timeEndY + 24, thirdEndY + 24);

    ctx.save();
    ctx.strokeStyle = palette.stripDivide;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 182, infoBandTopY + 24);
    ctx.lineTo(cx - 182, contentBottomY - 12);
    ctx.moveTo(cx + 182, infoBandTopY + 24);
    ctx.lineTo(cx + 182, contentBottomY - 12);
    ctx.stroke();
    ctx.restore();
  } else {
    const colLeftX = cx - 245;
    const colRightX = cx + 275;
    const midRuleX = cx + 35;

    drawCalendarIcon(ctx, colLeftX - 54, iconY, palette.iconDate);
    drawClockIcon(ctx, colRightX - 64, iconY, palette.iconTime);

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.labelText;
    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('D A T E', colLeftX - 24, iconY + 1);
    ctx.fillText('T I M I N G', colRightX - 32, iconY + 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = palette.valueText;
    ctx.font = '500 31px "Plus Jakarta Sans", sans-serif';
    const dateEndY = wrapCenteredText(ctx, effectiveDate, colLeftX, iconY + 58, 520, 42);
    const timeEndY = wrapCenteredText(ctx, effectiveTime, colRightX, iconY + 58, 430, 42);
    contentBottomY = Math.max(iconY + 116, dateEndY + 24, timeEndY + 24);

    ctx.save();
    ctx.strokeStyle = palette.stripDivide;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(midRuleX, infoBandTopY + 24);
    ctx.lineTo(midRuleX, contentBottomY - 12);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = palette.stripBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - stripHalfW, contentBottomY);
  ctx.lineTo(cx + stripHalfW, contentBottomY);
  ctx.stroke();
  ctx.restore();

  // Bottom divider + Unique ID + 1 / 2 footer
  const bottomDivY = Math.max(1500, contentBottomY + 68);
  drawDividerWithStar(ctx, cx, bottomDivY, 390, palette);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.bodyText;
  ctx.font = '400 33px "Lora", Georgia, serif';
  ctx.fillText(`Unique ID: ${invitation.uniqueCode}`, cx, bottomDivY + 70);

  ctx.fillStyle = palette.footerText;
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'TURN TO PAGE 2 FOR YOUR DIGITAL ENTRY PASS  ·  1 / 2',
    cx,
    bottomDivY + 122
  );

  return mimeType === 'image/jpeg'
    ? canvas.toDataURL('image/jpeg', quality)
    : canvas.toDataURL('image/png');
}

async function renderInvitationPage2ToDataUrl(
  invitation: PrintableInvitation,
  config: EventConfigData,
  options: RenderOptions = {}
): Promise<string> {
  const scale = options.scale ?? 1;
  const mimeType = options.mimeType ?? 'image/png';
  const quality = options.quality ?? 0.92;
  const width = 1400;
  const height = 1980;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }

  const palette = getInvitationCardPalette(invitation.cardColor ?? config.defaultCardColor);
  drawPastelCardFromCache(ctx, width, height, scale, palette);
  const cx = width / 2;

  const recipientType = invitation.recipientType || 'parent';
  const rawChildName = [invitation.firstName, invitation.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const displayPersonName =
    recipientType === 'general' && /^guest$/i.test(rawChildName) ? '' : rawChildName;

  const effectiveDate = (invitation.eventDate || config.eventDate).trim();
  const effectiveTime = (invitation.eventTime || config.eventTime).trim();
  const effectiveClass = normalizeInvitationClass(
    invitation.studentClass ?? config.selectedClasses ?? ''
  );
  const effectiveVenue = formatDisplayVenue(invitation.eventVenue || config.eventVenue);

  // 1. Compact Top Crest & Page 2 Title
  const logoCanvas2 = await getZephyrLogoCanvas();
  if (logoCanvas2) {
    const scaleFactor2 = Math.min(290 / logoCanvas2.width, 108 / logoCanvas2.height);
    const drawW2 = logoCanvas2.width * scaleFactor2;
    const drawH2 = logoCanvas2.height * scaleFactor2;
    ctx.drawImage(logoCanvas2, cx - drawW2 / 2, 134 - drawH2 / 2, drawW2, drawH2);
  } else {
    drawZephyrEmblem(ctx, cx, 134, 0.74, palette);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.eyebrowText;
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Z E P H Y R   2 0 2 6   ·   ${config.signOff.toUpperCase()}`,
    cx,
    214
  );

  ctx.fillStyle = palette.headingText;
  ctx.font = '500 54px "Lora", Georgia, serif';
  ctx.fillText(formatRecipientPage2Heading(recipientType), cx, 268);

  drawDividerWithStar(ctx, cx, 326, 390, palette);

  // 2. Soft Pastel Note Card
  const cardX = 148;
  const cardW = width - 296;
  const noteY = 366;
  const noteText = formatRecipientPage2Note(recipientType, displayPersonName, config.signOff);

  ctx.font = '400 35px "Lora", Georgia, serif';
  const noteLines = wrapTextLines(ctx, noteText, cardW - 104);
  const noteLineHeight = 49;
  const noteH = Math.max(158, noteLines.length * noteLineHeight + 60);

  ctx.save();
  ctx.fillStyle = palette.noteCardBg;
  ctx.strokeStyle = palette.noteCardBorder;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, cardX, noteY, cardW, noteH, 24);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.noteCardText;
  ctx.font = '400 35px "Lora", Georgia, serif';
  let noteLineY = noteY + (noteH - (noteLines.length - 1) * noteLineHeight) / 2;
  for (const line of noteLines) {
    ctx.fillText(line, cx, noteLineY);
    noteLineY += noteLineHeight;
  }

  // 3. Minimalist Numbered Triptych — An Afternoon Of
  const momentsTopY = noteY + noteH + 54;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.triptychHeaderText;
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('A N   A F T E R N O O N   O F', cx, momentsTopY);

  const triptychRuleTopY = momentsTopY + 34;
  const triptychRuleBottomY = triptychRuleTopY + 152;
  ctx.save();
  ctx.strokeStyle = palette.stripBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, triptychRuleTopY);
  ctx.lineTo(cardX + cardW, triptychRuleTopY);
  ctx.moveTo(cardX, triptychRuleBottomY);
  ctx.lineTo(cardX + cardW, triptychRuleBottomY);
  ctx.moveTo(cardX + cardW / 3, triptychRuleTopY + 18);
  ctx.lineTo(cardX + cardW / 3, triptychRuleBottomY - 18);
  ctx.moveTo(cardX + (cardW * 2) / 3, triptychRuleTopY + 18);
  ctx.lineTo(cardX + (cardW * 2) / 3, triptychRuleBottomY - 18);
  ctx.stroke();
  ctx.restore();

  const moments = [
    { num: '01', title: 'EXHIBITIONS', desc: 'Student inquiry & creative showcases' },
    { num: '02', title: 'PERFORMANCES', desc: 'Music, theatre & stage artistry' },
    { num: '03', title: 'FELLOWSHIP', desc: 'Warm conversations on campus' },
  ];
  const colW = cardW / 3;
  for (let i = 0; i < moments.length; i++) {
    const colCx = cardX + colW * (i + 0.5);
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.triptychHeaderText;
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${moments[i].num} · ${moments[i].title}`, colCx, triptychRuleTopY + 46);

    ctx.fillStyle = palette.bodyText;
    ctx.font = '400 30px "Lora", Georgia, serif';
    wrapCenteredText(ctx, moments[i].desc, colCx, triptychRuleTopY + 90, colW - 44, 38);
  }

  // 4. Centerpiece Digital Entry Pass & Encrypted QR Card
  const passY = triptychRuleBottomY + 52;
  const hasClass = Boolean(effectiveClass);
  const hasVenue = Boolean(effectiveVenue);
  const hasEmail = Boolean(invitation.guestEmail);
  const extraRows = (hasClass ? 1 : 0) + (hasVenue ? 1 : 0) + (hasEmail ? 1 : 0);
  const passH = 362 + extraRows * 38;

  ctx.save();
  ctx.fillStyle = palette.passCardBg;
  ctx.strokeStyle = palette.passCardBorder;
  ctx.lineWidth = 2.4;
  drawRoundedRect(ctx, cardX, passY, cardW, passH, 26);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Strictly constrain left column width so text NEVER reaches or overlaps the QR code box
  const qrBoxSize = 236;
  const qrX = cardX + cardW - qrBoxSize - 46;
  const qrY = passY + 38;
  const leftX = cardX + 46;
  const leftMaxWidth = qrX - leftX - 40;

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.passKickerText;
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('D I G I T A L   E N T R Y   P A S S', leftX, passY + 48);

  ctx.fillStyle = palette.headingText;
  ctx.font = '500 40px "Lora", Georgia, serif';
  drawTruncatedText(
    ctx,
    formatRecipientPassHeading(recipientType, displayPersonName),
    leftX,
    passY + 100,
    leftMaxWidth
  );

  // Hairline rule under heading
  ctx.save();
  ctx.strokeStyle = palette.passRule;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(leftX, passY + 130);
  ctx.lineTo(leftX + leftMaxWidth, passY + 130);
  ctx.stroke();
  ctx.restore();

  let lineY = passY + 170;
  ctx.fillStyle = palette.passValueText;
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  drawTruncatedText(ctx, `Date: ${effectiveDate}`, leftX, lineY, leftMaxWidth);
  lineY += 40;
  drawTruncatedText(ctx, `Time: ${effectiveTime}`, leftX, lineY, leftMaxWidth);
  if (hasClass) {
    lineY += 40;
    drawTruncatedText(ctx, `Class: ${effectiveClass}`, leftX, lineY, leftMaxWidth);
  }
  if (hasVenue) {
    lineY += 40;
    drawTruncatedText(ctx, `Venue: ${effectiveVenue}`, leftX, lineY, leftMaxWidth);
  }
  if (hasEmail && invitation.guestEmail) {
    lineY += 40;
    ctx.fillStyle = palette.leadText;
    ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
    drawTruncatedText(ctx, `Email: ${invitation.guestEmail}`, leftX, lineY, leftMaxWidth);
  }

  // Unique ID badge anchored near bottom-left of pass card
  const codeText = invitation.uniqueCode;
  ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
  const codeW = Math.min(leftMaxWidth, ctx.measureText(codeText).width + 34);
  const badgeY = passY + passH - 72;
  ctx.save();
  ctx.fillStyle = palette.passCodeBg;
  ctx.strokeStyle = palette.passCodeBorder;
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, leftX, badgeY, codeW, 44, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = palette.passCodeText;
  ctx.textAlign = 'left';
  drawTruncatedText(ctx, codeText, leftX + 17, badgeY + 23, codeW - 34);

  // QR Pass box on right side of summary card
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = palette.qrBorder;
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 18);
  ctx.fill();
  ctx.stroke();
  drawQrMatrixOnCanvas(ctx, invitation.checkinUrl, qrX + 14, qrY + 14, qrBoxSize - 28);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.footerText;
  ctx.font = '500 18.5px "Plus Jakarta Sans", sans-serif';
  wrapCenteredText(
    ctx,
    QR_PASS_SCAN_NOTE,
    qrX + qrBoxSize / 2,
    qrY + qrBoxSize + 28,
    qrBoxSize + 36,
    24
  );

  // 5. Bottom Star Divider + Warm Closing & Sign-Off
  const closingDivY = Math.max(1525, passY + passH + 46);
  drawDividerWithStar(ctx, cx, closingDivY, 390, palette);

  const closingY = closingDivY + 56;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.leadText;
  ctx.font = '400 34px "Lora", Georgia, serif';
  ctx.fillText('We look forward to celebrating this day with you.', cx, closingY);

  ctx.fillStyle = palette.valueText;
  ctx.font = '400 32px "Lora", Georgia, serif';
  ctx.fillText('With warm regards,', cx, closingY + 46);
  ctx.font = 'italic 500 36px "Lora", Georgia, serif';
  ctx.fillText(config.signOff, cx, closingY + 86);

  ctx.fillStyle = palette.footerText;
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2 / 2', cx, closingY + 132);

  return mimeType === 'image/jpeg'
    ? canvas.toDataURL('image/jpeg', quality)
    : canvas.toDataURL('image/png');
}

export async function renderInvitationPagesToDataUrls(
  invitation: PrintableInvitation,
  config: EventConfigData,
  options: RenderOptions = {}
): Promise<{ page1DataUrl: string; page2DataUrl: string }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const [page1DataUrl, page2DataUrl] = await Promise.all([
    renderInvitationPage1ToDataUrl(invitation, config, options),
    renderInvitationPage2ToDataUrl(invitation, config, options),
  ]);

  return { page1DataUrl, page2DataUrl };
}

export async function renderInvitationToDataUrl(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  return renderInvitationPage1ToDataUrl(invitation, config);
}

export async function downloadInvitationPngPage(
  invitation: PrintableInvitation,
  config: EventConfigData,
  page: 1 | 2
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const dataUrl =
    page === 1
      ? await renderInvitationPage1ToDataUrl(invitation, config)
      : await renderInvitationPage2ToDataUrl(invitation, config);
  triggerDownload(dataUrl, `${invitation.uniqueCode}_Page${page}.png`);
}

export async function downloadInvitationPng(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<void> {
  await downloadInvitationPngPage(invitation, config, 1);
}

export async function createInvitationPdfBlob(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<Blob> {
  const { page1DataUrl, page2DataUrl } = await renderInvitationPagesToDataUrls(invitation, config);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  pdf.addImage(page1DataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  pdf.addPage('a4', 'portrait');
  pdf.addImage(page2DataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  return pdf.output('blob');
}

export async function createEmailInvitationImages(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<{ page1Base64: string; page2Base64: string }> {
  const { page1DataUrl, page2DataUrl } = await renderInvitationPagesToDataUrls(
    invitation,
    config,
    { scale: 0.72, mimeType: 'image/jpeg', quality: 0.86 }
  );
  return {
    page1Base64: page1DataUrl.split(',')[1] || '',
    page2Base64: page2DataUrl.split(',')[1] || '',
  };
}

export async function createEmailInvitationAssets(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<{ page1Base64: string; page2Base64: string; pdfBlob: Blob }> {
  const { page1DataUrl, page2DataUrl } = await renderInvitationPagesToDataUrls(
    invitation,
    config,
    { scale: 0.85, mimeType: 'image/jpeg', quality: 0.92 }
  );
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(page1DataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'MEDIUM');
  pdf.addPage('a4', 'portrait');
  pdf.addImage(page2DataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'MEDIUM');
  return {
    page1Base64: page1DataUrl.split(',')[1] || '',
    page2Base64: page2DataUrl.split(',')[1] || '',
    pdfBlob: pdf.output('blob'),
  };
}

export async function createEmailInvitationPdfBlob(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<Blob> {
  const { pdfBlob } = await createEmailInvitationAssets(invitation, config);
  return pdfBlob;
}

export async function downloadInvitationPdf(
  invitation: PrintableInvitation,
  config: EventConfigData
): Promise<void> {
  const blob = await createInvitationPdfBlob(invitation, config);
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${invitation.uniqueCode}_A4_2Pages.pdf`);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadQrPng(checkinUrl: string, uniqueCode: string): Promise<void> {
  const dataUrl = await generateQrDataUrl(checkinUrl, 1024);
  triggerDownload(dataUrl, `${uniqueCode}_QR.png`);
}

export async function downloadBulkInvitationsZip(
  invitationList: PrintableInvitation[],
  config: EventConfigData,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const zip = new JSZip();
  const pdfFolder = zip.folder('pdfs');
  const pngFolder = zip.folder('pngs');

  const manifestRows = [
    'Serial No,First Name,Last Name,Class,Email,Event Date,Event Time,Card Color,Unique ID,QR Target',
  ];

  for (let i = 0; i < invitationList.length; i++) {
    const inv = invitationList[i];
    const { page1DataUrl, page2DataUrl } = await renderInvitationPagesToDataUrls(inv, config);
    pngFolder?.file(`${inv.uniqueCode}_Page1.png`, page1DataUrl.split(',')[1], { base64: true });
    pngFolder?.file(`${inv.uniqueCode}_Page2.png`, page2DataUrl.split(',')[1], { base64: true });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    pdf.addImage(page1DataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    pdf.addPage('a4', 'portrait');
    pdf.addImage(page2DataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    const pdfBlob = pdf.output('blob');
    pdfFolder?.file(`${inv.uniqueCode}_A4_2Pages.pdf`, pdfBlob);

    const cls = normalizeInvitationClass(inv.studentClass ?? config.selectedClasses ?? '').replace(/"/g, '""');
    const dt = (inv.eventDate || config.eventDate).replace(/"/g, '""');
    const tm = (inv.eventTime || config.eventTime).replace(/"/g, '""');
    const colorName = normalizeCardColor(inv.cardColor ?? config.defaultCardColor);
    const em = (inv.guestEmail || '').replace(/"/g, '""');
    const qrTarget = (inv.checkinUrl || '').replace(/"/g, '""');

    manifestRows.push(
      `${i + 1},"${inv.firstName.replace(/"/g, '""')}","${inv.lastName.replace(/"/g, '""')}","${cls}","${em}","${dt}","${tm}","${colorName}","${inv.uniqueCode}","${qrTarget}"`
    );

    if (onProgress) onProgress(i + 1, invitationList.length);
    if ((i + 1) % 5 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  zip.file('invitations_manifest.csv', manifestRows.join('\n'));
  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  triggerDownload(url, `zephyr_2026_invitations_bundle.zip`);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
