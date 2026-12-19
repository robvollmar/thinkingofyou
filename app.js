(() => {
  const audio = document.getElementById('audio');
  const tracklistEl = document.getElementById('tracklist');
  const trackCountEl = document.getElementById('track-count');
  const npTitleEl = document.getElementById('np-title');
  const npArtistEl = document.getElementById('np-artist');
  const btnPlay = document.getElementById('btn-play');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnShuffle = document.getElementById('btn-shuffle');
  const btnMute = document.getElementById('btn-mute');
  const volumeBar = document.getElementById('volume-bar');
  const seekBar = document.getElementById('seek-bar');
  const canvas = document.getElementById('visualizer');
  const ctx = canvas.getContext('2d');
  const timeCurrent = document.getElementById('time-current');
  const timeTotal = document.getElementById('time-total');

  let tracks = [];
  let currentIndex = -1;
  let isShuffle = false;
  let shuffleQueue = [];
  let isSeeking = false;
  let audioCtx = null;
  let analyser = null;
  let freqData = null;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function initAudioContext() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioCtx = new AudioCtx();
    const source = audioCtx.createMediaElementSource(audio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
    freqData = new Uint8Array(analyser.frequencyBinCount);
    drawVisualizer();
  }

  function drawVisualizer() {
    requestAnimationFrame(drawVisualizer);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!analyser || audio.paused) return;

    analyser.getByteFrequencyData(freqData);
    const bars = freqData.length;
    const barW = canvas.width / bars;

    const grad = ctx.createLinearGradient(0, canvas.height * 0.25, 0, canvas.height);
    grad.addColorStop(0, 'rgba(0, 245, 255, 0.55)');
    grad.addColorStop(0.5, 'rgba(255, 42, 133, 0.45)');
    grad.addColorStop(1, 'rgba(157, 78, 221, 0.35)');

    ctx.save();
    ctx.fillStyle = grad;
    ctx.shadowColor = '#ff2a85';
    ctx.shadowBlur = 18;

    for (let i = 0; i < bars; i++) {
      const norm = freqData[i] / 255;
      const h = norm * canvas.height * 0.72;
      ctx.fillRect(i * barW, canvas.height - h, Math.max(2, barW - 3), h);
    }
    ctx.restore();
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function buildShuffleQueue(excludeIndex) {
    const indices = tracks.map((_, i) => i).filter(i => i !== excludeIndex);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    shuffleQueue = indices;
  }

  function renderTracklist() {
    tracklistEl.innerHTML = '';
    tracks.forEach((t, idx) => {
      const li = document.createElement('li');
      li.className = 'track-item';
      li.dataset.index = idx;
      li.innerHTML = `
        <span class="track-num">${t.id}</span>
        <span class="track-meta">
          <span class="track-title"></span>
          <span class="track-artist"></span>
        </span>
        <span class="track-dur">${formatTime(t.duration)}</span>
      `;
      li.querySelector('.track-title').textContent = t.title;
      li.querySelector('.track-artist').textContent = t.artist;
      li.addEventListener('click', () => loadTrack(idx, true));
      tracklistEl.appendChild(li);
    });
    trackCountEl.textContent = `${tracks.length} tracks`;
  }

  function updateActiveRow() {
    document.querySelectorAll('.track-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === currentIndex);
    });
  }

  function loadTrack(index, autoplay = false) {
    if (index < 0 || index >= tracks.length) return;
    currentIndex = index;
    const t = tracks[index];

    audio.src = encodeURI(t.file);
    npTitleEl.textContent = t.title;
    npArtistEl.textContent = t.artist;
    timeTotal.textContent = formatTime(t.duration);
    timeCurrent.textContent = '0:00';
    seekBar.value = 0;

    document.title = `${t.title} — ${t.artist}`;
    window.history.replaceState(null, '', `#${t.id}`);
    updateActiveRow();

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: 'Thinking of You'
      });
    }

    if (autoplay) {
      audio.play().catch(() => {});
    }
  }

  function togglePlay() {
    if (currentIndex === -1 && tracks.length > 0) {
      loadTrack(isShuffle ? Math.floor(Math.random() * tracks.length) : 0, true);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  function nextTrack() {
    if (tracks.length === 0) return;
    if (isShuffle) {
      if (shuffleQueue.length === 0) buildShuffleQueue(currentIndex);
      loadTrack(shuffleQueue.shift(), true);
    } else {
      loadTrack((currentIndex + 1) % tracks.length, true);
    }
  }

  function prevTrack() {
    if (tracks.length === 0) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const prev = (currentIndex - 1 + tracks.length) % tracks.length;
    loadTrack(prev, true);
  }

  function toggleShuffle() {
    isShuffle = !isShuffle;
    btnShuffle.setAttribute('aria-pressed', String(isShuffle));
    if (isShuffle) buildShuffleQueue(currentIndex);
  }

  audio.addEventListener('play', () => {
    initAudioContext();
    btnPlay.textContent = 'pause';
  });
  audio.addEventListener('pause', () => { btnPlay.textContent = 'play'; });
  audio.addEventListener('ended', nextTrack);

  audio.addEventListener('timeupdate', () => {
    if (isSeeking || !audio.duration) return;
    seekBar.value = (audio.currentTime / audio.duration) * 100;
    timeCurrent.textContent = formatTime(audio.currentTime);
  });

  seekBar.addEventListener('input', () => {
    isSeeking = true;
    if (audio.duration) {
      timeCurrent.textContent = formatTime((seekBar.value / 100) * audio.duration);
    }
  });

  seekBar.addEventListener('change', () => {
    if (audio.duration) {
      audio.currentTime = (seekBar.value / 100) * audio.duration;
    }
    isSeeking = false;
  });

  btnPlay.addEventListener('click', togglePlay);
  btnNext.addEventListener('click', nextTrack);
  btnPrev.addEventListener('click', prevTrack);
  btnShuffle.addEventListener('click', toggleShuffle);

  function setVolume(val) {
    const v = Math.max(0, Math.min(1, Number(val)));
    audio.volume = v;
    audio.muted = v === 0;
    volumeBar.value = v;
    btnMute.setAttribute('aria-pressed', String(audio.muted));
    btnMute.textContent = audio.muted ? 'muted' : 'vol';
    try { localStorage.setItem('player-volume', String(v)); } catch {}
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    btnMute.setAttribute('aria-pressed', String(audio.muted));
    btnMute.textContent = audio.muted ? 'muted' : 'vol';
  }

  volumeBar.addEventListener('input', (e) => setVolume(e.target.value));
  btnMute.addEventListener('click', toggleMute);

  try {
    const savedVol = localStorage.getItem('player-volume');
    if (savedVol !== null) setVolume(savedVol);
  } catch {}

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'n' || e.key === 'N') {
      nextTrack();
    } else if (e.key === 'p' || e.key === 'P') {
      prevTrack();
    } else if (e.key === 's' || e.key === 'S') {
      toggleShuffle();
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    } else if (e.code === 'ArrowRight' && audio.duration) {
      audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
    } else if (e.code === 'ArrowLeft' && audio.duration) {
      audio.currentTime = Math.max(0, audio.currentTime - 5);
    }
  });

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', togglePlay);
    navigator.mediaSession.setActionHandler('pause', togglePlay);
    navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
    navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
  }

  fetch('tracks.json')
    .then(r => r.json())
    .then(data => {
      tracks = data;
      renderTracklist();
      const hash = window.location.hash.replace('#', '');
      const initialIdx = hash ? tracks.findIndex(t => t.id === hash) : -1;
      if (initialIdx >= 0) {
        loadTrack(initialIdx, false);
      }
    });
})();
