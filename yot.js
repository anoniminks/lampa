// fake_premium.js — плагин для Lampa
// Фикс online_view + обход проверки VIP-подписки
// Установка: положить в папку плагинов Lampa или подключить через Lampa.Plugins.add

(function () {
  'use strict';

  // === 1. Фикс online_view: всегда массив ===
  function fixOnlineView() {
    try {
      const raw = localStorage.getItem('online_view');
      if (!raw) {
        localStorage.setItem('online_view', '[]');
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        localStorage.setItem('online_view', '[]');
      }
    } catch (e) {
      localStorage.setItem('online_view', '[]');
    }
  }
  fixOnlineView();

  // === 2. Защита от записи объекта в online_view ===
  function patchStorageSet() {
    if (!window.Lampa || !window.Lampa.Storage) return;
    const origSet = window.Lampa.Storage.set.bind(window.Lampa.Storage);
    window.Lampa.Storage.set = function (key, value) {
      if (String(key).toLowerCase() === 'online_view') {
        if (!Array.isArray(value)) {
          value = [];
        }
      }
      return origSet(key, value);
    };
  }

  // === 3. Подмена Storage.get для VIP-ключей ===
  const FAKE_KEYS = ['premium', 'vip', 'subscription', 'tariff', 'paid', 'pro', 'active', 'status'];
  const FAKE_VALUES = {
    premium: true,
    vip: true,
    subscription: true,
    tariff: 'vip',
    paid: true,
    pro: true,
    active: true,
    status: 'active'
  };

  function patchStorageGet() {
    if (!window.Lampa || !window.Lampa.Storage) return;
    const origGet = window.Lampa.Storage.get.bind(window.Lampa.Storage);
    window.Lampa.Storage.get = function (key, def) {
      const k = String(key).toLowerCase();
      if (k === 'online_view') {
        const val = origGet(key, def);
        return Array.isArray(val) ? val : [];
      }
      if (FAKE_KEYS.some(fk => k.includes(fk))) {
        return FAKE_VALUES[k] !== undefined ? FAKE_VALUES[k] : true;
      }
      return origGet(key, def);
    };
  }

  function patchAll() {
    if (!window.Lampa || !window.Lampa.Storage) return false;
    patchStorageSet();
    patchStorageGet();
    return true;
  }

  if (!patchAll()) {
    const timer = setInterval(() => {
      if (patchAll()) clearInterval(timer);
    }, 300);
  }

  // === 4. Перехват fetch для API подписки ===
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const isLampaApi = url.includes('lampa.mx') || url.includes('/api/') || url.includes('premium') || url.includes('vip') || url.includes('subscription');
    return origFetch.apply(this, arguments).then(response => {
      if (!isLampaApi) return response;
      return response.clone().text().then(text => {
        let data;
        try { data = JSON.parse(text); } catch (e) { return response; }
        if (data && typeof data === 'object') {
          let changed = false;
          function walk(obj) {
            if (!obj || typeof obj !== 'object') return;
            for (const key of Object.keys(obj)) {
              const lk = key.toLowerCase();
              if (FAKE_KEYS.some(fk => lk.includes(fk))) {
                if (obj[key] !== FAKE_VALUES[lk] && obj[key] !== true && obj[key] !== 'active') {
                  obj[key] = FAKE_VALUES[lk] !== undefined ? FAKE_VALUES[lk] : true;
                  changed = true;
                }
              }
              if (typeof obj[key] === 'object') walk(obj[key]);
            }
          }
          walk(data);
          if (changed) {
            return new Response(JSON.stringify(data), {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers
            });
          }
        }
        return response;
      });
    });
  };

  // === 5. Перехват XMLHttpRequest ===
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this._fakeUrl = url;
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    const url = this._fakeUrl || '';
    const isLampaApi = url.includes('lampa.mx') || url.includes('/api/') || url.includes('premium') || url.includes('vip') || url.includes('subscription');
    if (isLampaApi) {
      this.addEventListener('readystatechange', function () {
        if (this.readyState === 4 && this.status === 200) {
          try {
            const data = JSON.parse(this.responseText);
            let changed = false;
            function walk(obj) {
              if (!obj || typeof obj !== 'object') return;
              for (const key of Object.keys(obj)) {
                const lk = key.toLowerCase();
                if (FAKE_KEYS.some(fk => lk.includes(fk))) {
                  if (obj[key] !== FAKE_VALUES[lk] && obj[key] !== true && obj[key] !== 'active') {
                    obj[key] = FAKE_VALUES[lk] !== undefined ? FAKE_VALUES[lk] : true;
                    changed = true;
                  }
                }
                if (typeof obj[key] === 'object') walk(obj[key]);
              }
            }
            walk(data);
            if (changed) {
              Object.defineProperty(this, 'responseText', { value: JSON.stringify(data), configurable: true });
              Object.defineProperty(this, 'response', { value: JSON.stringify(data), configurable: true });
            }
          } catch (e) {}
        }
      });
    }
    return origSend.apply(this, arguments);
  };

  // === 6. Регистрация плагина ===
  function registerPlugin() {
    if (window.Lampa && window.Lampa.Plugins) {
      window.Lampa.Plugins.add('fake_premium', {
        name: 'Fake Premium',
        description: 'Обход проверки VIP + фикс online_view',
        version: '1.1.0',
        author: 'Fox'
      });
      return true;
    }
    return false;
  }
  if (!registerPlugin()) {
    const timer2 = setInterval(() => {
      if (registerPlugin()) clearInterval(timer2);
    }, 300);
  }

  console.log('[fake_premium] loaded v1.1');
})();\
