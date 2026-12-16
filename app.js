/**
 * =====================================================================
 * 【閱讀教練・無師自通精讀系統】app.js
 * 支援語言切換（英文 en / 日文 ja）、Step 1–3 教材生成與全螢幕逐句／篇章精讀
 * =====================================================================
 */
let studyLang = localStorage.getItem('rc_study_lang') || 'en'; // 'en' | 'ja'
let ttsRate = parseFloat(localStorage.getItem('rc_tts_rate')) || 0.8;
let currentSpeakingBtn = null;

let coachRawText = '';
let coachJsonPrompt = '';
let coachJsonPaste = '';
let coachDataCache = null;
let coachCurrentSentIdx = 0;
let coachReturnViewMode = 'main'; // 'main' | 'sent' | 'disc'

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resetTtsButtons() {
  if (currentSpeakingBtn && currentSpeakingBtn.dataset.origText) {
    currentSpeakingBtn.innerHTML = currentSpeakingBtn.dataset.origText;
    currentSpeakingBtn.classList.remove('playing');
  }
  currentSpeakingBtn = null;
}

function speakText(text, btnElement = null) {
  if (!('speechSynthesis' in window)) return;
  if (window.speechSynthesis.speaking && currentSpeakingBtn === btnElement) {
    window.speechSynthesis.cancel();
    resetTtsButtons();
    return;
  }
  window.speechSynthesis.cancel();
  resetTtsButtons();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = studyLang === 'ja' ? 'ja-JP' : 'en-US';
  utterance.rate = ttsRate;

  const voices = window.speechSynthesis.getVoices();
  const targetPrefix = studyLang === 'ja' ? 'ja' : 'en';
  const matched = voices.find(v => v.lang.toLowerCase().startsWith(targetPrefix) && v.name.includes('Google')) ||
                  voices.find(v => v.lang.toLowerCase().startsWith(targetPrefix));
  if (matched) utterance.voice = matched;

  if (btnElement) {
    currentSpeakingBtn = btnElement;
    btnElement.classList.add('playing');
    btnElement.dataset.origText = btnElement.innerHTML;
    btnElement.innerHTML = '🔇 停止';
  }
  utterance.onend = () => resetTtsButtons();
  utterance.onerror = () => resetTtsButtons();
  window.speechSynthesis.speak(utterance);
}

document.addEventListener('click', (e) => {
  const ttsBtn = e.target.closest('[data-speak]');
  if (ttsBtn) {
    speakText(ttsBtn.getAttribute('data-speak'), ttsBtn);
  }
});

function openModal(title, bodyHTML) {
  const modal = document.getElementById('globalModal');
  const bodyEl = document.getElementById('globalModalBody');
  document.getElementById('globalModalTitle').textContent = title;
  bodyEl.innerHTML = `<div class="modal-body-inner">${bodyHTML}</div>`;
  bodyEl.scrollTop = 0;
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => { bodyEl.scrollTop = 0; });
}

function closeModal() {
  const modal = document.getElementById('globalModal');
  const bodyEl = document.getElementById('globalModalBody');
  const topSlot = document.getElementById('topbarCoachNavSlot');
  if (topSlot) topSlot.innerHTML = '';
  bodyEl.scrollTop = 0;
  modal.classList.remove('open');
  bodyEl.innerHTML = '';
  document.body.style.overflow = '';
  window.speechSynthesis.cancel();
  resetTtsButtons();
}

