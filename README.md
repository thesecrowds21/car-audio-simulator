# Car Audio Simulator

**[Открыть Car Audio Simulator](https://thesecrowds21.github.io/car-audio-simulator/)**

Браузерный симулятор автомобильной аудиосистемы. ВАЗ-2107 и ВАЗ-2104 реагируют на низкие частоты музыки. Звуковое давление и напряжение — показатели игровой модели.

## Запуск

Откройте **index.html** в современном браузере или запустите в корне проекта локальный HTTP-сервер.

    python -m http.server 8765

Затем откройте [локальную страницу](http://127.0.0.1:8765/). Сборка и установка зависимостей для приложения не требуются. Нажмите кнопку воспроизведения, чтобы включить трек по умолчанию **ENZRO — Ты не бойся ночи**, или выберите локальный MP3, WAV либо OGG. После загрузки своего файла кнопка с нотой возвращает трек по умолчанию. Доступность конкретного кодека зависит от браузера. Плеер читает пользовательские файлы через локальный Blob URL и поддерживает перемотку длинных треков.

## Испытание

- **Усиление баса** поднимает низкие частоты и добавляет дребезг кузова, который строится из гармоник баса текущего трека.
- **Открытие окон** меняет тембр музыки. При закрытых окнах звук глуше, при открытых лучше слышны высокие частоты.
- Чтобы разогнаться, включите двигатель. Фары управляются отдельно.

## Устройство

- **audio.js** содержит синтез демо-бита, локальный плеер, акустический фильтр окон и параллельный канал дребезга. Детектор ударов отслеживает подъём энергии баса до обработки окон. Спектр плеера показывает итоговый сигнал после ограничения пиков.
- **scene.js** рисует и анимирует город, автомобиль и эффекты в HTML5 Canvas. Удары баса запускают волны и раскачивают кузов на подвеске. Колёса вращаются на отдельных осях. Устойчивый бас вызывает мелкую вибрацию кузова.
- **app.js** связывает плеер и управление с моделью напряжения и звукового давления. Анимация работает через requestAnimationFrame.
- **style.css** задаёт адаптивную компоновку.

## GitHub Pages

Источник публикации — корень ветки **main**. Файл **.nojekyll** включает публикацию статических файлов. GitHub Pages обновляет сайт после каждого изменения ветки. Путь к ресурсам задан относительно страницы, поэтому приложение работает по адресу репозитория и в корне домена.

## Графика и шрифт

Встроенный ImageGen использован для трёх растровых ресурсов. Промпты описывали следующие сцены.

- **assets/vaz-2107.webp** — one pure white VAZ-2107 classic Soviet four-door sedan, exact right-facing orthographic side profile, authentic angular silhouette, crisp door lines, realistic silver steel wheels, pale cyan nighttime rim lighting, transparent background.
- **assets/vaz-2104.webp** — one muted periwinkle-blue VAZ-2104 classic station wagon, exact right-facing orthographic side profile, long cargo glass and a tall squared rear hatch, detailed door trim, cool cyan nighttime rim lighting, transparent background.
- **assets/night-city.webp** — cinematic 3:1 side-scrolling background, eastern European apartments at night, indigo sky, warm lit windows, streetlights, clouds and moon, wet road across the foreground, without cars or text.

Шрифт Manrope размещён локально. Его лицензия находится в **assets/manrope-OFL.txt**.
