// Procedural cozy Web Audio synthesizer (zero external audio files needed)

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.started = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.started = true;
    this._startAmbientLoop();
  }

  setMuted(muted) {
    this.muted = muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _note(freq, duration, { type = 'sine', gain = 0.08, delay = 0, slideTo = null } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  /**
   * Soft lo-fi cozy cafe chord progression (Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
   */
  _startAmbientLoop() {
    const chords = [
      [349.23, 440.0, 523.25, 659.25], // Fmaj7
      [329.63, 392.0, 493.88, 587.33], // Em7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
    ];

    const playBar = () => {
      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        const chord = chords[this.bgmStep % chords.length];
        chord.forEach((f, idx) => {
          this._note(f * 0.5, 2.8, { type: 'sine', gain: 0.016, delay: idx * 0.07 });
        });
        // Delicate kalimba accent note
        const melody = chord[(this.bgmStep * 3) % chord.length];
        this._note(melody * 2, 0.65, { type: 'triangle', gain: 0.014, delay: 1.2 });
        this.bgmStep++;
      }
    };

    playBar();
    this.bgmTimer = window.setInterval(playBar, 3200);
  }

  /**
   * Smooth motorized lid sliding sound (open = rising servo, close = settling servo + soft latch)
   */
  playLidSlide(opening = true) {
    if (opening) {
      this._note(220, 0.36, { type: 'triangle', gain: 0.055, slideTo: 420 });
      this._note(587.33, 0.14, { type: 'sine', gain: 0.045, delay: 0.24 });
    } else {
      this._note(380, 0.34, { type: 'triangle', gain: 0.05, slideTo: 195 });
      this._note(329.63, 0.12, { type: 'sine', gain: 0.045, delay: 0.28 });
    }
  }

  /**
   * Cute robot greeting / horn ("삐빅~")
   */
  playRobotBeep() {
    this._note(659.25, 0.11, { type: 'sine', gain: 0.08 });
    this._note(880.0, 0.16, { type: 'sine', gain: 0.08, delay: 0.1 });
  }

  /**
   * Pickup sparkle chime
   */
  playPickup() {
    this._note(523.25, 0.18, { type: 'sine', gain: 0.075 });
    this._note(659.25, 0.18, { type: 'sine', gain: 0.075, delay: 0.09 });
    this._note(783.99, 0.28, { type: 'sine', gain: 0.08, delay: 0.18 });
  }

  /**
   * Happy delivery complete marimba arpeggio
   */
  playDeliverComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._note(n, 0.36, { type: 'triangle', gain: 0.085, delay: i * 0.085 });
    });
  }

  /**
   * Iconic gentle Korean crosswalk green-light bird/cricket cue
   */
  playCrosswalkGreen() {
    this._note(1320, 0.09, { type: 'sine', gain: 0.032, slideTo: 1560 });
    this._note(1320, 0.09, { type: 'sine', gain: 0.032, delay: 0.16, slideTo: 1560 });
  }

  /**
   * Soft polite Seoul car horn warning
   */
  playSoftHorn() {
    this._note(392, 0.18, { type: 'sawtooth', gain: 0.025 });
    this._note(493.88, 0.18, { type: 'sawtooth', gain: 0.022 });
  }

  /**
   * Gentle bump boop (cute, never scary)
   */
  playBump() {
    this._note(320, 0.22, { type: 'sine', gain: 0.08, slideTo: 160 });
  }

  /**
   * Upgrade unlocked chime
   */
  playUpgrade() {
    [440, 554.37, 659.25, 880].forEach((n, i) => {
      this._note(n, 0.25, { type: 'sine', gain: 0.07, delay: i * 0.065 });
    });
  }
}
