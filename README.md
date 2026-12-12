# Car Audio Simulator

**[Открыть Car Audio Simulator](https://zaharzelensky-cmd.github.io/car-audio-simulator/)**

Браузерный симулятор автомобильной аудиосистемы. ВАЗ-2107 и ВАЗ-2104 реагируют на низкие частоты музыки. Звуковое давление, износ, напряжение и температура — показатели игровой модели.

## Запуск

Откройте **index.html** в современном браузере или запустите в корне проекта локальный HTTP-сервер.

    python -m http.server 8765

Затем откройте [локальную страницу](http://127.0.0.1:8765/). Сборка и установка зависимостей для приложения не требуются. Нажмите кнопку воспроизведения для запуска встроенного бита **Night Drive** или выберите локальный MP3, WAV либо OGG. Доступность конкретного кодека зависит от браузера. Все данные аудиофайлов остаются в браузере.

## Испытание

- Ползунки управляют громкостью, басом, окнами и целевой скоростью. Чтобы разогнаться, включите двигатель. Фары управляются отдельно.
- **Макс. нагрузка** включает мощный комплект с аккумулятором 45 А·ч, закрывает окна и запускает текущий трек. При сильном басе усилитель перегревается, а критическая перегрузка вызывает искры и дым. После отказа звук останавливается.
- Повторное нажатие **Макс. нагрузка** возвращает прежние настройки. **Ремонт** восстанавливает кузов, аккумулятор и аудиосистему.

## Устройство

- **audio.js** содержит синтез демо-бита, загрузку аудио, плеер, низкочастотный фильтр и AnalyserNode. Частоты измеряются после регулировки громкости и ограничения пиков.
- **scene.js** рисует и анимирует город, машину и эффекты в HTML5 Canvas. Басовые импульсы приводят в движение подвеску и запускают звуковые волны.
- **app.js** связывает плеер и управление с моделью напряжения, нагрева, давления и износа. Анимация работает через requestAnimationFrame.
- **style.css** задаёт адаптивную компоновку.

## GitHub Pages

Источник публикации — корень ветки **main**. Файл **.nojekyll** включает публикацию статических файлов. GitHub Pages обновляет сайт после каждого изменения ветки. Путь к ресурсам задан относительно страницы, поэтому приложение работает по адресу репозитория и в корне домена.

## Графика и шрифт

Встроенный ImageGen использован для трёх растровых ресурсов. Промпты описывали следующие сцены.

- **assets/vaz-2107.webp** — one pure white VAZ-2107 classic Soviet four-door sedan, exact right-facing orthographic side profile, authentic angular silhouette, crisp door lines, realistic silver steel wheels, pale cyan nighttime rim lighting, transparent background.
- **assets/vaz-2104.webp** — one muted periwinkle-blue VAZ-2104 classic station wagon, exact right-facing orthographic side profile, long cargo glass and a tall squared rear hatch, detailed door trim, cool cyan nighttime rim lighting, transparent background.
- **assets/night-city.webp** — cinematic 3:1 side-scrolling background, eastern European apartments at night, indigo sky, warm lit windows, streetlights, clouds and moon, wet road across the foreground, without cars or text.

Шрифт Manrope размещён локально. Его лицензия находится в **assets/manrope-OFL.txt**.
