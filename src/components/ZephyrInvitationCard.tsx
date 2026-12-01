import React, { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import {
  EventConfigData,
  formatDisplayVenue,
  formatRecipientLeadLine,
  formatRecipientPage2Heading,
  formatRecipientPage2Note,
  formatRecipientPassHeading,
  formatRecipientSalutationParts,
  QR_PASS_SCAN_NOTE,
  ZEPHYR_LOGO_IMAGE_PATH,
} from '../lib/zephyrLogic';
import { generateQrDataUrl, PrintableInvitation } from '../lib/invitationRenderer';

interface ZephyrInvitationCardProps {
  invitation: PrintableInvitation;
  config: EventConfigData;
}

const AFTERNOON_MOMENTS = [
  {
    index: '01',
    title: 'Exhibitions',
    subtitle: 'Student inquiry & creative showcases',
  },
  {
    index: '02',
    title: 'Performances',
    subtitle: 'Music, theatre & stage artistry',
  },
  {
    index: '03',
    title: 'Fellowship',
    subtitle: 'Warm conversations on campus',
  },
] as const;

export const ZephyrInvitationCard: React.FC<ZephyrInvitationCardProps> = ({
  invitation,
  config,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrDataUrl(invitation.checkinUrl, 512)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch((err) => {
        console.error('Failed to render QR preview:', err);
      });
    return () => {
      active = false;
    };
  }, [invitation.checkinUrl]);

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
  const leadLine = formatRecipientLeadLine(recipientType, displayPersonName);
  const page2Heading = formatRecipientPage2Heading(recipientType);
  const page2Note = formatRecipientPage2Note(recipientType, displayPersonName, config.signOff);
  const passHeading = formatRecipientPassHeading(recipientType, displayPersonName);

  const effectiveDate = (invitation.eventDate || config.eventDate).trim();
  const effectiveTime = (invitation.eventTime || config.eventTime).trim();
  const effectiveVenue = formatDisplayVenue(invitation.eventVenue || config.eventVenue);

  return (
    <div className="space-y-8" data-testid="zephyr-invitation-preview">
      {/* ===================================================================== */}
      {/* PAGE 1 — INVITATION COVER & WARM WELCOME                              */}
      {/* ===================================================================== */}
      <div>
        <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold tracking-wider text-[#5A6E65] uppercase">
          <span>Page 1 · Invitation Cover</span>
          <span>A4 Portrait</span>
        </div>

        <PastelCardShell testId="zephyr-invitation-page-1">
          <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-[8.5%] pt-[8%] pb-[10.5%] text-center">
            {/* Crest & Tagline Tier */}
            <div className="flex flex-col items-center space-y-4">
              <div className="font-sans text-[12px] font-medium tracking-[0.28em] text-[#5D7268] uppercase">
                An Invitation To
              </div>

              <div className="flex justify-center py-1">
                <img
                  src={ZEPHYR_LOGO_IMAGE_PATH}
                  alt="Zephyr logo"
                  data-testid="invitation-zephyr-logo-page1"
                  className="h-28 w-auto max-w-[330px] object-contain sm:h-34 sm:max-w-[400px]"
                />
              </div>

              <p className="font-serif-display mx-auto max-w-[490px] text-[18.5px] leading-[1.65] font-normal text-[#41584E] italic sm:text-[21px]">
                {config.festivalTagline}
              </p>
            </div>

            <StarDivider />

            {/* Personalized Salutation & Concise Invitation */}
            <div className="flex flex-col items-center space-y-4">
              <div className="font-serif-display text-[1.7rem] leading-tight text-[#2F473D] sm:text-[2.05rem]">
                <span className="font-normal">{salutation.prefix}</span>
                <span className="font-medium text-[#2A4338]">
                  {salutation.highlighted}
                  {salutation.punctuation}
                </span>
              </div>

              <p className="font-serif-display mx-auto max-w-[500px] text-[19px] leading-[1.5] font-medium text-[#3B5F4F] sm:text-[21.5px]">
                {leadLine}
              </p>

              <p className="font-serif-display mx-auto max-w-[480px] text-[17.5px] leading-[1.65] font-normal text-[#445C51] sm:text-[19.5px]">
                Join us on campus for an afternoon of student showcases, artistic expression, and shared pride.
              </p>
            </div>

            {/* Clean Framed Date & Timing Strip */}
            <div className="w-full max-w-[540px] border-y border-[#CFA866]/55 py-4">
              <div
                className={`grid grid-cols-1 items-center gap-4 text-center ${
                  effectiveVenue ? 'sm:grid-cols-3' : 'sm:grid-cols-[1.25fr_1fr]'
                } sm:gap-0 sm:divide-x sm:divide-[#CFA866]/50`}
              >
                <div className="flex flex-col items-center px-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium tracking-[0.2em] text-[#60756B] uppercase">
                    <Calendar className="h-3.5 w-3.5 text-[#52826C]" aria-hidden="true" />
                    <span>Date</span>
                  </div>
                  <span className="font-sans text-[15px] leading-snug font-medium text-[#334A40] sm:text-[16.5px]">
                    {effectiveDate}
                  </span>
                </div>

                <div className="flex flex-col items-center px-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium tracking-[0.2em] text-[#60756B] uppercase">
                    <Clock className="h-3.5 w-3.5 text-[#B87C5E]" aria-hidden="true" />
                    <span>Timing</span>
                  </div>
                  <span className="font-sans text-[15px] leading-snug font-medium text-[#334A40] sm:text-[16.5px]">
                    {effectiveTime}
                  </span>
                </div>

                {effectiveVenue && (
                  <div className="flex flex-col items-center px-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium tracking-[0.2em] text-[#60756B] uppercase">
                      <MapPin className="h-3.5 w-3.5 text-[#7A6B98]" aria-hidden="true" />
                      <span>Venue</span>
                    </div>
                    <span className="font-sans text-[15px] leading-snug font-medium text-[#334A40] sm:text-[16.5px]">
                      {effectiveVenue}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <StarDivider />

            {/* Footer Page 1 */}
            <div className="space-y-1.5">
              <div className="font-serif-display text-[15px] font-normal text-[#495E54] sm:text-[16.5px]">
                Unique ID:{' '}
                <span className="font-mono-tabular font-medium text-[#2F473D]">
                  {invitation.uniqueCode}
                </span>
              </div>
              <div className="font-sans text-[10.5px] font-medium tracking-[0.15em] text-[#677B72] uppercase">
                Turn to Page 2 for your Digital Entry Pass · 1 / 2
              </div>
            </div>
          </div>
        </PastelCardShell>
      </div>

      {/* ===================================================================== */}
      {/* PAGE 2 — HIGHLIGHTS & DIGITAL ENTRY PASS                              */}
      {/* ===================================================================== */}
      <div>
        <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold tracking-wider text-[#5A6E65] uppercase">
          <span>Page 2 · Highlights &amp; Digital Entry Pass</span>
          <span>A4 Portrait</span>
        </div>

        <PastelCardShell testId="zephyr-invitation-page-2">
          <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-[8.5%] pt-[6.5%] pb-[10.5%] text-center">
            {/* Compact Crest & Page 2 Header */}
            <div className="flex flex-col items-center">
              <img
                src={ZEPHYR_LOGO_IMAGE_PATH}
                alt="Zephyr logo"
                data-testid="invitation-zephyr-logo-page2"
                className="h-14 w-auto max-w-[170px] object-contain sm:h-16 sm:max-w-[190px]"
              />
              <div className="mt-1.5 font-sans text-[11px] font-medium tracking-[0.24em] text-[#5B7066] uppercase">
                Zephyr 2026 · {config.signOff}
              </div>
              <h3 className="font-serif-display mt-1.5 text-[1.7rem] leading-tight font-medium text-[#2F473D] sm:text-[2.05rem]">
                {page2Heading}
              </h3>
            </div>

            <StarDivider />

            {/* Soft Mint Note Card */}
            <div
              className="w-full max-w-[540px] rounded-2xl border px-6 py-4 text-center"
              style={{ backgroundColor: '#F1F7F3', borderColor: '#CCE0D4' }}
            >
              <p className="font-serif-display text-[17.5px] leading-[1.65] font-normal text-[#384F45] sm:text-[19.5px]">
                {page2Note}
              </p>
            </div>

            {/* Minimalist Numbered Triptych — An Afternoon Of */}
            <div className="w-full max-w-[540px] space-y-2.5">
              <div className="font-sans text-[11px] font-medium tracking-[0.24em] text-[#846744] uppercase">
                An Afternoon Of
              </div>
              <div className="grid grid-cols-1 divide-y divide-[#CFA866]/45 border-y border-[#CFA866]/50 py-3.5 text-center sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {AFTERNOON_MOMENTS.map((moment) => (
                  <div key={moment.index} className="px-3 py-1.5 sm:py-0.5">
                    <div className="font-sans text-[10.5px] font-medium tracking-[0.16em] text-[#8E6942] uppercase">
                      <span className="font-serif-display text-[13px] italic text-[#9C764C]">
                        {moment.index}
                      </span>{' '}
                      · {moment.title}
                    </div>
                    <p className="font-serif-display mt-1.5 text-[15px] leading-[1.45] font-normal text-[#41584E] sm:text-[16px]">
                      {moment.subtitle}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Centerpiece Digital Entry Pass & QR Code */}
            <div
              className="flex w-full max-w-[540px] flex-col items-center justify-between gap-5 rounded-2xl border px-6 py-5 text-left sm:flex-row sm:items-stretch"
              style={{ backgroundColor: '#FDF8F1', borderColor: '#D8BA8E' }}
            >
              <div className="flex min-w-0 flex-1 flex-col justify-between space-y-2.5">
                <div>
                  <div className="font-sans text-[10.5px] font-medium tracking-[0.2em] text-[#8E6942] uppercase">
                    Digital Entry Pass
                  </div>
                  <div className="font-serif-display mt-0.5 truncate text-[21px] font-medium text-[#2F473D]">
                    {passHeading}
                  </div>
                  <div className="mt-2 h-px w-full bg-[#E8D6BC]" />
                </div>

                <div className="space-y-1.5 font-sans text-[14px] text-[#3E554B]">
                  <div>
                    <span className="font-normal text-[#61766C]">Date:</span>{' '}
                    <span className="font-medium text-[#334A40]">{effectiveDate}</span>
                  </div>
                  <div>
                    <span className="font-normal text-[#61766C]">Time:</span>{' '}
                    <span className="font-medium text-[#334A40]">{effectiveTime}</span>
                  </div>
                  {effectiveVenue && (
                    <div>
                      <span className="font-normal text-[#61766C]">Venue:</span>{' '}
                      <span className="font-medium text-[#334A40]">{effectiveVenue}</span>
                    </div>
                  )}
                  {invitation.guestEmail && (
                    <div className="text-[13px] text-[#3B5F4F] break-all">
                      <span className="font-normal text-[#61766C]">Email:</span>{' '}
                      {invitation.guestEmail}
                    </div>
                  )}
                </div>

                <div className="pt-1">
                  <span className="font-mono-tabular inline-block rounded-md border border-[#E2CDA9] bg-[#F6ECE0] px-2.5 py-1 text-[11.5px] font-medium text-[#355144]">
                    {invitation.uniqueCode}
                  </span>
                </div>
              </div>

              <div className="flex w-[166px] shrink-0 flex-col items-center justify-center text-center">
                <div
                  className="rounded-xl border bg-white p-2 shadow-2xs"
                  style={{ borderColor: '#D8BA8E' }}
                >
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`Invitation Pass QR for ${invitation.uniqueCode}`}
                      className="h-28 w-28"
                      style={{ imageRendering: 'pixelated' }}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-28 w-28 items-center justify-center bg-stone-100 text-xs text-stone-500">
                      QR...
                    </div>
                  )}
                </div>
                <p className="mt-2 font-sans text-[11px] leading-snug font-medium text-[#53685E]">
                  {QR_PASS_SCAN_NOTE}
                </p>
              </div>
            </div>

            <StarDivider />

            {/* Warm Sign-Off */}
            <div className="space-y-1">
              <p className="font-serif-display text-[16px] font-normal text-[#3B5F4F] sm:text-[17.5px]">
                We look forward to celebrating this day with you.
              </p>
              <div className="font-serif-display text-[15px] leading-snug text-[#334A40] sm:text-[16.5px]">
                <span className="font-normal">With warm regards, </span>
                <span className="font-medium italic">{config.signOff}</span>
              </div>
              <div className="pt-1 font-sans text-[10.5px] font-medium tracking-[0.2em] text-[#677B72] uppercase">
                2 / 2
              </div>
            </div>
          </div>
        </PastelCardShell>
      </div>
    </div>
  );
};

