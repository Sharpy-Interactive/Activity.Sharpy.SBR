# Гонка по рубежам: руководство разработчика

[English](English.md) · [Главная](Home.md)

## Как запустить сейчас

Понадобятся Git и Node.js версии 22 или выше. Аккаунт Sharpy, ключи, Docker и серверная часть Sharpy не нужны.

```sh
git clone https://github.com/Sharpy-Interactive/Activity.Sharpy.SBR.git
cd Activity.Sharpy.SBR
npm ci
npm test
npm run demo
npm run preview
```

Открой `http://127.0.0.1:4174`. Прими контракт и собери девять пронумерованных контрольных точек в произвольном порядке за 15 минут. Повторный сбор точки не учитывается. Подсказка прогрессирует каждые 20 секунд без находки, новая находка сбрасывает её уровень. Времена финишей видны в локальном рейтинге, рядом пять действительных определений достижений SDK. При перезагрузке страницы локальный прогресс пропадает. Остановить сервер можно сочетанием Ctrl+C. `npm run demo` запускает детерминированный пример в консоли, а `npm test` собирает TypeScript и выполняет тесты Node.

Это не продакшен-SBR. Встроенный SBR Sharpy сохраняет собственные авторизованные маршруты, состояние и серверную проверку пройденных этапов. Публичный пример содержит только самостоятельное обобщённое оформление: без продакшен-карты, координат, графики, музыки, сюжета, рейтинговых записей, полномочий выдачи наград. Локальный пример не выдаёт достижений на платформе.

## Структура репозитория

| Путь | Назначение |
| --- | --- |
| `activity.config.mjs`, `locales/{en,ru,uk,be}.json` | Конфигурация автора и раздельные ресурсы локализации. |
| `sharpy.activity.json` | Строгий сгенерированный локализованный манифест v2. |
| `sharpy.activity.package.json` | Неизменяемый перечень статических ресурсов из `npm run artifact`. |
| `sdk/`, `demo/manifest.mjs` | Генерируемые модули зафиксированного SDK и проверенных метаданных. |
| `src/race.ts` | Состояние примера гонки и проверка уникальности точек. |
| `src/race-rules.ts`, `src/race-time.ts` | Общие задержки, стадии подсказок и форматы времени. |
| `src/discovery-physics.ts` | Обобщённая визуальная физика движения. |
| `demo/activity.ts`, `demo/achievements.ts` | Локальный адаптер гонки, манифеста и каталога достижений только для чтения. |
| `demo/index.html`, `demo/style.css`, `demo/preview.mjs` | Интерактивная локальная оболочка. |
| `demo/server.mjs` | Сервер предпросмотра, доступный только на localhost, список разрешённых файлов и строгая CSP. |
| `worker/activity.ts`, `dist/worker/activity.js` | Единственный собранный классический Worker SDK и entrypoint манифеста. |
| `src/native/` | Публичные чистые правила настоящей активности, не входят в Worker. |
| `dist/demo/activity.js` | Отдельный адаптер локального предпросмотра. |
| `tests/` | Регрессионные тесты Node. |
| `SOURCE.json` | Перечень контрольных сумм общих исходников. |

Для воспроизводимой сборки используй конкретный SHA Git, `npm ci` и зафиксированный lockfile. `npm run build` компилирует проект; `npm run artifact` также пересоздаёт перечень и модули. Закоммить полученные файлы вместе. Совместимый API staging отдельно проверяет байты. Необязательный предпросмотр для администратора запускает точный проверенный Worker в доверенной изоляции с непрозрачным origin; публичный запуск закрыт. На сервере платформы произвольные скрипты импортированного репозитория не запускаются.

## Манифест и SDK

Идентификатор публичного примера — `frontier-race-example`; `sbr` и `all` зарезервированы. `schemaVersion: 2` — формат манифеста, `sdkVersion: "1"` — версия контракта хоста. Версия npm-пакета и SHA Git являются отдельными значениями. Значение-заглушка `0.0.0` не доказывает ни установку, ни доступность версии.

Поля: `schemaVersion`, `id`, `name`, `description`, `sdkVersion`, `entrypoint`, `views`, необязательные `immersiveViews`, `scopeJustifications`, `network`, `achievements`, обязательные `scopes` и `availability`. Название и описание содержат локали `en`, `ru`, `uk`, `be`. `entrypoint` — относительный путь к `.js`/`.mjs`, без URL, выхода из каталога или символьной ссылки. Представления — уникальные идентификаторы в нижнем регистре, обязательное `overview`, immersive-представления — подмножество общего списка. Доступность — постоянная `{kind:"permanent"}` или сезонная с UTC-датами `startsAt` и `endsAt`, начало строго раньше окончания. Манифест — декларация, а не разрешение.

