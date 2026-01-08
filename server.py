from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import tempfile
import subprocess
import speech_recognition as sr
import ffmpeg
import requests
import json
import google.oauth2.credentials
import google_auth_oauthlib.flow
import googleapiclient.discovery
import googleapiclient.errors
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

app = Flask(__name__)
CORS(app)

SCOPES = ["https://www.googleapis.com/auth/youtube.force-ssl"]
API_SERVICE_NAME = "youtube"
API_VERSION = "v3"
TOKEN_FILE = "token.json"

def load_system_prompt():
    try:
        with open('system_prompt.txt', 'r', encoding='utf-8') as f:
            return f.read().strip()
    except:
        return "Проанализируй текст и дай содержательный комментарий."

def chat_with_ollama(prompt, model="deepseek-v3.1:671b-cloud"):
    url = "http://localhost:11434/api/generate"
    
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.7, "top_p": 0.9}
    }
    
    try:
        response = requests.post(url, json=payload, timeout=60)
        response.raise_for_status()
        return response.json()["response"]
    except:
        return "Ошибка подключения к нейросети"

def get_youtube_service():
    creds = None
    if os.path.exists(TOKEN_FILE):
        print("🔑 Найден сохраненный токен...")
        creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            print("🔄 Обновляем токен...")
            try:
                creds.refresh(Request())
                with open(TOKEN_FILE, 'w') as token:
                    token.write(creds.to_json())
                print("✅ Токен обновлен")
            except Exception as e:
                print(f"❌ Ошибка обновления токена: {e}")
                creds = None
        
        if not creds:
            print("❌ Нет валидного токена. Нужна авторизация.")
            return None
    
    try:
        youtube = googleapiclient.discovery.build(
            API_SERVICE_NAME, API_VERSION, credentials=creds)
        print("✅ YouTube сервис создан")
        return youtube
    except Exception as e:
        print(f"❌ Ошибка создания YouTube сервиса: {e}")
        return None

def download_audio(video_url, temp_dir):
    try:
        print("📥 Загружаем аудио с YouTube...")
        
        command = [
            'yt-dlp', 
            '-f', 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
            '--extract-audio',
            '--audio-format', 'best',
            '--audio-quality', '0',
            '--ignore-errors', 
            '--no-warnings', 
            '--no-playlist',
            '--no-post-overwrites',
            '-o', os.path.join(temp_dir, 'audio.%(ext)s'), 
            video_url
        ]
        
        print("🚀 Запускаем yt-dlp для скачивания аудио...")
        result = subprocess.run(command, capture_output=True, text=True, timeout=120)
        
        if result.returncode != 0:
            print(f"❌ Ошибка yt-dlp: {result.stderr}")
            fallback_command = [
                'yt-dlp',
                '-f', 'bestaudio',
                '--ignore-errors', 
                '--no-warnings',
                '--no-playlist',
                '-o', os.path.join(temp_dir, 'audio.%(ext)s'),
                video_url
            ]
            print("🔄 Пробуем fallback метод...")
            result = subprocess.run(fallback_command, capture_output=True, text=True, timeout=120)
            
            if result.returncode != 0:
                print(f"❌ Fallback тоже не сработал: {result.stderr}")
                return None
        
        for file in os.listdir(temp_dir):
            if file.startswith('audio.') and os.path.getsize(os.path.join(temp_dir, file)) > 1000:
                audio_path = os.path.join(temp_dir, file)
                file_size = os.path.getsize(audio_path) / (1024 * 1024)
                print(f"✅ Аудио загружено: {file} ({file_size:.1f} MB)")
                return audio_path
        
        print("❌ Аудио файл не найден или слишком маленький")
        return None
        
    except subprocess.TimeoutExpired:
        print("❌ Таймаут при скачивании аудио")
        return None
    except Exception as e:
        print(f"❌ Ошибка при загрузке аудио: {e}")
        return None

def convert_to_wav(input_path):
    """Конвертируем в WAV используя ffmpeg-python"""
    try:
        print("🔄 Конвертируем в WAV...")
        
        wav_path = input_path.rsplit('.', 1)[0] + '.wav'
        
        (
            ffmpeg
            .input(input_path)
            .output(
                wav_path, 
                acodec='pcm_s16le',  # 16-bit PCM
                ac=1,                # моно
                ar='16000',          # 16kHz
                af='highpass=f=300,lowpass=f=3000'
            )
            .overwrite_output()
            .run(quiet=True, capture_stderr=True)
        )
        
        if os.path.exists(wav_path) and os.path.getsize(wav_path) > 1000:
            print(f"✅ Конвертировано в WAV: {wav_path}")
            return wav_path
        else:
            print("❌ Конвертированный файл не создан или слишком маленький")
            return None
            
    except Exception as e:
        print(f"❌ Ошибка конвертации: {e}")
        return None

