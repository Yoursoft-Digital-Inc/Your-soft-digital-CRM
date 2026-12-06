import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AxiosError } from "axios";
import {
  ChatWindow,
  NewChatDialog,
  Conversation,
  Message,
  Attachment,
  User,
} from "@/components/chat";
import { formatLastSeen } from "@/components/chat/utils";
import {
  createConversation as createConversationApi,
  deleteConversation as deleteConversationApi,
  deleteMessage as deleteMessageApi,
  getConversationById,
  getChatDirectory,
  getConversations,
  getMessages,
  sendMessage as sendMessageApi,
  updateConversationSettings as updateConversationSettingsApi,
  updateMessage as updateMessageApi,
  type ChatParticipantEntity,
  type ConversationEntity,
  type MessageAttachmentEntity,
  type MessageEntity,
} from "@/features/chat";
import {
  getMyEmployeeProfile,
  type EmployeeProfileEntity,
} from "@/features/users/services/users-service";
import { Pencil, Smile, Send, Search } from "lucide-react";
import { zfPrompt } from "@/components/forms/ZfPrompt";
import useIsMobile from "@/hooks/useIsMobile";
import { isDemoPath, showDemoBlockedToast } from "@/features/demo/demo-safety";
import Icon from "@/components/planora/tpl/Icon";
import { Card, Drawer, Empty, Menu, MenuItem, PageHead, SearchInput, Segmented } from "@/components/planora/tpl/ui";
import { ago, cx, hueOf, initials } from "@/components/planora/tpl/format";
import { useNow } from "@/components/planora/tpl/hooks";
import "./chat-planora.css";

const CONVERSATION_POLL_INTERVAL_MS = 8000;
const MESSAGE_POLL_INTERVAL_MS = 5000;
const CHAT_TOAST_OPTIONS = { position: "top-right" as const, className: "chat-reference-toast" };
const HOUSES = ["/assets/zodo-reference/purple-roof-house.svg", "/assets/zodo-reference/orange-roof-house.svg"];
// Client-side participants (homeowners, property managers) carry their property as the "company".
const PROPERTY_ROLE = /homeowner|property|owner|client|landlord|tenant/i;
const PROPERTY_NAME = /residence|home|propert|house|estate|condo|apartment|plaza/i;

type ListFilter = "all" | "unread" | "groups";

function sanitizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const normalized = phone.replace(/[^\d+]/g, "");
  return normalized || null;
}

function formatEmployeeName(
  firstName?: string | null,
  lastName?: string | null,
  fallback?: string | null,
): string {
  const fullName = `${firstName || ""} ${lastName || ""}`.trim();
  return fullName || fallback || "Employee";
}

function resolveStatus(lastSeen?: string | null, isActive = true): User["status"] {
  if (!isActive || !lastSeen) return "offline";

  const lastSeenDate = new Date(lastSeen);
  if (Number.isNaN(lastSeenDate.getTime())) return "offline";

  const elapsedMs = Date.now() - lastSeenDate.getTime();
  if (elapsedMs <= 5 * 60 * 1000) return "online";
  if (elapsedMs <= 60 * 60 * 1000) return "away";
  return "offline";
}

function buildLocation(profile?: EmployeeProfileEntity["address"]): string | undefined {
  if (!profile) return undefined;
  const pieces = [profile.city, profile.state, profile.country].filter(Boolean);
  return pieces.length > 0 ? pieces.join(", ") : undefined;
}

function toChatUserFromEmployee(employee: any): User {
  const lastSeen = employee?.lastSeen || null;
  return {
    id: String(employee.id),
    name: formatEmployeeName(
      employee?.user?.firstName,
      employee?.user?.lastName,
      employee?.user?.email || employee?.email,
    ),
    avatar: employee?.user?.avatar || undefined,
    email: employee?.user?.email || employee?.email || "unknown@zodo.ca",
    phone: employee?.phone || employee?.user?.phone || undefined,
    company: employee?.department || undefined,
    role: employee?.position || employee?.role?.name || "Employee",
    location: buildLocation(employee?.address),
    status: employee?.status || resolveStatus(lastSeen, employee?.isActive !== false),
    lastSeen: lastSeen ? new Date(lastSeen) : undefined,
  };
}

function toChatUserFromParticipant(participant: ChatParticipantEntity): User {
  return {
    id: participant.employeeId,
    name: participant.name,
    avatar: participant.avatar || undefined,
    email: participant.email,
    phone: participant.phone || undefined,
    company: participant.department || undefined,
    role: participant.position || participant.role || "Employee",
    status: participant.status,
    lastSeen: participant.lastSeen ? new Date(participant.lastSeen) : undefined,
  };
}

function toAttachment(entity: MessageAttachmentEntity): Attachment {
  const type = entity.type === "image" ? "image" : "file";
  return {
    id: entity.id || `att-${Date.now()}`,
    type,
    name: entity.name || (type === "image" ? "Photo" : "Attachment"),
    url: entity.url,
    preview: type === "image" ? entity.url : undefined,
    size: entity.size,
  };
}

function toMessage(entity: MessageEntity, isStarred: boolean): Message {
  return {
    id: entity.id,
    senderId: entity.senderId || "",
    senderName: entity.senderName || undefined,
    senderAvatar: entity.senderAvatar || undefined,
    content: entity.content || "",
    timestamp: new Date(entity.createdAt),
    status: entity.status || "sent",
    attachments: (entity.attachments || []).map(toAttachment),
    isEdited: entity.isEdited,
    isStarred,
  };
}

function toConversation(
  entity: ConversationEntity,
  starredMessageIds: Record<string, string[]>,
): Conversation {
  const conversationId = entity.id;
  return {
    id: entity.id,
    type: entity.isGroup ? "group" : "direct",
    name: entity.name || undefined,
    participants: entity.participants.map(toChatUserFromParticipant),
    lastMessage: entity.lastMessage
      ? toMessage(entity.lastMessage, (starredMessageIds[conversationId] || []).includes(entity.lastMessage.id))
      : undefined,
    unreadCount: entity.unreadCount || 0,
    isPinned: entity.isPinned || false,
    isMuted: entity.isMuted || false,
    isArchived: entity.isArchived || false,
    createdAt: new Date(entity.createdAt),
    updatedAt: new Date(entity.lastMessageAt || entity.updatedAt),
  };
}

