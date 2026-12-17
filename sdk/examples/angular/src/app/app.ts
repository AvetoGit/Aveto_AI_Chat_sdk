import { Component, ElementRef, OnDestroy, AfterViewInit, ViewChild, signal } from "@angular/core";
import {
  init as initChatbotWidget,
  type ChatbotWidgetConfig,
  type ChatbotWidgetInstance,
} from "chatbot-widget-sdk";

const apiBase = (new URLSearchParams(window.location.search).get("api") || "http://localhost:8787").replace(/\/$/, "");

@Component({
  selector: "app-root",
  imports: [],
  templateUrl: "./app.html",
  styleUrl: "./app.css",
})
export class App implements AfterViewInit, OnDestroy {
  @ViewChild("widgetContainer", { static: true }) private widgetContainer!: ElementRef<HTMLDivElement>;

  protected readonly logs = signal<string[]>([]);
  private widget: ChatbotWidgetInstance | null = null;

  ngAfterViewInit(): void {
    const config: ChatbotWidgetConfig = {
      id: "angular-example",
      title: "Mento Demo",
      subtitle: "Angular Standalone · Online",
      welcomeMessage: "Hello from the Angular example! Ask me about leadership training.",
      placeholder: "Ask a question...",
      position: "bottom-right",
      endpoints: {
        chat: `${apiBase}/api/chat-bot`,
        session: `${apiBase}/api/session`,
        lead: `${apiBase}/api/lead`,
        feedback: `${apiBase}/api/feedback`,
        analytics: `${apiBase}/api/events`,
        linkClick: `${apiBase}/api/link-click`,
      },
      theme: {
        mode: "light",
        colors: {
          primary: "#c2410c",
          primaryHover: "#9a3412",
          userBubble: "#c2410c",
        },
      },
      branding: {
        organization: "Demo Organization",
        brandName: "Mento Demo",
        logoText: "D",
      },
      analytics: { enabled: true },
      events: {
        onOpen: (detail) => this.log("widget opened", detail),
        onClose: (detail) => this.log("widget closed", detail),
        onMessageSent: (detail) => this.log("message sent", { content: detail.message.content, via: detail.via }),
        onMessageReceived: (detail) => this.log("message received", { content: detail.message.content }),
        onConversationStarted: (detail) => this.log("conversation started", detail),
        onError: (detail) => this.log("error", { message: detail.message, source: detail.source }),
      },
    };

    this.widget = initChatbotWidget({
      container: this.widgetContainer.nativeElement,
      config,
    });
    this.log("widget initialized", { instanceId: this.widget.id });
  }

  ngOnDestroy(): void {
    this.widget?.destroy();
    this.widget = null;
  }

  protected openWidget(): void {
    this.widget?.open();
  }

  protected closeWidget(): void {
    this.widget?.close();
  }

  protected toggleWidget(): void {
    this.widget?.toggle();
  }

  protected updateTheme(): void {
    this.widget?.updateConfig({
      position: "top-left",
      title: "Updated Angular Demo",
      branding: { brandName: "Updated Angular Demo" },
      theme: { mode: "dark", colors: { primary: "#f97316", primaryHover: "#ea580c" } },
    });
    this.log("config updated: top-left, dark theme, orange primary");
  }

  protected destroyWidget(): void {
    this.widget?.destroy();
    this.widget = null;
    this.log("widget destroyed");
  }

  private log(message: string, detail?: unknown): void {
    const suffix = detail === undefined ? "" : ` ${JSON.stringify(detail)}`;
    const entry = `[${new Date().toLocaleTimeString()}] ${message}${suffix}`;
    this.logs.update((lines) => [entry, ...lines].slice(0, 40));
  }
}