function initModalEvents() {
  const modal = document.getElementById('globalModal');
  document.getElementById('globalModalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });
}

function updateRateUI() {
  document.getElementById('rateDisplay').textContent = `${ttsRate.toFixed(1)}x`;
  document.getElementById('rateDec').disabled = ttsRate <= 0.5;
  document.getElementById('rateInc').disabled = ttsRate >= 1.2;
}

function updateSegActive(containerId, val) {
  document.querySelectorAll(`#${containerId} .seg-btn`).forEach(btn => {
    btn.classList.toggle('active', btn.dataset.val === val);
  });
}

function initSettings() {
  const savedFont = localStorage.getItem('rc_font') || 'medium';
  const savedTheme = localStorage.getItem('rc_theme') || 'paper';

  document.documentElement.setAttribute('data-font', savedFont);
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateSegActive('langSelector', studyLang);
  updateSegActive('fontSelector', savedFont);
  updateSegActive('themeSelector', savedTheme);
  updateRateUI();

  const popover = document.getElementById('settingsPopover');
  document.getElementById('btnSettings').addEventListener('click', (e) => {
    e.stopPropagation();
    popover.classList.toggle('open');
  });
  document.getElementById('btnCloseSettings').addEventListener('click', (e) => {
    e.stopPropagation();
    popover.classList.remove('open');
  });
  document.addEventListener('click', (e) => {
    if (!popover.contains(e.target) && e.target.id !== 'btnSettings') {
      popover.classList.remove('open');
    }
  });

  document.getElementById('langSelector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-val]');
    if (!btn) return;
    studyLang = btn.dataset.val;
    localStorage.setItem('rc_study_lang', studyLang);
    updateSegActive('langSelector', studyLang);
    renderCoachPage();
  });

  document.getElementById('fontSelector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-val]');
    if (!btn) return;
    document.documentElement.setAttribute('data-font', btn.dataset.val);
    localStorage.setItem('rc_font', btn.dataset.val);
    updateSegActive('fontSelector', btn.dataset.val);
  });

  document.getElementById('themeSelector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-val]');
    if (!btn) return;
    document.documentElement.setAttribute('data-theme', btn.dataset.val);
    localStorage.setItem('rc_theme', btn.dataset.val);
    updateSegActive('themeSelector', btn.dataset.val);
  });

  document.getElementById('rateDec').addEventListener('click', () => {
    ttsRate = Math.max(0.5, Math.round((ttsRate - 0.1) * 10) / 10);
    localStorage.setItem('rc_tts_rate', ttsRate);
    updateRateUI();
  });

  document.getElementById('rateInc').addEventListener('click', () => {
    ttsRate = Math.min(1.2, Math.round((ttsRate + 0.1) * 10) / 10);
    localStorage.setItem('rc_tts_rate', ttsRate);
    updateRateUI();
  });
}

function buildPhotoPrompt() {
  if (studyLang === 'ja') {
    return '這是一張日文閱讀文本的照片（以文字內容為主，偶爾配有插圖）。請幫我完整擷取照片中的所有日文與中文文字內容，並按照原本段落順序整理；若照片中有插圖、圖表或視覺細節，請用清楚客觀的繁體中文簡述畫面重點，合併成一段純文字讓我貼回閱讀教練使用。';
  }
  return '這是一張英文閱讀文本的照片（以文字內容為主，偶爾配有插圖）。請幫我完整擷取照片中的所有文字內容，並按照原本段落順序整理；若照片中有插圖、圖表或視覺細節，請用清楚客觀的繁體中文簡述畫面重點，合併成一段純文字讓我貼回閱讀教練使用。';
}

