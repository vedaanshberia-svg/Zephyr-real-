import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { QrCode, ScanLine, X } from 'lucide-react';
import { buildScannerUrl } from '../lib/zephyrLogic';

function useScannerQrDataUrl(size = 240): { scannerUrl: string; qrDataUrl: string } {
  const scannerUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/scanner';
    return buildScannerUrl(window.location.origin);
  }, []);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(scannerUrl, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#14241D',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scannerUrl, size]);

  return { scannerUrl, qrDataUrl };
}

export const GateScannerQrStrip: React.FC = () => {
  const { scannerUrl, qrDataUrl } = useScannerQrDataUrl(220);

  return (
    <section
      aria-label="Gate QR Scanner Launch Code"
      data-testid="top-scanner-qr-card"
      className="mb-8 rounded-2xl border border-[#CEE0D5] bg-[#FFFDF9] p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-[#DCE8E0] bg-white p-1.5 shadow-2xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code to open the Zephyr Gate QR Scanner"
                data-testid="top-scanner-qr-image"
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-10 w-10 text-[#3D6B57]" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-[#2F5947] uppercase">
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gate Volunteer Scanner QR</span>
            </div>
            <h2 className="font-serif-display mt-1 text-xl font-bold text-[#22322B] sm:text-2xl">
              Scan to Open Gate QR Scanner
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#4E6158] sm:text-sm">
              Scan this QR code at the gate. It opens the access-code screen first, then opens the camera scanner when the code is correct. No Google sign-in or personal account is required.
            </p>
            <p className="font-mono-tabular mt-1.5 break-all text-[11px] text-[#66786F]">
              {scannerUrl}
            </p>
          </div>
        </div>

        <Link
          to="/scanner"
          data-testid="open-qr-scanner-link"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#2B4B3D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#213B30]"
        >
          <ScanLine className="h-4 w-4" aria-hidden="true" />
          <span>Open QR Scanner</span>
        </Link>
      </div>
    </section>
  );
};

export const GateScannerQrHeaderButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { scannerUrl, qrDataUrl } = useScannerQrDataUrl(280);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="header-scanner-qr-btn"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#C9DDD0] bg-[#EFF7F2] px-3 py-1.5 text-xs font-semibold text-[#264739] whitespace-nowrap transition-colors hover:bg-[#E1EFE7]"
      >
        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Scanner QR</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gate QR Scanner Code"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#18241E]/55 p-4 backdrop-blur-xs"
            onClick={() => setOpen(false)}
          >
            <div
              className="relative w-full max-w-sm rounded-2xl border border-[#DCE8E0] bg-[#FFFDF9] p-6 text-center shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Close scanner QR modal"
                onClick={() => setOpen(false)}
                className="absolute top-3.5 right-3.5 rounded-lg p-1.5 text-[#5A6D64] hover:bg-[#F3EBE2] hover:text-[#22322B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <p className="text-xs font-semibold tracking-[0.14em] text-[#2F5947] uppercase">
                Gate Volunteer Access
              </p>
              <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#22322B]">
                Gate QR Scanner
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4E6158]">
                Scan this QR code to open the gate access-code screen, followed by the camera scanner. No Google account is needed.
              </p>

              <div className="mx-auto mt-4 flex h-56 w-56 items-center justify-center rounded-2xl border border-[#DCE8E0] bg-white p-3 shadow-xs">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR code to open the Zephyr Gate QR Scanner"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <QrCode className="h-12 w-12 text-[#3D6B57]" aria-hidden="true" />
                )}
              </div>

              <p className="font-mono-tabular mt-3 break-all text-[11px] text-[#66786F]">
                {scannerUrl}
              </p>

              <div className="mt-4 flex flex-col gap-2">
                <Link
                  to="/scanner"
                  onClick={() => setOpen(false)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4B3D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#213B30]"
                >
                  <ScanLine className="h-4 w-4" aria-hidden="true" />
                  <span>Open QR Scanner Now</span>
                </Link>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
