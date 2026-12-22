import type { Plugin } from "vite-plus";
import type { Rolldown } from "vite-plus/pack";

/**
 * What this fork is called. T3 Code's name and logo are not ours to publish under. The name is
 * swapped while the apps are built, so the source, its message keys and its tests stay as upstream
 * writes them.
 */
export const APP_NAME = "X3 Studio";
/** Where upstream says "T3" alone, as in "Sent to a T3 thread". */
const SHORT_NAME = "X3";

/**
 * T3 Code stays the name of the project, its source, its team, its phone app and its data, and the
 * start of the label by which linked machines know each other: "T3 Code · laptop".
 */
const THIS_APP =
  /(?<!Enjoying |helps |Get |about )T3 Code(?! is open source| source code| collects| problem| app for iPhone| phone app| on your phone|(?<=["'`]T3 Code) · )/gu;
/**
 * T3 Connect, T3 Chat, T3 Tools and the T3 team that reads the feedback are upstream's own.
 * In source, a word can also begin right after the two characters of a line break.
 */
const THIS_APP_SHORT =
  /(?:\b|(?<=\\n))T3(?='s\b| (?:threads?|tools?|home|[Ss]ervers?|process|system footprint|operations|desktop|environments?|backend|could not|requests zero|is installing|recorded|runtime|turn)\b)/gu;
const ARTICLE = /(?:\b|(?<=\\n))(a)(?= X3\b)/giu;
const withAppName = (text: string) =>
  text.replace(THIS_APP, APP_NAME).replace(THIS_APP_SHORT, SHORT_NAME).replace(ARTICLE, "$1n");
/** A translation puts its words in another order, so only the names of others stay. */
const withAppNameTranslated = (text: string) =>
  text
    .replaceAll("T3 Code", APP_NAME)
    .replace(/(?:\b|(?<=\\n))T3\b(?! (?:Connect|Chat|Tools)\b)/gu, SHORT_NAME);

/** The key GT gives a message that is plain text. */
async function messageKey(source: string) {
  const text = new TextEncoder().encode(JSON.stringify({ dataFormat: "MESSAGE_TREE", source }));
  return Buffer.from(await crypto.subtle.digest("SHA-256", text))
    .toString("hex")
    .slice(0, 16);
}

const CATALOG = /[\\/]i18n[\\/]translations[\\/][^\\/]+\.json$/u;
/** Upstream's own look keeps its name beside ours in the list of themes. */
const THEMES = /[\\/]ThemePreviewCircles\.tsx$/u;
/** Here the short name stands alone. */
const ONLY_THE_NAME = /[\\/](?:ThreadDetailsMachineLoad\.tsx|threadRowPreviewThreads\.ts)$/u;

export function webAppName(): Plugin[] {
  return [
    {
      name: "x3:app-name-catalogs",
      apply: "build",
      enforce: "pre",
      transform: {
        filter: { id: CATALOG },
        async handler(code, id) {
          const file = id.replace(/[^\\/]+$/u, "en.json");
          const english = JSON.parse(await this.fs.readFile(file, { encoding: "utf8" }));
          const catalog = JSON.parse(code);
          const rename = id === file ? withAppName : withAppNameTranslated;
          for (const [key, source] of Object.entries(english)) {
            const before = JSON.stringify(source);
            // Only the English says whether a text is about this app.
            if (!(key in catalog) || withAppName(before) === before) continue;
            catalog[key] = JSON.parse(rename(JSON.stringify(catalog[key])));
            // Plain text gets its key while the app runs, from the English with the new name.
            if (typeof source === "string") {
              catalog[await messageKey(withAppName(source))] = catalog[key];
            }
          }
          return { code: JSON.stringify(catalog), map: null };
        },
      },
    },
    {
      name: "x3:app-name",
      apply: "build",
      // After the other message keys are made from the English.
      enforce: "post",
      transform: {
        filter: {
          id: { exclude: [/[\\/]node_modules[\\/]/u, CATALOG, THEMES] },
          code: /(?:\b|\\n)T3\b/u,
        },
        handler: (code, id) => ({
          code: withAppName(
            ONLY_THE_NAME.test(id)
              ? code.replaceAll('"T3"', `"${SHORT_NAME}"`).replaceAll('"t3code"', '"x3studio"')
              : code,
          ),
          map: null,
        }),
      },
      transformIndexHtml: withAppName,
    },
  ];
}

interface Swap {
  readonly file: RegExp;
  readonly from: string;
  readonly to: string;
}

const DESKTOP_SWAPS: ReadonlyArray<Swap> = [
  {
    file: /[\\/]app[\\/]DesktopEnvironment\.ts$/u,
    from: 'const APP_BASE_NAME = "T3 Code";',
    to: `const APP_BASE_NAME = "${APP_NAME}";`,
  },
  {
    file: /[\\/]app[\\/]DesktopEnvironment\.ts$/u,
    from: "displayName: `${APP_BASE_NAME} (${stageLabel})`,",
    to: "displayName: APP_BASE_NAME,",
  },
  // A build that cannot start sends people to its downloads.
  {
    file: /[\\/]app[\\/]DesktopStartupRecovery\.ts$/u,
    from: 'const RELEASES_URL = "https://github.com/pingdotgg/t3code/releases";',
    to: 'const RELEASES_URL = "https://github.com/x3vyx/x3studio/releases";',
  },
  // The desktop's messages get all their keys while it runs, so the name is swapped after that.
  {
    file: /[\\/]i18n[\\/]messages\.ts$/u,
    from: 'export { m, onLocaleChange } from "gt-i18n";',
    to: `import { m as resolve } from "gt-i18n";
export { onLocaleChange } from "gt-i18n";
export const m = (...message) =>
  resolve(...message)
    ?.replaceAll("T3 Code", "${APP_NAME}")
    .replace(/\\bT3 home\\b/gu, "${SHORT_NAME} home")
    .replace(${ARTICLE}, "$1n");`,
  },
];

/**
 * The server's files whose texts reach the screen. Its other texts are for a terminal or an agent,
 * or name the app to a service that knows it as T3 Code.
 */
const SERVER_TEXTS = new RegExp(
  String.raw`[\\/](?:${[
    "cloud/(?:ConnectReachability|relayResponse|selfUpdate)",
    "desktopUpdate/DesktopAppUpdate",
    "device/[A-Z][A-Za-z]+",
    "diagnostics/ProcessDiagnostics",
    "gameStudio/tools/serverConnections",
    "httpResponseErrorGuard",
    "issue/IssueService",
    "mcpApps/McpSignIn",
    "orchestration-v2/(?:Orchestrator|ProviderTurnStartService|PullRequestWatchReactor|RestartContinuation|UserFacingErrors)",
    "orchestration-v2/Adapters/CodexAdapter",
    "peer/(?:PeerLinks|PeerMcpClient|PeerThreadRelay|handoff/ThreadHandoff)",
    "preview/(?:PreviewBrowser|PreviewBrowserHost|PreviewTunnel)",
    "provider/(?:[A-Za-z]+|Drivers/[A-Za-z]+|acp/AntigravityPromptFailure)",
    "speech/http",
    "textGeneration/textGeneratorDrivers",
    "usage/(?:UsageService|cliproxyApi)",
    "workflows/Workflows",
    "contracts/src/(?:agentTools|browserImport|device|editor|managedPolicy|preview|pullRequest)",
    "provider-core/src/server/(?:compatibility|failure|maintenanceResolver)",
    "provider-(?!core|testing)[a-z-]+/src/server/(?:v2/)?(?:adapter|driver|mcpInjection|sdk|status|textGeneration|usageLimits)",
    "shared/src/(?:codexAuthCallback|speechCopy|t3McpToolPresentation|t3McpToolPresentationCopy|usageLimits)",
  ]
    .join("|")
    .replaceAll("/", String.raw`[\\/]`)})\.ts$`,
  "u",
);
/** The whole name alone is how the server introduces itself to a provider. */
const INTRODUCTION = /("T3 Code")/u;

const swapLines = (swaps: ReadonlyArray<Swap>): Rolldown.Plugin => ({
  name: "x3:app-name",
  transform: {
    filter: { id: swaps.map(({ file }) => file) },
    handler(code, id) {
      let result = code;
      for (const { file, from, to } of swaps) {
        if (!file.test(id)) continue;
        if (!result.includes(from)) this.warn(`${id} still says T3 Code: a line has changed.`);
        result = result.replaceAll(from, to);
      }
      return { code: result, map: null };
    },
  },
});

export const desktopAppName = () => swapLines(DESKTOP_SWAPS);
export const serverAppName = (): Rolldown.Plugin => ({
  name: "x3:app-name",
  transform: {
    filter: { id: SERVER_TEXTS, code: /\bT3\b/u },
    handler: (code) => ({
      code: code
        .split(INTRODUCTION)
        .map((part) => (INTRODUCTION.test(part) ? part : withAppName(part)))
        .join(""),
      map: null,
    }),
  },
});
