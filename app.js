/* ============================================================
   NEXUS — lógica de la aplicación
   ============================================================ */
(() => {
  const $ = (id) => document.getElementById(id);

  const els = {
    sidebar: $('sidebar'), sidebarOpen: $('sidebarOpen'), sidebarClose: $('sidebarClose'), sidebarScrim: $('sidebarScrim'),
    newChatBtn: $('newChatBtn'), tempChatToggle: $('tempChatToggle'), searchChats: $('searchChats'), chatList: $('chatList'),
    openSettingsBtn: $('openSettingsBtn'),
    chatTitle: $('chatTitle'), tempBadge: $('tempBadge'),
    statusCluster: $('statusCluster'), statusText: $('statusText'),
    messages: $('messages'), emptyState: $('emptyState'),
    composerForm: $('composerForm'), messageInput: $('messageInput'), sendBtn: $('sendBtn'),
    attachmentsPreview: $('attachmentsPreview'),
    recordingBar: $('recordingBar'), recordingTime: $('recordingTime'), stopRecordingBtn: $('stopRecordingBtn'),
    attachImageBtn: $('attachImageBtn'), attachAudioBtn: $('attachAudioBtn'), recordBtn: $('recordBtn'),
    imageFileInput: $('imageFileInput'), audioFileInput: $('audioFileInput'),
    settingsOverlay: $('settingsOverlay'), closeSettingsBtn: $('closeSettingsBtn'), saveSettingsBtn: $('saveSettingsBtn'),
    apiKeyInput: $('apiKeyInput'), toggleKeyVisibility: $('toggleKeyVisibility'), modelInput: $('modelInput'),
    clearDataBtn: $('clearDataBtn'),
    confirmOverlay: $('confirmOverlay'), confirmTitle: $('confirmTitle'), confirmMessage: $('confirmMessage'),
    confirmCancelBtn: $('confirmCancelBtn'), confirmOkBtn: $('confirmOkBtn'),
    toast: $('toast'),
  };

  const DEFAULT_MODEL = 'meta/llama-3.3-70b-instruct';

  const state = {
    chats: [],          // chats guardados (IndexedDB)
    tempChat: null,      // chat temporal en memoria, si hay uno activo
    currentId: null,
    settings: { apiKey: '', model: DEFAULT_MODEL },
    pendingAttachments: [],
    isRecording: false,
  };

  function genId() {
    return (crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  // ============ ajustes ============
  function loadSettings() {
    try {
      const raw = localStorage.getItem('nexus_settings');
      if (raw) state.settings = { ...state.settings, ...JSON.parse(raw) };
    } catch (_) {}
  }
  function saveSettingsToStorage() {
    localStorage.setItem('nexus_settings', JSON.stringify(state.settings));
  }

  // ============ helpers de chat ============
  function isTemp(chat) { return !!chat && chat.temporary === true; }

  function getChatById(id) {
    if (state.tempChat && state.tempChat.id === id) return state.tempChat;
    return state.chats.find((c) => c.id === id) || null;
  }
  function getCurrentChat() { return getChatById(state.currentId); }

  function createChat(temporary) {
    const now = Date.now();
    return { id: genId(), title: temporary ? 'Chat temporal' : 'Nuevo chat', temporary, createdAt: now, updatedAt: now, messages: [] };
  }

  function newChat(temporary) {
    const chat = createChat(temporary);
    if (temporary) {
      state.tempChat = chat;
    } else {
      state.chats.unshift(chat);
    }
    state.currentId = chat.id;
    clearAttachments();
    els.messageInput.value = '';
    autosizeTextarea();
    renderSidebar();
    renderMessages();
    renderTopbar();
    closeSidebarMobile();
  }

  async function persistCurrentChat() {
    const chat = getCurrentChat();
    if (!chat || isTemp(chat)) return;
    chat.updatedAt = Date.now();
    await NexusDB.putChat(chat);
    const idx = state.chats.findIndex((c) => c.id === chat.id);
    if (idx > 0) { state.chats.splice(idx, 1); state.chats.unshift(chat); }
    renderSidebar();
  }

  async function deleteChat(id) {
    const ok = await showConfirm('Borrar chat', '¿Seguro que quieres borrar este chat? Esta acción no se puede deshacer.');
    if (!ok) return;
    if (state.tempChat && state.tempChat.id === id) {
      state.tempChat = null;
    } else {
      await NexusDB.deleteChat(id);
      state.chats = state.chats.filter((c) => c.id !== id);
    }
    if (state.currentId === id) {
      state.currentId = state.chats[0] ? state.chats[0].id : null;
    }
    renderSidebar();
    renderMessages();
    renderTopbar();
  }

  function selectChat(id) {
    state.currentId = id;
    clearAttachments();
    renderSidebar();
    renderMessages();
    renderTopbar();
    closeSidebarMobile();
  }

  // ============ render: sidebar ============
  function renderSidebar() {
    const filter = (els.searchChats.value || '').trim().toLowerCase();
    els.chatList.innerHTML = '';

    const all = [...(state.tempChat ? [state.tempChat] : []), ...state.chats];
    const visible = all.filter((c) => !filter || c.title.toLowerCase().includes(filter));

    if (!visible.length) {
      const hint = document.createElement('div');
      hint.className = 'chat-empty-hint';
      hint.textContent = filter ? 'Sin resultados.' : 'Aún no tienes chats guardados.';
      els.chatList.appendChild(hint);
      return;
    }

    for (const chat of visible) {
      const item = document.createElement('div');
      item.className = 'chat-item' + (chat.id === state.currentId ? ' active' : '') + (isTemp(chat) ? ' is-temp' : '');
      item.tabIndex = 0;
      item.setAttribute('role', 'button');

      const title = document.createElement('span');
      title.className = 'chat-item-title';
      title.textContent = chat.title;

      const del = document.createElement('button');
      del.className = 'chat-item-delete';
      del.setAttribute('aria-label', 'Borrar chat');
      del.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
      del.addEventListener('click', (e) => { e.stopPropagation(); deleteChat(chat.id); });

      item.appendChild(title);
      item.appendChild(del);
      item.addEventListener('click', () => selectChat(chat.id));
      item.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectChat(chat.id); });

      els.chatList.appendChild(item);
    }
  }

  function renderTopbar() {
    const chat = getCurrentChat();
    els.chatTitle.textContent = chat ? chat.title : 'Nexus';
    els.tempBadge.hidden = !chat || !isTemp(chat);
  }

  // ============ render: mensajes ============
  function renderMessages() {
    const chat = getCurrentChat();
    els.messages.innerHTML = '';
    if (!chat || !chat.messages.length) {
      els.messages.appendChild(els.emptyState);
      els.emptyState.hidden = false;
      return;
    }
    els.emptyState.hidden = true;
    for (const m of chat.messages) els.messages.appendChild(buildMessageRow(m));
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function buildMessageRow(m) {
    const row = document.createElement('div');
    row.className = 'msg-row ' + (m.role === 'user' ? 'user' : 'assistant');

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.textContent = m.role === 'user' ? 'tú' : 'N';

    const wrap = document.createElement('div');
    wrap.className = 'msg-bubble-wrap';

    if (m.attachments && m.attachments.length) {
      const attWrap = document.createElement('div');
      attWrap.className = 'msg-attachments';
      for (const a of m.attachments) {
        if (a.type === 'image') {
          const img = document.createElement('img');
          img.className = 'att-image';
          img.src = a.dataUrl;
          img.alt = a.name || 'imagen adjunta';
          attWrap.appendChild(img);
        } else if (a.type === 'audio') {
          const box = document.createElement('div');
          box.className = 'att-audio';
          const audio = document.createElement('audio');
          audio.controls = true;
          audio.src = a.dataUrl;
          const label = document.createElement('span');
          label.className = 'att-audio-label';
          label.textContent = a.transcript ? 'transcrito' : (a.name || 'audio');
          box.appendChild(audio);
          box.appendChild(label);
          attWrap.appendChild(box);
        }
      }
      wrap.appendChild(attWrap);
    }

    if (m.text) {
      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble' + (m.role === 'error' ? ' error' : '');
      bubble.textContent = m.text;
      wrap.appendChild(bubble);
    }

    const time = document.createElement('span');
    time.className = 'msg-time';
    time.textContent = formatTime(m.createdAt);
    wrap.appendChild(time);

    row.appendChild(avatar);
    row.appendChild(wrap);
    return row;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function pushMessage(chat, partial) {
    const msg = { id: genId(), createdAt: Date.now(), attachments: [], text: '', ...partial };
    chat.messages.push(msg);
    return msg;
  }

  // ============ estado "pensando" ============
  function setStatus(thinking) {
    els.statusCluster.classList.toggle('thinking', thinking);
    els.statusText.textContent = thinking ? 'pensando…' : 'listo';
    els.sendBtn.disabled = thinking;
  }

  // ============ adjuntos ============
  function renderAttachmentsPreview() {
    els.attachmentsPreview.innerHTML = '';
    els.attachmentsPreview.hidden = state.pendingAttachments.length === 0;
    state.pendingAttachments.forEach((att, i) => {
      const chip = document.createElement('div');
      chip.className = 'att-chip';
      if (att.type === 'image') {
        const img = document.createElement('img');
        img.src = att.dataUrl;
        chip.appendChild(img);
      } else {
        chip.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
      }
      const label = document.createElement('span');
      label.textContent = att.name || (att.type === 'image' ? 'imagen' : 'audio');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'att-chip-remove';
      remove.textContent = '✕';
      remove.addEventListener('click', () => { state.pendingAttachments.splice(i, 1); renderAttachmentsPreview(); });
      chip.appendChild(label);
      chip.appendChild(remove);
      els.attachmentsPreview.appendChild(chip);
    });
  }

  function clearAttachments() {
    state.pendingAttachments = [];
    renderAttachmentsPreview();
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function handleImageFiles(fileList) {
    for (const file of fileList) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await readFileAsDataUrl(file);
      state.pendingAttachments.push({ type: 'image', dataUrl, name: file.name });
    }
    renderAttachmentsPreview();
  }

  async function handleAudioFiles(fileList) {
    for (const file of fileList) {
      const dataUrl = await readFileAsDataUrl(file);
      state.pendingAttachments.push({ type: 'audio', dataUrl, name: file.name, transcript: null });
    }
    renderAttachmentsPreview();
  }

  // ============ grabación de audio ============
  let mediaRecorder = null, recordedChunks = [], recognition = null, liveTranscript = '', recordTimerInterval = null, recordSeconds = 0, mediaStream = null;

  function supportsRecording() {
    return !!(navigator.mediaDevices && window.MediaRecorder);
  }

  async function startRecording() {
    if (!supportsRecording()) { showToast('Tu navegador no permite grabar audio.'); return; }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (_) {
      showToast('No se pudo acceder al micrófono.');
      return;
    }
    recordedChunks = [];
    liveTranscript = '';
    mediaRecorder = new MediaRecorder(mediaStream);
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = onRecordingStopped;
    mediaRecorder.start();

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      try {
        recognition = new SR();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = navigator.language || 'es-ES';
        recognition.onresult = (e) => {
          let finalText = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
          }
          if (finalText) liveTranscript += finalText;
        };
        recognition.onerror = () => {};
        recognition.start();
      } catch (_) { recognition = null; }
    }

    state.isRecording = true;
    els.recordBtn.classList.add('recording');
    els.recordingBar.hidden = false;
    recordSeconds = 0;
    els.recordingTime.textContent = '0:00';
    recordTimerInterval = setInterval(() => {
      recordSeconds += 1;
      const m = Math.floor(recordSeconds / 60), s = recordSeconds % 60;
      els.recordingTime.textContent = `${m}:${String(s).padStart(2, '0')}`;
    }, 1000);
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    if (recognition) { try { recognition.stop(); } catch (_) {} }
    if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
    clearInterval(recordTimerInterval);
    state.isRecording = false;
    els.recordBtn.classList.remove('recording');
    els.recordingBar.hidden = true;
  }

  function onRecordingStopped() {
    const blob = new Blob(recordedChunks, { type: 'audio/webm' });
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const transcript = liveTranscript.trim();
      state.pendingAttachments.push({ type: 'audio', dataUrl, name: 'grabación.webm', transcript: transcript || null });
      renderAttachmentsPreview();
      if (transcript) {
        els.messageInput.value = (els.messageInput.value ? els.messageInput.value + ' ' : '') + transcript;
        autosizeTextarea();
      }
    };
    reader.readAsDataURL(blob);
  }

  // ============ envío de mensajes ============
  function autosizeTextarea() {
    els.messageInput.style.height = 'auto';
    els.messageInput.style.height = Math.min(els.messageInput.scrollHeight, 160) + 'px';
  }

  function buildApiMessages(chat) {
    const out = [];
    for (const m of chat.messages) {
      if (m.role === 'error') continue;
      if (m.role === 'user') {
        const imageAtts = (m.attachments || []).filter((a) => a.type === 'image');
        const audioAtts = (m.attachments || []).filter((a) => a.type === 'audio');
        let text = m.text || '';
        audioAtts.forEach((a) => {
          if (!a.transcript) text += `\n[Adjunto de audio: ${a.name || 'grabación'} — sin transcripción disponible]`;
        });
        if (imageAtts.length) {
          const content = [];
          if (text.trim()) content.push({ type: 'text', text });
          imageAtts.forEach((a) => content.push({ type: 'image_url', image_url: { url: a.dataUrl } }));
          out.push({ role: 'user', content });
        } else {
          out.push({ role: 'user', content: text });
        }
      } else if (m.role === 'assistant') {
        out.push({ role: 'assistant', content: m.text || '' });
      }
    }
    return out;
  }

  async function requestAssistantReply(chat) {
    setStatus(true);
    try {
      const res = await fetch('/.netlify/functions/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: state.settings.apiKey,
          model: state.settings.model || DEFAULT_MODEL,
          messages: buildApiMessages(chat),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status} al contactar a Nexus.`);
      pushMessage(chat, { role: 'assistant', text: data.content || '(respuesta vacía)' });
    } catch (err) {
      pushMessage(chat, { role: 'error', text: 'No se pudo obtener respuesta — ' + err.message });
    } finally {
      setStatus(false);
      renderMessages();
      persistCurrentChat();
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const text = els.messageInput.value.trim();
    const attachments = state.pendingAttachments;
    if (!text && attachments.length === 0) return;

    if (!state.settings.apiKey) {
      showToast('Configura tu clave de API de NVIDIA primero.');
      openSettings();
      return;
    }

    let chat = getCurrentChat();
    if (!chat) { newChat(els.tempChatToggle.checked); chat = getCurrentChat(); }

    pushMessage(chat, { role: 'user', text, attachments });

    if (chat.title === 'Nuevo chat' && text) {
      chat.title = text.length > 42 ? text.slice(0, 42).trim() + '…' : text;
      renderTopbar();
    }

    els.messageInput.value = '';
    autosizeTextarea();
    clearAttachments();
    renderMessages();
    persistCurrentChat();

    await requestAssistantReply(chat);
  }

  // ============ confirmaciones y toasts ============
  let confirmResolver = null;
  function showConfirm(title, message) {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmOverlay.hidden = false;
    return new Promise((resolve) => { confirmResolver = resolve; });
  }
  function closeConfirm(result) {
    els.confirmOverlay.hidden = true;
    if (confirmResolver) { confirmResolver(result); confirmResolver = null; }
  }

  let toastTimeout = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { els.toast.hidden = true; }, 3200);
  }

  // ============ ajustes: modal ============
  function openSettings() {
    els.apiKeyInput.value = state.settings.apiKey || '';
    els.modelInput.value = state.settings.model || DEFAULT_MODEL;
    els.settingsOverlay.hidden = false;
  }
  function closeSettings() { els.settingsOverlay.hidden = true; }

  function saveSettings() {
    state.settings.apiKey = els.apiKeyInput.value.trim();
    state.settings.model = els.modelInput.value.trim() || DEFAULT_MODEL;
    saveSettingsToStorage();
    closeSettings();
    showToast('Ajustes guardados.');
  }

  async function clearAllData() {
    const ok = await showConfirm('Borrar todos los datos', 'Se eliminarán todos tus chats guardados y tu clave de API de este navegador. No se puede deshacer.');
    if (!ok) return;
    await NexusDB.clearAll();
    localStorage.removeItem('nexus_settings');
    state.chats = [];
    state.tempChat = null;
    state.currentId = null;
    state.settings = { apiKey: '', model: DEFAULT_MODEL };
    closeSettings();
    renderSidebar();
    renderMessages();
    renderTopbar();
    showToast('Datos borrados.');
  }

  // ============ sidebar móvil ============
  function openSidebarMobile() { els.sidebar.classList.add('open'); els.sidebarScrim.classList.add('show'); }
  function closeSidebarMobile() { els.sidebar.classList.remove('open'); els.sidebarScrim.classList.remove('show'); }

  // ============ eventos ============
  function bindEvents() {
    els.newChatBtn.addEventListener('click', () => newChat(els.tempChatToggle.checked));
    els.tempChatToggle.addEventListener('change', () => {
      if (els.tempChatToggle.checked) newChat(true);
    });
    els.searchChats.addEventListener('input', renderSidebar);

    els.composerForm.addEventListener('submit', handleSubmit);
    els.messageInput.addEventListener('input', autosizeTextarea);
    els.messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); els.composerForm.requestSubmit(); }
    });

    els.attachImageBtn.addEventListener('click', () => els.imageFileInput.click());
    els.imageFileInput.addEventListener('change', (e) => { handleImageFiles(e.target.files); e.target.value = ''; });
    els.attachAudioBtn.addEventListener('click', () => els.audioFileInput.click());
    els.audioFileInput.addEventListener('change', (e) => { handleAudioFiles(e.target.files); e.target.value = ''; });
    els.recordBtn.addEventListener('click', () => { state.isRecording ? stopRecording() : startRecording(); });
    els.stopRecordingBtn.addEventListener('click', stopRecording);

    els.openSettingsBtn.addEventListener('click', openSettings);
    els.closeSettingsBtn.addEventListener('click', closeSettings);
    els.saveSettingsBtn.addEventListener('click', saveSettings);
    els.clearDataBtn.addEventListener('click', clearAllData);
    els.toggleKeyVisibility.addEventListener('click', () => {
      const show = els.apiKeyInput.type === 'password';
      els.apiKeyInput.type = show ? 'text' : 'password';
      els.toggleKeyVisibility.textContent = show ? 'ocultar' : 'mostrar';
    });
    els.settingsOverlay.addEventListener('click', (e) => { if (e.target === els.settingsOverlay) closeSettings(); });

    els.confirmCancelBtn.addEventListener('click', () => closeConfirm(false));
    els.confirmOkBtn.addEventListener('click', () => closeConfirm(true));
    els.confirmOverlay.addEventListener('click', (e) => { if (e.target === els.confirmOverlay) closeConfirm(false); });

    els.sidebarOpen.addEventListener('click', openSidebarMobile);
    els.sidebarClose.addEventListener('click', closeSidebarMobile);
    els.sidebarScrim.addEventListener('click', closeSidebarMobile);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeSettings(); closeConfirm(false); }
    });
  }

  // ============ arranque ============
  async function init() {
    loadSettings();
    bindEvents();
    try {
      state.chats = await NexusDB.getAllChats();
    } catch (_) {
      state.chats = [];
    }
    state.currentId = state.chats[0] ? state.chats[0].id : null;
    renderSidebar();
    renderMessages();
    renderTopbar();
    if (!state.settings.apiKey) {
      setTimeout(() => { showToast('Configura tu clave de API de NVIDIA para empezar.'); openSettings(); }, 400);
    }
  }

  init();
})();