function readStarredMessages(employeeId: string | null): Record<string, string[]> {
  if (!employeeId) return {};
  try {
    const raw = window.localStorage.getItem(`chat-starred:${employeeId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function persistStarredMessages(employeeId: string | null, value: Record<string, string[]>) {
  if (!employeeId) return;
  window.localStorage.setItem(`chat-starred:${employeeId}`, JSON.stringify(value));
}

function downloadAttachment(attachment: Attachment) {
  const link = document.createElement("a");
  link.href = attachment.url;
  link.download = attachment.name || "attachment";
  link.target = "_blank";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as
      | { message?: string; errors?: Record<string, string[] | string> }
      | undefined;

    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }

    if (data?.errors && typeof data.errors === "object") {
      const firstError = Object.values(data.errors)[0];
      if (Array.isArray(firstError) && firstError.length > 0) {
        return String(firstError[0]);
      }
      if (typeof firstError === "string" && firstError.trim()) {
        return firstError;
      }
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}

function removeConversationParam(
  searchParams: URLSearchParams,
  setSearchParams: ReturnType<typeof useSearchParams>[1],
) {
  const nextParams = new URLSearchParams(searchParams);
  nextParams.delete("conversationId");
  setSearchParams(nextParams);
}

export default function ChatPage() {
  const { isMobile, width: viewportWidth } = useIsMobile() as { isMobile: boolean; width?: number };
  // The details pane sits beside the thread on wide screens and opens as a drawer below that.
  const wide = (viewportWidth ?? 1440) >= 1181;
  const now = useNow(30000);
  const [listQuery, setListQuery] = useState("");
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [infoDrawer, setInfoDrawer] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<User[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
    searchParams.get("conversationId"),
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [showInfoPanel, setShowInfoPanel] = useState(() => !isMobile);
  const [showNewChatDialog, setShowNewChatDialog] = useState(false);
  const [newChatTab, setNewChatTab] = useState<"direct" | "group">("direct");
  const [showArchived, setShowArchived] = useState(false);
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [chatSearchTerm, setChatSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [starredMessageIds, setStarredMessageIds] = useState<Record<string, string[]>>({});
  const selectedIdRef = useRef(selectedConversationId);
  selectedIdRef.current = selectedConversationId;
  const messageRevisionRef = useRef(0);
  const autoOpenedConversationRef = useRef(false);

  useEffect(() => {
    if (isMobile) setShowInfoPanel(false);
  }, [isMobile]);

  const blockDemoMutation = useCallback((title: string) => {
    if (!demoMode) return false;
    showDemoBlockedToast(title);
    return true;
  }, [demoMode]);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId) || null,
    [conversations, selectedConversationId],
  );

  const visibleConversations = useMemo(() => {
    if (!showStarredOnly) return conversations;
    return conversations.filter((conversation) => (starredMessageIds[conversation.id] || []).length > 0);
  }, [conversations, showStarredOnly, starredMessageIds]);

  const visibleMessages = useMemo(() => {
    let next = messages;
    if (showStarredOnly && selectedConversationId) {
      const starredIds = new Set(starredMessageIds[selectedConversationId] || []);
      next = next.filter((message) => starredIds.has(message.id));
    }
    if (chatSearchTerm.trim()) {
      const term = chatSearchTerm.trim().toLowerCase();
      next = next.filter((message) => {
        const attachmentText = (message.attachments || [])
          .map((attachment) => `${attachment.name || ""} ${attachment.size || ""}`.trim())
          .join(" ");
        return `${message.content} ${attachmentText}`.toLowerCase().includes(term);
      });
    }
    return next;
  }, [chatSearchTerm, messages, selectedConversationId, showStarredOnly, starredMessageIds]);

  const upsertConversation = useCallback((conversation: Conversation) => {
    setConversations((prev) => {
      const next = prev.filter((entry) => entry.id !== conversation.id);
      return [conversation, ...next];
    });
  }, []);

  const loadDirectory = useCallback(async () => {
    const profile = await getMyEmployeeProfile();
    const me = toChatUserFromEmployee(profile);
    setCurrentUser(me);
    setStarredMessageIds(readStarredMessages(me.id));
    // Directory access is separate from participation in an existing conversation.
    const employees = await getChatDirectory().catch(() => {
      toast.error("Chat directory unavailable. Existing conversations are still available.", CHAT_TOAST_OPTIONS);
      return [];
    });
    setDirectoryUsers(
      (employees as any[])
        .filter((employee) => employee?.isActive !== false)
        .filter((employee) => employee?.user?.email || employee?.email)
        .filter((employee) => String(employee.id) !== me.id)
        .map(toChatUserFromEmployee),
    );
  }, []);

  const fetchConversationsList = useCallback(async () => {
    if (!currentUser) return;

    const data = await getConversations({ archived: showArchived });
    const normalized = data.map((conversation) => toConversation(conversation, starredMessageIds));

    setConversations(normalized);

  }, [currentUser, selectedConversationId, showArchived, starredMessageIds]);

  const ensureConversationLoaded = useCallback(async (conversationId: string) => {
    if (!currentUser) return;
    try {
      const conversation = await getConversationById(conversationId);
      const normalized = toConversation(conversation, starredMessageIds);
      if (normalized.isArchived && !showArchived) {
        setShowArchived(true);
      }
      upsertConversation(normalized);
    } catch {
      toast.error("Unable to open that conversation.", CHAT_TOAST_OPTIONS);
    }
  }, [currentUser, showArchived, starredMessageIds, upsertConversation]);

  const fetchConversationMessages = useCallback(async (conversationId: string) => {
    const revision = messageRevisionRef.current;
    const data = await getMessages(conversationId, { limit: 200 });
    if (selectedIdRef.current !== conversationId || revision !== messageRevisionRef.current) return;
    const starredIds = new Set(starredMessageIds[conversationId] || []);
    setMessages((current) => [
      ...data.map((message) => toMessage(message, starredIds.has(message.id))),
      ...current.filter((message) => message.status === "sending"),
    ]);
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation,
      ),
    );
  }, [starredMessageIds]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadDirectory()
      .catch(() => {
        toast.error("Failed to load your employee chat directory.", CHAT_TOAST_OPTIONS);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [loadDirectory]);

  useEffect(() => {
    if (!currentUser) return;
    fetchConversationsList().catch(() => {
      toast.error("Failed to load conversations.", CHAT_TOAST_OPTIONS);
    });
    const interval = window.setInterval(() => {
      fetchConversationsList().catch(() => undefined);
    }, CONVERSATION_POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [currentUser, fetchConversationsList]);

  useEffect(() => {
    const requestedConversationId = searchParams.get("conversationId");
    setSelectedConversationId(requestedConversationId);
  }, [searchParams]);

  useEffect(() => {
    if (isMobile || autoOpenedConversationRef.current || searchParams.has("conversationId") || conversations.length === 0) return;
    autoOpenedConversationRef.current = true;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("conversationId", conversations[0].id);
    setSearchParams(nextParams, { replace: true });
  }, [conversations, isMobile, searchParams, setSearchParams]);

  useEffect(() => {
    if (!selectedConversationId || !currentUser) {
      setMessages([]);
      return;
    }

    setMessages([]);
    ensureConversationLoaded(selectedConversationId).catch(() => undefined);

    let active = true;
    fetchConversationMessages(selectedConversationId).catch(() => {
      if (!active) return;
      setMessages([]);
      toast.error("Failed to load messages for this conversation.", CHAT_TOAST_OPTIONS);
    });

    const interval = window.setInterval(() => {
      fetchConversationMessages(selectedConversationId).catch(() => undefined);
    }, MESSAGE_POLL_INTERVAL_MS);

    return () => { active = false; window.clearInterval(interval); };
  }, [
    currentUser,
    ensureConversationLoaded,
    fetchConversationMessages,
    selectedConversationId,
  ]);

  useEffect(() => {
    persistStarredMessages(currentUser?.id || null, starredMessageIds);
  }, [currentUser?.id, starredMessageIds]);

  const handleSelectConversation = useCallback((conversation: Conversation) => {
    setSelectedConversationId(conversation.id);
    setChatSearchTerm("");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("conversationId", conversation.id);
    setSearchParams(nextParams);
  }, [searchParams, setSearchParams]);

  const handleCreateDirectChat = useCallback(async (user: User) => {
    if (blockDemoMutation("Chat creation disabled")) return;
    try {
      const conversation = await createConversationApi({
        participantIds: [user.id],
        isGroup: false,
      });
      const normalized = toConversation(conversation, starredMessageIds);
      upsertConversation(normalized);
      setShowArchived(false);
      handleSelectConversation(normalized);
      setShowNewChatDialog(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to start a direct chat."), CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, handleSelectConversation, starredMessageIds, upsertConversation]);

  const handleCreateGroupChat = useCallback(async (name: string, users: User[]) => {
    if (blockDemoMutation("Chat creation disabled")) return;
    try {
      const conversation = await createConversationApi({
        name,
        isGroup: true,
        participantIds: users.map((user) => user.id),
      });
      const normalized = toConversation(conversation, starredMessageIds);
      upsertConversation(normalized);
      setShowArchived(false);
      handleSelectConversation(normalized);
      setShowNewChatDialog(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to create the group chat."), CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, handleSelectConversation, starredMessageIds, upsertConversation]);

  const handleSendMessage = useCallback(async (content: string, attachments?: Attachment[]) => {
    if (!selectedConversationId || !currentUser) return false;
    if (!content.trim() && !(attachments || []).length) return false;
    if (blockDemoMutation("Message sending disabled")) return false;
    messageRevisionRef.current += 1;

    const optimisticMessage: Message = {
      id: `temp-${crypto.randomUUID()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      content: content.trim(),
      timestamp: new Date(),
      status: "sending",
      attachments,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === selectedConversationId
          ? { ...conversation, lastMessage: optimisticMessage, updatedAt: new Date(), unreadCount: 0 }
          : conversation,
      ),
    );

    try {
      const sent = await sendMessageApi(selectedConversationId, {
        content: content.trim(),
        attachments: (attachments || []).map((attachment) => ({
          id: attachment.id,
          type: attachment.type === "image" ? "image" : "file",
          name: attachment.name,
          url: attachment.url,
          size: attachment.size,
        })),
      });

      const isStarred = (starredMessageIds[selectedConversationId] || []).includes(sent.id);
      const savedMessage = toMessage(sent, isStarred);
      messageRevisionRef.current += 1;
      if (selectedIdRef.current === selectedConversationId) {
        setMessages((prev) => [...prev.filter((message) => message.id !== optimisticMessage.id && message.id !== savedMessage.id), savedMessage]);
      }
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === selectedConversationId
            ? { ...conversation, lastMessage: savedMessage, updatedAt: savedMessage.timestamp }
            : conversation,
        ),
      );
      fetchConversationsList().catch(() => undefined);
      return true;
    } catch (error) {
      messageRevisionRef.current += 1;
      setMessages((prev) => prev.filter((message) => message.id !== optimisticMessage.id));
      fetchConversationsList().catch(() => undefined);
      toast.error(getApiErrorMessage(error, "Failed to send your message. Your draft has been kept."), {
        ...CHAT_TOAST_OPTIONS,
        id: "chat-send-error",
      });
      return false;
    }
  }, [blockDemoMutation, currentUser, fetchConversationsList, selectedConversationId, starredMessageIds]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    if (!selectedConversationId) return;
    if (blockDemoMutation("Message deletion disabled")) return;
    const existingMessages = messages;
    setMessages((prev) => prev.filter((message) => message.id !== messageId));
    try {
      await deleteMessageApi(selectedConversationId, messageId);
      fetchConversationsList().catch(() => undefined);
    } catch {
      setMessages(existingMessages);
      toast.error("Failed to delete that message.", CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, fetchConversationsList, messages, selectedConversationId]);

  const handleEditMessage = useCallback(async (messageId: string) => {
    if (!selectedConversationId) return;
    if (blockDemoMutation("Message editing disabled")) return;
    const existing = messages.find((message) => message.id === messageId);
    if (!existing) return;

    const nextContent = await zfPrompt({
      title: "Edit Message",
      label: "Update the message content",
      defaultValue: existing.content,
      confirmText: "Save Changes",
      icon: Pencil,
    });
    if (nextContent === null) return;
    if (!nextContent.trim()) {
      toast.error("Message content cannot be empty.", CHAT_TOAST_OPTIONS);
      return;
    }

    try {
      const updated = await updateMessageApi(selectedConversationId, messageId, { content: nextContent.trim() });
      const isStarred = (starredMessageIds[selectedConversationId] || []).includes(updated.id);
      const normalized = toMessage(updated, isStarred);
      setMessages((prev) => prev.map((message) => (message.id === messageId ? normalized : message)));
      fetchConversationsList().catch(() => undefined);
    } catch {
      toast.error("Failed to update that message.", CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, messages, fetchConversationsList, selectedConversationId, starredMessageIds]);

  const handleStarMessage = useCallback((message: Message) => {
    if (!selectedConversationId) return;
    setStarredMessageIds((prev) => {
      const current = new Set(prev[selectedConversationId] || []);
      if (current.has(message.id)) {
        current.delete(message.id);
      } else {
        current.add(message.id);
      }
      const next = { ...prev, [selectedConversationId]: Array.from(current) };
      setMessages((existing) =>
        existing.map((entry) =>
          entry.id === message.id ? { ...entry, isStarred: current.has(message.id) } : entry,
        ),
      );
      return next;
    });
  }, [selectedConversationId]);

  const handleReactMessage = useCallback(async (message: Message) => {
    const emoji = await zfPrompt({
      title: "Quick Reaction",
      label: "Add a quick reaction emoji",
      defaultValue: "👍",
      confirmText: "Add Reaction",
      icon: Smile,
    });
    if (!emoji?.trim()) return;
    toast.success(`Reaction ${emoji.trim()} added for ${message.senderName || "this message"}.`, CHAT_TOAST_OPTIONS);
  }, []);

  const handleForwardMessage = useCallback(async (message: Message) => {
    if (blockDemoMutation("Message forwarding disabled")) return;
    const target = await zfPrompt({
      title: "Forward Message",
      label: "Forward to which employee? Enter name or email.",
      placeholder: "name or email",
      confirmText: "Forward",
      icon: Send,
    });
    if (!target?.trim()) return;

    const user = directoryUsers.find((entry) => {
      const value = target.trim().toLowerCase();
      return entry.name.toLowerCase() === value || entry.email.toLowerCase() === value;
    });

    if (!user) {
      toast.error("No matching employee was found in your company directory.", CHAT_TOAST_OPTIONS);
      return;
    }

    try {
      const conversation = await createConversationApi({
        participantIds: [user.id],
        isGroup: false,
      });

      await sendMessageApi(conversation.id, {
        content: message.content,
        attachments: (message.attachments || []).map((attachment) => ({
          id: attachment.id,
          type: attachment.type === "image" ? "image" : "file",
          name: attachment.name,
          url: attachment.url,
          size: attachment.size,
        })),
      });

      toast.success(`Message forwarded to ${user.name}.`, CHAT_TOAST_OPTIONS);
      fetchConversationsList().catch(() => undefined);
    } catch {
      toast.error("Failed to forward that message.", CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, directoryUsers, fetchConversationsList]);

  const handleDownloadAttachment = useCallback((attachmentId: string) => {
    const attachment = messages
      .flatMap((message) => message.attachments || [])
      .find((entry) => entry.id === attachmentId);

    if (!attachment) {
      toast.error("Attachment not found.", CHAT_TOAST_OPTIONS);
      return;
    }

    downloadAttachment(attachment);
  }, [messages]);

  const handleToggleConversationSetting = useCallback(async (
    conversationId: string,
    data: { isPinned?: boolean; isMuted?: boolean; isArchived?: boolean },
    successMessage?: string,
  ) => {
    if (blockDemoMutation("Chat setting disabled")) return;
    try {
      const updated = await updateConversationSettingsApi(conversationId, data);
      const normalized = toConversation(updated, starredMessageIds);

      if (normalized.isArchived !== showArchived) {
        setConversations((prev) => prev.filter((conversation) => conversation.id !== conversationId));
      } else {
        upsertConversation(normalized);
      }

      if (data.isArchived && selectedConversationId === conversationId && !showArchived) {
        setSelectedConversationId(null);
        setMessages([]);
        removeConversationParam(searchParams, setSearchParams);
      }

      if (successMessage) {
        toast.success(successMessage, CHAT_TOAST_OPTIONS);
      }
    } catch {
      toast.error("Could not update that chat.", CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, searchParams, selectedConversationId, setSearchParams, showArchived, starredMessageIds, upsertConversation]);

  const handlePinConversation = useCallback((conversationId: string) => {
    const conversation = conversations.find((entry) => entry.id === conversationId);
    if (!conversation) return;
    handleToggleConversationSetting(
      conversationId,
      { isPinned: !conversation.isPinned },
      conversation.isPinned ? "Chat unpinned." : "Chat pinned.",
    );
  }, [conversations, handleToggleConversationSetting]);

  const handleMuteConversation = useCallback((conversationId: string) => {
    const conversation = conversations.find((entry) => entry.id === conversationId);
    if (!conversation) return;
    handleToggleConversationSetting(
      conversationId,
      { isMuted: !conversation.isMuted },
      conversation.isMuted ? "Notifications unmuted." : "Notifications muted.",
    );
  }, [conversations, handleToggleConversationSetting]);

  const handleArchiveConversation = useCallback((conversationId: string) => {
    handleToggleConversationSetting(conversationId, { isArchived: true }, "Chat archived.");
  }, [handleToggleConversationSetting]);

  const handleDeleteConversation = useCallback(async (conversationId: string) => {
    if (blockDemoMutation("Chat deletion disabled")) return;
    try {
      await deleteConversationApi(conversationId);
      setConversations((prev) => prev.filter((conversation) => conversation.id !== conversationId));
      if (selectedConversationId === conversationId) {
        setSelectedConversationId(null);
        setMessages([]);
        removeConversationParam(searchParams, setSearchParams);
      }
      toast.success("Chat removed from your list.", CHAT_TOAST_OPTIONS);
    } catch {
      toast.error("Could not remove that chat.", CHAT_TOAST_OPTIONS);
    }
  }, [blockDemoMutation, searchParams, selectedConversationId, setSearchParams]);

  const handleSearchInChat = useCallback(async () => {
    const input = await zfPrompt({
      title: "Search Chat",
      label: "Filter messages in this conversation",
      defaultValue: chatSearchTerm,
      confirmText: "Search",
      icon: Search,
    });
    if (input === null) return;
    setChatSearchTerm(input.trim());
    if (input.trim()) {
      toast.success(`Filtering messages for "${input.trim()}".`, CHAT_TOAST_OPTIONS);
    }
  }, [chatSearchTerm]);

  const handleToggleArchivedView = useCallback(() => {
    setShowArchived((prev) => !prev);
    setSelectedConversationId(null);
    setMessages([]);
    setShowInfoPanel(false);
    removeConversationParam(searchParams, setSearchParams);
  }, [searchParams, setSearchParams]);

  const handleToggleStarredView = useCallback(() => {
    setShowStarredOnly((prev) => !prev);
  }, []);

  const handleOpenSidebarSettings = useCallback(() => {
    if (!selectedConversation) {
      toast.info("Open a conversation first to view its chat settings.", CHAT_TOAST_OPTIONS);
      return;
    }
    setShowInfoPanel(true);
  }, [selectedConversation]);

  const handleVoiceCall = useCallback((user: User | undefined | null) => {
    const phone = sanitizePhone(user?.phone);
    if (!phone) {
      toast.info("This employee does not have a phone number on file.", CHAT_TOAST_OPTIONS);
      return;
    }
    window.location.href = `tel:${phone}`;
  }, []);

  const handleVideoCall = useCallback((user: User | undefined | null) => {
    window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
    if (user?.email) {
      toast.success(`Opened a video call room for ${user.name}. Invite them at ${user.email}.`, CHAT_TOAST_OPTIONS);
    }
  }, []);

  const handleEmailUser = useCallback((user: User | undefined | null) => {
    if (!user?.email) {
      toast.info("This employee does not have an email address on file.", CHAT_TOAST_OPTIONS);
      return;
    }
    window.location.href = `mailto:${encodeURIComponent(user.email)}`;
  }, []);

  useEffect(() => {
    const openNewChat = () => {
      setNewChatTab("direct");
      setShowNewChatDialog(true);
    };
    window.addEventListener("zodo:chats-new", openNewChat);
    return () => window.removeEventListener("zodo:chats-new", openNewChat);
  }, []);


  /* ---------- Planora presentation ---------- */
  useEffect(() => {
    setShowAllFiles(false);
  }, [selectedConversationId]);

  const toggleInfoPanel = useCallback(() => {
    const next = !showInfoPanel;
    setShowInfoPanel(next);
    setInfoDrawer(next);
  }, [showInfoPanel]);

  const closeInfoPanel = useCallback(() => {
    setShowInfoPanel(false);
    setInfoDrawer(false);
  }, []);

  const openNewChat = useCallback((tab: "direct" | "group") => {
    setNewChatTab(tab);
    setShowNewChatDialog(true);
  }, []);

  const openDirectChat = useCallback((user: User) => {
    const existing = conversations.find(
      (conversation) => conversation.type === "direct" && conversation.participants.some((participant) => participant.id === user.id),
    );
    if (existing) {
      handleSelectConversation(existing);
      return;
    }
    handleCreateDirectChat(user);
  }, [conversations, handleCreateDirectChat, handleSelectConversation]);

  const meId = currentUser?.id || "";
  const counts = useMemo(() => ({
    all: visibleConversations.length,
    unread: visibleConversations.filter((conversation) => conversation.unreadCount > 0).length,
    groups: visibleConversations.filter((conversation) => conversation.type === "group").length,
  }), [visibleConversations]);

  const listed = useMemo(() => {
    const term = listQuery.trim().toLowerCase();
    return visibleConversations
      .filter((conversation) => {
        if (listFilter === "unread") return conversation.unreadCount > 0;
        if (listFilter === "groups") return conversation.type === "group";
        return true;
      })
      .filter((conversation) => {
        if (!term) return true;
        const people = conversation.participants.map((participant) => `${participant.name} ${participant.company || ""}`).join(" ");
        return `${titleOf(conversation, meId)} ${people} ${conversation.lastMessage?.content || ""}`.toLowerCase().includes(term);
      })
      .sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned) || b.updatedAt.getTime() - a.updatedAt.getTime());
  }, [listFilter, listQuery, meId, visibleConversations]);

  if (loading || !currentUser) {
    return (
      <div className="pl-tpl pchat chat-reference-page">
        <div className="main quick settled">
          <div className="pchat-page">
            <PageHead title="Team Chats" eyebrow="Communication" sub="Loading your conversations…" />
            <Card className="pchat-state">
              <Empty icon="chat" title="Loading chat…" />
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const chat = selectedConversation;
  const person = otherOf(chat, meId);
  const isGroup = chat?.type === "group";
  const online = directoryUsers.filter((user) => user.status === "online");
  const unreadTotal = conversations.reduce((total, conversation) => total + (conversation.id === selectedConversationId ? 0 : conversation.unreadCount || 0), 0);
  const allAttachments = messages.flatMap((message) => (message.attachments || []).map((attachment) => ({ ...attachment, at: message.timestamp })));
  const sharedImages = allAttachments.filter((attachment) => attachment.type === "image");
  const shownFiles = showAllFiles ? allAttachments : allAttachments.slice(-4).reverse();
  const starredCount = chat ? (starredMessageIds[chat.id] || []).length : 0;
  const showList = !isMobile || !chat;
  const showPane = !isMobile || !!chat;
  const withInfo = wide && showInfoPanel && !!chat;
  const drawerOpen = !wide && showInfoPanel && infoDrawer && !!chat;
  const chatProperty = chat && !isGroup ? propertyOf(person) : null;

  const pageSub = showArchived
    ? `${conversations.length} archived chat${conversations.length === 1 ? "" : "s"}`
    : unreadTotal
      ? `${unreadTotal} unread message${unreadTotal === 1 ? "" : "s"} across crews, clients and the office`
      : online.length
        ? `${online.length} teammate${online.length === 1 ? "" : "s"} online right now`
        : "Internal and client conversations in one secure workspace.";

  const pageMenu = [
    { label: "New group chat", icon: "users", run: () => openNewChat("group") },
    { label: showArchived ? "Show active chats" : "Archived chats", icon: showArchived ? "inbox" : "archive", run: handleToggleArchivedView },
    { label: showStarredOnly ? "Show all messages" : "Starred messages", icon: "star", run: handleToggleStarredView },
    {
      label: "Chat settings",
      icon: "gear",
      run: () => {
        handleOpenSidebarSettings();
        if (selectedConversation) setInfoDrawer(true);
      },
    },
  ];

  const details = chat ? (
    <>
      <div className="ms-info-top rv" style={{ "--i": 0 } as CSSProperties}>
        {isGroup ? (
          <span className="pchat-group-ic"><Icon name="users" size={30} /></span>
        ) : (
          <ChatAvatar user={person} size={72} />
        )}
        <strong>{titleOf(chat, meId)}</strong>
        <small>
          {isGroup
            ? `${chat.participants.length} member${chat.participants.length === 1 ? "" : "s"}`
            : [person?.role, person?.company].filter(Boolean).join(" · ") || "Employee"}
        </small>
        {!isGroup && person ? (
          <span className={cx("chip sm", person.status === "online" ? "green" : person.status === "away" ? "amber" : person.status === "busy" ? "red" : "muted")}>
            <span className="chip-dot" />
            {statusLabel(person)}
          </span>
        ) : null}
      </div>

      {!isGroup && person ? (
        <div className="ms-info-acts rv" style={{ "--i": 1 } as CSSProperties}>
          <button type="button" className="btn soft sm" onClick={() => handleVoiceCall(person)}>
            <Icon name="phone" size={15} /> Call
          </button>
          <button type="button" className="btn soft sm" onClick={() => handleVideoCall(person)}>
            <Icon name="video" size={15} /> Video
          </button>
          <button type="button" className="btn soft sm" onClick={() => handleEmailUser(person)}>
            <Icon name="mail" size={15} /> Email
          </button>
        </div>
      ) : null}

      {chatProperty ? (
        <div className="pchat-property rv" style={{ "--i": 2 } as CSSProperties}>
          <img src={houseFor(chat.id)} alt="" loading="lazy" />
          <div>
            <small>Property</small>
            <strong>{chatProperty}</strong>
            {person?.location ? <span>{person.location}</span> : null}
          </div>
          <span className="chip sm blue">Client</span>
        </div>
      ) : null}

      {isGroup ? (
        <>
          <p className="ms-info-sec rv" style={{ "--i": 2 } as CSSProperties}>Members · {chat.participants.length}</p>
          <ul className="ms-files pchat-members rv" style={{ "--i": 3 } as CSSProperties}>
            {chat.participants.map((member) => (
              <li key={member.id}>
                <ChatAvatar user={member} size={34} />
                <span>
                  <strong>{member.name}</strong>
                  <small>{[member.role, statusLabel(member)].filter(Boolean).join(" · ")}</small>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : person ? (
        <dl className="ms-info-list rv" style={{ "--i": 3 } as CSSProperties}>
          <div>
            <dt>Email</dt>
            <dd>{person.email}</dd>
          </div>
          {person.phone ? (
            <div>
              <dt>Phone</dt>
              <dd>{person.phone}</dd>
            </div>
          ) : null}
          {person.company && !chatProperty ? (
            <div>
              <dt>Department</dt>
              <dd>{person.company}</dd>
            </div>
          ) : null}
          {person.location && !chatProperty ? (
            <div>
              <dt>Location</dt>
              <dd>{person.location}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {sharedImages.length ? (
        <>
          <p className="ms-info-sec rv" style={{ "--i": 4 } as CSSProperties}>Site photos · {sharedImages.length}</p>
          <div className="pchat-photos rv" style={{ "--i": 4 } as CSSProperties}>
            {sharedImages.slice(-6).reverse().map((image) => (
              <button key={image.id} type="button" onClick={() => handleDownloadAttachment(image.id)} aria-label={`Open ${image.name}`}>
                <img src={image.preview || image.url} alt={image.name} loading="lazy" />
              </button>
            ))}
          </div>
        </>
      ) : null}

      <p className="ms-info-sec rv" style={{ "--i": 5 } as CSSProperties}>
        Shared files{allAttachments.length ? ` · ${allAttachments.length}` : ""}
      </p>
      {allAttachments.length ? (
        <ul className="ms-files rv" style={{ "--i": 5 } as CSSProperties}>
          {shownFiles.map((attachment) => (
            <li key={attachment.id}>
              <span>
                <Icon name={attachment.type === "image" ? "image" : "file"} size={16} />
              </span>
              <span>
                <strong>{attachment.name}</strong>
                <small>{[attachment.size, ago(attachment.at.getTime(), now)].filter(Boolean).join(" · ")}</small>
              </span>
              <button type="button" className="icon-btn sm" onClick={() => handleDownloadAttachment(attachment.id)} aria-label={`Download ${attachment.name}`}>
                <Icon name="download" size={16} />
              </button>
            </li>
          ))}
          {allAttachments.length > 4 ? (
            <li className="pchat-more">
              <button type="button" onClick={() => setShowAllFiles((value) => !value)}>
                {showAllFiles ? "Show fewer" : `Show all ${allAttachments.length}`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="pchat-none rv" style={{ "--i": 5 } as CSSProperties}>Estimates, photos and documents shared here show up in this list.</p>
      )}

      <p className="ms-info-sec rv" style={{ "--i": 6 } as CSSProperties}>Chat settings</p>
      <div className="pchat-settings rv" style={{ "--i": 6 } as CSSProperties}>
        <MenuItem icon="star" active={showStarredOnly} onClick={handleToggleStarredView}>
          Starred messages{starredCount ? ` · ${starredCount}` : ""}
        </MenuItem>
        <MenuItem icon="pin" active={!!chat.isPinned} onClick={() => handlePinConversation(chat.id)}>
          Pin chat
        </MenuItem>
        <MenuItem icon="bell" active={!!chat.isMuted} onClick={() => handleMuteConversation(chat.id)}>
          Mute notifications
        </MenuItem>
        <MenuItem icon="archive" onClick={() => handleArchiveConversation(chat.id)}>
          Archive chat
        </MenuItem>
        <MenuItem icon="trash" tone="danger" onClick={() => handleDeleteConversation(chat.id)}>
          Delete chat
        </MenuItem>
      </div>
    </>
  ) : null;

  return (
    <div className={cx("pl-tpl pchat chat-reference-page", isMobile && chat && "thread-open")}>
      <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32 } as CSSProperties}>
        <div className="pchat-page">
          <PageHead title="Team Chats" eyebrow="Communication" sub={pageSub}>
            <Menu items={pageMenu} icon="sliders" label="Chat views" className="pchat-page-menu" />
          </PageHead>

          <div className={cx("ms pchat-grid", withInfo && "with-info")}>
            {showList ? (
              <Card className="ms-list pchat-list" d={0}>
                {showArchived || showStarredOnly ? (
                  <div className="pchat-mode rv" style={{ "--i": 0 } as CSSProperties}>
                    <Icon name={showArchived ? "archive" : "star"} size={15} />
                    <span>{showArchived && showStarredOnly ? "Archived · starred" : showArchived ? "Archived chats" : "Chats with starred messages"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (showArchived) handleToggleArchivedView();
                        if (showStarredOnly) handleToggleStarredView();
                      }}
                    >
                      Back to all
                    </button>
                  </div>
                ) : null}

                {online.length ? (
                  <div className="ms-online rv" style={{ "--i": 0 } as CSSProperties}>
                    <small>Online now</small>
                    <div className="ms-online-row">
                      {online.map((user, index) => (
                        <button key={user.id} type="button" onClick={() => openDirectChat(user)} style={{ "--i": index } as CSSProperties} title={user.name}>
                          <ChatAvatar user={user} size={40} />
                          <span>{firstName(user.name)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <SearchInput value={listQuery} onChange={setListQuery} placeholder="Search conversations..." className="rv ms-search" />
                <Segmented
                  size="sm"
                  className="rv pchat-filter"
                  label="Filter chats"
                  value={listFilter}
                  onChange={setListFilter}
                  items={[
                    { value: "all", label: "All", count: counts.all },
                    { value: "unread", label: "Unread", count: counts.unread },
                    { value: "groups", label: "Groups", count: counts.groups },
                  ]}
                />

                <ul className="ms-convs">
                  {listed.map((conversation, index) => {
                    const other = otherOf(conversation, meId);
                    const name = titleOf(conversation, meId);
                    const last = conversation.lastMessage;
                    const unread = conversation.id === selectedConversationId ? 0 : conversation.unreadCount || 0;
                    const property = conversation.type === "direct" ? propertyOf(other) : null;
                    const lastText = last
                      ? `${last.senderId === meId ? "You: " : conversation.type === "group" && last.senderName ? `${firstName(last.senderName)}: ` : ""}${
                          last.content || ((last.attachments || []).length ? `📎 ${last.attachments?.[0]?.name || "Attachment"}` : "")
                        }`
                      : conversation.type === "group"
                        ? `${conversation.participants.length} members`
                        : "No messages yet";
                    const rowMenu = [
                      { label: conversation.isPinned ? "Unpin" : "Pin chat", icon: "pin", run: () => handlePinConversation(conversation.id) },
                      { label: conversation.isMuted ? "Unmute" : "Mute", icon: "bell", run: () => handleMuteConversation(conversation.id) },
                      "divider",
                      { label: "Delete", icon: "trash", tone: "danger", run: () => handleDeleteConversation(conversation.id) },
                    ];
                    return (
                      <li key={conversation.id} style={{ "--i": index } as CSSProperties} className="pchat-conv-li">
                        <button
                          type="button"
                          className={cx("ms-conv", conversation.id === selectedConversationId && "on", unread && "unread")}
                          onClick={() => handleSelectConversation(conversation)}
                          aria-current={conversation.id === selectedConversationId ? "true" : undefined}
                        >
                          {conversation.type === "group" ? (
                            <span className="pchat-group-ic sm"><Icon name="users" size={19} /></span>
                          ) : (
                            <ChatAvatar user={other} size={44} />
                          )}
                          <span className="ms-conv-main">
                            <span className="ms-conv-top">
                              <strong>
                                {name}
                                {conversation.isPinned ? <Icon name="pin" size={12} className="pchat-flag" /> : null}
                                {conversation.isMuted ? <Icon name="bell" size={12} className="pchat-flag muted" /> : null}
                              </strong>
                              <time>{last ? ago(last.timestamp.getTime(), now) : ""}</time>
                            </span>
                            <span className="ms-conv-bot">
                              <small>{lastText}</small>
                              {unread ? <em aria-label={`${unread} unread`}>{unread}</em> : null}
                            </span>
                            {property ? (
                              <span className="pchat-job">
                                <img src={houseFor(conversation.id)} alt="" loading="lazy" />
                                <span>{property}</span>
                              </span>
                            ) : null}
                          </span>
                        </button>
                        <span className="pchat-conv-menu">
                          <Menu items={rowMenu} size={16} label={`Actions for ${name}`} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {!listed.length ? (
                  listQuery ? (
                    <Empty icon="search" title={`No chats match “${listQuery}”`} body="Try a teammate, client or property name." />
                  ) : (
                    <Empty
                      icon="chat"
                      title={showArchived ? "No archived chats" : "No conversations found"}
                      body={showArchived ? "Archived chats show up here." : "Start a new chat to get going."}
                    />
                  )
                ) : null}
              </Card>
            ) : null}

            {showPane ? (
              <Card className={cx("ms-chat pchat-thread", chat && (chatSearchTerm || showStarredOnly || chatProperty) && "has-float")} d={80}>
                {chat ? (
                  <>
                    {chatSearchTerm || showStarredOnly || chatProperty ? (
                      <div className="pchat-float">
                    {chatSearchTerm || showStarredOnly ? (
                      <div className="pchat-filterbar">
                        <Icon name={chatSearchTerm ? "search" : "star"} size={14} />
                        <span>
                          {chatSearchTerm ? `Showing messages matching “${chatSearchTerm}”` : "Showing starred messages only"}
                          {` · ${visibleMessages.length}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setChatSearchTerm("");
                            if (showStarredOnly) handleToggleStarredView();
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    ) : null}
                    {chatProperty && !chatSearchTerm && !showStarredOnly ? (
                      <div className="pchat-context">
                        <img src={houseFor(chat.id)} alt="" />
                        <strong>{chatProperty}</strong>
                        <small>{person?.role || "Client"}</small>
                      </div>
                    ) : null}
                      </div>
                    ) : null}
                    <ChatWindow
                      conversation={chat}
                      messages={visibleMessages}
                      currentUser={currentUser}
                      isTyping={false}
                      showInfoPanel={showInfoPanel}
                      onToggleInfoPanel={toggleInfoPanel}
                      onSendMessage={handleSendMessage}
                      onReactMessage={handleReactMessage}
                      onForwardMessage={handleForwardMessage}
                      onStarMessage={handleStarMessage}
                      onEditMessage={handleEditMessage}
                      onDeleteMessage={handleDeleteMessage}
                      onDownloadAttachment={handleDownloadAttachment}
                      onVoiceCall={() => handleVoiceCall(chat.participants.find((user) => user.id !== currentUser.id))}
                      onVideoCall={() => handleVideoCall(chat.participants.find((user) => user.id !== currentUser.id))}
                      onSearchInChat={handleSearchInChat}
                      onArchiveConversation={() => handleArchiveConversation(chat.id)}
                      onPinConversation={() => handlePinConversation(chat.id)}
                      onMuteConversation={() => handleMuteConversation(chat.id)}
                      onDeleteConversation={() => handleDeleteConversation(chat.id)}
                      onNewChat={() => openNewChat("direct")}
                      onBack={isMobile ? () => {
                        setSelectedConversationId(null);
                        setMessages([]);
                        closeInfoPanel();
                        removeConversationParam(searchParams, setSearchParams);
                      } : undefined}
                      isMobile={isMobile}
                    />
                  </>
                ) : (
                  <div className="ms-hello pchat-hello">
                    <span className="pchat-hello-ic"><Icon name="chat" size={30} /></span>
                    <strong>Welcome to Messages</strong>
                    <p>Select a conversation from the left or start a new chat to begin messaging.</p>
                    <div className="ms-hello-btns">
                      <button type="button" onClick={() => openNewChat("direct")}>Start New Chat</button>
                      <button type="button" onClick={() => openNewChat("group")}>New group</button>
                    </div>
                  </div>
                )}
              </Card>
            ) : null}

            {withInfo ? (
              <Card className="ms-info pchat-info" d={160} aria-label="Conversation details">
                <div className="pchat-info-head">
                  <span>Details</span>
                  <button type="button" className="icon-btn sm" onClick={closeInfoPanel} aria-label="Close details">
                    <Icon name="close" size={16} />
                  </button>
                </div>
                {details}
              </Card>
            ) : null}
          </div>
          <span className="sr-only" aria-live="polite">
            {unreadTotal ? `${unreadTotal} unread messages` : ""}
          </span>
        </div>
      </div>

      {drawerOpen ? (
        <Drawer open onClose={closeInfoPanel} title="Conversation details" width={380}>
          <div className="pchat-drawer">{details}</div>
        </Drawer>
      ) : null}

      <NewChatDialog
        open={showNewChatDialog}
        onOpenChange={setShowNewChatDialog}
        users={directoryUsers}
        initialTab={newChatTab}
        onCreateDirectChat={handleCreateDirectChat}
        onCreateGroupChat={handleCreateGroupChat}
      />
    </div>
  );
}

/* ============================================================
   Planora helpers
   ============================================================ */
function otherOf(conversation: Conversation | null, meId: string): User | null {
  if (!conversation) return null;
  return conversation.participants.find((participant) => participant.id !== meId) || conversation.participants[0] || null;
}

function titleOf(conversation: Conversation, meId: string) {
  return conversation.type === "group" ? conversation.name || "Unnamed group" : otherOf(conversation, meId)?.name || conversation.name || "Conversation";
}

function statusLabel(user: User | null) {
  if (!user) return "";
  if (user.status === "online") return "Online";
  if (user.status === "away") return "Away";
  if (user.status === "busy") return "Busy";
  return formatLastSeen(user.lastSeen) || "Offline";
}

function firstName(name: string) {
  return name.split(" ")[0] || name;
}

/** The property a client-side participant is linked to (homeowners, property managers). */
function propertyOf(user: User | null): string | null {
  const company = user?.company?.trim();
  if (!company) return null;
  return PROPERTY_NAME.test(company) || PROPERTY_ROLE.test(user?.role || "") ? company : null;
}

function houseFor(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash + seed.charCodeAt(index)) % 997;
  return HOUSES[hash % HOUSES.length];
}

function ChatAvatar({ user, size }: { user: User | null; size: number }) {
  const name = user?.name || "?";
  return (
    <span className="avatar pchat-av" style={{ width: size, height: size, "--h": hueOf(name), fontSize: Math.max(10, size * 0.36) } as CSSProperties} title={name}>
      {user?.avatar ? <img src={user.avatar} alt="" loading="lazy" /> : initials(name)}
      {user ? <i className={cx("presence", user.status === "online" && "on")} /> : null}
    </span>
  );
}
