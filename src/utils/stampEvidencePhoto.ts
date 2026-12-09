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
 * Automatically adapts between 2-row (landscape) and 3-row stacked (portrait/narrow) layouts
 * using measured text widths so text NEVER overlaps on any aspect ratio.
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
        const maxEdge = 1024;
        const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(360, Math.round((img.width || 960) * scale));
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

        const dt = meta.timestampIso ? new Date(meta.timestampIso) : new Date();
        const pad2 = (n: number) => String(n).padStart(2, '0');
        const dateTimeStr = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;

        const areaLabel = (meta.areaId || 'ALL').toUpperCase();
        const zoneLabel = (meta.zoneId || '—').toUpperCase();
        const slotLabel = (meta.slotId || '—').toUpperCase();
        const inspectorLabel = (meta.inspectorId || 'INS-01').toUpperCase();
        const plateLabel = meta.plate?.trim() ? meta.plate.trim().toUpperCase() : 'UNSPECIFIED';

        const padX = Math.max(12, Math.round(w * 0.025));
        const availW = Math.max(120, w - padX * 2);

        // Size fonts primarily off width so portrait photos never overflow horizontally
        const baseFont = Math.max(11, Math.min(20, Math.round(w * 0.024)));
        const subFont = Math.max(10, Math.min(17, Math.round(baseFont * 0.86)));

        const row1Left = `PARKING: ${areaLabel} (${zoneLabel})  |  SLOT: ${slotLabel}`;
        const row1Right = `PLATE: ${plateLabel}`;
        const row2Left = `INSPECTOR: ${inspectorLabel}  |  SAAED VERIFIED`;
        const row2Right = `DATE/TIME: ${dateTimeStr}`;

        ctx.font = `700 ${baseFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const r1Needed = ctx.measureText(row1Left).width + ctx.measureText(row1Right).width + 20;
        ctx.font = `600 ${subFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const r2Needed = ctx.measureText(row2Left).width + ctx.measureText(row2Right).width + 20;

        const useStacked = r1Needed > availW || r2Needed > availW;
        const lineGap = Math.round(baseFont * 1.45);
        const barH = useStacked
          ? Math.max(74, Math.round(lineGap * 3 + 18))
          : Math.max(58, Math.round(lineGap * 2 + 18));

        // High-contrast dark evidence footer strip
        const grad = ctx.createLinearGradient(0, h - barH - 12, 0, h);
        grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
        grad.addColorStop(0.18, 'rgba(15, 23, 42, 0.88)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h - barH - 12, w, barH + 12);

        // Crisp accent top hairline
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(0, h - barH, w, 2);

        ctx.textBaseline = 'middle';

        if (useStacked) {
          // Portrait / narrow layout: 3 clean left-aligned rows — zero horizontal overlap possible
          const stackMain = Math.max(10, Math.min(baseFont, Math.round(w * 0.028)));
          const stackSub = Math.max(9.5, Math.round(stackMain * 0.88));
          const y1 = h - barH + Math.round(barH * 0.22);
          const y2 = h - barH + Math.round(barH * 0.52);
          const y3 = h - barH + Math.round(barH * 0.82);

          ctx.textAlign = 'left';
          ctx.font = `700 ${stackMain}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText(`PARKING: ${areaLabel} (${zoneLabel})  |  SLOT: ${slotLabel}`, padX, y1, availW);

          ctx.fillStyle = '#FDE047';
          ctx.fillText(`PLATE: ${plateLabel}  |  INSPECTOR: ${inspectorLabel}`, padX, y2, availW);

          ctx.font = `600 ${stackSub}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillStyle = '#BAE6FD';
          ctx.fillText(`DATE/TIME: ${dateTimeStr}  |  SAAED VERIFIED`, padX, y3, availW);
        } else {
          // Landscape layout: 2 clean rows with guaranteed gap between left & right columns
          const y1 = h - barH + Math.round(barH * 0.34);
          const y2 = h - barH + Math.round(barH * 0.72);

          ctx.font = `700 ${baseFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'left';
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText(row1Left, padX, y1, availW * 0.66);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#FDE047';
          ctx.fillText(row1Right, w - padX, y1, availW * 0.32);

          ctx.font = `600 ${subFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'left';
          ctx.fillStyle = '#BAE6FD';
          ctx.fillText(row2Left, padX, y2, availW * 0.58);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#E2E8F0';
          ctx.fillText(row2Right, w - padX, y2, availW * 0.40);
        }

        resolve(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}
