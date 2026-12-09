# AI Spell Checker for Obsidian

The plugin adds a **“✨ Fix spelling & grammar (AI)”** item to Obsidian's context
menu. Select some text, open the context menu and choose the item — the text is
sent to a language model and the corrected version replaces the selected
fragment.

It supports **OpenAI-compatible APIs** (OpenAI, LM Studio, Ollama, vLLM,
LocalAI and others) and **OpenRouter**. Connection, model and language are
configured in the plugin settings, including optional HTTP/HTTPS proxy support.

## Features

- **“✨ Fix spelling & grammar (AI)”** context menu item, shown only when text is
  selected.
- Command palette entry: **“Fix spelling and grammar in selected text”**.
- Two API types: **OpenAI-compatible** and **OpenRouter**.
- Configurable URL, API key and proxy.
- **Test** button that verifies the connection and loads the model list.
- Model selection after a successful test (or manual input if the server does
  not expose a model list).
- **Text language selection** (Auto plus many languages) that is passed to the
  model so the text is corrected without being translated.
- **Interface language** selection: English, Russian, or Auto (follows Obsidian).
- Customizable system prompt with a sensible default.
- The corrected text automatically replaces the selected fragment.

## Screenshots

![AI Spell Checker context menu](docs/img/Screenshot_20261209_235839.png)

![AI Spell Checker settings](docs/img/Screenshot_20261210_000244.png)

## Installation

### Manually

1. Download or build `main.js`, `manifest.json`, `styles.css`.
2. Create the folder:
   ```
   <your-vault>/.obsidian/plugins/ai-spell-checker/
   ```
3. Copy `main.js`, `manifest.json` and `styles.css` into it.
4. Restart Obsidian (or run “Reload app without saving”).
5. Enable the plugin under **Settings → Community plugins**.

### From source

```bash
npm install
npm run build
```

The bundled `main.js` appears in the project root.

For development with automatic rebuilds:

```bash
npm run dev
```

### Tests

```bash
npm test
```

Tests use Node.js's built-in `node:test` runner (`tests/*.test.ts`). They cover
URL normalization, model list parsing, API error handling, chat response
parsing, the `/models` fallback, HTTP proxy support, localization, default
settings and the context menu behavior. The `obsidian` module is replaced with a
mock when building the tests.

## Configuration

Open **Settings → AI Spell Checker**.

1. **Interface language** — English, Russian, or Auto (follows Obsidian).
2. **API type** — choose `OpenAI-compatible` or `OpenRouter`.
3. **Text language** — Auto or a specific language. Auto keeps the original
   language; choosing a language instructs the model to correct the text in that
   language without translating it.
4. **URL** — base API address:
   - OpenAI: `https://api.openai.com/v1`
   - OpenRouter: `https://openrouter.ai/api/v1`
   - Local servers: for example, `http://localhost:1234/v1`
   The `/chat/completions` path is appended automatically.
5. **API key** — access key for the selected API.
6. **Proxy** — optional, for example `http://127.0.0.1:8080`. HTTP/HTTPS proxies
   are supported. Proxy works only in the desktop version of Obsidian.
7. Click **Test**:
   - on success the model list is loaded and the **Model** and **Prompt** fields
     appear;
   - on failure the reason is shown (invalid key, unreachable URL, etc.).
8. Choose a **Model** and edit the **Prompt** if needed.

### Default prompt

```
You are a professional proofreader. Fix spelling, punctuation, grammar and
wording errors in the user's text. Keep the original meaning, style and
formatting (line breaks, Markdown). Do not add explanations or comments —
return only the corrected text.
```

A language instruction is appended automatically based on the selected
**Text language**.

## Usage

1. Select text in a note.
2. Right-click → **✨ Fix spelling & grammar (AI)**.
3. Wait for the “Text fixed.” notification — the selected fragment is replaced.

You can also run the command from the command palette
(`Ctrl/Cmd + P` → “Fix spelling and grammar in selected text”).

## Privacy and security

- The selected text is sent to the URL configured in the settings. If you use a
  cloud API, the text leaves your device.
- The API key is stored in the plugin's `data.json` in plain text. Do not use a
  shared key on someone else's device.
- For fully local operation, use a local OpenAI-compatible server (LM Studio,
  Ollama, etc.).

## Compatibility

- Obsidian 1.0.0 or newer.
- Proxy: desktop versions only (requires Node.js).
- Without a proxy the plugin also works on mobile Obsidian.

## License

Licensed under the **GNU General Public License v3.0** (GPL-3.0-or-later). See
[LICENSE](LICENSE) for the full text.

---

# AI Spell Checker для Obsidian

Плагин добавляет в контекстное меню Obsidian пункт **«✨ Исправить ошибки (ИИ)»**.
Выделите текст, вызовите меню правой кнопкой мыши и выберите этот пункт — текст
уйдёт в языковую модель, а исправленный вариант заменит выделенный фрагмент.

Поддерживаются **OpenAI-совместимые API** (OpenAI, LM Studio, Ollama, vLLM,
LocalAI и другие) и **OpenRouter**. Подключение, модель и язык настраиваются
в параметрах плагина, в том числе поддерживается HTTP/HTTPS-прокси.

