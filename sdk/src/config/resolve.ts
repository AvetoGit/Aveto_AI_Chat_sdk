import { DEFAULT_CONFIG } from "./defaults";
import type {
  ChatbotWidgetConfig,
  ResolvedChatbotConfig,
  ResolvedLauncherConfig,
  ResolvedThemeConfig,
  ThemeConfig,
  ThemeMode,
} from "./types";

type Plain = Record<string, unknown>;

export function isPlainObject(value: unknown): value is Plain {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

/** Deep merge plain objects; arrays and functions are replaced by the patch value. */
export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === undefined) return base;
  if (isPlainObject(base) && isPlainObject(patch)) {
    const out: Plain = { ...base };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      out[key] = deepMerge((base as Plain)[key], value);
    }
    return out as T;
  }
  return patch as T;
}

function toCssSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "number") return `${value}px`;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return `${trimmed}px`;
  return trimmed;
}

function normalizeTheme(theme: ChatbotWidgetConfig["theme"]): ThemeConfig | undefined {
  if (theme === undefined) return undefined;
  if (typeof theme === "string") return { mode: theme as ThemeMode };
  return theme;
}

function normalizeHelpTip(value: Partial<ResolvedLauncherConfig["helpTip"]> | boolean | undefined) {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return { enabled: value };
  return value;
}

/**
 * Merge a partial config with defaults (or an existing resolved config) and
 * normalize shorthand fields into the fully populated resolved shape.
 */
