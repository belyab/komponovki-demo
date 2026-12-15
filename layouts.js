(() => {
  const scenarios = {
    host: { label: 'Одна камера', cameras: 1 },
    side: { label: 'Одна камера + показ материала', cameras: 1, material: true },
    material: { label: 'Показ материала', cameras: 0, material: true },
    group: { label: 'Несколько камер', cameras: 4 },
    groupSide: { label: 'Несколько камер + показ материала', cameras: 4, material: true },
  };
  const groups = [
    { key: 'single', ids: ['host', 'side', 'material'] },
    { label: 'Несколько ведущих', key: 'multiple', ids: ['group', 'groupSide'] },
  ];
  const startGroups = [
    { key: 'cameras', label: 'Только ведущие', ids: ['host', 'group'] },
    { key: 'both', label: 'Ведущие + демонстрация', ids: ['side', 'groupSide'] },
    { key: 'material', label: 'Только демонстрация', ids: ['material'] },
  ];
  const templates = [
    { label: 'Камера рядом с материалом', kind: 'side', shape: 'rectangle', corner: 'tr', size: 23 },
    { label: 'Прямоугольник поверх материала', kind: 'overlay', shape: 'rectangle', corner: 'br', size: 23 },
    { label: 'Круг поверх материала', kind: 'overlay', shape: 'circle', corner: 'br', size: 18 },
    { label: 'Поровну', kind: 'half', shape: 'rectangle', corner: 'tr', size: 50 },
  ];
  const shapes = { rectangle: 'Прямоугольник', square: 'Квадрат', circle: 'Круг' };
  const resizeEdges = { left: 'слева', right: 'справа', top: 'сверху', bottom: 'снизу' };
  const editor = byId('layout-editor');
  const stage = byId('layout-stage');
  const mockup = editor.closest('.desktop');
  const options = byId('layout-options');
  const grid = byId('layouts');
  let selectedStartGroup = 'cameras';
  let editingId;
  let menu;
  let history;
  let step;
  let gesture;
  let cameraIndex = 0;
  let skipClick = false;
  let embedded = null;
  let sharedEditorClose;
  const embeddedSavedTemplates = new Map();
  const activeCameraCount = () => embedded?.slots ?? scenarios[editingId].cameras;
  const activeTemplateStore = () => embedded ? embeddedSavedTemplates : savedTemplates;

  function templateFor(id, index) {
    const template = templates[index];
    return id === 'groupSide' && index === 0 ? { ...template, size: 20 } : template;
  }

  function defaults(id) {
    return scenarios[id].material ? { ...templateFor(id, 0), template: 0 } : { kind: 'camera', shape: 'rectangle' };
  }

  const saved = Object.fromEntries(Object.keys(scenarios).map(id => [id, defaults(id)]));
  const savedTemplates = new Map();

  function art(id, config, editable = false, visuals) {
    const { cameras: defaultCount, material } = scenarios[id];
    const cameras = visuals?.slots ?? defaultCount;
    const adjustable = editable && material && (config.kind !== 'half' || cameras > 1);
    const cameraBase = editable ? '<img class="panel-art-base" src="assets/0d8b6.png" alt="" draggable="false">' : '';
    const cameraImage = '<span class="camera-picture">' + cameraBase + '<img src="assets/55be3.png" alt="" draggable="false"></span>';
    const materialImage = visuals?.material ?? '<img src="assets/c9824.png" alt="" draggable="false">';
    const windows = Array.from({ length: cameras }, (_, index) =>
      editable
        ? '<button type="button" class="camera-window" data-camera="' + index + '" aria-label="Форма камеры ' + (index + 1) + '">' + cameraImage + '</button>'
        : '<span class="camera-window' + (visuals?.screenShare && index === 0 ? ' screen-share-window' : '') + (index >= (visuals?.compactFrom ?? Infinity) ? ' camera-compact' : '') + '">' + (visuals ? visuals.camera(index) : cameraImage) + '</span>'
    ).join('');
    const kind = !cameras ? 'material' : config.kind;
    return '<div class="composition-art" data-kind="' + kind + '" data-count="' + cameras + '" data-shape="' + config.shape +
      '" data-corner="' + (config.corner ?? 'tr') + '"' + (['top', 'bottom'].includes(config.corner) ? ' data-row="' + config.corner + '"' : '') + (kind === 'half' || (kind === 'side' && config.size === 50) ? ' data-even' : '') + ' style="--camera-request:' + (config.size ?? 23) + 'cqw' +
      (visuals?.slots ? ';--overflow-slots:' + cameras : '') + '"><div class="composition-panels">' +
      (material ? '<div class="material-slot"><div class="material-window">' + materialImage + '</div></div>' : '') +
      (cameras ? '<div class="camera-windows">' + windows +
        (adjustable ? Object.entries(resizeEdges).map(([edge, label]) =>
          '<button class="camera-resize" type="button" data-resize="' + edge + '" aria-label="Изменить размер камеры ' + label + '"></button>'
        ).join('') : '') +
        '</div>' : '') + '</div></div>';
  }

  function renderCards(focusId, focusEdit) {
    grid.innerHTML = startGroups.map(({ key, label, ids }) => {
      const checked = selectedStartGroup === key;
      return '<section class="start-layout-group" data-start-group="' + key + '" data-selected="' + checked + '" aria-label="' + label + '">' +
        '<label class="start-layout-heading"><input type="radio" name="startLayout" value="' + key + '"' + (checked ? ' checked' : '') + '><span>' + label + '</span></label>' +
        '<div class="composition-grid">' + ids.map(id => {
        const { label: title, cameras } = scenarios[id];
        return '<div class="composition-tile"><button type="button" class="layout-card" data-select="' + id +
          '" aria-label="Выбрать стартовый сценарий: ' + label + ' — ' + title + '" aria-pressed="' + checked + '">' + art(id, saved[id]) + '</button>' +
          (cameras ? '<button type="button" class="composition-edit" data-edit="' + id + '" aria-label="Редактировать: ' + title + '">' + icon('e660') + '</button>' : '') +
          '</div>';
        }).join('') + '</div></section>';
    }).join('');
    if (focusId) grid.querySelector('[' + (focusEdit ? 'data-edit' : 'data-select') + '="' + focusId + '"]')?.focus();
  }

  function openEditor(id, onClose) {
    sharedEditorClose = onClose;
    editingId = id;
    history = [saved[id]];
    step = 0;
    menu = '';
    renderEditor();
    positionEditor();
    editor.showModal();
  }

  function positionEditor() {
    if (embedded) return;
    const { left, top, width, height } = mockup.getBoundingClientRect();
    editor.style.setProperty('--editor-x', left + width / 2 + 'px');
    editor.style.setProperty('--editor-y', top + height / 2 + 'px');
    editor.style.setProperty('--editor-width', Math.max(0, width - 20) + 'px');
    editor.style.setProperty('--editor-height', Math.max(0, height - 20) + 'px');
    if (editor.open && menu === 'shape') positionShapeMenu(stage.querySelector('.camera-selected'));
    if (editor.open && menu === 'templates') positionTemplateMenu();
  }

  new ResizeObserver(positionEditor).observe(mockup);
  window.addEventListener('scroll', positionEditor, { passive: true });
  window.addEventListener('resize', positionEditor);

  function update(next) {
    if (JSON.stringify(history[step]) !== JSON.stringify(next)) {
      history.splice(step + 1, Infinity, next);
      step += 1;
    }
    renderEditor();
  }

  function renderEditor() {
    const config = history[step];
    const canUseTemplates = scenarios[editingId].material && (!embedded || activeCameraCount() > 0);
    const templatesButton = editor.querySelector('[data-command=templates]');
    templatesButton.disabled = !canUseTemplates;
    templatesButton.textContent = canUseTemplates ? 'Шаблон' : 'Компоновка';
    editor.querySelector('.editor-template-arrows').hidden = !canUseTemplates;
    editor.querySelector('[data-command=undo]').disabled = step === 0;
    editor.querySelector('[data-command=redo]').disabled = step === history.length - 1;
    editor.querySelector('[data-command=reset]').disabled = !activeCameraCount() || JSON.stringify(config) === JSON.stringify(defaults(editingId));
    stage.innerHTML = art(editingId, config, true, embedded ? { slots: activeCameraCount() } : undefined);
    if (embedded) {
      const artNode = stage.firstElementChild;
      const count = Math.max(1, activeCameraCount());
      artNode.style.setProperty('--embedded-count', count);
      artNode.style.setProperty('--embedded-columns', Math.min(count, embedded.columns));
    }
    options.hidden = !menu;
    options.removeAttribute('style');
    options.dataset.menu = menu;
    editor.querySelector('[data-command=templates]').setAttribute('aria-expanded', String(menu === 'templates'));
    if (menu === 'templates') {
      options.innerHTML = '<div class="template-heading"><h3>Шаблон</h3><button type="button" data-command="dismiss" aria-label="Закрыть шаблоны"><img src="assets/a9caf.svg" alt=""></button></div><div class="composition-grid">' + templates.map((template, index) =>
        '<button type="button" class="layout-card" data-template="' + index + '" aria-label="' + template.label +
        '" aria-pressed="' + (config.template === index) + '">' + art(editingId, templateFor(editingId, index)) + '</button>'
      ).join('') + '</div>';
      positionTemplateMenu();
    } else if (menu === 'shape') {
      const camera = stage.querySelector('[data-camera="' + cameraIndex + '"]');
      camera.classList.add('camera-selected');
      camera.setAttribute('aria-expanded', 'true');
      options.innerHTML = '<div class="shape-toolbar" role="group" aria-label="Форма камеры">' +
        '<button type="button" data-command="dismiss" aria-label="Закрыть выбор формы"><img src="assets/layout-arrow.svg" alt=""></button>' +
        ['rectangle', 'circle', 'square'].map(value =>
          '<button type="button" data-shape-choice="' + value + '" aria-label="' + shapes[value] +
          '" aria-pressed="' + (config.shape === value) + '"><span class="shape-sample" aria-hidden="true"></span></button>'
        ).join('') + '</div>';
      positionShapeMenu(camera);
    }
  }

  function positionTemplateMenu() {
    const dialogBox = editor.getBoundingClientRect();
    const buttonBox = editor.querySelector('[data-command=templates]').getBoundingClientRect();
    const inlineContent = embedded && editor.closest('.broadcast-settings-inline')
      ? editor.closest('.broadcast-settings-content') : null;
    const bounds = (inlineContent || (embedded ? editor.closest('.broadcast-settings') : mockup)).getBoundingClientRect();
    if (inlineContent) options.style.maxHeight = Math.max(0, bounds.height - 12) + 'px';
    const menuBox = options.getBoundingClientRect();
    const headingBox = options.querySelector('.template-heading h3').getBoundingClientRect();
    const width = options.offsetWidth;
    // Align the menu heading with the trigger text, not the menu's center.
    const minLeft = Math.max(bounds.left, 0) + 6;
    const maxLeft = Math.min(bounds.right, window.innerWidth) - width - 6;
    const desiredLeft = buttonBox.left - (headingBox.left - menuBox.left);
    const left = maxLeft >= minLeft
      ? Math.max(minLeft, Math.min(desiredLeft, maxLeft))
      : Math.max(bounds.left, Math.min(desiredLeft, bounds.right - width));
    options.style.left = left - dialogBox.left + 'px';
    const buttonTextCenterY = buttonBox.top + buttonBox.height / 2 + 1;
    const headingCenterOffset = headingBox.top - menuBox.top + headingBox.height / 2;
    const desiredTop = buttonTextCenterY - headingCenterOffset;
    const top = inlineContent ? Math.max(bounds.top + 6, Math.min(desiredTop, bounds.bottom - options.offsetHeight - 6)) : desiredTop;
    options.style.top = top - dialogBox.top + 'px';
  }

  function positionShapeMenu(camera) {
    const dialogBox = editor.getBoundingClientRect();
    const box = camera.getBoundingClientRect();
    const width = options.offsetWidth;
    const left = Math.max(10, Math.min(box.left - dialogBox.left, editor.clientWidth - width - 10));
    options.style.left = left + 'px';
    options.style.top = Math.max(4, box.top - dialogBox.top - options.offsetHeight - 8) + 'px';
  }

  function chooseTemplate(index) {
    menu = '';
    const draft = history.slice(0, step + 1).findLast(config => config.template === index);
    const previous = activeTemplateStore().get(editingId)?.get(index);
    const { cameraOverrides } = history[step];
    const next = draft ?? previous ?? {
      ...templateFor(editingId, index),
      template: index,
      ...(cameraOverrides && { ...cameraOverrides, cameraOverrides }),
    };
    const normalized = embedded && index === 3 && ['top', 'bottom'].includes(next.corner) ? { ...next, corner: 'tr' } : next;
    if (JSON.stringify(history[step]) === JSON.stringify(normalized)) renderEditor();
    else update(normalized);
  }

  function customizeCamera(config, property, value) {
    if (config[property] === value) return config;
    return {
      ...config,
      [property]: value,
      cameraOverrides: { ...config.cameraOverrides, [property]: value },
    };
  }

  function selectStartGroup(key) {
    selectedStartGroup = key;
    grid.querySelectorAll('[data-start-group]').forEach(item => {
      const checked = item.dataset.startGroup === selectedStartGroup;
      item.dataset.selected = checked;
      item.querySelector('input[name="startLayout"]').checked = checked;
      item.querySelectorAll('[data-select]').forEach(tile => tile.setAttribute('aria-pressed', checked));
    });
  }

  grid.addEventListener('change', event => {
    if (event.target.matches('input[name="startLayout"]')) selectStartGroup(event.target.value);
  });

  grid.addEventListener('click', event => {
    const edit = event.target.closest('[data-edit]');
    if (edit) {
      openEditor(edit.dataset.edit);
      return;
    }
    const group = event.target.closest('[data-start-group]');
    if (!group || event.target.closest('.start-layout-heading')) return;
    selectStartGroup(group.dataset.startGroup);
  });

  editor.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) {
      if (menu && !options.contains(event.target)) dismissMenu();
      return;
    }
    if (skipClick && (button.hasAttribute('data-camera') || button.hasAttribute('data-resize'))) {
      skipClick = false;
      return;
    }
    const config = history[step];
    const { command, template, shapeChoice, camera } = button.dataset;
    if (command === 'close') editor.close();
    if (command === 'apply') {
      saved[editingId] = { ...config };
      if (scenarios[editingId].material) {
        const configs = savedTemplates.get(editingId) ?? new Map();
        for (const draft of history.slice(0, step + 1)) configs.set(draft.template, draft);
        savedTemplates.set(editingId, configs);
      }
      editor.close();
    }
    if (command === 'previous' || command === 'next') {
      const direction = command === 'next' ? 1 : -1;
      chooseTemplate((config.template + direction + templates.length) % templates.length);
    }
    if (command === 'templates' || camera !== undefined) {
      const target = command ? 'templates' : 'shape';
      const sameCamera = camera === undefined || Number(camera) === cameraIndex;
      menu = menu === target && sameCamera ? '' : target;
      if (camera !== undefined) cameraIndex = Number(camera);
      renderEditor();
      if (menu) options.querySelector('button')?.focus();
      else if (camera !== undefined) stage.querySelector('[data-camera="' + cameraIndex + '"]').focus();
    }
    if (command === 'dismiss') dismissMenu();
    if (command === 'undo' || command === 'redo') {
      step += command === 'undo' ? -1 : 1;
      renderEditor();
    }
    if (command === 'reset') update(defaults(editingId));
    if (template !== undefined) chooseTemplate(Number(template));
    if (shapeChoice) {
      menu = '';
      update(customizeCamera(config, 'shape', shapeChoice));
      stage.querySelector('[data-camera="' + cameraIndex + '"]').focus();
    }
  });

  function dismissMenu() {
    const wasShape = menu === 'shape';
    menu = '';
    renderEditor();
    (wasShape ? stage.querySelector('[data-camera="' + cameraIndex + '"]') :
      editor.querySelector('[data-command=templates]')).focus();
  }

  editor.addEventListener('cancel', event => {
    if (!menu) return;
    event.preventDefault();
    dismissMenu();
  });

  function maxCameraSize(config, bounds) {
    const count = activeCameraCount();
    if (count === 1) return 50;
    if (embedded && ['top', 'bottom'].includes(config.corner)) return Math.min(50, 100 / count);
    const side = config.kind === 'side';
    const gap = 4 * (count - 1);
    const inset = gap + (side ? 1 : config.kind === 'overlay' ? 8 : 0);
    const available = (bounds.height - inset) / count;
    const laneWidth = config.kind === 'half' ? (bounds.width - 4) / 2 : bounds.width;
    const maxWidth = Math.min(laneWidth, available * 16 / 9);
    return Math.min(50, Math.floor(maxWidth / bounds.width * 10000) / 100);
  }

  function resizeCamera(config, bounds, delta) {
    const maximum = maxCameraSize(config, bounds);
    const minimumRequest = embedded ? 144 / Math.max(1, embedded.sceneWidth) * 100 : editingId === 'groupSide'
      ? Math.min(144 / bounds.width * 100, templateFor(editingId, 0).size)
      : 144 / bounds.width * 100;
    const minimum = Math.min(maximum, minimumRequest);
    const initial = Math.max(minimum, Math.min(maximum, config.size));
    const size = Math.max(minimum, Math.min(maximum, initial + delta));
    return { size, next: size === initial ? config : customizeCamera(config, 'size', size) };
  }

  stage.addEventListener('keydown', event => {
    const edge = event.target.dataset.resize;
    if (!edge || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const increase = { left: 'ArrowLeft', right: 'ArrowRight', top: 'ArrowUp', bottom: 'ArrowDown' };
    const config = history[step];
    const bounds = stage.firstElementChild.getBoundingClientRect();
    const { next } = resizeCamera(config, bounds, event.key === increase[edge] ? 1 : -1);
    if (next === config) return;
    update(next);
    stage.querySelector('[data-resize="' + edge + '"]').focus();
  });

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !scenarios[editingId].material) return;
    const target = event.target.closest('[data-camera],[data-resize]');
    if (!target) return;
    skipClick = false;
    gesture = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY,
      edge: target.dataset.resize,
      config: history[step],
      bounds: stage.firstElementChild.getBoundingClientRect(),
      cameraBox: stage.querySelector('.camera-windows').getBoundingClientRect(),
    };
    target.setPointerCapture(event.pointerId);
  });

  stage.addEventListener('pointermove', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { bounds, config, edge, x, y, cameraBox } = gesture;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!gesture.next && Math.hypot(dx, dy) < 5) return;
    const art = stage.firstElementChild;
    if (menu) {
      menu = '';
      options.hidden = true;
      stage.querySelector('.camera-selected')?.classList.remove('camera-selected');
    }
    if (edge) {
      const horizontal = edge === 'left' || edge === 'right';
      const movement = horizontal ? dx : dy * cameraBox.width / cameraBox.height;
      const direction = edge === 'left' || edge === 'top' ? -1 : 1;
      const shapeFactor = config.shape === 'rectangle' ? 1 : 9 / 16;
      const delta = Math.round(direction * movement / bounds.width * 100 / shapeFactor);
      const { size, next } = resizeCamera(config, bounds, delta);
      gesture.next = next;
      art.style.setProperty('--camera-request', size + 'cqw');
      art.toggleAttribute('data-even', config.kind === 'side' && size === 50);
      return;
    }

    const left = Math.max(0, Math.min(bounds.width - cameraBox.width, cameraBox.left - bounds.left + dx));
    const top = Math.max(0, Math.min(bounds.height - cameraBox.height, cameraBox.top - bounds.top + dy));
    const horizontalCenter = embedded && ['top', 'bottom'].includes(config.corner) ? event.clientX - bounds.left : left + cameraBox.width / 2;
    const upper = top + cameraBox.height / 2 < bounds.height / 2;
    const corner = embedded && activeCameraCount() > 1 && config.kind !== 'half' && horizontalCenter > bounds.width * .3 && horizontalCenter < bounds.width * .7
      ? (upper ? 'top' : 'bottom') : (upper ? 't' : 'b') + (horizontalCenter < bounds.width / 2 ? 'l' : 'r');
    gesture.next = customizeCamera(config, 'corner', corner);
    art.dataset.corner = corner;
    art.style.setProperty('--drag-left', left + 'px');
    art.style.setProperty('--drag-top', top + 'px');
    art.setAttribute('data-dragging', '');
  });

  stage.addEventListener('pointerup', event => {
    if (gesture?.pointer !== event.pointerId) return;
    if (gesture.next) {
      skipClick = true;
      setTimeout(() => { skipClick = false; }, 0);
      update(gesture.next);
    }
    gesture = null;
  });
  stage.addEventListener('pointercancel', () => {
    gesture = null;
    renderEditor();
  });

  editor.addEventListener('close', () => {
    const id = editingId;
    const onClose = sharedEditorClose;
    sharedEditorClose = undefined;
    gesture = null;
    skipClick = false;
    renderCards(onClose ? undefined : id, true);
    document.dispatchEvent(new CustomEvent('webinar-layouts-updated', { detail: { id } }));
    onClose?.();
  });

  window.webinarLayouts = Object.freeze({
    beginEmbedded(container, id, config, details) {
      embedded = details;
      editingId = id;
      history = [{ ...config }];
      step = 0;
      menu = '';
      gesture = null;
      cameraIndex = 0;
      editor.classList.add('embedded-layout-editor');
      container.append(editor);
      editor.setAttribute('open', '');
      renderEditor();
    },
    embeddedConfig() { return embedded ? { ...history[step] } : null; },
    moveEmbedded(container) {
      if (!embedded) return;
      container.append(editor);
      renderEditor();
    },
    endEmbedded(commit = false) {
      if (!embedded) return;
      if (commit && scenarios[editingId].material) {
        const configs = embeddedSavedTemplates.get(editingId) ?? new Map();
        for (const draft of history.slice(0, step + 1)) configs.set(draft.template, draft);
        embeddedSavedTemplates.set(editingId, configs);
      }
      editor.removeAttribute('open');
      editor.classList.remove('embedded-layout-editor');
      options.hidden = true;
      mockup.append(editor);
      embedded = null;
      menu = '';
      gesture = null;
    },
    dismissEmbeddedMenu() { if (embedded && menu) { dismissMenu(); return true; } return false; },
    preview(id) {
      return { label: scenarios[id].label, markup: art(id, defaults(id)) };
    },
    sharedGroups() {
      return groups.map(group => ({ label: group.label, ids: group.ids.map(id => ({ id, ...scenarios[id], markup: art(id, saved[id]) })) }));
    },
    sharedPreview(id, visuals) {
      return { ...scenarios[id], markup: art(id, saved[id], false, visuals) };
    },
    editShared(id, onClose) { if (scenarios[id]?.cameras) openEditor(id, onClose); },
    draw(id, { template, shape, corner, size, ...visuals }) {
      const config = scenarios[id].material && scenarios[id].cameras
        ? templateFor(id, template) : defaults(id);
      return art(id, { ...config, shape, corner: corner ?? config.corner, size: size ?? config.size }, false, visuals);
    },
  });

  renderCards();
})();
