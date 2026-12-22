import test from 'node:test';
import assert from 'node:assert/strict';

function createClassList() {
  const classes = new Set();
  return {
    add(...names) {
      names.forEach((name) => classes.add(name));
    },
    remove(...names) {
      names.forEach((name) => classes.delete(name));
    },
    toggle(name, force) {
      if (force === undefined) {
        if (classes.has(name)) {
          classes.delete(name);
          return false;
        }
        classes.add(name);
        return true;
      }
      if (force) classes.add(name);
      else classes.delete(name);
      return Boolean(force);
    },
    contains(name) {
      return classes.has(name);
    }
  };
}

function createElement(tag, id = '') {
  const listeners = new Map();
  const attributes = new Map();
  const observers = [];
  const el = {
    tagName: tag.toUpperCase(),
    id,
    value: '',
    checked: false,
    hidden: false,
    disabled: false,
    textContent: '',
    className: '',
    type: '',
    dataset: {},
    files: [],
    offsetWidth: 100,
    children: [],
    classList: createClassList(),
    _observers: observers,
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, event = {}) {
      for (const fn of listeners.get(type) || []) {
        fn({ preventDefault() {}, ...event });
      }
    },
    click() {
      this.dispatchEvent('click');
    },
    appendChild(child) {
      this.children.push(child);
      notifyObservers(this, [child], []);
      return child;
    },
    append(...nodes) {
      this.children.push(...nodes);
      notifyObservers(this, nodes, []);
    },
    replaceChildren(...nodes) {
      const removed = this.children;
      this.children = [...nodes];
      if (removed.length || nodes.length) {
        notifyObservers(this, nodes, removed);
      }
    },
    scrollIntoView() {},
    focus() {}
  };
  return el;
}

function notifyObservers(target, addedNodes, removedNodes) {
  for (const observer of target._observers) {
    observer._enqueue({ type: 'childList', target, addedNodes, removedNodes });
  }
}

class MockMutationObserver {
  constructor(callback) {
    this._callback = callback;
    this._records = [];
    this._scheduled = false;
  }

  observe(target) {
    target._observers.push(this);
  }

  disconnect() {}

  _enqueue(record) {
    this._records.push(record);
    if (!this._scheduled) {
      this._scheduled = true;
      queueMicrotask(() => {
        const records = this._records;
        this._records = [];
        this._scheduled = false;
        this._callback(records, this);
      });
    }
  }
}