export function resolveConfig(
  input: ChatbotWidgetConfig = {},
  base: ResolvedChatbotConfig = DEFAULT_CONFIG,
  instanceId?: string
): ResolvedChatbotConfig {
  const patch: Record<string, unknown> = { ...input };
  delete patch.theme;
  delete patch.launcher;
  delete patch.welcome;
  delete patch.analytics;

  // Shorthand aliases.
  if (input.apiUrl !== undefined && input.endpoints?.chat === undefined) {
    patch.endpoints = { ...(input.endpoints ?? {}), chat: input.apiUrl };
  }
  if (input.logoUrl !== undefined && input.branding?.logoUrl === undefined) {
    patch.branding = { ...(input.branding ?? {}), logoUrl: input.logoUrl };
  }
  if (input.welcomeMessage !== undefined && input.welcome?.message === undefined) {
    patch.welcome = { ...(input.welcome ?? {}), message: input.welcomeMessage };
  }
  if (input.fileAttachments?.enabled !== undefined && input.features?.attachments === undefined) {
    patch.features = { ...(input.features ?? {}), attachments: input.fileAttachments.enabled };
  }
  if (input.analytics?.endpoint !== undefined && input.endpoints?.analytics === undefined) {
    patch.endpoints = {
      ...((patch.endpoints as Plain | undefined) ?? {}),
      analytics: input.analytics.endpoint,
    };
  }

  let merged = deepMerge(base, patch) as ResolvedChatbotConfig;

  // Theme can be a string shorthand or an object; merge over the base theme.
  const themePatch = normalizeTheme(input.theme);
  const baseTheme: ResolvedThemeConfig = base.theme;
  if (themePatch !== undefined) {
    const { colors, cssVariables, ...rest } = themePatch;
    merged = {
      ...merged,
      theme: {
        ...baseTheme,
        ...rest,
        colors: colors === undefined ? baseTheme.colors : { ...baseTheme.colors, ...colors },
        cssVariables:
          cssVariables === undefined
            ? baseTheme.cssVariables
            : { ...baseTheme.cssVariables, ...cssVariables },
      },
    };
  } else {
    // Keep base object identity semantics but avoid sharing nested mutable refs.
    merged = {
      ...merged,
      theme: {
        ...base.theme,
        colors: { ...base.theme.colors },
        cssVariables: { ...base.theme.cssVariables },
      },
    };
  }

  // Launcher has a nested helpTip that accepts a boolean shorthand.
  const launcherInput = input.launcher;
  const baseLauncher = base.launcher;
  const helpTipPatch = normalizeHelpTip(launcherInput?.helpTip);
  const { helpTip: _ignoredHelpTip, ...launcherRest } = launcherInput ?? {};
  const mergedLauncher = deepMerge(baseLauncher, launcherRest) as ResolvedLauncherConfig;
  merged = {
    ...merged,
    launcher: {
      ...mergedLauncher,
      helpTip: helpTipPatch === undefined ? { ...baseLauncher.helpTip } : { ...baseLauncher.helpTip, ...helpTipPatch },
    },
  };

  // Welcome: `message` maps to top-level `welcomeMessage`.
  const welcomeInput = input.welcome;
  const baseWelcome = base.welcome;
  const { message: welcomeMessageInput, ...welcomeRest } = welcomeInput ?? {};
  merged = {
    ...merged,
    welcomeMessage: welcomeMessageInput ?? input.welcomeMessage ?? base.welcomeMessage,
    welcome: {
      ...baseWelcome,
      ...deepMerge(baseWelcome, welcomeRest),
      starters: welcomeRest.starters ?? baseWelcome.starters,
    },
  };

  // Analytics nested resolution.
  const analyticsInput = input.analytics;
  merged = {
    ...merged,
    analytics: {
      enabled: analyticsInput?.enabled ?? base.analytics.enabled,
      // Endpoint resolution already merged into endpoints.analytics above.
      endpoint: merged.endpoints.analytics,
      onEvent: analyticsInput?.onEvent ?? base.analytics.onEvent,
    },
  };

  // Ensure analytics endpoint reflects endpoints.analytics when explicitly given.
  if (input.endpoints?.analytics !== undefined && input.analytics?.endpoint === undefined) {
    merged.analytics = { ...merged.analytics, endpoint: input.endpoints.analytics };
  }

  // Branding defaults derived from title.
  const branding = { ...merged.branding };
  if (input.title !== undefined && input.branding?.brandName === undefined) {
    branding.brandName = input.title;
  }
  branding.brandName = branding.brandName || merged.title;

  merged = {
    ...merged,
    id: input.id ?? instanceId ?? base.id,
    branding,
    dimensions: {
      width: toCssSize(input.dimensions?.width) ?? base.dimensions.width,
      height: toCssSize(input.dimensions?.height) ?? base.dimensions.height,
      compactWidth: toCssSize(input.dimensions?.compactWidth) ?? base.dimensions.compactWidth,
      compactHeight: toCssSize(input.dimensions?.compactHeight) ?? base.dimensions.compactHeight,
    },
    errors: {
      ...base.errors,
      ...(input.errors ?? {}),
    },
    storage: {
      namespace: input.storage?.namespace ?? base.storage.namespace,
    },
    features: {
      ...merged.features,
      attachments: input.features?.attachments ?? input.fileAttachments?.enabled ?? base.features.attachments,
      maxLength: input.features?.maxLength ?? base.features.maxLength,
    },
    fileAttachments: {
      ...base.fileAttachments,
      ...(input.fileAttachments ?? {}),
    },
  };

  // A custom chat handler implies a custom backend: disable the built-in REST
  // session endpoints unless sessions were explicitly configured.
  const customChatActive = Boolean(
    merged.apiHandler || merged.apiConfig || merged.onMessage || merged.adapter?.streamChat
  );
  const previousCustomChat = Boolean(
    base.apiHandler || base.apiConfig || base.onMessage || base.adapter?.streamChat
  );
  if (customChatActive && !previousCustomChat && input.features?.sessions === undefined) {
    merged = { ...merged, features: { ...merged.features, sessions: false } };
  }

  return merged;
}

/** Merge an update onto an already-resolved config. */
export function updateResolvedConfig(
  current: ResolvedChatbotConfig,
  patch: ChatbotWidgetConfig
): ResolvedChatbotConfig {
  return resolveConfig(patch, current, current.id);
}
