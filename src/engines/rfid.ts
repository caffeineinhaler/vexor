import jsQR from 'jsqr';
import type { AttendeeRecord, ScanOutcome, VenueGate } from '../types/vexor';

export function normalizeTagId(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function getScannerCapabilities() {
  const hasWindow = typeof window !== 'undefined';
  const hasNav = typeof navigator !== 'undefined';
  return {
    webNfc: hasWindow && 'NDEFReader' in window,
    barcodeDetector: hasWindow && 'BarcodeDetector' in window,
    camera: hasNav && Boolean(navigator.mediaDevices?.getUserMedia),
    hidWedge: true
  };
}

export interface WristbandEvaluation {
  outcome: ScanOutcome;
  reasonCode: string;
  message: string;
  nextStatus?: 'Inside' | 'Exited';
  attendee: AttendeeRecord | null;
  tag?: string;
}

export function evaluateWristbandScan(
  rawTag: string,
  options: {
    attendees?: AttendeeRecord[];
    gate?: VenueGate | null;
    direction?: 'entry' | 'exit';
    overrideAntiPassback?: boolean;
  } = {}
): WristbandEvaluation {
  const { attendees = [], gate = null, direction = 'entry', overrideAntiPassback = false } = options;
  const tag = normalizeTagId(rawTag);
  if (!tag) {
    return {
      outcome: 'DENIED',
      reasonCode: 'EMPTY_TAG',
      message: 'No RFID tag ID provided.',
      attendee: null
    };
  }

  const attendee = attendees.find(
    (a) =>
      normalizeTagId(a.rfid) === tag ||
      normalizeTagId(a.nfcUid) === tag ||
      a.name.toLowerCase() === tag.toLowerCase()
  );

  if (!attendee) {
    return {
      outcome: 'DENIED',
      reasonCode: 'UNREGISTERED',
      message: `Unregistered RFID band ${tag}. Direct guest to accreditation desk.`,
      attendee: null,
      tag
    };
  }

  if (attendee.status === 'Revoked' || attendee.revoked) {
    return {
      outcome: 'DENIED',
      reasonCode: 'REVOKED_WRISTBAND',
      message: `Security Alert: Wristband ${attendee.rfid} is revoked / reported lost.`,
      attendee,
      tag: attendee.rfid
    };
  }

  if (gate?.requiredTier && gate.requiredTier !== 'Any') {
    const allowedTiers: Record<string, Set<string>> = {
      VIP: new Set(['VIP', 'All-Access', 'Staff', 'Medical']),
      Staff: new Set(['Staff', 'Medical']),
      Medical: new Set(['Medical', 'Staff'])
    };
    const set = allowedTiers[gate.requiredTier];
    if (set && !set.has(attendee.tier)) {
      return {
        outcome: 'DENIED',
        reasonCode: 'TIER_MISMATCH',
        message: `${attendee.name} (${attendee.tier}) lacks ${gate.requiredTier} access for ${gate.name}.`,
        attendee,
        tag: attendee.rfid
      };
    }
  }

  if (direction === 'entry' && attendee.status === 'Inside' && !overrideAntiPassback) {
    return {
      outcome: 'WARN',
      reasonCode: 'PASSBACK_DUPLICATE',
      message: `Anti-passback alert: ${attendee.rfid} (${attendee.name}) is already marked Inside at ${attendee.zone}.`,
      attendee,
      tag: attendee.rfid
    };
  }

  if (direction === 'exit' && attendee.status === 'Exited' && !overrideAntiPassback) {
    return {
      outcome: 'WARN',
      reasonCode: 'ALREADY_EXITED',
      message: `${attendee.rfid} (${attendee.name}) is already recorded as Exited.`,
      attendee,
      tag: attendee.rfid
    };
  }

  const nextStatus = direction === 'exit' ? 'Exited' : 'Inside';
  const medicalFlag = attendee.risk.toLowerCase().includes('medical');

  return {
    outcome: 'APPROVED',
    reasonCode: medicalFlag ? 'APPROVED_MEDICAL_NOTE' : 'APPROVED',
    message:
      direction === 'exit'
        ? `Exit verified for ${attendee.name} (${attendee.rfid}).`
        : `Entry granted for ${attendee.name} (${attendee.tier}) at ${gate?.name || 'Gate'}.`,
    nextStatus,
    attendee,
    tag: attendee.rfid
  };
}

export function evaluateUhfPortalBurst(
  tags: string[] = [],
  options: { attendees?: AttendeeRecord[]; gate?: VenueGate | null; direction?: 'entry' | 'exit' } = {}
): WristbandEvaluation[] {
  return tags.map((rawTag) =>
    evaluateWristbandScan(rawTag, {
      attendees: options.attendees,
      gate: options.gate,
      direction: options.direction,
      overrideAntiPassback: false
    })
  );
}

export function createHidScannerListener(onScan: (tag: string) => void, targetElement: Document = document) {
  let buffer = '';
  let lastKeyTime = 0;

  const handleKeyDown = (event: KeyboardEvent) => {
    const active = document.activeElement as HTMLElement | null;
    const tagName = active?.tagName?.toLowerCase();
    if (
      (tagName === 'input' || tagName === 'textarea' || tagName === 'select') &&
      !active?.hasAttribute('data-rfid-capture')
    ) {
      return;
    }

    const now = performance.now();
    if (now - lastKeyTime > 80) buffer = '';
    lastKeyTime = now;

    if (event.key === 'Enter') {
      if (buffer.length >= 4) {
        event.preventDefault();
        const code = buffer;
        buffer = '';
        onScan(code);
      } else {
        buffer = '';
      }
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      buffer += event.key;
    }
  };

  targetElement.addEventListener('keydown', handleKeyDown);
  return () => targetElement.removeEventListener('keydown', handleKeyDown);
}

export async function startWebNfcScan(
  onTag: (tag: string) => void,
  onStatus?: (status: { active: boolean; message: string }) => void
): Promise<() => void> {
  const NDEF = (window as unknown as { NDEFReader?: new () => { scan: (opts: { signal: AbortSignal }) => Promise<void>; addEventListener: (ev: string, cb: (e: unknown) => void, opts?: { signal: AbortSignal }) => void } }).NDEFReader;
  if (typeof window === 'undefined' || !NDEF) {
    onStatus?.({
      active: false,
      message: 'Web NFC is not supported on this desktop browser. Use the native Android APK, USB/BT HID RFID, or Camera QR.'
    });
    return () => {};
  }

  const controller = new AbortController();
  try {
    const ndef = new NDEF();
    await ndef.scan({ signal: controller.signal });
    onStatus?.({ active: true, message: 'NFC antenna active — tap an RFID wristband.' });

    ndef.addEventListener(
      'reading',
      (ev: unknown) => {
        const event = ev as { serialNumber?: string; message?: { records?: Array<{ recordType: string; encoding?: string; data?: AllowSharedBufferSource }> } };
        let code = event.serialNumber || '';
        for (const record of event.message?.records || []) {
          if (record.recordType === 'text' && record.data) {
            const decoder = new TextDecoder(record.encoding || 'utf-8');
            code = decoder.decode(record.data) || code;
            break;
          }
        }
        if (code) onTag(normalizeTagId(code));
      },
      { signal: controller.signal }
    );
  } catch (err) {
    onStatus?.({
      active: false,
      message: err instanceof Error ? err.message : 'Unable to start Web NFC reader.'
    });
    return () => {};
  }

  return () => {
    try {
      controller.abort();
    } catch {
      // Ignore abort cleanup
    }
  };
}

export async function startCameraQrScanner(
  videoEl: HTMLVideoElement,
  canvasEl: HTMLCanvasElement,
  onCode: (code: string) => void,
  onError?: (msg: string) => void
): Promise<() => void> {
  if (!navigator?.mediaDevices?.getUserMedia) {
    onError?.('Camera access is not supported in this browser.');
    return () => {};
  }

  let stream: MediaStream | null = null;
  let rafId: number | null = null;
  let stopped = false;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    videoEl.srcObject = stream;
    await videoEl.play();

    const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    const detector = BD ? new BD({ formats: ['qr_code', 'code_128', 'ean_13'] }) : null;
    const ctx = canvasEl.getContext('2d', { willReadFrequently: true });

    const tick = async () => {
      if (stopped) return;
      try {
        if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          if (detector) {
            const codes = await detector.detect(videoEl);
            if (codes?.length > 0 && codes[0].rawValue) {
              onCode(codes[0].rawValue);
              return;
            }
          } else if (ctx) {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
            ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
            const imgData = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
            const parsed = jsQR(imgData.data, imgData.width, imgData.height);
            if (parsed?.data) {
              onCode(parsed.data);
              return;
            }
          }
        }
      } catch {
        // Ignore single-frame errors
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  } catch (err) {
    onError?.(err instanceof Error ? err.message : 'Camera unavailable or permission denied.');
    return () => {};
  }

  return () => {
    stopped = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
    }
    videoEl.srcObject = null;
  };
}