async function flushMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function setupDom() {
  const ids = [
    'names', 'topics', 'nameCount', 'duplicateNotice', 'groupPreview',
    'groupValue', 'groupValueLabel', 'allowTopicReuse', 'randomizeButton',
    'resultsSection', 'results', 'resultsSummary', 'errorMessage', 'shuffleShout',
    'copyButton', 'rerollAllButton', 'rerollMembersButton', 'rerollTopicsButton',
    'exportTextButton', 'exportCsvButton', 'printButton', 'resetButton',
    'rosterImage', 'uploadBox', 'ocrStatus', 'pastePanel', 'imagePanel',
    'confettiCanvas'
  ];
  const byId = new Map();
  for (const id of ids) {
    byId.set(`#${id}`, createElement('div', id));
  }

  byId.get('#groupValue').value = '4';
  byId.get('#resultsSection').hidden = true;
  byId.get('#errorMessage').hidden = true;
  byId.get('#duplicateNotice').hidden = true;
  byId.get('#imagePanel').hidden = true;

  let confettiBursts = 0;
  const ctx = {
    clearRect() {},
    save() {},
    translate() {},
    rotate() {},
    beginPath() {},
    arc() {},
    fill() { confettiBursts += 1; },
    fillRect() { confettiBursts += 1; },
    restore() {}
  };
  const canvas = byId.get('#confettiCanvas');
  canvas.width = 0;
  canvas.height = 0;
  canvas.getContext = () => ctx;

  const groupsRadio = createElement('input');
  groupsRadio.value = 'groups';
  groupsRadio.checked = true;
  const sizeRadio = createElement('input');
  sizeRadio.value = 'size';
  sizeRadio.checked = false;
  const radios = [groupsRadio, sizeRadio];

  const pasteTab = createElement('button');
  pasteTab.dataset.tab = 'paste';
  const imageTab = createElement('button');
  imageTab.dataset.tab = 'image';
  const tabs = [pasteTab, imageTab];

  const documentMock = {
    querySelector(selector) {
      if (byId.has(selector)) return byId.get(selector);
      if (selector === 'input[name="groupMode"]:checked') {
        return radios.find((radio) => radio.checked) || null;
      }
      if (selector === 'input[name="groupMode"][value="groups"]') {
        return groupsRadio;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.tab-button') return tabs;
      if (selector === 'input[name="groupMode"]') return radios;
      return [];
    },
    createElement(tag) {
      return createElement(tag);
    }
  };

  const windowMock = {
    innerWidth: 1024,
    innerHeight: 768,
    location: 'https://trurando.trujoedigital.com/',
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    setTimeout: () => 1,
    requestAnimationFrame: () => 1,
    print() {}
  };
  windowMock.top = windowMock;
  windowMock.self = windowMock;

  return {
    byId,
    groupsRadio,
    sizeRadio,
    documentMock,
    windowMock,
    getConfettiBursts: () => confettiBursts,
    resetConfettiBursts: () => { confettiBursts = 0; }
  };
}

test('validation error clears success quip and hides stale results on group-size 0', async () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origMutationObserver = globalThis.MutationObserver;

  const env = setupDom();
  globalThis.window = env.windowMock;
  globalThis.document = env.documentMock;
  globalThis.MutationObserver = MockMutationObserver;

  try {
    await import('../js/app.js');
    await import('../js/confetti.js');

    const names = env.byId.get('#names');
    const groupValue = env.byId.get('#groupValue');
    const randomizeButton = env.byId.get('#randomizeButton');
    const rerollAllButton = env.byId.get('#rerollAllButton');
    const resultsSection = env.byId.get('#resultsSection');
    const results = env.byId.get('#results');
    const resultsSummary = env.byId.get('#resultsSummary');
    const errorMessage = env.byId.get('#errorMessage');
    const shuffleShout = env.byId.get('#shuffleShout');

    // Step 1: Valid roll with 6 names and "People per group" = 2
    names.value = 'Alice\nBob\nCara\nDan\nEli\nFay';
    env.groupsRadio.checked = false;
    env.sizeRadio.checked = true;
    groupValue.value = '2';

    randomizeButton.click();
    await flushMicrotasks();

    assert.equal(errorMessage.hidden, true);
    assert.equal(resultsSection.hidden, false);
    assert.equal(results.children.length, 3);
    assert.ok(resultsSummary.textContent.includes('3 groups'));
    assert.equal(shuffleShout.hidden, false);
    assert.ok(shuffleShout.textContent.length > 0, 'valid roll should display a playful shout');
    assert.ok(env.getConfettiBursts() > 0, 'valid roll should trigger confetti');

    // Step 2: Set "People per group" to 0 and click Randomize groups
    env.resetConfettiBursts();
    randomizeButton.classList.remove('rolling');
    groupValue.value = '0';

    randomizeButton.click();
    await flushMicrotasks();

    assert.equal(errorMessage.hidden, false);
    assert.equal(errorMessage.textContent, 'Group setting must be a whole number greater than 0.');
    assert.equal(shuffleShout.textContent, '', 'validation error must not show a success quip');
    assert.equal(shuffleShout.hidden, true, 'validation error must hide the shout element');
    assert.equal(shuffleShout.classList.contains('bounce'), false);
    assert.equal(resultsSection.hidden, true, 'validation error must hide stale results');
    assert.equal(results.children.length, 0, 'validation error must clear stale group cards');
    assert.equal(resultsSummary.textContent, '');
    assert.equal(randomizeButton.classList.contains('rolling'), false, 'dice should not roll on error');
    assert.equal(env.getConfettiBursts(), 0, 'confetti should not fire on error');

    // Step 3: Fix setting to 3 and roll again — shout and results return
    groupValue.value = '3';
    randomizeButton.click();
    await flushMicrotasks();

    assert.equal(errorMessage.hidden, true);
    assert.equal(errorMessage.textContent, '');
    assert.equal(resultsSection.hidden, false);
    assert.equal(results.children.length, 2);
    assert.equal(shuffleShout.hidden, false);
    assert.ok(shuffleShout.textContent.length > 0, 'recovery roll should show a shout again');

    // Step 4: Invalid Reroll all also clears shout and hides stale results
    groupValue.value = '0';
    rerollAllButton.click();
    await flushMicrotasks();

    assert.equal(errorMessage.hidden, false);
    assert.equal(errorMessage.textContent, 'Group setting must be a whole number greater than 0.');
    assert.equal(shuffleShout.textContent, '');
    assert.equal(shuffleShout.hidden, true);
    assert.equal(resultsSection.hidden, true);
    assert.equal(results.children.length, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.MutationObserver = origMutationObserver;
  }
});
