/* Arduino IDE: редактор кода (Monaco), панель скетча, консоль,
   компиляция и запуск скетча в симуляторе.

   Все публичные функции принимают ctx первым аргументом.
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
  //  Темы (12 шт.): 5 светлых + 7 тёмных
  // =========================================================================
  const THEME_PRESETS = {
    // ---------- СВЕТЛЫЕ ----------
    arduino: {
      label: 'Arduino IDE', group: 'light', panelClass: 'theme-arduino', monacoTheme: 'arduino-light',
      monacoDefinition: {
        base: 'vs', inherit: true,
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
          'editor.background': '#FFFFFF', 'editor.foreground': '#2C3E50',
          'editorLineNumber.foreground': '#00979D', 'editorLineNumber.activeForeground': '#005C5F',
          'editor.lineHighlightBackground': '#F2FBFC', 'editor.selectionBackground': '#B7E4E8',
          'editorCursor.foreground': '#00979D'
        }
      }
    },
    light: {
      label: 'Light', group: 'light', panelClass: 'theme-light', monacoTheme: 'schematic-light',
      monacoDefinition: {
        base: 'vs', inherit: true,
        rules: [
          { token: 'keyword', foreground: '0000FF', fontStyle: 'bold' },
          { token: 'constant', foreground: '098658' },
          { token: 'function', foreground: '795E26' },
          { token: 'type.identifier', foreground: '267F99' },
          { token: 'number', foreground: '098658' },
          { token: 'string', foreground: 'A31515' },
          { token: 'comment', foreground: '008000', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '333333' },
          { token: 'identifier', foreground: '001080' }
        ],
        colors: {
          'editor.background': '#FFFFFF', 'editor.foreground': '#1F2A33',
          'editorLineNumber.foreground': '#9AA4B0', 'editorLineNumber.activeForeground': '#1F2A33',
          'editor.lineHighlightBackground': '#F4F7FA', 'editor.selectionBackground': '#CDE4FF',
          'editorCursor.foreground': '#0078D7'
        }
      }
    },
    solarized_light: {
      label: 'Solarized Light', group: 'light', panelClass: 'theme-solarized-light', monacoTheme: 'solarized-light',
      monacoDefinition: {
        base: 'vs', inherit: true,
        rules: [
          { token: 'keyword', foreground: '859900', fontStyle: 'bold' },
          { token: 'constant', foreground: 'CB4B16' },
          { token: 'function', foreground: '268BD2' },
          { token: 'type.identifier', foreground: 'B58900' },
          { token: 'number', foreground: 'D33682' },
          { token: 'string', foreground: '2AA198' },
          { token: 'comment', foreground: '93A1A1', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '586E75' },
          { token: 'identifier', foreground: '586E75' }
        ],
        colors: {
          'editor.background': '#FDF6E3', 'editor.foreground': '#586E75',
          'editorLineNumber.foreground': '#93A1A1', 'editorLineNumber.activeForeground': '#586E75',
          'editor.lineHighlightBackground': '#EEE8D5', 'editor.selectionBackground': '#EEE8D5',
          'editorCursor.foreground': '#586E75'
        }
      }
    },
    github_light: {
      label: 'GitHub Light', group: 'light', panelClass: 'theme-github-light', monacoTheme: 'github-light',
      monacoDefinition: {
        base: 'vs', inherit: true,
        rules: [
          { token: 'keyword', foreground: 'D73A49', fontStyle: 'bold' },
          { token: 'constant', foreground: '005CC5' },
          { token: 'function', foreground: '6F42C1' },
          { token: 'type.identifier', foreground: '6F42C1' },
          { token: 'number', foreground: '005CC5' },
          { token: 'string', foreground: '032F62' },
          { token: 'comment', foreground: '6A737D', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '24292E' },
          { token: 'identifier', foreground: '24292E' }
        ],
        colors: {
          'editor.background': '#FFFFFF', 'editor.foreground': '#24292E',
          'editorLineNumber.foreground': '#959DA5', 'editorLineNumber.activeForeground': '#24292E',
          'editor.lineHighlightBackground': '#F6F8FA', 'editor.selectionBackground': '#B3D4FC',
          'editorCursor.foreground': '#044289'
        }
      }
    },
    material_light: {
      label: 'Material Light', group: 'light', panelClass: 'theme-material-light', monacoTheme: 'material-light',
      monacoDefinition: {
        base: 'vs', inherit: true,
        rules: [
          { token: 'keyword', foreground: '673AB7', fontStyle: 'bold' },
          { token: 'constant', foreground: 'E91E63' },
          { token: 'function', foreground: '2196F3' },
          { token: 'type.identifier', foreground: '009688' },
          { token: 'number', foreground: 'F57C00' },
          { token: 'string', foreground: '43A047' },
          { token: 'comment', foreground: '9E9E9E', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '37474F' },
          { token: 'identifier', foreground: '37474F' }
        ],
        colors: {
          'editor.background': '#FAFAFA', 'editor.foreground': '#37474F',
          'editorLineNumber.foreground': '#B0BEC5', 'editorLineNumber.activeForeground': '#37474F',
          'editor.lineHighlightBackground': '#EEEEEE', 'editor.selectionBackground': '#BBDEFB',
          'editorCursor.foreground': '#2196F3'
        }
      }
    },
    catppuccin_latte: {
      label: 'Catppuccin Latte', group: 'light', panelClass: 'theme-catppuccin-latte', monacoTheme: 'catppuccin-latte',
      monacoDefinition: {
        base: 'vs', inherit: true,
        rules: [
          { token: 'keyword', foreground: '8839EF', fontStyle: 'bold' },
          { token: 'constant', foreground: 'FE640B' },
          { token: 'function', foreground: '1E66F5' },
          { token: 'type.identifier', foreground: 'DF8E1D' },
          { token: 'number', foreground: 'D20F39' },
          { token: 'string', foreground: '40A02B' },
          { token: 'comment', foreground: '9CA0B0', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '4C4F69' },
          { token: 'identifier', foreground: '4C4F69' }
        ],
        colors: {
          'editor.background': '#EFF1F5', 'editor.foreground': '#4C4F69',
          'editorLineNumber.foreground': '#9CA0B0', 'editorLineNumber.activeForeground': '#4C4F69',
          'editor.lineHighlightBackground': '#E6E9EF', 'editor.selectionBackground': '#BCC0CC',
          'editorCursor.foreground': '#DC8A78'
        }
      }
    },

    // ---------- ТЁМНЫЕ ----------
    vs: {
      label: 'Visual Studio', group: 'dark', panelClass: 'theme-vs', monacoTheme: 'vs-dark',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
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
          'editor.background': '#1E1E1E', 'editor.foreground': '#D4D4D4',
          'editorLineNumber.foreground': '#858585', 'editorLineNumber.activeForeground': '#C6C6C6',
          'editor.lineHighlightBackground': '#2A2D2E', 'editor.selectionBackground': '#264F78',
          'editorCursor.foreground': '#AEAFAD'
        }
      }
    },
    monokai: {
      label: 'Monokai', group: 'dark', panelClass: 'theme-monokai', monacoTheme: 'monokai',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: 'F92672', fontStyle: 'bold' },
          { token: 'constant', foreground: 'AE81FF' },
          { token: 'function', foreground: 'A6E22E' },
          { token: 'type.identifier', foreground: '66D9EF' },
          { token: 'number', foreground: 'AE81FF' },
          { token: 'string', foreground: 'E6DB74' },
          { token: 'comment', foreground: '75715E', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'F8F8F2' },
          { token: 'identifier', foreground: 'F8F8F2' }
        ],
        colors: {
          'editor.background': '#272822', 'editor.foreground': '#F8F8F2',
          'editorLineNumber.foreground': '#75715E', 'editorLineNumber.activeForeground': '#F8F8F2',
          'editor.lineHighlightBackground': '#3E3D32', 'editor.selectionBackground': '#49483E',
          'editorCursor.foreground': '#F8F8F0'
        }
      }
    },
    dracula: {
      label: 'Dracula', group: 'dark', panelClass: 'theme-dracula', monacoTheme: 'dracula',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: 'FF79C6', fontStyle: 'bold' },
          { token: 'constant', foreground: 'BD93F9' },
          { token: 'function', foreground: '50FA7B' },
          { token: 'type.identifier', foreground: '8BE9FD' },
          { token: 'number', foreground: 'BD93F9' },
          { token: 'string', foreground: 'F1FA8C' },
          { token: 'comment', foreground: '6272A4', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'F8F8F2' },
          { token: 'identifier', foreground: 'F8F8F2' }
        ],
        colors: {
          'editor.background': '#282A36', 'editor.foreground': '#F8F8F2',
          'editorLineNumber.foreground': '#6272A4', 'editorLineNumber.activeForeground': '#F8F8F2',
          'editor.lineHighlightBackground': '#44475A', 'editor.selectionBackground': '#44475A',
          'editorCursor.foreground': '#F8F8F2'
        }
      }
    },
    nord: {
      label: 'Nord', group: 'dark', panelClass: 'theme-nord', monacoTheme: 'nord',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: '81A1C1', fontStyle: 'bold' },
          { token: 'constant', foreground: 'B48EAD' },
          { token: 'function', foreground: '88C0D0' },
          { token: 'type.identifier', foreground: '8FBCBB' },
          { token: 'number', foreground: 'B48EAD' },
          { token: 'string', foreground: 'A3BE8C' },
          { token: 'comment', foreground: '616E88', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'D8DEE9' },
          { token: 'identifier', foreground: 'D8DEE9' }
        ],
        colors: {
          'editor.background': '#2E3440', 'editor.foreground': '#D8DEE9',
          'editorLineNumber.foreground': '#616E88', 'editorLineNumber.activeForeground': '#D8DEE9',
          'editor.lineHighlightBackground': '#3B4252', 'editor.selectionBackground': '#434C5E',
          'editorCursor.foreground': '#D8DEE9'
        }
      }
    },
    solarized_dark: {
      label: 'Solarized Dark', group: 'dark', panelClass: 'theme-solarized-dark', monacoTheme: 'solarized-dark',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: '859900', fontStyle: 'bold' },
          { token: 'constant', foreground: 'CB4B16' },
          { token: 'function', foreground: '268BD2' },
          { token: 'type.identifier', foreground: 'B58900' },
          { token: 'number', foreground: 'D33682' },
          { token: 'string', foreground: '2AA198' },
          { token: 'comment', foreground: '586E75', fontStyle: 'italic' },
          { token: 'delimiter', foreground: '93A1A1' },
          { token: 'identifier', foreground: '93A1A1' }
        ],
        colors: {
          'editor.background': '#002B36', 'editor.foreground': '#93A1A1',
          'editorLineNumber.foreground': '#586E75', 'editorLineNumber.activeForeground': '#93A1A1',
          'editor.lineHighlightBackground': '#073642', 'editor.selectionBackground': '#073642',
          'editorCursor.foreground': '#93A1A1'
        }
      }
    },
    one_dark: {
      label: 'One Dark', group: 'dark', panelClass: 'theme-one-dark', monacoTheme: 'one-dark',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: 'C678DD', fontStyle: 'bold' },
          { token: 'constant', foreground: 'D19A66' },
          { token: 'function', foreground: '61AFEF' },
          { token: 'type.identifier', foreground: 'E5C07B' },
          { token: 'number', foreground: 'D19A66' },
          { token: 'string', foreground: '98C379' },
          { token: 'comment', foreground: '5C6370', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'ABB2BF' },
          { token: 'identifier', foreground: 'ABB2BF' }
        ],
        colors: {
          'editor.background': '#282C34', 'editor.foreground': '#ABB2BF',
          'editorLineNumber.foreground': '#5C6370', 'editorLineNumber.activeForeground': '#ABB2BF',
          'editor.lineHighlightBackground': '#2C313C', 'editor.selectionBackground': '#3E4451',
          'editorCursor.foreground': '#528BFF'
        }
      }
    },
    catppuccin_mocha: {
      label: 'Catppuccin Mocha', group: 'dark', panelClass: 'theme-catppuccin-mocha', monacoTheme: 'catppuccin-mocha',
      monacoDefinition: {
        base: 'vs-dark', inherit: true,
        rules: [
          { token: 'keyword', foreground: 'CBA6F7', fontStyle: 'bold' },
          { token: 'constant', foreground: 'FAB387' },
          { token: 'function', foreground: '89B4FA' },
          { token: 'type.identifier', foreground: 'F9E2AF' },
          { token: 'number', foreground: 'F38BA8' },
          { token: 'string', foreground: 'A6E3A1' },
          { token: 'comment', foreground: '6C7086', fontStyle: 'italic' },
          { token: 'delimiter', foreground: 'CDD6F4' },
          { token: 'identifier', foreground: 'CDD6F4' }
        ],
        colors: {
          'editor.background': '#1E1E2E', 'editor.foreground': '#CDD6F4',
          'editorLineNumber.foreground': '#6C7086', 'editorLineNumber.activeForeground': '#CDD6F4',
          'editor.lineHighlightBackground': '#313244', 'editor.selectionBackground': '#45475A',
          'editorCursor.foreground': '#F5E0DC'
        }
      }
    }
  };

  const PALETTES = {
    // ---------- СВЕТЛЫЕ ----------
    arduino: {
      panelBg: '#FFFFFF', panelFg: '#2C3E50', panelBorder: '1px solid #00979D',
      toolbarBg: '#F2FBFC', toolbarFg: '#2C3E50', toolbarBorder: 'none',
      subBarBg: '#E6F7F8', subBarFg: '#005C5F', subBarBorder: 'none',
      btnBg: '#00979D', btnFg: '#FFFFFF', btnBorder: '1px solid #007A7F',
      headerBtnBg: '#FFFFFF', headerBtnFg: '#007A7F', headerBtnBorder: '1px solid #005C5F',
      inputBg: '#FFFFFF', inputFg: '#005C5F', inputBorder: '1px solid #00979D',
      consoleBg: '#FAFAFA', consoleFg: '#2C3E50', consoleBorder: 'none',
      statusBg: '#00979D', statusFg: '#FFFFFF', statusBadgeBg: '#007A7F'
    },
    light: {
      panelBg: '#FFFFFF', panelFg: '#1F2A33', panelBorder: '1px solid #D5DCE4',
      toolbarBg: '#F5F7FA', toolbarFg: '#2C3E50', toolbarBorder: 'none',
      subBarBg: '#EEF2F6', subBarFg: '#34495E', subBarBorder: 'none',
      btnBg: '#4A90E2', btnFg: '#FFFFFF', btnBorder: '1px solid #357ABD',
      headerBtnBg: '#FFFFFF', headerBtnFg: '#357ABD', headerBtnBorder: '1px solid #B8C4D2',
      inputBg: '#FFFFFF', inputFg: '#1F2A33', inputBorder: '1px solid #C7D0DA',
      consoleBg: '#FBFCFD', consoleFg: '#1F2A33', consoleBorder: 'none',
      statusBg: '#4A90E2', statusFg: '#FFFFFF', statusBadgeBg: '#357ABD'
    },
    solarized_light: {
      panelBg: '#FDF6E3', panelFg: '#586E75', panelBorder: '1px solid #DDD6C1',
      toolbarBg: '#EEE8D5', toolbarFg: '#586E75', toolbarBorder: 'none',
      subBarBg: '#EEE8D5', subBarFg: '#586E75', subBarBorder: 'none',
      btnBg: '#268BD2', btnFg: '#FFFFFF', btnBorder: '1px solid #1E6FAF',
      headerBtnBg: '#FDF6E3', headerBtnFg: '#268BD2', headerBtnBorder: '1px solid #93A1A1',
      inputBg: '#FDF6E3', inputFg: '#586E75', inputBorder: '1px solid #93A1A1',
      consoleBg: '#EEE8D5', consoleFg: '#586E75', consoleBorder: 'none',
      statusBg: '#268BD2', statusFg: '#FFFFFF', statusBadgeBg: '#1E6FAF'
    },
    github_light: {
      panelBg: '#FFFFFF', panelFg: '#24292E', panelBorder: '1px solid #D1D5DA',
      toolbarBg: '#F6F8FA', toolbarFg: '#24292E', toolbarBorder: 'none',
      subBarBg: '#F1F3F5', subBarFg: '#24292E', subBarBorder: 'none',
      btnBg: '#0366D6', btnFg: '#FFFFFF', btnBorder: '1px solid #0258B8',
      headerBtnBg: '#FFFFFF', headerBtnFg: '#0366D6', headerBtnBorder: '1px solid #D1D5DA',
      inputBg: '#FFFFFF', inputFg: '#24292E', inputBorder: '1px solid #D1D5DA',
      consoleBg: '#F6F8FA', consoleFg: '#24292E', consoleBorder: 'none',
      statusBg: '#0366D6', statusFg: '#FFFFFF', statusBadgeBg: '#0258B8'
    },
    material_light: {
      panelBg: '#FAFAFA', panelFg: '#37474F', panelBorder: '1px solid #CFD8DC',
      toolbarBg: '#ECEFF1', toolbarFg: '#37474F', toolbarBorder: 'none',
      subBarBg: '#E3E8EC', subBarFg: '#37474F', subBarBorder: 'none',
      btnBg: '#2196F3', btnFg: '#FFFFFF', btnBorder: '1px solid #1976D2',
      headerBtnBg: '#FAFAFA', headerBtnFg: '#1976D2', headerBtnBorder: '1px solid #CFD8DC',
      inputBg: '#FFFFFF', inputFg: '#37474F', inputBorder: '1px solid #B0BEC5',
      consoleBg: '#F5F5F5', consoleFg: '#37474F', consoleBorder: 'none',
      statusBg: '#2196F3', statusFg: '#FFFFFF', statusBadgeBg: '#1976D2'
    },
    catppuccin_latte: {
      panelBg: '#EFF1F5', panelFg: '#4C4F69', panelBorder: '1px solid #BCC0CC',
      toolbarBg: '#E6E9EF', toolbarFg: '#4C4F69', toolbarBorder: 'none',
      subBarBg: '#DCE0E8', subBarFg: '#4C4F69', subBarBorder: 'none',
      btnBg: '#1E66F5', btnFg: '#FFFFFF', btnBorder: '1px solid #1A5AD9',
      headerBtnBg: '#EFF1F5', headerBtnFg: '#1E66F5', headerBtnBorder: '1px solid #BCC0CC',
      inputBg: '#FFFFFF', inputFg: '#4C4F69', inputBorder: '1px solid #BCC0CC',
      consoleBg: '#E6E9EF', consoleFg: '#4C4F69', consoleBorder: 'none',
      statusBg: '#1E66F5', statusFg: '#FFFFFF', statusBadgeBg: '#1A5AD9'
    },

    // ---------- ТЁМНЫЕ ----------
    vs: {
      panelBg: '#1E1E1E', panelFg: '#D4D4D4', panelBorder: '1px solid #3C3C3C',
      toolbarBg: '#252526', toolbarFg: '#D4D4D4', toolbarBorder: 'none',
      subBarBg: '#252526', subBarFg: '#D4D4D4', subBarBorder: 'none',
      btnBg: '#3C3C3C', btnFg: '#D4D4D4', btnBorder: '1px solid #555555',
      headerBtnBg: '#3C3C3C', headerBtnFg: '#D4D4D4', headerBtnBorder: '1px solid #555555',
      inputBg: '#3C3C3C', inputFg: '#D4D4D4', inputBorder: '1px solid #555555',
      consoleBg: '#1E1E1E', consoleFg: '#D4D4D4', consoleBorder: 'none',
      statusBg: '#007ACC', statusFg: '#FFFFFF', statusBadgeBg: '#005A9E'
    },
    monokai: {
      panelBg: '#272822', panelFg: '#F8F8F2', panelBorder: '1px solid #49483E',
      toolbarBg: '#1F201B', toolbarFg: '#F8F8F2', toolbarBorder: 'none',
      subBarBg: '#2E2F28', subBarFg: '#F8F8F2', subBarBorder: 'none',
      btnBg: '#49483E', btnFg: '#F8F8F2', btnBorder: '1px solid #75715E',
      headerBtnBg: '#3E3D32', headerBtnFg: '#F8F8F2', headerBtnBorder: '1px solid #75715E',
      inputBg: '#3E3D32', inputFg: '#F8F8F2', inputBorder: '1px solid #75715E',
      consoleBg: '#1F201B', consoleFg: '#F8F8F2', consoleBorder: 'none',
      statusBg: '#F92672', statusFg: '#FFFFFF', statusBadgeBg: '#C2185B'
    },
    dracula: {
      panelBg: '#282A36', panelFg: '#F8F8F2', panelBorder: '1px solid #44475A',
      toolbarBg: '#21222C', toolbarFg: '#F8F8F2', toolbarBorder: 'none',
      subBarBg: '#2E3040', subBarFg: '#F8F8F2', subBarBorder: 'none',
      btnBg: '#44475A', btnFg: '#F8F8F2', btnBorder: '1px solid #6272A4',
      headerBtnBg: '#3A3C4A', headerBtnFg: '#F8F8F2', headerBtnBorder: '1px solid #6272A4',
      inputBg: '#44475A', inputFg: '#F8F8F2', inputBorder: '1px solid #6272A4',
      consoleBg: '#21222C', consoleFg: '#F8F8F2', consoleBorder: 'none',
      statusBg: '#BD93F9', statusFg: '#282A36', statusBadgeBg: '#8E63D9'
    },
    nord: {
      panelBg: '#2E3440', panelFg: '#D8DEE9', panelBorder: '1px solid #434C5E',
      toolbarBg: '#272C36', toolbarFg: '#D8DEE9', toolbarBorder: 'none',
      subBarBg: '#3B4252', subBarFg: '#D8DEE9', subBarBorder: 'none',
      btnBg: '#434C5E', btnFg: '#D8DEE9', btnBorder: '1px solid #4C566A',
      headerBtnBg: '#3B4252', headerBtnFg: '#D8DEE9', headerBtnBorder: '1px solid #4C566A',
      inputBg: '#3B4252', inputFg: '#D8DEE9', inputBorder: '1px solid #4C566A',
      consoleBg: '#272C36', consoleFg: '#D8DEE9', consoleBorder: 'none',
      statusBg: '#5E81AC', statusFg: '#FFFFFF', statusBadgeBg: '#81A1C1'
    },
    solarized_dark: {
      panelBg: '#002B36', panelFg: '#93A1A1', panelBorder: '1px solid #073642',
      toolbarBg: '#073642', toolbarFg: '#93A1A1', toolbarBorder: 'none',
      subBarBg: '#073642', subBarFg: '#93A1A1', subBarBorder: 'none',
      btnBg: '#586E75', btnFg: '#FDF6E3', btnBorder: '1px solid #93A1A1',
      headerBtnBg: '#073642', headerBtnFg: '#93A1A1', headerBtnBorder: '1px solid #586E75',
      inputBg: '#073642', inputFg: '#93A1A1', inputBorder: '1px solid #586E75',
      consoleBg: '#073642', consoleFg: '#93A1A1', consoleBorder: 'none',
      statusBg: '#268BD2', statusFg: '#FFFFFF', statusBadgeBg: '#1E6FAF'
    },
    one_dark: {
      panelBg: '#282C34', panelFg: '#ABB2BF', panelBorder: '1px solid #3E4451',
      toolbarBg: '#21252B', toolbarFg: '#ABB2BF', toolbarBorder: 'none',
      subBarBg: '#2C313C', subBarFg: '#ABB2BF', subBarBorder: 'none',
      btnBg: '#3E4451', btnFg: '#ABB2BF', btnBorder: '1px solid #5C6370',
      headerBtnBg: '#2C313C', headerBtnFg: '#ABB2BF', headerBtnBorder: '1px solid #5C6370',
      inputBg: '#2C313C', inputFg: '#ABB2BF', inputBorder: '1px solid #5C6370',
      consoleBg: '#21252B', consoleFg: '#ABB2BF', consoleBorder: 'none',
      statusBg: '#61AFEF', statusFg: '#282C34', statusBadgeBg: '#528BFF'
    },
    catppuccin_mocha: {
      panelBg: '#1E1E2E', panelFg: '#CDD6F4', panelBorder: '1px solid #45475A',
      toolbarBg: '#181825', toolbarFg: '#CDD6F4', toolbarBorder: 'none',
      subBarBg: '#313244', subBarFg: '#CDD6F4', subBarBorder: 'none',
      btnBg: '#45475A', btnFg: '#CDD6F4', btnBorder: '1px solid #585B70',
      headerBtnBg: '#313244', headerBtnFg: '#CDD6F4', headerBtnBorder: '1px solid #585B70',
      inputBg: '#313244', inputFg: '#CDD6F4', inputBorder: '1px solid #585B70',
      consoleBg: '#181825', consoleFg: '#CDD6F4', consoleBorder: 'none',
      statusBg: '#89B4FA', statusFg: '#1E1E2E', statusBadgeBg: '#74C7EC'
    }
  };

  function ensureThemeStyles() {
    if (document.getElementById('sketch-theme-styles')) return;
    const style = document.createElement('style');
    style.id = 'sketch-theme-styles';
    style.textContent = `
      .theme-select { margin-left: 6px; padding: 3px 6px; font-size: 12px; border-radius: 2px; cursor: pointer; display: inline-block; vertical-align: middle; }

      .panel-header, .header, .sketch-header { border-bottom: none !important; box-shadow: none !important; outline: none !important; }
      .panel-header *, .header *, .sketch-header * { background: transparent !important; background-color: transparent !important; border: none !important; outline: none !important; box-shadow: none !important; }
      .panel-header button, .header button, .sketch-header button,
      .panel-header select, .header select, .sketch-header select,
      .panel-header input, .header input, .sketch-header input { background: unset !important; background-color: unset !important; }

      .panel-header, .header, .sketch-header { -webkit-user-select: none; user-select: none; }
      .panel-header ::selection, .header ::selection, .sketch-header ::selection { background: transparent !important; color: inherit !important; }
      .panel-header::-moz-selection, .header::-moz-selection, .sketch-header::-moz-selection { background: transparent !important; color: inherit !important; }

      /* ---------- СВЕТЛЫЕ ---------- */
      /* Arduino IDE */
      .theme-arduino { background: #FFFFFF !important; color: #2C3E50 !important; border: 1px solid #00979D !important; box-shadow: 0 8px 24px rgba(0,151,157,0.25) !important; }
      .theme-arduino .panel-header, .theme-arduino .header, .theme-arduino .sketch-header { background: transparent !important; color: #005C5F !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-arduino .panel-toolbar, .theme-arduino .toolbar, .theme-arduino .sketch-toolbar { background: #F2FBFC !important; color: #2C3E50 !important; border-bottom: none !important; }
      .theme-arduino button { background: #00979D !important; color: #FFFFFF !important; border: 1px solid #007A7F !important; border-radius: 2px !important; }
      .theme-arduino button:hover { background: #007A7F !important; }
      .theme-arduino button:disabled { background: #B7E4E8 !important; color: #FFFFFF !important; opacity: 0.8 !important; }
      .theme-arduino .panel-header button, .theme-arduino .header button, .theme-arduino .sketch-header button { background: #FFFFFF !important; color: #007A7F !important; border: 1px solid #005C5F !important; }
      .theme-arduino .panel-header button:hover, .theme-arduino .header button:hover, .theme-arduino .sketch-header button:hover { background: #E6F7F8 !important; }
      .theme-arduino select, .theme-arduino input, .theme-arduino textarea { background: #FFFFFF !important; color: #005C5F !important; border: 1px solid #00979D !important; border-radius: 2px !important; }
      .theme-arduino .theme-select { background: #FFFFFF !important; color: #005C5F !important; border: 1px solid #00979D !important; }
      .theme-arduino .editor-container, .theme-arduino .editor, .theme-arduino .monaco-editor { background: #FFFFFF !important; }
      .theme-arduino .console, .theme-arduino .console-output, .theme-arduino pre, .theme-arduino .log-box { background: #FAFAFA !important; color: #2C3E50 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-arduino .log-info { color: #005C5F !important; }
      .theme-arduino .log-success { color: #1E7E34 !important; }
      .theme-arduino .log-error { color: #C0392B !important; }
      .theme-arduino .log-serial { color: #D35400 !important; }
      .theme-arduino .status-bar { background: #00979D !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-arduino .status { background: #007A7F !important; color: #FFFFFF !important; }

      /* Light */
      .theme-light { background: #FFFFFF !important; color: #1F2A33 !important; border: 1px solid #D5DCE4 !important; box-shadow: 0 8px 24px rgba(0,0,0,0.20) !important; }
      .theme-light .panel-header, .theme-light .header, .theme-light .sketch-header { background: transparent !important; color: #1F2A33 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-light .panel-toolbar, .theme-light .toolbar, .theme-light .sketch-toolbar { background: #F5F7FA !important; color: #2C3E50 !important; border-bottom: none !important; }
      .theme-light button { background: #4A90E2 !important; color: #FFFFFF !important; border: 1px solid #357ABD !important; border-radius: 2px !important; }
      .theme-light button:hover { background: #357ABD !important; }
      .theme-light button:disabled { background: #C7D0DA !important; color: #FFFFFF !important; opacity: 0.8 !important; }
      .theme-light .panel-header button, .theme-light .header button, .theme-light .sketch-header button { background: #FFFFFF !important; color: #357ABD !important; border: 1px solid #B8C4D2 !important; }
      .theme-light .panel-header button:hover, .theme-light .header button:hover, .theme-light .sketch-header button:hover { background: #EEF2F6 !important; }
      .theme-light select, .theme-light input, .theme-light textarea { background: #FFFFFF !important; color: #1F2A33 !important; border: 1px solid #C7D0DA !important; border-radius: 2px !important; }
      .theme-light .theme-select { background: #FFFFFF !important; color: #1F2A33 !important; border: 1px solid #C7D0DA !important; }
      .theme-light .editor-container, .theme-light .editor, .theme-light .monaco-editor { background: #FFFFFF !important; }
      .theme-light .console, .theme-light .console-output, .theme-light pre, .theme-light .log-box { background: #FBFCFD !important; color: #1F2A33 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-light .log-info { color: #2C6CB0 !important; }
      .theme-light .log-success { color: #1E7E34 !important; }
      .theme-light .log-error { color: #C0392B !important; }
      .theme-light .log-serial { color: #B35A00 !important; }
      .theme-light .status-bar { background: #4A90E2 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-light .status { background: #357ABD !important; color: #FFFFFF !important; }

      /* Solarized Light */
      .theme-solarized-light { background: #FDF6E3 !important; color: #586E75 !important; border: 1px solid #DDD6C1 !important; box-shadow: 0 8px 24px rgba(0,0,0,0.18) !important; }
      .theme-solarized-light .panel-header, .theme-solarized-light .header, .theme-solarized-light .sketch-header { background: transparent !important; color: #586E75 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-solarized-light .panel-toolbar, .theme-solarized-light .toolbar, .theme-solarized-light .sketch-toolbar { background: #EEE8D5 !important; color: #586E75 !important; border-bottom: none !important; }
      .theme-solarized-light button { background: #268BD2 !important; color: #FFFFFF !important; border: 1px solid #1E6FAF !important; border-radius: 2px !important; }
      .theme-solarized-light button:hover { background: #1E6FAF !important; }
      .theme-solarized-light button:disabled { background: #93A1A1 !important; color: #FDF6E3 !important; opacity: 0.8 !important; }
      .theme-solarized-light .panel-header button, .theme-solarized-light .header button, .theme-solarized-light .sketch-header button { background: #FDF6E3 !important; color: #268BD2 !important; border: 1px solid #93A1A1 !important; }
      .theme-solarized-light .panel-header button:hover, .theme-solarized-light .header button:hover, .theme-solarized-light .sketch-header button:hover { background: #EEE8D5 !important; }
      .theme-solarized-light select, .theme-solarized-light input, .theme-solarized-light textarea { background: #FDF6E3 !important; color: #586E75 !important; border: 1px solid #93A1A1 !important; border-radius: 2px !important; }
      .theme-solarized-light .theme-select { background: #FDF6E3 !important; color: #586E75 !important; border: 1px solid #93A1A1 !important; }
      .theme-solarized-light .editor-container, .theme-solarized-light .editor, .theme-solarized-light .monaco-editor { background: #FDF6E3 !important; }
      .theme-solarized-light .console, .theme-solarized-light .console-output, .theme-solarized-light pre, .theme-solarized-light .log-box { background: #EEE8D5 !important; color: #586E75 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-solarized-light .log-info { color: #268BD2 !important; }
      .theme-solarized-light .log-success { color: #859900 !important; }
      .theme-solarized-light .log-error { color: #DC322F !important; }
      .theme-solarized-light .log-serial { color: #B58900 !important; }
      .theme-solarized-light .status-bar { background: #268BD2 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-solarized-light .status { background: #1E6FAF !important; color: #FFFFFF !important; }

      /* GitHub Light */
      .theme-github-light { background: #FFFFFF !important; color: #24292E !important; border: 1px solid #D1D5DA !important; box-shadow: 0 8px 24px rgba(0,0,0,0.20) !important; }
      .theme-github-light .panel-header, .theme-github-light .header, .theme-github-light .sketch-header { background: transparent !important; color: #24292E !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-github-light .panel-toolbar, .theme-github-light .toolbar, .theme-github-light .sketch-toolbar { background: #F6F8FA !important; color: #24292E !important; border-bottom: none !important; }
      .theme-github-light button { background: #0366D6 !important; color: #FFFFFF !important; border: 1px solid #0258B8 !important; border-radius: 2px !important; }
      .theme-github-light button:hover { background: #0258B8 !important; }
      .theme-github-light button:disabled { background: #D1D5DA !important; color: #6A737D !important; opacity: 0.8 !important; }
      .theme-github-light .panel-header button, .theme-github-light .header button, .theme-github-light .sketch-header button { background: #FFFFFF !important; color: #0366D6 !important; border: 1px solid #D1D5DA !important; }
      .theme-github-light .panel-header button:hover, .theme-github-light .header button:hover, .theme-github-light .sketch-header button:hover { background: #F6F8FA !important; }
      .theme-github-light select, .theme-github-light input, .theme-github-light textarea { background: #FFFFFF !important; color: #24292E !important; border: 1px solid #D1D5DA !important; border-radius: 2px !important; }
      .theme-github-light .theme-select { background: #FFFFFF !important; color: #24292E !important; border: 1px solid #D1D5DA !important; }
      .theme-github-light .editor-container, .theme-github-light .editor, .theme-github-light .monaco-editor { background: #FFFFFF !important; }
      .theme-github-light .console, .theme-github-light .console-output, .theme-github-light pre, .theme-github-light .log-box { background: #F6F8FA !important; color: #24292E !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-github-light .log-info { color: #005CC5 !important; }
      .theme-github-light .log-success { color: #22863A !important; }
      .theme-github-light .log-error { color: #D73A49 !important; }
      .theme-github-light .log-serial { color: #6F42C1 !important; }
      .theme-github-light .status-bar { background: #0366D6 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-github-light .status { background: #0258B8 !important; color: #FFFFFF !important; }

      /* Material Light */
      .theme-material-light { background: #FAFAFA !important; color: #37474F !important; border: 1px solid #CFD8DC !important; box-shadow: 0 8px 24px rgba(0,0,0,0.20) !important; }
      .theme-material-light .panel-header, .theme-material-light .header, .theme-material-light .sketch-header { background: transparent !important; color: #37474F !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-material-light .panel-toolbar, .theme-material-light .toolbar, .theme-material-light .sketch-toolbar { background: #ECEFF1 !important; color: #37474F !important; border-bottom: none !important; }
      .theme-material-light button { background: #2196F3 !important; color: #FFFFFF !important; border: 1px solid #1976D2 !important; border-radius: 2px !important; }
      .theme-material-light button:hover { background: #1976D2 !important; }
      .theme-material-light button:disabled { background: #B0BEC5 !important; color: #FFFFFF !important; opacity: 0.8 !important; }
      .theme-material-light .panel-header button, .theme-material-light .header button, .theme-material-light .sketch-header button { background: #FAFAFA !important; color: #1976D2 !important; border: 1px solid #CFD8DC !important; }
      .theme-material-light .panel-header button:hover, .theme-material-light .header button:hover, .theme-material-light .sketch-header button:hover { background: #ECEFF1 !important; }
      .theme-material-light select, .theme-material-light input, .theme-material-light textarea { background: #FFFFFF !important; color: #37474F !important; border: 1px solid #B0BEC5 !important; border-radius: 2px !important; }
      .theme-material-light .theme-select { background: #FFFFFF !important; color: #37474F !important; border: 1px solid #B0BEC5 !important; }
      .theme-material-light .editor-container, .theme-material-light .editor, .theme-material-light .monaco-editor { background: #FAFAFA !important; }
      .theme-material-light .console, .theme-material-light .console-output, .theme-material-light pre, .theme-material-light .log-box { background: #F5F5F5 !important; color: #37474F !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-material-light .log-info { color: #1976D2 !important; }
      .theme-material-light .log-success { color: #43A047 !important; }
      .theme-material-light .log-error { color: #E53935 !important; }
      .theme-material-light .log-serial { color: #F57C00 !important; }
      .theme-material-light .status-bar { background: #2196F3 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-material-light .status { background: #1976D2 !important; color: #FFFFFF !important; }

      /* Catppuccin Latte */
      .theme-catppuccin-latte { background: #EFF1F5 !important; color: #4C4F69 !important; border: 1px solid #BCC0CC !important; box-shadow: 0 8px 24px rgba(0,0,0,0.18) !important; }
      .theme-catppuccin-latte .panel-header, .theme-catppuccin-latte .header, .theme-catppuccin-latte .sketch-header { background: transparent !important; color: #4C4F69 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-catppuccin-latte .panel-toolbar, .theme-catppuccin-latte .toolbar, .theme-catppuccin-latte .sketch-toolbar { background: #E6E9EF !important; color: #4C4F69 !important; border-bottom: none !important; }
      .theme-catppuccin-latte button { background: #1E66F5 !important; color: #FFFFFF !important; border: 1px solid #1A5AD9 !important; border-radius: 2px !important; }
      .theme-catppuccin-latte button:hover { background: #1A5AD9 !important; }
      .theme-catppuccin-latte button:disabled { background: #BCC0CC !important; color: #FFFFFF !important; opacity: 0.8 !important; }
      .theme-catppuccin-latte .panel-header button, .theme-catppuccin-latte .header button, .theme-catppuccin-latte .sketch-header button { background: #EFF1F5 !important; color: #1E66F5 !important; border: 1px solid #BCC0CC !important; }
      .theme-catppuccin-latte .panel-header button:hover, .theme-catppuccin-latte .header button:hover, .theme-catppuccin-latte .sketch-header button:hover { background: #E6E9EF !important; }
      .theme-catppuccin-latte select, .theme-catppuccin-latte input, .theme-catppuccin-latte textarea { background: #FFFFFF !important; color: #4C4F69 !important; border: 1px solid #BCC0CC !important; border-radius: 2px !important; }
      .theme-catppuccin-latte .theme-select { background: #FFFFFF !important; color: #4C4F69 !important; border: 1px solid #BCC0CC !important; }
      .theme-catppuccin-latte .editor-container, .theme-catppuccin-latte .editor, .theme-catppuccin-latte .monaco-editor { background: #EFF1F5 !important; }
      .theme-catppuccin-latte .console, .theme-catppuccin-latte .console-output, .theme-catppuccin-latte pre, .theme-catppuccin-latte .log-box { background: #E6E9EF !important; color: #4C4F69 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-catppuccin-latte .log-info { color: #1E66F5 !important; }
      .theme-catppuccin-latte .log-success { color: #40A02B !important; }
      .theme-catppuccin-latte .log-error { color: #D20F39 !important; }
      .theme-catppuccin-latte .log-serial { color: #FE640B !important; }
      .theme-catppuccin-latte .status-bar { background: #1E66F5 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-catppuccin-latte .status { background: #1A5AD9 !important; color: #FFFFFF !important; }

      /* ---------- ТЁМНЫЕ ---------- */
      /* Visual Studio */
      .theme-vs { background: #1E1E1E !important; color: #D4D4D4 !important; border: 1px solid #3C3C3C !important; box-shadow: 0 8px 24px rgba(0,0,0,0.55) !important; }
      .theme-vs .panel-header, .theme-vs .header, .theme-vs .sketch-header { background: transparent !important; color: #FFFFFF !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-vs .panel-toolbar, .theme-vs .toolbar, .theme-vs .sketch-toolbar { background: #252526 !important; color: #D4D4D4 !important; border-bottom: none !important; }
      .theme-vs button { background: #3C3C3C !important; color: #D4D4D4 !important; border: 1px solid #555555 !important; border-radius: 2px !important; }
      .theme-vs button:hover { background: #4A4A4A !important; }
      .theme-vs button:disabled { opacity: 0.4 !important; }
      .theme-vs .panel-header button, .theme-vs .header button, .theme-vs .sketch-header button { background: #3C3C3C !important; color: #D4D4D4 !important; border: 1px solid #555555 !important; }
      .theme-vs select, .theme-vs input, .theme-vs textarea { background: #3C3C3C !important; color: #D4D4D4 !important; border: 1px solid #555555 !important; border-radius: 2px !important; }
      .theme-vs .theme-select { background: #3C3C3C !important; color: #D4D4D4 !important; border: 1px solid #555555 !important; }
      .theme-vs .editor-container, .theme-vs .editor, .theme-vs .monaco-editor { background: #1E1E1E !important; }
      .theme-vs .console, .theme-vs .console-output, .theme-vs pre, .theme-vs .log-box { background: #1E1E1E !important; color: #D4D4D4 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-vs .log-info { color: #9CDCFE !important; }
      .theme-vs .log-success { color: #4EC9B0 !important; }
      .theme-vs .log-error { color: #F48771 !important; }
      .theme-vs .log-serial { color: #CE9178 !important; }
      .theme-vs .status-bar { background: #007ACC !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-vs .status { background: #005A9E !important; color: #FFFFFF !important; }

      /* Monokai */
      .theme-monokai { background: #272822 !important; color: #F8F8F2 !important; border: 1px solid #49483E !important; box-shadow: 0 8px 24px rgba(0,0,0,0.6) !important; }
      .theme-monokai .panel-header, .theme-monokai .header, .theme-monokai .sketch-header { background: transparent !important; color: #F8F8F2 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-monokai .panel-toolbar, .theme-monokai .toolbar, .theme-monokai .sketch-toolbar { background: #1F201B !important; color: #F8F8F2 !important; border-bottom: none !important; }
      .theme-monokai button { background: #49483E !important; color: #F8F8F2 !important; border: 1px solid #75715E !important; border-radius: 2px !important; }
      .theme-monokai button:hover { background: #5A594D !important; }
      .theme-monokai button:disabled { opacity: 0.4 !important; }
      .theme-monokai .panel-header button, .theme-monokai .header button, .theme-monokai .sketch-header button { background: #3E3D32 !important; color: #F8F8F2 !important; border: 1px solid #75715E !important; }
      .theme-monokai select, .theme-monokai input, .theme-monokai textarea { background: #3E3D32 !important; color: #F8F8F2 !important; border: 1px solid #75715E !important; border-radius: 2px !important; }
      .theme-monokai .theme-select { background: #3E3D32 !important; color: #F8F8F2 !important; border: 1px solid #75715E !important; }
      .theme-monokai .editor-container, .theme-monokai .editor, .theme-monokai .monaco-editor { background: #272822 !important; }
      .theme-monokai .console, .theme-monokai .console-output, .theme-monokai pre, .theme-monokai .log-box { background: #1F201B !important; color: #F8F8F2 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-monokai .log-info { color: #66D9EF !important; }
      .theme-monokai .log-success { color: #A6E22E !important; }
      .theme-monokai .log-error { color: #F92672 !important; }
      .theme-monokai .log-serial { color: #E6DB74 !important; }
      .theme-monokai .status-bar { background: #F92672 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-monokai .status { background: #C2185B !important; color: #FFFFFF !important; }

      /* Dracula */
      .theme-dracula { background: #282A36 !important; color: #F8F8F2 !important; border: 1px solid #44475A !important; box-shadow: 0 8px 24px rgba(0,0,0,0.6) !important; }
      .theme-dracula .panel-header, .theme-dracula .header, .theme-dracula .sketch-header { background: transparent !important; color: #F8F8F2 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-dracula .panel-toolbar, .theme-dracula .toolbar, .theme-dracula .sketch-toolbar { background: #21222C !important; color: #F8F8F2 !important; border-bottom: none !important; }
      .theme-dracula button { background: #44475A !important; color: #F8F8F2 !important; border: 1px solid #6272A4 !important; border-radius: 2px !important; }
      .theme-dracula button:hover { background: #55586E !important; }
      .theme-dracula button:disabled { opacity: 0.4 !important; }
      .theme-dracula .panel-header button, .theme-dracula .header button, .theme-dracula .sketch-header button { background: #3A3C4A !important; color: #F8F8F2 !important; border: 1px solid #6272A4 !important; }
      .theme-dracula select, .theme-dracula input, .theme-dracula textarea { background: #44475A !important; color: #F8F8F2 !important; border: 1px solid #6272A4 !important; border-radius: 2px !important; }
      .theme-dracula .theme-select { background: #44475A !important; color: #F8F8F2 !important; border: 1px solid #6272A4 !important; }
      .theme-dracula .editor-container, .theme-dracula .editor, .theme-dracula .monaco-editor { background: #282A36 !important; }
      .theme-dracula .console, .theme-dracula .console-output, .theme-dracula pre, .theme-dracula .log-box { background: #21222C !important; color: #F8F8F2 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-dracula .log-info { color: #8BE9FD !important; }
      .theme-dracula .log-success { color: #50FA7B !important; }
      .theme-dracula .log-error { color: #FF5555 !important; }
      .theme-dracula .log-serial { color: #F1FA8C !important; }
      .theme-dracula .status-bar { background: #BD93F9 !important; color: #282A36 !important; border-top: none !important; }
      .theme-dracula .status { background: #8E63D9 !important; color: #FFFFFF !important; }

      /* Nord */
      .theme-nord { background: #2E3440 !important; color: #D8DEE9 !important; border: 1px solid #434C5E !important; box-shadow: 0 8px 24px rgba(0,0,0,0.55) !important; }
      .theme-nord .panel-header, .theme-nord .header, .theme-nord .sketch-header { background: transparent !important; color: #D8DEE9 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-nord .panel-toolbar, .theme-nord .toolbar, .theme-nord .sketch-toolbar { background: #272C36 !important; color: #D8DEE9 !important; border-bottom: none !important; }
      .theme-nord button { background: #434C5E !important; color: #D8DEE9 !important; border: 1px solid #4C566A !important; border-radius: 2px !important; }
      .theme-nord button:hover { background: #4C566A !important; }
      .theme-nord button:disabled { opacity: 0.4 !important; }
      .theme-nord .panel-header button, .theme-nord .header button, .theme-nord .sketch-header button { background: #3B4252 !important; color: #D8DEE9 !important; border: 1px solid #4C566A !important; }
      .theme-nord select, .theme-nord input, .theme-nord textarea { background: #3B4252 !important; color: #D8DEE9 !important; border: 1px solid #4C566A !important; border-radius: 2px !important; }
      .theme-nord .theme-select { background: #3B4252 !important; color: #D8DEE9 !important; border: 1px solid #4C566A !important; }
      .theme-nord .editor-container, .theme-nord .editor, .theme-nord .monaco-editor { background: #2E3440 !important; }
      .theme-nord .console, .theme-nord .console-output, .theme-nord pre, .theme-nord .log-box { background: #272C36 !important; color: #D8DEE9 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-nord .log-info { color: #88C0D0 !important; }
      .theme-nord .log-success { color: #A3BE8C !important; }
      .theme-nord .log-error { color: #BF616A !important; }
      .theme-nord .log-serial { color: #EBCB8B !important; }
      .theme-nord .status-bar { background: #5E81AC !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-nord .status { background: #81A1C1 !important; color: #2E3440 !important; }

      /* Solarized Dark */
      .theme-solarized-dark { background: #002B36 !important; color: #93A1A1 !important; border: 1px solid #073642 !important; box-shadow: 0 8px 24px rgba(0,0,0,0.6) !important; }
      .theme-solarized-dark .panel-header, .theme-solarized-dark .header, .theme-solarized-dark .sketch-header { background: transparent !important; color: #93A1A1 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-solarized-dark .panel-toolbar, .theme-solarized-dark .toolbar, .theme-solarized-dark .sketch-toolbar { background: #073642 !important; color: #93A1A1 !important; border-bottom: none !important; }
      .theme-solarized-dark button { background: #586E75 !important; color: #FDF6E3 !important; border: 1px solid #93A1A1 !important; border-radius: 2px !important; }
      .theme-solarized-dark button:hover { background: #657B83 !important; }
      .theme-solarized-dark button:disabled { opacity: 0.4 !important; }
      .theme-solarized-dark .panel-header button, .theme-solarized-dark .header button, .theme-solarized-dark .sketch-header button { background: #073642 !important; color: #93A1A1 !important; border: 1px solid #586E75 !important; }
      .theme-solarized-dark select, .theme-solarized-dark input, .theme-solarized-dark textarea { background: #073642 !important; color: #93A1A1 !important; border: 1px solid #586E75 !important; border-radius: 2px !important; }
      .theme-solarized-dark .theme-select { background: #073642 !important; color: #93A1A1 !important; border: 1px solid #586E75 !important; }
      .theme-solarized-dark .editor-container, .theme-solarized-dark .editor, .theme-solarized-dark .monaco-editor { background: #002B36 !important; }
      .theme-solarized-dark .console, .theme-solarized-dark .console-output, .theme-solarized-dark pre, .theme-solarized-dark .log-box { background: #073642 !important; color: #93A1A1 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-solarized-dark .log-info { color: #268BD2 !important; }
      .theme-solarized-dark .log-success { color: #859900 !important; }
      .theme-solarized-dark .log-error { color: #DC322F !important; }
      .theme-solarized-dark .log-serial { color: #B58900 !important; }
      .theme-solarized-dark .status-bar { background: #268BD2 !important; color: #FFFFFF !important; border-top: none !important; }
      .theme-solarized-dark .status { background: #1E6FAF !important; color: #FFFFFF !important; }

      /* One Dark */
      .theme-one-dark { background: #282C34 !important; color: #ABB2BF !important; border: 1px solid #3E4451 !important; box-shadow: 0 8px 24px rgba(0,0,0,0.6) !important; }
      .theme-one-dark .panel-header, .theme-one-dark .header, .theme-one-dark .sketch-header { background: transparent !important; color: #ABB2BF !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-one-dark .panel-toolbar, .theme-one-dark .toolbar, .theme-one-dark .sketch-toolbar { background: #21252B !important; color: #ABB2BF !important; border-bottom: none !important; }
      .theme-one-dark button { background: #3E4451 !important; color: #ABB2BF !important; border: 1px solid #5C6370 !important; border-radius: 2px !important; }
      .theme-one-dark button:hover { background: #4B5263 !important; }
      .theme-one-dark button:disabled { opacity: 0.4 !important; }
      .theme-one-dark .panel-header button, .theme-one-dark .header button, .theme-one-dark .sketch-header button { background: #2C313C !important; color: #ABB2BF !important; border: 1px solid #5C6370 !important; }
      .theme-one-dark select, .theme-one-dark input, .theme-one-dark textarea { background: #2C313C !important; color: #ABB2BF !important; border: 1px solid #5C6370 !important; border-radius: 2px !important; }
      .theme-one-dark .theme-select { background: #2C313C !important; color: #ABB2BF !important; border: 1px solid #5C6370 !important; }
      .theme-one-dark .editor-container, .theme-one-dark .editor, .theme-one-dark .monaco-editor { background: #282C34 !important; }
      .theme-one-dark .console, .theme-one-dark .console-output, .theme-one-dark pre, .theme-one-dark .log-box { background: #21252B !important; color: #ABB2BF !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-one-dark .log-info { color: #61AFEF !important; }
      .theme-one-dark .log-success { color: #98C379 !important; }
      .theme-one-dark .log-error { color: #E06C75 !important; }
      .theme-one-dark .log-serial { color: #D19A66 !important; }
      .theme-one-dark .status-bar { background: #61AFEF !important; color: #282C34 !important; border-top: none !important; }
      .theme-one-dark .status { background: #528BFF !important; color: #FFFFFF !important; }

      /* Catppuccin Mocha */
      .theme-catppuccin-mocha { background: #1E1E2E !important; color: #CDD6F4 !important; border: 1px solid #45475A !important; box-shadow: 0 8px 24px rgba(0,0,0,0.6) !important; }
      .theme-catppuccin-mocha .panel-header, .theme-catppuccin-mocha .header, .theme-catppuccin-mocha .sketch-header { background: transparent !important; color: #CDD6F4 !important; border-bottom: none !important; box-shadow: none !important; }
      .theme-catppuccin-mocha .panel-toolbar, .theme-catppuccin-mocha .toolbar, .theme-catppuccin-mocha .sketch-toolbar { background: #181825 !important; color: #CDD6F4 !important; border-bottom: none !important; }
      .theme-catppuccin-mocha button { background: #45475A !important; color: #CDD6F4 !important; border: 1px solid #585B70 !important; border-radius: 2px !important; }
      .theme-catppuccin-mocha button:hover { background: #585B70 !important; }
      .theme-catppuccin-mocha button:disabled { opacity: 0.4 !important; }
      .theme-catppuccin-mocha .panel-header button, .theme-catppuccin-mocha .header button, .theme-catppuccin-mocha .sketch-header button { background: #313244 !important; color: #CDD6F4 !important; border: 1px solid #585B70 !important; }
      .theme-catppuccin-mocha select, .theme-catppuccin-mocha input, .theme-catppuccin-mocha textarea { background: #313244 !important; color: #CDD6F4 !important; border: 1px solid #585B70 !important; border-radius: 2px !important; }
      .theme-catppuccin-mocha .theme-select { background: #313244 !important; color: #CDD6F4 !important; border: 1px solid #585B70 !important; }
      .theme-catppuccin-mocha .editor-container, .theme-catppuccin-mocha .editor, .theme-catppuccin-mocha .monaco-editor { background: #1E1E2E !important; }
      .theme-catppuccin-mocha .console, .theme-catppuccin-mocha .console-output, .theme-catppuccin-mocha pre, .theme-catppuccin-mocha .log-box { background: #181825 !important; color: #CDD6F4 !important; border-top: none !important; font-family: Consolas, "Courier New", monospace !important; }
      .theme-catppuccin-mocha .log-info { color: #89B4FA !important; }
      .theme-catppuccin-mocha .log-success { color: #A6E3A1 !important; }
      .theme-catppuccin-mocha .log-error { color: #F38BA8 !important; }
      .theme-catppuccin-mocha .log-serial { color: #FAB387 !important; }
      .theme-catppuccin-mocha .status-bar { background: #89B4FA !important; color: #1E1E2E !important; border-top: none !important; }
      .theme-catppuccin-mocha .status { background: #74C7EC !important; color: #1E1E2E !important; }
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

  // ★ Строим select с двумя группами: «Светлые» и «Тёмные»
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

    const groupLight = document.createElement('optgroup');
    groupLight.label = 'Светлые';
    const groupDark = document.createElement('optgroup');
    groupDark.label = 'Тёмные';

    Object.keys(THEME_PRESETS).forEach((key) => {
      const preset = THEME_PRESETS[key];
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = preset.label;
      if (preset.group === 'light') groupLight.appendChild(opt);
      else groupDark.appendChild(opt);
    });

    select.appendChild(groupLight);
    select.appendChild(groupDark);

    toolbar.appendChild(select);

    ctx.themeSelect = select;
    return select;
  }

  function applyTheme(ctx, key) {
    const preset = THEME_PRESETS[key];
    const palette = PALETTES[key];
    if (!preset || !palette) return;
    ensureThemeStyles();
    _currentTheme = key;

    const panel = ctx.panel;
    if (!panel) return;

    Object.keys(THEME_PRESETS).forEach((k) => {
      panel.classList.remove(THEME_PRESETS[k].panelClass);
    });
    panel.classList.add(preset.panelClass);

    const set = (el, styles) => {
      if (!el) return;
      Object.keys(styles).forEach((prop) => {
        if (styles[prop] === undefined) return;
        el.style.setProperty(prop, styles[prop], 'important');
      });
    };

    set(panel, {
      background: palette.panelBg,
      color: palette.panelFg,
      border: palette.panelBorder
    });

    const mainHeader = ctx.header || panel.querySelector('.panel-header, .header, .sketch-header');
    if (mainHeader) {
      set(mainHeader, {
        background: 'transparent',
        color: palette.subBarFg,
        border: 'none',
        borderBottom: 'none',
        boxShadow: 'none',
        outline: 'none',
        userSelect: 'none',
        webkitUserSelect: 'none'
      });
      mainHeader.querySelectorAll('*').forEach((el) => {
        if (el.closest('button, select, input, textarea')) return;
        if (el.closest('.monaco-editor')) return;
        set(el, {
          background: 'transparent',
          backgroundColor: 'transparent',
          color: palette.subBarFg,
          border: 'none',
          boxShadow: 'none',
          outline: 'none',
          userSelect: 'none',
          webkitUserSelect: 'none'
        });
      });
    }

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

    panel.querySelectorAll('button').forEach((btn) => {
      const inHeader = mainHeader && mainHeader.contains(btn);
      set(btn, {
        background: inHeader ? palette.headerBtnBg : palette.btnBg,
        color: inHeader ? palette.headerBtnFg : palette.btnFg,
        border: inHeader ? palette.headerBtnBorder : palette.btnBorder,
        borderRadius: '2px'
      });
    });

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
          set(opt, { background: palette.inputBg, color: palette.inputFg });
        });
      }
    });

    panel.querySelectorAll('[class*="header"], [class*="bar"], [class*="title"], [class*="top"]').forEach((el) => {
      if (el === mainHeader) return;
      if (mainHeader && mainHeader.contains(el)) return; // ★ без полосы в шапке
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

    panel.querySelectorAll('.panel-title, .title, .section-title, .fileName, #fileName, .board-info, #boardInfo').forEach((el) => {
      if (el.closest('.monaco-editor')) return;
      set(el, { background: 'transparent', color: palette.subBarFg });
    });

    if (ctx.editorContainer) {
      set(ctx.editorContainer, { background: palette.panelBg });
    }
    if (ctx.codeTextarea) {
      set(ctx.codeTextarea, { background: palette.inputBg, color: palette.inputFg });
    }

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

  function getTheme() { return _currentTheme; }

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
