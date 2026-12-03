import React, { useEffect, useState } from 'react';
import { Calendar, Clock, GraduationCap, MapPin } from 'lucide-react';
import {
  EventConfigData,
  formatDisplayVenue,
  formatRecipientLeadLine,
  formatRecipientPage2Heading,
  formatRecipientPage2Note,
  formatRecipientPassHeading,
  formatRecipientSalutationParts,
  getInvitationCardPalette,
  InvitationCardPalette,
  normalizeInvitationClass,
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

  const palette = getInvitationCardPalette(invitation.cardColor ?? config.defaultCardColor);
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
  const effectiveClass = normalizeInvitationClass(
    invitation.studentClass ?? config.selectedClasses ?? ''
  );
  const effectiveVenue = formatDisplayVenue(invitation.eventVenue || config.eventVenue);

  const infoItems = [
    {
      key: 'date',
      label: 'Date',
      value: effectiveDate,
      icon: <Calendar className="h-3.5 w-3.5" style={{ color: palette.iconDate }} aria-hidden="true" />,
    },
    {
      key: 'time',
      label: 'Timing',
      value: effectiveTime,
      icon: <Clock className="h-3.5 w-3.5" style={{ color: palette.iconTime }} aria-hidden="true" />,
    },
    ...(effectiveClass
      ? [
          {
            key: 'class',
            label: 'Class',
            value: effectiveClass,
            icon: (
              <GraduationCap
                className="h-3.5 w-3.5"
                style={{ color: palette.iconClass }}
                aria-hidden="true"
              />
            ),
          },
        ]
      : []),
    ...(effectiveVenue
      ? [
          {
            key: 'venue',
            label: 'Venue',
            value: effectiveVenue,
            icon: <MapPin className="h-3.5 w-3.5" style={{ color: palette.iconVenue }} aria-hidden="true" />,
          },
        ]
      : []),
  ];

  const isFourCols = infoItems.length === 4;
  const gridColsClass =
    infoItems.length === 2
      ? 'sm:grid-cols-[1.25fr_1fr] sm:divide-x'
      : infoItems.length === 3
      ? 'sm:grid-cols-3 sm:divide-x'
      : 'sm:grid-cols-2';

  return (
    <div
      className="space-y-8"
      data-testid="zephyr-invitation-preview"
      data-card-color={palette.id}
    >
      {/* ===================================================================== */}
      {/* PAGE 1 — INVITATION COVER & WARM WELCOME                              */}
      {/* ===================================================================== */}
      <div>
        <div
          className="mb-2 flex items-center justify-between px-1 text-xs font-semibold tracking-wider uppercase"
          style={{ color: palette.eyebrowText }}
        >
          <span>Page 1 · Invitation Cover</span>
          <span>A4 Portrait · Pastel {palette.label}</span>
        </div>

        <PastelCardShell testId="zephyr-invitation-page-1" palette={palette}>
          <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-[8.5%] pt-[8%] pb-[10.5%] text-center">
            {/* Crest & Tagline Tier */}
            <div className="flex flex-col items-center space-y-4">
              <div
                className="font-sans text-[12px] font-medium tracking-[0.28em] uppercase"
                style={{ color: palette.eyebrowText }}
              >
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

              <p
                className="font-serif-display mx-auto max-w-[490px] text-[18.5px] leading-[1.65] font-normal italic sm:text-[21px]"
                style={{ color: palette.bodyText }}
              >
                {config.festivalTagline}
              </p>
            </div>

            <StarDivider palette={palette} />

            {/* Personalized Salutation & Concise Invitation */}
            <div className="flex flex-col items-center space-y-4">
              <div
                className="font-serif-display text-[1.7rem] leading-tight sm:text-[2.05rem]"
                style={{ color: palette.headingText }}
              >
                <span className="font-normal">{salutation.prefix}</span>
                <span className="font-medium" style={{ color: palette.highlightedNameText }}>
                  {salutation.highlighted}
                  {salutation.punctuation}
                </span>
              </div>

              <p
                className="font-serif-display mx-auto max-w-[500px] text-[19px] leading-[1.5] font-medium sm:text-[21.5px]"
                style={{ color: palette.leadText }}
              >
                {leadLine}
              </p>

              <p
                className="font-serif-display mx-auto max-w-[480px] text-[17.5px] leading-[1.65] font-normal sm:text-[19.5px]"
                style={{ color: palette.bodyText }}
              >
                Join us on campus for an afternoon of student showcases, artistic expression, and shared pride.
              </p>
            </div>

            {/* Clean Framed Date, Timing, Class (& Venue) Strip */}
            <div
              className="w-full max-w-[540px] border-y py-4"
              style={{ borderColor: palette.stripBorder }}
            >
              <div
                className={`grid grid-cols-1 items-center text-center ${
                  isFourCols ? 'gap-y-4 sm:gap-x-4' : 'gap-4 sm:gap-0'
                } ${gridColsClass}`}
              >
                {infoItems.map((item, idx) => (
                  <div
                    key={item.key}
                    className={`flex flex-col items-center px-3 ${
                      isFourCols && idx < 2 ? 'sm:border-b sm:pb-3' : ''
                    } ${!isFourCols && idx > 0 ? 'sm:border-l' : ''}`}
                    style={{ borderColor: palette.stripDivide }}
                  >
                    <div
                      className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium tracking-[0.2em] uppercase"
                      style={{ color: palette.labelText }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </div>
                    <span
                      className="font-sans text-[15px] leading-snug font-medium sm:text-[16px]"
                      style={{ color: palette.valueText }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <StarDivider palette={palette} />

            {/* Footer Page 1 */}
            <div className="space-y-1.5">
              <div
                className="font-serif-display text-[15px] font-normal sm:text-[16.5px]"
                style={{ color: palette.bodyText }}
              >
                Unique ID:{' '}
                <span
                  className="font-mono-tabular font-medium"
                  style={{ color: palette.headingText }}
                >
                  {invitation.uniqueCode}
                </span>
              </div>
              <div
                className="font-sans text-[10.5px] font-medium tracking-[0.15em] uppercase"
                style={{ color: palette.footerText }}
              >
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
        <div
          className="mb-2 flex items-center justify-between px-1 text-xs font-semibold tracking-wider uppercase"
          style={{ color: palette.eyebrowText }}
        >
          <span>Page 2 · Highlights &amp; Digital Entry Pass</span>
          <span>A4 Portrait · Pastel {palette.label}</span>
        </div>

        <PastelCardShell testId="zephyr-invitation-page-2" palette={palette}>
          <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-[8.5%] pt-[6.5%] pb-[10.5%] text-center">
            {/* Compact Crest & Page 2 Header */}
            <div className="flex flex-col items-center">
              <img
                src={ZEPHYR_LOGO_IMAGE_PATH}
                alt="Zephyr logo"
                data-testid="invitation-zephyr-logo-page2"
                className="h-14 w-auto max-w-[170px] object-contain sm:h-16 sm:max-w-[190px]"
              />
              <div
                className="mt-1.5 font-sans text-[11px] font-medium tracking-[0.24em] uppercase"
                style={{ color: palette.eyebrowText }}
              >
                Zephyr 2026 · {config.signOff}
              </div>
              <h3
                className="font-serif-display mt-1.5 text-[1.7rem] leading-tight font-medium sm:text-[2.05rem]"
                style={{ color: palette.headingText }}
              >
                {page2Heading}
              </h3>
            </div>

            <StarDivider palette={palette} />

            {/* Soft Pastel Note Card */}
            <div
              className="w-full max-w-[540px] rounded-2xl border px-6 py-4 text-center"
              style={{
                backgroundColor: palette.noteCardBg,
                borderColor: palette.noteCardBorder,
              }}
            >
              <p
                className="font-serif-display text-[17.5px] leading-[1.65] font-normal sm:text-[19.5px]"
                style={{ color: palette.noteCardText }}
              >
                {page2Note}
              </p>
            </div>

            {/* Minimalist Numbered Triptych — An Afternoon Of */}
            <div className="w-full max-w-[540px] space-y-2.5">
              <div
                className="font-sans text-[11px] font-medium tracking-[0.24em] uppercase"
                style={{ color: palette.triptychHeaderText }}
              >
                An Afternoon Of
              </div>
              <div
                className="grid grid-cols-1 border-y py-3.5 text-center sm:grid-cols-3"
                style={{ borderColor: palette.stripBorder }}
              >
                {AFTERNOON_MOMENTS.map((moment, idx) => (
                  <div
                    key={moment.index}
                    className={`px-3 py-1.5 sm:py-0.5 ${idx > 0 ? 'border-t sm:border-t-0 sm:border-l' : ''}`}
                    style={{ borderColor: palette.stripDivide }}
                  >
                    <div
                      className="font-sans text-[10.5px] font-medium tracking-[0.16em] uppercase"
                      style={{ color: palette.triptychHeaderText }}
                    >
                      <span
                        className="font-serif-display text-[13px] italic"
                        style={{ color: palette.triptychNumberText }}
                      >
                        {moment.index}
                      </span>{' '}
                      · {moment.title}
                    </div>
                    <p
                      className="font-serif-display mt-1.5 text-[15px] leading-[1.45] font-normal sm:text-[16px]"
                      style={{ color: palette.bodyText }}
                    >
                      {moment.subtitle}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Centerpiece Digital Entry Pass & QR Code */}
            <div
              className="flex w-full max-w-[540px] flex-col items-center justify-between gap-5 rounded-2xl border px-6 py-5 text-left sm:flex-row sm:items-stretch"
              style={{
                backgroundColor: palette.passCardBg,
                borderColor: palette.passCardBorder,
              }}
            >
              <div className="flex min-w-0 flex-1 flex-col justify-between space-y-2.5">
                <div>
                  <div
                    className="font-sans text-[10.5px] font-medium tracking-[0.2em] uppercase"
                    style={{ color: palette.passKickerText }}
                  >
                    Digital Entry Pass
                  </div>
                  <div
                    className="font-serif-display mt-0.5 truncate text-[21px] font-medium"
                    style={{ color: palette.headingText }}
                  >
                    {passHeading}
                  </div>
                  <div
                    className="mt-2 h-px w-full"
                    style={{ backgroundColor: palette.passRule }}
                  />
                </div>

                <div
                  className="space-y-1.5 font-sans text-[14px]"
                  style={{ color: palette.passValueText }}
                >
                  <div>
                    <span className="font-normal" style={{ color: palette.passSubtleText }}>
                      Date:
                    </span>{' '}
                    <span className="font-medium">{effectiveDate}</span>
                  </div>
                  <div>
                    <span className="font-normal" style={{ color: palette.passSubtleText }}>
                      Time:
                    </span>{' '}
                    <span className="font-medium">{effectiveTime}</span>
                  </div>
                  {effectiveClass && (
                    <div>
                      <span className="font-normal" style={{ color: palette.passSubtleText }}>
                        Class:
                      </span>{' '}
                      <span className="font-medium">{effectiveClass}</span>
                    </div>
                  )}
                  {effectiveVenue && (
                    <div>
                      <span className="font-normal" style={{ color: palette.passSubtleText }}>
                        Venue:
                      </span>{' '}
                      <span className="font-medium">{effectiveVenue}</span>
                    </div>
                  )}
                  {invitation.guestEmail && (
                    <div
                      className="text-[13px] break-all"
                      style={{ color: palette.leadText }}
                    >
                      <span className="font-normal" style={{ color: palette.passSubtleText }}>
                        Email:
                      </span>{' '}
                      {invitation.guestEmail}
                    </div>
                  )}
                </div>

                <div className="pt-1">
                  <span
                    className="font-mono-tabular inline-block rounded-md border px-2.5 py-1 text-[11.5px] font-medium"
                    style={{
                      backgroundColor: palette.passCodeBg,
                      borderColor: palette.passCodeBorder,
                      color: palette.passCodeText,
                    }}
                  >
                    {invitation.uniqueCode}
                  </span>
                </div>
              </div>

              <div className="flex w-[166px] shrink-0 flex-col items-center justify-center text-center">
                <div
                  className="rounded-xl border bg-white p-2 shadow-2xs"
                  style={{ borderColor: palette.qrBorder }}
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
                <p
                  className="mt-2 font-sans text-[11px] leading-snug font-medium"
                  style={{ color: palette.footerText }}
                >
                  {QR_PASS_SCAN_NOTE}
                </p>
              </div>
            </div>

            <StarDivider palette={palette} />

            {/* Warm Sign-Off */}
            <div className="space-y-1">
              <p
                className="font-serif-display text-[16px] font-normal sm:text-[17.5px]"
                style={{ color: palette.leadText }}
              >
                We look forward to celebrating this day with you.
              </p>
              <div
                className="font-serif-display text-[15px] leading-snug sm:text-[16.5px]"
                style={{ color: palette.valueText }}
              >
                <span className="font-normal">With warm regards, </span>
                <span className="font-medium italic">{config.signOff}</span>
              </div>
              <div
                className="pt-1 font-sans text-[10.5px] font-medium tracking-[0.2em] uppercase"
                style={{ color: palette.footerText }}
              >
                2 / 2
              </div>
            </div>
          </div>
        </PastelCardShell>
      </div>
    </div>
  );
};

const PastelCardShell: React.FC<{
  children: React.ReactNode;
  testId?: string;
  palette: InvitationCardPalette;
}> = ({ children, testId, palette }) => (
  <div
    data-testid={testId}
    data-card-color={palette.id}
    className="relative mx-auto flex aspect-[1400/1980] w-full max-w-[680px] select-none flex-col overflow-hidden rounded-sm shadow-md"
    style={{
      minHeight: '940px',
      background: `linear-gradient(155deg, ${palette.cardGradient[0]} 0%, ${palette.cardGradient[1]} 52%, ${palette.cardGradient[2]} 100%)`,
      color: palette.headingText,
    }}
  >
    {/* Dreamy Pastel Watercolor Corner Washes */}
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background: `radial-gradient(circle at 8% 8%, ${palette.washes[0]}, transparent 36%), radial-gradient(circle at 92% 9%, ${palette.washes[1]}, transparent 34%), radial-gradient(circle at 10% 88%, ${palette.washes[2]}, transparent 34%), radial-gradient(circle at 90% 90%, ${palette.washes[3]}, transparent 34%)`,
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
        fill={palette.waves[0]}
      />
      <path
        d="M0,175 C410,95 920,220 1400,125 L1400,320 L0,320 Z"
        fill={palette.waves[1]}
      />
      <path
        d="M0,240 C380,175 980,285 1400,200 L1400,320 L0,320 Z"
        fill={palette.waves[2]}
      />
    </svg>

    {/* Botanical Pastel Corner Sprays */}
    <CornerBotanical className="top-0 left-0" palette={palette} />
    <CornerBotanical className="top-0 right-0 -scale-x-100" palette={palette} />
    <CornerBotanical className="bottom-0 left-0 -scale-y-100" palette={palette} />
    <CornerBotanical className="bottom-0 right-0 -scale-x-100 -scale-y-100" palette={palette} />

    {/* Double Archival Pastel Hairline Frame */}
    <div
      className="pointer-events-none absolute inset-[2.3%] border"
      style={{ borderColor: palette.frameOuter }}
    />
    <div
      className="pointer-events-none absolute inset-[3.2%] border"
      style={{ borderColor: palette.frameInner }}
    />

    {children}
  </div>
);

const StarDivider: React.FC<{ palette: InvitationCardPalette }> = ({ palette }) => (
  <div className="flex w-full max-w-[330px] items-center gap-2.5" aria-hidden="true">
    <div className="h-px flex-1" style={{ backgroundColor: palette.dividerLine }} />
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" style={{ color: palette.starColor }} fill="currentColor">
      <path d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z" />
    </svg>
    <div className="h-px flex-1" style={{ backgroundColor: palette.dividerLine }} />
  </div>
);

const CornerBotanical: React.FC<{ className?: string; palette: InvitationCardPalette }> = ({
  className = '',
  palette,
}) => (
  <svg
    viewBox="0 0 220 200"
    className={`pointer-events-none absolute h-24 w-28 sm:h-28 sm:w-32 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M0,15 C55,20 95,65 135,125"
      fill="none"
      stroke={palette.stemStroke}
      strokeWidth="1.6"
    />
    <path
      d="M25,10 C60,40 70,75 40,105 C20,75 18,38 25,10 Z"
      fill={palette.leaves[0]}
    />
    <path
      d="M65,28 C105,42 122,72 104,104 C76,84 62,56 65,28 Z"
      fill={palette.leaves[1]}
    />
    <path
      d="M10,60 C50,74 68,108 42,142 C16,118 8,88 10,60 Z"
      fill={palette.leaves[4]}
    />
    <path
      d="M45,92 C78,104 94,132 76,160 C50,142 40,118 45,92 Z"
      fill={palette.leaves[5]}
    />
    <path
      d="M128,96 L131,105 L140,108 L131,111 L128,120 L125,111 L116,108 L125,105 Z"
      fill={palette.starColor}
    />
  </svg>
);