## Возможности

- Пункт **«✨ Исправить ошибки (ИИ)»** в контекстном меню редактора при наличии
  выделенного текста.
- Команда из палитры команд: **«Исправить ошибки в выделенном тексте»**.
- Два типа API: **OpenAI-совместимый** и **OpenRouter**.
- Настройка URL, API-ключа и прокси.
- Кнопка **Test** для проверки подключения и загрузки списка моделей.
- Выбор модели из списка после успешного теста (или ручной ввод, если сервер не
  отдаёт список моделей).
- **Выбор языка текста** (режим «Авто» и множество языков) — язык передаётся
  модели, чтобы текст исправлялся без перевода.
- **Выбор языка интерфейса**: русский, английский или «Авто» (как в Obsidian).
- Настраиваемый системный промпт с готовым значением по умолчанию.
- Исправленный текст автоматически заменяет выделенный фрагмент.

## Скриншоты

![Контекстное меню AI Spell Checker](docs/img/Screenshot_20261209_235839.png)

![Настройки AI Spell Checker](docs/img/Screenshot_20261210_000244.png)

## Установка

### Вручную

1. Скачайте или соберите файлы `main.js`, `manifest.json`, `styles.css`.
2. Создайте папку:
   ```
   <ваш-хранилище>/.obsidian/plugins/ai-spell-checker/
   ```
3. Скопируйте в неё `main.js`, `manifest.json` и `styles.css`.
4. Перезапустите Obsidian (или выполните «Reload app without saving»).
5. Включите плагин в **Настройки → Сторонние плагины**.

### Сборка из исходников

```bash
npm install
npm run build
```

Готовый файл `main.js` появится в корне проекта.

Для разработки с автопересборкой:

```bash
npm run dev
```

### Тесты

```bash
npm test
```

Тесты написаны на встроенном в Node.js раннере `node:test` (`tests/*.test.ts`).
Они покрывают нормализацию URL, разбор списка моделей, обработку ошибок API,
парсинг ответов чата, резервный запрос при отсутствии `/models`, работу через
HTTP-прокси, локализацию, настройки по умолчанию и поведение пункта контекстного
меню. Модуль `obsidian` подменяется моком при сборке тестов.

## Настройка

Откройте **Настройки → AI Spell Checker**.

1. **Язык интерфейса** — русский, английский или «Авто» (как в Obsidian).
2. **Тип API** — выберите `OpenAI-совместимый` или `OpenRouter`.
3. **Язык текста** — «Авто» или конкретный язык. «Авто» сохраняет исходный
   язык; выбранный язык указывает модели исправлять текст на этом языке без
   перевода.
4. **URL** — базовый адрес API:
   - OpenAI: `https://api.openai.com/v1`
   - OpenRouter: `https://openrouter.ai/api/v1`
   - Локальные серверы: например, `http://localhost:1234/v1`
   Путь `/chat/completions` добавляется автоматически.
5. **API-ключ** — ключ доступа к выбранному API.
6. **Прокси** — необязательно, например `http://127.0.0.1:8080`.
   Поддерживаются HTTP/HTTPS-прокси. Прокси работает только в десктопной версии
   Obsidian.
7. Нажмите **Test**:
   - при успехе загружается список моделей и появляются поля **Модель** и
     **Промпт**;
   - при ошибке показывается причина (неверный ключ, недоступный URL и т. п.).
8. Выберите **Модель** и при необходимости отредактируйте **Промпт**.

### Промпт по умолчанию

```
Ты — профессиональный корректор. Исправь орфографические, пунктуационные,
грамматические и смысловые ошибки в тексте пользователя. Сохрани исходный
смысл, стиль и форматирование (переносы строк, Markdown). Не добавляй
пояснений и комментариев — верни только исправленный текст.
```

Инструкция о языке автоматически добавляется к промпту в соответствии с
выбранным **Языком текста**.

## Использование

1. Выделите текст в заметке.
2. Нажмите правой кнопкой мыши → **✨ Исправить ошибки (ИИ)**.
3. Дождитесь уведомления «Текст исправлен» — выделенный фрагмент будет заменён.

Также можно вызвать команду через палитру команд
(`Ctrl/Cmd + P` → «Исправить ошибки в выделенном тексте»).

## Приватность и безопасность

- Выделенный текст отправляется на URL, указанный в настройках. Если вы
  используете облачный API, текст покидает ваше устройство.
- API-ключ сохраняется в файле `data.json` плагина в открытом виде. Не
  используйте плагин с общим ключом на чужом устройстве.
- Для полностью локальной работы используйте локальный OpenAI-совместимый
  сервер (LM Studio, Ollama и др.).

## Совместимость

- Obsidian 1.0.0 и новее.
- Прокси: только десктопные версии (требуется Node.js).
- Без прокси плагин работает и на мобильных версиях Obsidian.

## Лицензия

Проект распространяется под лицензией **GNU General Public License v3.0**
(GPL-3.0-or-later). Полный текст — в файле [LICENSE](LICENSE).
