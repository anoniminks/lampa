// fake_premium.js — плагин для Lampa
// Перехватывает проверку VIP-подписки и подменяет ответы API.
// Установка: положить в папку плагинов Lampa или подключить через Lampa.Plugins.add

(function () {
  'use strict';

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

  // 1. Устанавливаем флаги в localStorage при старте
  function setStorageFlags() {
    try {
      localStorage.setItem('premium', 'true');
      localStorage.setItem('vip', 'true');
      localStorage.setItem('subscription', 'true');
      localStorage.setItem('tariff', 'vip');
      localStorage.setItem('paid', 'true');
      localStorage.setItem('pro', 'true');
    } catch (e) {}
  }
  setStorageFlags();

  // 2. Подмена Lampa.Storage.get
  function patchStorage() {
    if (!window.Lampa || !window.Lampa.Storage) return;
    const origGet = window.Lampa.Storage.get.bind(window.Lampa.Storage);
    window.Lampa.Storage.get = function (key, def) {
      const k = String(key).toLowerCase();
      if (FAKE_KEYS.some(fk => k.includes(fk))) {
        return FAKE_VALUES[k] !== undefined ? FAKE_VALUES[k] : true;
      }
      return origGet(key, def);
    };
    const origSet = window.Lama && window.Lampa.Storage.set ? window.Lampa.Storage.set.bind(window.Lampa.Storage) : null;
    // не трогаем set
  }
  if (window.Lampa && window.Lampa.Storage) {
    patchStorage();
  } else {
    // ждём загрузки Lampa
    const timer = setInterval(() => {
      if (window.Lampa && window.Lampa.Storage) {
        patchStorage();
        clearInterval(timer);
      }
    }, 500);
  }

  // 3. Перехват fetch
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

  // 4. Перехват XMLHttpRequest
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

  // 5. Регистрация плагина в Lampa (если доступно)
  if (window.Lampa && window.Lampa.Plugins) {
    window.Lampa.Plugins.add('fake_premium', {
      name: 'Fake Premium',
      description: 'Обход проверки VIP-подписки',
      version: '1.0.0',
      author: 'Fox'
    });
  } else {
    const timer2 = setInterval(() => {
      if (window.Lampa && window.Lampa.Plugins) {
        window.Lampa.Plugins.add('fake_premium', {
          name: 'Fake Premium',
          description: 'Обход проверки VIP-подписки',
          version: '1.0.0',
          author: 'Fox'
        });
        clearInterval(timer2);
      }
    }, 500);
  }

  console.log('[fake_premium] loaded');
})();