const PastelCardShell: React.FC<{ children: React.ReactNode; testId?: string }> = ({
  children,
  testId,
}) => (
  <div
    data-testid={testId}
    className="relative mx-auto flex aspect-[1400/1980] w-full max-w-[680px] select-none flex-col overflow-hidden rounded-sm shadow-md"
    style={{
      minHeight: '940px',
      background: 'linear-gradient(155deg, #FDF7F0 0%, #F9EFE4 52%, #F3E8DC 100%)',
      color: '#22322B',
    }}
  >
    {/* Dreamy Pastel Watercolor Corner Washes */}
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at 8% 8%, rgba(162, 204, 186, 0.25), transparent 36%), radial-gradient(circle at 92% 9%, rgba(242, 194, 165, 0.25), transparent 34%), radial-gradient(circle at 10% 88%, rgba(202, 188, 224, 0.20), transparent 34%), radial-gradient(circle at 90% 90%, rgba(242, 212, 148, 0.22), transparent 34%)',
      }}
    />

    {/* Bottom Pastel Watercolor Ribbon Waves */}
    <svg
      viewBox="0 0 1400 320"
      className="pointer-events-none absolute bottom-0 left-0 w-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0,105 C360,185 740,55 1400,135 L1400,320 L0,320 Z"
        fill="rgba(168, 203, 184, 0.30)"
      />
      <path
        d="M0,175 C410,95 920,220 1400,125 L1400,320 L0,320 Z"
        fill="rgba(242, 206, 182, 0.38)"
      />
      <path
        d="M0,240 C380,175 980,285 1400,200 L1400,320 L0,320 Z"
        fill="rgba(232, 194, 138, 0.24)"
      />
    </svg>

    {/* Botanical Pastel Corner Sprays */}
    <CornerBotanical className="top-0 left-0" />
    <CornerBotanical className="top-0 right-0 -scale-x-100" />
    <CornerBotanical className="bottom-0 left-0 -scale-y-100" />
    <CornerBotanical className="bottom-0 right-0 -scale-x-100 -scale-y-100" />

    {/* Double Archival Champagne Gold Hairline Frame */}
    <div
      className="pointer-events-none absolute inset-[2.3%] border"
      style={{ borderColor: '#CFA866' }}
    />
    <div
      className="pointer-events-none absolute inset-[3.2%] border"
      style={{ borderColor: 'rgba(207, 168, 102, 0.45)' }}
    />

    {children}
  </div>
);

