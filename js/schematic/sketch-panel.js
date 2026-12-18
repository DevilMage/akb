/* Arduino IDE: редактор кода (Monaco), панель скетча, консоль,
   компиляция и запуск скетча в симуляторе.

   Все публичные функции принимают ctx первым аргументом.

   ctx = {
     panel, header, closeBtn, verifyBtn, runBtn, stopBtn,
     exampleBtn, clearConsoleBtn, boardSelect, themeSelect,
     editorContainer, codeTextarea, consoleEl, statusEl,
     fileNameEl, boardInfoEl,
     components,
     simulateModeGet, simulateModeSet,
     getAudioCtx, invalidateCache,
     onSimulationStart, onSimulationStop,
     syncToolUI, render,
     compiler, runtime,
     SKETCH_EXAMPLE
   }
*/
(function () {
  'use strict';

  window.SchematicApp = window.SchematicApp || {};

  let sketchEditor = null;
  let _lastLogLength = 0;
  let _currentTheme = 'vs';

  // =========================================================================
  //  Код скетча
  // =========================================================================
  function getCode(ctx) {
    if (sketchEditor) return sketchEditor.getValue();
    if (ctx && ctx.codeTextarea) return ctx.codeTextarea.value;
    return '';
  }

  function setCode(ctx, text) {
    if (sketchEditor) sketchEditor.setValue(text || '');
    else if (ctx && ctx.codeTextarea) ctx.codeTextarea.value = text || '';
  }

  // =========================================================================
  //  Открытие / закрытие
  // =========================================================================
  function open(ctx) {
    if (ctx.panel) {
      ctx.panel.style.left = '';
      ctx.panel.style.top = '';
      ctx.panel.style.right = '';
      ctx.panel.style.transform = '';
      ctx.panel.classList.add('show');
    }
    if (sketchEditor && typeof sketchEditor.layout === 'function') {
      setTimeout(() => sketchEditor.layout(), 50);
    }
    try { applyTheme(ctx, _currentTheme); } catch (e) {}
  }

  function close(ctx) {
    if (ctx.panel) ctx.panel.classList.remove('show');
  }

  function toggle(ctx) {
    if (ctx.panel.classList.contains('show')) close(ctx);
    else open(ctx);
  }

  function isOpen(ctx) {
    return ctx.panel.classList.contains('show');
  }

  // =========================================================================
  //  Консоль
  // =========================================================================
  function appendConsole(ctx, text, kind) {
    if (!ctx.consoleEl) return;
    const div = document.createElement('div');
    div.className = 'log-' + (kind || 'info');
    div.textContent = text;
    ctx.consoleEl.appendChild(div);
    ctx.consoleEl.scrollTop = ctx.consoleEl.scrollHeight;
  }

  function renderLog(ctx, log) {
    if (!ctx.consoleEl) return;
    if (log.length < _lastLogLength) {
      ctx.consoleEl.innerHTML = '';
      _lastLogLength = 0;
    }
    for (let i = _lastLogLength; i < log.length; i++) {
      const line = log[i];
      const div = document.createElement('div');
      div.className = 'log-' + (line.kind || 'info');
      div.textContent = line.text;
      ctx.consoleEl.appendChild(div);
    }
    while (ctx.consoleEl.children.length > 200) {
      ctx.consoleEl.removeChild(ctx.consoleEl.firstChild);
    }
    _lastLogLength = log.length;
    ctx.consoleEl.scrollTop = ctx.consoleEl.scrollHeight;
  }

  function setStatus(ctx, text) {
    if (ctx.statusEl) ctx.statusEl.textContent = text;
  }

  // =========================================================================
  //  Drag & resize панели
  // =========================================================================
  function initHeaderDrag(ctx) {
    if (!ctx.header) return;
    ctx.header.addEventListener('mousedown', (e) => {
      if (e.target === ctx.closeBtn || (ctx.closeBtn && ctx.closeBtn.contains(e.target))) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = ctx.panel.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;

      document.body.classList.add('sketch-dragging');
      window._sketchPanelDragging = true;

      let rafId = null;
      let lastEv = null;

      function applyMove() {
        rafId = null;
        if (!lastEv) return;
        const ev = lastEv;
        const panelW = ctx.panel.offsetWidth || rect.width;
        const panelH = ctx.panel.offsetHeight || rect.height;

        let newLeft = ev.clientX - offsetX;
        let newTop  = ev.clientY - offsetY;
        const MAX_TOP = window.innerHeight - 60;

        newLeft = Math.max(-panelW + 80, Math.min(window.innerWidth - 80, newLeft));
        newTop  = Math.max(0, Math.min(MAX_TOP, newTop));

        ctx.panel.style.left = newLeft + 'px';
        ctx.panel.style.top = newTop + 'px';
        ctx.panel.style.right = 'auto';
      }

      function onMove(ev) {
        lastEv = ev;
        if (rafId === null) rafId = requestAnimationFrame(applyMove);
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        document.body.classList.remove('sketch-dragging');
        window._sketchPanelDragging = false;
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function initResizeHandle(ctx) {
    if (!ctx.panel) return;
    ctx.panel.addEventListener('mousedown', (e) => {
      const rect = ctx.panel.getBoundingClientRect();
      const RESIZE_PAD = 16;
      const inRightBottom =
        (e.clientX >= rect.right - RESIZE_PAD) &&
        (e.clientY >= rect.bottom - RESIZE_PAD);
      if (!inRightBottom) return;

      e.preventDefault();
      e.stopPropagation();

      const startW = rect.width;
      const startH = rect.height;
      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = rect.left;
      const startTop = rect.top;

      ctx.panel.classList.add('resize-h');
      let rafId = null;
      let lastEv = null;

      function applyResize() {
        rafId = null;
        if (!lastEv) return;
        const ev = lastEv;
        let newW = startW + (ev.clientX - startX);
        let newH = startH + (ev.clientY - startY);
        newW = Math.max(320, Math.min(window.innerWidth - startLeft - 10, newW));
        newH = Math.max(240, Math.min(window.innerHeight - startTop - 10, newH));
        ctx.panel.style.width = newW + 'px';
        ctx.panel.style.height = newH + 'px';
        if (sketchEditor && typeof sketchEditor.layout === 'function') {
          sketchEditor.layout();
        }
      }
      function onMove(ev) {
        lastEv = ev;
        if (rafId === null) rafId = requestAnimationFrame(applyResize);
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        ctx.panel.classList.remove('resize-h');
        if (sketchEditor && typeof sketchEditor.layout === 'function') {
          sketchEditor.layout();
        }
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  // =========================================================================
  //  Стили оформления IDE: Arduino IDE и Visual Studio
  // =========================================================================
  const THEME_PRESETS = {
    arduino: {
      label: 'Arduino IDE',
      panelClass: 'theme-arduino',
      monacoTheme: 'arduino-light',
      monacoDefinition: {
        base: 'vs',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: '00979D', fontStyle: 'bold' },
          { token: 'constant', foreground: 'D35400' },
          { token: 'function', foreground: '7F3FBF' },
          { token: 'type.identifier', foreground: '00979D' },
          { token: 'number', foreground: 'D35400' },
          { token: 'string', foreground: '005C5F' },
          { token: 'comment', foreground: '95A5A6', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '555555' },
          { token: 'identifier', foreground: '2C3E50' }
        ],
        colors: {
          'editor.background': '#FFFFFF',
          'editor.foreground': '#2C3E50',
          'editorLineNumber.foreground': '#00979D',
          'editorLineNumber.activeForeground': '#005C5F',
          'editor.lineHighlightBackground': '#F2FBFC',
          'editor.selectionBackground': '#B7E4E8',
          'editorCursor.foreground': '#00979D'
        }
      }
    },
    vs: {
      label: 'Visual Studio',
      panelClass: 'theme-vs',
      monacoTheme: 'vs-dark',
      monacoDefinition: {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: '569CD6', fontStyle: 'bold' },
          { token: 'constant', foreground: '4EC9B0' },
          { token: 'function', foreground: 'DCDCAA' },
          { token: 'type.identifier', foreground: '4EC9B0' },
          { token: 'number', foreground: 'B5CEA8' },
          { token: 'string', foreground: 'CE9178' },
          { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'D4D4D4' },
          { token: 'identifier', foreground: '9CDCFE' }
        ],
        colors: {
          'editor.background': '#1E1E1E',
          'editor.foreground': '#D4D4D4',
          'editorLineNumber.foreground': '#858585',
          'editorLineNumber.activeForeground': '#C6C6C6',
          'editor.lineHighlightBackground': '#2A2D2E',
          'editor.selectionBackground': '#264F78',
          'editorCursor.foreground': '#AEAFAD'
        }
      }
    }
  };

  function ensureThemeStyles() {
    if (document.getElementById('sketch-theme-styles')) return;
    const style = document.createElement('style');
    style.id = 'sketch-theme-styles';
    style.textContent = `
      /* ---------- Общие ---------- */
      .theme-select {
        margin-left: 6px;
        padding: 3px 6px;
        font-size: 12px;
        border-radius: 2px;
        cursor: pointer;
        display: inline-block;
        vertical-align: middle;
      }

      /* ---------- Arduino IDE (светлая) ---------- */
      .theme-arduino {
        background: #FFFFFF !important;
        color: #2C3E50 !important;
        border: 1px solid #00979D !important;
        box-shadow: 0 8px 24px rgba(0, 151, 157, 0.25) !important;
      }
      .theme-arduino .panel-header,
      .theme-arduino .header,
      .theme-arduino .sketch-header {
        background: linear-gradient(180deg, #00979D 0%, #007A7F 100%) !important;
        color: #FFFFFF !important;
      }
      .theme-arduino .panel-toolbar,
      .theme-arduino .toolbar,
      .theme-arduino .sketch-toolbar {
        background: #F2FBFC !important;
        color: #2C3E50 !important;
        border-bottom: 1px solid #B7E4E8 !important;
      }
      .theme-arduino button {
        background: #00979D !important;
        color: #FFFFFF !important;
        border: 1px solid #007A7F !important;
        border-radius: 2px !important;
      }
      .theme-arduino button:hover {
        background: #007A7F !important;
      }
      .theme-arduino button:disabled {
        background: #B7E4E8 !important;
        color: #FFFFFF !important;
        opacity: 0.8 !important;
      }
      .theme-arduino .panel-header button,
      .theme-arduino .header button,
      .theme-arduino .sketch-header button {
        background: #FFFFFF !important;
        color: #007A7F !important;
        border: 1px solid #005C5F !important;
      }
      .theme-arduino .panel-header button:hover,
      .theme-arduino .header button:hover,
      .theme-arduino .sketch-header button:hover {
        background: #E6F7F8 !important;
      }
      .theme-arduino select,
      .theme-arduino input,
      .theme-arduino textarea {
        background: #FFFFFF !important;
        color: #005C5F !important;
        border: 1px solid #00979D !important;
        border-radius: 2px !important;
      }
      .theme-arduino .theme-select {
        background: #FFFFFF !important;
        color: #005C5F !important;
        border: 1px solid #00979D !important;
      }
      .theme-arduino .editor-container,
      .theme-arduino .editor,
      .theme-arduino .monaco-editor {
        background: #FFFFFF !important;
      }
      .theme-arduino .console,
      .theme-arduino .console-output,
      .theme-arduino pre,
      .theme-arduino .log-box {
        background: #FAFAFA !important;
        color: #2C3E50 !important;
        border-top: 1px solid #B7E4E8 !important;
        font-family: Consolas, "Courier New", monospace !important;
      }
      .theme-arduino .log-info    { color: #005C5F !important; }
      .theme-arduino .log-success { color: #1E7E34 !important; }
      .theme-arduino .log-error   { color: #C0392B !important; }
      .theme-arduino .log-serial  { color: #D35400 !important; }
      .theme-arduino .status-bar {
        background: #00979D !important;
        color: #FFFFFF !important;
        border-top: 1px solid #007A7F !important;
      }
      .theme-arduino .status {
        background: #007A7F !important;
        color: #FFFFFF !important;
      }

      /* ---------- Visual Studio (тёмная) ---------- */
      .theme-vs {
        background: #1E1E1E !important;
        color: #D4D4D4 !important;
        border: 1px solid #3C3C3C !important;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55) !important;
      }
      .theme-vs .panel-header,
      .theme-vs .header,
      .theme-vs .sketch-header {
        background: #2D2D30 !important;
        color: #FFFFFF !important;
        border-bottom: 1px solid #3F3F46 !important;
      }
      .theme-vs .panel-toolbar,
      .theme-vs .toolbar,
      .theme-vs .sketch-toolbar {
        background: #252526 !important;
        color: #D4D4D4 !important;
        border-bottom: 1px solid #3F3F46 !important;
      }
      .theme-vs button {
        background: #3C3C3C !important;
        color: #D4D4D4 !important;
        border: 1px solid #555555 !important;
        border-radius: 2px !important;
      }
      .theme-vs button:hover {
        background: #4A4A4A !important;
      }
      .theme-vs button:disabled {
        opacity: 0.4 !important;
      }
      .theme-vs .panel-header button,
      .theme-vs .header button,
      .theme-vs .sketch-header button {
        background: #3C3C3C !important;
        color: #D4D4D4 !important;
        border: 1px solid #555555 !important;
      }
      .theme-vs select,
      .theme-vs input,
      .theme-vs textarea {
        background: #3C3C3C !important;
        color: #D4D4D4 !important;
        border: 1px solid #555555 !important;
        border-radius: 2px !important;
      }
      .theme-vs .theme-select {
        background: #3C3C3C !important;
        color: #D4D4D4 !important;
        border: 1px solid #555555 !important;
      }
      .theme-vs .editor-container,
      .theme-vs .editor,
      .theme-vs .monaco-editor {
        background: #1E1E1E !important;
      }
      .theme-vs .console,
      .theme-vs .console-output,
      .theme-vs pre,
      .theme-vs .log-box {
        background: #1E1E1E !important;
        color: #D4D4D4 !important;
        border-top: 1px solid #3F3F46 !important;
        font-family: Consolas, "Courier New", monospace !important;
      }
      .theme-vs .log-info    { color: #9CDCFE !important; }
      .theme-vs .log-success { color: #4EC9B0 !important; }
      .theme-vs .log-error   { color: #F48771 !important; }
      .theme-vs .log-serial  { color: #CE9178 !important; }
      .theme-vs .status-bar {
        background: #007ACC !important;
        color: #FFFFFF !important;
        border-top: 1px solid #3F3F46 !important;
      }
      .theme-vs .status {
        background: #005A9E !important;
        color: #FFFFFF !important;
      }
    `;
    document.head.appendChild(style);
  }

  function registerMonacoThemes() {
    if (!window.monaco || !window.monaco.editor || !window.monaco.editor.defineTheme) return;
    Object.keys(THEME_PRESETS).forEach((key) => {
      const def = THEME_PRESETS[key].monacoDefinition;
      if (def) window.monaco.editor.defineTheme(THEME_PRESETS[key].monacoTheme, def);
    });
  }

  function ensureThemeSelect(ctx) {
    if (ctx.themeSelect) return ctx.themeSelect;
    if (!ctx.panel) return null;

    const toolbar =
      ctx.panel.querySelector('.panel-toolbar') ||
      ctx.panel.querySelector('.toolbar') ||
      ctx.panel.querySelector('.sketch-toolbar') ||
      ctx.panel.querySelector('.btns') ||
      ctx.panel.querySelector('.actions');

    if (!toolbar) return null;

    const select = document.createElement('select');
    select.className = 'theme-select';
    select.title = 'Стиль IDE';
    select.id = 'sketchThemeSelect';

    Object.keys(THEME_PRESETS).forEach((key) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = THEME_PRESETS[key].label;
      select.appendChild(opt);
    });

    toolbar.appendChild(select);

    ctx.themeSelect = select;
    return select;
  }

  function applyTheme(ctx, key) {
    const preset = THEME_PRESETS[key];
    if (!preset) return;
    ensureThemeStyles();
    _currentTheme = key;

    const panel = ctx.panel;
    if (!panel) return;

    Object.keys(THEME_PRESETS).forEach((k) => {
      panel.classList.remove(THEME_PRESETS[k].panelClass);
    });
    panel.classList.add(preset.panelClass);

    const isArduino = key === 'arduino';

    const set = (el, styles) => {
      if (!el) return;
      Object.keys(styles).forEach((prop) => {
        if (styles[prop] === undefined) return;
        el.style.setProperty(prop, styles[prop], 'important');
      });
    };

    const palette = isArduino
      ? {
          panelBg: '#FFFFFF',
          panelFg: '#2C3E50',
          panelBorder: '1px solid #00979D',
          headerBg: 'linear-gradient(180deg,#00979D 0%,#007A7F 100%)',
          headerFg: '#FFFFFF',
          toolbarBg: '#F2FBFC',
          toolbarFg: '#2C3E50',
          toolbarBorder: '1px solid #B7E4E8',
          subBarBg: '#E6F7F8',
          subBarFg: '#005C5F',
          subBarBorder: '1px solid #B7E4E8',
          btnBg: '#00979D',
          btnHoverBg: '#007A7F',
          btnFg: '#FFFFFF',
          btnBorder: '1px solid #007A7F',
          headerBtnBg: '#FFFFFF',
          headerBtnFg: '#007A7F',
          headerBtnBorder: '1px solid #005C5F',
          inputBg: '#FFFFFF',
          inputFg: '#005C5F',
          inputBorder: '1px solid #00979D',
          consoleBg: '#FAFAFA',
          consoleFg: '#2C3E50',
          consoleBorder: '1px solid #B7E4E8',
          statusBg: '#00979D',
          statusFg: '#FFFFFF',
          statusBadgeBg: '#007A7F'
        }
      : {
          panelBg: '#1E1E1E',
          panelFg: '#D4D4D4',
          panelBorder: '1px solid #3C3C3C',
          headerBg: '#2D2D30',
          headerFg: '#FFFFFF',
          toolbarBg: '#252526',
          toolbarFg: '#D4D4D4',
          toolbarBorder: '1px solid #3F3F46',
          subBarBg: '#252526',
          subBarFg: '#D4D4D4',
          subBarBorder: '1px solid #3F3F46',
          btnBg: '#3C3C3C',
          btnHoverBg: '#4A4A4A',
          btnFg: '#D4D4D4',
          btnBorder: '1px solid #555555',
          headerBtnBg: '#3C3C3C',
          headerBtnFg: '#D4D4D4',
          headerBtnBorder: '1px solid #555555',
          inputBg: '#3C3C3C',
          inputFg: '#D4D4D4',
          inputBorder: '1px solid #555555',
          consoleBg: '#1E1E1E',
          consoleFg: '#D4D4D4',
          consoleBorder: '1px solid #3F3F46',
          statusBg: '#007ACC',
          statusFg: '#FFFFFF',
          statusBadgeBg: '#005A9E'
        };

    // Панель
    set(panel, {
      background: palette.panelBg,
      color: palette.panelFg,
      border: palette.panelBorder
    });

    // Главная шапка
    const mainHeader = ctx.header || panel.querySelector('.panel-header, .header, .sketch-header');
    if (mainHeader) {
      set(mainHeader, {
        background: palette.headerBg,
        color: palette.headerFg,
        borderBottom: isArduino ? '1px solid #007A7F' : '1px solid #3F3F46'
      });
      // Текст заголовка — без фоновых заливок, только цвет
      mainHeader.querySelectorAll('*').forEach((el) => {
        if (el.closest('button, select, .monaco-editor')) return;
        set(el, { background: 'transparent', color: palette.headerFg });
      });
    }

    // Тулбар
    const toolbar = panel.querySelector('.panel-toolbar, .toolbar, .sketch-toolbar, .btns, .actions');
    if (toolbar) {
      set(toolbar, {
        background: palette.toolbarBg,
        color: palette.toolbarFg,
        borderBottom: palette.toolbarBorder
      });
      toolbar.querySelectorAll('label, span, div').forEach((el) => {
        if (el.closest('button, select, .monaco-editor')) return;
        if (el.children.length > 0) return;
        set(el, { background: 'transparent', color: palette.toolbarFg });
      });
    }

    // Кнопки
    panel.querySelectorAll('button').forEach((btn) => {
      const inHeader = mainHeader && mainHeader.contains(btn);
      set(btn, {
        background: inHeader ? palette.headerBtnBg : palette.btnBg,
        color: inHeader ? palette.headerBtnFg : palette.btnFg,
        border: inHeader ? palette.headerBtnBorder : palette.btnBorder,
        borderRadius: '2px'
      });
    });

    // Select / input / textarea
    panel.querySelectorAll('select, input, textarea').forEach((el) => {
      if (el.closest('.monaco-editor')) return;
      set(el, {
        background: palette.inputBg,
        color: palette.inputFg,
        border: palette.inputBorder,
        borderRadius: '2px'
      });
      if (el.tagName === 'SELECT') {
        el.querySelectorAll('option').forEach((opt) => {
          set(opt, {
            background: palette.inputBg,
            color: palette.inputFg
          });
        });
      }
    });

    // Промежуточные полосы (sketch.ino / Плата / Консоль)
    panel.querySelectorAll('[class*="header"], [class*="bar"], [class*="title"], [class*="top"]').forEach((el) => {
      if (el === mainHeader) return;
      if (ctx.closeBtn && el.contains(ctx.closeBtn)) return;
      if (toolbar && (el === toolbar || toolbar.contains(el))) return;
      if (el.closest('.monaco-editor')) return;
      if (el.classList.contains('status-bar') || el.classList.contains('status')) return;
      if (el === ctx.statusEl) return;
      if (el.matches('button, select, option, input, textarea')) return;

      set(el, {
        background: palette.subBarBg,
        color: palette.subBarFg,
        borderBottom: palette.subBarBorder
      });

      el.querySelectorAll('span, label, div, strong, b, small').forEach((child) => {
        if (child.closest('button, select, .monaco-editor')) return;
        if (child.matches('[class*="header"], [class*="bar"], [class*="title"]')) return;
        set(child, { background: 'transparent', color: palette.subBarFg });
      });
    });

    // Консоль
    const cons = ctx.consoleEl || panel.querySelector('.console, .console-output, .log-box, pre');
    if (cons) {
      set(cons, {
        background: palette.consoleBg,
        color: palette.consoleFg,
        borderTop: palette.consoleBorder
      });
      cons.querySelectorAll('div, span').forEach((el) => {
        if (!el.className || !String(el.className).startsWith('log-')) {
          set(el, { background: 'transparent', color: palette.consoleFg });
        }
      });
    }

    // Статус-бар
    panel.querySelectorAll('.status-bar, .status').forEach((el) => {
      const isBar = el.classList.contains('status-bar');
      set(el, {
        background: isBar ? palette.statusBg : palette.statusBadgeBg,
        color: palette.statusFg,
        borderTop: isBar ? palette.subBarBorder : undefined
      });
      el.querySelectorAll('span, div, small').forEach((child) => {
        set(child, { background: 'transparent', color: palette.statusFg });
      });
    });
    if (ctx.statusEl) {
      set(ctx.statusEl, { background: 'transparent', color: palette.statusFg });
      let p = ctx.statusEl.parentElement;
      if (p && p !== panel && (p.classList.contains('status-bar') || p.classList.contains('status'))) {
        set(p, {
          background: p.classList.contains('status-bar') ? palette.statusBg : palette.statusBadgeBg,
          color: palette.statusFg
        });
      }
    }

    // Подписи/заголовки
    panel.querySelectorAll('.panel-title, .title, .section-title, .fileName, #fileName, .board-info, #boardInfo').forEach((el) => {
      if (el.closest('.monaco-editor')) return;
      set(el, { background: 'transparent', color: palette.subBarFg });
    });

    // Контейнер редактора
    if (ctx.editorContainer) {
      set(ctx.editorContainer, { background: isArduino ? '#FFFFFF' : '#1E1E1E' });
    }
    if (ctx.codeTextarea) {
      set(ctx.codeTextarea, {
        background: palette.inputBg,
        color: palette.inputFg
      });
    }

    // Monaco
    registerMonacoThemes();
    if (window.monaco && window.monaco.editor && sketchEditor) {
      try {
        window.monaco.editor.setTheme(preset.monacoTheme);
      } catch (e) {
        console.warn('[IDE] Не удалось применить тему Monaco:', e);
      }
    }

    if (ctx.themeSelect) ctx.themeSelect.value = key;
  }

  function getTheme() {
    return _currentTheme;
  }

  // =========================================================================
  //  Monaco
  // =========================================================================
  function initMonaco(ctx) {
    if (typeof window.monaco === 'undefined') {
      console.warn('[IDE] Monaco не загружен — используется textarea');
      if (ctx.codeTextarea) ctx.codeTextarea.style.display = '';
      return;
    }

    const monaco = window.monaco;
    monaco.languages.register({ id: 'arduino' });
    monaco.languages.setMonarchTokensProvider('arduino', {
      tokenizer: {
        root: [
          [/\b(void|int|float|double|char|bool|byte|word|long|unsigned|const|if|else|for|while|do|switch|case|break|continue|return)\b/, 'keyword'],
          [/\b(HIGH|LOW|INPUT|OUTPUT|INPUT_PULLUP|LED_BUILTIN|true|false)\b/, 'constant'],
          [/\b(delay|pinMode|digitalWrite|digitalRead|analogRead|analogWrite|millis|micros|setup|loop)\b/, 'function'],
          [/\b(Serial|Serial1|Serial2|Serial3)\b/, 'type.identifier'],
          [/\b(begin|print|println|read|write|available)\b/, 'identifier'],
          [/\d+/, 'number'],
          [/"[^"]*"/, 'string'],
          [/\/\/.*$/, 'comment'],
          [/\/\*/, 'comment', '@comment'],
          [/[{}()\[\]]/, 'delimiter'],
          [/[a-zA-Z_]\w*/, 'identifier'],
        ],
        comment: [
          [/[^\/*]+/, 'comment'],
          [/\*\//, 'comment', '@pop'],
          [/[\/*]/, 'comment']
        ]
      }
    });

    monaco.languages.setLanguageConfiguration('arduino', {
      comments: { lineComment: '//', blockComment: ['/*', '*/'] },
      brackets: [['{', '}'], ['[', ']'], ['(', ')']],
      autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '"', close: '"' },
        { open: "'", close: "'" }
      ]
    });

    sketchEditor = monaco.editor.create(ctx.editorContainer, {
      value: (ctx.codeTextarea && ctx.codeTextarea.value) ? ctx.codeTextarea.value : ctx.SKETCH_EXAMPLE,
      language: 'arduino',
      theme: 'vs-dark',
      automaticLayout: false,
      fontSize: 14,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      tabSize: 2,
      insertSpaces: true,
      renderWhitespace: 'selection',
      fontFamily: 'Consolas, "Courier New", monospace',
      lineNumbers: 'on',
      selectOnLineNumbers: true,
      lineNumbersMinChars: 3,
      folding: true,
      foldingStrategy: 'indentation',
      showFoldingControls: 'always',
      renderLineHighlight: 'all',
      glyphMargin: false,
      lineDecorationsWidth: 12
    });

    sketchEditor.onDidChangeModelContent(() => {
      if (ctx.codeTextarea) ctx.codeTextarea.value = sketchEditor.getValue();
    });

    window.__sketchEditor = sketchEditor;

    registerMonacoThemes();
    const preset = THEME_PRESETS[_currentTheme] || THEME_PRESETS.vs;
    try {
      monaco.editor.setTheme(preset.monacoTheme);
    } catch (e) {
      console.warn('[IDE] Тема Monaco не применена:', e);
    }

    try { applyTheme(ctx, _currentTheme); } catch (e) {}
  }

  // =========================================================================
  //  Инициализация
  // =========================================================================
  function init(ctx) {
    if (ctx.codeTextarea && !ctx.codeTextarea.value.trim()) {
      ctx.codeTextarea.value = ctx.SKETCH_EXAMPLE;
    }

    if (ctx.runtime && ctx.runtime.api && ctx.runtime.api.LED_BUILTIN === undefined) {
      ctx.runtime.api.LED_BUILTIN = 13;
    }

    if (ctx.closeBtn) ctx.closeBtn.addEventListener('click', () => close(ctx));

    if (ctx.panel) {
      const stopBubble = (e) => e.stopPropagation();
      ctx.panel.addEventListener('mousedown', stopBubble);
      ctx.panel.addEventListener('mousemove', stopBubble);
      ctx.panel.addEventListener('mouseup', stopBubble);
      ctx.panel.addEventListener('wheel', stopBubble, { passive: true });
      ctx.panel.addEventListener('contextmenu', (e) => e.preventDefault());
      ctx.panel.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
    }

    initHeaderDrag(ctx);
    initResizeHandle(ctx);

    if (ctx.runtime) {
      ctx.runtime.onLog = (log) => {
        renderLog(ctx, log);
        const last = log[log.length - 1];
        if (last && last.kind === 'serial') {
          const ard = ctx.components.find(c => c.type === 'arduino');
          if (ard) ard._txFlashUntil = performance.now() + 80;
        }
      };
      ctx.runtime.onStop = () => {
        if (ctx.runBtn)  ctx.runBtn.disabled = false;
        if (ctx.stopBtn) ctx.stopBtn.disabled = true;
        setStatus(ctx, 'Готов');
      };
    }

    if (ctx.verifyBtn) {
      ctx.verifyBtn.addEventListener('click', () => {
        const src = getCode(ctx);
        if (!src.trim()) { appendConsole(ctx, 'Ошибка: пустой скетч', 'error'); setStatus(ctx, 'Ошибка'); return; }
        if (!ctx.compiler) { appendConsole(ctx, 'Компилятор не загружен', 'error'); return; }
        appendConsole(ctx, 'Компиляция...', 'info');
        setStatus(ctx, 'Компиляция...');
        const result = ctx.compiler.parse(src);
        if (!result.ok) {
          const er = result.error;
          appendConsole(ctx, `Ошибка (строка ${er.line}, столбец ${er.col}): ${er.message}`, 'error');
          setStatus(ctx, 'Ошибка компиляции');
          return;
        }
        appendConsole(ctx, 'Компиляция успешна!', 'success');
        appendConsole(ctx, `Скетч содержит ${src.length} символов`, 'info');
        setStatus(ctx, 'Компиляция успешна');
      });
    }

    if (ctx.runBtn) {
      ctx.runBtn.addEventListener('click', () => {
        if (!ctx.runtime) {
          appendConsole(ctx, 'Модуль ArduinoRuntime не загружен.', 'error');
          return;
        }
        const src = getCode(ctx);
        if (!src.trim()) { appendConsole(ctx, 'Ошибка: пустой скетч', 'error'); return; }

        const ard = ctx.components.find(c => c.type === 'arduino');
        if (!ard) { appendConsole(ctx, 'На схеме нет Arduino.', 'error'); setStatus(ctx, 'Нет Arduino'); return; }

        if (!ctx.simulateModeGet()) {
          ctx.simulateModeSet(true);
          ctx.onSimulationStart();
        }

        ctx.runBtn.disabled = true;
        ctx.stopBtn.disabled = false;

        if (ctx.runtime.api && ctx.runtime.api.LED_BUILTIN === undefined) {
          ctx.runtime.api.LED_BUILTIN = 13;
        }

        ctx.invalidateCache();
        _lastLogLength = 0;
        if (ctx.consoleEl) ctx.consoleEl.innerHTML = '';

        try {
          ctx.runtime.start(ard, src);
          appendConsole(ctx, 'Скетч загружен, выполняется...', 'success');
        } catch (e) {
          appendConsole(ctx, 'Ошибка запуска: ' + (e.message || e), 'error');
          ctx.runBtn.disabled = false;
          ctx.stopBtn.disabled = true;
        }
        ctx.render();
      });
    }

    if (ctx.stopBtn) {
      ctx.stopBtn.addEventListener('click', () => {
        if (ctx.runtime) ctx.runtime.stop();

        if (ctx.simulateModeGet()) {
          ctx.simulateModeSet(false);
          ctx.onSimulationStop();
        }

        ctx.runBtn.disabled = false;
        ctx.stopBtn.disabled = true;
        setStatus(ctx, 'Остановлено');
        ctx.render();
      });
    }

    if (ctx.exampleBtn) {
      ctx.exampleBtn.addEventListener('click', () => {
        if (confirm('Заменить текущий скетч примером?')) {
          setCode(ctx, ctx.SKETCH_EXAMPLE);
          if (ctx.fileNameEl) ctx.fileNameEl.textContent = 'sketch.ino';
          appendConsole(ctx, 'Загружен пример Blink', 'info');
        }
      });
    }

    if (ctx.clearConsoleBtn) {
      ctx.clearConsoleBtn.addEventListener('click', () => {
        if (ctx.consoleEl) ctx.consoleEl.innerHTML = '';
        _lastLogLength = 0;
        appendConsole(ctx, 'Консоль очищена', 'info');
      });
    }

    if (ctx.boardSelect) {
      ctx.boardSelect.addEventListener('change', () => {
        const b = ctx.boardSelect.value;
        if (ctx.boardInfoEl) ctx.boardInfoEl.textContent = 'Плата: ' + b;
        appendConsole(ctx, 'Выбрана плата: ' + b, 'info');
        try { applyTheme(ctx, _currentTheme); } catch (e) {}
      });
    }

    ensureThemeStyles();
    const themeSelect = ensureThemeSelect(ctx);
    if (themeSelect) {
      themeSelect.addEventListener('change', () => {
        applyTheme(ctx, themeSelect.value);
        appendConsole(ctx, 'Стиль IDE: ' + THEME_PRESETS[themeSelect.value].label, 'info');
      });
      applyTheme(ctx, themeSelect.value || 'vs');
    } else {
      applyTheme(ctx, 'vs');
    }

    if (typeof window.require !== 'undefined') {
      window.require.config({
        paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.34.1/min/vs' }
      });
      window.require(['vs/editor/editor.main'], function () {
        window.monaco = window.monaco || monaco;
        initMonaco(ctx);
      });
    } else {
      console.warn('[IDE] require.js не найден — Monaco не загружен');
      if (ctx.codeTextarea) ctx.codeTextarea.style.display = '';
    }
  }

  // =========================================================================
  //  API
  // =========================================================================
  window.SchematicApp.sketchPanel = {
    init,
    open,
    close,
    toggle,
    isOpen,
    getCode,
    setCode,
    appendConsole,
    setStatus,
    applyTheme,
    getTheme
  };
})();
