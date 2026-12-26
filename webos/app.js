(function () {
  'use strict';
  var channels = [];
  var favorites = {};
  var activeChannel = null;
  var activeCategory = 'Hamısı';
  var categories = ['Hamısı', 'Azərbaycan', 'Türkiyə', 'Rusiya', 'Kino', 'Xəbərlər', 'İdman', 'Musiqi', 'Cizgi filmləri', 'Əyləncə', 'Digər kanallar'];
  var screenNames = ['home', 'channels', 'favorites', 'guide', 'settings'];
  var byId = function (id) { return document.getElementById(id); };

  function setStatus(message) { byId('status').innerHTML = message; }
  function showMessage(message) { byId('settings-message').innerHTML = message; }
  function groupOf(channel) {
    var value = (channel.group || '').toLowerCase();
    if (/azer|azər|az\b|azerbaijan/.test(value)) return 'Azərbaycan';
    if (/turk|türk|tr\b|turkey/.test(value)) return 'Türkiyə';
    if (/russia|russian|rus|ru\b|росс/.test(value)) return 'Rusiya';
    if (/movie|film|kino/.test(value)) return 'Kino';
    if (/news|xəbər/.test(value)) return 'Xəbərlər';
    if (/sport|idman/.test(value)) return 'İdman';
    if (/music|musiqi/.test(value)) return 'Musiqi';
    if (/cartoon|kids|cizgi/.test(value)) return 'Cizgi filmləri';
    if (/entertain/.test(value)) return 'Əyləncə';
    return 'Digər kanallar';
  }
  function parseM3U(text) {
    var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), result = [], meta = null, i, line, match;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].replace(/^\s+|\s+$/g, '');
      if (line.indexOf('#EXTINF:') === 0) {
        match = line.match(/tvg-logo="([^"]*)"/i);
        var group = line.match(/group-title="([^"]*)"/i);
        meta = { name: line.substring(line.lastIndexOf(',') + 1).replace(/^\s+|\s+$/g, ''), logo: match ? match[1] : '', group: group ? group[1] : '' };
      } else if (line && line.charAt(0) !== '#' && meta) {
        meta.url = line;
        meta.id = 'ch_' + result.length;
        meta.country = groupOf(meta);
        result.push(meta);
        meta = null;
      }
    }
    return result;
  }
  function filteredChannels() {
    var list = channels, i;
    if (activeCategory !== 'Hamısı') list = list.filter(function (c) { return c.country === activeCategory || c.group === activeCategory; });
    return list;
  }
  function makeChannelButton(channel) {
    var button = document.createElement('button');
    button.className = 'channel-row' + (activeChannel && activeChannel.id === channel.id ? ' selected' : '');
    button.setAttribute('data-channel-id', channel.id);
    var logo = document.createElement('span'); logo.className = 'channel-logo'; logo.innerHTML = channel.name.charAt(0).toUpperCase();
    var name = document.createElement('span'); name.className = 'channel-name'; name.innerHTML = escapeText(channel.name);
    var fav = document.createElement('span'); fav.className = 'fav'; fav.innerHTML = favorites[channel.id] ? '♥' : '♡';
    button.appendChild(logo); button.appendChild(name); button.appendChild(fav);
    button.onclick = function () { playChannel(channel); };
    return button;
  }
  function escapeText(value) { return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function renderCategories() {
    var root = byId('categories'); root.innerHTML = '';
    categories.forEach(function (category) {
      var button = document.createElement('button');
      button.className = 'category-button' + (activeCategory === category ? ' selected' : '');
      button.innerHTML = category; button.onclick = function () { activeCategory = category; render(); };
      root.appendChild(button);
    });
  }
  function renderList(rootId, list) {
    var root = byId(rootId); root.innerHTML = '';
    if (!list.length) { root.innerHTML = '<div class="empty-note">Bu bölmədə kanal yoxdur. Parametrlərdən M3U əlavə edin.</div>'; return; }
    list.forEach(function (channel) { root.appendChild(makeChannelButton(channel)); });
  }
  function render() {
    renderCategories();
    var list = filteredChannels();
    renderList('channel-list', list);
    renderList('all-channel-list', channels);
    renderList('favorite-list', channels.filter(function (c) { return !!favorites[c.id]; }));
    byId('channel-count').innerHTML = channels.length;
    byId('list-count').innerHTML = list.length;
  }
  function playChannel(channel) {
    activeChannel = channel;
    byId('now-title').innerHTML = escapeText(channel.name);
    byId('player-error').innerHTML = '';
    byId('player-empty').style.display = 'none';
    var video = byId('video');
    video.src = channel.url;
    video.load();
    var promise = video.play();
    if (promise && promise.catch) promise.catch(function () {
      byId('player-error').innerHTML = 'Yayım başlamadı. OK düyməsi ilə yenidən cəhd edin və ya mənbəni yoxlayın.';
    });
    render();
  }
  function navigate(screen) {
    screenNames.forEach(function (name) {
      byId(name + '-screen').className = 'screen' + (name === screen ? ' active' : '');
    });
    var nav = document.querySelectorAll('.nav-item');
    for (var i = 0; i < nav.length; i++) nav[i].className = 'nav-item' + (nav[i].getAttribute('data-screen') === screen ? ' active' : '');
    if (screen === 'channels') renderList('all-channel-list', channels);
    if (screen === 'favorites') renderList('favorite-list', channels.filter(function (c) { return !!favorites[c.id]; }));
  }
  function loadPlaylist(url) {
    if (!url) { showMessage('M3U ünvanını daxil edin.'); return; }
    showMessage('Pleylist yüklənir…');
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        var parsed = parseM3U(xhr.responseText);
        if (!parsed.length) { showMessage('Pleylistdə kanal tapılmadı. M3U formatını yoxlayın.'); return; }
        channels = parsed;
        try { localStorage.setItem('auraplay_m3u_url', url); } catch (e) {}
        try { localStorage.setItem('auraplay_channels', JSON.stringify(channels)); } catch (e) {}
        setStatus(channels.length + ' kanal yükləndi');
        showMessage('Uğurla yükləndi: ' + channels.length + ' kanal.');
        activeCategory = 'Hamısı'; render(); navigate('home');
      } else {
        showMessage('Yükləmə alınmadı (HTTP ' + xhr.status + '). Server CORS icazəsini yoxlayın.');
      }
    };
    xhr.onerror = function () { showMessage('Şəbəkə/CORS xətası. M3U serveri LG tətbiqinə giriş icazəsi verməlidir.'); };
    xhr.send(null);
  }
  function toggleFavorite() {
    if (!activeChannel) return;
    favorites[activeChannel.id] = !favorites[activeChannel.id];
    try { localStorage.setItem('auraplay_favorites', JSON.stringify(favorites)); } catch (e) {}
    render();
  }
  function focusables() {
    var all = document.querySelectorAll('button,input');
    var result = [];
    for (var i = 0; i < all.length; i++) if (all[i].offsetWidth && all[i].offsetHeight && !all[i].disabled) result.push(all[i]);
    return result;
  }
  function handleKey(event) {
    var code = event.keyCode || event.which, key = event.key || '';
    if (code === 461 || code === 10009 || code === 27 || key === 'Escape' || key === 'Back') {
      event.preventDefault();
      navigate('home'); byId('sidebar').querySelector('.nav-item').focus(); return;
    }
    if (code === 38 || code === 40 || code === 37 || code === 39) {
      var items = focusables(), current = document.activeElement, index = items.indexOf(current);
      if (index < 0) { items[0] && items[0].focus(); event.preventDefault(); return; }
      var next = index;
      if (code === 40 || code === 39) next = Math.min(items.length - 1, index + 1);
      if (code === 38 || code === 37) next = Math.max(0, index - 1);
      if (items[next]) items[next].focus();
      event.preventDefault(); return;
    }
    if (code === 179 || code === 415 || key === 'MediaPlayPause') {
      var video = byId('video'); if (video.paused) video.play(); else video.pause(); event.preventDefault(); return;
    }
    if (code === 427 || code === 166) changeChannel(1);
    if (code === 428 || code === 167) changeChannel(-1);
    if (key.toLowerCase && key.toLowerCase() === 'f') toggleFavorite();
  }
  function changeChannel(delta) {
    if (!channels.length) return;
    var index = activeChannel ? channels.indexOf(activeChannel) : 0;
    index = (index + delta + channels.length) % channels.length;
    playChannel(channels[index]);
  }
  document.addEventListener('keydown', handleKey, false);
  var navButtons = document.querySelectorAll('.nav-item');
  for (var n = 0; n < navButtons.length; n++) navButtons[n].onclick = function () { navigate(this.getAttribute('data-screen')); };
  byId('load-playlist').onclick = function () { loadPlaylist(byId('playlist-url').value.replace(/^\s+|\s+$/g, '')); };
  byId('clear-playlist').onclick = function () {
    channels = []; activeChannel = null; byId('video').pause(); byId('video').removeAttribute('src');
    byId('player-empty').style.display = 'flex'; byId('now-title').innerHTML = 'Kanal seçilməyib';
    try { localStorage.removeItem('auraplay_channels'); localStorage.removeItem('auraplay_m3u_url'); } catch (e) {}
    render(); showMessage('Pleylist silindi.'); setStatus('Pleylist əlavə edin');
  };
  byId('play-button').onclick = function () { if (activeChannel) { var v = byId('video'); if (v.paused) v.play(); else v.pause(); } };
  try {
    var savedUrl = localStorage.getItem('auraplay_m3u_url');
    if (savedUrl) byId('playlist-url').value = savedUrl;
    var savedChannels = localStorage.getItem('auraplay_channels');
    if (savedChannels) { channels = JSON.parse(savedChannels); setStatus(channels.length + ' saxlanmış kanal'); }
    var savedFavorites = localStorage.getItem('auraplay_favorites');
    if (savedFavorites) favorites = JSON.parse(savedFavorites);
  } catch (e) {}
  render();
  byId('sidebar').querySelector('.nav-item').focus();
  window.addEventListener('error', function () { setStatus('Tətbiq xətası'); });
}());