import { DEFAULT_LAUNCHER_HOVER_IMAGE, DEFAULT_LAUNCHER_IMAGE } from "../assets/generated";
import type { ResolvedChatbotConfig, TopicConfig } from "./types";

export const CHAT_ERROR_MESSAGE =
  "Sorry, I'm having trouble connecting right now. Please try again in a moment.";

export const SESSION_ENDED_MESSAGE =
  "That conversation has ended, so I've started a new chat. Please send your message again.";

export const INTERRUPTED_SUFFIX = "\n\n_(The response was interrupted. Please try again.)_";

export const DEFAULT_TOPICS: TopicConfig[] = [
  { id: "training", title: "Training Courses", icon: "LuGraduationCap", message: "Help me find a training course" },
  { id: "resources", title: "Learning Resources", icon: "LuBookOpen", message: "Show me available learning resources" },
  { id: "account", title: "My Account & Orders", icon: "LuUserRound", message: "I need help with my account and orders" },
  { id: "support", title: "Contact Support", icon: "LuHeadset", message: "I want to contact support" },
];

export const DEFAULT_CONFIG: ResolvedChatbotConfig = {
  id: "default",
  title: "Mento",
  subtitle: "AI Training Advisor · Online",
  welcomeMessage: "Welcome to Management Concepts! I'm Mento, your AI training assistant.",
  placeholder: "Type your message...",
  endpoints: {
    chat: "/api/chat-bot",
    session: "/api/session",
    lead: "/api/lead",
    feedback: "/api/feedback",
    analytics: "/api/events",
    linkClick: "/api/link-click",
  },
  auth: {
    header: "Authorization",
    scheme: "Bearer",
    credentials: "same-origin",
  },
  theme: {
    mode: "light",
    colors: {},
    cssVariables: {},
    fontFamily: undefined,
  },
  position: "bottom-right",
  initialOpen: false,
  dimensions: {
    width: "700px",
    height: "790px",
    compactWidth: "400px",
    compactHeight: "790px",
  },
  branding: {
    organization: "Management Concepts",
    brandName: "Mento",
    tagline: "by Management Concepts",
    welcomeTitle: "Welcome to Management Concepts",
    description:
      "I'm Mento, your AI training assistant. Explore courses for yourself or training for your team.",
    footer: "Powered by Management Concepts",
    logoText: "M",
    logoUrl: undefined,
    userLabel: "You",
    assistantLabel: "Mento",
    privacyPolicyUrl: "https://www.managementconcepts.com/privacy-policy/",
  },
  welcome: {
    intro:
      "I can help you find the right training for your professional goals, explore courses and learning paths, or identify training solutions for your team.",
    exploreHeading: "What would you like to explore?",
    starters: [
      "I'm looking for a Financial Management course.",
      "Help me find the right course for my role.",
      "I need training for my team.",
    ],
  },
  topics: DEFAULT_TOPICS,
  launcher: {
    enabled: true,
    ariaLabel: "Open chat",
    tooltip: "Mento AI Assistant",
    imageUrl: DEFAULT_LAUNCHER_IMAGE,
    hoverImageUrl: DEFAULT_LAUNCHER_HOVER_IMAGE,
    helpTip: {
      enabled: true,
      title: "Need help?",
      text: "Chat with Mento for quick answers and assistance.",
      durationMs: 4000,
      oncePerBrowser: false,
    },
  },
  features: {
    attachments: false,
    emojiPicker: true,
    voiceInput: true,
    sound: true,
    feedback: true,
    leadCapture: true,
    downloadTranscript: true,
    newChat: true,
    minimize: true,
    persistence: true,
    sessions: true,
    linkClickTracking: true,
    maxLength: 10000,
  },
  fileAttachments: {},
  adapter: undefined,
  onMessage: undefined,
  mapping: undefined,
  events: {},
  analytics: {
    enabled: true,
    endpoint: "/api/events",
    onEvent: undefined,
  },
  storage: {
    namespace: "default",
  },
  errors: {
    connectionMessage: CHAT_ERROR_MESSAGE,
    sessionEndedMessage: SESSION_ENDED_MESSAGE,
    interruptedSuffix: INTERRUPTED_SUFFIX,
  },
  approvedLinkDomains: ["managementconcepts.com"],
  leadEncryptionPublicKey: undefined,
  customCss: undefined,
  zIndex: undefined,
  maxHistoryMessages: 40,
  maxContentLength: 4000,
};