```ts
import activities from '@sharpichka/sdk/activities';
import { readFile } from 'node:fs/promises';

const raw = JSON.parse(await readFile('sharpy.activity.json', 'utf8'));
const activity = activities.openManifest(raw);
console.log(activity.getId(), activity.getName('ru'));
console.log(activity.getViews(), activity.getAvailability());
console.log(activity.isAvailable(false));
```

`activities.newActivity(id)` возвращает построитель: `setName`, `setDescription`, `setEntrypoint`, `setViews`, `setImmersiveViews`, `setScopes`, `setPermanent` или `setSeasonal`, `build`. `openManifest()` проверяет JSON, не запуская точку входа. `tryOpenManifest()` вернёт null при ошибке. `toJSON()` возвращает копию данных.

### Достижения и сетевые декларации (SDK 0.8.0)

Пример использует опубликованный пакет `@sharpichka/sdk@0.8.0`. Локальный предпросмотр показывает эти API без подключения к боевому хосту. Точную версию смотри в `package-lock.json`.

```ts
import achievements from '@sharpichka/sdk/achievements';
import { FRONTIER_ACHIEVEMENT_DEFINITIONS } from '../../src/frontier-achievements.js';

const catalog = achievements.catalog(FRONTIER_ACHIEVEMENT_DEFINITIONS);
const reader = catalog.read({
  async getState(id) {
    // Fixture only; an authenticated host supplies production state.
    if (id !== 'frontier-race') return { progress: 0, unlocked: false, unlockedAt: null };
    return { progress: 0, unlocked: true, unlockedAt: '2026-03-01T10:00:00.000Z' };
  },
});
console.log(await reader.getAchievement('frontier-race'));
console.log(await reader.getProgress('frontier-race')); // 0
console.log(await reader.isUnlocked('frontier-race')); // true: finished without a medal
```

Редактируйте ID и пороги достижений в `activity.config.mjs`, а название и описание активности/достижений в четырёх файлах `locales/{en,ru,uk,be}.json`. Каждый файл указывает свой locale и содержит ровно объявленные ID с полями title и description. `npm run metadata` создаёт исполняемый каталог `src/frontier-achievements.json` и манифест проверки; `npm run metadata:check` выявляет расхождения. Авторская конфигурация соответствует форме SDK 0.9, с Date для сезонного периода и фиксированной генерируемой точкой входа; проверку wire-формата пока выполняет опубликованный SDK 0.8. Условия реализованы в TypeScript: финиш без медали разблокирует достижение с рангом 0, ранги 1–3 соответствуют бронзе/серебру/золоту; отдельное медальное достижение требует конкретную медаль, а реликвии остаются предметами. Доверенный серверный вычислитель получает подтвержденные сведения, но сам ничего не сохраняет и не выдает. Демо рассчитывает только локальную историю.

Одни и те же JSON-определения и TS-условия используются в проверяемом
каталоге правил SDK:

```ts
import achievements from '@sharpichka/sdk/achievements';
import {
  FRONTIER_ACHIEVEMENT_DEFINITIONS, FRONTIER_ACHIEVEMENT_RULES,
  type FrontierRuleEvidence, type FrontierAchievementId,
} from '../../src/frontier-achievements.js';

const rules = achievements.createRuleCatalog<FrontierRuleEvidence, FrontierAchievementId>(
  FRONTIER_ACHIEVEMENT_DEFINITIONS, FRONTIER_ACHIEVEMENT_RULES,
);
const proposal = rules.evaluateOne('frontier-race', { completed: true, tier: 'none' });
console.log(proposal.progress, proposal.unlocked); // 0, true
```

Реальный контракт операций SBR подключается доверенным хостом к конкретным
обработчикам через `@sharpichka/sdk/activity-operations`. Это отдельный
внутрипроцессный механизм, который не выдаётся стороннему worker. Изолированный
пример по-прежнему хранит только локальное состояние.

Адаптер чтения не выдаёт достижений. `connectHost()` предназначен для доверенных адаптеров; мутации требуют отдельной авторизации на хосте, идентификаторов операций и идемпотентного хранения. Локальное достижение порога не выдаёт автоматически достижения платформы.

SDK Activities 0.8 описывает необязательное поле `network`, как у Panels: `images`, `media`, `http` с точным `url` и списком разрешённых `methods` (`GET`, `POST`). По умолчанию сеть отсутствует. `builder.setNetwork({images: [], media: [], http: []})` задаёт декларацию, `activity.getNetwork()` возвращает безопасную копию. Фрагмент манифеста:

```json
{"network":{"images":[],"media":[],"http":[]}}
```

