import { useEffect, useRef, useState } from 'react';
import { maxSoundBytes, readSoundFile, recordedSounds, soundEvents, tones, type AudioSettings, type SoundChoice, type SoundEvent, type SpeechSettings } from './audioSettings';

type Props = {
  audio: AudioSettings;
  speech: SpeechSettings;
  voices: SpeechSynthesisVoice[];
  canSpeak: boolean;
  reading: boolean;
  speechMessage: string;
  onAudio: (settings: AudioSettings) => void;
  onSpeech: (settings: SpeechSettings) => void;
  onPreviewSound: (event: SoundEvent, settings: AudioSettings) => Promise<void>;
  onVerifySound: (data: string) => Promise<AudioBuffer>;
  onPreviewSpeech: (settings: SpeechSettings) => void;
  onStop: () => void;
};

export function AudioEditor({
  audio, speech, voices, canSpeak, reading, speechMessage, onAudio, onSpeech, onPreviewSound, onVerifySound, onPreviewSpeech, onStop,
}: Props) {
  const [message, setMessage] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const selectedEvent = useRef<SoundEvent>('button');
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function setChoice(event: SoundEvent, choice: SoundChoice) {
    onAudio({ ...audio, events: { ...audio.events, [event]: choice } });
  }

  async function upload(event: SoundEvent, selected?: File) {
    if (!selected) return;
    setReadingFile(true);
    setMessage('');
    try {
      const choice = await readSoundFile(selected);
      // An unplayable file must not replace the current choice.
      await onVerifySound(choice.data);
      if (!mounted.current) return;
      setChoice(event, choice);
      setMessage(`已载入「${soundEvents[event]}」的音效「${choice.name}」。保存后使用。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '无法读取音效文件。');
    } finally {
      setReadingFile(false);
    }
  }

  async function preview(event: SoundEvent) {
    setMessage('');
    try { await onPreviewSound(event, audio); }
    catch (error) { setMessage(error instanceof Error ? error.message : '无法试听。'); }
  }

  const knownVoice = voices.some(voice => voice.voiceURI === speech.voiceURI);
  return <div role="tabpanel" className="audio-editor">
    <fieldset className="role-settings" disabled={readingFile}>
      <legend>音效</legend>
      <label className="show-labels-choice"><input type="checkbox" checked={audio.enabled} onChange={e => onAudio({ ...audio, enabled: e.target.checked })}/>启用音效</label>
      <label className="audio-volume">音量 <output>{Math.round(audio.volume * 100)}%</output>
        <input type="range" min={0} max={100} value={Math.round(audio.volume * 100)} onChange={e => onAudio({ ...audio, volume: Number(e.target.value) / 100 })}/>
      </label>
      <div className="audio-events">
        {(Object.keys(soundEvents) as SoundEvent[]).map(event => {
          const choice = audio.events[event], custom = typeof choice === 'object';
          return <div className="audio-event" key={event}>
            <label>{soundEvents[event]}<select value={custom ? 'custom' : choice} onChange={e => {
              if (e.target.value !== 'custom') setChoice(event, e.target.value as SoundChoice);
            }}>
              <option value="off">静音</option>
              <optgroup label="实录音效">{Object.entries(recordedSounds).map(([id, recording]) => <option key={id} value={id}>{recording.label}</option>)}</optgroup>
              <optgroup label="合成音效">{Object.entries(tones).map(([id, tone]) => <option key={id} value={id}>{tone.label}</option>)}</optgroup>
              {custom && <option value="custom">自定义 · {choice.name}</option>}
            </select></label>
            <div className="audio-buttons">
              <button data-quiet type="button" className="outline" disabled={choice === 'off' || audio.volume === 0} onClick={() => void preview(event)} aria-label={`试听${soundEvents[event]}音效`}>试听</button>
              <button type="button" className="outline" aria-label={`上传${soundEvents[event]}音效`} onClick={() => { selectedEvent.current = event; file.current?.click(); }}>上传</button>
            </div>
          </div>;
        })}
      </div>
      <input ref={file} type="file" accept=".mp3,.wav,.ogg,.m4a,.aac,.webm" hidden onChange={e => {
        const selected = e.target.files?.[0];
        e.target.value = '';
        void upload(selectedEvent.current, selected);
      }}/>
      <p className="field-hint">每个事件都可选内置音效、静音或上传，单个文件最多 {maxSoundBytes / 1024} KB。自定义音效随 JSON 配置一起保存。</p>
      {message && <p className="field-hint" role="status">{message}</p>}
    </fieldset>
    <fieldset className="role-settings">
      <legend>抽卡结果朗读</legend>
      <label className="show-labels-choice"><input type="checkbox" disabled={!canSpeak} checked={speech.autoRead} onChange={e => onSpeech({ ...speech, autoRead: e.target.checked })}/>揭晓后自动朗读</label>
      <div className="role-fields speech-fields">
        <label>声音<select value={speech.voiceURI} disabled={!canSpeak} onChange={e => onSpeech({ ...speech, voiceURI: e.target.value })}>
          <option value="">自动选择中文声音</option>
          {speech.voiceURI && !knownVoice && <option value={speech.voiceURI}>已保存的声音（本机不可用）</option>}
          {voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}{voice.localService ? '' : '（在线）'}</option>)}
        </select></label>
        <label>语速 <output>{speech.rate.toFixed(1)}×</output>
          <input type="range" min="0.7" max="1.3" step="0.1" value={speech.rate} disabled={!canSpeak} onChange={e => onSpeech({ ...speech, rate: Number(e.target.value) })}/>
        </label>
      </div>
      <button data-quiet type="button" className="outline speech-preview" disabled={!canSpeak} onClick={reading ? onStop : () => onPreviewSpeech(speech)}>{reading ? '停止试听' : '试听朗读'}</button>
      <p className="field-hint">{canSpeak ? '声音由浏览器和设备提供。在线声音可能由设备的语音服务处理文本。' : '当前浏览器不支持语音朗读。'}</p>
      {speechMessage && <p className="field-hint" role="status">{speechMessage}</p>}
    </fieldset>
  </div>;
}
