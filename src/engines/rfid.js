/**
 * Multi-Modal RFID / NFC / HID Keyboard-Wedge / Camera QR Engine.
 * Supports Web NFC (NDEFReader), physical USB/Bluetooth HID RFID scanners,
 * camera QR fallback (BarcodeDetector + jsQR), anti-passback, revocation,
 * and offline-resilient gate queues.
 */

import jsQR from 'jsqr';

/**
 * Normalize an RFID tag UID / wristband identifier.
 */
export function normalizeTagId(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

/**
 * Probe available hardware/browser scanning capabilities safely.
 */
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

/**
 * Validate an RFID scan against wristband registry, gate permissions, revocation list,
 * and anti-passback rules. Pure function so it can be unit-tested and run offline.
 */
export function evaluateWristbandScan(
  rawTag,
  { attendees = [], gate = null, direction = 'entry', overrideAntiPassback = false } = {}
) {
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

  // Tier enforcement for restricted gates
  if (gate?.requiredTier && gate.requiredTier !== 'Any') {
    const allowedTiers = {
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

  // Anti-passback guard: prevent duplicate entry without prior exit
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
  const medicalFlag = attendee.risk && attendee.risk.toLowerCase().includes('medical');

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

/**
 * Listen for USB/Bluetooth HID RFID keyboard-wedge scanners without breaking normal form typing.
 */
export function createHidScannerListener(onScan, { targetElement = document } = {}) {
  let buffer = '';
  let lastKeyTime = 0;

  const handleKeyDown = (event) => {
    const active = document.activeElement;
    const tagName = active?.tagName?.toLowerCase();
    // Ignore normal typing inside input fields unless it's specifically marked data-rfid-capture
    if (
      (tagName === 'input' || tagName === 'textarea' || tagName === 'select') &&
      !active?.hasAttribute('data-rfid-capture')
    ) {
      return;
    }

    const now = performance.now();
    if (now - lastKeyTime > 80) {
      buffer = '';
    }
    lastKeyTime = now;

    if (event.key === 'Enter') {
      if (buffer.length >= 4) {
        event.preventDefault();
        const code = buffer;
        buffer = '';
        onScan?.(code);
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

/**
 * Start Web NFC scanning on supported Android Chrome browsers.
 */
export async function startWebNfcScan(onTag, onStatus) {
  if (typeof window === 'undefined' || !('NDEFReader' in window)) {
    onStatus?.({
      active: false,
      message: 'Web NFC is not supported on this device/browser. Use HID RFID, Camera QR, or Manual Scan.'
    });
    return () => {};
  }

  const controller = new AbortController();
  try {
    const ndef = new window.NDEFReader();
    await ndef.scan({ signal: controller.signal });
    onStatus?.({ active: true, message: 'NFC antenna active — tap an RFID wristband to scan.' });

    ndef.addEventListener(
      'reading',
      (event) => {
        let code = event.serialNumber || '';
        try {
          for (const record of event.message?.records || []) {
            if (record.recordType === 'text' && record.data) {
              const decoder = new TextDecoder(record.encoding || 'utf-8');
              code = decoder.decode(record.data) || code;
              break;
            }
          }
        } catch {
          // Fall back to serialNumber
        }
        if (code) onTag?.(normalizeTagId(code));
      },
      { signal: controller.signal }
    );

    ndef.addEventListener(
      'readingerror',
      () => {
        onStatus?.({ active: true, message: 'NFC read error — hold wristband steady near antenna.' });
      },
      { signal: controller.signal }
    );
  } catch (err) {
    onStatus?.({
      active: false,
      message: err?.message || 'Unable to start Web NFC reader (requires HTTPS & user permission).'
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

/**
 * Start camera QR scanner (native BarcodeDetector with jsQR fallback).
 */
export async function startCameraQrScanner(videoEl, canvasEl, onCode, onError) {
  if (!navigator?.mediaDevices?.getUserMedia) {
    onError?.('Camera access is not supported in this browser.');
    return () => {};
  }

  let stream = null;
  let rafId = null;
  let stopped = false;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    videoEl.srcObject = stream;
    await videoEl.play();

    const detector =
      'BarcodeDetector' in window
        ? new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13'] })
        : null;
    const ctx = canvasEl.getContext('2d', { willReadFrequently: true });

    const tick = async () => {
      if (stopped) return;
      try {
        if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          if (detector) {
            const codes = await detector.detect(videoEl);
            if (codes?.length > 0 && codes[0].rawValue) {
              onCode?.(codes[0].rawValue);
              return;
            }
          } else if (ctx) {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
            ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
            const imgData = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
            const parsed = jsQR(imgData.data, imgData.width, imgData.height);
            if (parsed?.data) {
              onCode?.(parsed.data);
              return;
            }
          }
        }
      } catch {
        // Skip single-frame decode errors safely
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  } catch (err) {
    onError?.(err?.message || 'Camera permission denied or camera unavailable.');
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
    if (videoEl) videoEl.srcObject = null;
  };
}

/**
 * High-Frequency UHF RAIN RFID (860-960 MHz) batch portal sweep.
 * Evaluates multiple wristbands crossing a wide gate simultaneously in milliseconds.
 */
export function evaluateUhfPortalBurst(tags = [], { attendees = [], gate = null, direction = 'entry' } = {}) {
  const results = [];
  for (const rawTag of tags) {
    results.push(
      evaluateWristbandScan(rawTag, {
        attendees,
        gate,
        direction,
        overrideAntiPassback: false
      })
    );
  }
  return results;
}
