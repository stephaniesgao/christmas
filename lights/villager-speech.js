// Locally rendered spoken dialogue: no musical or bell-like syllables.
export function createVillagerSpeech() {
  let current = null, serial = 0;
  const manifest = fetch('./media/villager-speech/manifest.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  function stop() {
    serial++;
    if (current) { current.pause(); current.currentTime = 0; current = null; }
    window.speechSynthesis?.cancel();
  }
  async function speak(kind, text) {
    stop(); const request = serial;
    const clips = await manifest;
    if (request !== serial || document.hidden) return 0;
    const clip = clips[kind + '|' + text];
    if (clip) {
      const audio = new Audio('./media/villager-speech/' + clip.file); current = audio; audio.volume = 0.62;
      audio.play().catch(() => {}); return clip.duration;
    }
    // Keep subtitles useful even if a clip is missing. Only use ordinary English
    // speech voices as a fallback, never the system's novelty musical voices.
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      const voices = speechSynthesis.getVoices().filter(v => /^en\b/i.test(v.lang) && !/bells|boing|bubbles|bad news|good news|cellos|organ|trinoids|zarvox|wobble/i.test(v.name));
      if (voices.length) {
        const utterance = new SpeechSynthesisUtterance(text); utterance.voice = voices.find(v => /samantha|daniel|karen|moira/i.test(v.name)) || voices[0]; utterance.rate = 0.95; utterance.volume = 0.55; speechSynthesis.speak(utterance);
      }
    }
    return text.length / 14;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return { speak, stop };
}
