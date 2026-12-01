import { createEmailInvitationImages, PrintableInvitation } from './invitationRenderer';
import {
  buildGmailRawMessage,
  EventConfigData,
  formatRecipientLeadLine,
  formatRecipientPage2Note,
  formatRecipientSalutationParts,
  RecipientType,
} from './zephyrLogic';

export const DEFAULT_SENDER_NAME = 'Vedaansh Beria';

export interface EmailInvitationTarget extends PrintableInvitation {
  id: string;
  recipientType?: RecipientType;
  emailedAt?: string | null;
}

function composeInvitationOnlyContent(
  invitation: EmailInvitationTarget,
  eventConfig: EventConfigData
) {
  const fullName = [invitation.firstName, invitation.lastName]
    .filter(Boolean)
    .join(' ')
    .replace(/^Guest$/i, '')
    .trim();
  const recipientType = invitation.recipientType || 'parent';
  const salutation = formatRecipientSalutationParts(
    recipientType,
    fullName,
    eventConfig.greetingPrefix
  ).fullLine;
  const leadLine = formatRecipientLeadLine(recipientType, fullName);
  const page2Note = formatRecipientPage2Note(recipientType, fullName, eventConfig.signOff);
  const effectiveDate = (invitation.eventDate || eventConfig.eventDate).trim();
  const effectiveTime = (invitation.eventTime || eventConfig.eventTime).trim();

  const subject =
    recipientType === 'general'
      ? `Zephyr 2026 Invitation — ${eventConfig.signOff}`
      : `Zephyr 2026 Invitation — ${fullName || invitation.uniqueCode}`;

  // Plain-text fallback containing ONLY clean invitation details
  const textBody = [
    salutation,
    leadLine,
    '',
    `Date: ${effectiveDate}`,
    `Timing: ${effectiveTime}`,
    `Unique ID: ${invitation.uniqueCode}`,
    '',
    page2Note,
    '',
    `With warm regards,`,
    eventConfig.signOff,
  ].join('\n');

  // HTML email body displays ONLY the exact 2-page invitation card as crisp framed inline images
  const htmlBody = `<div style="margin:0;padding:18px 12px;background-color:#F6EDE3;text-align:center;">
  <div style="max-width:680px;margin:0 auto;">
    <img src="cid:zephyr-page-1" alt="Zephyr 2026 Invitation Page 1 — ${invitation.uniqueCode}" style="display:block;width:100%;max-width:680px;height:auto;margin:0 auto 18px auto;border:1px solid #E2CDB4;border-radius:6px;" />
    <img src="cid:zephyr-page-2" alt="Zephyr 2026 Invitation Page 2 &amp; QR Pass — ${invitation.uniqueCode}" style="display:block;width:100%;max-width:680px;height:auto;margin:0 auto;border:1px solid #E2CDB4;border-radius:6px;" />
  </div>
</div>`;

  return { subject, textBody, htmlBody };
}

export function buildGmailComposeUrl(params: {
  invitation: EmailInvitationTarget;
  eventConfig: EventConfigData;
  senderName?: string;
}): string {
  const { subject, textBody } = composeInvitationOnlyContent(
    params.invitation,
    params.eventConfig
  );
  const to = (params.invitation.guestEmail || '').trim();
  const query = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to,
    su: subject,
    body: textBody,
  });
  return `https://mail.google.com/mail/?${query.toString()}`;
}

export async function sendInvitationViaGmail(params: {
  accessToken: string;
  senderEmail?: string;
  senderName?: string;
  replyTo?: string;
  invitation: EmailInvitationTarget;
  eventConfig: EventConfigData;
  preRenderedImages?: { page1Base64: string; page2Base64: string };
}): Promise<{ ok: true; messageId: string } | { ok: false; authError?: boolean; error: string }> {
  const {
    accessToken,
    senderEmail,
    senderName = DEFAULT_SENDER_NAME,
    replyTo,
    invitation,
    eventConfig,
    preRenderedImages,
  } = params;
  const toEmail = (invitation.guestEmail || '').trim();
  if (!toEmail) {
    return { ok: false, error: 'Recipient has no email address.' };
  }

  const effectiveFromEmail = (senderEmail || '').trim();
  const { subject, textBody, htmlBody } = composeInvitationOnlyContent(
    invitation,
    eventConfig
  );

  const { page1Base64, page2Base64 } =
    preRenderedImages || (await createEmailInvitationImages(invitation, eventConfig));

  const raw = buildGmailRawMessage({
    to: toEmail,
    from: effectiveFromEmail || undefined,
    senderName: senderName || DEFAULT_SENDER_NAME,
    replyTo: replyTo?.trim() || undefined,
    subject,
    textBody,
    htmlBody,
    inlineImages: [
      {
        cid: 'zephyr-page-1',
        filename: `${invitation.uniqueCode}_Page1.jpg`,
        mimeType: 'image/jpeg',
        base64: page1Base64,
      },
      {
        cid: 'zephyr-page-2',
        filename: `${invitation.uniqueCode}_Page2.jpg`,
        mimeType: 'image/jpeg',
        base64: page2Base64,
      },
    ],
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });

      if (res.ok) {
        const data = await res.json();
        return { ok: true, messageId: String(data.id || '') };
      }

      if (res.status === 401 || res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        return {
          ok: false,
          authError: true,
          error:
            errData?.error?.message ||
            'Gmail authorization expired or missing gmail.send permission. Please grant Gmail send permission in the Google popup.',
        };
      }

      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }

      const errData = await res.json().catch(() => ({}));
      return {
        ok: false,
        error: errData?.error?.message || `Gmail send failed (HTTP ${res.status}).`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error reaching Gmail API.',
      };
    }
  }

  return { ok: false, error: 'Gmail rate limit reached. Please resume remaining emails shortly.' };
}
