import type { ApiConfig, ApiHandler, ChatAdapterPartial, MessageHandler, RestMapping } from "../adapters/types";
export type WidgetPosition = "bottom-right" | "bottom-left" | "top-right" | "top-left";
export type ThemeMode = "light" | "dark" | "auto";
/** Theme color tokens, each mapped to a `--mento-*` CSS variable. */
export interface ThemeColors {
    primary: string;
    primaryHover: string;
    background: string;
    assistantBubble: string;
    userBubble: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    success: string;
    welcomeBg: string;
    welcomeText: string;
    inputBg: string;
    linkSecondary: string;
}
export interface ThemeConfig {
    /** `light` (default), `dark`, or `auto` (follows `prefers-color-scheme`). */
    mode?: ThemeMode;
    /** Overrides for individual theme color tokens. */
    colors?: Partial<ThemeColors>;
    /** Arbitrary CSS custom properties applied to the widget host element. */
    cssVariables?: Record<string, string>;
    /** Font stack used inside the widget. Defaults to Source Sans 3 with system fallbacks. */
    fontFamily?: string;
}
export interface BrandingConfig {
    /** Organization name displayed in default copy. */
    organization?: string;
    /** Text next to the logo in the header (defaults to `title`). */
    brandName?: string;
    /** Grouping text under the brand name (informational, used in default copy). */
    tagline?: string;
    /** Welcome screen heading. */
    welcomeTitle?: string;
    /** Welcome screen introductory text. */
    description?: string;
    /** Footer text (when the footer is rendered). */
    footer?: string;
    /** Text/initials shown in the header and message avatar when no logo URL is set. */
    logoText?: string;
    /** Image URL/data URL for the header logo. */
    logoUrl?: string;
    /** Label shown above visitor messages. */
    userLabel?: string;
    /** Label shown above assistant messages and exported transcripts. */
    assistantLabel?: string;
    /** Privacy policy URL linked from the lead capture form. */
    privacyPolicyUrl?: string;
}
export interface WelcomeConfig {
    /** Greeting shown at the top of the welcome screen (short alias: `welcomeMessage`). */
    message?: string;
    /** Supporting paragraph under the greeting. */
    intro?: string;
    /** Heading above the starter questions. */
    exploreHeading?: string;
    /** Suggested conversation starters. Set to `[]` to hide the welcome screen. */
    starters?: string[];
}
export interface TopicConfig {
    id: string;
    title: string;
    /** One of the built-in Lucide icon names (LuGraduationCap, LuBookOpen, …) or omitted. */
    icon?: string;
    /** Message sent when the topic is clicked. */
    message: string;
}
export interface HelpTipConfig {
    enabled: boolean;
    title: string;
    text: string;
    durationMs: number;
    /** Persist dismissal in localStorage so the nudge is shown only once per browser. */
    oncePerBrowser: boolean;
}
export interface LauncherConfig {
    /** Show the floating launcher button (default `true`). */
    enabled?: boolean;
    ariaLabel?: string;
    /** Tooltip text shown on hover/focus. */
    tooltip?: string;
    /** Launcher image URL (defaults to the bundled assistant icon). */
    imageUrl?: string;
    /** Image shown on hover (defaults to the bundled animated icon). */
    hoverImageUrl?: string;
    /** One-time "Need help?" nudge shown above the launcher. */
    helpTip?: Partial<HelpTipConfig> | boolean;
}
export interface DimensionsConfig {
    /** Expanded (default) window width. Numbers are treated as pixels. */
    width?: number | string;
    height?: number | string;
    /** Compact window width/height used when minimized. */
    compactWidth?: number | string;
    compactHeight?: number | string;
}
export interface FeatureToggles {
    /** Enable the file attachment picker in the composer. */
    attachments?: boolean;
    emojiPicker?: boolean;
    /** Web Speech API dictation button (when supported by the browser). */
    voiceInput?: boolean;
    /** Notification/send sounds and the mute menu item. */
    sound?: boolean;
    /** Answer feedback (thumbs up/down) controls. */
    feedback?: boolean;
    /** Contact/lead capture form and its trigger handling. */
    leadCapture?: boolean;
    /** "Download conversation" menu item. */
    downloadTranscript?: boolean;
    /** "New chat" button in the header. */
    newChat?: boolean;
    /** Minimize/maximize button in the header. */
    minimize?: boolean;
    /** Persist messages in localStorage across page loads. */
    persistence?: boolean;
    /** Use session APIs (`createSession`/`restoreSession`/`endSession`) from the adapter. */
    sessions?: boolean;
    /** Report link clicks from assistant answers. */
    linkClickTracking?: boolean;
    /** Maximum characters accepted in the composer (default 10000). */
    maxLength?: number;
}
export interface FileAttachmentConfig {
    enabled?: boolean;
    /** `accept` attribute for the file input, e.g. `".pdf,.docx,image/*"`. */
    accept?: string;
    /** Maximum accepted file size in bytes. */
    maxSizeBytes?: number;
    /** Called when the visitor selects a valid file. */
    onAttach?: (file: File) => void;
}
export interface EndpointsConfig {
    /** Chat endpoint (SSE or JSON depending on adapter). Default `/api/chat-bot`. */
    chat?: string;
    /** Session endpoint base. Default `/api/session`. */
    session?: string;
    /** Lead capture endpoint. Default `/api/lead`. */
    lead?: string;
    /** Feedback endpoint. Default `/api/feedback`. */
    feedback?: string;
    /** Analytics endpoint. Default `/api/events`. */
    analytics?: string;
    /** Link-click tracking endpoint. Default `/api/link-click`. */
    linkClick?: string;
}
export interface AuthConfig {
    /** Static bearer token. Prefer `getToken` for short-lived tokens; never ship permanent secrets. */
    token?: string;
    /** Resolve a token at request time (e.g. from your session/token endpoint). */
    getToken?: () => string | null | undefined | Promise<string | null | undefined>;
    /** Header name used for the token (default `Authorization`). */
    header?: string;
    /** Token prefix/scheme (default `Bearer`). Set to `""` to send the raw token. */
    scheme?: string;
    /** Extra headers merged into every adapter request. */
    headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
    /** `fetch` credentials mode (default `same-origin`). */
    credentials?: RequestCredentials;
}
export interface AnalyticsConfig {
    /** Enable analytics event reporting (default `true`). */
    enabled?: boolean;
    /** Overrides `endpoints.analytics`. */
    endpoint?: string;
    /** Optional callback invoked for every widget analytics event. */
    onEvent?: (eventName: string, params?: Record<string, string | number | boolean>) => void;
}
export interface StorageConfig {
    /**
     * Namespace used for localStorage/sessionStorage keys. The default namespace
     * `"default"` preserves the legacy `chat_messages` / `mc_conversation_id` keys.
     * Set a unique namespace when running multiple independent widget instances.
     */
    namespace?: string;
}
export interface ErrorsConfig {
    /** Shown as an assistant message when a chat request fails. */
    connectionMessage?: string;
    /** Shown when the server reports the stored conversation has ended (HTTP 409). */
    sessionEndedMessage?: string;
    /** Appended to a partially streamed answer that failed. */
    interruptedSuffix?: string;
}
export interface WidgetEventDetail {
    instanceId: string;
}
export interface WidgetOpenEventDetail extends WidgetEventDetail {
}
export interface WidgetCloseEventDetail extends WidgetEventDetail {
}
export interface WidgetMessageSentDetail extends WidgetEventDetail {
    message: {
        id: string;
        role: "user";
        content: string;
        timestamp: string;
    };
    via: "input" | "suggestion" | "clarify" | "consent";
}
export interface WidgetMessageReceivedDetail extends WidgetEventDetail {
    message: {
        id: string;
        role: "assistant";
        content: string;
        timestamp: string;
        suggestions?: string[];
        courses?: unknown;
        clarify?: unknown;
        consent?: unknown;
        path?: unknown;
    };
    conversationId?: string | null;
}
export interface WidgetConversationStartedDetail extends WidgetEventDetail {
    conversationId: string;
}
export interface WidgetConversationEndedDetail extends WidgetEventDetail {
    conversationId: string;
}
export interface WidgetErrorDetail extends WidgetEventDetail {
    error: unknown;
    message: string;
    source: "chat" | "lead" | "feedback" | "session" | "adapter" | "unknown";
}
export interface EventsConfig {
    onOpen?: (detail: WidgetOpenEventDetail) => void;
    onClose?: (detail: WidgetCloseEventDetail) => void;
    onMessageSent?: (detail: WidgetMessageSentDetail) => void;
    onMessageReceived?: (detail: WidgetMessageReceivedDetail) => void;
    onConversationStarted?: (detail: WidgetConversationStartedDetail) => void;
    onConversationEnded?: (detail: WidgetConversationEndedDetail) => void;
    onError?: (detail: WidgetErrorDetail) => void;
}
export type WidgetEventName = "open" | "close" | "message-sent" | "message-received" | "conversation-started" | "conversation-ended" | "error";
export declare const WIDGET_DOM_EVENT_PREFIX = "chatbot";
/** DOM CustomEvent name dispatched on the widget host element, e.g. `chatbot:open`. */
export declare function widgetDomEventName(event: WidgetEventName): string;
export interface ChatbotWidgetConfig {
    /** Instance identifier (also used in event details and default namespace hints). */
    id?: string;
    /** Chatbot/assistant title shown in the header (default `"Mento"`). */
    title?: string;
    /** Header status/subtitle line (default `"AI Training Advisor · Online"`). */
    subtitle?: string;
    /** Welcome screen greeting (short alias for `welcome.message`). */
    welcomeMessage?: string;
    /** Composer placeholder text (default `"Type your message..."`). */
    placeholder?: string;
    /** Shortcut for `endpoints.chat` (e.g. `https://api.example.com/chat`). */
    apiUrl?: string;
    /** Identifier exposed to API templates as `{{botId}}` (falls back to `id`). */
    botId?: string;
    /** Built-in HTTP API integration (Approach 1). */
    apiConfig?: ApiConfig;
    /** Custom async API handler integration (Approach 2). */
    apiHandler?: ApiHandler;
    /** Logo image URL/data URL (shortcut for `branding.logoUrl`). */
    logoUrl?: string;
    endpoints?: EndpointsConfig;
    auth?: AuthConfig;
    /** Theme mode shorthand (`"light" | "dark" | "auto"`) or a theme object. */
    theme?: ThemeMode | ThemeConfig;
    /** Widget corner position (default `"bottom-right"`). */
    position?: WidgetPosition;
    /** Start with the chat window open (default `false`). */
    initialOpen?: boolean;
    dimensions?: DimensionsConfig;
    branding?: BrandingConfig;
    welcome?: WelcomeConfig;
    topics?: TopicConfig[];
    launcher?: LauncherConfig;
    features?: FeatureToggles;
    /** File attachment configuration (also enable with `features.attachments`). */
    fileAttachments?: FileAttachmentConfig;
    /** Custom backend adapter; any omitted method falls back to the built-in REST adapter. */
    adapter?: ChatAdapterPartial;
    /** Convenience callback for custom message handling. Overrides `adapter.streamChat` when set. */
    onMessage?: MessageHandler;
    /** Request/response mapping overrides for the built-in REST adapter. */
    mapping?: RestMapping;
    /** Event callbacks. Web Component consumers also receive DOM CustomEvents. */
    events?: EventsConfig;
    analytics?: AnalyticsConfig;
    /** Configure automatic session creation/restoration (default `true`). */
    storage?: StorageConfig;
    /** Error message configuration. */
    errors?: ErrorsConfig;
    /** Domains that assistant-rendered links may point to (HTTPS only). Default `["managementconcepts.com"]`. */
    approvedLinkDomains?: string[];
    /** RSA public key (base64 SPKI) used to encrypt lead form payloads in the browser. */
    leadEncryptionPublicKey?: string;
    /** Extra CSS appended to the Shadow DOM stylesheet. */
    customCss?: string;
    /** Stacking order helper applied as `--mento-z-index`. */
    zIndex?: number;
    /** Maximum history turns sent to the backend (default 40). */
    maxHistoryMessages?: number;
    /** Maximum characters per message sent to the backend (default 4000). */
    maxContentLength?: number;
}
export interface ResolvedThemeConfig {
    mode: ThemeMode;
    colors: Partial<ThemeColors>;
    cssVariables: Record<string, string>;
    fontFamily?: string;
}
export interface ResolvedLauncherConfig {
    enabled: boolean;
    ariaLabel: string;
    tooltip: string;
    imageUrl: string;
    hoverImageUrl: string;
    helpTip: HelpTipConfig;
}
export interface ResolvedDimensionsConfig {
    width: string;
    height: string;
    compactWidth: string;
    compactHeight: string;
}
export interface ResolvedBrandingConfig {
    organization: string;
    brandName: string;
    tagline: string;
    welcomeTitle: string;
    description: string;
    footer: string;
    logoText: string;
    logoUrl?: string;
    userLabel: string;
    assistantLabel: string;
    privacyPolicyUrl: string;
}
export interface ResolvedWelcomeConfig {
    intro: string;
    exploreHeading: string;
    starters: string[];
}
export interface ResolvedFeatureToggles {
    attachments: boolean;
    emojiPicker: boolean;
    voiceInput: boolean;
    sound: boolean;
    feedback: boolean;
    leadCapture: boolean;
    downloadTranscript: boolean;
    newChat: boolean;
    minimize: boolean;
    persistence: boolean;
    sessions: boolean;
    linkClickTracking: boolean;
    maxLength: number;
}
export interface ResolvedFileAttachmentConfig {
    accept?: string;
    maxSizeBytes?: number;
    onAttach?: (file: File) => void;
}
export interface ResolvedAnalyticsConfig {
    enabled: boolean;
    endpoint: string;
    onEvent?: (eventName: string, params?: Record<string, string | number | boolean>) => void;
}
export interface ResolvedChatbotConfig {
    id: string;
    title: string;
    subtitle: string;
    welcomeMessage: string;
    placeholder: string;
    botId?: string;
    apiConfig?: ApiConfig;
    apiHandler?: ApiHandler;
    endpoints: Required<EndpointsConfig>;
    auth: AuthConfig;
    theme: ResolvedThemeConfig;
    position: WidgetPosition;
    initialOpen: boolean;
    dimensions: ResolvedDimensionsConfig;
    branding: ResolvedBrandingConfig;
    welcome: ResolvedWelcomeConfig;
    topics: TopicConfig[];
    launcher: ResolvedLauncherConfig;
    features: ResolvedFeatureToggles;
    fileAttachments: ResolvedFileAttachmentConfig;
    adapter?: ChatAdapterPartial;
    onMessage?: MessageHandler;
    mapping?: RestMapping;
    events: EventsConfig;
    analytics: ResolvedAnalyticsConfig;
    storage: Required<StorageConfig>;
    errors: Required<ErrorsConfig>;
    approvedLinkDomains: string[];
    leadEncryptionPublicKey?: string;
    customCss?: string;
    zIndex?: number;
    maxHistoryMessages: number;
    maxContentLength: number;
}
