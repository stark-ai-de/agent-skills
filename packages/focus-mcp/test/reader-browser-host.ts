import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

export const check: (condition: unknown, message: string) => asserts condition = (
  condition,
  message,
) => {
  if (!condition) {
    throw new Error(message);
  }
};

export const until = (condition: () => boolean, message: string): Promise<boolean> => {
  const deadline = performance.now() + 4000;
  const done = Promise.withResolvers<boolean>();

  const poll = () => {
    if (condition()) {
      done.resolve(true);
    } else if (performance.now() > deadline) {
      done.reject(new Error(message));
    } else {
      setTimeout(poll, 10);
    }
  };

  poll();

  return done.promise;
};

const controls = (doc: Document) => {
  const element = <T extends HTMLElement>(selector: string) => {
    const node = doc.querySelector<T>(selector);
    check(node, `Reader control missing: ${selector}`);

    return node;
  };

  return {
    element,
    status: element("#status"),
    source: element<HTMLTextAreaElement>("#source"),
    preview: element("#preview"),
    apply: element("#apply"),
    retry: element("#retry"),
    copyOriginal: element<HTMLButtonElement>("#copy-original"),
    copyFormatted: element<HTMLButtonElement>("#copy-formatted"),
    manual: element("#manual-copy"),
    field: element<HTMLTextAreaElement>("#copy-field"),
    ratio: element<HTMLInputElement>("#ratio input"),
    minimum: element<HTMLInputElement>("#minimum"),
  };
};

type ToolReply = Awaited<ReturnType<NonNullable<AppBridge["oncalltool"]>>>;

const queueRequests = (host: AppBridge) => {
  const requests: { source: unknown; options: unknown; reply: (value: ToolReply) => void }[] = [];
  host.oncalltool = ({ name, arguments: args }) => {
    check(name === "format_text", "Unexpected Reader tool");
    const response = Promise.withResolvers<ToolReply>();
    requests.push({ source: args?.markdown, options: args?.options, reply: response.resolve });

    return response.promise;
  };

  return requests;
};

type ReaderSession = ReturnType<typeof controls> & {
  host: AppBridge;
  frame: HTMLIFrameElement;
  doc: Document;
  requests: ReturnType<typeof queueRequests>;
  clipboard: Navigator;
  close: () => Promise<void>;
  setLocale: (locale: "en" | "de") => Promise<void>;
};

export const openReader = async (
  width = 706,
  theme: "light" | "dark" = "dark",
): Promise<ReaderSession> => {
  const frame = document.createElement("iframe");
  frame.style.width = `${width}px`;
  document.body.append(frame);
  const child = frame.contentWindow;
  check(child, "Reader iframe unavailable");

  const host = new AppBridge(
    null,
    { name: "Reader test", version: "1" },
    { serverTools: {} },
    { hostContext: { locale: "de-DE", theme } },
  );

  const requests = queueRequests(host);
  const ready = Promise.withResolvers<boolean>();
  host.oninitialized = () => ready.resolve(true);
  await host.connect(new PostMessageTransport(child, child));
  frame.src = "/reader.html";
  await ready.promise;
  const doc = child.document;
  await until(() => doc.documentElement.lang === "de", "Host locale missing");

  return {
    host,
    frame,
    doc,
    requests,
    clipboard: child.navigator,
    ...controls(doc),
    async close(): Promise<void> {
      await host.close();
      frame.remove();
    },
    async setLocale(locale: "en" | "de"): Promise<void> {
      host.setHostContext({ locale });
      await until(() => doc.documentElement.lang === locale, "Host notification barrier timed out");
    },
  };
};

export type Reader = Awaited<ReturnType<typeof openReader>>;
