class YouTubeShortsAI {
  constructor() {
    this.panel = null;
    this.currentVideoId = null;
    this.isProcessing = false;
    this.autoSend = false;
    this.isDragging = false;
    this.startX = 0;
    this.startY = 0;
    this.initialX = 0;
    this.initialY = 0;
    this.init();
  }

  init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        this.createPanel();
        this.startObserver();
      });
    } else {
      this.createPanel();
      this.startObserver();
    }
  }

  createPanel() {
    const existingPanel = document.querySelector('.yt-shorts-ai-panel');
    if (existingPanel) {
      existingPanel.remove();
    }

    this.panel = document.createElement('div');
    this.panel.className = 'yt-shorts-ai-panel';
    this.panel.innerHTML = `
      <div class="yt-shorts-ai-header">
        <div class="yt-shorts-ai-title">🎥 YouTube Shorts AI</div>
        <div class="yt-shorts-ai-controls">
          <button class="yt-shorts-ai-btn" id="minimize-btn">−</button>
          <button class="yt-shorts-ai-btn" id="close-btn">×</button>
        </div>
      </div>
      <div class="yt-shorts-ai-content">
        <div class="yt-shorts-ai-section">
          <div class="yt-shorts-ai-section-title">Текущее видео</div>
          <div id="video-info">Не обнаружено Shorts видео</div>
        </div>
        
        <div class="yt-shorts-ai-section">
          <div class="yt-shorts-ai-section-title">Распознанный текст</div>
          <div class="yt-shorts-ai-text" id="recognized-text">Нажмите "Анализировать"</div>
          <div class="yt-shorts-ai-buttons">
            <button class="yt-shorts-ai-action-btn" id="analyze-btn">🎯 Анализировать</button>
            <button class="yt-shorts-ai-action-btn secondary" id="send-ai-btn" disabled>🤖 К нейросети</button>
          </div>
        </div>

        <div class="yt-shorts-ai-section">
          <div class="yt-shorts-ai-section-title">Ответ нейросети</div>
          <div class="yt-shorts-ai-text" id="ai-response">Ожидание ответа...</div>
          <div class="yt-shorts-ai-buttons">
            <button class="yt-shorts-ai-action-btn tertiary" id="post-comment-btn" disabled>💬 Опубликовать</button>
          </div>
        </div>

        <div class="yt-shorts-ai-section">
          <div class="yt-shorts-ai-section-title">Авторизация YouTube</div>
          <div class="yt-shorts-ai-buttons">
            <button class="yt-shorts-ai-action-btn" id="auth-btn">🔐 Авторизовать</button>
            <button class="yt-shorts-ai-action-btn secondary" id="check-auth-btn">🔄 Проверить</button>
          </div>
          <div class="yt-shorts-ai-status" id="auth-status">Не проверено</div>
        </div>

        <div class="yt-shorts-ai-auto-send">
          <label>Авто-отправка:</label>
          <div class="yt-shorts-ai-toggle" id="auto-send-toggle"></div>
        </div>

        <div class="yt-shorts-ai-status" id="status">Готов к работе</div>
      </div>
    `;

    document.body.appendChild(this.panel);
    this.attachEventListeners();
    this.makeDraggable();
    this.checkCurrentVideo();
    this.checkAuthStatus();
  }

  attachEventListeners() {
    document.getElementById('minimize-btn').addEventListener('click', () => this.toggleMinimize());
    document.getElementById('close-btn').addEventListener('click', () => this.panel.remove());
    document.getElementById('analyze-btn').addEventListener('click', () => this.analyzeVideo());
    document.getElementById('send-ai-btn').addEventListener('click', () => this.sendToAI());
    document.getElementById('post-comment-btn').addEventListener('click', () => this.postComment());
    document.getElementById('auth-btn').addEventListener('click', () => this.authYouTube());
    document.getElementById('check-auth-btn').addEventListener('click', () => this.checkAuthStatus());
    document.getElementById('auto-send-toggle').addEventListener('click', () => this.toggleAutoSend());
  }

  makeDraggable() {
    const header = this.panel.querySelector('.yt-shorts-ai-header');
    
    const onMouseMove = (e) => {
      if (!this.isDragging) return;
      
      const dx = e.clientX - this.startX;
      const dy = e.clientY - this.startY;
      
      this.panel.style.left = `${this.initialX + dx}px`;
      this.panel.style.top = `${this.initialY + dy}px`;
      this.panel.style.right = 'auto';
      this.panel.style.bottom = 'auto';
    };

    const onMouseUp = () => {
      this.isDragging = false;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    header.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.initialX = this.panel.offsetLeft;
      this.initialY = this.panel.offsetTop;
      
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  toggleMinimize() {
    const content = this.panel.querySelector('.yt-shorts-ai-content');
    const minimizeBtn = document.getElementById('minimize-btn');
    
    if (content.style.display === 'none') {
      content.style.display = 'block';
      minimizeBtn.textContent = '−';
    } else {
      content.style.display = 'none';
      minimizeBtn.textContent = '+';
    }
  }

  toggleAutoSend() {
    const toggle = document.getElementById('auto-send-toggle');
    this.autoSend = !this.autoSend;
    toggle.classList.toggle('active', this.autoSend);
    
    this.updateStatus(this.autoSend ? 'Авто-отправка включена' : 'Авто-отправка выключена');
  }

  startObserver() {
    let lastUrl = location.href;
    
    const observer = new MutationObserver(() => {
      const url = location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        this.checkCurrentVideo();
      }
    });
    
    observer.observe(document, { subtree: true, childList: true });
    
    window.addEventListener('popstate', () => {
      this.checkCurrentVideo();
    });
  }

  checkCurrentVideo() {
    const url = window.location.href;
    const shortsMatch = url.match(/youtube\.com\/shorts\/([^?]+)/);
    const videoMatch = url.match(/youtube\.com\/watch\?v=([^&]+)/);
    
    const videoId = shortsMatch ? shortsMatch[1] : (videoMatch ? videoMatch[1] : null);
    
    if (videoId && videoId !== this.currentVideoId) {
      this.currentVideoId = videoId;
      this.updateVideoInfo(videoId);
      
      if (this.autoSend) {
        setTimeout(() => this.analyzeVideo(), 1000);
      }
    } else if (!videoId) {
      this.currentVideoId = null;
      this.updateVideoInfo(null);
    }
  }

  updateVideoInfo(videoId) {
    const videoInfo = document.getElementById('video-info');
    
    if (videoId) {
      videoInfo.textContent = `Shorts: ${videoId}`;
      document.getElementById('analyze-btn').disabled = false;
    } else {
      videoInfo.textContent = 'Не обнаружено Shorts видео';
      document.getElementById('analyze-btn').disabled = true;
    }
    
    document.getElementById('recognized-text').textContent = 'Нажмите "Анализировать"';
    document.getElementById('ai-response').textContent = 'Ожидание ответа...';
    document.getElementById('send-ai-btn').disabled = true;
    document.getElementById('post-comment-btn').disabled = true;
  }

  async analyzeVideo() {
    if (!this.currentVideoId || this.isProcessing) return;
    
    this.isProcessing = true;
    this.updateStatus('Анализируем видео...');
    document.getElementById('analyze-btn').disabled = true;
    
    try {
      const response = await this.sendToServer('/analyze', {
        video_id: this.currentVideoId
      });
      
      if (response.success) {
        document.getElementById('recognized-text').textContent = response.text || 'Текст не распознан';
        document.getElementById('send-ai-btn').disabled = false;
        this.updateStatus('Текст распознан');
        
        if (this.autoSend) {
          setTimeout(() => this.sendToAI(), 500);
        }
      } else {
        this.updateStatus('Ошибка анализа: ' + (response.error || 'Неизвестная ошибка'));
      }
    } catch (error) {
      this.updateStatus('Ошибка соединения с сервером');
      console.error('Analysis error:', error);
    } finally {
      this.isProcessing = false;
      document.getElementById('analyze-btn').disabled = false;
    }
  }

  async sendToAI() {
    const text = document.getElementById('recognized-text').textContent;
    if (!text || text === 'Нажмите "Анализировать"' || this.isProcessing) return;
    
    this.isProcessing = true;
    this.updateStatus('Отправляем нейросети...');
    document.getElementById('send-ai-btn').disabled = true;
    
    try {
      const response = await this.sendToServer('/process-ai', {
        video_id: this.currentVideoId,
        text: text
      });
      
      if (response.success) {
        document.getElementById('ai-response').textContent = response.ai_response;
        document.getElementById('post-comment-btn').disabled = false;
        this.updateStatus('Ответ получен');
        
        if (this.autoSend) {
          setTimeout(() => this.postComment(), 500);
        }
      } else {
        this.updateStatus('Ошибка нейросети: ' + (response.error || 'Неизвестная ошибка'));
      }
    } catch (error) {
      this.updateStatus('Ошибка соединения с сервером');
      console.error('AI error:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  async postComment() {
    const aiResponse = document.getElementById('ai-response').textContent;
    if (!aiResponse || aiResponse === 'Ожидание ответа...' || this.isProcessing) return;
    
    this.isProcessing = true;
    this.updateStatus('Публикуем комментарий...');
    document.getElementById('post-comment-btn').disabled = true;
    
    try {
      const response = await this.sendToServer('/post-comment', {
        video_id: this.currentVideoId,
        comment: aiResponse
      });
      
      if (response.success) {
        this.updateStatus('Комментарий опубликован!');
      } else {
        this.updateStatus('Ошибка публикации: ' + (response.error || 'Неизвестная ошибка'));
      }
    } catch (error) {
      this.updateStatus('Ошибка соединения с сервером');
      console.error('Comment error:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  async authYouTube() {
    this.updateStatus('Запускаем авторизацию...');
    
    try {
      const response = await this.sendToServer('/auth-youtube', {});
      
      if (response.success) {
        this.updateStatus('Авторизация успешна!');
        this.checkAuthStatus();
      } else {
        this.updateStatus('Ошибка авторизации: ' + (response.error || 'Неизвестная ошибка'));
      }
    } catch (error) {
      this.updateStatus('Ошибка соединения с сервером');
      console.error('Auth error:', error);
    }
  }

  async checkAuthStatus() {
    try {
      const response = await fetch('http://localhost:5000/check-auth');
      const data = await response.json();
      
      const authStatus = document.getElementById('auth-status');
      if (data.authenticated) {
        authStatus.textContent = '✅ Авторизован';
        authStatus.style.color = '#4ECDC4';
      } else {
        authStatus.textContent = '❌ Не авторизован';
        authStatus.style.color = '#FF6B6B';
      }
    } catch (error) {
      document.getElementById('auth-status').textContent = '❌ Ошибка проверки';
    }
  }

  async sendToServer(endpoint, data) {
    const response = await fetch(`http://localhost:5000${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data)
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  }

  updateStatus(message) {
    const statusElement = document.getElementById('status');
    if (statusElement) {
      statusElement.textContent = message;
    }
  }
}

setTimeout(() => {
  try {
    new YouTubeShortsAI();
  } catch (error) {
    console.error('Failed to initialize YouTubeShortsAI:', error);
  }
}, 2000);
