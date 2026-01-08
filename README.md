# DeepCooments
## Что такое DeepCooments?
Это OpenSource проект состоящий из расширения для браузера(тестированное и разработанное под chromium и ему подобные) и серверной части написанной на языке python, созданный для комменирования Youtube Shorts видео при помощи ии.

## Подготовка
### Установите python библиотеки:
```
pip install Flask
pip install flask-cors
pip install SpeechRecognition
pip install ffmpeg-python
pip install requests
pip install google-api-python-client
pip install google-auth-oauthlib
pip install google-auth-httplib2
```

### Как авторизовать OAuth
Заходим на сайт https://console.cloud.google.com > Select a project >  New Project > Указываем имя > Create > Select a project > Выбираем ваш проект > https://console.cloud.google.com/auth/overview > Get started > Заполняем App Information > в Audience выбираем External > В Contact Information указываем почту > в Metrics нажимаем Create OAuth client > Application type ставим Desktop App > Снизу Download JSON > Файл перемещаем в папку с сервером и называем client_secrets.json

### Пишем промт с пожеланиями нейросети
Пример: system_prompt.txt:
```
ты должен матерится, токсичить и придератся до всего. использовать сарказм но в своём стиле: смайлики, всякие звёздочки и другое форматирование. комментируй видео, я тебе отправлю текст видео.
```
### Примечание: используется FFmpeg, его нужно устанавливать вручную: Linux: `sudo apt install ffmpeg`. macOS: `brew install ffmpeg`. Windows: Скачать бинарные файлы с официального сайта и добавить путь к ним в PATH. 

## Использование
Запустите серверную часть и добавьте расширение в браузер.
Запустите Ollama сервер: `ollama run deepseek-v3.1:671b-cloud`
При открытии Youtube в появившимся меню в пункте Авторизация YouTube нажмите Авторизовать.
Выберете необходимое Shorts видео и в меню нажмите Анализировать, если в тексте мало ошибок и вы считаете что он допустим то нажмите К нейросети и ждите ответа, затем нажмите Опубликовать.
