/* Sound: a talking voice for the instructions and a few friendly noises. No audio files needed. */
(function () {
  'use strict';
  var DA = window.DrawApp;
  var ctx = null;

  function audio() {
    if (DA.store.muted) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** One soft note. */
  function note(freq, start, length, type, volume) {
    var ac = audio();
    if (!ac) return;
    var t = ac.currentTime + start;
    var osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume || 0.2, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  /** One note that slides from one pitch to another. `muffle` softens buzzy sounds. */
  function slide(type, from, to, start, length, volume, muffle) {
    var ac = audio();
    if (!ac) return;
    var t = ac.currentTime + start;
    var osc = ac.createOscillator(), gain = ac.createGain(), last = osc;
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + length);
    if (muffle) {
      var filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = muffle;
      osc.connect(filter);
      last = filter;
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.03, length / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    last.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  DA.sound = {
    /** Browsers only allow sound after a touch, so call this from the first tap. */
    unlock: function () { audio(); },

    tap: function () { note(520, 0, 0.08, 'triangle', 0.12); },

    pop: function () { note(660, 0, 0.1, 'sine', 0.18); note(990, 0.05, 0.12, 'sine', 0.12); },

    /** A step is traced: three rising notes. */
    chime: function () {
      [523, 659, 784].forEach(function (f, i) { note(f, i * 0.09, 0.35, 'triangle', 0.16); });
    },

    /** The whole drawing is finished. */
    fanfare: function () {
      [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { note(f, i * 0.13, 0.4, 'triangle', 0.18); });
    },

    stomp: function () { note(70, 0, 0.18, 'sine', 0.35); },

    /** A flying reptile's cry: two high notes that slide down. */
    screech: function () {
      var ac = audio();
      if (!ac) return;
      [0, 0.32].forEach(function (start) {
        var t = ac.currentTime + start;
        var osc = ac.createOscillator(), gain = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1500, t);
        osc.frequency.exponentialRampToValueAtTime(650, t + 0.28);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(gain).connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    },

    /** An engine revving: a low buzz that climbs. */
    vroom: function () { slide('sawtooth', 70, 190, 0, 0.9, 0.22, 500); },

    /** A siren: up and down, twice. */
    siren: function () {
      [0, 0.5].forEach(function (t) { slide('square', 620, 930, t, 0.25, 0.08); slide('square', 930, 620, t + 0.25, 0.25, 0.08); });
    },

    /** A train whistle: two long toots. */
    choo: function () {
      [0, 0.45].forEach(function (t) { slide('triangle', 880, 860, t, 0.34, 0.16); slide('triangle', 1108, 1090, t, 0.34, 0.1); });
    },

    /** A robot: three square beeps. */
    beep: function () {
      [[660, 0], [990, 0.16], [520, 0.32]].forEach(function (b) { slide('square', b[0], b[0], b[1], 0.12, 0.09); });
    },

    /** A kitten: a little cry that rises and falls. */
    meow: function () { slide('triangle', 620, 980, 0, 0.22, 0.16); slide('triangle', 980, 520, 0.22, 0.4, 0.16); },

    /** A puppy: two short barks. */
    woof: function () {
      [0, 0.24].forEach(function (t) { slide('sawtooth', 320, 150, t, 0.14, 0.26, 900); });
    },

    /** Bubbles: a run of rising blips. */
    bubble: function () {
      [0, 0.12, 0.22, 0.36, 0.46].forEach(function (t, i) { slide('sine', 380 + i * 90, 760 + i * 120, t, 0.09, 0.16); });
    },

    /** A rocket boost: rushing air that rises in pitch. */
    whoosh: function () {
      var ac = audio();
      if (!ac) return;
      var t = ac.currentTime, len = 1.3;
      var buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      var noise = ac.createBufferSource(), air = ac.createBiquadFilter(), gain = ac.createGain();
      noise.buffer = buffer;
      air.type = 'bandpass';
      air.Q.value = 1.2;
      air.frequency.setValueAtTime(250, t);
      air.frequency.exponentialRampToValueAtTime(2600, t + len * 0.7);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      noise.connect(air).connect(gain).connect(ac.destination);
      noise.start(t);
      noise.stop(t + len);
    },

    /** A growly dinosaur roar: a low buzzing voice that slides down, plus a rumble of noise. */
    roar: function () {
      var ac = audio();
      if (!ac) return;
      var t = ac.currentTime, len = 1.1;
      var out = ac.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.5, t + 0.12);
      out.gain.exponentialRampToValueAtTime(0.0001, t + len);
      out.connect(ac.destination);

      var voice = ac.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(150, t);
      voice.frequency.exponentialRampToValueAtTime(55, t + len);
      var wobble = ac.createOscillator(), wobbleAmount = ac.createGain();
      wobble.frequency.value = 26;
      wobbleAmount.gain.value = 28;
      wobble.connect(wobbleAmount).connect(voice.frequency);
      var mouth = ac.createBiquadFilter();
      mouth.type = 'lowpass';
      mouth.frequency.setValueAtTime(900, t);
      mouth.frequency.exponentialRampToValueAtTime(300, t + len);
      voice.connect(mouth).connect(out);

      var buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      var noise = ac.createBufferSource(), rumble = ac.createBiquadFilter(), noiseGain = ac.createGain();
      noise.buffer = buffer;
      rumble.type = 'bandpass';
      rumble.frequency.value = 420;
      noiseGain.gain.value = 0.5;
      noise.connect(rumble).connect(noiseGain).connect(out);

      voice.start(t); wobble.start(t); noise.start(t);
      voice.stop(t + len); wobble.stop(t + len); noise.stop(t + len);
    },
  };

  /* ---- talking ---------------------------------------------------- */

  var synth = window.speechSynthesis || null;
  var voice = null;

  function pickVoice() {
    if (!synth) return;
    var voices = synth.getVoices().filter(function (v) { return /^en/i.test(v.lang); });
    voice = voices.find(function (v) { return v.default; }) || voices[0] || null;
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice);
  }

  DA.voice = {
    available: !!synth,

    say: function (text) {
      if (!synth || DA.store.muted || !text) return;
      try {
        synth.cancel();
        var u = new SpeechSynthesisUtterance(text);
        if (voice) u.voice = voice;
        u.lang = (voice && voice.lang) || 'en-US';
        u.rate = 0.88;  // a little slower than normal, for small listeners
        u.pitch = 1.15;
        synth.speak(u);
      } catch (e) { /* talking is a bonus; the words are on screen too */ }
    },

    hush: function () {
      if (synth) { try { synth.cancel(); } catch (e) { /* nothing was playing */ } }
    },
  };
})();
