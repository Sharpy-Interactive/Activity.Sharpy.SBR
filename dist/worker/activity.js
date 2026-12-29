"use strict";
(() => {
  // node_modules/@sharpichka/sdk/dist/core.js
  var SDK_VERSION = "1";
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
  function localeText(value, maximum) {
    const item = record(value);
    if (!item || !exact(item, LOCALES))
      return null;
    if (!LOCALES.every((key) => typeof item[key] === "string" && boundedText(item[key].trim(), maximum, 1) && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(item[key])))
      return null;
    return Object.freeze({ ru: item["ru"].trim(), en: item["en"].trim(), uk: item["uk"].trim(), be: item["be"].trim() });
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
    if (node.type === "image" || node.type === "media")
      return false;
    return node.type === "stack" || node.type === "row" ? node.children.every(isActivityNode) : true;
  }
  function parseActivityWorkerMessage(value) {
    const message = copyMessage(value);
    if (!message || !exact(message, ["kind", "view"]) || message["kind"] !== "render")
      return null;
    const node = parseRuntimeView(message["view"], { images: [], media: [], http: [] });
    return node && isActivityNode(node) ? { kind: "render", view: node } : null;
  }
  var ActivityViewBuilder = class _ActivityViewBuilder {
    #layout;
    #children = [];
    constructor(layout = "stack") {
      if (layout !== "stack" && layout !== "row")
        throw new TypeError("invalid_activity_layout");
      this.#layout = layout;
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
    addNode(node) {
      const message = parseActivityWorkerMessage({ kind: "render", view: node instanceof _ActivityViewBuilder ? node.build() : node });
      if (!message)
        throw new Error("invalid_activity_view");
      if (this.#children.length >= 16)
        throw new Error("activity_view_child_limit");
      this.#children.push(message.view);
      return this;
    }
    build() {
      const message = parseActivityWorkerMessage({ kind: "render", view: { type: this.#layout, children: this.#children } });
      if (!message)
        throw new Error("invalid_activity_view");
      return message.view;
    }
  };
  var ActivityWorkerApp = class {
    #port;
    #options;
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
      port.onmessage = this.#receive;
      Object.freeze(this);
    }
    getContext() {
      return this.#closed ? null : this.#context;
    }
    render(view) {
      if (!this.#context || this.#closed)
        throw new Error("activity_not_initialized");
      const message = parseActivityWorkerMessage({ kind: "render", view: view instanceof ActivityViewBuilder ? view.build() : view });
      if (!message)
        throw new Error("invalid_activity_view");
      const buttons = /* @__PURE__ */ new Set();
      function visit(node) {
        if (node.type === "button" && !node.disabled)
          buttons.add(node.id);
        else if (node.type === "stack" || node.type === "row")
          node.children.forEach(visit);
      }
      visit(message.view);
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
    view: (layout = "stack") => new ActivityViewBuilder(layout),
    createApp: (port, options) => new ActivityWorkerApp(port, options)
  });

  // node_modules/@sharpichka/sdk/dist/activities.js
  var ACTIVITY_MANIFEST_PATH = "sharpy.activity.json";
  function parseActivityManifest(input) {
    const value = record(input);
    if (!value || !exact(value, [
      "schemaVersion",
      "id",
      "name",
      "description",
      "sdkVersion",
      "entrypoint",
      "views",
      "requiresAccount",
      "availability"
    ], ["immersiveViews", "network"]) || value["schemaVersion"] !== 1 || value["sdkVersion"] !== SDK_VERSION || !isSlug(value["id"]) || typeof value["requiresAccount"] !== "boolean")
      return null;
    const name = localeText(value["name"], 100);
    const description = localeText(value["description"], 1e3);
    const path = value["entrypoint"];
    if (!name || !description || typeof path !== "string" || path.length > 240 || !/^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:js|mjs)$/.test(path) || /\s/.test(path) || path.split("/").length > 8)
      return null;
    function views(input2, min) {
      if (!Array.isArray(input2) || input2.length < min || input2.length > 32 || !Array.from(input2).every(isSlug) || new Set(input2).size !== input2.length)
        return null;
      return [...input2];
    }
    const allowedViews = views(value["views"], 1);
    const immersiveViews = value["immersiveViews"] === void 0 ? void 0 : views(value["immersiveViews"], 0);
    if (!allowedViews || !allowedViews.includes("overview") || immersiveViews === null || immersiveViews?.some((view) => !allowedViews.includes(view)))
      return null;
    const network = Object.hasOwn(value, "network") ? parseRuntimeNetwork(value["network"]) : void 0;
    if (network === null)
      return null;
    const raw = record(value["availability"]);
    let availability;
    if (raw?.["kind"] === "permanent" && exact(raw, ["kind"]))
      availability = { kind: "permanent" };
    else if (raw?.["kind"] === "seasonal" && exact(raw, ["kind", "startsAt", "endsAt"]) && utcTime(raw["startsAt"]) && utcTime(raw["endsAt"]) && Date.parse(raw["startsAt"]) < Date.parse(raw["endsAt"])) {
      availability = { kind: "seasonal", startsAt: raw["startsAt"], endsAt: raw["endsAt"] };
    } else
      return null;
    return {
      schemaVersion: 1,
      id: value["id"],
      name,
      description,
      sdkVersion: SDK_VERSION,
      entrypoint: path,
      views: allowedViews,
      ...immersiveViews ? { immersiveViews } : {},
      requiresAccount: value["requiresAccount"],
      availability,
      ...network ? { network } : {}
    };
  }
  function isActivityAvailable(manifest, account, now = Date.now()) {
    if (manifest.requiresAccount && !account)
      return false;
    const availability = manifest.availability;
    return availability.kind === "permanent" || Date.parse(availability.startsAt) <= now && now < Date.parse(availability.endsAt);
  }
  function copyNetwork(network) {
    return {
      images: [...network.images],
      media: [...network.media],
      http: network.http.map((item) => ({ url: item.url, methods: [...item.methods] }))
    };
  }
  var Activity = class {
    #manifest;
    constructor(input) {
      const manifest = parseActivityManifest(input);
      if (!manifest)
        throw new Error("invalid_activity_manifest");
      this.#manifest = manifest;
      Object.freeze(this);
    }
    getId() {
      return this.#manifest.id;
    }
    getName(locale = "en") {
      return this.#manifest.name[locale];
    }
    getDescription(locale = "en") {
      return this.#manifest.description[locale];
    }
    getEntrypoint() {
      return this.#manifest.entrypoint;
    }
    getViews() {
      return [...this.#manifest.views];
    }
    getImmersiveViews() {
      return [...this.#manifest.immersiveViews ?? []];
    }
    requiresAccount() {
      return this.#manifest.requiresAccount;
    }
    /** A defensive copy of the proposed allowlist; no network capability implied. */
    getNetwork() {
      const network = this.#manifest.network;
      return network ? copyNetwork(network) : { images: [], media: [], http: [] };
    }
    getAvailability() {
      return { ...this.#manifest.availability };
    }
    isAvailable(account, now = Date.now()) {
      return isActivityAvailable(this.#manifest, account, now);
    }
    /** Exact v1 wire schema. Return a fresh copy; no class instance crosses the network. */
    toJSON() {
      const value = this.#manifest;
      return {
        ...value,
        name: { ...value.name },
        description: { ...value.description },
        views: [...value.views],
        ...value.immersiveViews ? { immersiveViews: [...value.immersiveViews] } : {},
        availability: { ...value.availability },
        ...value.network ? { network: copyNetwork(value.network) } : {}
      };
    }
  };
  var ActivityBuilder = class {
    #manifest;
    constructor(id) {
      this.#manifest = {
        schemaVersion: 1,
        sdkVersion: SDK_VERSION,
        id,
        views: ["overview"],
        requiresAccount: true,
        availability: { kind: "permanent" }
      };
    }
    setName(name) {
      this.#manifest.name = { ...name };
      return this;
    }
    setDescription(description) {
      this.#manifest.description = { ...description };
      return this;
    }
    setEntrypoint(entrypoint) {
      this.#manifest.entrypoint = entrypoint;
      return this;
    }
    setViews(views) {
      this.#manifest.views = [...views];
      return this;
    }
    setImmersiveViews(views) {
      this.#manifest.immersiveViews = [...views];
      return this;
    }
    setNetwork(network) {
      const parsed = parseRuntimeNetwork(network);
      if (!parsed)
        throw new Error("invalid_activity_network");
      this.#manifest.network = parsed;
      return this;
    }
    clearNetwork() {
      delete this.#manifest.network;
      return this;
    }
    setRequiresAccount(required) {
      this.#manifest.requiresAccount = required;
      return this;
    }
    setPermanent() {
      this.#manifest.availability = { kind: "permanent" };
      return this;
    }
    setSeasonal(startsAt, endsAt) {
      this.#manifest.availability = { kind: "seasonal", startsAt, endsAt };
      return this;
    }
    build() {
      return new Activity(this.#manifest);
    }
  };
  var ActivitiesService = class {
    worker = activityWorker;
    isAvailable = isActivityAvailable;
    getManifestPath() {
      return ACTIVITY_MANIFEST_PATH;
    }
    openManifest(input) {
      return new Activity(input);
    }
    tryOpenManifest(input) {
      try {
        return this.openManifest(input);
      } catch {
        return null;
      }
    }
    newActivity(id) {
      return new ActivityBuilder(id);
    }
  };
  var sharpy = Object.freeze({ activities: Object.freeze(new ActivitiesService()) });

  // node_modules/@sharpichka/sdk/dist/achievements.js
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
    if (!item || !exact(item, ["id", "title", "description", "progress"], ["icon", "hidden"]) || !isSlug(item["id"]) || Object.hasOwn(item, "icon") && !isSlug(item["icon"]) || Object.hasOwn(item, "hidden") && typeof item["hidden"] !== "boolean")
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
      if (!isSlug(value))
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
  function checkedProgress(value, rule, increment = false) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || increment && value <= 0 || value > rule.target || rule.kind === "counter" && !Number.isSafeInteger(value))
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
    function connectHost(adapter) {
      const reader = read(adapter);
      async function setProgress(id, value, operationId) {
        const definition = getDefinition(id);
        if (typeof adapter.setProgress !== "function")
          throw new AchievementCapabilityError("setProgress");
        return checkedState(await adapter.setProgress(id, checkedProgress(value, definition.progress), checkedOperationId(operationId)), definition.progress);
      }
      async function increment(id, amount, operationId) {
        const definition = getDefinition(id);
        if (typeof adapter.increment !== "function")
          throw new AchievementCapabilityError("increment");
        return checkedState(await adapter.increment(id, checkedProgress(amount, definition.progress, true), checkedOperationId(operationId)), definition.progress);
      }
      async function unlock(id, operationId) {
        const definition = getDefinition(id);
        if (typeof adapter.unlock !== "function")
          throw new AchievementCapabilityError("unlock");
        return checkedState(await adapter.unlock(id, checkedOperationId(operationId)), definition.progress);
      }
      return Object.freeze({ ...reader, setProgress, increment, unlock });
    }
    return Object.freeze({ getDefinition, list: () => list, read, connectHost });
  }
  var achievements = Object.freeze({
    define: defineAchievement,
    newAchievement: (id) => new AchievementBuilder(id),
    catalog: createAchievementCatalog,
    localize: localizeAchievementText
  });
  var sharpy2 = Object.freeze({ achievements });

  // demo/achievements.ts
  var firstRace = sharpy2.achievements.newAchievement("first-race").title({ en: "First finish", ru: "\u041F\u0435\u0440\u0432\u044B\u0439 \u0444\u0438\u043D\u0438\u0448" }).description({ en: "Complete one local race", ru: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0435 \u043E\u0434\u0438\u043D \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u0437\u0430\u0431\u0435\u0433" }).counter(1).build();
  var veteran = sharpy2.achievements.newAchievement("three-races").title({ en: "Experienced racer", ru: "\u041E\u043F\u044B\u0442\u043D\u044B\u0439 \u0433\u043E\u043D\u0449\u0438\u043A" }).description({ en: "Complete three local races", ru: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0435 \u0442\u0440\u0438 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0445 \u0437\u0430\u0431\u0435\u0433\u0430" }).counter(3).build();
  var raceAchievements = sharpy2.achievements.catalog([firstRace, veteran]);
  function localAchievementReader(readCompletedRaceTimes) {
    return raceAchievements.read({
      async getState(id) {
        const completed = readCompletedRaceTimes();
        const target = raceAchievements.getDefinition(id).progress.target;
        const progress = Math.min(target, completed.length);
        const reached = completed[target - 1];
        return { progress, unlocked: reached !== void 0, unlockedAt: reached ? new Date(reached.completedAt).toISOString() : null };
      }
    });
  }

  // src/race-rules.ts
  var FRONTIER_RUN_MS = 9e5;
  var FRONTIER_CLUE_STEP_MS = 2e4;
  var FRONTIER_CLUE_STAGES = ["clue1", "clue2", "clue3", "clue4"];
  var frontierClueStage = (sinceMs) => FRONTIER_CLUE_STAGES[Math.min(FRONTIER_CLUE_STAGES.length - 1, Math.floor(Math.max(0, sinceMs) / FRONTIER_CLUE_STEP_MS))];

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
  var worker = sharpy.activities.worker;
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
      const [first, three] = await Promise.all([achievements2.getProgress("first-race"), achievements2.getProgress("three-races")]);
      const fingerprint = JSON.stringify([state.status, state.clock, state.found, state.clueStage, state.history, first, three]);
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
      view.addHeading("Local achievements").addText(`First finish: ${first}/1`).addText(`Three finishes: ${three}/3`);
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
