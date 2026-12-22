import {tasks, checkTask} from './intro-tools-model.js';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function mountIntroTask(root) {
  const name = root.dataset.introTask;
  if (root.dataset.mounted || !Object.hasOwn(tasks, name)) return;
  const task = tasks[name];
  const form = el('form', null, 'intro-answer-form');
  form.noValidate = true;
  form.setAttribute('aria-label', task.title);
  // Keep the author's questions and tables; mount each control at its answer slot.
  const fields = task.groups.flatMap(group => group.fields);
  const hasNotes = fields.some(field => field.kind === 'note');
  const slots = new Map([...root.querySelectorAll('[data-intro-field]')].map(slot => [slot.dataset.introField, slot]));
  if (slots.size !== fields.length || fields.some(field => !slots.has(field.name))) {
    throw new Error(`Answer slots do not match task ${name}`);
  }
  form.append(...root.childNodes);
  for (const field of fields) {
    const slot = slots.get(field.name);
    const wrap = el('label', null, 'intro-answer');
    if (field.kind === 'note') wrap.classList.add('intro-answer-note');
    if (field.kind === 'list') wrap.classList.add('intro-answer-list');
    if (field.kind === 'choice') wrap.classList.add('intro-answer-choice');
    const id = `intro-${name}-${field.name}`;
    wrap.append(el('span', field.label, 'intro-sr-only'));
    const control = el(field.kind === 'choice' ? 'select' : field.kind === 'note' ? 'textarea' : 'input');
    control.name = field.name;
    control.id = id;
    if (field.kind === 'choice') {
      for (const [value, text] of [['', 'Выберите…'], ...field.options]) {
        const option = el('option', text);
        option.value = value;
        control.append(option);
      }
    } else if (field.kind === 'note') {
      control.rows = 3;
      control.maxLength = 2000;
    } else {
      control.type = 'text';
      control.inputMode = field.kind === 'number' ? 'decimal' : 'text';
      control.autocomplete = 'off';
      control.spellcheck = false;
      control.setAttribute('autocapitalize', 'none');
    }
    const feedback = el('small', null, 'intro-feedback');
    feedback.id = `${id}-feedback`;
    control.setAttribute('aria-describedby', field.kind === 'list' ? `${id}-hint ${feedback.id}` : feedback.id);
    wrap.append(control);
    if (field.kind === 'list') {
      const hint = el('small', 'Значения разделяйте точкой с запятой.', 'intro-sr-only');
      hint.id = `${id}-hint`;
      wrap.append(hint);
    }
    wrap.append(feedback);
    slot.replaceChildren(wrap);
  }
  const actions = el('div', null, 'intro-answer-actions');
  const check = el('button', 'Проверить ответы');
  check.type = 'submit';
  const reset = el('button', 'Очистить этот раздел', 'intro-reset');
  reset.type = 'reset';
  actions.append(check, reset);
  const status = el('p', null, 'intro-answer-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  form.append(actions, status);
  function clearFeedback() {
    status.textContent = '';
    for (const control of form.querySelectorAll('input, select, textarea')) {
      control.removeAttribute('aria-invalid');
      control.closest('label').removeAttribute('data-result');
      form.querySelector(`#${control.id}-feedback`).textContent = '';
    }
  }
  form.addEventListener('input', clearFeedback);
  form.addEventListener('change', clearFeedback);
  form.addEventListener('reset', clearFeedback);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const results = checkTask(name, Object.fromEntries(new FormData(form)));
    for (const [key, result] of Object.entries(results)) {
      const control = form.elements.namedItem(key);
      control.closest('label').dataset.result = result.ok === null ? 'review' : result.ok ? 'correct' : 'incorrect';
      if (result.ok !== null) control.setAttribute('aria-invalid', String(!result.ok));
      form.querySelector(`#${control.id}-feedback`).textContent = `${result.ok === null ? '' : result.ok ? '✓ ' : '✕ '}${result.message}`;
    }
    const checked = Object.values(results).filter(r => r.ok !== null);
    const correct = checked.filter(r => r.ok).length;
    status.textContent = correct === checked.length
      ? hasNotes ? 'Численные ответы и выборы верны. Пояснения обсудите с преподавателем.' : 'Все ответы верны.'
      : `Верно: ${correct} из ${checked.length}. Проверьте отмеченные поля.${hasNotes ? ' Пояснения не оцениваются автоматически.' : ''}`;
  });
  root.replaceChildren(form);
  root.dataset.mounted = 'true';
}

document.querySelectorAll('[data-intro-task]').forEach(mountIntroTask);
