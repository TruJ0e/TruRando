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
  let canvasClears = 0;
  const ctx = {
    clearRect() { canvasClears += 1; },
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

  // Timers and animation frames never fire on their own, so a roll's confetti
  // frame and 'rolling' timeout stay "active" until the app cancels them.
  const pendingFrames = new Set();
  const pendingTimeouts = new Set();
  let nextHandle = 1;
  const windowMock = {
    innerWidth: 1024,
    innerHeight: 768,
    location: 'https://trurando.trujoedigital.com/',
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    setTimeout: () => {
      const handle = nextHandle++;
      pendingTimeouts.add(handle);
      return handle;
    },
    clearTimeout: (handle) => { pendingTimeouts.delete(handle); },
    requestAnimationFrame: () => {
      const handle = nextHandle++;
      pendingFrames.add(handle);
      return handle;
    },
    cancelAnimationFrame: (handle) => { pendingFrames.delete(handle); },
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
    pendingFrames,
    pendingTimeouts,
    getCanvasClears: () => canvasClears,
    getConfettiBursts: () => confettiBursts,
    resetConfettiBursts: () => { confettiBursts = 0; }
  };
}

// ES modules load once per process, so every test shares one mock DOM and
// installs it as the global window/document while it runs.
const env = setupDom();

async function withEnv(fn) {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origMutationObserver = globalThis.MutationObserver;
  globalThis.window = env.windowMock;
  globalThis.document = env.documentMock;
  globalThis.MutationObserver = MockMutationObserver;
  try {
    await import('../js/app.js');
    await import('../js/confetti.js');
    await fn();
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.MutationObserver = origMutationObserver;
  }
}

async function validRoll() {
  env.byId.get('#names').value = 'Alice\nBob\nCara\nDan\nEli\nFay';
  env.byId.get('#topics').value = 'Moon\nSun\nStars';
  env.groupsRadio.checked = false;
  env.sizeRadio.checked = true;
  env.byId.get('#groupValue').value = '2';
  env.byId.get('#randomizeButton').click();
  await flushMicrotasks();
  assert.equal(env.byId.get('#errorMessage').hidden, true);
  assert.equal(env.byId.get('#results').children.length, 3);
}

function assertCelebrationStopped(label) {
  const randomizeButton = env.byId.get('#randomizeButton');
  assert.equal(env.pendingFrames.size, 0, `${label}: confetti animation frame must be cancelled`);
  assert.equal(env.pendingTimeouts.size, 0, `${label}: pending rolling timeout must be cancelled`);
  assert.equal(randomizeButton.classList.contains('rolling'), false, `${label}: dice must stop rolling`);
}

function assertErrorClearedResults(label, message) {
  assert.equal(env.byId.get('#errorMessage').hidden, false, label);
  assert.equal(env.byId.get('#errorMessage').textContent, message, label);
  assert.equal(env.byId.get('#resultsSection').hidden, true, `${label}: stale results hidden`);
  assert.equal(env.byId.get('#results').children.length, 0, `${label}: stale cards cleared`);
  assert.equal(env.byId.get('#shuffleShout').hidden, true, `${label}: no success quip`);
}

test('validation error clears success quip and hides stale results on group-size 0', async () => {
  await withEnv(async () => {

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
  });
});

test('validation error during an active roll cancels confetti and the dice roll', async () => {
  await withEnv(async () => {
    await validRoll();
    const randomizeButton = env.byId.get('#randomizeButton');
    assert.ok(env.pendingFrames.size > 0, 'valid roll should leave a confetti frame running');
    assert.ok(env.pendingTimeouts.size > 0, 'valid roll should leave the rolling timeout pending');
    assert.equal(randomizeButton.classList.contains('rolling'), true);

    const clearsBefore = env.getCanvasClears();
    env.resetConfettiBursts();
    env.byId.get('#groupValue').value = '0';
    randomizeButton.click();
    await flushMicrotasks();

    assertErrorClearedResults('randomize error', 'Group setting must be a whole number greater than 0.');
    assertCelebrationStopped('randomize error');
    assert.ok(env.getCanvasClears() > clearsBefore, 'canvas must be cleared');
    assert.equal(env.getConfettiBursts(), 0, 'no confetti drawn for cleared results');
  });
});