function buildJsonPrompt(rawText) {
  if (studyLang === 'ja') {
    return `你是一位親切且專業的日文「閱讀教練」，幫助沒有老師陪伴的自學者自行精讀任何日文文本。請根據下方提供的「文本素材」，產生一份日文自學教材 JSON。

【重要規範】
1. 這是自學教材，不要出考題。
2. 單字等級請嚴格參考 JLPT N5–N1 單字表，挑選適合自學精讀的 **N4～N1 程度**日文單字（標註 "N4"、"N3"、"N2" 或 "N1"）。
3. **單字例句（context）絕對不要直接照抄文本中的句子**，請改寫成簡單易懂的 **N5–N4 程度生活化日文例句**，並附上清楚流暢的繁體中文翻譯（contextZh）。
4. **高頻搭配詞（collocations）**請提供日文搭配詞與中文翻譯（例如 ["地図を見る（看地圖）", "地図に載る（印在地圖上）"]）。
5. 每個單字請提供「表記（word，如 地図 / 困る / ミルク）」、「假名（kana，如 ちず / こまる / みるく）」與「Revised Hepburn 羅馬拼音（romaji，如 chizu / komaru / miruku）」。
6. 請只輸出一個合法的 JSON 物件（若用程式碼區塊請標示 json），結構如下：
{
  "title": "日文自學教材標題",
  "fullPassageAudio": "全文日文朗讀文字",
  "paragraphs": [{"num": 1, "text": "段落日文內容"}],
  "sentences": [
    {
      "pNum": 1,
      "sNum": 1,
      "en": "原文本句",
      "zh": "清楚流暢的繁體中文翻譯",
      "chunks": [{"text": "意群或文法區塊", "role": "句法或語意角色", "type": "c1"}],
      "grammar": "自學看得懂的日文文法與句型重點說明",
      "vocab": [
        {
          "word": "地図",
          "kana": "ちず",
          "romaji": "chizu",
          "pos": "名詞",
          "level": "N4",
          "zh": "地圖",
          "collocations": ["地図を見る（看地圖）", "地図を描く（畫地圖）"],
          "context": "N5–N4 程度的生活化日文例句（不可與文本原句相同）",
          "contextZh": "例句的繁體中文翻譯"
        }
      ]
    }
  ],
  "discourseAnalysis": {
    "overallStructure": "全篇脈絡與段落銜接說明",
    "paragraphsBreakdown": [
      {"paraTitle": "段落標題", "internalLogic": "段落核心大意與邏輯"}
    ]
  }
}

【文本素材】
${rawText}`;
  }

  return `你是一位友善且專業的英文「閱讀教練」，幫助沒有老師陪伴的自學者自行精讀任何英文文本。請根據下方提供的「文本素材」，產生一份英文自學教材 JSON。

【重要規範】
1. 這是自學教材，不要出考題。
2. 單字分級請嚴格參考高中英文詞彙分級，挑選核心詞彙（標註 "Lv. 3" ～ "Lv. 6"）。
3. **單字例句（context）絕對不要直接照抄文本中的句子**，請改寫成簡單易懂的 **A1–A2 程度生活化例句**，並附上清楚流暢的繁體中文翻譯（contextZh）。
4. **高頻搭配詞（collocations）**請提供英文搭配詞與對應中文翻譯（例如 ["make a decision（做決定）"]）。
5. 請只輸出一個合法的 JSON 物件（若用程式碼區塊請標示 json），結構如下：
{
  "title": "自學教材標題",
  "fullPassageAudio": "全文朗讀文字",
  "paragraphs": [{"num": 1, "text": "段落英文內容"}],
  "sentences": [
    {
      "pNum": 1,
      "sNum": 1,
      "en": "原文本句",
      "zh": "清楚流暢的繁體中文翻譯",
      "chunks": [{"text": "意群片段", "role": "句法或語意角色", "type": "c1"}],
      "grammar": "自學看得懂的文法與句型重點說明",
      "vocab": [
        {
          "word": "單字原形",
          "syllables": "音-節",
          "pos": "詞性",
          "cefr": "Lv. 4",
          "zh": "中文釋義",
          "collocations": ["搭配詞 1（搭配詞 1 中文）"],
          "context": "A1–A2 程度的生活化例句（不可與文本原句相同）",
          "contextZh": "例句的繁體中文翻譯"
        }
      ]
    }
  ],
  "discourseAnalysis": {
    "overallStructure": "全篇脈絡與段落銜接說明",
    "paragraphsBreakdown": [
      {"paraTitle": "段落標題", "internalLogic": "段落核心大意與邏輯"}
    ]
  }
}

【文本素材】
${rawText}`;
}

function normalizeJaVocabItem(v) {
  if (!v || !v.word) return null;
  const word = String(v.word).trim();
  const kana = String(v.kana || v.reading || '').trim();
  const romaji = String(v.romaji || '').trim() ||
    (typeof window.kanaToRevisedHepburn === 'function' ? window.kanaToRevisedHepburn(kana || word) : '');

  const info = typeof window.lookupJlptLevel === 'function'
    ? (window.lookupJlptLevel(word) || window.lookupJlptLevel(kana))
    : null;

  let lvNum = null;
  if (info && info.level >= 1 && info.level <= 4) {
    lvNum = info.level;
  } else {
    const m = String(v.level || v.cefr || '').match(/N([1-4])/i);
    if (m) lvNum = parseInt(m[1], 10);
  }
  if (!lvNum || lvNum < 1 || lvNum > 4) return null;

  return {
    word,
    kana: kana || word,
    romaji,
    pos: v.pos || '詞性',
    levelTag: `N${lvNum}`,
    zh: v.zh || '',
    collocations: Array.isArray(v.collocations) ? v.collocations : [],
    context: v.context || '',
    contextZh: v.contextZh || v.exampleZh || ''
  };
}