Совместимый хост отдельно проверяет и модерирует точные HTTPS-адреса и методы. Декларация сама по себе не разрешает fetch, загрузку скриптов, медиа или доступ к пользовательским данным. Публичный запуск пока закрыт; необязательный административный предпросмотр Worker принимает только пустые сетевые списки.

## Контракт Worker (SDK 0.8)

Маркер runtime находится в `sharpy.activity.package.json`, а не в манифесте активности v1. Собери один классический Worker и передай на проверку его точные байты. Хост передаёт только ID активности и заявленное представление; отображай ограниченное дерево элементов, обрабатывай кнопки и не используй клиентский прогресс для выдачи реальных наград.

```ts
import worker, { type ActivityWorkerTransport } from '@sharpichka/sdk/activity-worker';

const scope = self as unknown as {
  postMessage(data: unknown): void;
  addEventListener(kind: 'message', listener: (event: { data: unknown }) => void): void;
};
const port: ActivityWorkerTransport = {
  postMessage: message => scope.postMessage(message),
  onmessage: null,
};
scope.addEventListener('message', event => port.onmessage?.(event));
worker.createApp(port, {
  onInit(context, app) {
    app.render(worker.view().addHeading(context.activityId).addButton('start', 'Старт'));
  },
  onPress(id, app) {
    if (id === 'start') app.render(worker.view().addText('Локальный пример запущен'));
  },
});
```

Это переносимый структурный адаптер выделенного Worker, как в `worker/activity.ts`. Команда `npm run artifact` создаёт маркер, точный перечень SHA-256 и собранный entrypoint. Отдельные импорты кода и HTTP в рантайме запрещены.

## Импорт метаданных в Sharpy

1. Подготовь и закоммить корневой `sharpy.activity.json` и скомпилированную точку входа как обычные файлы Git. Полный SHA из 40 символов нижнего регистра можно получить командой `git rev-parse HEAD`. Не указывай имя ветки, тег или ссылку на релиз.
2. Оператор Sharpy добавляет `Sharpy-Interactive/Activity.Sharpy.SBR` в серверный список `SHARPY_ACTIVITY_GITHUB_REPOSITORIES`. Репозитории за пределами этой организации пока не принимаются. Для публичного репозитория закрытый токен не требуется; если импорт закрытого репозитория настроен, используется ограниченный серверный `SHARPY_ACTIVITY_GITHUB_TOKEN`, не передаваемый браузеру.
3. Открой Админка → Активности → Импорт репозитория. При наличии полномочий открой супердоступ, выбери разрешённый репозиторий и вставь полный SHA. Нажми **Импортировать метаданные**.
4. Проверь черновик: репозиторий и SHA коммита, SHA-256 манифеста, Git SHA точки входа, локализацию, требование аккаунта, представления. Укажи причину решения, выбери **Подтвердить метаданные** или **Отклонить**.
5. После проверки метаданных остаётся статус **Запуск закрыт**. В совместимой админке выбери **Проверить состояние пакета → Подготовить и проверить файлы**, проверь дайджест двух файлов и отдельно одобри их с причиной. Если оператор явно установил `SHARPY_ACTIVITY_WORKER_PREVIEW_ENABLED=true`, уполномоченный администратор может открыть **Изолированный предпросмотр** в браузере с проверенной изоляцией. HTML пакета не исполняется, только точный проверенный Worker. Публичный запуск и реальные начисления закрыты. Встроенный SBR продолжает работать через существующий лаунчер при выполнении его обычных условий.

Если репозитория нет в списке, оператору нужно проверить конфигурацию. Если SHA не принимается, проверь наличие коммита и обычных файлов манифеста и точки входа именно в этой ревизии. Если GitHub недоступен или исчерпана квота, операцию можно повторить позже; импорт не обходит проверку. Одобренные метаданные не равнозначны одобренной публикации или запуску.

## Изолированный Worker и оставшийся публичный запуск

Изолированный предпросмотр реализован как необязательный путь для администратора, а не публичная публикация. Worker использует `worker.createApp` и декларативные элементы интерфейса хоста; сеть, DOM и продакшен-начисления недоступны. Общий публичный жизненный цикл и доверенный адаптер прогресса остаются следующим этапом. Подробнее: [архитектура запуска](Runtime-design-ru.md).

## Проверки и лицензия

Проверь `npm test`, `npm run demo`, локальный предпросмотр, повторные точки, истечение таймера, историю завершений и перезапуск. Перед изменениями проверяй `git diff` и lockfile. В примере нет продакшен-ключей, аккаунтов, постоянного рейтинга или доступа к сторонней сети. MIT относится к собственному коду примера, но не к другим проектам Sharpy или сторонним материалам. [Репозиторий SDK](https://github.com/Sharpy-Interactive/App.Sharpy.SDK) · [Шаблон активности](https://github.com/Sharpy-Interactive/Template.Sharpy.Activity).
