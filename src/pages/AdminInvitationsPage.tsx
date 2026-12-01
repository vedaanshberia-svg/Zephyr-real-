import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Mail,
  Pencil,
  Plus,
  QrCode,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { AdminAuthGate, AdminSessionContext } from '../components/AdminAuthGate';
import { AdminHeader } from '../components/AdminHeader';
import { EventDatePickerField } from '../components/EventDatePickerField';
import { ZephyrInvitationCard } from '../components/ZephyrInvitationCard';
import {
  buildGmailComposeUrl,
  DEFAULT_SENDER_NAME,
  EmailInvitationTarget,
  sendInvitationViaGmail,
} from '../lib/gmailSender';
import {
  clearAllOwnerInvitations,
  createBulkInvitations,
  createSingleInvitation,
  deleteInvitationPair,
  getOwnerCheckinBaseUrl,
  getOwnerEventConfig,
  InvitationRecord,
  listOwnerInvitations,
  markInvitationsEmailed,
  updateInvitationDateTime,
  updateInvitationStatus,
  updateOwnerCheckinBaseUrl,
} from '../lib/firestoreDb';
import {
  createEmailInvitationImages,
  downloadBulkInvitationsZip,
  downloadInvitationPdf,
  downloadInvitationPngPage,
  generateQrDataUrl,
  warmInvitationRendererCache,
} from '../lib/invitationRenderer';
import {
  DEFAULT_EVENT_CONFIG,
  encodeEncryptedPassQr,
  EventConfigData,
  filterInvitationsList,
  formatRecipientPassHeading,
  InvitationEmailFilter,
  InvitationRecipientFilter,
  InvitationStatusFilter,
  isValidEmailAddress,
  normalizeCheckinUrlForBrowser,
  parseBulkNameLines,
  parseCsvGuestRows,
  RecipientType,
  runConcurrentTasks,
} from '../lib/zephyrLogic';

type InvitationItem = InvitationRecord;

function readableError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') return parsed.error;
    } catch {
      // plain error message
    }
    return err.message || fallback;
  }
  return fallback;
}

interface EmailModalState {
  targets: InvitationItem[];
  title: string;
}

export const AdminInvitationsPage: React.FC = () => {
  return (
    <AdminAuthGate
      title="Invitation Generator"
      subtitle="Sign in with Google to generate, download, and email personalized two-page Zephyr 2026 invitations."
    >
      {(session) => <AdminInvitationsWorkspace session={session} />}
    </AdminAuthGate>
  );
};

