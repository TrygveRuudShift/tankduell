/** Reads the QR code on the other device with this one's camera. */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Modal } from './bits.tsx';

/** The room code in a scanned link, or in a bare code. */
export function codeIn(text: string): string { return /(?:[?&]join=|#join-)([A-Z0-9]{4,5})\b/i.exec(text)?.[1].toUpperCase() ?? (/^[A-Z0-9]{4,5}$/.test(text.trim()) ? text.trim() : ''); }
type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };

export function Scan({ stream, onCode, onClose }: { stream: MediaStream; onCode: (code: string) => void; onClose: () => void }): JSX.Element {
  const ref = useRef<HTMLVideoElement>(null), [hint, setHint] = useState('Point the camera at the code on the other screen.');
  useEffect(() => {
    let on = true; const v = ref.current!; v.srcObject = stream; void v.play().catch(() => {});
    void (async () => {
      const D = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      let own: Detector | null = null; try { own = D ? new D({ formats: ['qr_code'] }) : null; } catch { /* use ours */ }
      const { default: jsQR } = await import('jsqr'), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
      while (on) {
        await new Promise(r => setTimeout(r, 160));
        if (!on || v.readyState < 2 || !v.videoWidth) continue;
        let text = '';
        if (own) try { text = (await own.detect(v))[0]?.rawValue ?? ''; } catch { own = null; }
        if (!text) { const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); text = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data ?? ''; }
        if (!on || !text) continue;
        const code = codeIn(text); if (code) { on = false; onCode(code); } else setHint('That is not a Tankduell code.');
      }
    })().catch(() => setHint('The scanner could not start. Type the code instead.'));
    return () => { on = false; stream.getTracks().forEach(t => t.stop()); };
  }, []);
  return <Modal title="Scan the code" onClose={onClose} w="30rem"><video ref={ref} class="scan" playsInline muted /><p class="sub mid">{hint}</p></Modal>;
}
