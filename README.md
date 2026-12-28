# Снежное ралли — Windows

Desktop-версия игры на Electron.

## Важно: добавить саму игру
В корень репозитория нужно положить исходный файл игры с именем `index.html`.
Без него оболочка Electron есть, но игрового содержимого нет. В репозитории уже лежат настройки, скрипты иконки и сборки.

## Сборка
После добавления `index.html` в ветку `main` GitHub Actions автоматически соберёт Windows-установщик и portable EXE.
Готовые файлы появятся во вкладке **Actions → Build Windows app → Artifacts → Snow-Rally-Windows**.

## Локальный запуск
Установи Node.js 22 LTS, затем:
```bash
npm install
npm start
```

## Структура
- `main.js` — окно Electron.
- `assets/icon.svg` — исходник иконки; PNG и ICO создаются автоматически.
- `scripts/` — подготовка игры, иконки и локальных файлов Three.js.
- `.github/workflows/build-windows.yml` — автоматическая сборка Windows.
