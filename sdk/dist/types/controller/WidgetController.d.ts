import type { ChatbotWidgetConfig, ResolvedChatbotConfig, WidgetEventName } from "../config/types";
import type { LinkClickPayload, ResolvedAdapter } from "../adapters/types";
import { type EventParams } from "../services/analytics";
import type { WidgetEventDetailMap } from "../context/WidgetContext";
export interface WidgetSnapshot {
    config: ResolvedChatbotConfig;
    adapter: ResolvedAdapter;
    isOpen: boolean;
}
export interface WidgetControllerOptions {
    config?: ResolvedChatbotConfig;
    instanceId?: string;
    /** Host element that receives DOM CustomEvents and theme attributes/variables. */
    host?: HTMLElement | null;
}
type Listener = () => void;
/**
 * Framework-agnostic widget controller. Owns resolved config, the adapter,
 * open/closed state, theme application and event dispatch; React components
 * subscribe to it through `useSyncExternalStore`.
 */
export declare class WidgetController {
    instanceId: string;
    private config;
    private adapter;
    private host;
    private isOpenState;
    private snapshot;
    private listeners;
    private destroyed;
    private appliedStyleKeys;
    private mediaQuery;
    private mediaQueryListener;
    constructor(options?: WidgetControllerOptions);
    subscribe: (listener: Listener) => (() => void);
    getSnapshot: () => WidgetSnapshot;
    getConfig: () => ResolvedChatbotConfig;
    getAdapter: () => ResolvedAdapter;
    setInstanceId(instanceId: string): void;
    isOpen: () => boolean;
    open: () => void;
    close: () => void;
    toggle: () => void;
    /** Merge a partial config patch onto the current config. */
    updateConfig: (patch: ChatbotWidgetConfig) => void;
    /** Replace the resolved config wholesale (used when attributes/property are recombined). */
    replaceConfig: (config: ResolvedChatbotConfig) => void;
    private setResolvedConfigInternal;
    private updateSnapshot;
    emit: <K extends WidgetEventName>(event: K, detail: WidgetEventDetailMap[K]) => void;
    track: (eventName: string, params?: EventParams) => void;
    trackLinkClick: (payload: Omit<LinkClickPayload, "conversation_id"> & {
        conversation_id?: string;
    }) => void;
    /** Apply position/theme attributes and CSS custom properties to the host element. */
    applyHostTheme(): void;
    private syncThemeModeAttribute;
    private applyStyleVariables;
    destroy(): void;
}
export {};