const StarDivider: React.FC = () => (
  <div className="flex w-full max-w-[330px] items-center gap-2.5" aria-hidden="true">
    <div className="h-px flex-1 bg-[#CFA866]/75" />
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-[#CFA052]" fill="currentColor">
      <path d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z" />
    </svg>
    <div className="h-px flex-1 bg-[#CFA866]/75" />
  </div>
);

const CornerBotanical: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 220 200"
    className={`pointer-events-none absolute h-24 w-28 sm:h-28 sm:w-32 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M0,15 C55,20 95,65 135,125"
      fill="none"
      stroke="rgba(207, 168, 102, 0.72)"
      strokeWidth="1.6"
    />
    <path
      d="M25,10 C60,40 70,75 40,105 C20,75 18,38 25,10 Z"
      fill="rgba(116, 163, 140, 0.78)"
    />
    <path
      d="M65,28 C105,42 122,72 104,104 C76,84 62,56 65,28 Z"
      fill="rgba(144, 184, 164, 0.76)"
    />
    <path
      d="M10,60 C50,74 68,108 42,142 C16,118 8,88 10,60 Z"
      fill="rgba(227, 161, 118, 0.78)"
    />
    <path
      d="M45,92 C78,104 94,132 76,160 C50,142 40,118 45,92 Z"
      fill="rgba(235, 191, 128, 0.72)"
    />
    <path
      d="M128,96 L131,105 L140,108 L131,111 L128,120 L125,111 L116,108 L125,105 Z"
      fill="#CFA052"
    />
  </svg>
);

