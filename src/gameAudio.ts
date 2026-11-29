import { useEffect, useRef, useState } from 'react';
import { recordedSounds, tones, type AudioSettings, type RecordedSoundId, type SoundEvent, type SpeechSettings, type ToneId } from './audioSettings';

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export function useGameAudio() {
  const context = useRef<AudioContext | null>(null);
  const decoded = useRef(new Map<string, Promise<AudioBuffer>>());
  const active = useRef(new Map<SoundEvent, AudioScheduledSourceNode[]>());
  const pending = useRef(new Map<SoundEvent, symbol>());
  const synth = typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : undefined;
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [reading, setReading] = useState('');
  const [speechMessage, setSpeechMessage] = useState('');

  useEffect(() => {
    if (!synth) return;
    const refreshVoices = () => setVoices(synth.getVoices());
    refreshVoices();
    synth.addEventListener('voiceschanged', refreshVoices);
    return () => {
      synth.removeEventListener('voiceschanged', refreshVoices);
      if (utterance.current) {
        utterance.current = null;
        synth.cancel();
      }
    };
  }, [synth]);

  useEffect(() => () => {
    pending.current.clear();
    active.current.clear();
    decoded.current.clear();
    const audio = context.current;
    context.current = null;
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
  }, []);

  function getContext(): AudioContext {
    const AudioContextType = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!AudioContextType) throw new Error('当前浏览器不支持音效播放。');
    return context.current ?? (context.current = new AudioContextType());
  }

  async function loadSound(data: string): Promise<AudioBuffer> {
    let cached = decoded.current.get(data);
    if (!cached) {
      const payload = data.slice(data.indexOf(',') + 1);
      const bytes = Uint8Array.from(atob(payload), character => character.charCodeAt(0));
      cached = getContext().decodeAudioData(bytes.buffer);
      if (decoded.current.size >= 8) decoded.current.clear();
      decoded.current.set(data, cached);
    }
    try { return await cached; }
    catch {
      decoded.current.delete(data);
      throw new Error('浏览器无法播放这个文件，请尝试 MP3 或 WAV。');
    }
  }

  async function loadRecording(id: RecordedSoundId): Promise<AudioBuffer> {
    const url = `${import.meta.env.BASE_URL}sounds/${recordedSounds[id].file}`;
    let cached = decoded.current.get(url);
    if (!cached) {
      cached = fetch(url).then(response => {
        if (!response.ok) throw new Error('录制音效加载失败。');
        return response.arrayBuffer();
      }).then(bytes => getContext().decodeAudioData(bytes));
      decoded.current.set(url, cached);
    }
    try { return await cached; }
    catch (error) { decoded.current.delete(url); throw error; }
  }

  async function play(event: SoundEvent, config: AudioSettings, preview = false, maxWaitMs?: number): Promise<void> {
    const choice = config.events[event];
    if ((!preview && !config.enabled) || config.volume <= 0 || choice === 'off') return;
    const started = performance.now();
    const audio = getContext();
    const request = Symbol();
    pending.current.set(event, request);
    try {
      if (audio.state !== 'running') await audio.resume();
      const isRecording = typeof choice === 'string' && Object.hasOwn(recordedSounds, choice);
      const recording = isRecording ? recordedSounds[choice as RecordedSoundId] : undefined;
      const buffer = typeof choice === 'object' ? await loadSound(choice.data)
        : recording ? await loadRecording(choice as RecordedSoundId) : undefined;
      if (pending.current.get(event) !== request || audio.state !== 'running'
        || (maxWaitMs !== undefined && performance.now() - started > maxWaitMs)) return;
      for (const source of active.current.get(event) ?? []) source.stop();
      if (buffer) {
        const source = audio.createBufferSource();
        const gain = audio.createGain();
        source.buffer = buffer;
        source.playbackRate.value = recording?.rate ?? 1;
        gain.gain.value = config.volume * .65;
        source.connect(gain).connect(audio.destination);
        active.current.set(event, [source]);
        source.onended = () => { if (active.current.get(event)?.[0] === source) active.current.delete(event); };
        source.start();
      } else if (typeof choice === 'string') {
        const tone = tones[choice as ToneId];
        const sources = tone.notes.map((frequency, index) => {
          const source = audio.createOscillator(), gain = audio.createGain();
          const start = audio.currentTime + index * tone.spacing;
          source.type = tone.wave;
          source.frequency.value = frequency;
          gain.gain.setValueAtTime(.0001, start);
          gain.gain.exponentialRampToValueAtTime(Math.max(.0002, config.volume * .15), start + .008);
          gain.gain.exponentialRampToValueAtTime(.0001, start + tone.length);
          source.connect(gain).connect(audio.destination);
          source.start(start);
          source.stop(start + tone.length);
          return source;
        });
        active.current.set(event, sources);
        const last = sources.at(-1);
        if (last) last.onended = () => { if (active.current.get(event) === sources) active.current.delete(event); };
      }
    } finally {
      if (pending.current.get(event) === request) pending.current.delete(event);
    }
  }

  function stopSpeech() {
    if (utterance.current) {
      utterance.current = null;
      synth?.cancel();
    }
    setReading('');
    setSpeechMessage('');
  }

  function speak(text: string, settings: SpeechSettings) {
    stopSpeech();
    if (!text.trim()) return;
    if (!synth) {
      setSpeechMessage('当前浏览器不支持朗读。');
      return;
    }
    const next = new SpeechSynthesisUtterance(text);
    const available = synth.getVoices();
    const voice = available.find(item => item.voiceURI === settings.voiceURI)
      ?? available.find(item => item.localService && /^zh[-_]/i.test(item.lang))
      ?? available.find(item => /^zh[-_]/i.test(item.lang));
    if (voice) next.voice = voice;
    next.lang = voice?.lang ?? 'zh-CN';
    next.rate = settings.rate;
    next.onend = () => {
      if (utterance.current !== next) return;
      utterance.current = null;
      setReading('');
    };
    const fail = () => {
      if (utterance.current !== next) return;
      utterance.current = null;
      setReading('');
      setSpeechMessage('朗读未能播放。可以手动点「朗读结果」，或在设置中换一个声音。');
    };
    next.onerror = fail;
    utterance.current = next;
    setReading(text);
    try { synth.speak(next); }
    catch { fail(); }
  }

  return { play, loadSound, speak, stopSpeech, voices, reading, speechMessage, canSpeak: Boolean(synth) };
}
