import { Camera, CameraOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const Detector = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;

/**
 * Camera QR scanning with the browser's built-in BarcodeDetector (Chrome on
 * Android — the guard's phone). Elsewhere the guard types the code instead.
 */
export function QrScanner({ onScan, paused }: { onScan: (value: string) => void; paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!on || paused || !Detector) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let cancelled = false;
    const detector = new Detector({ formats: ['qr_code'] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        const tick = async () => {
          if (cancelled) return;
          try {
            const [hit] = await detector.detect(v);
            if (hit?.rawValue) return onScanRef.current(hit.rawValue);
          } catch {
            /* frame not ready */
          }
          timer = window.setTimeout(tick, 250);
        };
        void tick();
      })
      .catch(() => {
        setError('Camera not available — type the pass code instead.');
        setOn(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on, paused]);

  if (!Detector) return <p className="text-sm text-ink-muted">Camera scanning needs Chrome on Android. Type the 8-character code from the visitor’s pass.</p>;

  return (
    <div className="space-y-2">
      {on && !paused && <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-2xl bg-black object-cover" />}
      <Button variant="secondary" icon={on ? <CameraOff className="size-4" /> : <Camera className="size-4" />} onClick={() => setOn((v) => !v)}>
        {on ? 'Stop camera' : 'Scan with camera'}
      </Button>
      {error && <p className="text-sm text-warning">{error}</p>}
    </div>
  );
}
