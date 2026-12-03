import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImageUp,
  RefreshCw,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import {
  getPublicPassByToken,
  PublicGatePass,
  recordGatePassEntry,
} from '../lib/publicPassDb';
import {
  playAlreadyScannedTone,
  playSuccessChime,
  primeSoundEffects,
} from '../lib/soundEffects';
import {
  formatEntryDatePart,
  formatEntryTimePart,
  getInvitationCardPalette,
  InvitationCardColor,
  isOneTimePassAlreadyScanned,
  parseScannedPassUrl,
  validateUniqueIdConfirmation,
} from '../lib/zephyrLogic';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

function readableError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') return parsed.error;
    } catch {
      // plain text error
    }
    return err.message || fallback;
  }
  return fallback;
}

export const ScannerPage: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const busyScanRef = useRef(false);
  const startingCameraRef = useRef(false);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [scanWarning, setScanWarning] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Active scanned pass states
  const [loadingPass, setLoadingPass] = useState(false);
  const [scannedPass, setScannedPass] = useState<PublicGatePass | null>(null);
  const [alreadyScannedPass, setAlreadyScannedPass] = useState<PublicGatePass | null>(null);
  const [uniqueIdInput, setUniqueIdInput] = useState('');
  const [selectedPeople, setSelectedPeople] = useState<1 | 2>(1);
  const [submittingEntry, setSubmittingEntry] = useState(false);
  const [formError, setFormError] = useState('');

  // Post-check-in 2-second toast state
  const [checkInSuccess, setCheckInSuccess] = useState<{
    guestName: string;
    uniqueCode: string;
    cardColor: InvitationCardColor;
    peopleEntered: 1 | 2;
  } | null>(null);

  useEffect(() => {
    document.title = 'Zephyr Gate QR Scanner';
  }, []);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (preferredFacing: 'environment' | 'user') => {
      if (startingCameraRef.current) return;
      startingCameraRef.current = true;
      stopCamera();
      busyScanRef.current = false;
      setCameraError('');
      setCameraState('starting');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        startingCameraRef.current = false;
        setCameraState('unavailable');
        setCameraError(
          'Camera access is not supported in this browser. You can upload a QR image below.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (!detectorRef.current && typeof window.BarcodeDetector === 'function') {
          try {
            detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
          } catch {
            detectorRef.current = null;
          }
        }

        setCameraState('active');
      } catch (err) {
        setCameraState('unavailable');
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setCameraError(
            'Camera permission was denied. Allow camera access and tap Restart Camera, or upload a QR image below.'
          );
        } else {
          setCameraError(
            'No active camera detected on this device. Tap Restart Camera or upload a QR image below.'
          );
        }
      } finally {
        startingCameraRef.current = false;
      }
    },
    [stopCamera]
  );

  const resetToCameraScanner = useCallback(() => {
    setCheckInSuccess(null);
    setScannedPass(null);
    setAlreadyScannedPass(null);
    setUniqueIdInput('');
    setSelectedPeople(1);
    setFormError('');
    setScanWarning('');
    setLoadingPass(false);
    busyScanRef.current = false;
    void startCamera(facingMode);
  }, [facingMode, startCamera]);

  // Reset local state and reactivate camera immediately after the 2-second success message disappears
  useEffect(() => {
    if (!checkInSuccess) return;
    const timer = window.setTimeout(() => {
      setCheckInSuccess(null);
      setScannedPass(null);
      setAlreadyScannedPass(null);
      setUniqueIdInput('');
      setSelectedPeople(1);
      setFormError('');
      setScanWarning('');
      setLoadingPass(false);
      busyScanRef.current = false;
      void startCamera(facingMode);
    }, 2000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [checkInSuccess, facingMode, startCamera]);

  const handleDecodedText = useCallback(
    async (rawText: string) => {
      if (busyScanRef.current) return;
      const parsed = parseScannedPassUrl(rawText);
      if (!parsed) {
        setScanWarning(
          'Invalid QR code. Only Zephyr invitation QR codes can be scanned here.'
        );
        return;
      }

      busyScanRef.current = true;
      setScanWarning('');
      setFormError('');
      setAlreadyScannedPass(null);
      setScannedPass(null);
      setLoadingPass(true);
      stopCamera();

      try {
        const found = await getPublicPassByToken(parsed.uniqueCode, parsed.token);
        if (!found) {
          playAlreadyScannedTone();
          setScanWarning('No matching Zephyr invitation pass was found for this QR code.');
          busyScanRef.current = false;
          setLoadingPass(false);
          void startCamera(facingMode);
          return;
        }

        if (found.pass.status === 'REVOKED') {
          playAlreadyScannedTone();
          setScanWarning(`Invitation ${found.pass.uniqueCode} has been revoked.`);
          busyScanRef.current = false;
          setLoadingPass(false);
          void startCamera(facingMode);
          return;
        }

        if (isOneTimePassAlreadyScanned(found.pass.admittedCount)) {
          playAlreadyScannedTone();
          setAlreadyScannedPass(found.pass);
          setLoadingPass(false);
          return;
        }

        setScannedPass(found.pass);
        setUniqueIdInput(found.pass.uniqueCode);
        setSelectedPeople(1);
      } catch (err) {
        setScanWarning(
          readableError(
            err,
            'Network interrupted while loading pass. Please try scanning again.'
          )
        );
        busyScanRef.current = false;
        void startCamera(facingMode);
      } finally {
        setLoadingPass(false);
      }
    },
    [facingMode, startCamera, stopCamera]
  );

  // Start camera cleanly when scanner is in active idle mode
  useEffect(() => {
    if (scannedPass || alreadyScannedPass || checkInSuccess || loadingPass) return;
    if (!streamRef.current && !startingCameraRef.current) {
      void startCamera(facingMode);
    }
    return () => {
      stopCamera();
    };
  }, [alreadyScannedPass, checkInSuccess, facingMode, loadingPass, scannedPass, startCamera, stopCamera]);

  useEffect(() => {
    if (
      cameraState !== 'active' ||
      scannedPass ||
      alreadyScannedPass ||
      checkInSuccess ||
      loadingPass
    ) {
      return;
    }

    let cancelled = false;

    const scanFrame = async () => {
      if (cancelled || busyScanRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        try {
          if (detectorRef.current) {
            const barcodes = await detectorRef.current.detect(video);
            const raw = barcodes.find((b) => b.rawValue)?.rawValue;
            if (raw) {
              void handleDecodedText(raw);
              return;
            }
          }
        } catch {
          // Fall through to jsQR canvas decode
        }

        const targetWidth = Math.min(video.videoWidth, 720);
        const targetHeight = Math.round((video.videoHeight / video.videoWidth) * targetWidth);
        if (targetWidth > 0 && targetHeight > 0) {
          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
            const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
            const code = jsQR(imgData.data, targetWidth, targetHeight, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
              void handleDecodedText(code.data);
              return;
            }
          }
        }
      }

      if (!cancelled && !busyScanRef.current) {
        scanTimerRef.current = window.setTimeout(scanFrame, 130);
      }
    };

    scanTimerRef.current = window.setTimeout(scanFrame, 140);

    return () => {
      cancelled = true;
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
  }, [
    alreadyScannedPass,
    cameraState,
    checkInSuccess,
    handleDecodedText,
    loadingPass,
    scannedPass,
  ]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanWarning('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (!decoded?.data) {
          setScanWarning('Could not find a readable QR code in that image.');
          return;
        }
        void handleDecodedText(decoded.data);
      };
      img.onerror = () => {
        setScanWarning('Unable to read that image file.');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    primeSoundEffects();
    if (!scannedPass || submittingEntry) return;

    if (!validateUniqueIdConfirmation(uniqueIdInput, scannedPass.uniqueCode)) {
      setFormError('Unique ID does not match the scanned invitation QR code.');
      return;
    }

    setSubmittingEntry(true);
    setFormError('');

    try {
      const count: 1 | 2 = selectedPeople === 2 ? 2 : 1;
      await recordGatePassEntry(scannedPass.passId, count);
      playSuccessChime();
      const guestName =
        [scannedPass.firstName, scannedPass.lastName].filter(Boolean).join(' ').trim() || 'Guest';
      setScannedPass(null);
      setCheckInSuccess({
        guestName,
        uniqueCode: scannedPass.uniqueCode,
        cardColor: scannedPass.cardColor,
        peopleEntered: count,
      });
    } catch (err) {
      const msg = readableError(
        err,
        'Network interrupted. Please tap Confirm Entry again.'
      );
      if (msg.toLowerCase().includes('already scanned')) {
        playAlreadyScannedTone();
        setAlreadyScannedPass({ ...scannedPass, admittedCount: 1 });
        setScannedPass(null);
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmittingEntry(false);
    }
  };

  const alreadyScannedGuestName = alreadyScannedPass
    ? [alreadyScannedPass.firstName, alreadyScannedPass.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Guest'
    : '';
  const scannedGuestName = scannedPass
    ? [scannedPass.firstName, scannedPass.lastName].filter(Boolean).join(' ').trim() || 'Guest'
    : '';

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 font-sans text-slate-100">
      <div className="mx-auto w-full max-w-md space-y-5">
        <header className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-300 uppercase">
            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Zephyr Gate Scanner</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white">
            Scan Guest Invitation QR
          </h1>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>One-time encrypted Zephyr pass verification</span>
          </p>
        </header>

        {checkInSuccess && (() => {
          const successPalette = getInvitationCardPalette(checkInSuccess.cardColor);
          return (
            <section
              role="status"
              aria-label="Check-in Successful"
              data-testid="scanner-success-toast"
              className="rounded-2xl border border-emerald-500/40 bg-emerald-950/70 p-7 text-center shadow-lg"
            >
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" aria-hidden="true" />
              <h2 className="mt-3 text-xl font-bold text-white">Check-in Successful</h2>
              <p className="mt-1.5 text-sm font-medium text-emerald-200">
                {checkInSuccess.guestName} · {checkInSuccess.peopleEntered}{' '}
                {checkInSuccess.peopleEntered === 1 ? 'Person' : 'People'}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <span
                  data-testid="scanner-success-color"
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: successPalette.swatchBg,
                    borderColor: successPalette.swatchBorder,
                    color: successPalette.headingText,
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{
                      backgroundColor: successPalette.iconDate,
                      borderColor: successPalette.headingText,
                    }}
                    aria-hidden="true"
                  />
                  <span>{successPalette.label}</span>
                </span>
                <span className="font-mono-tabular text-xs text-emerald-300/80">
                  {checkInSuccess.uniqueCode}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-300">Returning to camera scanner...</p>
            </section>
          );
        })()}

        {!checkInSuccess && loadingPass && (
          <section
            aria-label="Loading Invitation Pass"
            className="rounded-2xl border border-slate-800 bg-slate-900 p-7 text-center shadow-lg"
          >
            <RefreshCw
              className="mx-auto h-8 w-8 animate-spin text-emerald-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium text-slate-200">
              Verifying encrypted invitation pass...
            </p>
          </section>
        )}

        {!checkInSuccess && !loadingPass && alreadyScannedPass && (() => {
          const alreadyPalette = getInvitationCardPalette(alreadyScannedPass.cardColor);
          return (
            <section
              role="alert"
              aria-label="QR Code Already Scanned"
              data-testid="scanner-already-scanned"
              className="rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-lg"
            >
              <AlertTriangle className="mx-auto h-11 w-11 text-rose-400" aria-hidden="true" />
              <h2 className="mt-3 text-xl font-bold text-white">QR Code Already Scanned</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-rose-200">
                This is a one-time QR code pass and cannot be scanned again.
              </p>

              <dl className="mt-4 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/70 px-4 text-left text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-400">Guest</dt>
                  <dd className="font-semibold text-white">{alreadyScannedGuestName}</dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-400">Invitation Color</dt>
                  <dd>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: alreadyPalette.swatchBg,
                        borderColor: alreadyPalette.swatchBorder,
                        color: alreadyPalette.headingText,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: alreadyPalette.iconDate }}
                        aria-hidden="true"
                      />
                      <span>{alreadyPalette.label}</span>
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-400">Unique ID</dt>
                  <dd className="font-mono-tabular font-semibold text-slate-200">
                    {alreadyScannedPass.uniqueCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-400">Previously Entered</dt>
                  <dd className="font-semibold text-amber-300">
                    {alreadyScannedPass.admittedCount}{' '}
                    {alreadyScannedPass.admittedCount === 1 ? 'Person' : 'People'}
                  </dd>
                </div>
                {alreadyScannedPass.entryTimestamp && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-400">Scanned At</dt>
                    <dd className="font-mono-tabular text-slate-300">
                      {formatEntryTimePart(alreadyScannedPass.entryTimestamp)} (
                      {formatEntryDatePart(alreadyScannedPass.entryTimestamp)})
                    </dd>
                  </div>
                )}
              </dl>

              <button
                type="button"
                onClick={resetToCameraScanner}
                data-testid="scanner-rescan-btn"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-200"
              >
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                <span>Scan Next QR Code</span>
              </button>
            </section>
          );
        })()}

        {!checkInSuccess && !loadingPass && !alreadyScannedPass && scannedPass && (() => {
          const passPalette = getInvitationCardPalette(scannedPass.cardColor);
          return (
            <section
              aria-label="Guest Entry Form"
              data-testid="scanner-checkin-form"
              className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-lg"
            >
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-emerald-400 uppercase">
                    Verified Zephyr Pass
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white">{scannedGuestName}</h2>
                  {scannedPass.studentClass && (
                    <p className="mt-0.5 text-xs font-medium text-slate-400">
                      {scannedPass.studentClass}
                    </p>
                  )}
                </div>

                <span
                  data-testid="scanner-pass-color"
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: passPalette.swatchBg,
                    borderColor: passPalette.swatchBorder,
                    color: passPalette.headingText,
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{
                      backgroundColor: passPalette.iconDate,
                      borderColor: passPalette.headingText,
                    }}
                    aria-hidden="true"
                  />
                  <span>{passPalette.label}</span>
                </span>
              </div>

              <form onSubmit={handleConfirmEntry} className="space-y-4">
              <div>
                <label
                  htmlFor="scanner-unique-id-input"
                  className="block text-xs font-semibold tracking-wide text-slate-400 uppercase"
                >
                  Unique ID
                </label>
                <input
                  id="scanner-unique-id-input"
                  data-testid="scanner-unique-id-input"
                  type="text"
                  value={uniqueIdInput}
                  onChange={(e) => {
                    setUniqueIdInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <fieldset>
                <legend className="block text-xs font-semibold tracking-wide text-slate-400 uppercase">
                  How many people entered
                </legend>
                <div
                  role="radiogroup"
                  aria-label="How many people entered"
                  className="mt-2 grid grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedPeople === 1}
                    disabled={submittingEntry}
                    onClick={() => {
                      primeSoundEffects();
                      setSelectedPeople(1);
                    }}
                    data-testid="scanner-select-1-btn"
                    className={`rounded-xl border px-3 py-3 text-center text-sm font-semibold transition-colors ${
                      selectedPeople === 1
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    1 Person
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedPeople === 2}
                    disabled={submittingEntry}
                    onClick={() => {
                      primeSoundEffects();
                      setSelectedPeople(2);
                    }}
                    data-testid="scanner-select-2-btn"
                    className={`rounded-xl border px-3 py-3 text-center text-sm font-semibold transition-colors ${
                      selectedPeople === 2
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    2 People
                  </button>
                </div>
              </fieldset>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
                >
                  {formError}
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submittingEntry}
                  onClick={resetToCameraScanner}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEntry}
                  data-testid="scanner-confirm-entry-btn"
                  className="flex-1 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-200 disabled:opacity-60"
                >
                  {submittingEntry ? 'Saving...' : 'Confirm Entry'}
                </button>
              </div>
            </form>
          </section>
          );
        })()}

        {!checkInSuccess && !loadingPass && !alreadyScannedPass && !scannedPass && (
          <section
            aria-label="Camera QR Scanner"
            className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg"
          >
            <div className="relative aspect-square w-full bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                data-testid="qr-scanner-video"
                className={`h-full w-full object-cover ${
                  cameraState === 'active' ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

              {cameraState === 'active' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center p-10"
                >
                  <div className="relative h-56 w-56 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.48)]">
                    <span className="absolute -top-0.5 -left-0.5 h-6 w-6 rounded-tl-xl border-t-4 border-l-4 border-emerald-400" />
                    <span className="absolute -top-0.5 -right-0.5 h-6 w-6 rounded-tr-xl border-t-4 border-r-4 border-emerald-400" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                    <span className="absolute -right-0.5 -bottom-0.5 h-6 w-6 rounded-br-xl border-r-4 border-b-4 border-emerald-400" />
                  </div>
                </div>
              )}

              {cameraState !== 'active' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <Camera className="h-10 w-10 text-slate-500" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-slate-200">
                    {cameraState === 'starting' ? 'Starting camera...' : 'Camera Unavailable'}
                  </p>
                  {cameraError && (
                    <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
                      {cameraError}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/95 px-4 py-3">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart Camera</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Switch Camera</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  primeSoundEffects();
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <ImageUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload QR Image</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                data-testid="qr-scanner-file-input"
              />
            </div>
          </section>
        )}

        {scanWarning && (
          <div
            role="alert"
            data-testid="scanner-warning-banner"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200"
          >
            {scanWarning}
          </div>
        )}
      </div>
    </main>
  );
};