const AdminInvitationsWorkspace: React.FC<{ session: AdminSessionContext }> = ({ session }) => {
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [qrThumbs, setQrThumbs] = useState<Record<string, string>>({});
  const [eventConfig, setEventConfig] = useState<EventConfigData>(DEFAULT_EVENT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Shared Date & Timing used for invitations generated in this workspace
  const [inviteDate, setInviteDate] = useState(DEFAULT_EVENT_CONFIG.eventDate);
  const [inviteTime, setInviteTime] = useState(DEFAULT_EVENT_CONFIG.eventTime);

  // Who is this invitation for? ('parent' | 'teacher' | 'general')
  const [recipientType, setRecipientType] = useState<RecipientType>('parent');

  // Entry mode: 'bulk' (type names/emails line by line and click Go) or 'single'
  const [entryMode, setEntryMode] = useState<'bulk' | 'single'>('bulk');

  // Single invitation state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [duplicatePrompt, setDuplicatePrompt] = useState(false);
  const firstNameInputRef = useRef<HTMLInputElement>(null);

  // Bulk typed names & emails ("Type & Go") state
  const [bulkNamesText, setBulkNamesText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkResultMsg, setBulkResultMsg] = useState('');
  const bulkTextareaRef = useRef<HTMLTextAreaElement>(null);

  // QR link target: always links to Gate Entry Form
  const [customCheckinBaseUrl, setCustomCheckinBaseUrl] = useState('');
  const [gateUrlInput, setGateUrlInput] = useState('');
  const [editingGateUrl, setEditingGateUrl] = useState(false);
  const [savingGateUrl, setSavingGateUrl] = useState(false);

  // Active preview & direct date edit
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyDownload, setBusyDownload] = useState<string | null>(null);
  const [editingSelectedDate, setEditingSelectedDate] = useState(false);
  const [selectedEditDate, setSelectedEditDate] = useState('');
  const [selectedEditTime, setSelectedEditTime] = useState('');
  const [savingSelectedDate, setSavingSelectedDate] = useState(false);

  // ZIP, Clear All & Search/Filter
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [clearNotice, setClearNotice] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvitationStatusFilter>('ALL');
  const [recipientFilter, setRecipientFilter] = useState<InvitationRecipientFilter>('ALL');
  const [emailFilter, setEmailFilter] = useState<InvitationEmailFilter>('ALL');
  const [copiedPassLink, setCopiedPassLink] = useState(false);

  // Gmail Send Confirmation Modal & Streaming Batch Progress
  const [emailModal, setEmailModal] = useState<EmailModalState | null>(null);
  const [senderDisplayName, setSenderDisplayName] = useState(DEFAULT_SENDER_NAME);
  const [senderReplyTo, setSenderReplyTo] = useState('');
  const [emailModalError, setEmailModalError] = useState('');
  const [emailModalAuthorizing, setEmailModalAuthorizing] = useState(false);
  const [sendingEmails, setSendingEmails] = useState(false);
  const [emailProgress, setEmailProgress] = useState<{
    done: number;
    total: number;
    sent: number;
    failed: number;
    currentRecipient: string;
    lastError: string;
  } | null>(null);
  const [emailBannerNotice, setEmailBannerNotice] = useState('');
  const stopSendingRef = useRef(false);
  const preRenderedImagesRef = useRef<
    Map<string, Promise<{ page1Base64: string; page2Base64: string }>>
  >(new Map());

  const parsedBulk = useMemo(
    () => parseBulkNameLines(bulkNamesText, { recipientType }),
    [bulkNamesText, recipientType]
  );
  const bulkEmailCount = useMemo(
    () => parsedBulk.valid.filter((g) => Boolean(g.email)).length,
    [parsedBulk.valid]
  );

  const applyCheckinOrigin = useCallback(
    (inv: InvitationItem, overrideUrl?: string): InvitationItem => {
      const effectiveBase =
        (overrideUrl !== undefined ? overrideUrl : customCheckinBaseUrl).trim() ||
        (typeof window !== 'undefined' ? window.location.origin : '');
      return {
        ...inv,
        checkinUrl: normalizeCheckinUrlForBrowser(inv.checkinUrl, effectiveBase),
      };
    },
    [customCheckinBaseUrl]
  );

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const demoConfig: EventConfigData = { ...DEFAULT_EVENT_CONFIG };
        const demoCode = 'ZEPHYR_26_VEDAANSH_BERIA_7X9K2L';
        const demoToken = 'DEMO_TOKEN_123456';
        const demoItem: InvitationItem = {
          id: 'demo-inv-1',
          passId: 'demo-pass-1',
          passToken: demoToken,
          uniqueCode: demoCode,
          firstName: 'Vedaansh',
          lastName: 'Beria',
          guestEmail: 'vedaanshberia@gmail.com',
          recipientType: 'parent',
          qrMode: 'checkin',
          eventDate: demoConfig.eventDate,
          eventTime: demoConfig.eventTime,
          eventVenue: demoConfig.eventVenue,
          maximumPeople: 2,
          admittedCount: 0,
          status: 'ACTIVE',
          emailedAt: null,
          createdAt: new Date().toISOString(),
          checkinUrl: encodeEncryptedPassQr(demoCode, demoToken),
          statusLabel: 'Pass Valid',
        };
        setCustomCheckinBaseUrl('');
        setGateUrlInput('');
        setInvitations([demoItem]);
        setEventConfig(demoConfig);
        setInviteDate(demoConfig.eventDate);
        setInviteTime(demoConfig.eventTime);
        setSelectedId((prev) => prev || demoItem.id);
        return;
      }

      const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const [cfg, savedGateUrl] = await Promise.all([
        getOwnerEventConfig(session.account.ownerId),
        getOwnerCheckinBaseUrl(session.account.ownerId),
      ]);
      const rawList = await listOwnerInvitations(
        session.account.ownerId,
        browserOrigin,
        savedGateUrl
      );

      setCustomCheckinBaseUrl(savedGateUrl);
      setGateUrlInput(savedGateUrl);
      const list: InvitationItem[] = rawList.map((inv) =>
        applyCheckinOrigin(inv, savedGateUrl)
      );
      setInvitations(list);
      setEventConfig(cfg);
      setInviteDate(cfg.eventDate || DEFAULT_EVENT_CONFIG.eventDate);
      setInviteTime(cfg.eventTime || DEFAULT_EVENT_CONFIG.eventTime);
      setSelectedId((prev) => prev || list[0]?.id || null);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Unable to load workspace data.'));
    } finally {
      setLoading(false);
    }
  }, [applyCheckinOrigin, session.account.ownerId]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Pre-warm fonts & pastel card base canvas once workspace loads so Gmail sends start immediately
  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => {
      warmInvitationRendererCache(0.72).catch(() => {});
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loading]);

  // Pre-render the first few target invitation cards while the confirmation dialog is open
  useEffect(() => {
    if (!emailModal || emailModal.targets.length === 0) return;
    let cancelled = false;
    const nextCache = new Map<string, Promise<{ page1Base64: string; page2Base64: string }>>();
    const warmTargets = emailModal.targets.slice(0, 4);

    for (const inv of warmTargets) {
      const key = `${inv.id}::${inv.checkinUrl}::${inv.eventDate || ''}::${inv.eventTime || ''}::${eventConfig.eventDate}::${eventConfig.eventTime}`;
      if (!cancelled) {
        nextCache.set(
          key,
          createEmailInvitationImages(inv, eventConfig).catch(() => ({
            page1Base64: '',
            page2Base64: '',
          }))
        );
      }
    }
    preRenderedImagesRef.current = nextCache;
    return () => {
      cancelled = true;
    };
  }, [emailModal, eventConfig]);

  // Generate QR thumbnails for the visible table rows asynchronously
  useEffect(() => {
    let active = true;
    const missing = invitations.filter((inv) => !qrThumbs[inv.id]).slice(0, 60);
    if (missing.length === 0) return;

    (async () => {
      const next: Record<string, string> = {};
      for (const inv of missing) {
        try {
          next[inv.id] = await generateQrDataUrl(inv.checkinUrl, 160);
        } catch {
          // ignore individual failure
        }
      }
      if (active && Object.keys(next).length > 0) {
        setQrThumbs((prev) => ({ ...prev, ...next }));
      }
    })();

    return () => {
      active = false;
    };
  }, [invitations, qrThumbs]);

  const selectedInvitation = useMemo(() => {
    return invitations.find((i) => i.id === selectedId) || invitations[0] || null;
  }, [invitations, selectedId]);

  const filteredInvitations = useMemo(
    () =>
      filterInvitationsList(invitations, {
        searchQuery,
        statusFilter,
        recipientFilter,
        emailFilter,
      }),
    [invitations, searchQuery, statusFilter, recipientFilter, emailFilter]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'ALL' ||
    recipientFilter !== 'ALL' ||
    emailFilter !== 'ALL';

  const activeEmailableInvitations = useMemo(
    () =>
      filteredInvitations.filter(
        (inv) => inv.status === 'ACTIVE' && isValidEmailAddress(inv.guestEmail || '')
      ),
    [filteredInvitations]
  );

  const unsentEmailableInvitations = useMemo(
    () => activeEmailableInvitations.filter((inv) => !inv.emailedAt),
    [activeEmailableInvitations]
  );

  const handleSaveGateUrl = async (nextRawUrl: string) => {
    setSavingGateUrl(true);
    setErrorMsg('');
    try {
      const saved = await updateOwnerCheckinBaseUrl(session.account.ownerId, nextRawUrl);
      setCustomCheckinBaseUrl(saved);
      setGateUrlInput(saved);
      setQrThumbs({});
      setInvitations((prev) => prev.map((inv) => applyCheckinOrigin(inv, saved)));
      setEditingGateUrl(false);
      setClearNotice(
        saved
          ? `Gate Check-In QR codes now point to ${saved}`
          : 'Gate Check-In QR codes reset to the default public Check-In portal.'
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not update Gate Check-In Website URL.'));
    } finally {
      setSavingGateUrl(false);
    }
  };

  const submitSingleInvitation = async (
    allowDuplicateName = false,
    openGmailAfter = false
  ) => {
    const f = firstName.trim();
    const l = lastName.trim();
    const em = guestEmail.trim();
    if (!f && recipientType !== 'general') {
      setFormError(
        recipientType === 'teacher'
          ? 'Please enter the teacher name.'
          : 'Please enter the student name.'
      );
      return;
    }
    if (em && !isValidEmailAddress(em)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (openGmailAfter && !em) {
      setFormError('Enter an email address to send via Gmail.');
      return;
    }

    setCreating(true);
    setFormError('');
    setDuplicatePrompt(false);
    setClearNotice('');

    try {
      const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const result = await createSingleInvitation({
        uid: session.account.ownerId,
        firstName: f || 'Guest',
        lastName: l,
        guestEmail: em,
        recipientType,
        qrMode: 'checkin',
        eventDate: inviteDate.trim() || eventConfig.eventDate,
        eventTime: inviteTime.trim() || eventConfig.eventTime,
        eventConfig,
        existingInvitations: invitations,
        allowDuplicateName: allowDuplicateName || recipientType === 'general',
        browserOrigin,
        customCheckinBaseUrl,
      });

      if (result.ok === false) {
        setFormError(result.error);
        if (result.isDuplicate) {
          setDuplicatePrompt(true);
        }
        return;
      }

      const created: InvitationItem = applyCheckinOrigin(result.invitation);
      setInvitations((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setFirstName('');
      setLastName('');
      setGuestEmail('');

      if (openGmailAfter && created.guestEmail) {
        await handleSendOrOpenModal([created]);
      } else {
        firstNameInputRef.current?.focus();
      }
    } catch (err: unknown) {
      setFormError(readableError(err, 'Could not save invitation to cloud database.'));
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitSingleInvitation(false, false);
  };

  const submitBulkList = async (openGmailAfter = false) => {
    if (parsedBulk.valid.length === 0) {
      setBulkResultMsg(
        recipientType === 'general'
          ? 'Type email addresses or "Nobody\'s name" lines and click Go.'
          : 'Type at least one name (or Name, Email per line) and click Go.'
      );
      return;
    }
    setBulkGenerating(true);
    setBulkResultMsg('');
    setClearNotice('');
    setErrorMsg('');

    try {
      const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const result = await createBulkInvitations({
        uid: session.account.ownerId,
        guests: parsedBulk.valid,
        recipientType,
        qrMode: 'checkin',
        eventDate: inviteDate.trim() || eventConfig.eventDate,
        eventTime: inviteTime.trim() || eventConfig.eventTime,
        skipDuplicates,
        eventConfig,
        existingInvitations: invitations,
        browserOrigin,
        customCheckinBaseUrl,
      });

      const newlyCreated: InvitationItem[] = result.created.map((inv) =>
        applyCheckinOrigin(inv)
      );
      if (newlyCreated.length > 0) {
        setInvitations((prev) => [...newlyCreated, ...prev]);
        setSelectedId(newlyCreated[0].id);
      }
      setBulkResultMsg(
        `Generated ${newlyCreated.length} invitation${newlyCreated.length === 1 ? '' : 's'} together.${
          result.skippedCount > 0 ? ` Skipped ${result.skippedCount} duplicate/invalid entry.` : ''
        }`
      );
      setBulkNamesText('');

      if (openGmailAfter) {
        const emailable = newlyCreated.filter(
          (inv) => inv.status === 'ACTIVE' && isValidEmailAddress(inv.guestEmail || '')
        );
        if (emailable.length > 0) {
          await handleSendOrOpenModal(emailable);
          return;
        }
      }
      bulkTextareaRef.current?.focus();
    } catch (err: unknown) {
      setBulkResultMsg(readableError(err, 'Could not generate bulk invitations.'));
    } finally {
      setBulkGenerating(false);
    }
  };

  const handleBulkTypeAndGo = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitBulkList(false);
  };

  const handleCsvImportIntoBox = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsedCsv = parseCsvGuestRows(text);
    const rows =
      parsedCsv.valid.length > 0
        ? parsedCsv.valid
        : parseBulkNameLines(text, { recipientType }).valid;

    if (rows.length > 0) {
      const importedLines = rows
        .map((r) => {
          const full = [r.firstName, r.lastName].filter(Boolean).join(' ');
          return r.email ? `${full}, ${r.email}` : full;
        })
        .join('\n');
      setBulkNamesText((prev) => (prev.trim() ? `${prev.trim()}\n${importedLines}` : importedLines));
      const withEmail = rows.filter((r) => Boolean(r.email)).length;
      setBulkResultMsg(
        `Loaded ${rows.length} entry${rows.length === 1 ? '' : ' entries'}${
          withEmail > 0 ? ` (${withEmail} with email)` : ''
        } from ${file.name}. Click Go to generate all.`
      );
    } else {
      setBulkResultMsg(`No valid guest rows found in ${file.name}.`);
    }
    e.target.value = '';
  };

  const handleGenerateAnother = () => {
    if (entryMode === 'bulk') {
      bulkTextareaRef.current?.focus();
    } else {
      setFirstName('');
      setLastName('');
      setGuestEmail('');
      setFormError('');
      setDuplicatePrompt(false);
      firstNameInputRef.current?.focus();
    }
  };

  const handleDownloadAction = async (
    kind: 'pdf' | 'png1' | 'png2',
    inv: InvitationItem
  ) => {
    const key = `${kind}:${inv.id}`;
    setBusyDownload(key);
    try {
      if (kind === 'pdf') await downloadInvitationPdf(inv, eventConfig);
      else if (kind === 'png1') await downloadInvitationPngPage(inv, eventConfig, 1);
      else await downloadInvitationPngPage(inv, eventConfig, 2);
    } finally {
      setBusyDownload(null);
    }
  };

  const handleDownloadAllZip = async () => {
    const activeList = filteredInvitations.filter((i) => i.status === 'ACTIVE');
    if (activeList.length === 0) return;
    setZipProgress({ done: 0, total: activeList.length });
    try {
      await downloadBulkInvitationsZip(activeList, eventConfig, (done, total) => {
        setZipProgress({ done, total });
      });
    } finally {
      setZipProgress(null);
    }
  };

  const handleToggleStatus = async (inv: InvitationItem) => {
    const nextStatus = inv.status === 'ACTIVE' ? 'REVOKED' : 'ACTIVE';
    try {
      await updateInvitationStatus(inv.id, inv.passId, nextStatus);
      setInvitations((prev) =>
        prev.map((row) =>
          row.id === inv.id
            ? {
                ...row,
                status: nextStatus,
                statusLabel: nextStatus === 'REVOKED' ? 'Revoked' : row.statusLabel,
              }
            : row
        )
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not update invitation status.'));
    }
  };

  const handleDeleteInvitation = async (inv: InvitationItem) => {
    try {
      await deleteInvitationPair(inv.id, inv.passId);
      setInvitations((prev) => prev.filter((row) => row.id !== inv.id));
      if (selectedId === inv.id) setSelectedId(null);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not delete invitation.'));
    }
  };

  const handleClearAllInvitations = async () => {
    setClearingAll(true);
    setErrorMsg('');
    try {
      await clearAllOwnerInvitations(session.account.ownerId);
      setInvitations([]);
      setQrThumbs({});
      setSelectedId(null);
      setConfirmClearAll(false);
      setClearNotice('All invitations cleared cleanly.');
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not clear invitations.'));
    } finally {
      setClearingAll(false);
    }
  };

  const handleOpenSelectedDateEdit = (inv: InvitationItem) => {
    setSelectedEditDate(inv.eventDate || inviteDate || eventConfig.eventDate);
    setSelectedEditTime(inv.eventTime || inviteTime || eventConfig.eventTime);
    setEditingSelectedDate(true);
  };

  const handleSaveSelectedInvitationDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvitation || !selectedEditDate.trim()) return;
    setSavingSelectedDate(true);
    setErrorMsg('');
    try {
      const cleanDate = selectedEditDate.trim();
      const cleanTime = selectedEditTime.trim();
      await updateInvitationDateTime(
        selectedInvitation.id,
        selectedInvitation.passId,
        cleanDate,
        cleanTime
      );
      setInvitations((prev) =>
        prev.map((row) =>
          row.id === selectedInvitation.id
            ? {
                ...row,
                eventDate: cleanDate,
                ...(cleanTime ? { eventTime: cleanTime } : {}),
              }
            : row
        )
      );
      setEditingSelectedDate(false);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not update invitation date.'));
    } finally {
      setSavingSelectedDate(false);
    }
  };

  const persistEmailedIds = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const stamped = await markInvitationsEmailed(ids);
      const idSet = new Set(ids);
      setInvitations((prev) =>
        prev.map((row) => (idSet.has(row.id) ? { ...row, emailedAt: stamped } : row))
      );
    } catch {
      // non-fatal, individual deliveries succeeded
    }
  }, []);

  const sendTargetsDirectly = async (
    targets: InvitationItem[],
    overrideToken?: string,
    overrideSenderEmail?: string | null
  ) => {
    if (targets.length === 0) return;
    setEmailBannerNotice('');
    setErrorMsg('');

    let accessToken = overrideToken || session.getGmailAccessToken();
    let authorizedEmail = overrideSenderEmail || session.gmailAccountEmail || session.email;
    if (!accessToken) {
      try {
        const authResult = await session.connectGmail();
        accessToken = authResult.accessToken;
        if (authResult.email) authorizedEmail = authResult.email;
        if (!accessToken) {
          setErrorMsg(
            authResult.error ||
              'Gmail send authorization was not granted. Please allow popups and approve the Gmail permission prompt.'
          );
          return;
        }
      } catch (err: unknown) {
        setErrorMsg(readableError(err, 'Could not connect to Gmail.'));
        return;
      }
    }

    const effectiveSenderName = senderDisplayName.trim() || DEFAULT_SENDER_NAME;
    const effectiveReplyTo = senderReplyTo.trim() || undefined;
    const effectiveSenderEmail = (authorizedEmail || session.email || '').trim();

    setSendingEmails(true);
    stopSendingRef.current = false;

    let sent = 0;
    let failed = 0;
    let lastError = '';
    let authFailed = false;
    const pendingMarkIds: string[] = [];
    const flushPromises: Array<Promise<void>> = [];
    const preRenderedCache = preRenderedImagesRef.current;

    setEmailProgress({
      done: 0,
      total: targets.length,
      sent: 0,
      failed: 0,
      currentRecipient: targets[0]?.guestEmail || '',
      lastError: '',
    });

    await runConcurrentTasks(
      targets,
      targets.length > 1 ? 3 : 1,
      async (inv) => {
        const key = `${inv.id}::${inv.checkinUrl}::${inv.eventDate || ''}::${inv.eventTime || ''}::${eventConfig.eventDate}::${eventConfig.eventTime}`;
        const cachedPromise = preRenderedCache.get(key);
        let preRenderedImages: { page1Base64: string; page2Base64: string } | undefined;
        if (cachedPromise) {
          const resolved = await cachedPromise.catch(() => undefined);
          if (resolved && resolved.page1Base64 && resolved.page2Base64) {
            preRenderedImages = resolved;
          }
        }

        return sendInvitationViaGmail({
          accessToken: accessToken!,
          senderEmail: effectiveSenderEmail,
          senderName: effectiveSenderName,
          replyTo: effectiveReplyTo,
          invitation: inv,
          eventConfig,
          preRenderedImages,
        });
      },
      {
        shouldStop: () => stopSendingRef.current || authFailed,
        onItemDone: (idx, result, doneCount, total) => {
          const inv = targets[idx];
          if (result.ok) {
            sent++;
            pendingMarkIds.push(inv.id);
            if (pendingMarkIds.length >= 10) {
              const flush = pendingMarkIds.splice(0, pendingMarkIds.length);
              flushPromises.push(persistEmailedIds(flush));
            }
          } else {
            failed++;
            lastError = result.error;
            if (result.authError) {
              authFailed = true;
              session.clearGmailAccessToken();
            }
          }

          setEmailProgress({
            done: doneCount,
            total,
            sent,
            failed,
            currentRecipient: inv.guestEmail || inv.uniqueCode,
            lastError,
          });
        },
      }
    );

    if (pendingMarkIds.length > 0) {
      flushPromises.push(persistEmailedIds(pendingMarkIds.splice(0, pendingMarkIds.length)));
    }
    if (flushPromises.length > 0) {
      await Promise.all(flushPromises);
    }
    preRenderedImagesRef.current.clear();

    setSendingEmails(false);
    if (stopSendingRef.current) {
      setEmailBannerNotice(
        `Paused Gmail delivery after sending ${sent} email${sent === 1 ? '' : 's'}. You can click Send via Gmail anytime to continue with the remaining unsent guests.`
      );
    } else if (authFailed && sent === 0) {
      setEmailModalError(
        lastError ||
          'Gmail authorization expired or missing gmail.send permission. Please connect Gmail and try again.'
      );
      setEmailModal({
        targets,
        title:
          targets.length === 1
            ? `Send Invitation to ${targets[0].guestEmail}`
            : `Send ${targets.length} Invitations via Gmail`,
      });
    } else if (failed === 0) {
      setEmailBannerNotice(
        `Delivered ${sent} personalized invitation${sent === 1 ? '' : 's'} via Gmail from ${effectiveSenderEmail}.`
      );
    } else if (sent === 0) {
      setErrorMsg(
        `Could not deliver invitation email${targets.length === 1 ? '' : 's'}${
          lastError ? `: ${lastError}` : '.'
        }`
      );
    } else {
      setEmailBannerNotice(
        `Sent ${sent} email${sent === 1 ? '' : 's'}; ${failed} failed${
          lastError ? ` (${lastError})` : ''
        }.`
      );
    }
  };

  const handleSendOrOpenModal = async (targets: InvitationItem[]) => {
    if (targets.length === 0) return;
    if (session.getGmailAccessToken()) {
      await sendTargetsDirectly(targets);
    } else {
      setEmailModalError('');
      setEmailModal({
        targets,
        title: targets.length === 1 ? `Send Invitation to ${targets[0].guestEmail}` : `Send ${targets.length} Invitations via Gmail`,
      });
    }
  };

  const openBulkGmailModal = async () => {
    const targets = unsentEmailableInvitations.length > 0 ? unsentEmailableInvitations : activeEmailableInvitations;
    await handleSendOrOpenModal(targets);
  };

  const handleConfirmAndSendEmails = async () => {
    if (!emailModal || emailModal.targets.length === 0) return;
    const targets = emailModal.targets;
    const existingToken = session.getGmailAccessToken();

    if (existingToken) {
      setEmailModal(null);
      await sendTargetsDirectly(targets, existingToken, session.gmailAccountEmail || session.email);
      return;
    }

    setEmailModalAuthorizing(true);
    setEmailModalError('');
    try {
      const authResult = await session.connectGmail();
      if (!authResult.accessToken) {
        setEmailModalError(
          authResult.error ||
            'Gmail send authorization was not granted. Please allow popups and tick "Send email on your behalf" in Google.'
        );
        return;
      }
      setEmailModal(null);
      await sendTargetsDirectly(targets, authResult.accessToken, authResult.email || session.email);
    } catch (err: unknown) {
      setEmailModalError(readableError(err, 'Could not connect to Gmail.'));
    } finally {
      setEmailModalAuthorizing(false);
    }
  };

  const selectedFullName = selectedInvitation
    ? [selectedInvitation.firstName, selectedInvitation.lastName]
        .filter(Boolean)
        .join(' ')
        .replace(/^Guest$/i, '')
        .trim()
    : '';

  return (
    <div
      className="min-h-screen text-[#22322B]"
      style={{
        background:
          'radial-gradient(circle at 6% 8%, rgba(196, 228, 211, 0.35), transparent 32%), radial-gradient(circle at 95% 12%, rgba(248, 214, 194, 0.35), transparent 30%), #FDF7F2',
      }}
    >
      <AdminHeader userEmail={session.email} onSignOut={session.handleSignOut} />

      <main className="mx-auto max-w-[1360px] px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7D9CB] pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#9C5C38] uppercase">
              Sanskriti The Gurukul · {session.fullName}
            </p>
            <h1 className="font-serif-display mt-1 text-3xl font-bold text-[#22322B] sm:text-4xl">
              Zephyr 2026 Invitation Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/attendance"
              className="inline-flex items-center gap-2 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] px-4 py-2 text-xs font-semibold text-[#5E4E7B] whitespace-nowrap transition-colors hover:bg-[#EAE1F5]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Attendance Dashboard</span>
            </Link>

            <button
              type="button"
              onClick={openBulkGmailModal}
              disabled={sendingEmails || activeEmailableInvitations.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-4 py-2 text-xs font-semibold text-[#244335] whitespace-nowrap transition-colors hover:bg-[#DCECE1] disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {unsentEmailableInvitations.length > 0
                  ? `Send via Gmail (${unsentEmailableInvitations.length})`
                  : activeEmailableInvitations.length > 0
                  ? `Re-send via Gmail (${activeEmailableInvitations.length})`
                  : 'Send via Gmail (0 emails)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={Boolean(zipProgress) || filteredInvitations.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#315847] disabled:opacity-50"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              <span>
                {zipProgress
                  ? `Packing ZIP (${zipProgress.done}/${zipProgress.total})...`
                  : 'Download All (ZIP)'}
              </span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {(emailProgress || emailBannerNotice) && (
          <section
            aria-label="Gmail Delivery Status"
            className="mt-6 rounded-2xl border border-[#C6DDD0] bg-[#EBF4EE] p-4 text-sm text-[#1E382C]"
          >
            {emailProgress && sendingEmails ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="font-semibold">
                    Sending invitation emails via Gmail: {emailProgress.done} /{' '}
                    {emailProgress.total} ({emailProgress.sent} sent
                    {emailProgress.failed > 0 ? `, ${emailProgress.failed} failed` : ''})
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      stopSendingRef.current = true;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Square className="h-3 w-3" aria-hidden="true" />
                    <span>Stop Sending</span>
                  </button>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
                  <div
                    className="h-full bg-[#3D6B57] transition-all"
                    style={{
                      width: `${Math.round(
                        (emailProgress.done / Math.max(emailProgress.total, 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-[#355E4B]">
                  Current recipient: {emailProgress.currentRecipient}
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-[#2E5243]" aria-hidden="true" />
                  <span>{emailBannerNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEmailBannerNotice('')}
                  className="text-xs font-semibold text-[#355E4B] hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
          </section>
        )}

        {/* Primary 2-Column Workspace */}
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
          {/* Left Column: Date/Time + Recipient Type + Bulk Type & Go OR Single Guest */}
          <div className="space-y-6 lg:col-span-5">
            {loading ? (
              <section
                aria-label="Loading workspace"
                className="rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] p-6"
              >
                <div className="py-12 text-center text-sm text-[#5E6F66]">
                  Loading invitations...
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] p-6 shadow-xs">
                <h2 className="font-serif-display text-3xl font-bold text-[#22322B]">
                  Create Invitations
                </h2>
                <p className="mt-1 text-sm text-[#55685F]">
                  Choose date &amp; timing, who the card is for, and paste up to 1,500+ names &amp; emails.
                </p>

                {/* Shared Date & Timing */}
                <div className="mt-5 space-y-4 rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/70 p-4">
                  <EventDatePickerField
                    id="invite-date-input"
                    label="Invitation Date"
                    value={inviteDate}
                    onChange={setInviteDate}
                  />

                  <div>
                    <label
                      htmlFor="invite-time-input"
                      className="block text-sm font-semibold text-[#364940]"
                    >
                      Invitation Timing
                    </label>
                    <input
                      id="invite-time-input"
                      type="text"
                      required
                      value={inviteTime}
                      onChange={(e) => setInviteTime(e.target.value)}
                      placeholder="e.g. 1:30 PM – 5:30 PM"
                      className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Who is it for? Selector */}
                <div className="mt-4 rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#364940]">
                      Who is this invitation for?
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7C73]">
                      {recipientType === 'parent'
                        ? '"Dear Parents of ..."'
                        : recipientType === 'teacher'
                        ? '"Dear ..."'
                        : '"Welcome to Zephyr,"'}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Who is this invitation for"
                    className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg bg-[#EFE4D7] p-1"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={recipientType === 'parent'}
                      onClick={() => setRecipientType('parent')}
                      className={`flex items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${
                        recipientType === 'parent'
                          ? 'bg-white text-[#22322B] shadow-2xs'
                          : 'text-[#5A6D64] hover:text-[#22322B]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Parents</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={recipientType === 'teacher'}
                      onClick={() => setRecipientType('teacher')}
                      className={`flex items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${
                        recipientType === 'teacher'
                          ? 'bg-white text-[#22322B] shadow-2xs'
                          : 'text-[#5A6D64] hover:text-[#22322B]'
                      }`}
                    >
                      <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Teachers</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={recipientType === 'general'}
                      onClick={() => setRecipientType('general')}
                      className={`flex items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${
                        recipientType === 'general'
                          ? 'bg-white text-[#22322B] shadow-2xs'
                          : 'text-[#5A6D64] hover:text-[#22322B]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Nobody&apos;s Name</span>
                    </button>
                  </div>
                </div>

                {/* Mode Switcher: Bulk Names (Type & Go) vs Single Guest */}
                <div
                  role="tablist"
                  aria-label="Invitation creation mode"
                  className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#F4EBE1] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryMode === 'bulk'}
                    onClick={() => setEntryMode('bulk')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      entryMode === 'bulk'
                        ? 'bg-white text-[#22322B] shadow-2xs'
                        : 'text-[#5A6D64] hover:text-[#22322B]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bulk List (Type &amp; Go)</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryMode === 'single'}
                    onClick={() => setEntryMode('single')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      entryMode === 'single'
                        ? 'bg-white text-[#22322B] shadow-2xs'
                        : 'text-[#5A6D64] hover:text-[#22322B]'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Single Guest</span>
                  </button>
                </div>

                {/* QR Code Target (Encrypted Zephyr-Only Pass) */}
                <div className="mt-4 rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#364940]">
                      <QrCode className="h-3.5 w-3.5 text-[#3D6B57]" aria-hidden="true" />
                      <span>Encrypted Zephyr-Only Pass QR</span>
                    </span>
                    <Link
                      to="/scanner"
                      className="shrink-0 text-[11px] font-semibold text-[#2B4B3D] underline hover:text-[#1E362B]"
                    >
                      Open Scanner
                    </Link>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#55685F]">
                    Invitation QR codes use encrypted one-time Zephyr payloads readable only by the Gate QR Scanner — Google Lens and standard scanners cannot open them.
                  </p>

                  {editingGateUrl && (
                    <div className="mt-2.5 space-y-2 rounded-lg border border-[#DECFC0] bg-white p-2.5">
                      <label
                        htmlFor="custom-gate-url-input"
                        className="block text-[11px] font-semibold text-[#364940]"
                      >
                        External Gate Check-In Website URL (Optional)
                      </label>
                      <input
                        id="custom-gate-url-input"
                        type="url"
                        value={gateUrlInput}
                        onChange={(e) => setGateUrlInput(e.target.value)}
                        placeholder="https://your-gate-site.example.com"
                        className="w-full rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1.5 text-xs text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={savingGateUrl}
                          onClick={() => handleSaveGateUrl(gateUrlInput)}
                          className="rounded-lg bg-[#3D6B57] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                        >
                          {savingGateUrl ? 'Saving...' : 'Save Pass URL'}
                        </button>
                        {customCheckinBaseUrl && (
                          <button
                            type="button"
                            disabled={savingGateUrl}
                            onClick={() => handleSaveGateUrl('')}
                            className="rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#55685F] hover:bg-[#FAF4EC]"
                          >
                            Reset Default
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {entryMode === 'bulk' ? (
                  <form onSubmit={handleBulkTypeAndGo} className="mt-5 space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="bulk-names-textarea"
                          className="block text-sm font-semibold text-[#364940]"
                        >
                          {recipientType === 'general'
                            ? 'Paste Emails or "Nobody\'s name" (one per line)'
                            : 'Paste Names & Emails (one per line)'}
                        </label>
                        <span className="text-xs font-semibold text-[#3D6B57]">
                          {parsedBulk.valid.length}{' '}
                          {parsedBulk.valid.length === 1 ? 'guest' : 'guests'}
                          {bulkEmailCount > 0 ? ` (${bulkEmailCount} email)` : ''}
                        </span>
                      </div>
                      <textarea
                        ref={bulkTextareaRef}
                        id="bulk-names-textarea"
                        rows={7}
                        value={bulkNamesText}
                        onChange={(e) => setBulkNamesText(e.target.value)}
                        placeholder={
                          recipientType === 'general'
                            ? "guest1@example.com\nguest2@example.com\nNobody's name, guest3@example.com"
                            : recipientType === 'teacher'
                            ? 'Ananya Rao, ananya.rao@example.com\nVikram Mehta, vikram@example.com'
                            : 'Aarav Sharma, aarav@example.com\nDiya Nair, diya.nair@example.com\nRohan Kulkarni <rohan@example.com>'
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-3 text-base leading-relaxed text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-[#6B7C73]">
                        Supports up to 3,000 rows per batch: Name + Email, email-only, or names only.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs text-[#42554C]">
                        <input
                          type="checkbox"
                          checked={skipDuplicates}
                          onChange={(e) => setSkipDuplicates(e.target.checked)}
                          className="rounded border-[#DECFC0]"
                        />
                        <span>Skip duplicate guests on same date</span>
                      </label>

                      <label
                        htmlFor="csv-quick-upload"
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#3D6B57] underline hover:text-[#2B4B3D]"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Import CSV</span>
                        <input
                          id="csv-quick-upload"
                          type="file"
                          accept=".csv,text/csv"
                          onChange={handleCsvImportIntoBox}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {bulkResultMsg && (
                      <div className="rounded-xl border border-[#C6DDD0] bg-[#EBF4EE] p-3 text-sm font-medium text-[#244335]">
                        {bulkResultMsg}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <button
                        type="submit"
                        disabled={bulkGenerating || parsedBulk.valid.length === 0}
                        className="w-full rounded-xl bg-[#3D6B57] px-5 py-3.5 text-sm font-bold tracking-wider text-white uppercase transition-colors hover:bg-[#315847] disabled:opacity-50"
                      >
                        {bulkGenerating
                          ? `Generating ${parsedBulk.valid.length} Invitations...`
                          : parsedBulk.valid.length > 0
                          ? `Go — Generate ${parsedBulk.valid.length} ${
                              parsedBulk.valid.length === 1 ? 'Invitation' : 'Invitations'
                            }`
                          : 'Go — Generate All'}
                      </button>

                      {bulkEmailCount > 0 && (
                        <button
                          type="button"
                          disabled={bulkGenerating || sendingEmails || parsedBulk.valid.length === 0}
                          onClick={() => submitBulkList(true)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-5 py-3 text-sm font-bold text-[#244335] transition-colors hover:bg-[#DCECE1] disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Generate &amp; Send via Gmail ({bulkEmailCount})
                          </span>
                        </button>
                      )}
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleGenerateFormSubmit} className="mt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="first-name-input"
                        className="block text-sm font-semibold text-[#364940]"
                      >
                        {recipientType === 'general'
                          ? 'First Name (Optional — leaves "Welcome to Zephyr,")'
                          : recipientType === 'teacher'
                          ? 'Teacher First Name'
                          : 'Child First Name'}
                      </label>
                      <input
                        ref={firstNameInputRef}
                        id="first-name-input"
                        type="text"
                        required={recipientType !== 'general'}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder={
                          recipientType === 'general'
                            ? "Optional (leave blank for Nobody's Name)"
                            : recipientType === 'teacher'
                            ? 'e.g. Ananya'
                            : 'e.g. Vedaansh'
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="last-name-input"
                        className="block text-sm font-semibold text-[#364940]"
                      >
                        Last Name
                      </label>
                      <input
                        id="last-name-input"
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder={recipientType === 'teacher' ? 'e.g. Rao' : 'e.g. Beria'}
                        className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="guest-email-input"
                          className="block text-sm font-semibold text-[#364940]"
                        >
                          Email Address
                        </label>
                        {session.email && (
                          <button
                            type="button"
                            onClick={() => setGuestEmail(session.email)}
                            className="text-xs font-semibold text-[#3D6B57] underline hover:text-[#2B4B3D]"
                          >
                            Use my Gmail ({session.email})
                          </button>
                        )}
                      </div>
                      <input
                        id="guest-email-input"
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="e.g. aarav@example.com"
                        className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                      />
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
                      >
                        <p>{formError}</p>
                        {duplicatePrompt && (
                          <button
                            type="button"
                            onClick={() => submitSingleInvitation(true, false)}
                            className="mt-2 font-semibold underline hover:text-amber-950"
                          >
                            Generate a Separate Invitation Anyway
                          </button>
                        )}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <button
                        type="submit"
                        disabled={creating}
                        className="w-full rounded-xl bg-[#3D6B57] px-5 py-3.5 text-sm font-bold tracking-wider text-white uppercase transition-colors hover:bg-[#315847] disabled:opacity-50"
                      >
                        {creating ? 'Generating...' : 'Go — Generate Invitation'}
                      </button>

                      {guestEmail.trim() && isValidEmailAddress(guestEmail.trim()) && (
                        <button
                          type="button"
                          disabled={creating || sendingEmails}
                          onClick={() => submitSingleInvitation(false, true)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-5 py-3 text-sm font-bold text-[#244335] transition-colors hover:bg-[#DCECE1] disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>Generate &amp; Send via Gmail</span>
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Live 2-Page Pastel Invitation Preview & Downloads */}
          <div className="rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] p-6 shadow-xs lg:col-span-7">
            {loading ? (
              <div className="py-24 text-center text-base text-[#5E6F66]">
                Loading invitation preview...
              </div>
            ) : selectedInvitation ? (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE3D6] pb-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif-display text-3xl font-bold text-[#22322B]">
                      {formatRecipientPassHeading(
                        selectedInvitation.recipientType,
                        selectedFullName
                      )}
                    </h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#55685F]">
                      <span className="font-mono-tabular">{selectedInvitation.uniqueCode}</span>
                      {selectedInvitation.guestEmail && (
                        <span className="inline-flex items-center gap-1 text-[#3D6B57]">
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedInvitation.guestEmail}</span>
                        </span>
                      )}
                      {selectedInvitation.emailedAt && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF4EE] px-2 py-0.5 text-xs font-semibold text-[#2E5243]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Emailed</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-medium text-[#3B5247]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-[#4A7C66]" aria-hidden="true" />
                        {selectedInvitation.eventDate || eventConfig.eventDate}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-[#B47353]" aria-hidden="true" />
                        {selectedInvitation.eventTime || eventConfig.eventTime}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenSelectedDateEdit(selectedInvitation)}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#9C5C38] underline hover:text-[#7D4728]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Change Date</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedInvitation.guestEmail &&
                      isValidEmailAddress(selectedInvitation.guestEmail) && (
                        <button
                          type="button"
                          disabled={sendingEmails}
                          onClick={() => handleSendOrOpenModal([selectedInvitation])}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-4 py-2 text-sm font-semibold text-[#244335] hover:bg-[#DCECE1] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedInvitation.emailedAt ? 'Re-send Email' : 'Send Email'}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={handleGenerateAnother}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DECFC0] bg-[#FAF4EC] px-4 py-2 text-sm font-semibold text-[#3B5247] hover:bg-[#F3E9DD]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add More Names</span>
                    </button>
                  </div>
                </div>

                {editingSelectedDate && (
                  <form
                    onSubmit={handleSaveSelectedInvitationDate}
                    className="mt-4 space-y-3 rounded-xl border border-[#DEC5A9] bg-[#FAF4EC] p-4"
                  >
                    <EventDatePickerField
                      id="edit-selected-date-input"
                      label="Update Date for This Invitation"
                      value={selectedEditDate}
                      onChange={setSelectedEditDate}
                    />
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <label
                          htmlFor="edit-selected-time-input"
                          className="block text-sm font-semibold text-[#364940]"
                        >
                          Timing
                        </label>
                        <input
                          id="edit-selected-time-input"
                          type="text"
                          value={selectedEditTime}
                          onChange={(e) => setSelectedEditTime(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingSelectedDate}
                          className="rounded-xl bg-[#3D6B57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                        >
                          {savingSelectedDate ? 'Saving...' : 'Save Date'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSelectedDate(false)}
                          className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Action Toolbar: 2-Page PDF, Page 1 / Page 2 PNG & QR Pass Link Verification */}
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={busyDownload === `pdf:${selectedInvitation.id}`}
                    onClick={() => handleDownloadAction('pdf', selectedInvitation)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyDownload === `pdf:${selectedInvitation.id}`
                        ? 'Rendering 2-Page PDF...'
                        : 'Download 2-Page PDF (A4)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyDownload === `png1:${selectedInvitation.id}`}
                    onClick={() => handleDownloadAction('png1', selectedInvitation)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#D4E2D9] bg-[#EFF7F2] px-4 py-2.5 text-sm font-semibold text-[#2E5243] hover:bg-[#E4F0E9] disabled:opacity-50"
                  >
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyDownload === `png1:${selectedInvitation.id}`
                        ? 'Rendering...'
                        : 'Download Page 1 (PNG)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyDownload === `png2:${selectedInvitation.id}`}
                    onClick={() => handleDownloadAction('png2', selectedInvitation)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ECD6C8] bg-[#FBF1EA] px-4 py-2.5 text-sm font-semibold text-[#7D4A31] hover:bg-[#F6E6DC] disabled:opacity-50"
                  >
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyDownload === `png2:${selectedInvitation.id}`
                        ? 'Rendering...'
                        : 'Download Page 2 (PNG)'}
                    </span>
                  </button>

                  <Link
                    to="/scanner"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] px-4 py-2.5 text-sm font-semibold text-[#5E4E7B] hover:bg-[#EAE1F5]"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Open Gate Scanner</span>
                  </Link>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(selectedInvitation.checkinUrl);
                        setCopiedPassLink(true);
                        window.setTimeout(() => setCopiedPassLink(false), 2000);
                      } catch {
                        // ignore clipboard failures in restricted environments
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#DECFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
                  >
                    {copiedPassLink ? (
                      <Check className="h-4 w-4 text-[#2E6B4E]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{copiedPassLink ? 'Copied Pass Code' : 'Copy Encrypted QR'}</span>
                  </button>
                </div>

                {/* Exact Encoded QR Target Inspection */}
                <div className="mt-3 rounded-xl border border-[#E7D9CB] bg-[#FAF4EC]/75 px-3.5 py-2.5 text-xs text-[#4C5E55]">
                  <span className="font-semibold text-[#22322B]">Encrypted Zephyr QR Payload: </span>
                  <span
                    data-testid="selected-qr-pass-url"
                    className="font-mono-tabular break-all text-[#3D6B57]"
                  >
                    {selectedInvitation.checkinUrl}
                  </span>
                </div>

                {/* Printable 2-Page Pastel Invitation Artwork Preview */}
                <div className="mt-6 rounded-2xl bg-[#F4EAE0] p-4 sm:p-6">
                  <ZephyrInvitationCard
                    invitation={selectedInvitation}
                    config={eventConfig}
                  />
                </div>
              </div>
            ) : (
              <div className="py-24 text-center text-sm text-[#5E6F66]">
                Type guest names or emails on the left and click Go to generate and send your two-page invitations.
              </div>
            )}
          </div>
        </div>

        {/* Generated Invitations List + Simple Clear All Invitations */}
        <section className="mt-10 rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE3D6] px-6 py-4">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#22322B]">
                Generated Invitations ({filteredInvitations.length}
                {hasActiveFilters ? ` of ${invitations.length}` : ''})
              </h2>
              <p className="text-xs text-[#55685F]">
                Download invitations, send via Gmail, or clear all invitations in one click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {invitations.length > 0 && !confirmClearAll && (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear All Invitations</span>
                </button>
              )}

              {confirmClearAll && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5">
                  <span className="text-xs font-semibold text-rose-900">
                    Clear all {invitations.length} invitations?
                  </span>
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={handleClearAllInvitations}
                    className="rounded-lg bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {clearingAll ? 'Clearing...' : 'Yes, Clear All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Search & Filter Bar */}
          <div
            aria-label="Search and filter invitations"
            className="flex flex-wrap items-center gap-3 border-b border-[#EFE3D6] bg-[#FAF4EC]/55 px-6 py-3"
          >
            <div className="relative min-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8C7B6B]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search invitations by guest name or unique ID"
                data-testid="invitations-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by guest name, Unique ID, or email..."
                className="w-full rounded-xl border border-[#DECFC0] bg-white py-2 pr-8 pl-9 text-sm text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search text"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-[#8C7B6B] hover:text-[#22322B]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by status"
                data-testid="invitations-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as InvitationStatusFilter)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#364940] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="REVOKED">Revoked Only</option>
              </select>

              <select
                aria-label="Filter by guest type"
                data-testid="invitations-type-filter"
                value={recipientFilter}
                onChange={(e) => setRecipientFilter(e.target.value as InvitationRecipientFilter)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#364940] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="ALL">All Guest Types</option>
                <option value="parent">Parents</option>
                <option value="teacher">Teachers</option>
                <option value="general">Open Guest</option>
              </select>

              <select
                aria-label="Filter by email delivery"
                data-testid="invitations-email-filter"
                value={emailFilter}
                onChange={(e) => setEmailFilter(e.target.value as InvitationEmailFilter)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#364940] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="ALL">All Email Status</option>
                <option value="EMAILED">Emailed</option>
                <option value="NOT_EMAILED">Not Emailed Yet</option>
                <option value="NO_EMAIL">No Email Address</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setRecipientFilter('ALL');
                    setEmailFilter('ALL');
                  }}
                  className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#9C5C38] hover:bg-[#FAF4EC]"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {clearNotice && (
            <div className="border-b border-[#DCE8E0] bg-[#EFF7F2] px-6 py-2.5 text-xs font-semibold text-[#2E5243]">
              {clearNotice}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EFE3D6] bg-[#FAF4EC] text-xs font-semibold tracking-wider text-[#5A6D64] uppercase">
                  <th className="px-4 py-3">S.No</th>
                  <th className="px-4 py-3">Recipient / Email</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Unique ID</th>
                  <th className="px-4 py-3">Pass QR</th>
                  <th className="px-4 py-3">Download &amp; Email</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E9DF]">
                {filteredInvitations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#5E6F66]">
                      {invitations.length === 0
                        ? 'No invitations created yet. Type names on the left and click Go to generate your invitations.'
                        : 'No invitations match your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredInvitations.slice(0, 300).map((inv, idx) => {
                    const displayName = [inv.firstName, inv.lastName]
                      .filter(Boolean)
                      .join(' ')
                      .replace(/^Guest$/i, '')
                      .trim();
                    const headingText = formatRecipientPassHeading(
                      inv.recipientType,
                      displayName
                    );
                    const canEmail =
                      inv.status === 'ACTIVE' && isValidEmailAddress(inv.guestEmail || '');

                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors hover:bg-[#FAF4EC]/75 ${
                          selectedInvitation?.id === inv.id ? 'bg-[#EFF7F2]/80' : ''
                        }`}
                      >
                        <td className="font-mono-tabular px-4 py-3 text-xs text-[#6B7C73]">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#22322B]">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedId(inv.id)}
                              className="text-left hover:text-[#3D6B57] hover:underline"
                            >
                              {headingText}
                            </button>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                inv.recipientType === 'teacher'
                                  ? 'bg-[#EFEAF6] text-[#5E4E7B]'
                                  : inv.recipientType === 'general'
                                  ? 'bg-[#FAF1DA] text-[#7F6128]'
                                  : 'bg-[#EBF4EE] text-[#2E5243]'
                              }`}
                            >
                              {inv.recipientType === 'teacher'
                                ? 'Teacher'
                                : inv.recipientType === 'general'
                                ? 'Open'
                                : 'Parents'}
                            </span>
                          </div>
                          {inv.guestEmail && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-[#5A6D64]">
                              <span>{inv.guestEmail}</span>
                              {inv.emailedAt && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#EBF4EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#2E5243]">
                                  <Check className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>Emailed</span>
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#55685F]">
                          <div className="font-medium text-[#22322B]">
                            {inv.eventDate || eventConfig.eventDate}
                          </div>
                          <div className="text-[11px] text-[#6B7C73]">
                            {inv.eventTime || eventConfig.eventTime}
                          </div>
                        </td>
                        <td className="font-mono-tabular px-4 py-3 text-xs text-[#3B5247]">
                          <button
                            type="button"
                            onClick={() => setSelectedId(inv.id)}
                            className="text-left hover:underline"
                          >
                            {inv.uniqueCode}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {qrThumbs[inv.id] ? (
                            <img
                              src={qrThumbs[inv.id]}
                              alt={`Pass QR for ${inv.uniqueCode}`}
                              className="h-11 w-11 rounded-lg border border-[#DECFC0] bg-white p-0.5"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg border border-[#DECFC0] bg-[#FAF4EC]" />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadAction('pdf', inv)}
                              aria-label={`Download 2-page PDF for ${headingText}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D4E2D9] bg-[#EFF7F2] px-2.5 py-1 text-xs font-semibold text-[#2E5243] hover:bg-[#E4F0E9]"
                            >
                              <Download className="h-3 w-3" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadAction('png1', inv)}
                              aria-label={`Download Page 1 PNG for ${headingText}`}
                              className="rounded-lg border border-[#DECFC0] bg-white px-2 py-1 text-xs font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
                            >
                              P1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadAction('png2', inv)}
                              aria-label={`Download Page 2 PNG for ${headingText}`}
                              className="rounded-lg border border-[#DECFC0] bg-white px-2 py-1 text-xs font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
                            >
                              P2
                            </button>
                            {canEmail && (
                              <button
                                type="button"
                                disabled={sendingEmails}
                                onClick={() => handleSendOrOpenModal([inv])}
                                aria-label={`Send invitation email to ${inv.guestEmail}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#BBD4C4] bg-[#EBF4EE] px-2 py-1 text-xs font-semibold text-[#244335] hover:bg-[#DCECE1] disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" aria-hidden="true" />
                                <span>{inv.emailedAt ? 'Resend' : 'Send'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                inv.status === 'ACTIVE' ? 'text-[#2E6B4E]' : 'text-rose-700'
                              }`}
                            >
                              {inv.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(inv)}
                              className="text-xs font-medium text-[#5A6D64] underline hover:text-[#22322B]"
                            >
                              {inv.status === 'ACTIVE' ? 'Revoke' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInvitation(inv)}
                              aria-label={`Delete invitation ${inv.uniqueCode}`}
                              className="text-[#998878] hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {filteredInvitations.length > 300 && (
              <div className="border-t border-[#EFE3D6] bg-[#FAF4EC] px-6 py-3 text-xs text-[#5A6D64]">
                Showing the first 300 of {filteredInvitations.length} matching invitations in the preview table. Search above to locate a specific guest, or click{' '}
                <strong>Send via Gmail</strong> / <strong>Download All (ZIP)</strong> to process all{' '}
                {filteredInvitations.length} invitations.
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Explicit User Confirmation Modal Before Sending Any Gmail Messages */}
      {emailModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#D8B88C] bg-[#FFFDF9] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-[0.16em] text-[#9C5C38] uppercase">
                  Confirm Gmail Delivery
                </p>
                <h2
                  id="gmail-confirm-title"
                  className="font-serif-display mt-1 text-2xl font-bold text-[#22322B]"
                >
                  {emailModal.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                onClick={() => setEmailModal(null)}
                className="rounded-lg p-1 text-[#6B7C73] hover:bg-[#FAF4EC] hover:text-[#22322B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-[#EFE3D6] bg-[#FAF4EC] p-4 text-sm text-[#364940]">
              <div>
                <strong>Sender:</strong> {senderDisplayName.trim() || DEFAULT_SENDER_NAME} &lt;{session.gmailAccountEmail || session.email}&gt;
              </div>
              <div>
                <strong>Recipients:</strong> {emailModal.targets.length} personalized invitation
                {emailModal.targets.length === 1 ? '' : 's'}
              </div>
              <div>
                <strong>Invitation Content:</strong> Exact 2-page Zephyr 2026 invitation card &amp; QR pass (inline images only, no website links)
              </div>
              <div className="border-t border-[#E4D4C3] pt-2 text-xs text-[#55685F]">
                <span className="font-semibold">Preview recipients:</span>{' '}
                {emailModal.targets
                  .slice(0, 4)
                  .map((t) => t.guestEmail)
                  .join(', ')}
                {emailModal.targets.length > 4
                  ? ` and ${emailModal.targets.length - 4} more...`
                  : ''}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="gmail-sender-name"
                  className="block text-xs font-semibold text-[#364940]"
                >
                  Sender Display Name
                </label>
                <input
                  id="gmail-sender-name"
                  type="text"
                  value={senderDisplayName}
                  onChange={(e) => setSenderDisplayName(e.target.value)}
                  placeholder="Vedaansh Beria"
                  className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-sm text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="gmail-reply-to"
                  className="block text-xs font-semibold text-[#364940]"
                >
                  Reply-To Email (Optional)
                </label>
                <input
                  id="gmail-reply-to"
                  type="email"
                  value={senderReplyTo}
                  onChange={(e) => setSenderReplyTo(e.target.value)}
                  placeholder={`e.g. ${session.email || 'vedaanshberia@gmail.com'}`}
                  className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-sm text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                />
              </div>
            </div>

            {!session.hasGmailAccess && (
              <div className="mt-4 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] p-3.5 text-xs text-[#453661]">
                Google will ask you once to authorize Gmail sending (<code>gmail.send</code>) for{' '}
                <strong>{session.email}</strong> before dispatching these invitations.
              </div>
            )}

            {emailModalError && (
              <div
                role="alert"
                className="mt-4 space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800"
              >
                <p>{emailModalError}</p>
                {emailModal.targets.length === 1 && (
                  <p>
                    Or send directly in your Gmail tab:{' '}
                    <a
                      href={buildGmailComposeUrl({
                        invitation: emailModal.targets[0],
                        eventConfig,
                        senderName: senderDisplayName.trim() || DEFAULT_SENDER_NAME,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#2E5243] underline"
                    >
                      Open in Gmail Compose
                    </a>
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {emailModal.targets.length === 1 ? (
                <a
                  href={buildGmailComposeUrl({
                    invitation: emailModal.targets[0],
                    eventConfig,
                    senderName: senderDisplayName.trim() || DEFAULT_SENDER_NAME,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] px-3.5 py-2.5 text-xs font-semibold text-[#453661] hover:bg-[#EAE1F5]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Gmail Tab</span>
                </a>
              ) : (
                <span />
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={emailModalAuthorizing}
                  onClick={() => {
                    setEmailModalError('');
                    setEmailModal(null);
                  }}
                  className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#3B5247] hover:bg-[#FAF4EC] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={emailModalAuthorizing}
                  onClick={handleConfirmAndSendEmails}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#315847] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {emailModalAuthorizing
                      ? 'Connecting Gmail...'
                      : session.hasGmailAccess
                      ? `Confirm & Send (${emailModal.targets.length})`
                      : `Connect Gmail & Send (${emailModal.targets.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
