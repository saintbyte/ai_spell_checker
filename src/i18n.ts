const en = {
  menuFix: "✨ Fix spelling & grammar (AI)",
  commandFix: "Fix spelling and grammar in selected text",
  noticeSelectFirst: "Select some text first.",
  noticeBusy: "A check is already running, please wait.",
  errorBaseUrl: "Set the API URL in the plugin settings.",
  errorApiKey: "Set the API key in the plugin settings.",
  errorModel: "Choose a model in the plugin settings (Test button).",
  noticeChecking: "Checking text…",
  noticeFixed: "Text fixed.",
  noticeFixFailed: "Could not check the text: {message}",
  proxyDesktopOnly:
    "Proxy is only supported in the desktop version of Obsidian.",
  detectedPlatform: "Detected: {details}.",
  invalidUrl: "Invalid URL: {url}",
  proxySetupFailed: "Could not use the proxy: {message}",
  requestTimeout: "The request timed out.",
  networkError: "Network error: {message}",
  modelsParseError:
    "Could not parse the server response when loading the model list.",
  modelNotSelectedForTest: "No model selected for the connection test.",
  modelNotSelected: "No model selected. Open the plugin settings.",
  promptNotSet: "The prompt is empty. Open the plugin settings.",
  responseParseError: "Could not parse the server response.",
  emptyResponse: "The server returned an empty response.",
  settingsTitle: "AI Spell Checker",
  interfaceLanguageName: "Interface language",
  interfaceLanguageDesc: "Language of the plugin settings and messages.",
  providerTypeName: "API type",
  providerTypeDesc: "API format: OpenAI-compatible server or OpenRouter.",
  providerOpenAI: "OpenAI-compatible",
  providerOpenRouter: "OpenRouter",
  urlName: "URL",
  urlDesc:
    "Base API URL. For example, https://api.openai.com/v1 or " +
    "https://openrouter.ai/api/v1. The /chat/completions path is appended automatically.",
  apiKeyName: "API key",
  apiKeyDesc:
    "Stored in the plugin's data.json in plain text. Do not use a shared key on someone else's device.",
  proxyName: "Proxy",
  proxyDesc:
    "Optional. HTTP/HTTPS proxy, for example http://127.0.0.1:8080. " +
    "Proxy works only in the desktop version of Obsidian.",
  proxyTestName: "Test proxy",
  proxyTestDesc:
    "Check that the proxy can reach your API endpoint " +
    "(the /models URL of the API base URL, or http://kernel.org if it is empty).",
  proxyTestSuccess: "Proxy works: {url} responded with HTTP {status}.",
  proxyTestFailed: "Proxy test failed: {message}",
  errorProxyUrl: "Set the proxy URL first.",
  textLanguageName: "Text language",
  textLanguageDesc:
    "Language of the text being corrected. Auto keeps the original language.",
  autoDetect: "Auto",
  testName: "Connection test",
  testDesc: "Click Test to verify API access and load the model list.",
  testButton: "Test",
  testRunning: "Testing…",
  testSuccessModels: "Connection successful. Available models: {count}.",
  testSuccessManual:
    "Connection successful. The model list is unavailable, enter the model manually.",
  testFailed: "Connection error: {message}",
  modelSectionHint:
    "Run the Test button to choose a model and configure the prompt.",
  modelName: "Model",
  modelDescList: "Model used for correcting the text.",
  modelDescManual:
    "The server did not return a model list. Enter the model id manually.",
  promptName: "Prompt",
  promptDesc: "System instruction for the model.",
  resetPrompt: "Reset prompt",
  errorCode: "Code",
  footer:
    "Licensed under GNU GPL v3. Select text in the editor, right-click and " +
    "choose “✨ Fix spelling & grammar (AI)”.",
} as const;

export type TranslationKey = keyof typeof en;