def transcribe_audio(audio_path):
    try:
        print("🔊 Начинаем распознавание речи...")
        
        wav_path = convert_to_wav(audio_path)
        if not wav_path:
            return None
        
        recognizer = sr.Recognizer()
        
        file_size = os.path.getsize(wav_path) / (1024 * 1024)
        print(f"📁 Размер WAV файла: {file_size:.2f} MB")
        
        with sr.AudioFile(wav_path) as source:
            print("🎙️ Настраиваем качество звука...")
            recognizer.adjust_for_ambient_noise(source, duration=1.0)
            
            print("🎙️ Записываем аудио...")
            audio_data = recognizer.record(source)
            
            print("🌐 Отправляем в Google Speech Recognition...")
            text = recognizer.recognize_google(
                audio_data, 
                language='ru-RU',
                show_all=False
            )
            
        print("✅ Текст успешно распознан")
        
        os.remove(wav_path)
        
        return text
        
    except sr.UnknownValueError:
        print("❌ Не удалось распознать речь")
        return None
    except sr.RequestError as e:
        print(f"❌ Ошибка сервиса распознавания: {e}")
        return None
    except Exception as e:
        print(f"❌ Ошибка при распознавании текста: {e}")
        return None

@app.route('/analyze', methods=['POST'])
def analyze_video():
    data = request.json
    video_id = data.get('video_id')
    
    if not video_id:
        return jsonify({'success': False, 'error': 'No video ID'})
    
    video_url = f"https://youtube.com/shorts/{video_id}"
    temp_dir = tempfile.mkdtemp()
    print(f"📁 Создана временная папка: {temp_dir}")
    
    try:
        audio_path = download_audio(video_url, temp_dir)
        if not audio_path:
            return jsonify({'success': False, 'error': 'Не удалось скачать аудио'})
        

        transcribed_text = transcribe_audio(audio_path)
        

        if audio_path and os.path.exists(audio_path):
            os.remove(audio_path)
        for file in os.listdir(temp_dir):
            file_path = os.path.join(temp_dir, file)
            if os.path.isfile(file_path):
                os.remove(file_path)
        os.rmdir(temp_dir)
        
        if transcribed_text:
            print(f"📝 Распознано {len(transcribed_text)} символов")
            return jsonify({
                'success': True,
                'text': transcribed_text,
                'source': 'audio'
            })
        else:
            return jsonify({'success': False, 'error': 'Не удалось распознать речь'})
        
    except Exception as e:

        try:
            if 'audio_path' in locals() and audio_path and os.path.exists(audio_path):
                os.remove(audio_path)
            for file in os.listdir(temp_dir):
                os.remove(os.path.join(temp_dir, file))
            os.rmdir(temp_dir)
        except:
            pass
            
        return jsonify({'success': False, 'error': str(e)})

@app.route('/process-ai', methods=['POST'])
def process_ai():
    data = request.json
    text = data.get('text')
    
    if not text:
        return jsonify({'success': False, 'error': 'No text provided'})
    
    try:
        system_prompt = load_system_prompt()
        full_prompt = f"{system_prompt}\n\nТекст: {text}"
        ai_response = chat_with_ollama(full_prompt)
        
        return jsonify({
            'success': True,
            'ai_response': ai_response
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/post-comment', methods=['POST'])
def post_comment():
    data = request.json
    video_id = data.get('video_id')
    comment = data.get('comment')
    
    if not video_id or not comment:
        return jsonify({'success': False, 'error': 'Missing video ID or comment'})
    
    try:
        youtube = get_youtube_service()
        if not youtube:
            return jsonify({'success': False, 'error': 'YouTube not authorized'})
        
        if len(comment) > 5000:
            comment = comment[:4997] + "..."
        
        request_obj = youtube.commentThreads().insert(
            part="snippet",
            body={
                "snippet": {
                    "videoId": video_id,
                    "topLevelComment": {
                        "snippet": {"textOriginal": comment}
                    }
                }
            }
        )
        
        request_obj.execute()
        return jsonify({'success': True})
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/auth-youtube', methods=['POST'])
def auth_youtube():
    try:
        print("🔐 Запускаем авторизацию YouTube...")
        flow = google_auth_oauthlib.flow.InstalledAppFlow.from_client_secrets_file(
            "client_secrets.json", SCOPES)
        
        creds = flow.run_local_server(port=8080)
        
        with open(TOKEN_FILE, 'w') as token:
            token.write(creds.to_json())
        
        print("✅ Авторизация успешна, токен сохранен")
        return jsonify({'success': True})
    except Exception as e:
        print(f"❌ Ошибка авторизации: {e}")
        return jsonify({'success': False, 'error': str(e)})

@app.route('/check-auth', methods=['GET'])
def check_auth():
    youtube = get_youtube_service()
    if youtube:
        return jsonify({'success': True, 'authenticated': True})
    else:
        return jsonify({'success': True, 'authenticated': False})

if __name__ == '__main__':
    print("🚀 Запускаем YouTube Shorts AI Server...")
    print("📡 Сервер доступен по адресу: http://localhost:5000")
    print("🎯 Используем только распознавание аудио (без субтитров)")
    app.run(host='0.0.0.0', port=5000, debug=True)
