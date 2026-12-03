import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Mail,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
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
  composeInvitationOnlyContent,
  controlServerEmailQueueJob,
  createServerEmailQueueJob,
  DEFAULT_SENDER_NAME,
  EmailQueueJobClientSnapshot,
  EmailQueueRatePreset,
  enqueueServerEmailQueueItems,
  fetchServerEmailQueueStatus,
  finalizeServerEmailQueueJob,
  refreshServerEmailQueueToken,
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
  updateInvitationDetails,
  updateInvitationStatus,
  updateOwnerCheckinBaseUrl,
  updateOwnerDateColorSlots,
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
  analyzeEventDateInput,
  buildInvitationCodeForRecipient,
  createInvitationSendTask,
  CsvClassSectionSummary,
  CsvGuestRow,
  CsvImportValidationReport,
  DateColorSlotSchedule,
  DEFAULT_DATE_COLOR_SLOTS,
  DEFAULT_EVENT_CONFIG,
  encodeEncryptedPassQr,
  EventConfigData,
  filterCsvGuestRowsByClassAndSection,
  filterInvitationsList,
  formatIsoDateWithWeekday,
  formatRecipientPassHeading,
  formatSelectedClassFilterLabel,
  generateRandomSuffix,
  INVITATION_CARD_COLOR_OPTIONS,
  InvitationCardColor,
  InvitationEmailFilter,
  InvitationRecipientFilter,
  InvitationSendTask,
  InvitationStatusFilter,
  InvitationTaskSource,
  isCompleteCsvGuestRow,
  isValidEmailAddress,
  mergeDateColorSlots,
  normalizeCardColor,
  normalizeCheckinUrlForBrowser,
  normalizeInvitationClass,
  parseBulkNameLines,
  parseCsvGuestRows,
  RecipientType,
  resolveScopedTaskInvitations,
  resolveTimeSlotForDateAndColor,
  summarizeCsvClassesAndSections,
  validateCsvGuestImport,
} from '../lib/zephyrLogic';

type InvitationItem = InvitationRecord;

const TABLE_PAGE_SIZE = 50;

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
  scopeDescription?: string;
}

interface CsvImportModalState {
  fileName: string;
  rows: CsvGuestRow[];
  errorCount: number;
  summary: CsvClassSectionSummary;
  validation: CsvImportValidationReport;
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