const ru: Record<TranslationKey, string> = {
  menuFix: "✨ Исправить ошибки (ИИ)",
  commandFix: "Исправить ошибки в выделенном тексте",
  noticeSelectFirst: "Сначала выделите текст для проверки.",
  noticeBusy: "Проверка уже выполняется, подождите.",
  errorBaseUrl: "Укажите URL API в настройках плагина.",
  errorApiKey: "Укажите API-ключ в настройках плагина.",
  errorModel: "Выберите модель в настройках плагина (кнопка Test).",
  noticeChecking: "Проверка текста…",
  noticeFixed: "Текст исправлен.",
  noticeFixFailed: "Не удалось проверить текст: {message}",
  proxyDesktopOnly:
    "Прокси поддерживается только в десктопной версии Obsidian.",
  detectedPlatform: "Определено: {details}.",
  invalidUrl: "Некорректный URL: {url}",
  proxySetupFailed: "Не удалось использовать прокси: {message}",
  requestTimeout: "Превышено время ожидания запроса.",
  networkError: "Ошибка сети: {message}",
  modelsParseError:
    "Не удалось разобрать ответ сервера при получении списка моделей.",
  modelNotSelectedForTest: "Не выбрана модель для проверки подключения.",
  modelNotSelected: "Не выбрана модель. Откройте настройки плагина.",
  promptNotSet: "Не задан промпт. Откройте настройки плагина.",
  responseParseError: "Не удалось разобрать ответ сервера.",
  emptyResponse: "Сервер вернул пустой ответ.",
  settingsTitle: "AI Spell Checker",
  interfaceLanguageName: "Язык интерфейса",
  interfaceLanguageDesc: "Язык настроек и сообщений плагина.",
  providerTypeName: "Тип API",
  providerTypeDesc: "Формат API: OpenAI-совместимый сервер или OpenRouter.",
  providerOpenAI: "OpenAI-совместимый",
  providerOpenRouter: "OpenRouter",
  urlName: "URL",
  urlDesc:
    "Базовый URL API. Например, https://api.openai.com/v1 или " +
    "https://openrouter.ai/api/v1. Путь /chat/completions добавляется автоматически.",
  apiKeyName: "API-ключ",
  apiKeyDesc:
    "Хранится в data.json плагина в открытом виде. Не используйте общий ключ на чужом устройстве.",
  proxyName: "Прокси",
  proxyDesc:
    "Необязательно. HTTP/HTTPS-прокси, например http://127.0.0.1:8080. " +
    "Прокси работает только в десктопной версии Obsidian.",
  proxyTestName: "Проверить прокси",
  proxyTestDesc:
    "Проверить, что через прокси доступен ваш API " +
    "(URL /models от базового URL API, или http://kernel.org, если он пуст).",
  proxyTestSuccess: "Прокси работает: {url} ответил HTTP {status}.",
  proxyTestFailed: "Ошибка проверки прокси: {message}",
  errorProxyUrl: "Сначала укажите URL прокси.",
  textLanguageName: "Язык текста",
  textLanguageDesc:
    "Язык проверяемого текста. Режим «Авто» сохраняет исходный язык.",
  autoDetect: "Авто",
  testName: "Проверка подключения",
  testDesc:
    "Нажмите Test, чтобы проверить доступ к API и загрузить список моделей.",
  testButton: "Test",
  testRunning: "Проверка…",
  testSuccessModels: "Подключение успешно. Доступно моделей: {count}.",
  testSuccessManual:
    "Подключение успешно. Список моделей недоступен, введите модель вручную.",
  testFailed: "Ошибка подключения: {message}",
  modelSectionHint:
    "Проверьте подключение кнопкой Test, чтобы выбрать модель и настроить промпт.",
  modelName: "Модель",
  modelDescList: "Модель, которая будет использоваться для исправления текста.",
  modelDescManual:
    "Сервер не вернул список моделей. Введите идентификатор модели вручную.",
  promptName: "Промпт",
  promptDesc: "Системная инструкция для модели.",
  resetPrompt: "Сбросить промпт",
  errorCode: "Код",
  footer:
    "Плагин распространяется под лицензией GNU GPL v3. Выделите текст в " +
    "редакторе, нажмите правой кнопкой мыши и выберите «✨ Исправить ошибки (ИИ)».",
};

const dictionaries = { en, ru };

export type Language = keyof typeof dictionaries;
export type UiLanguage = "auto" | Language;

let currentLanguage: Language = "en";

export function detectLanguage(): Language {
  try {
    const view =
      typeof window !== "undefined"
        ? (window as unknown as {
            moment?: { locale?: () => string };
            navigator?: { language?: string };
          })
        : undefined;
    const locale =
      view?.moment?.locale?.() ?? view?.navigator?.language ?? "en";
    return String(locale).toLowerCase().startsWith("ru") ? "ru" : "en";
  } catch {
    return "en";
  }
}

export function resolveLanguage(preference: UiLanguage): Language {
  return preference === "auto" ? detectLanguage() : preference;
}

export function setLanguage(preference: UiLanguage): Language {
  currentLanguage = resolveLanguage(preference);
  return currentLanguage;
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function t(
  key: TranslationKey,
  variables?: Record<string, string | number>
): string {
  const template =
    dictionaries[currentLanguage][key] ?? dictionaries.en[key] ?? key;
  if (!variables) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = variables[name];
    return value === undefined ? match : String(value);
  });
}
