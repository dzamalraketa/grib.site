# «Мир грибов» — griby-site

Иллюстрированный справочник о грибах на русском и английском языках.
Построен на [Eleventy](https://www.11ty.dev/) v3, деплой через GitHub Pages.

## Стек

- Eleventy 3.x (шаблонизатор Nunjucks)
- Markdown + YAML front matter
- Чистый CSS (custom properties, light/dark тема)
- Pagefind (полнотекстовый поиск, статика, без бэкенда)
- Cloudflare Worker (форма обратной связи)
- GitHub Actions + GitHub Pages

## Структура

```
src/
├── _data/          # глобальные данные (site.json)
├── _includes/      # layouts и partials (Nunjucks)
├── assets/         # css, js, img, fonts (pass-through)
├── en/             # английская версия
├── sezon.njk       # календарь по месяцам
├── issledovaniya/  # обзоры публикаций
├── griby/          # карточки видов (.md)
├── stati/          # статьи блога (.md)
├── temy/           # тематические обзоры (.njk)
├── o-proekte.md
├── istochniki.md
├── kontakty.njk
└── index.njk
```

## Команды

```bash
npm install      # установить зависимости
npm start        # локальный dev-сервер (с livereload)
npm run build    # сборка в _site/ + индексация Pagefind
python3 scripts/check-seo.py  # проверить ссылки, метаданные и карту сайта
npm run clean    # удалить _site/
```

Сборка проверяет редакционные отметки перед запуском Eleventy. После индексации
скрипт `scripts/check-catalog.js` сопоставляет переводы, фотографии, фильтры,
сезонность и сравнения в итоговых страницах. Наблюдения по месяцам задаются
в `src/_data/fieldCalendar.json`, группы похожих видов в `src/_data/fieldComparisons.json`.
Для поиска по дополнительным именам в каталоге используйте массив `aliases` в карточке.

## Деплой

При push в ветку `main` GitHub Actions собирает сайт и публикует на GitHub Pages
(workflow `.github/workflows/deploy.yml`). В настройках репозитория:
**Settings → Pages → Source → GitHub Actions**.

Домен: **grib.site** (кастомный). Файл `src/CNAME` содержит имя домена и
копируется в корень `_site/` при сборке. DNS настраивается у регистратора.

## Статистика посещений

В режиме DNS only график Overview в Cloudflare не учитывает HTTP-запросы к GitHub Pages.
Для [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/about/) предусмотрена отдельная настройка.
Поле `webAnalyticsToken` в `src/_data/site.json` принимает только публичный идентификатор сайта
из атрибута `data-cf-beacon` в коде Web Analytics. Пустое значение отключает скрипт.
Не используйте API-ключ аккаунта. После подключения смотрите отчёт Web Analytics.

## Контент-принципы

- Никакого дословного копирования материалов с paulstamets.com, fungi.com,
  hostdefense.com — только адаптированный пересказ с указанием источника.
- Каждая карточка/статья обязана иметь `verified: true` и блок `sources`,
  иначе сборка завершится с ошибкой.
- Дисклеймеры (`foraging`, `health`, `psilocybin`) вставляются автоматически
  шаблоном, не вручную.