  // Shared Date, Timing, Classes & Card Color used for invitations generated in this workspace
  const [inviteDate, setInviteDate] = useState(DEFAULT_EVENT_CONFIG.eventDate);
  const [inviteTime, setInviteTime] = useState(DEFAULT_EVENT_CONFIG.eventTime);
  const [inviteClasses, setInviteClasses] = useState(DEFAULT_EVENT_CONFIG.selectedClasses || '');
  const [inviteColor, setInviteColor] = useState<InvitationCardColor>(
    normalizeCardColor(DEFAULT_EVENT_CONFIG.defaultCardColor)
  );
  const [dateColorSlots, setDateColorSlots] = useState<DateColorSlotSchedule>(() =>
    mergeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS)
  );
  const [showSlotSchedule, setShowSlotSchedule] = useState(false);
  const [newSlotDate, setNewSlotDate] = useState('');
  const [savingSlotSchedule, setSavingSlotSchedule] = useState(false);
  const [slotScheduleNotice, setSlotScheduleNotice] = useState('');

  // Who is this invitation for? ('parent' | 'teacher' | 'general')
  const [recipientType, setRecipientType] = useState<RecipientType>('parent');

  // Entry mode: 'bulk' (type names/emails line by line and click Go) or 'single'
  const [entryMode, setEntryMode] = useState<'bulk' | 'single'>('bulk');

  // Single invitation state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [singleStudentClass, setSingleStudentClass] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [duplicatePrompt, setDuplicatePrompt] = useState(false);
  const firstNameInputRef = useRef<HTMLInputElement>(null);

  // Bulk typed names & emails ("Type & Go") + CSV Import Modal state
  const [bulkNamesText, setBulkNamesText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkCreateProgress, setBulkCreateProgress] = useState<{
    committed: number;
    total: number;
  } | null>(null);
  const [bulkResultMsg, setBulkResultMsg] = useState('');
  const [csvModal, setCsvModal] = useState<CsvImportModalState | null>(null);
  const [csvSelectedClass, setCsvSelectedClass] = useState('');
  const [csvSelectedSections, setCsvSelectedSections] = useState<string[]>([]);
  const [csvAllSectionsSelected, setCsvAllSectionsSelected] = useState(false);
  const [csvOnlyCompleteRows, setCsvOnlyCompleteRows] = useState(false);
  const bulkTextareaRef = useRef<HTMLTextAreaElement>(null);

  // QR link target: always links to Gate Entry Form
  const [customCheckinBaseUrl, setCustomCheckinBaseUrl] = useState('');
  const [gateUrlInput, setGateUrlInput] = useState('');
  const [editingGateUrl, setEditingGateUrl] = useState(false);
  const [savingGateUrl, setSavingGateUrl] = useState(false);

  // Active preview & direct date/class/color edit
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyDownload, setBusyDownload] = useState<string | null>(null);
  const [editingSelectedDate, setEditingSelectedDate] = useState(false);
  const [selectedEditDate, setSelectedEditDate] = useState('');
  const [selectedEditTime, setSelectedEditTime] = useState('');
  const [selectedEditClass, setSelectedEditClass] = useState('');
  const [selectedEditColor, setSelectedEditColor] = useState<InvitationCardColor>('green');
  const [savingSelectedDate, setSavingSelectedDate] = useState(false);

  // ZIP, Clear All, Pagination & Search/Filter
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [clearNotice, setClearNotice] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvitationStatusFilter>('ALL');
  const [recipientFilter, setRecipientFilter] = useState<InvitationRecipientFilter>('ALL');
  const [emailFilter, setEmailFilter] = useState<InvitationEmailFilter>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedPassLink, setCopiedPassLink] = useState(false);

  // Gmail Send Confirmation Modal & Background Batch Queue State
  const [emailModal, setEmailModal] = useState<EmailModalState | null>(null);
  const [senderDisplayName, setSenderDisplayName] = useState(() =>
    (session.fullName || session.email || DEFAULT_SENDER_NAME).trim()
  );
  const [senderReplyTo, setSenderReplyTo] = useState('');
  const [emailModalError, setEmailModalError] = useState('');
  const [emailModalAuthorizing, setEmailModalAuthorizing] = useState(false);
  const [sendingEmails, setSendingEmails] = useState(false);
  const [queueRatePreset, setQueueRatePreset] = useState<EmailQueueRatePreset>('balanced');
  const [queueSnapshot, setQueueSnapshot] = useState<EmailQueueJobClientSnapshot | null>(null);
  const [pendingResumeJobId, setPendingResumeJobId] = useState<string | null>(null);
  const [emailProgress, setEmailProgress] = useState<{
    done: number;
    total: number;
    sent: number;
    failed: number;
    currentRecipient: string;
    lastError: string;
  } | null>(null);
  const [emailBannerNotice, setEmailBannerNotice] = useState('');
  const [activeSendTask, setActiveSendTask] = useState<InvitationSendTask | null>(null);
  const senderOwnerRef = useRef(session.account.ownerId);
  const queueCancelledRef = useRef(false);
  const queuePollingAbortRef = useRef(false);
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
        const mergedDemoSlots = mergeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS);
        const demoConfig: EventConfigData = {
          ...DEFAULT_EVENT_CONFIG,
          selectedClasses: 'Class 8A',
          defaultCardColor: 'green',
          dateColorSlots: mergedDemoSlots,
        };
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
          studentClass: 'Class 8A',
          cardColor: 'green',
          eventDate: demoConfig.eventDate,
          eventTime: demoConfig.eventTime,
          eventVenue: '',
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
        setDateColorSlots(mergedDemoSlots);
        setInviteDate(demoConfig.eventDate);
        setInviteTime(demoConfig.eventTime);
        setInviteClasses(demoConfig.selectedClasses || '');
        setInviteColor(normalizeCardColor(demoConfig.defaultCardColor));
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
      const mergedSlots = mergeDateColorSlots(cfg.dateColorSlots);
      const nextColor = normalizeCardColor(cfg.defaultCardColor);
      const nextDate = cfg.eventDate || DEFAULT_EVENT_CONFIG.eventDate;
      const autoSlot = resolveTimeSlotForDateAndColor(nextDate, nextColor, mergedSlots);
      setInvitations(list);
      setEventConfig({ ...cfg, dateColorSlots: mergedSlots });
      setDateColorSlots(mergedSlots);
      setInviteDate(nextDate);
      setInviteTime(autoSlot || cfg.eventTime || DEFAULT_EVENT_CONFIG.eventTime);
      setInviteClasses(cfg.selectedClasses || '');
      setInviteColor(nextColor);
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

  // Keep sender display name synced with whichever Google account is currently signed in
  useEffect(() => {
    const resolvedName = (session.fullName || session.email || DEFAULT_SENDER_NAME).trim();
    if (senderOwnerRef.current !== session.account.ownerId) {
      senderOwnerRef.current = session.account.ownerId;
      setSenderDisplayName(resolvedName);
      setSenderReplyTo('');
    } else if (!senderDisplayName.trim() || senderDisplayName === DEFAULT_SENDER_NAME) {
      setSenderDisplayName(resolvedName);
    }
  }, [session.account.ownerId, session.fullName, session.email, senderDisplayName]);

  useEffect(() => {
    return () => {
      queuePollingAbortRef.current = true;
    };
  }, []);

  // Pre-warm fonts & pastel card base canvas once workspace loads so Gmail sends start immediately
  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => {
      warmInvitationRendererCache(0.72, inviteColor).catch(() => {});
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loading, inviteColor]);

  // Pre-render the first few target invitation cards while the confirmation dialog is open
  useEffect(() => {
    if (!emailModal || emailModal.targets.length === 0) return;
    let cancelled = false;
    const nextCache = new Map<string, Promise<{ page1Base64: string; page2Base64: string }>>();
    const warmTargets = emailModal.targets.slice(0, 4);

    for (const inv of warmTargets) {
      const key = `${inv.id}::${inv.checkinUrl}::${inv.eventDate || ''}::${inv.eventTime || ''}::${inv.studentClass || ''}::${inv.cardColor || ''}::${eventConfig.eventDate}::${eventConfig.eventTime}::${eventConfig.selectedClasses || ''}::${eventConfig.defaultCardColor || ''}`;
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

  const totalPages = Math.max(1, Math.ceil(filteredInvitations.length / TABLE_PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedInvitations = useMemo(() => {
    const start = (safeCurrentPage - 1) * TABLE_PAGE_SIZE;
    return filteredInvitations.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredInvitations, safeCurrentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, recipientFilter, emailFilter]);

  // Generate QR thumbnails asynchronously only for currently paginated table rows
  useEffect(() => {
    let active = true;
    const missing = paginatedInvitations.filter((inv) => !qrThumbs[inv.id]);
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
  }, [paginatedInvitations, qrThumbs]);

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

  const scopedTaskSummary = useMemo(
    () => resolveScopedTaskInvitations(invitations, activeSendTask),
    [invitations, activeSendTask]
  );

  const headerSendTargets = useMemo(() => {
    if (scopedTaskSummary.unsentEmailable.length > 0) {
      return scopedTaskSummary.unsentEmailable;
    }
    if (unsentEmailableInvitations.length > 0) {
      return unsentEmailableInvitations;
    }
    return activeEmailableInvitations;
  }, [
    scopedTaskSummary.unsentEmailable,
    unsentEmailableInvitations,
    activeEmailableInvitations,
  ]);

  const activeAutoTimeSlot = useMemo(
    () => resolveTimeSlotForDateAndColor(inviteDate, inviteColor, dateColorSlots),
    [inviteDate, inviteColor, dateColorSlots]
  );

  const handleInviteColorChange = (nextColor: InvitationCardColor) => {
    setInviteColor(nextColor);
    const autoSlot = resolveTimeSlotForDateAndColor(inviteDate, nextColor, dateColorSlots);
    if (autoSlot) {
      setInviteTime(autoSlot);
    }
  };

  const handleInviteDateChange = (nextDate: string) => {
    setInviteDate(nextDate);
    const autoSlot = resolveTimeSlotForDateAndColor(nextDate, inviteColor, dateColorSlots);
    if (autoSlot) {
      setInviteTime(autoSlot);
    }
  };

  const handleUpdateSlotTimeValue = (
    isoDate: string,
    color: InvitationCardColor,
    value: string
  ) => {
    setDateColorSlots((prev) => ({
      ...prev,
      [isoDate]: {
        ...(prev[isoDate] || {}),
        [color]: value,
      },
    }));
  };

  const handleAddSlotDate = () => {
    const parsed = analyzeEventDateInput(newSlotDate);
    if (!parsed) return;
    setDateColorSlots((prev) => ({
      ...prev,
      [parsed.isoDate]: prev[parsed.isoDate] || {
        green: inviteTime || DEFAULT_EVENT_CONFIG.eventTime,
        red: inviteTime || DEFAULT_EVENT_CONFIG.eventTime,
        blue: inviteTime || DEFAULT_EVENT_CONFIG.eventTime,
      },
    }));
    setNewSlotDate('');
    setSlotScheduleNotice(`Added slot row for ${parsed.formattedDate}.`);
  };

  const handleRemoveSlotDate = (isoDate: string) => {
    setDateColorSlots((prev) => {
      const next = { ...prev };
      delete next[isoDate];
      return next;
    });
  };

  const handleSaveSlotSchedule = async () => {
    setSavingSlotSchedule(true);
    setSlotScheduleNotice('');
    setErrorMsg('');
    try {
      const normalized = mergeDateColorSlots(dateColorSlots);
      if (session.account.ownerId !== 'demo_organizer_zephyr') {
        await updateOwnerDateColorSlots(session.account.ownerId, normalized);
      }
      setDateColorSlots(normalized);
      setEventConfig((prev) => ({ ...prev, dateColorSlots: normalized }));
      const autoSlot = resolveTimeSlotForDateAndColor(inviteDate, inviteColor, normalized);
      if (autoSlot) {
        setInviteTime(autoSlot);
      }
      setSlotScheduleNotice('Saved automatic date & color timing rules.');
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not save date & color slot schedule.'));
    } finally {
      setSavingSlotSchedule(false);
    }
  };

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
      const resolvedDate = inviteDate.trim() || eventConfig.eventDate;
      const resolvedTime = inviteTime.trim() || eventConfig.eventTime;
      const resolvedDefaultClasses = normalizeInvitationClass(inviteClasses);
      const resolvedStudentClass = normalizeInvitationClass(
        singleStudentClass.trim() ? singleStudentClass : resolvedDefaultClasses
      );
      const resolvedColor = normalizeCardColor(inviteColor);

      let created: InvitationItem;
      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const cleanFirst = f || 'Guest';
        if (!allowDuplicateName && recipientType !== 'general') {
          const dup = invitations.find(
            (inv) =>
              inv.status === 'ACTIVE' &&
              inv.firstName.toLowerCase() === cleanFirst.toLowerCase() &&
              inv.lastName.toLowerCase() === l.toLowerCase() &&
              inv.eventDate.toLowerCase() === resolvedDate.toLowerCase()
          );
          if (dup) {
            setFormError(
              `An active invitation already exists for ${cleanFirst} ${l} on ${resolvedDate} (${dup.uniqueCode}).`
            );
            setDuplicatePrompt(true);
            return;
          }
        }
        const uniqueCode = buildInvitationCodeForRecipient(recipientType, cleanFirst, l);
        const passToken = `DEMO_${generateRandomSuffix(12)}`;
        created = {
          id: `demo-inv-${Date.now()}-${generateRandomSuffix(4)}`,
          passId: `${uniqueCode}__${passToken}`,
          passToken,
          uniqueCode,
          firstName: cleanFirst,
          lastName: l,
          guestEmail: em,
          recipientType,
          qrMode: 'checkin',
          studentClass: resolvedStudentClass,
          cardColor: resolvedColor,
          eventDate: resolvedDate,
          eventTime: resolvedTime,
          eventVenue: '',
          maximumPeople: 2,
          admittedCount: 0,
          status: 'ACTIVE',
          emailedAt: null,
          createdAt: new Date().toISOString(),
          checkinUrl: encodeEncryptedPassQr(uniqueCode, passToken),
          statusLabel: 'Unused',
        };
      } else {
        const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        const result = await createSingleInvitation({
          uid: session.account.ownerId,
          firstName: f || 'Guest',
          lastName: l,
          guestEmail: em,
          recipientType,
          qrMode: 'checkin',
          studentClass: resolvedStudentClass,
          defaultClasses: resolvedDefaultClasses,
          cardColor: resolvedColor,
          eventDate: resolvedDate,
          eventTime: resolvedTime,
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
        created = applyCheckinOrigin(result.invitation);
      }

      const createdFullName = [created.firstName, created.lastName]
        .filter(Boolean)
        .join(' ')
        .replace(/^Guest$/i, '')
        .trim();
      const singleTask = createInvitationSendTask(
        'single',
        formatRecipientPassHeading(recipientType, createdFullName),
        [created]
      );
      setActiveSendTask(singleTask);

      setEventConfig((prev) => ({
        ...prev,
        eventDate: resolvedDate,
        eventTime: resolvedTime,
        selectedClasses: resolvedDefaultClasses,
        defaultCardColor: resolvedColor,
      }));
      setInvitations((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setFirstName('');
      setLastName('');
      setGuestEmail('');
      setSingleStudentClass('');

      if (openGmailAfter && created.guestEmail) {
        await handleSendOrOpenModal(
          [created],
          `Single invitation only: ${formatRecipientPassHeading(recipientType, createdFullName)}`
        );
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

  const generateInvitationsFromGuests = async (
    guests: CsvGuestRow[],
    options?: {
      openGmailAfter?: boolean;
      overrideClasses?: string;
      overrideColor?: InvitationCardColor;
      clearBulkText?: boolean;
      taskSource?: InvitationTaskSource;
      taskLabel?: string;
    }
  ): Promise<boolean> => {
    if (guests.length === 0) {
      setBulkResultMsg(
        recipientType === 'general'
          ? 'Type email addresses or "Nobody\'s name" lines and click Go.'
          : 'Type at least one name (or Name, Email per line) and click Go.'
      );
      return false;
    }

    setBulkGenerating(true);
    setBulkResultMsg('');
    setClearNotice('');
    setErrorMsg('');

    try {
      const resolvedDate = inviteDate.trim() || eventConfig.eventDate;
      const resolvedTime = inviteTime.trim() || eventConfig.eventTime;
      const resolvedDefaultClasses = normalizeInvitationClass(
        options?.overrideClasses !== undefined ? options.overrideClasses : inviteClasses
      );
      const resolvedColor = normalizeCardColor(
        options?.overrideColor !== undefined ? options.overrideColor : inviteColor
      );

      if (options?.overrideClasses !== undefined) {
        setInviteClasses(resolvedDefaultClasses);
      }
      if (options?.overrideColor !== undefined) {
        setInviteColor(resolvedColor);
      }

      let newlyCreated: InvitationItem[] = [];
      let skippedCount = 0;

      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const seen = new Set(
          invitations
            .filter((r) => r.status === 'ACTIVE')
            .map(
              (r) =>
                `${r.firstName.toLowerCase()}::${r.lastName.toLowerCase()}::${r.eventDate.toLowerCase()}::${(
                  r.guestEmail || ''
                ).toLowerCase()}`
            )
        );
        const nowIso = new Date().toISOString();
        for (const g of guests) {
          const fn = (g.firstName || '').trim() || (recipientType === 'general' ? 'Guest' : '');
          const ln = (g.lastName || '').trim();
          const em = (g.email || '').trim().toLowerCase();
          const dupKey = `${fn.toLowerCase()}::${ln.toLowerCase()}::${resolvedDate.toLowerCase()}::${em}`;
          const isAnonNoEmail =
            recipientType === 'general' && fn.toLowerCase() === 'guest' && !em;
          if (skipDuplicates && !isAnonNoEmail && seen.has(dupKey)) {
            skippedCount++;
            continue;
          }
          seen.add(dupKey);
          const uniqueCode = buildInvitationCodeForRecipient(recipientType, fn, ln);
          const passToken = `DEMO_${generateRandomSuffix(12)}`;
          newlyCreated.push({
            id: `demo-inv-${Date.now()}-${generateRandomSuffix(5)}`,
            passId: `${uniqueCode}__${passToken}`,
            passToken,
            uniqueCode,
            firstName: fn,
            lastName: ln,
            guestEmail: em,
            recipientType,
            qrMode: 'checkin',
            studentClass: normalizeInvitationClass(g.studentClass || resolvedDefaultClasses),
            cardColor: resolvedColor,
            eventDate: resolvedDate,
            eventTime: resolvedTime,
            eventVenue: '',
            maximumPeople: 2,
            admittedCount: 0,
            status: 'ACTIVE',
            emailedAt: null,
            createdAt: nowIso,
            checkinUrl: encodeEncryptedPassQr(uniqueCode, passToken),
            statusLabel: 'Unused',
          });
        }
      } else {
        const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        setBulkCreateProgress({ committed: 0, total: guests.length });
        const result = await createBulkInvitations({
          uid: session.account.ownerId,
          guests,
          recipientType,
          qrMode: 'checkin',
          defaultClasses: resolvedDefaultClasses,
          cardColor: resolvedColor,
          eventDate: resolvedDate,
          eventTime: resolvedTime,
          skipDuplicates,
          eventConfig,
          existingInvitations: invitations,
          browserOrigin,
          customCheckinBaseUrl,
          onProgress: (committed, total) => {
            setBulkCreateProgress({ committed, total });
          },
        });
        newlyCreated = result.created.map((inv) => applyCheckinOrigin(inv));
        skippedCount = result.skippedCount;
      }

      setEventConfig((prev) => ({
        ...prev,
        eventDate: resolvedDate,
        eventTime: resolvedTime,
        selectedClasses: resolvedDefaultClasses,
        defaultCardColor: resolvedColor,
      }));
      const batchTaskSource: InvitationTaskSource = options?.taskSource || 'bulk';
      const batchTaskLabel =
        options?.taskLabel ||
        (resolvedDefaultClasses
          ? `${batchTaskSource === 'csv' ? 'CSV' : 'Bulk'} · ${resolvedDefaultClasses}`
          : newlyCreated.length === 1
          ? formatRecipientPassHeading(
              recipientType,
              [newlyCreated[0].firstName, newlyCreated[0].lastName]
                .filter(Boolean)
                .join(' ')
                .replace(/^Guest$/i, '')
                .trim()
            )
          : `Batch (${newlyCreated.length} invitations)`);
      const nextTask = createInvitationSendTask(batchTaskSource, batchTaskLabel, newlyCreated);
      if (nextTask) {
        setActiveSendTask(nextTask);
      }

      if (newlyCreated.length > 0) {
        setInvitations((prev) => [...newlyCreated, ...prev]);
        setSelectedId(newlyCreated[0].id);
        setCurrentPage(1);
      }
      setBulkResultMsg(
        `Generated ${newlyCreated.length} invitation${newlyCreated.length === 1 ? '' : 's'} together.${
          skippedCount > 0 ? ` Skipped ${skippedCount} duplicate/invalid entry.` : ''
        }`
      );
      if (options?.clearBulkText) {
        setBulkNamesText('');
      }

      if (options?.openGmailAfter) {
        const emailable = newlyCreated.filter(
          (inv) => inv.status === 'ACTIVE' && isValidEmailAddress(inv.guestEmail || '')
        );
        if (emailable.length > 0) {
          await handleSendOrOpenModal(emailable, `Task only: ${batchTaskLabel}`);
        } else {
          setErrorMsg('No matching guests with valid email addresses were generated for Gmail delivery.');
        }
        return true;
      }

      if (options?.taskSource !== 'csv' && options?.clearBulkText) {
        bulkTextareaRef.current?.focus({ preventScroll: true });
      }
      return true;
    } catch (err: unknown) {
      setBulkResultMsg(readableError(err, 'Could not generate bulk invitations.'));
      return false;
    } finally {
      setBulkGenerating(false);
      setBulkCreateProgress(null);
    }
  };

  const submitBulkList = async (openGmailAfter = false) => {
    await generateInvitationsFromGuests(parsedBulk.valid, {
      openGmailAfter,
      clearBulkText: true,
    });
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
    const fallbackParsed =
      parsedCsv.valid.length > 0 ? null : parseBulkNameLines(text, { recipientType });
    const effectiveParsed = fallbackParsed || parsedCsv;
    const rows = effectiveParsed.valid;
    const validation = validateCsvGuestImport(text, effectiveParsed);

    e.target.value = '';

    if (rows.length === 0 && validation.issues.length === 0) {
      setBulkResultMsg(`No valid guest rows found in ${file.name}.`);
      return;
    }

    const summary = summarizeCsvClassesAndSections(rows);
    let initialClass = '';
    let initialSections: string[] = [];
    let initialAllSections = false;

    if (summary.classes.length === 0 && summary.allSections.length === 0) {
      initialClass = 'ALL';
      initialAllSections = true;
    } else if (summary.classes.length === 1) {
      initialClass = summary.classes[0];
      const classSecs = summary.sectionsByClass[initialClass] || [];
      if (classSecs.length === 0) {
        initialAllSections = true;
      } else if (classSecs.length === 1) {
        initialSections = [classSecs[0]];
      }
    }

    setCsvSelectedClass(initialClass);
    setCsvSelectedSections(initialSections);
    setCsvAllSectionsSelected(initialAllSections);
    setCsvOnlyCompleteRows(false);
    setCsvModal({
      fileName: file.name,
      rows,
      errorCount: effectiveParsed.errors.length,
      summary,
      validation,
    });
  };

  const csvAvailableSections = useMemo(() => {
    if (!csvModal) return [];
    if (csvSelectedClass && csvSelectedClass !== 'ALL') {
      return csvModal.summary.sectionsByClass[csvSelectedClass] || [];
    }
    if (csvSelectedClass === 'ALL' || csvModal.summary.classes.length === 0) {
      return csvModal.summary.allSections;
    }
    return [];
  }, [csvModal, csvSelectedClass]);

  const csvSelectionReady = useMemo(() => {
    if (!csvModal) return false;
    if (csvModal.summary.classes.length > 0 && !csvSelectedClass) {
      return false;
    }
    if (
      csvAvailableSections.length > 0 &&
      !csvAllSectionsSelected &&
      csvSelectedSections.length === 0
    ) {
      return false;
    }
    return true;
  }, [csvModal, csvSelectedClass, csvAvailableSections.length, csvAllSectionsSelected, csvSelectedSections.length]);

  const csvScopedRows = useMemo(() => {
    if (!csvModal || !csvSelectionReady) return [];
    return filterCsvGuestRowsByClassAndSection(csvModal.rows, {
      selectedClass: csvSelectedClass === 'ALL' ? '' : csvSelectedClass,
      selectedSections: csvAllSectionsSelected ? [] : csvSelectedSections,
    });
  }, [csvModal, csvSelectionReady, csvSelectedClass, csvAllSectionsSelected, csvSelectedSections]);

  const csvScopedCompleteCount = useMemo(
    () => csvScopedRows.filter(isCompleteCsvGuestRow).length,
    [csvScopedRows]
  );

  const csvMatchedRows = useMemo(() => {
    if (!csvOnlyCompleteRows) return csvScopedRows;
    return csvScopedRows.filter(isCompleteCsvGuestRow);
  }, [csvScopedRows, csvOnlyCompleteRows]);

  const csvMatchedEmailsCount = useMemo(
    () => csvMatchedRows.filter((r) => isValidEmailAddress(r.email || '')).length,
    [csvMatchedRows]
  );

  const csvMatchedInstructions = useMemo(() => {
    const notes = new Set<string>();
    for (const r of csvMatchedRows) {
      if (r.instruction && r.instruction.trim()) {
        notes.add(r.instruction.trim());
      }
    }
    if (notes.size === 0 && csvModal && !csvSelectionReady) {
      for (const note of csvModal.summary.instructions) {
        notes.add(note);
      }
    }
    return Array.from(notes);
  }, [csvMatchedRows, csvModal, csvSelectionReady]);

  const handleSelectCsvClass = (cls: string) => {
    setCsvSelectedClass(cls);
    if (!csvModal) return;
    const secs =
      cls === 'ALL'
        ? csvModal.summary.allSections
        : csvModal.summary.sectionsByClass[cls] || [];
    if (secs.length === 0) {
      setCsvSelectedSections([]);
      setCsvAllSectionsSelected(true);
    } else if (secs.length === 1) {
      setCsvSelectedSections([secs[0]]);
      setCsvAllSectionsSelected(false);
    } else {
      setCsvSelectedSections([]);
      setCsvAllSectionsSelected(false);
    }
  };

  const handleToggleCsvSection = (sec: string) => {
    if (sec === 'ALL') {
      setCsvAllSectionsSelected(true);
      setCsvSelectedSections([]);
      return;
    }
    setCsvAllSectionsSelected(false);
    setCsvSelectedSections((prev) =>
      prev.includes(sec) ? prev.filter((item) => item !== sec) : [...prev, sec]
    );
  };

  const resolvedCsvClassLabel = useMemo(() => {
    if (!csvModal) return '';
    return formatSelectedClassFilterLabel(
      csvSelectedClass === 'ALL' ? '' : csvSelectedClass,
      csvAllSectionsSelected ? [] : csvSelectedSections
    );
  }, [csvModal, csvSelectedClass, csvAllSectionsSelected, csvSelectedSections]);

  const handleLoadCsvMatchedIntoList = () => {
    if (!csvModal || csvMatchedRows.length === 0) return;
    const importedLines = csvMatchedRows
      .map((r) => {
        const full = [r.firstName, r.lastName].filter(Boolean).join(' ');
        const base = r.email ? `${full}, ${r.email}` : full;
        return r.studentClass ? `${base} [Class: ${r.studentClass}]` : base;
      })
      .join('\n');
    setBulkNamesText((prev) => (prev.trim() ? `${prev.trim()}\n${importedLines}` : importedLines));
    if (resolvedCsvClassLabel) {
      setInviteClasses(resolvedCsvClassLabel);
    }
    setBulkResultMsg(
      `Loaded ${csvMatchedRows.length} student${csvMatchedRows.length === 1 ? '' : 's'}${
        resolvedCsvClassLabel ? ` for ${resolvedCsvClassLabel}` : ''
      } (${csvMatchedEmailsCount} with email) from ${csvModal.fileName}. Click Go to generate all.`
    );
    setCsvModal(null);
  };

  const handleConfirmCsvGenerate = async (openGmailAfter: boolean) => {
    if (!csvModal || csvMatchedRows.length === 0) return;
    const targetRows = csvMatchedRows;
    const targetClassLabel = resolvedCsvClassLabel || inviteClasses;
    const sourceFile = csvModal.fileName;
    setCsvModal(null);
    await generateInvitationsFromGuests(targetRows, {
      openGmailAfter,
      overrideClasses: targetClassLabel,
      overrideColor: inviteColor,
      taskSource: 'csv',
      taskLabel: targetClassLabel ? `CSV · ${targetClassLabel}` : `CSV · ${sourceFile}`,
    });
  };

  const handleGenerateAnother = () => {
    if (entryMode === 'bulk') {
      bulkTextareaRef.current?.focus();
    } else {
      setFirstName('');
      setLastName('');
      setGuestEmail('');
      setSingleStudentClass('');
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
      if (session.account.ownerId !== 'demo_organizer_zephyr') {
        await updateInvitationStatus(inv.id, inv.passId, nextStatus);
      }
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
      if (session.account.ownerId !== 'demo_organizer_zephyr') {
        await deleteInvitationPair(inv.id, inv.passId);
      }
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
      if (session.account.ownerId !== 'demo_organizer_zephyr') {
        await clearAllOwnerInvitations(session.account.ownerId);
      }
      setInvitations([]);
      setQrThumbs({});
      setSelectedId(null);
      setActiveSendTask(null);
      setConfirmClearAll(false);
      setClearNotice('All invitations cleared cleanly.');
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not clear invitations.'));
    } finally {
      setClearingAll(false);
    }
  };

  const handleChangeInvitationColor = async (
    inv: InvitationItem,
    nextColor: InvitationCardColor
  ) => {
    const normalized = normalizeCardColor(nextColor);
    const previousColor = inv.cardColor;
    const previousTime = inv.eventTime;
    const autoSlot = resolveTimeSlotForDateAndColor(
      inv.eventDate || inviteDate || eventConfig.eventDate,
      normalized,
      dateColorSlots
    );
    if (previousColor === normalized && (!autoSlot || previousTime === autoSlot)) return;

    setInvitations((prev) =>
      prev.map((row) =>
        row.id === inv.id
          ? {
              ...row,
              cardColor: normalized,
              ...(autoSlot ? { eventTime: autoSlot } : {}),
            }
          : row
      )
    );
    if (selectedId === inv.id && editingSelectedDate) {
      setSelectedEditColor(normalized);
      if (autoSlot) {
        setSelectedEditTime(autoSlot);
      }
    }

    if (session.account.ownerId === 'demo_organizer_zephyr') {
      return;
    }

    try {
      await updateInvitationDetails(inv.id, inv.passId, {
        cardColor: normalized,
        ...(autoSlot ? { eventTime: autoSlot } : {}),
      });
    } catch (err: unknown) {
      setInvitations((prev) =>
        prev.map((row) =>
          row.id === inv.id
            ? { ...row, cardColor: previousColor, eventTime: previousTime }
            : row
        )
      );
      setErrorMsg(readableError(err, 'Could not update invitation color.'));
    }
  };

  const handleOpenSelectedDateEdit = (inv: InvitationItem) => {
    setSelectedEditDate(inv.eventDate || inviteDate || eventConfig.eventDate);
    setSelectedEditTime(inv.eventTime || inviteTime || eventConfig.eventTime);
    setSelectedEditClass(inv.studentClass ?? eventConfig.selectedClasses ?? '');
    setSelectedEditColor(normalizeCardColor(inv.cardColor ?? eventConfig.defaultCardColor));
    setEditingSelectedDate(true);
  };

  const handleSelectedEditDateChange = (nextDate: string) => {
    setSelectedEditDate(nextDate);
    const autoSlot = resolveTimeSlotForDateAndColor(
      nextDate,
      selectedEditColor,
      dateColorSlots
    );
    if (autoSlot) {
      setSelectedEditTime(autoSlot);
    }
  };

  const handleSelectedEditColorChange = (nextColor: InvitationCardColor) => {
    setSelectedEditColor(nextColor);
    const autoSlot = resolveTimeSlotForDateAndColor(
      selectedEditDate,
      nextColor,
      dateColorSlots
    );
    if (autoSlot) {
      setSelectedEditTime(autoSlot);
    }
  };

  const handleSaveSelectedInvitationDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvitation || !selectedEditDate.trim()) return;
    setSavingSelectedDate(true);
    setErrorMsg('');
    try {
      const cleanDate = selectedEditDate.trim();
      const cleanTime = selectedEditTime.trim();
      const cleanClass = normalizeInvitationClass(selectedEditClass);
      const cleanColor = normalizeCardColor(selectedEditColor);
      if (session.account.ownerId !== 'demo_organizer_zephyr') {
        await updateInvitationDetails(selectedInvitation.id, selectedInvitation.passId, {
          eventDate: cleanDate,
          ...(cleanTime ? { eventTime: cleanTime } : {}),
          studentClass: cleanClass,
          cardColor: cleanColor,
        });
      }
      setInvitations((prev) =>
        prev.map((row) =>
          row.id === selectedInvitation.id
            ? {
                ...row,
                eventDate: cleanDate,
                ...(cleanTime ? { eventTime: cleanTime } : {}),
                studentClass: cleanClass,
                cardColor: cleanColor,
              }
            : row
        )
      );
      setEditingSelectedDate(false);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not update invitation details.'));
    } finally {
      setSavingSelectedDate(false);
    }
  };

  const persistEmailedIds = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const stamped = new Date().toISOString();
        setInvitations((prev) =>
          prev.map((row) => (idSet.has(row.id) ? { ...row, emailedAt: stamped } : row))
        );
        return;
      }
      try {
        const stamped = await markInvitationsEmailed(ids);
        setInvitations((prev) =>
          prev.map((row) => (idSet.has(row.id) ? { ...row, emailedAt: stamped } : row))
        );
      } catch {
        // non-fatal, individual deliveries succeeded
      }
    },
    [session.account.ownerId]
  );

  const pollEmailQueueUntilSettled = useCallback(
    async (jobId: string, senderEmailLabel: string, initialCursor = 0) => {
      let sentCursor = initialCursor;
      queuePollingAbortRef.current = false;

      while (!queuePollingAbortRef.current) {
        const snap = await fetchServerEmailQueueStatus(jobId, sentCursor);
        if (typeof snap.nextSentCursor === 'number') {
          sentCursor = snap.nextSentCursor;
        }
        if (snap.newSentIds && snap.newSentIds.length > 0) {
          await persistEmailedIds(snap.newSentIds);
        }

        setQueueSnapshot(snap);
        setEmailProgress({
          done: snap.processedCount,
          total: snap.totalExpected || snap.enqueuedCount || 1,
          sent: snap.sentCount,
          failed: snap.failedCount,
          currentRecipient: snap.currentRecipient || '',
          lastError: snap.lastError || '',
        });

        const isTerminalOrWaiting =
          snap.status === 'completed' ||
          snap.status === 'cancelled' ||
          snap.status === 'auth_required' ||
          snap.status === 'quota_paused';

        if (isTerminalOrWaiting) {
          if (snap.status === 'auth_required') {
            session.clearGmailAccessToken();
            setPendingResumeJobId(snap.jobId);
            setEmailBannerNotice(
              `Gmail authorization expired after sending ${snap.sentCount} email${
                snap.sentCount === 1 ? '' : 's'
              }. Reconnect Gmail to continue from batch ${snap.currentBatch || 1}.`
            );
          } else if (snap.status === 'quota_paused') {
            setPendingResumeJobId(snap.jobId);
            setEmailBannerNotice(
              `Gmail daily/account limit reached after ${snap.sentCount} sent. Remaining ${snap.pendingCount} invitation${
                snap.pendingCount === 1 ? '' : 's'
              } can be resumed later or switched to another Gmail account.`
            );
          } else if (snap.status === 'cancelled') {
            setPendingResumeJobId(null);
            setEmailBannerNotice(
              `Cancelled Gmail queue after sending ${snap.sentCount} email${
                snap.sentCount === 1 ? '' : 's'
              }.`
            );
          } else if (snap.status === 'completed') {
            setPendingResumeJobId(null);
            if (snap.failedCount === 0) {
              setEmailBannerNotice(
                `Delivered ${snap.sentCount} personalized invitation${
                  snap.sentCount === 1 ? '' : 's'
                } via Gmail from ${senderEmailLabel}.`
              );
            } else {
              setEmailBannerNotice(
                `Sent ${snap.sentCount} email${snap.sentCount === 1 ? '' : 's'}; ${
                  snap.failedCount
                } failed${snap.lastError ? ` (${snap.lastError})` : ''}.`
              );
            }
          }
          return snap;
        }

        await new Promise((r) => setTimeout(r, 800));
      }
      return null;
    },
    [persistEmailedIds, session]
  );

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

    const effectiveSenderEmail = (
      authorizedEmail ||
      session.gmailAccountEmail ||
      session.email ||
      ''
    ).trim();
    const effectiveSenderName =
      senderDisplayName.trim() ||
      session.fullName ||
      effectiveSenderEmail ||
      DEFAULT_SENDER_NAME;
    const effectiveReplyTo = senderReplyTo.trim() || undefined;

    setSendingEmails(true);
    setPendingResumeJobId(null);
    queueCancelledRef.current = false;
    queuePollingAbortRef.current = false;

    setEmailProgress({
      done: 0,
      total: targets.length,
      sent: 0,
      failed: 0,
      currentRecipient: targets[0]?.guestEmail || '',
      lastError: '',
    });

    try {
      const createdJob = await createServerEmailQueueJob({
        accessToken,
        senderEmail: effectiveSenderEmail,
        senderName: effectiveSenderName,
        replyTo: effectiveReplyTo,
        totalExpected: targets.length,
        ratePreset: queueRatePreset,
      });
      setQueueSnapshot(createdJob);

      const jobId = createdJob.jobId;
      let sentCursor = 0;
      const CHUNK_SIZE = 20;
      const preRenderedCache = preRenderedImagesRef.current;

      for (let start = 0; start < targets.length; start += CHUNK_SIZE) {
        if (queueCancelledRef.current || queuePollingAbortRef.current) break;

        // Backpressure when queueing 3,000+ rendered invitations so memory remains bounded
        let latestStatus = await fetchServerEmailQueueStatus(jobId, sentCursor);
        if (typeof latestStatus.nextSentCursor === 'number') {
          sentCursor = latestStatus.nextSentCursor;
        }
        if (latestStatus.newSentIds && latestStatus.newSentIds.length > 0) {
          await persistEmailedIds(latestStatus.newSentIds);
        }
        setQueueSnapshot(latestStatus);

        while (
          latestStatus.pendingCount >= 120 &&
          !queueCancelledRef.current &&
          !queuePollingAbortRef.current &&
          latestStatus.status !== 'cancelled' &&
          latestStatus.status !== 'auth_required' &&
          latestStatus.status !== 'quota_paused'
        ) {
          await new Promise((r) => setTimeout(r, 700));
          latestStatus = await fetchServerEmailQueueStatus(jobId, sentCursor);
          if (typeof latestStatus.nextSentCursor === 'number') {
            sentCursor = latestStatus.nextSentCursor;
          }
          if (latestStatus.newSentIds && latestStatus.newSentIds.length > 0) {
            await persistEmailedIds(latestStatus.newSentIds);
          }
          setQueueSnapshot(latestStatus);
          setEmailProgress({
            done: latestStatus.processedCount,
            total: targets.length,
            sent: latestStatus.sentCount,
            failed: latestStatus.failedCount,
            currentRecipient: latestStatus.currentRecipient || '',
            lastError: latestStatus.lastError || '',
          });
        }

        if (
          latestStatus.status === 'cancelled' ||
          latestStatus.status === 'auth_required' ||
          latestStatus.status === 'quota_paused'
        ) {
          break;
        }

        const chunkTargets = targets.slice(start, start + CHUNK_SIZE);
        const queuedItems: Array<{
          id: string;
          uniqueCode: string;
          to: string;
          subject: string;
          textBody: string;
          htmlBody: string;
          page1Base64: string;
          page2Base64: string;
        }> = [];

        for (let idx = 0; idx < chunkTargets.length; idx++) {
          if (queueCancelledRef.current) break;
          const inv = chunkTargets[idx];
          const to = (inv.guestEmail || '').trim();
          if (!to) continue;

          const key = `${inv.id}::${inv.checkinUrl}::${inv.eventDate || ''}::${inv.eventTime || ''}::${inv.studentClass || ''}::${inv.cardColor || ''}::${eventConfig.eventDate}::${eventConfig.eventTime}::${eventConfig.selectedClasses || ''}::${eventConfig.defaultCardColor || ''}`;
          const cachedPromise = preRenderedCache.get(key);
          let images: { page1Base64: string; page2Base64: string } | undefined;
          if (cachedPromise) {
            const resolved = await cachedPromise.catch(() => undefined);
            if (resolved && resolved.page1Base64 && resolved.page2Base64) {
              images = resolved;
            }
          }
          if (!images) {
            images = await createEmailInvitationImages(inv, eventConfig);
          }

          const { subject, textBody, htmlBody } = composeInvitationOnlyContent(inv, eventConfig);
          queuedItems.push({
            id: inv.id,
            uniqueCode: inv.uniqueCode,
            to,
            subject,
            textBody,
            htmlBody,
            page1Base64: images.page1Base64,
            page2Base64: images.page2Base64,
          });

          if ((idx + 1) % 4 === 0) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        if (queuedItems.length > 0 && !queueCancelledRef.current) {
          const isFinalChunk = start + CHUNK_SIZE >= targets.length;
          const enqSnap = await enqueueServerEmailQueueItems({
            jobId,
            items: queuedItems,
            finalize: isFinalChunk,
          });
          setQueueSnapshot(enqSnap);
          setEmailProgress({
            done: enqSnap.processedCount,
            total: targets.length,
            sent: enqSnap.sentCount,
            failed: enqSnap.failedCount,
            currentRecipient: enqSnap.currentRecipient || chunkTargets[0]?.guestEmail || '',
            lastError: enqSnap.lastError || '',
          });
        }
      }

      preRenderedImagesRef.current.clear();

      if (!queueCancelledRef.current) {
        await finalizeServerEmailQueueJob(jobId).catch(() => null);
        await pollEmailQueueUntilSettled(jobId, effectiveSenderEmail, sentCursor);
      }
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not process background Gmail queue.'));
    } finally {
      setSendingEmails(false);
    }
  };

  const handlePauseQueue = async () => {
    if (!queueSnapshot) return;
    try {
      const snap = await controlServerEmailQueueJob(queueSnapshot.jobId, 'pause');
      setQueueSnapshot(snap);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not pause email queue.'));
    }
  };

  const handleResumeQueue = async () => {
    if (!queueSnapshot) return;
    setSendingEmails(true);
    setErrorMsg('');
    try {
      const snap = await controlServerEmailQueueJob(queueSnapshot.jobId, 'resume');
      setQueueSnapshot(snap);
      await pollEmailQueueUntilSettled(
        snap.jobId,
        snap.senderEmail || session.gmailAccountEmail || session.email,
        snap.nextSentCursor || 0
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not resume email queue.'));
    } finally {
      setSendingEmails(false);
    }
  };

  const handleRetryFailedQueue = async () => {
    if (!queueSnapshot) return;
    setSendingEmails(true);
    setErrorMsg('');
    try {
      const snap = await controlServerEmailQueueJob(queueSnapshot.jobId, 'retry-failed');
      setQueueSnapshot(snap);
      await pollEmailQueueUntilSettled(
        snap.jobId,
        snap.senderEmail || session.gmailAccountEmail || session.email,
        snap.nextSentCursor || 0
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not retry failed emails.'));
    } finally {
      setSendingEmails(false);
    }
  };

  const handleCancelQueue = async () => {
    if (!queueSnapshot) return;
    queueCancelledRef.current = true;
    try {
      const snap = await controlServerEmailQueueJob(queueSnapshot.jobId, 'cancel');
      setQueueSnapshot(snap);
      setPendingResumeJobId(null);
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not cancel email queue.'));
    }
  };

  const handleReconnectAndResumeQueue = async () => {
    const jobId = pendingResumeJobId || queueSnapshot?.jobId;
    if (!jobId) return;
    setSendingEmails(true);
    setErrorMsg('');
    try {
      const authResult = await session.connectGmail({ selectAccount: true });
      if (!authResult.accessToken) {
        setErrorMsg(authResult.error || 'Could not authorize Gmail account.');
        return;
      }
      const snap = await refreshServerEmailQueueToken({
        jobId,
        accessToken: authResult.accessToken,
        senderEmail: authResult.email || session.email,
      });
      setPendingResumeJobId(null);
      setQueueSnapshot(snap);
      await pollEmailQueueUntilSettled(
        snap.jobId,
        snap.senderEmail || authResult.email || session.email,
        snap.nextSentCursor || 0
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not reconnect Gmail for queue resume.'));
    } finally {
      setSendingEmails(false);
    }
  };

  const handleSendOrOpenModal = async (
    targets: InvitationItem[],
    scopeDescription?: string
  ) => {
    if (targets.length === 0) return;
    if (session.getGmailAccessToken()) {
      await sendTargetsDirectly(targets);
    } else {
      setEmailModalError('');
      setEmailModal({
        targets,
        title:
          targets.length === 1
            ? `Send Invitation to ${targets[0].guestEmail}`
            : `Send ${targets.length} Invitations via Gmail`,
        scopeDescription:
          scopeDescription ||
          (targets.length === 1
            ? `Only this 1 particular invitation (${targets[0].uniqueCode}) will be sent.`
            : undefined),
      });
    }
  };

  const openBulkGmailModal = async () => {
    if (scopedTaskSummary.unsentEmailable.length > 0 && activeSendTask) {
      await handleSendOrOpenModal(
        scopedTaskSummary.unsentEmailable,
        `Task only: ${activeSendTask.label} (${scopedTaskSummary.unsentEmailable.length} selected)`
      );
      return;
    }
    const targets =
      unsentEmailableInvitations.length > 0
        ? unsentEmailableInvitations
        : activeEmailableInvitations;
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
              data-testid="header-send-gmail-btn"
              onClick={openBulkGmailModal}
              disabled={sendingEmails || headerSendTargets.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-4 py-2 text-xs font-semibold text-[#244335] whitespace-nowrap transition-colors hover:bg-[#DCECE1] disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {scopedTaskSummary.unsentEmailable.length > 0
                  ? `Send Task via Gmail (${scopedTaskSummary.unsentEmailable.length})`
                  : unsentEmailableInvitations.length > 0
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

        {(queueSnapshot || emailProgress || emailBannerNotice) && (
          <section
            aria-label="Gmail Delivery Status"
            data-testid="gmail-queue-banner"
            className="mt-6 rounded-2xl border border-[#C6DDD0] bg-[#EBF4EE] p-4 text-sm text-[#1E382C]"
          >
            {queueSnapshot && (sendingEmails || queueSnapshot.status !== 'completed') ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>
                        Background Gmail Queue:{' '}
                        {queueSnapshot.processedCount.toLocaleString()} /{' '}
                        {(
                          queueSnapshot.totalExpected || queueSnapshot.enqueuedCount
                        ).toLocaleString()}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#2E5243] uppercase">
                        {queueSnapshot.status === 'cooling_down'
                          ? 'Rate-Limit Cooldown'
                          : queueSnapshot.status === 'auth_required'
                          ? 'Reconnect Gmail'
                          : queueSnapshot.status === 'quota_paused'
                          ? 'Daily Quota Paused'
                          : queueSnapshot.status === 'paused'
                          ? 'Paused'
                          : queueSnapshot.status === 'cancelled'
                          ? 'Cancelled'
                          : `Batch ${Math.max(1, queueSnapshot.currentBatch)} / ${Math.max(
                              1,
                              queueSnapshot.totalBatches
                            )}`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#355E4B]">
                      Sender: <strong>{queueSnapshot.senderEmail}</strong> · Sent:{' '}
                      <strong>{queueSnapshot.sentCount.toLocaleString()}</strong> · Pending:{' '}
                      <strong>{queueSnapshot.pendingCount.toLocaleString()}</strong>
                      {queueSnapshot.failedCount > 0 ? (
                        <>
                          {' '}
                          · Failed:{' '}
                          <strong className="text-rose-700">
                            {queueSnapshot.failedCount.toLocaleString()}
                          </strong>
                        </>
                      ) : null}
                      {queueSnapshot.currentRecipient
                        ? ` · Current: ${queueSnapshot.currentRecipient}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(queueSnapshot.status === 'running' ||
                      queueSnapshot.status === 'queued' ||
                      queueSnapshot.status === 'cooling_down') && (
                      <button
                        type="button"
                        onClick={handlePauseQueue}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DECFC0] bg-white px-3 py-1.5 text-xs font-semibold text-[#364940] hover:bg-[#FAF4EC]"
                      >
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        <span>Pause</span>
                      </button>
                    )}
                    {queueSnapshot.status === 'paused' && (
                      <button
                        type="button"
                        onClick={handleResumeQueue}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#3D6B57] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#315847]"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Resume</span>
                      </button>
                    )}
                    {(queueSnapshot.status === 'auth_required' ||
                      queueSnapshot.status === 'quota_paused') && (
                      <button
                        type="button"
                        onClick={handleReconnectAndResumeQueue}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#3D6B57] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#315847]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Reconnect Gmail &amp; Resume</span>
                      </button>
                    )}
                    {queueSnapshot.failedCount > 0 && !sendingEmails && (
                      <button
                        type="button"
                        onClick={handleRetryFailedQueue}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#BBD4C4] bg-white px-3 py-1.5 text-xs font-semibold text-[#2E5243] hover:bg-[#FAF4EC]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Retry Failed ({queueSnapshot.failedCount})</span>
                      </button>
                    )}
                    {sendingEmails && (
                      <button
                        type="button"
                        onClick={handleCancelQueue}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        <span>Stop Queue</span>
                      </button>
                    )}
                    {!sendingEmails && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueueSnapshot(null);
                          setEmailProgress(null);
                          setEmailBannerNotice('');
                        }}
                        className="text-xs font-semibold text-[#355E4B] hover:underline"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-white/80">
                  <div
                    className="h-full bg-[#3D6B57] transition-all"
                    style={{
                      width: `${Math.round(
                        (queueSnapshot.processedCount /
                          Math.max(
                            queueSnapshot.totalExpected || queueSnapshot.enqueuedCount || 1,
                            1
                          )) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                {queueSnapshot.cooldownUntil && queueSnapshot.status === 'cooling_down' && (
                  <p className="text-xs font-medium text-[#8C5A2B]">
                    Gmail rate-limit pause active — resuming automatically in ~
                    {Math.max(
                      1,
                      Math.ceil((queueSnapshot.cooldownUntil - Date.now()) / 1000)
                    )}
                    s.
                  </p>
                )}

                {queueSnapshot.lastError && (
                  <p className="text-xs font-medium text-rose-700">
                    Latest status note: {queueSnapshot.lastError}
                  </p>
                )}
              </div>
            ) : emailProgress && sendingEmails ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="font-semibold">
                    Preparing invitation emails for Gmail queue: {emailProgress.done} /{' '}
                    {emailProgress.total} ({emailProgress.sent} sent
                    {emailProgress.failed > 0 ? `, ${emailProgress.failed} failed` : ''})
                  </div>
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
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E5243]" aria-hidden="true" />
                  <span>{emailBannerNotice}</span>
                </div>
                <div className="flex items-center gap-3">
                  {queueSnapshot && queueSnapshot.failedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleRetryFailedQueue}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BBD4C4] bg-white px-2.5 py-1 text-xs font-semibold text-[#2E5243] hover:bg-[#FAF4EC]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Retry Failed ({queueSnapshot.failedCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEmailBannerNotice('');
                      setQueueSnapshot(null);
                    }}
                    className="text-xs font-semibold text-[#355E4B] hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Dedicated Scoped Send Task Banner — Sends ONLY the invitation(s) created in the current task */}
        {activeSendTask && scopedTaskSummary.taskInvitations.length > 0 && (
          <section
            aria-label="Current invitation send task"
            data-testid="active-send-task"
            className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D8B88C] bg-[#FFFBF4] px-5 py-4 shadow-2xs"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#F3E5D0] px-2 py-0.5 text-[11px] font-bold tracking-wider text-[#8C5A2B] uppercase">
                  Current Send Task · {scopedTaskSummary.taskInvitations.length}{' '}
                  {scopedTaskSummary.taskInvitations.length === 1 ? 'Invitation Only' : 'Invitations Only'}
                </span>
                <span className="text-sm font-bold text-[#22322B]">
                  {activeSendTask.label}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#55685F]">
                {scopedTaskSummary.emailable.length === 0 ? (
                  'No email address provided on this task. Download PDF/PNG below or add an email to send.'
                ) : scopedTaskSummary.unsentEmailable.length > 0 ? (
                  <>
                    Ready to email only:{' '}
                    <span className="font-semibold text-[#22322B]">
                      {scopedTaskSummary.unsentEmailable
                        .slice(0, 4)
                        .map((i) => i.guestEmail)
                        .join(', ')}
                      {scopedTaskSummary.unsentEmailable.length > 4
                        ? ` and ${scopedTaskSummary.unsentEmailable.length - 4} more`
                        : ''}
                    </span>
                  </>
                ) : (
                  <span className="font-semibold text-[#2E6B4E]">
                    All {scopedTaskSummary.emailable.length} invitation
                    {scopedTaskSummary.emailable.length === 1 ? '' : 's'} in this task have been delivered.
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {scopedTaskSummary.emailable.length > 0 && (
                <button
                  type="button"
                  data-testid="task-send-gmail-btn"
                  disabled={sendingEmails}
                  onClick={() => {
                    const targets =
                      scopedTaskSummary.unsentEmailable.length > 0
                        ? scopedTaskSummary.unsentEmailable
                        : scopedTaskSummary.emailable;
                    handleSendOrOpenModal(
                      targets,
                      `Task only: ${activeSendTask.label} (${targets.length} selected)`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D6B57] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#315847] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {scopedTaskSummary.unsentEmailable.length > 0
                      ? `Send This Task Only (${scopedTaskSummary.unsentEmailable.length})`
                      : `Re-send This Task (${scopedTaskSummary.emailable.length})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-testid="task-dismiss-btn"
                onClick={() => setActiveSendTask(null)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#55685F] hover:bg-[#FAF4EC]"
              >
                Dismiss
              </button>
            </div>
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
                  Choose date, timing, classes &amp; pastel card color, then add guests.
                </p>

                {/* Shared Pastel Card Color (above), Date, Timing & Classes */}
                <div className="mt-5 space-y-4 rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/70 p-4">
                  <div>
                    <span className="block text-sm font-semibold text-[#364940]">
                      Invitation Card Color
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Invitation Card Color"
                      data-testid="create-color-selector"
                      className="mt-1.5 grid grid-cols-3 gap-2"
                    >
                      {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
                        const selected = inviteColor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            data-testid={`create-color-btn-${opt.id}`}
                            onClick={() => handleInviteColorChange(opt.id)}
                            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                              selected
                                ? 'bg-white text-[#22322B] shadow-2xs ring-2 ring-offset-1'
                                : 'border-[#DECFC0] bg-white/80 text-[#55685F] hover:bg-white'
                            }`}
                            style={
                              selected
                                ? {
                                    borderColor: opt.swatchBorder,
                                    boxShadow: `0 0 0 1px ${opt.swatchBorder}`,
                                  }
                                : undefined
                            }
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border"
                              style={{
                                backgroundColor: opt.swatchBg,
                                borderColor: opt.swatchBorder,
                              }}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <EventDatePickerField
                    id="invite-date-input"
                    label="Invitation Date"
                    value={inviteDate}
                    onChange={handleInviteDateChange}
                  />

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="invite-time-input"
                        className="block text-sm font-semibold text-[#364940]"
                      >
                        Invitation Timing
                      </label>
                      {activeAutoTimeSlot && (
                        <span
                          data-testid="auto-slot-indicator"
                          className="rounded-md bg-[#EBF4EE] px-2 py-0.5 text-[11px] font-semibold text-[#2E5243]"
                        >
                          Auto-slot ({inviteColor.toUpperCase()})
                        </span>
                      )}
                    </div>
                    <input
                      id="invite-time-input"
                      data-testid="invite-time-input"
                      type="text"
                      required
                      value={inviteTime}
                      onChange={(e) => setInviteTime(e.target.value)}
                      placeholder="e.g. 9:20 AM – 12:15 PM"
                      className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        data-testid="toggle-slot-schedule-btn"
                        onClick={() => setShowSlotSchedule((v) => !v)}
                        className="text-xs font-semibold text-[#3D6B57] underline hover:text-[#2B4B3D]"
                      >
                        {showSlotSchedule
                          ? 'Hide Date & Color Slots'
                          : `Manage Date & Color Slots (${Object.keys(dateColorSlots).length})`}
                      </button>
                      {activeAutoTimeSlot && inviteTime !== activeAutoTimeSlot && (
                        <button
                          type="button"
                          onClick={() => setInviteTime(activeAutoTimeSlot)}
                          className="text-xs font-semibold text-[#9C5C38] underline hover:text-[#7D4728]"
                        >
                          Apply slot ({activeAutoTimeSlot})
                        </button>
                      )}
                    </div>

                    {showSlotSchedule && (
                      <div
                        data-testid="date-color-slots-panel"
                        className="mt-3 space-y-3 rounded-xl border border-[#DECFC0] bg-white p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#22322B]">
                            Automatic Time Slots by Date &amp; Color
                          </span>
                          <span className="text-[11px] text-[#6B7C73]">
                            Updates timing automatically when date or color changes
                          </span>
                        </div>

                        <div className="space-y-3">
                          {Object.keys(dateColorSlots)
                            .sort()
                            .map((isoDate) => {
                              const formatted = formatIsoDateWithWeekday(isoDate);
                              const entry = dateColorSlots[isoDate] || {};
                              return (
                                <div
                                  key={isoDate}
                                  className="rounded-lg border border-[#EDE0D2] bg-[#FAF4EC]/55 p-2.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleInviteDateChange(
                                          formatted ? formatted.formattedDate : isoDate
                                        )
                                      }
                                      className="font-semibold text-[#2E5243] hover:underline"
                                    >
                                      {formatted ? formatted.formattedDate : isoDate}
                                    </button>
                                    {Object.keys(dateColorSlots).length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveSlotDate(isoDate)}
                                        className="text-[11px] font-medium text-rose-700 hover:underline"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                  <div className="mt-2 grid grid-cols-1 gap-2">
                                    {(['green', 'red', 'blue'] as const).map((colorId) => (
                                      <label
                                        key={colorId}
                                        className="flex items-center gap-2.5"
                                      >
                                        <span className="w-16 shrink-0 text-[11px] font-semibold text-[#55685F] capitalize">
                                          {colorId} Slot
                                        </span>
                                        <input
                                          type="text"
                                          value={entry[colorId] || ''}
                                          onChange={(e) =>
                                            handleUpdateSlotTimeValue(
                                              isoDate,
                                              colorId,
                                              e.target.value
                                            )
                                          }
                                          placeholder="e.g. 9:20 AM – 12:15 PM"
                                          className="min-w-0 flex-1 rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1.5 text-xs text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                                        />
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-[#EFE3D6] pt-2.5">
                          <input
                            type="date"
                            aria-label="Add date to slot schedule"
                            value={newSlotDate}
                            onChange={(e) => setNewSlotDate(e.target.value)}
                            className="rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1.5 text-xs text-[#22322B]"
                          />
                          <button
                            type="button"
                            disabled={!newSlotDate}
                            onClick={handleAddSlotDate}
                            className="rounded-lg border border-[#DECFC0] bg-[#FAF4EC] px-3 py-1.5 text-xs font-semibold text-[#364940] hover:bg-[#F3E9DD] disabled:opacity-50"
                          >
                            + Add Date
                          </button>
                          <button
                            type="button"
                            disabled={savingSlotSchedule}
                            onClick={handleSaveSlotSchedule}
                            className="ml-auto rounded-lg bg-[#3D6B57] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                          >
                            {savingSlotSchedule ? 'Saving...' : 'Save Schedule'}
                          </button>
                        </div>

                        {slotScheduleNotice && (
                          <p className="text-[11px] font-semibold text-[#2E5243]">
                            {slotScheduleNotice}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="invite-classes-input"
                      className="block text-sm font-semibold text-[#364940]"
                    >
                      Invitation Classes
                    </label>
                    <input
                      id="invite-classes-input"
                      data-testid="invite-classes-input"
                      type="text"
                      value={inviteClasses}
                      onChange={(e) => setInviteClasses(e.target.value)}
                      placeholder="e.g. Class 8A, Grade 9 & 10"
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
                        Supports 3,000+ guests per batch (high-capacity chunked saves): Name + Email, email-only, or names only (optional [Class: 8A] per line).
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
                          data-testid="csv-quick-upload"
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
                          ? bulkCreateProgress
                            ? `Saving Invitations (${bulkCreateProgress.committed.toLocaleString()}/${bulkCreateProgress.total.toLocaleString()})...`
                            : `Generating ${parsedBulk.valid.length.toLocaleString()} Invitations...`
                          : parsedBulk.valid.length > 0
                          ? `Go — Generate ${parsedBulk.valid.length.toLocaleString()} ${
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

                    <div>
                      <label
                        htmlFor="single-class-input"
                        className="block text-sm font-semibold text-[#364940]"
                      >
                        Class (Optional Override)
                      </label>
                      <input
                        id="single-class-input"
                        type="text"
                        value={singleStudentClass}
                        onChange={(e) => setSingleStudentClass(e.target.value)}
                        placeholder={
                          inviteClasses.trim()
                            ? `Uses "${inviteClasses.trim()}" if left blank`
                            : 'e.g. Class 8A'
                        }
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
                      {(selectedInvitation.studentClass ?? eventConfig.selectedClasses) && (
                        <span
                          data-testid="selected-invitation-class"
                          className="inline-flex items-center gap-1.5"
                        >
                          <GraduationCap className="h-4 w-4 text-[#5E4E7B]" aria-hidden="true" />
                          {selectedInvitation.studentClass ?? eventConfig.selectedClasses}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenSelectedDateEdit(selectedInvitation)}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#9C5C38] underline hover:text-[#7D4728]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit Date &amp; Class</span>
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
                      onChange={handleSelectedEditDateChange}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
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
                      <div>
                        <label
                          htmlFor="edit-selected-class-input"
                          className="block text-sm font-semibold text-[#364940]"
                        >
                          Class
                        </label>
                        <input
                          id="edit-selected-class-input"
                          data-testid="edit-selected-class-input"
                          type="text"
                          value={selectedEditClass}
                          onChange={(e) => setSelectedEditClass(e.target.value)}
                          placeholder="e.g. Class 8A"
                          className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <span className="block text-xs font-semibold text-[#364940]">
                          Card Color
                        </span>
                        <div className="mt-1 flex items-center gap-2">
                          {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
                            const active = selectedEditColor === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSelectedEditColorChange(opt.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'bg-white text-[#22322B] shadow-2xs'
                                    : 'border-[#DECFC0] bg-white/70 text-[#55685F] hover:bg-white'
                                }`}
                                style={active ? { borderColor: opt.swatchBorder } : undefined}
                              >
                                <span
                                  className="h-3 w-3 rounded-full border"
                                  style={{
                                    backgroundColor: opt.swatchBg,
                                    borderColor: opt.swatchBorder,
                                  }}
                                  aria-hidden="true"
                                />
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingSelectedDate}
                          className="rounded-xl bg-[#3D6B57] px-4 py-2 text-sm font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                        >
                          {savingSelectedDate ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSelectedDate(false)}
                          className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2 text-sm font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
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
                  <div className="mx-auto mb-5 flex max-w-[680px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4D4C3] bg-[#FFFDF9]/95 px-4 py-2.5 shadow-2xs">
                    <span className="text-xs font-semibold tracking-wider text-[#55685F] uppercase">
                      Card Color
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Preview invitation card color"
                      data-testid="card-color-switcher"
                      className="flex flex-wrap items-center gap-2"
                    >
                      {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
                        const activeColor = normalizeCardColor(
                          selectedInvitation.cardColor ?? eventConfig.defaultCardColor
                        );
                        const isSelected = activeColor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            data-testid={`card-color-btn-${opt.id}`}
                            onClick={() => handleChangeInvitationColor(selectedInvitation, opt.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                              isSelected
                                ? 'bg-white text-[#22322B] shadow-2xs'
                                : 'border-[#E2D4C5] bg-[#FAF4EC]/60 text-[#55685F] hover:bg-white'
                            }`}
                            style={
                              isSelected
                                ? {
                                    borderColor: opt.swatchBorder,
                                    boxShadow: `0 0 0 1px ${opt.swatchBorder}`,
                                  }
                                : undefined
                            }
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full border"
                              style={{
                                backgroundColor: opt.swatchBg,
                                borderColor: opt.swatchBorder,
                              }}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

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
                  <th className="px-4 py-3">Recipient / Class / Email</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Card Color</th>
                  <th className="px-4 py-3">Unique ID</th>
                  <th className="px-4 py-3">Pass QR</th>
                  <th className="px-4 py-3">Download &amp; Email</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E9DF]">
                {filteredInvitations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#5E6F66]">
                      {invitations.length === 0
                        ? 'No invitations created yet. Type names on the left and click Go to generate your invitations.'
                        : 'No invitations match your search.'}
                    </td>
                  </tr>
                ) : (
                  paginatedInvitations.map((inv, idx) => {
                    const serialNumber = (safeCurrentPage - 1) * TABLE_PAGE_SIZE + idx + 1;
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
                    const rowColor = normalizeCardColor(
                      inv.cardColor ?? eventConfig.defaultCardColor
                    );
                    const rowClass = normalizeInvitationClass(
                      inv.studentClass ?? eventConfig.selectedClasses ?? ''
                    );

                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors hover:bg-[#FAF4EC]/75 ${
                          selectedInvitation?.id === inv.id ? 'bg-[#EFF7F2]/80' : ''
                        }`}
                      >
                        <td className="font-mono-tabular px-4 py-3 text-xs text-[#6B7C73]">
                          {serialNumber}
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
                            {rowClass && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#E4D4C3] bg-[#FAF4EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#55685F]">
                                <GraduationCap className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{rowClass}</span>
                              </span>
                            )}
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
                        <td className="px-4 py-3">
                          <div
                            role="radiogroup"
                            aria-label={`Card color for ${headingText}`}
                            className="inline-flex items-center gap-1.5"
                          >
                            {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
                              const selected = rowColor === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={selected}
                                  aria-label={`Set ${opt.label} card color for ${headingText}`}
                                  data-testid={`row-color-${inv.id}-${opt.id}`}
                                  title={`${opt.label} pastel card`}
                                  onClick={() => handleChangeInvitationColor(inv, opt.id)}
                                  className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform ${
                                    selected
                                      ? 'scale-110 ring-2 ring-[#22322B]/30 ring-offset-1'
                                      : 'opacity-70 hover:scale-105 hover:opacity-100'
                                  }`}
                                  style={{
                                    backgroundColor: opt.swatchBg,
                                    borderColor: opt.swatchBorder,
                                  }}
                                >
                                  {selected && (
                                    <Check
                                      className="h-3 w-3 text-[#22322B]"
                                      strokeWidth={2.5}
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              );
                            })}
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
            {filteredInvitations.length > TABLE_PAGE_SIZE && (
              <div
                data-testid="invitations-pagination"
                className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE3D6] bg-[#FAF4EC] px-6 py-3 text-xs text-[#364940]"
              >
                <span>
                  Showing{' '}
                  <strong>
                    {((safeCurrentPage - 1) * TABLE_PAGE_SIZE + 1).toLocaleString()}–
                    {Math.min(
                      safeCurrentPage * TABLE_PAGE_SIZE,
                      filteredInvitations.length
                    ).toLocaleString()}
                  </strong>{' '}
                  of <strong>{filteredInvitations.length.toLocaleString()}</strong> matching
                  invitations
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage(1)}
                    className="rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 font-semibold hover:bg-[#FAF4EC] disabled:opacity-45"
                  >
                    First
                  </button>
                  <button
                    type="button"
                    data-testid="pagination-prev-btn"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 font-semibold hover:bg-[#FAF4EC] disabled:opacity-45"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono-tabular px-2 font-semibold text-[#22322B]">
                    Page {safeCurrentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    data-testid="pagination-next-btn"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 font-semibold hover:bg-[#FAF4EC] disabled:opacity-45"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    className="rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 font-semibold hover:bg-[#FAF4EC] disabled:opacity-45"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Guided CSV Class, Section & Card Color Selection Modal */}
      {csvModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="csv-import-modal-title"
          data-testid="csv-import-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D8B88C] bg-[#FFFDF9] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EFE3D6] pb-4">
              <div>
                <p className="text-xs font-bold tracking-[0.16em] text-[#9C5C38] uppercase">
                  CSV Import · {csvModal.fileName}
                </p>
                <h2
                  id="csv-import-modal-title"
                  className="font-serif-display mt-1 text-2xl font-bold text-[#22322B]"
                >
                  Validate CSV &amp; Choose Class, Section &amp; Color
                </h2>
                <p className="mt-0.5 text-xs text-[#55685F]">
                  {csvModal.rows.length.toLocaleString()} student row
                  {csvModal.rows.length === 1 ? '' : 's'} detected
                  {csvModal.errorCount > 0
                    ? ` (${csvModal.errorCount} parse error${csvModal.errorCount === 1 ? '' : 's'})`
                    : ''}
                  . Review validation checks and select class/section below.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close CSV import dialog"
                onClick={() => setCsvModal(null)}
                className="rounded-lg p-1 text-[#6B7C73] hover:bg-[#FAF4EC] hover:text-[#22322B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* CSV Validation Step (Checks Missing Class, Section & Email Before Bulk Creation) */}
              <div
                data-testid="csv-validation-panel"
                className={`rounded-xl border p-3.5 text-xs ${
                  csvModal.validation.hasWarnings
                    ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                    : 'border-[#C6DDD0] bg-[#EBF4EE] text-[#1E382C]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    {csvModal.validation.hasWarnings ? (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#2E5243]"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {csvModal.validation.hasWarnings
                        ? 'CSV Validation Warning — Missing Required Fields'
                        : `CSV Validation Passed — All ${csvModal.validation.completeCount.toLocaleString()} rows have Class, Section & Email`}
                    </span>
                  </div>
                  <span className="font-semibold">
                    {csvModal.validation.completeCount.toLocaleString()} complete /{' '}
                    {csvModal.validation.totalParsedRows.toLocaleString()} rows
                  </span>
                </div>

                {csvModal.validation.hasWarnings && (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                      {csvModal.validation.missingColumns.length > 0 && (
                        <span className="rounded-md bg-rose-100 px-2 py-0.5 text-rose-800">
                          Missing columns: {csvModal.validation.missingColumns.join(', ')}
                        </span>
                      )}
                      {csvModal.validation.missingClassCount > 0 && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-amber-900 ring-1 ring-amber-300">
                          Missing Class: {csvModal.validation.missingClassCount.toLocaleString()}
                        </span>
                      )}
                      {csvModal.validation.missingSectionCount > 0 && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-amber-900 ring-1 ring-amber-300">
                          Missing Section: {csvModal.validation.missingSectionCount.toLocaleString()}
                        </span>
                      )}
                      {(csvModal.validation.missingEmailCount > 0 ||
                        csvModal.validation.invalidEmailCount > 0) && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-rose-800 ring-1 ring-rose-300">
                          Missing/Invalid Email:{' '}
                          {(
                            csvModal.validation.missingEmailCount +
                            csvModal.validation.invalidEmailCount
                          ).toLocaleString()}
                        </span>
                      )}
                    </div>

                    {csvModal.validation.issues.length > 0 && (
                      <div className="max-h-28 overflow-y-auto rounded-lg border border-amber-200 bg-white p-2 text-[11px] text-[#364940]">
                        {csvModal.validation.issues.slice(0, 40).map((issue, idx) => (
                          <div
                            key={`${issue.rowNumber}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 py-1 last:border-b-0"
                          >
                            <span className="font-semibold text-[#22322B]">
                              Row {issue.rowNumber} · {issue.guestName}
                            </span>
                            <span className="font-medium text-rose-700">{issue.reason}</span>
                          </div>
                        ))}
                        {csvModal.validation.issues.length > 40 && (
                          <p className="pt-1 font-medium text-[#6B7C73]">
                            Showing first 40 of {csvModal.validation.issues.length.toLocaleString()}{' '}
                            warnings.
                          </p>
                        )}
                      </div>
                    )}

                    {(csvModal.validation.incompleteCount > 0 ||
                      csvModal.validation.parseErrorCount > 0) && (
                      <label className="flex cursor-pointer items-center gap-2 pt-0.5 font-semibold text-[#22322B]">
                        <input
                          type="checkbox"
                          data-testid="csv-skip-incomplete-checkbox"
                          checked={csvOnlyCompleteRows}
                          onChange={(e) => setCsvOnlyCompleteRows(e.target.checked)}
                          className="rounded border-amber-400"
                        />
                        <span>
                          {(() => {
                            const count = csvSelectionReady
                              ? csvScopedCompleteCount
                              : csvModal.validation.completeCount;
                            return `Skip incomplete rows (process only ${count.toLocaleString()} complete row${count === 1 ? '' : 's'} with Class, Section & Email)`;
                          })()}
                        </span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              {/* Pastel Card Color right above inside CSV Import Modal */}
              <div className="rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/80 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold tracking-wider text-[#364940] uppercase">
                    Invitation Card Color
                  </span>
                  <span
                    data-testid="csv-resolved-slot-timing"
                    className="text-xs font-semibold text-[#2E5243]"
                  >
                    {inviteDate} · {inviteTime}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="CSV invitation card color"
                  className="mt-2 grid grid-cols-3 gap-2"
                >
                  {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
                    const selected = inviteColor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`csv-color-btn-${opt.id}`}
                        onClick={() => handleInviteColorChange(opt.id)}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                          selected
                            ? 'bg-white text-[#22322B] shadow-2xs ring-2 ring-offset-1'
                            : 'border-[#DECFC0] bg-white/80 text-[#55685F] hover:bg-white'
                        }`}
                        style={
                          selected
                            ? {
                                borderColor: opt.swatchBorder,
                                boxShadow: `0 0 0 1px ${opt.swatchBorder}`,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border"
                          style={{
                            backgroundColor: opt.swatchBg,
                            borderColor: opt.swatchBorder,
                          }}
                          aria-hidden="true"
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 1: Class Selection */}
              {csvModal.summary.classes.length > 0 && (
                <div className="rounded-xl border border-[#EDE0D2] bg-white p-4">
                  <span className="block text-sm font-semibold text-[#22322B]">
                    1. This invitation is for which class?
                  </span>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="csv-class-option-ALL"
                      onClick={() => handleSelectCsvClass('ALL')}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        csvSelectedClass === 'ALL'
                          ? 'border-[#3D6B57] bg-[#3D6B57] text-white'
                          : 'border-[#DECFC0] bg-[#FAF4EC]/70 text-[#364940] hover:bg-[#FAF4EC]'
                      }`}
                    >
                      All Classes
                    </button>
                    {csvModal.summary.classes.map((cls) => {
                      const active = csvSelectedClass === cls;
                      return (
                        <button
                          key={cls}
                          type="button"
                          data-testid={`csv-class-option-${cls}`}
                          onClick={() => handleSelectCsvClass(cls)}
                          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#3D6B57] bg-[#3D6B57] text-white'
                              : 'border-[#DECFC0] bg-white text-[#364940] hover:bg-[#FAF4EC]'
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 2: Section(s) Selection */}
              {csvSelectedClass && csvAvailableSections.length > 0 && (
                <div className="rounded-xl border border-[#EDE0D2] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#22322B]">
                      2. Which section(s) is this invitation for?
                    </span>
                    <span className="text-[11px] text-[#55685F]">
                      Select one or more sections
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="csv-section-option-ALL"
                      onClick={() => handleToggleCsvSection('ALL')}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        csvAllSectionsSelected
                          ? 'border-[#3D6B57] bg-[#3D6B57] text-white'
                          : 'border-[#DECFC0] bg-[#FAF4EC]/70 text-[#364940] hover:bg-[#FAF4EC]'
                      }`}
                    >
                      {csvAllSectionsSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>All Sections</span>
                    </button>
                    {csvAvailableSections.map((sec) => {
                      const active = !csvAllSectionsSelected && csvSelectedSections.includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          data-testid={`csv-section-option-${sec}`}
                          onClick={() => handleToggleCsvSection(sec)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#3D6B57] bg-[#EBF4EE] text-[#22322B] ring-1 ring-[#3D6B57]'
                              : 'border-[#DECFC0] bg-white text-[#364940] hover:bg-[#FAF4EC]'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-[#3D6B57]" aria-hidden="true" />}
                          <span>Section {sec}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Class Instructions Banner (if CSV includes a Class Instruction column) */}
              {csvMatchedInstructions.length > 0 && (
                <div
                  data-testid="csv-instructions-banner"
                  className="rounded-xl border border-[#E6D5B8] bg-[#FCF7ED] p-3.5 text-xs text-[#4F4332]"
                >
                  <p className="font-bold tracking-wider text-[#8C6833] uppercase">
                    Class Instruction from CSV
                  </p>
                  <ul className="mt-1 space-y-1">
                    {csvMatchedInstructions.slice(0, 5).map((note, idx) => (
                      <li key={idx}>• {note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Live Preview of Matching Students */}
              <div
                data-testid="csv-matched-summary"
                className="rounded-xl border border-[#EDE0D2] bg-[#FAF4EC]/60 p-4"
              >
                {!csvSelectionReady ? (
                  <p className="text-xs font-medium text-[#6B7C73]">
                    Choose a class and section above to view matching students from this CSV.
                  </p>
                ) : (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#22322B]">
                        {csvMatchedRows.length.toLocaleString()} matching student
                        {csvMatchedRows.length === 1 ? '' : 's'}
                        {resolvedCsvClassLabel ? ` · ${resolvedCsvClassLabel}` : ''}
                      </span>
                      <span className="text-xs font-semibold text-[#3D6B57]">
                        {csvMatchedEmailsCount.toLocaleString()} with valid email
                      </span>
                    </div>

                    {csvMatchedRows.length > 0 ? (
                      <div className="mt-2.5 max-h-48 overflow-y-auto rounded-lg border border-[#E4D4C3] bg-white">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 border-b border-[#EFE3D6] bg-[#FAF4EC] text-[11px] font-semibold text-[#55685F] uppercase">
                            <tr>
                              <th className="px-3 py-2">#</th>
                              <th className="px-3 py-2">Student / Guest</th>
                              <th className="px-3 py-2">Class &amp; Section</th>
                              <th className="px-3 py-2">Email</th>
                              <th className="px-3 py-2">Check</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F3E9DF]">
                            {csvMatchedRows.slice(0, 100).map((row, idx) => {
                              const missingParts = [
                                !((row.className || (!row.sectionName ? row.studentClass : '') || '').trim())
                                  ? 'Class'
                                  : '',
                                !((row.sectionName || '').trim()) ? 'Section' : '',
                                !(row.email && isValidEmailAddress(row.email)) ? 'Email' : '',
                              ].filter(Boolean);
                              return (
                                <tr key={`${row.rowNumber}-${idx}`} className="text-[#22322B]">
                                  <td className="font-mono-tabular px-3 py-1.5 text-[11px] text-[#6B7C73]">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3 py-1.5 font-medium">
                                    {[row.firstName, row.lastName].filter(Boolean).join(' ')}
                                  </td>
                                  <td className="px-3 py-1.5 text-[#55685F]">
                                    {row.studentClass || '—'}
                                  </td>
                                  <td className="px-3 py-1.5 text-[#3D6B57]">
                                    {row.email || '—'}
                                  </td>
                                  <td className="px-3 py-1.5">
                                    {missingParts.length === 0 ? (
                                      <span className="rounded bg-[#EBF4EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#2E5243]">
                                        Complete
                                      </span>
                                    ) : (
                                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                        Missing {missingParts.join(', ')}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {csvMatchedRows.length > 100 && (
                          <p className="border-t border-[#EFE3D6] bg-[#FAF4EC]/60 px-3 py-1.5 text-[11px] text-[#55685F]">
                            Showing first 100 of {csvMatchedRows.length.toLocaleString()} matching students. All {csvMatchedRows.length.toLocaleString()} will be generated.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-rose-700">
                        No students matched the selected class and section combination.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE3D6] pt-4">
              <button
                type="button"
                disabled={!csvSelectionReady || csvMatchedRows.length === 0}
                data-testid="csv-load-btn"
                onClick={handleLoadCsvMatchedIntoList}
                className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2.5 text-xs font-semibold text-[#3B5247] hover:bg-[#FAF4EC] disabled:opacity-50"
              >
                Load Into List ({csvMatchedRows.length})
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCsvModal(null)}
                  className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2.5 text-sm font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkGenerating || !csvSelectionReady || csvMatchedRows.length === 0}
                  data-testid="csv-generate-btn"
                  onClick={() => handleConfirmCsvGenerate(false)}
                  className="rounded-xl bg-[#3D6B57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#315847] disabled:opacity-50"
                >
                  Generate ({csvMatchedRows.length})
                </button>
                {csvMatchedEmailsCount > 0 && (
                  <button
                    type="button"
                    disabled={
                      bulkGenerating ||
                      sendingEmails ||
                      !csvSelectionReady ||
                      csvMatchedRows.length === 0
                    }
                    data-testid="csv-generate-email-btn"
                    onClick={() => handleConfirmCsvGenerate(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBD4C4] bg-[#EBF4EE] px-4 py-2.5 text-sm font-bold text-[#244335] hover:bg-[#DCECE1] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Generate &amp; Send via Gmail ({csvMatchedEmailsCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Sender:</strong>{' '}
                  {senderDisplayName.trim() ||
                    session.fullName ||
                    session.gmailAccountEmail ||
                    session.email ||
                    DEFAULT_SENDER_NAME}{' '}
                  &lt;{session.gmailAccountEmail || session.email}&gt;
                </div>
                <button
                  type="button"
                  data-testid="switch-gmail-account-btn"
                  disabled={emailModalAuthorizing}
                  onClick={async () => {
                    setEmailModalAuthorizing(true);
                    setEmailModalError('');
                    try {
                      const res = await session.connectGmail({ selectAccount: true });
                      if (!res.accessToken && res.error) {
                        setEmailModalError(res.error);
                      }
                    } finally {
                      setEmailModalAuthorizing(false);
                    }
                  }}
                  className="rounded-lg border border-[#DECFC0] bg-white px-2.5 py-1 text-xs font-semibold text-[#2E5243] hover:bg-[#FAF4EC] disabled:opacity-50"
                >
                  Switch Gmail Account
                </button>
              </div>
              {emailModal.scopeDescription && (
                <div data-testid="gmail-confirm-scope" className="text-xs font-semibold text-[#2E5243]">
                  <strong>Scope:</strong> {emailModal.scopeDescription}
                </div>
              )}
              <div>
                <strong>Recipients:</strong> {emailModal.targets.length.toLocaleString()} personalized invitation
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
                  ? ` and ${(emailModal.targets.length - 4).toLocaleString()} more...`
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
                  placeholder={session.fullName || 'Your Name'}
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
                  placeholder={session.gmailAccountEmail || session.email || 'your.email@gmail.com'}
                  className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-sm text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3">
              <label
                htmlFor="gmail-queue-rate-preset"
                className="block text-xs font-semibold text-[#364940]"
              >
                Background Batch Queue Speed (Rate-Limit Protection)
              </label>
              <select
                id="gmail-queue-rate-preset"
                value={queueRatePreset}
                onChange={(e) => setQueueRatePreset(e.target.value as EmailQueueRatePreset)}
                className="mt-1 w-full rounded-xl border border-[#DECFC0] bg-white px-3 py-2 text-xs font-semibold text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="balanced">
                  Balanced Batch (20 per batch, 1.5s pause — Recommended for 3,000+ emails)
                </option>
                <option value="safe">
                  Safe Rate (15 per batch, 2s pause — Best for personal @gmail.com limits)
                </option>
                <option value="workspace_fast">
                  Fast Google Workspace (25 per batch, 1s pause — Higher Workspace quota)
                </option>
              </select>
            </div>

            {!session.hasGmailAccess && (
              <div className="mt-4 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] p-3.5 text-xs text-[#453661]">
                Google will ask you once to authorize Gmail sending (<code>gmail.send</code>) for{' '}
                <strong>{session.gmailAccountEmail || session.email}</strong> (or click Switch Gmail Account above to choose another Google account) before dispatching these invitations.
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