for (const [label, buttonId] of [
  ['Reroll members', '#rerollMembersButton'],
  ['Reroll topics', '#rerollTopicsButton']
]) {
  test(`${label} error clears results and stops an active celebration`, async (t) => {
    await withEnv(async () => {
      await validRoll();
      assert.ok(env.pendingFrames.size > 0);
      assert.equal(env.byId.get('#randomizeButton').classList.contains('rolling'), true);

      // Force the reroll's randomness step to fail so its catch path runs.
      t.mock.method(globalThis.crypto, 'getRandomValues', () => {
        throw new Error(`${label} failed.`);
      });
      env.resetConfettiBursts();
      env.byId.get(buttonId).click();
      await flushMicrotasks();
      t.mock.restoreAll();

      assertErrorClearedResults(label, `${label} failed.`);
      assertCelebrationStopped(label);
      assert.equal(env.getConfettiBursts(), 0, `${label}: no confetti for cleared results`);
    });
  });
}

test('copy failure keeps results visible', async (t) => {
  await withEnv(async () => {
    await validRoll();
    const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async () => { throw new Error('denied'); } } }
    });
    const origCreate = env.documentMock.createElement;
    env.documentMock.createElement = () => {
      throw new Error('legacy copy unavailable');
    };
    try {
      env.byId.get('#copyButton').click();
      await flushMicrotasks();
    } finally {
      env.documentMock.createElement = origCreate;
      if (origNavigator) Object.defineProperty(globalThis, 'navigator', origNavigator);
      else delete globalThis.navigator;
    }

    assert.equal(env.byId.get('#errorMessage').hidden, false);
    assert.equal(env.byId.get('#errorMessage').textContent, 'Copy was blocked by the browser. Use Export TXT instead.');
    assert.equal(env.byId.get('#resultsSection').hidden, false, 'copy failure must keep results visible');
    assert.equal(env.byId.get('#results').children.length, 3, 'copy failure must keep group cards');
  });
});

test('rerollTopicsButton disables when no topics are provided and re-enables with topics', async () => {
  await withEnv(async () => {
    env.byId.get('#names').value = 'Alice\nBob\nCara\nDan';
    env.byId.get('#topics').value = '';
    env.groupsRadio.checked = true;
    env.sizeRadio.checked = false;
    env.byId.get('#groupValue').value = '2';
    env.byId.get('#randomizeButton').click();
    await flushMicrotasks();

    assert.equal(env.byId.get('#rerollTopicsButton').disabled, true, 'reroll topics must be disabled without topics');
    assert.equal(env.byId.get('#rerollTopicsButton').getAttribute('aria-disabled'), 'true');

    env.byId.get('#topics').value = 'Alpha\nBeta';
    env.byId.get('#randomizeButton').click();
    await flushMicrotasks();

    assert.equal(env.byId.get('#rerollTopicsButton').disabled, false, 'reroll topics must be enabled with topics');
    assert.equal(env.byId.get('#rerollTopicsButton').getAttribute('aria-disabled'), 'false');
  });
});

test('Ctrl+Enter in names textarea triggers randomization and rapid double-click copy restores original label', async () => {
  await withEnv(async () => {
    const callbacks = [];
    const origSetTimeout = env.windowMock.setTimeout;
    const origClearTimeout = env.windowMock.clearTimeout;
    const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async () => {} } }
    });
    env.windowMock.setTimeout = (fn) => {
      callbacks.push(fn);
      return callbacks.length;
    };
    env.windowMock.clearTimeout = (id) => {
      callbacks[id - 1] = null;
    };
    try {
      env.byId.get('#names').value = 'Alice\nBob\nCara\nDan';
      env.byId.get('#topics').value = '';
      env.byId.get('#groupValue').value = '2';
      env.byId.get('#names').dispatchEvent('keydown', { ctrlKey: true, key: 'Enter' });
      await flushMicrotasks();
      assert.equal(env.byId.get('#results').children.length, 2, 'Ctrl+Enter should randomize groups');

      const copyBtn = env.byId.get('#copyButton');
      copyBtn.textContent = 'Copy all';
      delete copyBtn.dataset.originalLabel;
      copyBtn.click();
      await flushMicrotasks();
      assert.equal(copyBtn.textContent, 'Copied');
      // Rapid second click while still showing "Copied"
      copyBtn.click();
      await flushMicrotasks();
      assert.equal(copyBtn.textContent, 'Copied');
      for (const fn of callbacks) {
        if (typeof fn === 'function') fn();
      }
      assert.equal(copyBtn.textContent, 'Copy all', 'rapid double-click must restore original button label');
    } finally {
      env.windowMock.setTimeout = origSetTimeout;
      env.windowMock.clearTimeout = origClearTimeout;
      if (origNavigator) Object.defineProperty(globalThis, 'navigator', origNavigator);
      else delete globalThis.navigator;
    }
  });
});