function normalizeEnVocabItem(v) {
  if (!v || !v.word) return null;
  const word = String(v.word).trim();
  const info = typeof window.lookupCeecLevel === 'function' ? window.lookupCeecLevel(word) : null;
  let tag = v.cefr || 'Lv. 4';
  if (info) {
    if (info.level < 3 || info.level > 6) return null;
    tag = info.tag;
  } else {
    const m = String(tag).match(/Lv\.\s*([3-6])/i);
    if (!m) return null;
    tag = `Lv. ${m[1]}`;
  }
  return {
    word,
    syllables: v.syllables || word,
    pos: v.pos || 'n./v.',
    levelTag: tag,
    zh: v.zh || '',
    collocations: Array.isArray(v.collocations) ? v.collocations : [],
    context: v.context || '',
    contextZh: v.contextZh || v.exampleZh || ''
  };
}

function normalizeCoachData(rawInput) {
  let cleaned = String(rawInput || '').trim();
  const fenceMatch = cleaned.match(/```(?:json|javascript|js)?\s*([\s\S]*?)```/i);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    try {
      parsed = (new Function('return (' + cleaned + ')'))();
    } catch (e2) {
      throw new Error('無法解析 JSON 內容，請確認貼上的內容為合法的 JSON 格式。');
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('教材內容必須是 JSON 物件格式。');
  }

  const sentences = (Array.isArray(parsed.sentences) ? parsed.sentences : []).map((s, idx) => {
    const rawV = Array.isArray(s.vocab) ? s.vocab : [];
    const normV = rawV
      .map(item => (studyLang === 'ja' ? normalizeJaVocabItem(item) : normalizeEnVocabItem(item)))
      .filter(Boolean);

    return {
      pNum: s.pNum || 1,
      sNum: s.sNum || (idx + 1),
      en: s.en || '',
      zh: s.zh || '',
      chunks: Array.isArray(s.chunks) && s.chunks.length > 0
        ? s.chunks
        : [{ text: s.en || '', role: '語意區塊', type: 'c1' }],
      grammar: s.grammar || '請留意本句核心句構與搭配用法。',
      vocab: normV
    };
  });

  const paragraphs = Array.isArray(parsed.paragraphs) && parsed.paragraphs.length > 0
    ? parsed.paragraphs
    : (parsed.fullPassageAudio ? [{ num: 1, text: parsed.fullPassageAudio }] : []);

  return {
    title: parsed.title || (studyLang === 'ja' ? '閱讀教練・日文自學教材' : '閱讀教練・英文自學教材'),
    fullPassageAudio: parsed.fullPassageAudio || paragraphs.map(p => p.text).join(' '),
    paragraphs,
    sentences,
    discourseAnalysis: parsed.discourseAnalysis || {
      overallStructure: '請搭配逐句拆解理解全篇脈絡。',
      paragraphsBreakdown: []
    }
  };
}

function formatCollocations(collocations) {
  if (!Array.isArray(collocations) || collocations.length === 0) return '';
  return collocations.map(item => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') {
      const enPart = item.en || item.term || '';
      const zhPart = item.zh || item.meaning || '';
      return zhPart ? `${enPart}（${zhPart}）` : enPart;
    }
    return '';
  }).filter(Boolean).join(' ／ ');
}

