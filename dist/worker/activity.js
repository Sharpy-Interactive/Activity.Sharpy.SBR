"use strict";
(() => {
  // node_modules/@sharpichka/sdk/dist/core.js
  var LOCALES = ["ru", "en", "uk", "be"];
  var SLUG = /^[a-z][a-z0-9-]{0,63}$/;
  function isSlug(value) {
    return typeof value === "string" && SLUG.test(value) && !/\s/.test(value);
  }
  function record(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    if (![Object.prototype, null].includes(Object.getPrototypeOf(value)))
      return null;
    const keys = Reflect.ownKeys(value);
    if (keys.some((key) => typeof key !== "string" || ["__proto__", "constructor", "prototype"].includes(key)))
      return null;
    for (const key of keys) {
      const d = Object.getOwnPropertyDescriptor(value, key);
      if (!d || !d.enumerable || !("value" in d))
        return null;
    }
    return value;
  }
  function exact(value, required, optional = []) {
    return required.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
  }
  function boundedText(value, maximum, minimum = 0) {
    return typeof value === "string" && value.length >= minimum && value.length <= maximum;
  }
  function utcTime(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value))
      return false;
    const milliseconds = Date.parse(value);
    return Number.isFinite(milliseconds) && new Date(milliseconds).toISOString() === (value.length === 20 ? value.replace("Z", ".000Z") : value);
  }
  function copyJson(value, maxBytes = 65536) {
    let nodes = 0;
    let characters = 0;
    const ancestors = /* @__PURE__ */ new Set();
    function visit(item, depth) {
      if (++nodes > 1e4 || depth > 12)
        throw new Error("invalid_json");
      if (item === null || typeof item === "boolean")
        return item;
      if (typeof item === "number" && Number.isFinite(item))
        return item;
      if (typeof item === "string") {
        characters += item.length;
        if (characters > maxBytes)
          throw new Error("json_limit");
        return item;
      }
      if (typeof item !== "object" || item === null || ancestors.has(item))
        throw new Error("invalid_json");
      ancestors.add(item);
      try {
        if (Array.isArray(item)) {
          if (Object.getPrototypeOf(item) !== Array.prototype || item.length > 2e3 || Reflect.ownKeys(item).length !== item.length + 1)
            throw new Error("invalid_json");
          return Array.from({ length: item.length }, (_, index) => {
            const d = Object.getOwnPropertyDescriptor(item, String(index));
            if (!d || !d.enumerable || !("value" in d))
              throw new Error("invalid_json");
            return visit(d.value, depth + 1);
          });
        }
        const raw = record(item);
        if (!raw)
          throw new Error("invalid_json");
        return Object.fromEntries(Object.entries(raw).map(([key, data]) => {
          if (key.length > 128)
            throw new Error("invalid_json");
          characters += key.length;
          if (characters > maxBytes)
            throw new Error("json_limit");
          return [key, visit(data, depth + 1)];
        }));
      } finally {
        ancestors.delete(item);
      }
    }
    const cloned = visit(value, 0);
    if (new TextEncoder().encode(JSON.stringify(cloned)).length > maxBytes)
      throw new Error("json_limit");
    return cloned;
  }

  // node_modules/@sharpichka/sdk/dist/panel-wire.js
  var encoder = new TextEncoder();
  var idPattern = /^[a-zA-Z0-9_-]{1,64}$/;
  function record2(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
  }
  function exactKeys(value, allowed) {
    return Object.keys(value).every((key) => allowed.includes(key));
  }
  function isReviewedUrl(value) {
    if (typeof value !== "string" || value.length > 2048)
      return false;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !url.hash && url.href === value;
    } catch {
      return false;
    }
  }
  function reviewedUrls(value) {
    if (!Array.isArray(value) || value.length > 20)
      return null;
    const items = Array.from(value);
    return items.every(isReviewedUrl) && new Set(items).size === items.length ? items : null;
  }
  function parseRuntimeNetwork(value) {
    const obj = record(value);
    if (!obj || !exactKeys(obj, ["images", "media", "http"]))
      return null;
    const images = reviewedUrls(obj["images"]);
    const media = reviewedUrls(obj["media"]);
    const rawHttp = obj["http"];
    if (!images || !media || !Array.isArray(rawHttp) || rawHttp.length > 20)
      return null;
    const http = [];
    for (const raw of rawHttp) {
      const item = record(raw);
      if (!item || !exactKeys(item, ["url", "methods"]) || !isReviewedUrl(item["url"]))
        return null;
      const rawMethods = item["methods"];
      if (!Array.isArray(rawMethods) || !rawMethods.length || rawMethods.length > 2)
        return null;
      const methods = Array.from(rawMethods);
      if (!methods.every((method) => method === "GET" || method === "POST") || new Set(methods).size !== methods.length || http.some((existing) => existing.url === item["url"]))
        return null;
      http.push({ url: item["url"], methods });
    }
    return { images, media, http };
  }
  function parseRuntimeView(value, network) {
    let count = 0;
    let characters = 0;
    const buttonIds = /* @__PURE__ */ new Set();
    const stringValue = (raw, max) => {
      if (typeof raw !== "string" || raw.length > max)
        return false;
      characters += raw.length;
      return characters <= 8e3;
    };
    function parse(raw, depth) {
      if (++count > 64 || depth > 6)
        return null;
      const node = record2(raw);
      if (!node)
        return null;
      const type = node["type"];
      if ((type === "text" || type === "heading") && exactKeys(node, ["type", "text"]) && stringValue(node["text"], 1e3)) {
        return { type, text: node["text"] };
      }
      if (type === "stack" || type === "row") {
        if (!exactKeys(node, ["type", "children"]) || !Array.isArray(node["children"]) || node["children"].length > 16)
          return null;
        const children = [];
        for (const entry of node["children"]) {
          const child = parse(entry, depth + 1);
          if (!child)
            return null;
          children.push(child);
        }
        return { type, children };
      }
      if (type === "button") {
        const id = node["id"];
        const disabled = node["disabled"];
        if (!exactKeys(node, ["type", "id", "label", "disabled"]) || typeof id !== "string" || !idPattern.test(id) || /\s/.test(id) || buttonIds.has(id) || !stringValue(node["label"], 128) || disabled !== void 0 && typeof disabled !== "boolean")
          return null;
        buttonIds.add(id);
        return { type, id, label: node["label"], ...disabled === void 0 ? {} : { disabled } };
      }
      if (type === "image" && exactKeys(node, ["type", "url", "alt"]) && typeof node["url"] === "string" && network.images.includes(node["url"]) && stringValue(node["alt"], 256)) {
        return { type, url: node["url"], alt: node["alt"] };
      }
      if (type === "media" && exactKeys(node, ["type", "url", "label"]) && typeof node["url"] === "string" && network.media.includes(node["url"]) && stringValue(node["label"], 128)) {
        return { type, url: node["url"], label: node["label"] };
      }
      return null;
    }
    return parse(value, 0);
  }

  // node_modules/@sharpichka/sdk/dist/activity-worker.js
  var ACTIVITY_WORKER_RUNTIME = Object.freeze({ kind: "hosted-worker-v1" });
  var buttonId = /^[a-zA-Z0-9_-]{1,64}$/;
  function isButtonId(value) {
    return typeof value === "string" && buttonId.test(value) && !/\s/.test(value);
  }
  function copyMessage(value) {
    try {
      return record(copyJson(value));
    } catch {
      return null;
    }
  }
  function parseActivityHostMessage(value) {
    const message = copyMessage(value);
    if (!message)
      return null;
    if (message["kind"] === "init" && exact(message, ["kind", "context"])) {
      const context = record(message["context"]);
      if (!context || !exact(context, ["activityId", "view"]) || !isSlug(context["activityId"]) || !isSlug(context["view"]))
        return null;
      return { kind: "init", context: Object.freeze({ activityId: context["activityId"], view: context["view"] }) };
    }
    if (message["kind"] === "event" && exact(message, ["kind", "id", "action"]) && message["action"] === "press" && isButtonId(message["id"])) {
      return { kind: "event", id: message["id"], action: "press" };
    }
    return null;
  }
  function isActivityNode(node) {
    if (node.type === "media")
      return false;
    return node.type === "stack" || node.type === "row" ? node.children.every(isActivityNode) : true;
  }
  function parseActivityImagePolicy(value) {
    const policy = copyMessage(value);
    if (!policy || !exact(policy, ["images"]))
      return null;
    const network = parseRuntimeNetwork({ images: policy["images"], media: [], http: [] });
    if (!network)
      return null;
    if (network.images.some((url) => {
      const authority = url.slice(8).split(/[/?]/, 1)[0] ?? "";
      const host2 = new URL(url).hostname;
      return authority.includes(":") || authority.includes("%") || !host2.includes(".") || /^[0-9.]+$/.test(host2) || /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|home|lan|arpa|corp|intranet)$/.test(host2) || host2 === "sharpichka.ru" || host2.endsWith(".sharpichka.ru");
    }))
      return null;
    return Object.freeze({ images: Object.freeze([...network.images]) });
  }
  var denyImages = Object.freeze({ images: Object.freeze([]) });
  function imagePolicyOrThrow(input) {
    if (input === void 0)
      return denyImages;
    const policy = parseActivityImagePolicy(input);
    if (!policy)
      throw Error("invalid_activity_image_policy");
    return policy;
  }
  function parseActivityWorkerMessage(value, imagePolicy) {
    const policy = imagePolicy === void 0 ? denyImages : parseActivityImagePolicy(imagePolicy);
    if (!policy)
      return null;
    const message = copyMessage(value);
    if (!message || !exact(message, ["kind", "view"]) || message["kind"] !== "render")
      return null;
    const node = parseRuntimeView(message["view"], { images: [...policy.images], media: [], http: [] });
    return node && isActivityNode(node) ? { kind: "render", view: node } : null;
  }
  function activeButtons(node) {
    const buttons = /* @__PURE__ */ new Set();
    function visit(value) {
      if (value.type === "button" && !value.disabled)
        buttons.add(value.id);
      else if (value.type === "stack" || value.type === "row")
        value.children.forEach(visit);
    }
    visit(node);
    return buttons;
  }
  var ActivityWorkerViewSession = class {
    #context;
    #imagePolicy;
    #state = "waiting";
    #buttons = /* @__PURE__ */ new Set();
    constructor(context, imagePolicy) {
      const message = parseActivityHostMessage({ kind: "init", context });
      if (!message || message.kind !== "init")
        throw new Error("invalid_activity_context");
      this.#context = message.context;
      this.#imagePolicy = imagePolicyOrThrow(imagePolicy);
      Object.freeze(this);
    }
    /** Emit one immutable context, never a user ID, token or scope grant. */
    getInitMessage() {
      if (this.#state === "closed")
        throw new Error("activity_session_closed");
      if (this.#state === "started") {
        this.close();
        throw new Error("duplicate_activity_init");
      }
      this.#state = "started";
      return { kind: "init", context: this.#context };
    }
    /** A null return means no render may enter the host UI. Fail closed even
     * on well-formed messages sent before initialization. */
    receive(value) {
      if (this.#state !== "started") {
        this.close();
        return null;
      }
      const message = parseActivityWorkerMessage(value, this.#imagePolicy);
      if (!message) {
        this.close();
        return null;
      }
      this.#buttons = activeButtons(message.view);
      return message.view;
    }
    /** Only the most recently accepted render can authorize button routing.
     * A host must still validate its own authorization and rate limits. */
    press(id) {
      return this.#state === "started" && this.#buttons.has(id) ? { kind: "event", id, action: "press" } : null;
    }
    isClosed() {
      return this.#state === "closed";
    }
    close() {
      this.#state = "closed";
      this.#buttons.clear();
    }
  };
  var ActivityViewBuilder = class _ActivityViewBuilder {
    #layout;
    #children = [];
    #imagePolicy;
    constructor(layout = "stack", imagePolicy) {
      if (layout !== "stack" && layout !== "row")
        throw new TypeError("invalid_activity_layout");
      this.#layout = layout;
      this.#imagePolicy = imagePolicyOrThrow(imagePolicy);
    }
    addHeading(text2) {
      return this.addNode({ type: "heading", text: text2 });
    }
    addText(text2) {
      return this.addNode({ type: "text", text: text2 });
    }
    addButton(id, label, disabled = false) {
      return this.addNode({ type: "button", id, label, ...disabled ? { disabled } : {} });
    }
    addImage(url, alt) {
      return this.addNode({ type: "image", url, alt });
    }
    addNode(node) {
      const message = parseActivityWorkerMessage({ kind: "render", view: node instanceof _ActivityViewBuilder ? node.build() : node }, this.#imagePolicy);
      if (!message)
        throw new Error("invalid_activity_view");
      if (this.#children.length >= 16)
        throw new Error("activity_view_child_limit");
      this.#children.push(message.view);
      return this;
    }
    build() {
      const message = parseActivityWorkerMessage({ kind: "render", view: { type: this.#layout, children: this.#children } }, this.#imagePolicy);
      if (!message)
        throw new Error("invalid_activity_view");
      return message.view;
    }
  };
  var ActivityWorkerApp = class {
    #port;
    #options;
    #imagePolicy;
    #context = null;
    #buttons = /* @__PURE__ */ new Set();
    #closed = false;
    #handling = false;
    constructor(port, options) {
      if (port.onmessage !== null)
        throw new Error("activity_transport_in_use");
      if (typeof options.onInit !== "function")
        throw new TypeError("activity_init_required");
      this.#port = port;
      this.#options = { ...options };
      this.#imagePolicy = imagePolicyOrThrow(options.imagePolicy);
      port.onmessage = this.#receive;
      Object.freeze(this);
    }
    getContext() {
      return this.#closed ? null : this.#context;
    }
    render(view) {
      if (!this.#context || this.#closed)
        throw new Error("activity_not_initialized");
      const message = parseActivityWorkerMessage({ kind: "render", view: view instanceof ActivityViewBuilder ? view.build() : view }, this.#imagePolicy);
      if (!message)
        throw new Error("invalid_activity_view");
      const buttons = activeButtons(message.view);
      this.#port.postMessage(message);
      this.#buttons = buttons;
      return this;
    }
    close() {
      if (this.#closed)
        return;
      this.#closed = true;
      this.#context = null;
      this.#buttons.clear();
      if (this.#port.onmessage === this.#receive)
        this.#port.onmessage = null;
    }
    #fail(error) {
      this.close();
      this.#options.onError?.(error);
    }
    #invoke(callback) {
      this.#handling = true;
      try {
        void Promise.resolve(callback()).then(() => {
          this.#handling = false;
        }, () => this.#fail(new Error("activity_callback_failed")));
      } catch {
        this.#fail(new Error("activity_callback_failed"));
      }
    }
    #receive = (event) => {
      if (this.#closed)
        return;
      const message = parseActivityHostMessage(event.data);
      if (!message)
        return this.#fail(new Error("invalid_activity_host_message"));
      if (message.kind === "init") {
        if (this.#context)
          return this.#fail(new Error("duplicate_activity_init"));
        this.#context = message.context;
        this.#invoke(() => this.#options.onInit(message.context, this));
        return;
      }
      if (!this.#context)
        return this.#fail(new Error("activity_not_initialized"));
      if (!this.#handling && this.#buttons.has(message.id))
        this.#invoke(() => this.#options.onPress?.(message.id, this));
    };
  };
  var activityWorker = Object.freeze({
    runtime: ACTIVITY_WORKER_RUNTIME,
    view: (layout = "stack", imagePolicy) => new ActivityViewBuilder(layout, imagePolicy),
    createApp: (port, options) => new ActivityWorkerApp(port, options),
    createViewSession: (context, imagePolicy) => new ActivityWorkerViewSession(context, imagePolicy)
  });
  var activity_worker_default = activityWorker;

  // node_modules/@sharpichka/sdk/dist/activity-scopes.js
  var ACTIVITY_LAUNCH_SCOPES = Object.freeze(["activity:launch:guest", "activity:launch:account"]);
  var ACHIEVEMENT_SCOPES = Object.freeze([
    "achievements:definitions:read:activity",
    "achievements:definitions:create:activity",
    "achievements:progress:read:self",
    "achievements:progress:write:self",
    "achievements:progress:read:authorized",
    "achievements:progress:write:authorized",
    "achievements:unlock",
    "achievements:grant",
    "achievements:revoke"
  ]);
  var ACTIVITY_SCOPES = Object.freeze([...ACTIVITY_LAUNCH_SCOPES, ...ACHIEVEMENT_SCOPES]);
  var SENSITIVE_ACTIVITY_SCOPES = Object.freeze([
    "achievements:definitions:create:activity",
    "achievements:progress:write:self",
    "achievements:progress:read:authorized",
    "achievements:progress:write:authorized",
    "achievements:unlock",
    "achievements:grant",
    "achievements:revoke"
  ]);
  function isAchievementScope(value) {
    return typeof value === "string" && ACHIEVEMENT_SCOPES.some((scope2) => scope2 === value);
  }

  // node_modules/@sharpichka/sdk/dist/achievements.js
  function isActivityAchievementIcon(input) {
    return typeof input === "string" && input.length <= 240 && input.split("/").length <= 8 && /^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:png|jpe?g|webp)$/i.test(input) && !/\s/.test(input);
  }
  var AchievementCapabilityError = class extends Error {
    capability;
    constructor(capability) {
      super("achievement_capability_unavailable");
      this.capability = capability;
      this.name = "AchievementCapabilityError";
    }
  };
  function text(value, maximum) {
    const valid = (item) => boundedText(item, maximum, 1) && item.trim().length > 0 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(item);
    if (valid(value))
      return value.trim();
    const localized = record(value);
    if (!localized || !exact(localized, ["en"], LOCALES.filter((locale) => locale !== "en")) || !Object.values(localized).every(valid))
      throw new TypeError("invalid_achievement_text");
    const result = { en: localized["en"].trim() };
    for (const locale of LOCALES) {
      if (locale !== "en" && valid(localized[locale]))
        result[locale] = localized[locale].trim();
    }
    return Object.freeze(result);
  }
  function localizeAchievementText(value, locale) {
    return typeof value === "string" ? value : value[locale] ?? value.en;
  }
  function progressDefinition(value) {
    const item = record(value);
    if (!item || !exact(item, ["kind", "target"]))
      throw new TypeError("invalid_achievement_progress");
    const kind = item["kind"];
    const target = item["target"];
    if (kind !== "counter" && kind !== "threshold" || typeof target !== "number" || !Number.isFinite(target) || target <= 0 || target > Number.MAX_SAFE_INTEGER || kind === "counter" && !Number.isSafeInteger(target))
      throw new RangeError("invalid_achievement_target");
    return Object.freeze({ kind, target });
  }
  function defineAchievement(definition) {
    const item = record(definition);
    if (!item || !exact(item, ["id", "title", "description", "progress"], ["icon", "hidden"]) || !isSlug(item["id"]) || Object.hasOwn(item, "icon") && !isSlug(item["icon"]) && !isActivityAchievementIcon(item["icon"]) || Object.hasOwn(item, "hidden") && typeof item["hidden"] !== "boolean")
      throw new TypeError("invalid_achievement_definition");
    return Object.freeze({
      id: definition.id,
      title: text(item["title"], 120),
      description: text(item["description"], 1e3),
      progress: progressDefinition(item["progress"]),
      ...definition.icon !== void 0 ? { icon: definition.icon } : {},
      ...definition.hidden !== void 0 ? { hidden: definition.hidden } : {}
    });
  }
  function defineActivityAchievement(definition) {
    const validated = defineAchievement(definition);
    const canonicalText = (value) => typeof value === "string" ? value === value.trim() : Object.values(value).every((item) => item === item.trim());
    if (!canonicalText(definition.title) || !canonicalText(definition.description))
      throw new TypeError("invalid_achievement_text");
    if (validated.icon !== void 0 && !isActivityAchievementIcon(validated.icon))
      throw new TypeError("invalid_activity_achievement_icon");
    return validated;
  }
  var AchievementBuilder = class {
    id;
    name;
    details;
    rule;
    asset;
    concealed;
    constructor(id) {
      this.id = id;
      if (!isSlug(id))
        throw new TypeError("invalid_achievement_id");
    }
    title(value) {
      this.name = text(value, 120);
      return this;
    }
    description(value) {
      this.details = text(value, 1e3);
      return this;
    }
    counter(target) {
      this.rule = progressDefinition({ kind: "counter", target });
      return this;
    }
    threshold(target) {
      this.rule = progressDefinition({ kind: "threshold", target });
      return this;
    }
    icon(value) {
      if (!isSlug(value) && !isActivityAchievementIcon(value))
        throw new TypeError("invalid_achievement_icon");
      this.asset = value;
      return this;
    }
    hidden(value = true) {
      this.concealed = value;
      return this;
    }
    build() {
      if (this.name === void 0 || this.details === void 0 || this.rule === void 0)
        throw new TypeError("incomplete_achievement_definition");
      return defineAchievement({
        id: this.id,
        title: this.name,
        description: this.details,
        progress: this.rule,
        ...this.asset === void 0 ? {} : { icon: this.asset },
        ...this.concealed === void 0 ? {} : { hidden: this.concealed }
      });
    }
  };
  function checkedProgress(value, rule) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > rule.target || rule.kind === "counter" && !Number.isSafeInteger(value))
      throw new RangeError("invalid_achievement_progress");
    return value;
  }
  function checkedState(value, rule) {
    const data = record(value);
    if (!data || !exact(data, ["progress", "unlocked", "unlockedAt"]) || typeof data["unlocked"] !== "boolean" || (data["unlocked"] ? !utcTime(data["unlockedAt"]) : data["unlockedAt"] !== null))
      throw new TypeError("invalid_achievement_state");
    return Object.freeze({
      progress: checkedProgress(data["progress"], rule),
      unlocked: data["unlocked"],
      unlockedAt: data["unlockedAt"]
    });
  }
  function checkedOperationId(value) {
    if (typeof value !== "string" || value.length < 1 || value.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(value))
      throw new TypeError("invalid_achievement_operation_id");
    return value;
  }
  function createAchievementCatalog(definitions) {
    if (!Array.isArray(definitions) || definitions.length > 1e4)
      throw new RangeError("invalid_achievement_catalog");
    const entries = /* @__PURE__ */ new Map();
    for (const item of definitions) {
      const definition = defineAchievement(item);
      if (entries.has(definition.id))
        throw new TypeError("duplicate_achievement_id");
      entries.set(definition.id, definition);
    }
    const list = Object.freeze([...entries.values()]);
    function getDefinition(id) {
      const definition = entries.get(id);
      if (!definition)
        throw new RangeError("unknown_achievement_id");
      return definition;
    }
    function read(adapter) {
      if (typeof adapter?.getState !== "function")
        throw new TypeError("achievement_read_adapter_required");
      async function getAchievement(id) {
        const definition = getDefinition(id);
        const state = checkedState(await adapter.getState(id), definition.progress);
        return Object.freeze({ definition, state });
      }
      return Object.freeze({
        getAchievement,
        async getProgress(id) {
          return (await getAchievement(id)).state.progress;
        },
        async isUnlocked(id) {
          return (await getAchievement(id)).state.unlocked;
        }
      });
    }
    return Object.freeze({ getDefinition, list: () => list, read });
  }
  var ACTIVITY_ACHIEVEMENT_LIMIT = 100;
  function createRuleCatalog(metadata, rules) {
    if (!Array.isArray(metadata) || metadata.length < 1 || metadata.length > ACTIVITY_ACHIEVEMENT_LIMIT) {
      throw new RangeError("invalid_activity_achievement_catalog");
    }
    const entries = /* @__PURE__ */ new Map();
    const ruleMap = record(rules);
    if (!ruleMap)
      throw new TypeError("invalid_achievement_rules");
    const definitions = Object.freeze(Array.from(metadata).map((item) => defineActivityAchievement(item)));
    const ids = definitions.map((definition) => definition.id);
    if (new Set(ids).size !== ids.length)
      throw new TypeError("duplicate_achievement_id");
    if (!exact(ruleMap, ids) || !Object.values(ruleMap).every((value) => typeof value === "function")) {
      throw new TypeError("invalid_achievement_rules");
    }
    for (const definition of definitions) {
      entries.set(definition.id, Object.freeze({ definition, calculate: rules[definition.id] }));
    }
    function evaluateOne(id, evidence) {
      const entry = entries.get(id);
      if (!entry)
        throw new RangeError("unknown_achievement_id");
      const calculate = entry.calculate;
      const proposed = calculate(evidence);
      const explicit = typeof proposed === "object" && proposed !== null ? record(proposed) : null;
      if (typeof proposed === "object" && (!explicit || !exact(explicit, ["progress", "unlocked"]) || typeof explicit["unlocked"] !== "boolean")) {
        throw new TypeError("invalid_achievement_condition_result");
      }
      const progress = checkedProgress(explicit ? explicit["progress"] : proposed === true ? entry.definition.progress.target : proposed === false ? 0 : proposed, entry.definition.progress);
      const completed = progress === entry.definition.progress.target;
      return Object.freeze({ id, progress, completed, unlocked: explicit ? explicit["unlocked"] : completed });
    }
    return Object.freeze({
      listDefinitions: () => definitions,
      evaluateOne,
      evaluate: (evidence) => Object.freeze(definitions.map(({ id }) => evaluateOne(id, evidence)))
    });
  }
  function checkedId(value) {
    if (!isSlug(value))
      throw new TypeError("invalid_achievement_id");
    return value;
  }
  function checkedRevision(value) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
      throw new RangeError("invalid_achievement_revision");
    return value;
  }
  function checkedReference(value) {
    if (typeof value !== "string" || value.length < 1 || value.length > 512 || !/^[a-zA-Z0-9._:-]+$/.test(value)) {
      throw new TypeError("invalid_achievement_reference");
    }
    return value;
  }
  function checkedSubject(value) {
    const subject = record(value);
    if (subject?.["kind"] === "self" && exact(subject, ["kind"]))
      return Object.freeze({ kind: "self" });
    if (subject?.["kind"] === "authorized" && exact(subject, ["kind", "reference"])) {
      return Object.freeze({ kind: "authorized", reference: checkedReference(subject["reference"]) });
    }
    throw new TypeError("invalid_achievement_subject");
  }
  function checkedEvidence(value) {
    const evidence = record(value);
    if (!evidence || !exact(evidence, ["receipt"]))
      throw new TypeError("invalid_achievement_evidence");
    return Object.freeze({ receipt: checkedReference(evidence["receipt"]) });
  }
  function checkedScopedDefinition(value, id) {
    const item = record(value);
    if (!item || !exact(item, ["definition", "revision"])) {
      throw new TypeError("invalid_achievement_definition_state");
    }
    const definition = defineActivityAchievement(item["definition"]);
    if (id !== void 0 && definition.id !== id)
      throw new TypeError("invalid_achievement_definition_id");
    return Object.freeze({ definition, revision: checkedRevision(item["revision"]) });
  }
  function checkedScopedProgress(value, increment = false) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER || increment && value <= 0)
      throw new RangeError("invalid_achievement_progress");
    return value;
  }
  function checkedScopedState(value) {
    const item = record(value);
    if (!item || !exact(item, ["progress", "unlocked", "unlockedAt"]) || typeof item["unlocked"] !== "boolean" || (item["unlocked"] ? !utcTime(item["unlockedAt"]) : item["unlockedAt"] !== null))
      throw new TypeError("invalid_achievement_state");
    return Object.freeze({ progress: checkedScopedProgress(item["progress"]), unlocked: item["unlocked"], unlockedAt: item["unlockedAt"] });
  }
  function connectScopedAchievementHost(adapter) {
    if (typeof adapter?.effectiveScopes !== "function")
      throw new TypeError("achievement_scoped_adapter_required");
    function authorize(scope2) {
      const scopes = adapter.effectiveScopes();
      if (!Array.isArray(scopes) || !Array.from(scopes).every(isAchievementScope) || new Set(scopes).size !== scopes.length || !scopes.includes(scope2))
        throw new AchievementCapabilityError(scope2);
    }
    function missing(scope2) {
      throw new AchievementCapabilityError(scope2);
    }
    function progressScope(subject, write) {
      return write ? subject.kind === "self" ? "achievements:progress:write:self" : "achievements:progress:write:authorized" : subject.kind === "self" ? "achievements:progress:read:self" : "achievements:progress:read:authorized";
    }
    async function getDefinition(id) {
      const scope2 = "achievements:definitions:read:activity";
      authorize(scope2);
      const checked = checkedId(id);
      return checkedScopedDefinition(await (adapter.getDefinition ? adapter.getDefinition(checked) : missing(scope2)), checked);
    }
    async function listDefinitions(limit = 50, cursor = null) {
      const scope2 = "achievements:definitions:read:activity";
      authorize(scope2);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
        throw new RangeError("invalid_achievement_limit");
      const page = record(await (adapter.listDefinitions ? adapter.listDefinitions(limit, cursor === null ? null : checkedReference(cursor)) : missing(scope2)));
      if (!page || !exact(page, ["items", "nextCursor"]) || !Array.isArray(page["items"]) || page["items"].length > limit) {
        throw new TypeError("invalid_achievement_page");
      }
      const items = Array.from(page["items"]).map((item) => checkedScopedDefinition(item));
      if (new Set(items.map((item) => item.definition.id)).size !== items.length)
        throw new TypeError("duplicate_achievement_id");
      return Object.freeze({ items: Object.freeze(items), nextCursor: page["nextCursor"] === null ? null : checkedReference(page["nextCursor"]) });
    }
    async function createDefinition(definition, operationId) {
      const scope2 = "achievements:definitions:create:activity";
      authorize(scope2);
      const checked = defineActivityAchievement(definition);
      return checkedScopedDefinition(await (adapter.createDefinition ? adapter.createDefinition(checked, checkedOperationId(operationId)) : missing(scope2)), checked.id);
    }
    async function getState(id, subject = { kind: "self" }) {
      const target = checkedSubject(subject), scope2 = progressScope(target, false);
      authorize(scope2);
      return checkedScopedState(await (adapter.getState ? adapter.getState(checkedId(id), target) : missing(scope2)));
    }
    async function setProgress(id, subject, value, operationId) {
      const target = checkedSubject(subject), scope2 = progressScope(target, true);
      authorize(scope2);
      return checkedScopedState(await (adapter.setProgress ? adapter.setProgress(checkedId(id), target, checkedScopedProgress(value), checkedOperationId(operationId)) : missing(scope2)));
    }
    async function increment(id, subject, amount, operationId) {
      const target = checkedSubject(subject), scope2 = progressScope(target, true);
      authorize(scope2);
      return checkedScopedState(await (adapter.increment ? adapter.increment(checkedId(id), target, checkedScopedProgress(amount, true), checkedOperationId(operationId)) : missing(scope2)));
    }
    async function changeAward(scope2, method, id, subject, evidence, operationId) {
      const target = checkedSubject(subject);
      authorize(scope2);
      if (target.kind === "authorized")
        authorize("achievements:progress:write:authorized");
      const action = adapter[method];
      if (!action)
        return missing(scope2);
      const state = checkedScopedState(await action.call(adapter, checkedId(id), target, checkedEvidence(evidence), checkedOperationId(operationId)));
      if (state.unlocked !== (method !== "revoke"))
        throw new TypeError("invalid_achievement_award_result");
      return state;
    }
    return Object.freeze({
      getDefinition,
      listDefinitions,
      createDefinition,
      getState,
      setProgress,
      increment,
      unlock: (id, subject, evidence, operationId) => changeAward("achievements:unlock", "unlock", id, subject, evidence, operationId),
      grant: (id, subject, evidence, operationId) => changeAward("achievements:grant", "grant", id, subject, evidence, operationId),
      revoke: (id, subject, evidence, operationId) => changeAward("achievements:revoke", "revoke", id, subject, evidence, operationId)
    });
  }
  var achievements = Object.freeze({
    define: defineAchievement,
    newAchievement: (id) => new AchievementBuilder(id),
    catalog: createAchievementCatalog,
    createRuleCatalog,
    localize: localizeAchievementText,
    scopes: ACHIEVEMENT_SCOPES,
    connectHost: connectScopedAchievementHost
  });
  var achievements_default = achievements;

  // src/frontier-achievements.json
  var frontier_achievements_default = [
    {
      id: "frontier-race",
      title: { en: "Frontier race", ru: "\u0417\u0430\u0431\u0435\u0433 SBR", uk: "\u0417\u0430\u0431\u0456\u0433 SBR", be: "\u0417\u0430\u0431\u0435\u0433 SBR" },
      description: { en: "Complete a Frontier race.", ru: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0437\u0430\u0431\u0435\u0433 SBR.", uk: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0438 \u0437\u0430\u0431\u0456\u0433 SBR.", be: "\u0417\u0430\u0432\u044F\u0440\u0448\u044B\u0446\u044C \u0437\u0430\u0431\u0435\u0433 SBR." },
      progress: { kind: "counter", target: 3 }
    },
    {
      id: "frontier-completed",
      title: { en: "Steel Ball Run", ru: "Steel Ball Run", uk: "Steel Ball Run", be: "Steel Ball Run" },
      description: { en: "Finish the race and collect all nine parts.", ru: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0437\u0430\u0431\u0435\u0433 \u0438 \u0441\u043E\u0431\u0440\u0430\u0442\u044C \u0432\u0441\u0435 \u0434\u0435\u0432\u044F\u0442\u044C \u0447\u0430\u0441\u0442\u0435\u0439.", uk: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0438 \u0437\u0430\u0431\u0456\u0433 \u0456 \u0437\u0456\u0431\u0440\u0430\u0442\u0438 \u0432\u0441\u0456 \u0434\u0435\u0432\u2019\u044F\u0442\u044C \u0447\u0430\u0441\u0442\u0438\u043D.", be: "\u0417\u0430\u0432\u044F\u0440\u0448\u044B\u0446\u044C \u0437\u0430\u0431\u0435\u0433 \u0456 \u0441\u0430\u0431\u0440\u0430\u0446\u044C \u0443\u0441\u0435 \u0434\u0437\u0435\u0432\u044F\u0446\u044C \u0447\u0430\u0441\u0442\u0430\u043A." },
      progress: { kind: "counter", target: 1 }
    },
    {
      id: "frontier-bronze",
      title: { en: "Bronze medalist", ru: "\u0411\u0440\u043E\u043D\u0437\u043E\u0432\u044B\u0439 \u043F\u0440\u0438\u0437\u0451\u0440", uk: "\u0411\u0440\u043E\u043D\u0437\u043E\u0432\u0438\u0439 \u043F\u0440\u0438\u0437\u0435\u0440", be: "\u0411\u0440\u043E\u043D\u0437\u0430\u0432\u044B \u043F\u0440\u044B\u0437\u0451\u0440" },
      description: { en: "Earn a Steel Ball Run bronze medal.", ru: "\u041F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0431\u0440\u043E\u043D\u0437\u043E\u0432\u0443\u044E \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", uk: "\u0417\u0434\u043E\u0431\u0443\u0442\u0438 \u0431\u0440\u043E\u043D\u0437\u043E\u0432\u0443 \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", be: "\u0410\u0442\u0440\u044B\u043C\u0430\u0446\u044C \u0431\u0440\u043E\u043D\u0437\u0430\u0432\u044B \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run." },
      progress: { kind: "counter", target: 1 }
    },
    {
      id: "frontier-silver",
      title: { en: "Silver medalist", ru: "\u0421\u0435\u0440\u0435\u0431\u0440\u044F\u043D\u044B\u0439 \u043F\u0440\u0438\u0437\u0451\u0440", uk: "\u0421\u0440\u0456\u0431\u043D\u0438\u0439 \u043F\u0440\u0438\u0437\u0435\u0440", be: "\u0421\u044F\u0440\u044D\u0431\u0440\u0430\u043D\u044B \u043F\u0440\u044B\u0437\u0451\u0440" },
      description: { en: "Earn a Steel Ball Run silver medal.", ru: "\u041F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0435\u0440\u0435\u0431\u0440\u044F\u043D\u0443\u044E \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", uk: "\u0417\u0434\u043E\u0431\u0443\u0442\u0438 \u0441\u0440\u0456\u0431\u043D\u0443 \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", be: "\u0410\u0442\u0440\u044B\u043C\u0430\u0446\u044C \u0441\u044F\u0440\u044D\u0431\u0440\u0430\u043D\u044B \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run." },
      progress: { kind: "counter", target: 1 }
    },
    {
      id: "frontier-gold",
      title: { en: "Gold medalist", ru: "\u0417\u043E\u043B\u043E\u0442\u043E\u0439 \u043F\u0440\u0438\u0437\u0451\u0440", uk: "\u0417\u043E\u043B\u043E\u0442\u0438\u0439 \u043F\u0440\u0438\u0437\u0435\u0440", be: "\u0417\u0430\u043B\u0430\u0442\u044B \u043F\u0440\u044B\u0437\u0451\u0440" },
      description: { en: "Earn a Steel Ball Run gold medal.", ru: "\u041F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0437\u043E\u043B\u043E\u0442\u0443\u044E \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", uk: "\u0417\u0434\u043E\u0431\u0443\u0442\u0438 \u0437\u043E\u043B\u043E\u0442\u0443 \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run.", be: "\u0410\u0442\u0440\u044B\u043C\u0430\u0446\u044C \u0437\u0430\u043B\u0430\u0442\u044B \u043C\u0435\u0434\u0430\u043B\u044C Steel Ball Run." },
      progress: { kind: "counter", target: 1 }
    }
  ];

  // src/frontier-achievements.ts
  var FRONTIER_MEDAL_RANK = Object.freeze({ none: 0, bronze: 1, silver: 2, gold: 3 });
  function isFrontierAchievementTier(value) {
    return typeof value === "string" && Object.hasOwn(FRONTIER_MEDAL_RANK, value);
  }
  var FRONTIER_ACHIEVEMENT_DEFINITIONS = Object.freeze(
    frontier_achievements_default.map((item) => Object.freeze({
      id: item.id,
      title: Object.freeze(item.title),
      description: Object.freeze(item.description),
      progress: Object.freeze({ kind: item.progress.kind, target: item.progress.target })
    }))
  );
  var completionTier = (evidence) => evidence.completed === true && isFrontierAchievementTier(evidence.tier) ? evidence.tier : null;
  var medalRule = (expected) => (evidence) => {
    const tier = completionTier(evidence);
    const unlocked = tier !== null && (expected === null || tier === expected);
    return { progress: unlocked ? 1 : 0, unlocked };
  };
  var FRONTIER_ACHIEVEMENT_RULES = Object.freeze({
    "frontier-race": (evidence) => {
      const tier = completionTier(evidence);
      return { progress: tier === null ? 0 : FRONTIER_MEDAL_RANK[tier], unlocked: tier !== null };
    },
    "frontier-completed": medalRule(null),
    "frontier-bronze": medalRule("bronze"),
    "frontier-silver": medalRule("silver"),
    "frontier-gold": medalRule("gold")
  });

  // src/race-rules.ts
  var FRONTIER_RUN_MS = 9e5;
  var FRONTIER_CLUE_STEP_MS = 2e4;
  var FRONTIER_CLUE_STAGES = ["clue1", "clue2", "clue3", "clue4"];
  var frontierClueStage = (sinceMs) => FRONTIER_CLUE_STAGES[Math.min(FRONTIER_CLUE_STAGES.length - 1, Math.floor(Math.max(0, sinceMs) / FRONTIER_CLUE_STEP_MS))];
  var FRONTIER_MEDALS = { gold: 3e5, silver: 48e4, bronze: 66e4 };
  function frontierMedal(elapsedMs) {
    if (elapsedMs <= FRONTIER_MEDALS.gold) return "gold";
    if (elapsedMs <= FRONTIER_MEDALS.silver) return "silver";
    if (elapsedMs <= FRONTIER_MEDALS.bronze) return "bronze";
    return "none";
  }

  // demo/achievements.ts
  var raceAchievements = achievements_default.catalog(FRONTIER_ACHIEVEMENT_DEFINITIONS);
  var raceRuleCatalog = achievements_default.createRuleCatalog(
    FRONTIER_ACHIEVEMENT_DEFINITIONS,
    FRONTIER_ACHIEVEMENT_RULES
  );
  function localAchievementReader(readCompletedRaceTimes) {
    return raceAchievements.read({
      async getState(id) {
        const completed = readCompletedRaceTimes().filter((run) => Number.isFinite(run.elapsedMs) && run.elapsedMs >= 0 && run.elapsedMs < FRONTIER_RUN_MS && Number.isFinite(run.completedAt) && Number.isFinite(new Date(run.completedAt).getTime())).sort((a, b) => a.completedAt - b.completedAt);
        let progress = 0;
        let unlockedAt = null;
        for (const run of completed) {
          const medal = frontierMedal(run.elapsedMs);
          const proposed = raceRuleCatalog.evaluateOne(id, { completed: true, tier: medal });
          if (proposed.unlocked && (unlockedAt === null || proposed.progress > progress)) {
            progress = proposed.progress;
            unlockedAt = new Date(run.completedAt).toISOString();
          }
        }
        return { progress, unlocked: unlockedAt !== null, unlockedAt };
      }
    });
  }

  // src/race.ts
  var RACE_DURATION_MS = FRONTIER_RUN_MS;
  var CHECKPOINT_COUNT = 9;
  var RaceSession = class {
    #startedAt = null;
    #lastFoundAt = 0;
    #finishedAt = null;
    #found = /* @__PURE__ */ new Set();
    start(now) {
      if (!Number.isFinite(now) || this.#startedAt !== null) throw new Error("invalid_race_start");
      this.#startedAt = now;
      this.#lastFoundAt = now;
    }
    collect(checkpoint, now) {
      const state = this.snapshot(now);
      if (state.status !== "running" || !Number.isInteger(checkpoint) || checkpoint < 0 || checkpoint >= CHECKPOINT_COUNT || this.#found.has(checkpoint) || now < this.#lastFoundAt) return false;
      this.#found.add(checkpoint);
      this.#lastFoundAt = now;
      if (this.#found.size === CHECKPOINT_COUNT) this.#finishedAt = now;
      return true;
    }
    snapshot(now) {
      if (!Number.isFinite(now)) throw new Error("invalid_clock");
      const startedAt = this.#startedAt;
      const deadline = startedAt === null ? null : startedAt + RACE_DURATION_MS;
      const safeNow = Math.max(startedAt ?? now, now);
      const status = startedAt === null ? "ready" : this.#finishedAt !== null ? "completed" : safeNow >= startedAt + RACE_DURATION_MS ? "expired" : "running";
      const elapsedMs = startedAt === null ? 0 : Math.min(RACE_DURATION_MS, (this.#finishedAt ?? safeNow) - startedAt);
      return {
        status,
        startedAt,
        deadline,
        found: [...this.#found],
        elapsedMs,
        remainingMs: Math.max(0, RACE_DURATION_MS - elapsedMs),
        clueStage: FRONTIER_CLUE_STAGES.indexOf(frontierClueStage(safeNow - this.#lastFoundAt)) + 1
      };
    }
  };

  // src/race-time.ts
  var formatFrontierDuration = (ms, centis = true) => {
    const safe = Math.max(0, Math.floor(ms));
    const total = Math.floor(safe / 1e3);
    const base = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    return centis ? `${base}.${String(Math.floor(safe % 1e3 / 10)).padStart(2, "0")}` : base;
  };
  function formatClock(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1e3));
    return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  }

  // demo/activity.ts
  var LocalRaceHost = class {
    #session = new RaceSession();
    #history = [];
    #saved = false;
    signContract(now) {
      this.#session = new RaceSession();
      this.#session.start(now);
      this.#saved = false;
    }
    collect(checkpoint, now) {
      const collected = this.#session.collect(checkpoint, now);
      const state = this.#session.snapshot(now);
      if (state.status === "completed" && !this.#saved) {
        this.#history.push({ elapsedMs: state.elapsedMs, completedAt: now });
        this.#saved = true;
      }
      return collected;
    }
    readCompletedRaceTimes() {
      return this.#history.map((run) => ({ ...run }));
    }
    overview(now) {
      const state = this.#session.snapshot(now);
      return {
        ...state,
        total: CHECKPOINT_COUNT,
        clock: formatClock(state.remainingMs),
        leaderboard: this.#history.map((run) => run.elapsedMs).sort((a, b) => a - b).map((format) => formatFrontierDuration(format)),
        history: this.#history.map((run) => formatFrontierDuration(run.elapsedMs))
      };
    }
  };

  // worker/activity.ts
  var scope = self;
  var transport = { postMessage: (message) => scope.postMessage(message), onmessage: null };
  scope.addEventListener("message", (event) => transport.onmessage?.(event));
  var worker = activity_worker_default;
  var host = new LocalRaceHost();
  var achievements2 = localAchievementReader(() => host.readCompletedRaceTimes());
  var timer;
  var lastRender = "";
  var rendering = false;
  async function render(app2) {
    if (rendering) return;
    rendering = true;
    try {
      const state = host.overview(Date.now());
      const entries = await Promise.all(raceAchievements.list().map((definition) => achievements2.getAchievement(definition.id)));
      const fingerprint = JSON.stringify([state.status, state.clock, state.found, state.clueStage, state.history, entries.map((entry) => entry.state)]);
      if (fingerprint === lastRender) return;
      lastRender = fingerprint;
      const view = worker.view().addHeading("Frontier race").addText(`${state.clock} \xB7 ${state.status} \xB7 ${state.found.length}/${state.total} checkpoints`).addText(`Clue stage ${state.clueStage}`);
      view.addButton("start", state.status === "ready" ? "Accept the challenge" : "Start another race", state.status === "running");
      for (let start = 0; start < state.total; start += 3) {
        const row = worker.view("row");
        for (let i = start; i < Math.min(start + 3, state.total); i++) row.addButton("checkpoint-" + i, `Checkpoint ${i + 1}`, state.status !== "running" || state.found.includes(i));
        view.addNode(row);
      }
      view.addHeading("Local best times").addText(state.leaderboard.slice(0, 5).join(" \xB7 ") || "No completed races yet");
      view.addHeading("Local achievement projection (no Sharpy grants)");
      for (const { definition, state: achievementState } of entries) {
        const title = typeof definition.title === "string" ? definition.title : definition.title.en;
        view.addText(`${title}: ${achievementState.progress}/${definition.progress.target}${achievementState.unlocked ? " \u2713" : ""}`);
      }
      app2.render(view);
    } finally {
      rendering = false;
    }
  }
  var app = worker.createApp(transport, {
    async onInit(_context, instance) {
      await render(instance);
      timer = setInterval(() => {
        void render(instance);
      }, 250);
    },
    async onPress(id, instance) {
      const now = Date.now();
      if (id === "start" && host.overview(now).status !== "running") host.signContract(now);
      else if (/^checkpoint-[0-8]$/.test(id)) host.collect(Number(id.slice("checkpoint-".length)), now);
      await render(instance);
    },
    onError() {
      if (timer !== void 0) clearInterval(timer);
      app.close();
    }
  });
})();
