# Снежное ралли — Windows

Desktop-версия игры на Electron.

## Сборка
GitHub Actions автоматически собирает Windows-установщик и portable EXE после push в `main`.
Артефакт появится во вкладке **Actions → Build Windows app → Artifacts**.

## Локальный запуск
Установи Node.js 22 LTS, затем:
```bash
npm install
npm start
```

Исходная игровая страница хранится в сжатых частях `assets/game.html.gz.b64.part*`; скрипт подготовки восстанавливает её в `index.html`.