function renderVocabCardsHTML(vocabList) {
  if (!Array.isArray(vocabList) || vocabList.length === 0) {
    const emptyMsg = studyLang === 'ja'
      ? '（本句無符合 N4 ～ N1 之單字）'
      : '（本句無符合 Lv. 3 ～ Lv. 6 之單字）';
    return `<div style="font-size:0.86rem; color:var(--text-muted); padding:0.35rem 0;">${emptyMsg}</div>`;
  }

  return vocabList.map(v => {
    const collocStr = formatCollocations(v.collocations);
    const displayHead = studyLang === 'ja'
      ? `${v.word}（${v.kana}／${v.romaji}）`
      : v.word;
    const subTag = studyLang === 'ja' ? '' : `<span class="syllables">${v.syllables || ''}</span>`;
    const exLabel = studyLang === 'ja' ? '例句（N5–N4）：' : '例句（A1–A2）：';

    return `
      <div class="vocab-item-card">
        <div class="vocab-top">
          <div>
            <span class="word-title">${displayHead}</span>
            ${subTag}
            <span style="font-size:0.85rem; color:var(--text-secondary);">(${v.pos})</span>
            <span class="cefr-tag">${v.levelTag}</span>
          </div>
          <button class="tts-btn" data-speak="${escapeAttr(v.kana || v.word)}">🔊 單字</button>
        </div>
        <div style="font-weight:600;">${v.zh || ''}</div>
        ${collocStr ? `
          <div class="collocation-box">
            <strong>高頻搭配詞：</strong>${collocStr}
          </div>
        ` : ''}
        ${v.context ? `
          <div style="margin-top:0.45rem; font-size:0.9rem; background:var(--bg-tertiary); padding:0.55rem 0.7rem; border-radius:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
              <span><strong>${exLabel}</strong>${v.context}</span>
              <button class="tts-btn" data-speak="${escapeAttr(v.context)}">🔊 例句</button>
            </div>
            ${v.contextZh ? `<div style="margin-top:0.25rem; color:var(--text-secondary); font-size:0.88rem;">🇹🇼 例句中譯：${v.contextZh}</div>` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function mountCoachButtonsInTopBanner() {
  const slot = document.getElementById('topbarCoachNavSlot');
  if (!slot) return;
  slot.innerHTML = `
    <button type="button" class="topbar-coach-btn" id="coachBtnPrevSent" title="上一句" aria-label="上一句">⬆️</button>
    <button type="button" class="topbar-coach-btn" id="coachBtnNextSent" title="下一句" aria-label="下一句">⬇️</button>
    <button type="button" class="topbar-coach-btn" id="coachBtnTopSent" title="回第一句" aria-label="回第一句">🔝</button>
    <button type="button" class="topbar-coach-btn" id="coachBtnBackPage" title="回上一頁" aria-label="回上一頁">↩️</button>
    <button type="button" class="topbar-coach-btn" id="coachBtnHome" title="回首頁" aria-label="回首頁">🏠</button>
  `;
}

function renderCoachFullScreenBody(data, activeSub = 'main') {
  const vocabHeader = studyLang === 'ja'
    ? 'N4 ～ N1 單字（N5–N4 生活例句）：'
    : 'Lv. 3 ～ Lv. 6 單字（A1–A2 生活例句）：';

  if (activeSub === 'sent') {
    const sentsHTML = (data.sentences || []).map((s, idx) => {
      const chunksHTML = (s.chunks || []).map(c => `
        <span class="chunk-seg ${c.type || 'c1'}">
          <span class="chunk-tag">${c.role || '語意區塊'}</span>
          ${c.text}
        </span>
      `).join(' / ');
      return `
        <div class="sent-breakdown-card ${idx === coachCurrentSentIdx ? 'coach-sent-active' : ''}" id="coach-sent-item-${idx}">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem; gap:0.5rem; flex-wrap:wrap;">
            <span class="q-badge">第 ${s.pNum} 段・第 ${s.sNum} 句</span>
            <button class="tts-btn" data-speak="${escapeAttr(s.en)}">🔊 朗讀本句</button>
          </div>
          <div style="font-weight:700; margin-bottom:0.55rem;">${s.en}</div>
          <div class="sentence-zh-box"><strong>🇹🇼 中譯：</strong>${s.zh}</div>
          <div class="chunk-box">${chunksHTML}</div>
          <div style="font-size:0.9rem; margin-bottom:0.75rem; line-height:1.6;"><strong>文法與句構重點：</strong>${s.grammar}</div>
          <div style="font-size:0.84rem; font-weight:800; color:var(--accent-primary); margin-bottom:0.35rem;">${vocabHeader}</div>
          ${renderVocabCardsHTML(s.vocab)}
        </div>
      `;
    }).join('');

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
        <button type="button" class="toggle-pill" id="coachSwitchMain">← 返回文章精讀</button>
        <span class="q-badge">🔍 逐句解說</span>
      </div>
      ${sentsHTML}
    `;
  }

  if (activeSub === 'disc') {
    const da = data.discourseAnalysis || {};
    const parasHTML = Array.isArray(da.paragraphsBreakdown) ? da.paragraphsBreakdown.map(pb => `
      <div class="discourse-card">
        <div style="font-weight:800; color:var(--accent-primary); margin-bottom:0.3rem;">${pb.paraTitle || ''}</div>
        <div style="font-size:0.92rem; line-height:1.65;">${pb.internalLogic || ''}</div>
      </div>
    `).join('') : '';

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
        <button type="button" class="toggle-pill" id="coachSwitchMain">← 返回文章精讀</button>
        <span class="q-badge">🧭 篇章解說</span>
      </div>
      <div class="discourse-card" style="border-left: 4px solid var(--accent-primary);">
        <div class="discourse-role-badge">全篇脈絡與架構</div>
        <div style="font-size:0.95rem; line-height:1.65;">${da.overallStructure || ''}</div>
      </div>
      ${parasHTML}
    `;
  }

  const parasHTML = (data.paragraphs || []).map(p => `
    <p class="passage-para">
      <span class="para-label">第 ${p.num} 段</span>
      ${p.text}
    </p>
  `).join('');

  return `
    <article class="card">
      <div class="q-header">
        <span class="q-badge">${data.title}</span>
        ${data.fullPassageAudio ? `<button class="tts-btn" data-speak="${escapeAttr(data.fullPassageAudio)}">🔊 朗讀全文</button>` : ''}
      </div>
      <div>${parasHTML}</div>
      <div class="analysis-toggles">
        <button type="button" class="toggle-pill" id="coachSwitchSent">🔍 逐句解說（單字＋意群句構）</button>
        <button type="button" class="toggle-pill" id="coachSwitchDisc">🧭 篇章解說（段落與全文脈絡）</button>
      </div>
    </article>
  `;
}

function openCoachFullScreenModal(data) {
  coachCurrentSentIdx = 0;
  coachReturnViewMode = 'main';

  const renderAndBind = (subMode = 'main', scrollTargetId = null) => {
    coachReturnViewMode = subMode;
    const bodyEl = document.getElementById('globalModalBody');
    if (!bodyEl) return;
    bodyEl.innerHTML = `<div class="modal-body-inner">${renderCoachFullScreenBody(data, subMode)}</div>`;
    mountCoachButtonsInTopBanner();

    if (scrollTargetId) {
      const el = bodyEl.querySelector(`#${scrollTargetId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      bodyEl.scrollTop = 0;
    }

    const total = (data.sentences || []).length;

    const btnPrev = document.getElementById('coachBtnPrevSent');
    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        if (total <= 0) return;
        coachCurrentSentIdx = Math.max(0, coachCurrentSentIdx - 1);
        renderAndBind('sent', `coach-sent-item-${coachCurrentSentIdx}`);
      });
    }

    const btnNext = document.getElementById('coachBtnNextSent');
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        if (total <= 0) return;
        coachCurrentSentIdx = Math.min(total - 1, coachCurrentSentIdx + 1);
        renderAndBind('sent', `coach-sent-item-${coachCurrentSentIdx}`);
      });
    }

    const btnTop = document.getElementById('coachBtnTopSent');
    if (btnTop) {
      btnTop.addEventListener('click', () => {
        coachCurrentSentIdx = 0;
        renderAndBind('sent', total > 0 ? 'coach-sent-item-0' : null);
      });
    }

    const btnBack = document.getElementById('coachBtnBackPage');
    if (btnBack) {
      btnBack.addEventListener('click', () => {
        if (coachReturnViewMode !== 'main') renderAndBind('main', null);
        else closeModal();
      });
    }

    const btnHome = document.getElementById('coachBtnHome');
    if (btnHome) {
      btnHome.addEventListener('click', () => {
        closeModal();
        renderCoachPage();
      });
    }

    const swSent = bodyEl.querySelector('#coachSwitchSent');
    if (swSent) swSent.addEventListener('click', () => renderAndBind('sent', `coach-sent-item-${coachCurrentSentIdx}`));

    const swDisc = bodyEl.querySelector('#coachSwitchDisc');
    if (swDisc) swDisc.addEventListener('click', () => renderAndBind('disc', null));

    const swMain = bodyEl.querySelector('#coachSwitchMain');
    if (swMain) swMain.addEventListener('click', () => renderAndBind('main', null));
  };

  openModal(data.title, renderCoachFullScreenBody(data, 'main'));
  renderAndBind('main', null);
}

function renderCoachPage() {
  const container = document.getElementById('coachMainContainer');
  const isJa = studyLang === 'ja';
  const langBadgeText = isJa
    ? '目前語言：🇯🇵 日文（N4–N1 單字｜N5–N4 例句｜Revised Hepburn）'
    : '目前語言：🇺🇸 英文（Lv. 3–Lv. 6 單字｜A1–A2 例句）';

  container.innerHTML = `
    <article class="card coach-card">
      <div class="q-header">
        <span class="q-badge">🌱 閱讀教練・自學教材產生器</span>
        <span style="font-size:0.8rem; color:var(--text-muted);">${langBadgeText}</span>
      </div>

      <!-- Step 1 -->
      <div style="margin-bottom:1.25rem;">
        <div class="solver-step-badge">Step 1: 拍照並用 Gemini 擷取文字素材</div>
        <div style="font-size:0.86rem; color:var(--text-secondary); margin-bottom:0.45rem;">
          複製拍照擷取指令（畫面不顯示指令內容），前往 Gemini 上傳照片產生文字素材後，貼入下方文字素材框。
        </div>
        <div class="solver-controls-row" style="margin-bottom:0.6rem;">
          <button type="button" class="solver-btn" id="btnCoachCopyPhotoCmd">📋 複製拍照擷取指令</button>
          <button type="button" class="solver-btn gemini" id="btnCoachGoGemini1">🚀 前往 Gemini</button>
          <button type="button" class="solver-clear-btn" id="btnCoachClearText">🧹 清除文字素材</button>
        </div>
        <textarea id="coachTextInput" class="solver-textarea" placeholder="請在此貼上或輸入從照片／文本取得的文字素材...">${escapeAttr(coachRawText)}</textarea>
      </div>

      <!-- Step 2 -->
      <div style="margin-bottom:1.25rem;">
        <div class="solver-step-badge">Step 2: 用文字素材生成 JSON 格式指令</div>
        <div class="solver-controls-row" style="margin-bottom:0.6rem;">
          <button type="button" class="solver-btn primary" id="btnCoachGenJsonCmd">⚙️ 生成 JSON 格式指令</button>
          <button type="button" class="solver-btn" id="btnCoachCopyJsonCmd">📋 複製 JSON 指令</button>
          <button type="button" class="solver-btn gemini" id="btnCoachGoGemini2">🚀 前往 Gemini</button>
        </div>
        <textarea id="coachJsonPromptBox" class="solver-textarea" style="min-height:115px; font-size:0.85rem;" placeholder="點擊「生成 JSON 格式指令」後，此處會產生對應目前語言與例句規範的 JSON 指令...">${escapeAttr(coachJsonPrompt)}</textarea>
        <div class="solver-status-msg" id="coachStatusMsg"></div>
      </div>

      <!-- Step 3 -->
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <div class="solver-step-badge">Step 3: 貼上生成的 JSON 格式內容並載入</div>
          <button type="button" class="solver-clear-btn" id="btnCoachClearJson">🧹 清除 JSON 內容</button>
        </div>
        <textarea id="coachJsonPasteBox" class="solver-textarea" style="margin-top:0.2rem;" placeholder="請將 Gemini 產生的 JSON 格式自學教材貼在此處...">${escapeAttr(coachJsonPaste)}</textarea>
        <div class="solver-controls-row" style="margin-top:0.65rem;">
          <button type="button" class="solver-btn primary" id="btnCoachLoad">🖥️ 載入自學教材</button>
        </div>
      </div>
    </article>
  `;

  const textBox = document.getElementById('coachTextInput');
  const jsonPromptBox = document.getElementById('coachJsonPromptBox');
  const jsonPasteBox = document.getElementById('coachJsonPasteBox');
  const statusEl = document.getElementById('coachStatusMsg');

  textBox.addEventListener('input', () => { coachRawText = textBox.value; });
  jsonPromptBox.addEventListener('input', () => { coachJsonPrompt = jsonPromptBox.value; });
  jsonPasteBox.addEventListener('input', () => { coachJsonPaste = jsonPasteBox.value; });

  document.getElementById('btnCoachCopyPhotoCmd').addEventListener('click', async () => {
    const cmd = buildPhotoPrompt();
    try {
      await navigator.clipboard.writeText(cmd);
      statusEl.textContent = '📋 已複製拍照擷取指令！請按「前往 Gemini」上傳照片產生文字素材。';
    } catch (e) {
      statusEl.textContent = '📋 請按「前往 Gemini」並在對話中貼上照片與指令。';
    }
  });

  document.getElementById('btnCoachGoGemini1').addEventListener('click', () => {
    window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
    statusEl.textContent = '🚀 已開啟 Gemini，請上傳照片並貼上剛複製的指令，取得文字素材後貼回上方框中。';
  });

  document.getElementById('btnCoachClearText').addEventListener('click', () => {
    coachRawText = '';
    textBox.value = '';
    statusEl.textContent = '🧹 已清除文字素材。';
  });

  document.getElementById('btnCoachGenJsonCmd').addEventListener('click', () => {
    coachRawText = textBox.value.trim();
    if (!coachRawText) {
      statusEl.textContent = '⚠️ 請先輸入或貼上文字素材，再生成 JSON 格式指令。';
      return;
    }
    coachJsonPrompt = buildJsonPrompt(coachRawText);
    jsonPromptBox.value = coachJsonPrompt;
    statusEl.textContent = isJa
      ? '✅ 已生成日文自學教材 JSON 指令（N4–N1 單字、N5–N4 例句附中譯、Revised Hepburn 羅馬拼音）。'
      : '✅ 已生成英文自學教材 JSON 指令（A1–A2 生活化例句附中譯）。';
  });

  document.getElementById('btnCoachCopyJsonCmd').addEventListener('click', async () => {
    const toCopy = jsonPromptBox.value.trim() || (textBox.value.trim() ? buildJsonPrompt(textBox.value.trim()) : '');
    if (!toCopy) {
      statusEl.textContent = '⚠️ 尚無可複製的 JSON 指令，請先生成指令。';
      return;
    }
    jsonPromptBox.value = toCopy;
    coachJsonPrompt = toCopy;
    try {
      await navigator.clipboard.writeText(toCopy);
      statusEl.textContent = '📋 已複製 JSON 指令！請按「前往 Gemini」貼上送出。';
    } catch (e) {
      jsonPromptBox.select();
      document.execCommand('copy');
      statusEl.textContent = '📋 已選取並複製 JSON 指令！請按「前往 Gemini」貼上送出。';
    }
  });

  document.getElementById('btnCoachGoGemini2').addEventListener('click', () => {
    window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
    statusEl.textContent = '🚀 已開啟 Gemini，請貼上 JSON 指令取得結果後回到 Step 3 貼上。';
  });

  document.getElementById('btnCoachClearJson').addEventListener('click', () => {
    coachJsonPaste = '';
    jsonPasteBox.value = '';
    statusEl.textContent = '🧹 已清除 JSON 內容。';
  });

  document.getElementById('btnCoachLoad').addEventListener('click', () => {
    coachJsonPaste = jsonPasteBox.value;
    try {
      coachDataCache = normalizeCoachData(coachJsonPaste);
      statusEl.textContent = '✅ 已成功載入自學教材。';
      openCoachFullScreenModal(coachDataCache);
    } catch (err) {
      statusEl.textContent = `❌ ${err.message}`;
    }
  });
}

window.addEventListener('DOMContentLoaded', () => {
  initSettings();
  initModalEvents();
  renderCoachPage();
});
