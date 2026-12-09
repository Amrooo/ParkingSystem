export interface EvidenceStampMeta {
  areaId: string;
  zoneId: string;
  slotId: string;
  inspectorId: string;
  plate?: string;
  timestampIso?: string;
}

/**
 * Permanently burns an official enforcement evidence watermark bar onto a captured/uploaded
 * vehicle photo (Parking Area ID, Zone ID, Slot ID, Inspector ID, Plate, and Date/Time).
 */
export async function stampEvidencePhoto(
  sourceDataUrl: string,
  meta: EvidenceStampMeta
): Promise<string> {
  if (typeof window === 'undefined' || !sourceDataUrl.startsWith('data:image/')) {
    return sourceDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxEdge = 1440;
        const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(480, Math.round((img.width || 960) * scale));
        const h = Math.max(320, Math.round((img.height || 640) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceDataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);

        // Calculate proportional typography and footer height
        const barH = Math.max(66, Math.round(h * 0.13));
        const padX = Math.max(14, Math.round(w * 0.022));
        const fontMain = Math.max(13, Math.round(barH * 0.25));
        const fontSub = Math.max(11, Math.round(barH * 0.21));

        // High-contrast dark evidence footer strip
        const grad = ctx.createLinearGradient(0, h - barH - 12, 0, h);
        grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
        grad.addColorStop(0.18, 'rgba(15, 23, 42, 0.86)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0.94)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h - barH - 12, w, barH + 12);

        // Crisp accent top hairline
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(0, h - barH, w, 2);

        const dt = meta.timestampIso ? new Date(meta.timestampIso) : new Date();
        const pad2 = (n: number) => String(n).padStart(2, '0');
        const dateTimeStr = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;

        const areaLabel = (meta.areaId || 'ALL').toUpperCase();
        const zoneLabel = (meta.zoneId || '—').toUpperCase();
        const slotLabel = (meta.slotId || '—').toUpperCase();
        const inspectorLabel = (meta.inspectorId || 'INS-01').toUpperCase();
        const plateLabel = meta.plate?.trim() ? meta.plate.trim().toUpperCase() : 'UNSPECIFIED';

        // Row 1 (Left): Parking ID, Zone, Slot ID
        ctx.font = `700 ${fontMain}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle = '#F8FAFC';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(
          `PARKING: ${areaLabel} (${zoneLabel})   |   SLOT: ${slotLabel}`,
          padX,
          h - barH * 0.66
        );

        // Row 1 (Right): Official Badge + Plate
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FDE047';
        ctx.fillText(`PLATE: ${plateLabel}`, w - padX, h - barH * 0.66);

        // Row 2 (Left): Inspector ID
        ctx.font = `600 ${fontSub}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#BAE6FD';
        ctx.fillText(`INSPECTOR ID: ${inspectorLabel}   |   SAAED VERIFIED EVIDENCE`, padX, h - barH * 0.28);

        // Row 2 (Right): Date & Time
        ctx.textAlign = 'right';
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(`DATE/TIME: ${dateTimeStr}`, w - padX, h - barH * 0.28);

        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}
